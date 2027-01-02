package org.krea.estudio;

import android.Manifest;
import android.accounts.AccountManager;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Log;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Krea para Android: empaquetador ligero basado en WebView (sin frameworks ni
 * servicios externos). La app web se sirve desde assets/www mediante un origen
 * https local interceptado (appassets.krea.local), con almacenamiento DOM,
 * IndexedDB y contexto seguro para cámara/micrófono.
 *
 * Optimización GL para PowerVR y GPUs tile-based:
 *  - aceleración por hardware y capa LAYER_TYPE_HARDWARE del WebView;
 *  - prioridad de renderer importante mientras la app está en primer plano;
 *  - largeHeap para lienzos 4K y sin zoom nativo (Krea gestiona el pellizco);
 *  - toda petición externa se bloquea (la app es 100 % local).
 */
public class MainActivity extends Activity {
    private static final String TAG = "Krea";
    private static final String HOST = "appassets.krea.local";
    private static final String START_URL = "https://" + HOST + "/index.html";
    private static final int REQ_FILE = 1001;
    private static final int REQ_PERM = 1002;
    private static final int REQ_REF = 1003;
    private static final int REQ_DRIVE_TREE = 1004;
    private static final int REQ_DRIVE_DEST = 1005;
    private static final int REQ_GOOGLE_ACCOUNT = 1006;
    private static final String DRIVE_PREFS = "krea_drive";

    private WebView webView;
    private KreaNativeView nativeView;
    private FrameLayout root;
    private KreaBridge bridge;
    private boolean debuggable;
    private boolean nativeActive = false;
    private boolean nativeTouchRouting = false;
    private int lastChromeColor = Color.rgb(47, 79, 121);

    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingPermission;
    private String[] pendingResources;
    private String pendingSimplePermKind;
    private String pendingPickMode = "ref";
    private String pendingPickData = "";
    private String pendingPickName = "";
    private String pendingPickResultMode = "ref";
    private Uri pendingDriveDestUri;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;

        // Pantalla completa "edge-to-edge" con barras transparentes; el contenido
        // recibe el padding de las barras/recorte mediante WindowInsets.
        Window win = getWindow();
        win.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        win.setStatusBarColor(Color.TRANSPARENT);
        win.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 30) {
            win.setDecorFitsSystemWindows(false);
        } else {
            win.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(47, 79, 121)); // #2f4f79, igual que el manifiesto PWA
        // Motor de dibujo nativo (Opción 2): capa inferior que pinta el lienzo con Skia/Canvas.
        nativeView = new KreaNativeView(this);
        nativeView.setCallback(new KreaNativeView.Callback() {
            @Override
            public void onStroke(final String dataUrl, final boolean isEraser, final float opacity, final int bx, final int by, final int bw, final int bh) {
                if (webView == null) return;
                String js = "window.KreaNativeBridge&&KreaNativeBridge.onNativeStroke&&KreaNativeBridge.onNativeStroke('" + dataUrl + "'," + (isEraser ? "true" : "false") + "," + opacity + "," + bx + "," + by + "," + bw + "," + bh + ")";
                webView.evaluateJavascript(js, null);
            }
            @Override
            public void onTransform(final float zoom, final float panX, final float panY, final float rot) {
                if (webView == null) return;
                String js = "window.KreaNativeBridge&&KreaNativeBridge.onNativeTransform&&KreaNativeBridge.onNativeTransform(" + zoom + "," + panX + "," + panY + "," + rot + ")";
                webView.evaluateJavascript(js, null);
            }
        });
        root.addView(nativeView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView = new WebView(this);
        // El fondo del WebView es opaco (color de pantalla) mientras el motor nativo no
        // está activo; solo se vuelve transparente cuando KreaNativeView pinta el lienzo
        // detrás. Así se evitan restos/duplicados de barras al componer con hardware.
        webView.setBackgroundColor(lastChromeColor);
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        root.requestApplyInsets();

        configureWebView();

        bridge = new KreaBridge(this);
        webView.addJavascriptInterface(bridge, "KreaAndroid");

        // Android 13+: intercepta el gesto/botón Atrás predictivo para que nunca
        // cierre la actividad; siempre lo gestiona Krea (cerrar paneles o nada).
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    this::dispatchBackToWeb);
            } catch (Exception ignored) {}
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return null;
                String scheme = uri.getScheme();
                if (scheme == null) return null;
                if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) return null;
                if ("https".equalsIgnoreCase(scheme) && HOST.equalsIgnoreCase(uri.getHost())) {
                    return serveAsset(uri);
                }
                return forbidden();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return true;
                String scheme = uri.getScheme();
                if (scheme == null) return true;
                if ("https".equalsIgnoreCase(scheme) && HOST.equalsIgnoreCase(uri.getHost())) return false;
                if ("about".equalsIgnoreCase(scheme) || "blob".equalsIgnoreCase(scheme) || "data".equalsIgnoreCase(scheme)) return false;
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (debuggable) Log.d(TAG, "Página cargada: " + url);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) {
                    try { fileCallback.onReceiveValue(null); } catch (Exception ignored) {}
                }
                fileCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    String[] mimes = buildMimes(params != null ? params.getAcceptTypes() : null);
                    boolean multiple = params != null && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    if (mimes.length == 1) {
                        intent.setType(mimes[0]);
                    } else {
                        intent.setType("*/*");
                        intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes);
                    }
                    startActivityForResult(intent, REQ_FILE);
                    return true;
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> handlePermissionRequest(request));
            }

            @Override
            public void onPermissionRequestCanceled(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (pendingPermission == request) {
                        pendingPermission = null;
                        pendingResources = null;
                    }
                });
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, android.webkit.GeolocationPermissions.Callback callback) {
                if (callback != null) callback.invoke(origin, false, false);
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                if (debuggable) Log.d(TAG, "JS: " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                if (isFinishing()) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Krea")
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                    .setOnCancelListener(d -> result.cancel())
                    .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
                if (isFinishing()) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Krea")
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                    .setNegativeButton(android.R.string.cancel, (d, w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel())
                    .show();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, final JsPromptResult result) {
                if (isFinishing()) { result.cancel(); return true; }
                final EditText input = new EditText(MainActivity.this);
                input.setSingleLine(true);
                input.setText(defaultValue == null ? "" : defaultValue);
                input.setSelectAllOnFocus(true);
                int pad = Math.round(20 * getResources().getDisplayMetrics().density);
                FrameLayout box = new FrameLayout(MainActivity.this);
                box.setPadding(pad, pad / 2, pad, 0);
                box.addView(input, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Krea")
                    .setMessage(message)
                    .setView(box)
                    .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm(input.getText().toString()))
                    .setNegativeButton(android.R.string.cancel, (d, w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel())
                    .show();
                input.requestFocus();
                return true;
            }
        });

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(START_URL);
        }
    }

    /** Pinta el fondo del contenedor (barras del sistema y huecos del WebView) con el
     *  color de la pantalla visible (azul en Inicio, grafito oscuro en el editor).
     *  Se invoca desde el puente JS (KreaAndroid.setChromeColor) al cambiar de pantalla. */
    public void applyChromeColor(final int color) {
        lastChromeColor = color;
        runOnUiThread(() -> {
            try {
                if (root != null) root.setBackgroundColor(color);
                if (webView != null && !nativeActive) webView.setBackgroundColor(color);
            } catch (Exception ignored) {}
        });
    }

    // ---------------------------------------------------------------------
    // Motor de dibujo nativo (Opción 2 · fase 1)
    // ---------------------------------------------------------------------
    public void setNativeActive(final boolean on) {
        runOnUiThread(() -> {
            try {
                nativeActive = on;
                if (nativeView != null) nativeView.setActive(on);
                // Motor nativo activo: WebView transparente para ver el lienzo de atrás.
                // Motor inactivo: WebView opaco para una composición hardware limpia.
                if (webView != null) webView.setBackgroundColor(on ? Color.TRANSPARENT : lastChromeColor);
                if (!on) nativeTouchRouting = false;
            } catch (Exception ignored) {}
        });
    }

    // ---------------------------------------------------------------------
    // Respaldo opcional en Google Drive vía selector de documentos del sistema
    // (SAF). La app no obtiene credenciales ni habla con Google: escribe en la
    // carpeta que el usuario elige (p. ej. Google Drive) y la app Drive sincroniza.
    // ---------------------------------------------------------------------
    private SharedPreferences drivePrefs() { return getSharedPreferences(DRIVE_PREFS, MODE_PRIVATE); }

    // Paso 1: elegir/accender a la cuenta de Google del sistema.
    // Paso 2: permitir el acceso a Google Drive eligiendo/creando la carpeta Krea
    // (el selector de documentos de Android es el permiso oficial de Drive; la app
    // no recibe contraseñas ni credenciales de Google).
    public boolean chooseDriveFolder() {
        runOnUiThread(() -> {
            try {
                Intent pick = AccountManager.get(this).newChooseAccountIntent(
                    null, null, new String[]{"com.google"}, true,
                    "Elige tu cuenta de Google para sincronizar los respaldos de Krea con Google Drive",
                    null, null, null);
                startActivityForResult(pick, REQ_GOOGLE_ACCOUNT);
            } catch (Exception e) {
                // Si el dispositivo no ofrece selector de cuentas, abrir directamente Drive.
                startDriveFolderPicker();
            }
        });
        return true;
    }

    private void startDriveFolderPicker() {
        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
                if (Build.VERSION.SDK_INT >= 26) {
                    try {
                        Uri driveRoot = Uri.parse("content://com.google.android.apps.docs.storage/document/root");
                        intent.putExtra("android.provider.extra.INITIAL_URI", driveRoot);
                    } catch (Exception ignored) {}
                }
                startActivityForResult(intent, REQ_DRIVE_TREE);
            } catch (Exception e) {
                notifyDriveFolderChanged();
            }
        });
    }

    public String driveFolderName() {
        return drivePrefs().getString("tree_name", "");
    }

    public String driveAccountName() {
        return drivePrefs().getString("account_name", "");
    }

    public void clearDriveFolder() {
        SharedPreferences p = drivePrefs();
        String raw = p.getString("tree_uri", "");
        if (!raw.isEmpty()) {
            try {
                Uri uri = Uri.parse(raw);
                getContentResolver().releasePersistableUriPermission(uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } catch (Exception ignored) {}
        }
        p.edit().remove("tree_uri").remove("tree_name").remove("account_name").apply();
        runOnUiThread(this::notifyDriveFolderChanged);
    }

    public Uri driveTreeUri() {
        String raw = drivePrefs().getString("tree_uri", "");
        if (raw.isEmpty()) return null;
        try { return Uri.parse(raw); } catch (Exception e) { return null; }
    }

    public boolean pickDriveDestination(final String filename, final String mime) {
        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String m = (mime == null || mime.trim().isEmpty()) ? "application/json" : mime.trim();
                intent.setType(m);
                intent.putExtra(Intent.EXTRA_TITLE, filename == null ? "respaldo.ipv" : filename);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                pendingDriveDestUri = null;
                startActivityForResult(intent, REQ_DRIVE_DEST);
            } catch (Exception e) {
                notifyDriveDestinationReady(false, "No se pudo abrir el selector de archivos");
            }
        });
        return true;
    }

    public synchronized Uri takePendingDriveDestUri() {
        Uri u = pendingDriveDestUri;
        pendingDriveDestUri = null;
        return u;
    }

    private void notifyDriveFolderChanged() {
        if (webView == null) return;
        try { webView.evaluateJavascript("window.KreaDrive&&KreaDrive.onNativeFolderChange&&KreaDrive.onNativeFolderChange()", null); } catch (Exception ignored) {}
    }

    private void notifyDriveDestinationReady(final boolean ok, final String msg) {
        if (webView == null) return;
        String js = "window.KreaDrive&&KreaDrive.onNativeDestinationReady&&KreaDrive.onNativeDestinationReady(" + (ok ? "true" : "false") + "," + org.json.JSONObject.quote(msg == null ? "" : msg) + ")";
        try { webView.evaluateJavascript(js, null); } catch (Exception ignored) {}
    }

    private String queryDisplayName(Uri uri) {
        if (uri == null) return "";
        try (Cursor cur = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cur != null && cur.moveToFirst()) {
                int ci = cur.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (ci >= 0) {
                    String n = cur.getString(ci);
                    if (n != null && !n.trim().isEmpty()) return n.trim();
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    public void nativeSetView(final String json) { runOnUiThread(() -> { try { if (nativeView != null) nativeView.setView(json); } catch (Exception ignored) {} }); }
    public void nativeSetBrush(final String json) { runOnUiThread(() -> { try { if (nativeView != null) nativeView.setBrush(json); } catch (Exception ignored) {} }); }
    public void nativeSetBlockers(final String json) { runOnUiThread(() -> { try { if (nativeView != null) nativeView.setBlockers(json); } catch (Exception ignored) {} }); }
    public void nativeSetInteractive(final boolean on) { runOnUiThread(() -> { try { if (nativeView != null) nativeView.setInteractive(on); } catch (Exception ignored) {} }); }
    public void nativeClearStroke() { runOnUiThread(() -> { try { if (nativeView != null) nativeView.clearStroke(); } catch (Exception ignored) {} }); }
    public void nativeSetDocument(final String dataUrl, final int w, final int h) {
        runOnUiThread(() -> { try { if (nativeView != null) nativeView.setDocument(dataUrl, w, h); } catch (Exception ignored) {} });
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (nativeView != null && nativeView.isActive()) {
            int action = ev.getActionMasked();
            float offX = nativeView.getLeft(), offY = nativeView.getTop();
            if (nativeTouchRouting) {
                MotionEvent copy = MotionEvent.obtain(ev);
                copy.offsetLocation(-offX, -offY);
                nativeView.handleTouch(copy);
                copy.recycle();
                if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) nativeTouchRouting = false;
                return true;
            }
            if (action == MotionEvent.ACTION_DOWN && nativeView.shouldHandleTouch(ev.getX() - offX, ev.getY() - offY)) {
                nativeTouchRouting = true;
                MotionEvent copy = MotionEvent.obtain(ev);
                copy.offsetLocation(-offX, -offY);
                nativeView.handleTouch(copy);
                copy.recycle();
                return true;
            }
        }
        return super.dispatchTouchEvent(ev);
    }

    private void configureWebView() {
        // WebView.setWebContentsDebuggingEnabled solo en compilaciones debug
        WebView.setWebContentsDebuggingEnabled(debuggable);
        // La aceleración por hardware ya viene de android:hardwareAccelerated="true";
        // no se fuerza una capa LAYER_TYPE_HARDWARE extra sobre el WebView porque
        // Chromium ya compone sus propias capas y una capa adicional duplica
        // búferes y puede dejar restos/parpadeos en GPUs software o PowerVR.
        // Renderizado por hardware (sin LAYER_TYPE_SOFTWARE): imprescindible para que
        // CSS/Canvas/WebGL y el motor adaptativo vayan en GPU. Los artefactos de barras
        // duplicadas/controles ocultos se evitan manteniendo el WebView opaco cuando el
        // motor nativo no está activo y transparente solo mientras pinta KreaNativeView.
        webView.setLayerType(View.LAYER_TYPE_NONE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        if (Build.VERSION.SDK_INT >= 26) {
            // Mantener el proceso de renderizado (GPU/Canvas) con prioridad alta
            // mientras Krea está en primer plano; PowerVR agradece no perder el
            // contexto gráfico al cambiar de app.
            webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        }
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(false);
    }

    private WebResourceResponse serveAsset(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
        while (path.startsWith("/")) path = path.substring(1);
        if (path.endsWith("/")) path += "index.html";
        if (path.contains("..") || path.indexOf('\\') >= 0) return notFound();
        try {
            InputStream in = getAssets().open("www/" + path);
            String mime = mimeOf(path);
            boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json")
                || mime.contains("xml") || "image/svg+xml".equals(mime);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "public, max-age=31536000, immutable");
            headers.put("X-Content-Type-Options", "nosniff");
            return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", headers, in);
        } catch (IOException e) {
            return notFound();
        }
    }

    private static String mimeOf(String path) {
        int dot = path.lastIndexOf('.');
        String ext = dot >= 0 ? path.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
        switch (ext) {
            case "html": case "htm": return "text/html";
            case "js": case "mjs": return "application/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "gif": return "image/gif";
            case "ico": return "image/x-icon";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "ttf": return "font/ttf";
            case "wasm": return "application/wasm";
            case "mp3": return "audio/mpeg";
            case "wav": return "audio/wav";
            case "ogg": return "audio/ogg";
            case "mp4": return "video/mp4";
            case "webm": return "video/webm";
            default: break;
        }
        String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return m != null ? m : "application/octet-stream";
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
            new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static WebResourceResponse forbidden() {
        return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden",
            new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String[] buildMimes(String[] acceptTypes) {
        LinkedHashSet<String> set = new LinkedHashSet<>();
        boolean any = false;
        if (acceptTypes != null) {
            for (String raw : acceptTypes) {
                if (raw == null) continue;
                for (String tok : raw.split(",")) {
                    String t = tok.trim().toLowerCase(Locale.ROOT);
                    if (t.isEmpty()) continue;
                    any = true;
                    if (t.contains("/")) { set.add(t); continue; }
                    if (t.startsWith(".")) {
                        switch (t) {
                            case ".json": set.add("application/json"); break;
                            case ".ipv": set.add("*/*"); break;
                            case ".obj": set.add("*/*"); break;
                            case ".png": set.add("image/png"); break;
                            case ".jpg": case ".jpeg": set.add("image/jpeg"); break;
                            case ".webp": set.add("image/webp"); break;
                            case ".gif": set.add("image/gif"); break;
                            default: set.add("*/*"); break;
                        }
                    }
                }
            }
        }
        if (!any || set.isEmpty()) set.add("*/*");
        if (set.contains("*/*")) return new String[]{"*/*"};
        return set.toArray(new String[0]);
    }

    private void handlePermissionRequest(PermissionRequest request) {
        Uri origin = request.getOrigin();
        if (origin == null || !HOST.equalsIgnoreCase(origin.getHost())) {
            request.deny();
            return;
        }
        String[] res = request.getResources();
        if (res == null) { request.deny(); return; }
        boolean needCamera = false, needMic = false;
        for (String r : res) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)
                && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) needCamera = true;
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)
                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) needMic = true;
        }
        if (needCamera || needMic) {
            if (pendingPermission != null) { try { pendingPermission.deny(); } catch (Exception ignored) {} }
            pendingPermission = request;
            pendingResources = res;
            List<String> ask = new ArrayList<>();
            if (needCamera) ask.add(Manifest.permission.CAMERA);
            if (needMic) ask.add(Manifest.permission.RECORD_AUDIO);
            requestPermissions(ask.toArray(new String[0]), REQ_PERM);
            return;
        }
        request.grant(res);
    }

    /** Selector nativo de imágenes sin permisos de almacenamiento: galería/Fotos del sistema.
     *  mode = "ref" (Referencia), "layer" (capa), "bg" (fondo) o "qr" (importar pincel QR). */
    public void pickImageFromStorage(final String mode) {
        runOnUiThread(() -> {
            pendingPickMode = "layer".equals(mode) ? "layer" : ("bg".equals(mode) ? "bg" : ("qr".equals(mode) ? "qr" : "ref"));
            Intent intent = null;
            if ("bg".equals(pendingPickMode)) {
                // Fondo del Modo clip: imágenes o vídeos con el selector de fotos del sistema (sin permisos)
                if (Build.VERSION.SDK_INT >= 33) {
                    try {
                        intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
                        intent.setType("*/*");
                    } catch (Exception e) { intent = null; }
                }
                if (intent == null) {
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"});
                }
            } else {
                // Android 13+: selector de fotos del sistema (galería), sin pedir acceso al almacenamiento
                if (Build.VERSION.SDK_INT >= 33) {
                    try {
                        intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
                        intent.setType("image/*");
                    } catch (Exception e) { intent = null; }
                }
                if (intent == null) {
                    // Android 7–12: selector de contenido (Galería/Fotos/Documentos) sin permisos peligrosos
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("image/*");
                }
            }
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivityForResult(intent, REQ_REF);
            } catch (Exception e) {
                try {
                    Intent fallback = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    fallback.addCategory(Intent.CATEGORY_OPENABLE);
                    if ("bg".equals(pendingPickMode)) {
                        fallback.setType("*/*");
                        fallback.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"});
                    } else {
                        fallback.setType("image/*");
                    }
                    fallback.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(fallback, REQ_REF);
                } catch (Exception e2) {
                    notifyPickError(pendingPickMode);
                }
            }
        });
    }

    private void notifyPickError(String mode) {
        if (webView == null) return;
        String js;
        if ("layer".equals(mode)) js = "window.KreaReskin&&KreaReskin.receiveNativeLayerImage&&KreaReskin.receiveNativeLayerImage(null,'')";
        else if ("bg".equals(mode)) js = "window.KreaIO&&KreaIO.receiveNativeBackgroundMedia&&KreaIO.receiveNativeBackgroundMedia(null,'')";
        else js = "window.KreaReskin&&KreaReskin.receiveNativeReference&&KreaReskin.receiveNativeReference(null)";
        webView.evaluateJavascript(js, null);
    }

    /** Recoge el último archivo elegido por el usuario (lo consume android-bridge.js). */
    public synchronized String takePickedData() { String s = pendingPickData == null ? "" : pendingPickData; pendingPickData = ""; return s; }
    public synchronized String takePickedName() { String s = pendingPickName == null ? "" : pendingPickName; pendingPickName = ""; return s; }
    public synchronized String takePickedMode() { String s = pendingPickResultMode == null ? "ref" : pendingPickResultMode; pendingPickResultMode = "ref"; return s; }

    /** Lee una imagen de galería para QR, la reduce a máx. 1280 px y la devuelve como PNG data URL. */
    private String qrImageDataUrl(final Uri uri) {
        Bitmap bmp = null;
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) return null;
                BitmapFactory.decodeStream(in, null, bounds);
            } catch (Exception ignored) {}
            int w = bounds.outWidth, h = bounds.outHeight;
            if (w <= 0 || h <= 0) return null;
            int sample = 1, maxSide = 1280;
            while ((w / sample) > maxSide || (h / sample) > maxSide) sample *= 2;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) return null;
                bmp = BitmapFactory.decodeStream(in, null, opts);
            }
            if (bmp == null) return null;
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            boolean ok = bmp.compress(Bitmap.CompressFormat.PNG, 100, bos);
            if (!ok || bos.size() == 0) return null;
            return "data:image/png;base64," + android.util.Base64.encodeToString(bos.toByteArray(), android.util.Base64.NO_WRAP);
        } catch (Throwable t) {
            return null;
        } finally {
            try { if (bmp != null) bmp.recycle(); } catch (Throwable ignored) {}
        }
    }

    private void notifyNativeImage(final String mode, final String dataUrl, final String name) {
        if (webView == null) return;
        if (dataUrl == null) return; // cancelado por el usuario: no hacer nada
        // No incrustar dataURLs gigantes (vídeo/foto) en el código JS: se entrega por el puente KreaAndroid.
        synchronized (this) {
            pendingPickData = dataUrl;
            pendingPickName = name == null ? "" : name;
            pendingPickResultMode = mode == null ? "ref" : mode;
        }
        webView.evaluateJavascript("window.KreaNativePick&&window.KreaNativePick.deliver&&window.KreaNativePick.deliver()", null);
    }

    private void notifySimplePermission(String kind, boolean granted) {
        if (webView == null) return;
        String js = "window.KreaReskin&&KreaReskin.onNativePermission&&KreaReskin.onNativePermission('" + kind + "'," + (granted ? "true" : "false") + ")";
        webView.evaluateJavascript(js, null);
    }

    /** Solicita cámara o micrófono desde el menú de Permisos de la app. */
    public void requestAppPermission(final String kind) {
        runOnUiThread(() -> {
            String perm = "camera".equalsIgnoreCase(kind) ? Manifest.permission.CAMERA
                : "microphone".equalsIgnoreCase(kind) ? Manifest.permission.RECORD_AUDIO : null;
            if (perm == null) return;
            if (checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) {
                notifySimplePermission(kind, true);
                return;
            }
            pendingSimplePermKind = kind.toLowerCase(Locale.ROOT);
            try {
                requestPermissions(new String[]{perm}, REQ_PERM);
            } catch (Exception e) {
                pendingSimplePermKind = null;
                notifySimplePermission(kind, false);
            }
        });
    }

    public String permissionStatusJson() {
        boolean cam = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        return "{\"camera\":\"" + (cam ? "granted" : "denied") + "\",\"microphone\":\"" + (mic ? "granted" : "denied") + "\",\"files\":\"granted\"}";
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_PERM) return;
        String simpleKind = pendingSimplePermKind;
        pendingSimplePermKind = null;
        if (simpleKind != null) {
            String perm = "camera".equals(simpleKind) ? Manifest.permission.CAMERA : Manifest.permission.RECORD_AUDIO;
            notifySimplePermission(simpleKind, checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED);
        }
        PermissionRequest req = pendingPermission;
        String[] res = pendingResources;
        pendingPermission = null;
        pendingResources = null;
        if (req == null) return;
        try {
            List<String> grant = new ArrayList<>();
            if (res != null) {
                for (String r : res) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) grant.add(r);
                    } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) grant.add(r);
                    }
                }
            }
            if (grant.isEmpty()) req.deny();
            else req.grant(grant.toArray(new String[0]));
        } catch (Exception e) {
            try { req.deny(); } catch (Exception ignored) {}
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_REF) {
            String dataUrl = null, displayName = "";
            try {
                if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                    Uri uri = data.getData();
                    String mime = getContentResolver().getType(uri);
                    if ("bg".equals(pendingPickMode)) {
                        if (mime == null || !mime.matches("(image|video)/[a-zA-Z0-9.+-]+")) mime = "image/png";
                    } else {
                        if (mime == null || !mime.matches("image/[a-zA-Z0-9.+-]+")) mime = "image/jpeg";
                    }
                    try (Cursor cur = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                        if (cur != null && cur.moveToFirst()) {
                            int ci = cur.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                            if (ci >= 0) displayName = cur.getString(ci);
                        }
                    } catch (Exception ignored) {}
                    if (displayName == null) displayName = "";
                    displayName = displayName.trim();
                    if (displayName.isEmpty() || displayName.matches("\\d+")) {
                        boolean vid = mime != null && mime.startsWith("video/");
                        if ("bg".equals(pendingPickMode)) displayName = vid ? "Video.mp4" : "Imagen.png";
                        else displayName = "Foto importada.jpg";
                    }
                    if ("qr".equals(pendingPickMode)) {
                        // QR: decodificar y reducir en un hilo aparte (máx. 1280 px, PNG sin pérdida)
                        // para no bloquear la interfaz ni agotar la memoria del WebView/ANR.
                        final String qrMode = pendingPickMode, qrName = displayName;
                        final Uri qrUri = uri;
                        new Thread(() -> {
                            final String qrData = qrImageDataUrl(qrUri);
                            runOnUiThread(() -> {
                                if (qrData == null) {
                                    try { if (webView != null) webView.evaluateJavascript("window.Krea&&Krea.showToast&&Krea.showToast('No se pudo leer la imagen del código QR')", null); } catch (Exception ignored) {}
                                } else {
                                    notifyNativeImage(qrMode, qrData, qrName);
                                }
                            });
                        }, "krea-qr-decode").start();
                        return;
                    }
                    InputStream in = getContentResolver().openInputStream(uri);
                    if (in != null) {
                        ByteArrayOutputStream bos = new ByteArrayOutputStream();
                        byte[] buf = new byte[16384];
                        int total = 0, n;
                        while ((n = in.read(buf)) > 0 && total < 24 * 1024 * 1024) { bos.write(buf, 0, n); total += n; }
                        try { in.close(); } catch (Exception ignored) {}
                        if (bos.size() > 0) dataUrl = "data:" + mime + ";base64," + android.util.Base64.encodeToString(bos.toByteArray(), android.util.Base64.NO_WRAP);
                    }
                }
            } catch (Exception e) { dataUrl = null; }
            notifyNativeImage(pendingPickMode, dataUrl, displayName);
            return;
        }
        if (requestCode == REQ_GOOGLE_ACCOUNT) {
            if (resultCode == RESULT_OK && data != null) {
                String acc = data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
                if (acc == null) acc = "";
                drivePrefs().edit().putString("account_name", acc).apply();
                notifyDriveFolderChanged();
                // Tras elegir la cuenta de Google, pedir permiso a Google Drive (carpeta Krea).
                startDriveFolderPicker();
            } else {
                notifyDriveFolderChanged();
            }
            return;
        }
        if (requestCode == REQ_DRIVE_TREE) {
            try {
                if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                    Uri uri = data.getData();
                    int flags = data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    if (flags == 0) flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                    try { getContentResolver().takePersistableUriPermission(uri, flags); } catch (Exception ignored) {}
                    String name = "";
                    try {
                        String docId = DocumentsContract.getTreeDocumentId(uri);
                        Uri docUri = DocumentsContract.buildDocumentUriUsingTree(uri, docId);
                        name = queryDisplayName(docUri);
                    } catch (Exception ignored) {}
                    if (name.isEmpty()) name = queryDisplayName(uri);
                    if (name.isEmpty()) name = "Carpeta de Drive";
                    drivePrefs().edit().putString("tree_uri", uri.toString()).putString("tree_name", name).apply();
                }
            } catch (Exception ignored) {}
            notifyDriveFolderChanged();
            return;
        }
        if (requestCode == REQ_DRIVE_DEST) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri uri = data.getData();
                pendingDriveDestUri = uri;
                String name = queryDisplayName(uri);
                notifyDriveDestinationReady(true, name.isEmpty() ? "respaldo.ipv" : name);
            } else {
                notifyDriveDestinationReady(false, "Cancelado");
            }
            return;
        }
        if (requestCode != REQ_FILE) return;
        if (fileCallback == null) return;
        Uri[] result = null;
        try {
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    List<Uri> list = new ArrayList<>();
                    for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                        Uri u = data.getClipData().getItemAt(i).getUri();
                        if (u != null) list.add(u);
                    }
                    if (!list.isEmpty()) result = list.toArray(new Uri[0]);
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
        } catch (Exception e) {
            result = null;
        }
        try { fileCallback.onReceiveValue(result); } catch (Exception ignored) {}
        fileCallback = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            // Guarda el proyecto y la sesión (editor abierto) antes de pausar el WebView
            try { webView.evaluateJavascript("window.Krea&&Krea.onAppPause&&Krea.onAppPause()", null); } catch (Exception ignored) {}
            try { webView.onPause(); } catch (Exception ignored) {}
            try { webView.pauseTimers(); } catch (Exception ignored) {}
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            try { webView.resumeTimers(); } catch (Exception ignored) {}
            try { webView.onResume(); } catch (Exception ignored) {}
            try { webView.evaluateJavascript("window.Krea&&Krea.onAppResume&&Krea.onAppResume()", null); } catch (Exception ignored) {}
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (webView != null && level >= TRIM_MEMORY_RUNNING_LOW) {
            try { webView.clearCache(false); } catch (Throwable ignored) {}
            try { webView.freeMemory(); } catch (Throwable ignored) {}
        }
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        if (webView != null) {
            try { webView.clearCache(false); } catch (Throwable ignored) {}
            try { webView.freeMemory(); } catch (Throwable ignored) {}
        }
    }

    /** Entrega el botón Atrás a la app web; nunca cierra la actividad. */
    private void dispatchBackToWeb() {
        if (webView == null) return;
        String js = "(function(){try{if(window.Krea&&Krea.handleBack)return Krea.handleBack();}catch(e){}return true;})()";
        try { webView.evaluateJavascript(js, null); } catch (Exception ignored) {}
    }

    @Override
    public void onBackPressed() {
        // El botón Atrás de Android nunca cierra la app: cierra diálogos/paneles/menús
        // y, dentro de un proyecto, permanece en el lienzo aunque se pulse varias veces.
        dispatchBackToWeb();
    }

    @Override
    protected void onDestroy() {
        if (bridge != null) {
            try { bridge.cancelFile(); } catch (Exception ignored) {}
            try { bridge.cancelDriveFile(); } catch (Exception ignored) {}
        }
        if (webView != null) {
            try {
                ViewGroup parent = (ViewGroup) webView.getParent();
                if (parent != null) parent.removeView(webView);
                webView.stopLoading();
                webView.setWebChromeClient(null);
                webView.setWebViewClient(null);
                webView.destroy();
            } catch (Exception ignored) {}
            webView = null;
        }
        super.onDestroy();
    }
}
