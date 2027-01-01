package org.krea.estudio;

import android.app.ActivityManager;
import android.content.ContentValues;
import android.database.Cursor;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Puente local entre la app web y Android. Solo expone:
 *  - guardado por trozos de las exportaciones (MediaStore -> Descargas/Krea);
 *  - un aviso Toast nativo y datos básicos del dispositivo.
 * No hay red, cuentas ni acceso a archivos ajenos al archivo elegido por el usuario.
 */
public class KreaBridge {
    private final MainActivity activity;
    private OutputStream out;
    private Uri pendingUri;
    private File pendingFile;
    private String pendingName;
    private OutputStream driveOut;
    private String driveDestName = "";
    private InputStream driveIn;

    KreaBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public String info() {
        return Build.MANUFACTURER + " " + Build.MODEL + "|Android " + Build.VERSION.RELEASE + "|SDK " + Build.VERSION.SDK_INT;
    }

    @JavascriptInterface
    public void setChromeColor(final String hex) {
        if (hex == null) return;
        try {
            String h = hex.trim();
            if (!h.startsWith("#")) h = "#" + h;
            int color = android.graphics.Color.parseColor(h.length() == 4
                ? "#" + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2) + h.charAt(3) + h.charAt(3)
                : h);
            activity.applyChromeColor(color);
        } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void toast(final String msg) {
        if (msg == null) return;
        activity.runOnUiThread(() -> {
            try { Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show(); } catch (Exception ignored) {}
        });
    }

    /** Selector nativo de imágenes (galería/Fotos sin permisos) para la ventana de Referencia. */
    /** Memoria RAM total del dispositivo en MB (0 si no se puede leer). */
    @JavascriptInterface
    public int totalRamMb() {
        try {
            ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return 0;
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            long mb = mi.totalMem / (1024L * 1024L);
            return mb > 0 && mb < 1048576L ? (int) mb : 0;
        } catch (Throwable t) { return 0; }
    }

    @JavascriptInterface
    public boolean pickImage() {
        try { activity.pickImageFromStorage("ref"); return true; } catch (Exception e) { return false; }
    }

    /** Selector nativo de imágenes con modo explícito: ref, layer, bg o qr (importar pincel QR). */
    @JavascriptInterface
    public boolean pickImageMode(String mode) {
        try { activity.pickImageFromStorage(mode == null ? "ref" : mode); return true; } catch (Exception e) { return false; }
    }

    /** Selector nativo de imágenes para importar una foto como capa. */
    @JavascriptInterface
    public boolean pickLayerImage() {
        try { activity.pickImageFromStorage("layer"); return true; } catch (Exception e) { return false; }
    }

    /** Selector nativo de imágenes o vídeos para el Fondo / BG del Modo clip. */
    @JavascriptInterface
    public boolean pickBackgroundMedia() {
        try { activity.pickImageFromStorage("bg"); return true; } catch (Exception e) { return false; }
    }

    /** Entrega del archivo elegido en el selector nativo (evita incrustar dataURLs enormes en JS). */
    @JavascriptInterface
    public String takePickedData() { try { return activity.takePickedData(); } catch (Exception e) { return ""; } }
    @JavascriptInterface
    public String takePickedName() { try { return activity.takePickedName(); } catch (Exception e) { return ""; } }
    @JavascriptInterface
    public String takePickedMode() { try { return activity.takePickedMode(); } catch (Exception e) { return "ref"; } }

    /** Solicita permiso de cámara ("camera") o micrófono ("microphone") desde el menú Permisos. */
    @JavascriptInterface
    public void requestPermission(String kind) {
        try { activity.requestAppPermission(kind); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public String getPermissionStatus() {
        try { return activity.permissionStatusJson(); } catch (Exception e) { return "{}"; }
    }

    // ---------------------------------------------------------------------
    // Motor de dibujo nativo (Opción 2 · fase 1): puente JS -> skia/Canvas nativo
    // ---------------------------------------------------------------------
    @JavascriptInterface
    public boolean nativeEngineAvailable() { return true; }

    @JavascriptInterface
    public void setNativeActive(final boolean on) {
        try { activity.setNativeActive(on); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void setNativeView(final String json) {
        try { activity.nativeSetView(json); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void setNativeBrush(final String json) {
        try { activity.nativeSetBrush(json); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void setNativeBlockers(final String json) {
        try { activity.nativeSetBlockers(json); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void setNativeInteractive(final boolean on) {
        try { activity.nativeSetInteractive(on); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void clearNativeStroke() {
        try { activity.nativeClearStroke(); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void setNativeDocument(final String dataUrl, final int w, final int h) {
        try { activity.nativeSetDocument(dataUrl, w, h); } catch (Exception ignored) {}
    }

    /** Vibración corta para la respuesta háptica de trazos y controles. */
    @JavascriptInterface
    public void haptic(final int ms) {
        try {
            final int dur = Math.max(1, Math.min(60, ms));
            activity.runOnUiThread(() -> {
                try {
                    Vibrator v = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
                    if (v == null || !v.hasVibrator()) return;
                    if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE));
                    else v.vibrate(dur);
                } catch (Exception ignored) {}
            });
        } catch (Exception ignored) {}
    }

    // ---------------------------------------------------------------------
    // Respaldo opcional en Google Drive / carpetas elegidas por el usuario (SAF)
    // ---------------------------------------------------------------------
    @JavascriptInterface
    public boolean driveAvailable() { return true; }

    @JavascriptInterface
    public boolean chooseDriveFolder() {
        try { return activity.chooseDriveFolder(); } catch (Exception e) { return false; }
    }

    @JavascriptInterface
    public String driveFolderName() {
        try { return activity.driveFolderName(); } catch (Exception e) { return ""; }
    }

    public String driveAccountName() {
        try { return activity.driveAccountName(); } catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public void clearDriveFolder() {
        try { activity.clearDriveFolder(); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public boolean pickDriveDestination(final String filename, final String mime) {
        try { return activity.pickDriveDestination(filename, mime); } catch (Exception e) { return false; }
    }

    private OutputStream openDriveStream(android.net.Uri uri) throws Exception {
        try {
            return activity.getContentResolver().openOutputStream(uri, "wt");
        } catch (Exception e) {
            return activity.getContentResolver().openOutputStream(uri, "w");
        }
    }

    private String findChildId(android.net.Uri treeUri, String parentDocId, String displayName) {
        if (treeUri == null || parentDocId == null || displayName == null) return null;
        android.net.Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        try (Cursor c = activity.getContentResolver().query(children,
                new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                null, null, null)) {
            while (c != null && c.moveToNext()) {
                String n = c.getString(1);
                if (displayName.equals(n)) return c.getString(0);
            }
        } catch (Exception ignored) {}
        return null;
    }

    /** Abre un archivo .ipv nuevo o existente dentro de la carpeta persistida (Drive, etc.). */
    @JavascriptInterface
    public synchronized boolean beginDriveFile(final String filename, final String mime) {
        cancelDriveFile();
        try {
            android.net.Uri treeUri = activity.driveTreeUri();
            if (treeUri == null) return false;
            String safe = sanitize(filename);
            String m = (mime == null || mime.trim().isEmpty()) ? "application/json" : mime.trim();
            String parentId = DocumentsContract.getTreeDocumentId(treeUri);
            android.net.Uri parentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
            String existing = findChildId(treeUri, parentId, safe);
            android.net.Uri docUri;
            if (existing != null) {
                docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, existing);
            } else {
                docUri = DocumentsContract.createDocument(activity.getContentResolver(), parentUri, m, safe);
            }
            if (docUri == null) return false;
            OutputStream os = openDriveStream(docUri);
            if (os == null) return false;
            driveOut = os;
            driveDestName = safe;
            return true;
        } catch (Exception e) {
            cancelDriveFile();
            return false;
        }
    }

    /** Abre el destino elegido con ACTION_CREATE_DOCUMENT (normalmente Drive). */
    @JavascriptInterface
    public synchronized boolean beginPickedDriveFile() {
        cancelDriveFile();
        try {
            android.net.Uri uri = activity.takePendingDriveDestUri();
            if (uri == null) return false;
            OutputStream os = openDriveStream(uri);
            if (os == null) return false;
            String name = "";
            try (Cursor c = activity.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) name = c.getString(0);
            } catch (Exception ignored) {}
            if (name == null || name.trim().isEmpty()) name = "respaldo.ipv";
            driveOut = os;
            driveDestName = name.trim();
            return true;
        } catch (Exception e) {
            cancelDriveFile();
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean appendDriveChunk(final String base64) {
        if (driveOut == null || base64 == null) return false;
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            driveOut.write(bytes);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized String endDriveFile() {
        if (driveOut == null) return "";
        String result = "";
        try {
            driveOut.flush();
            driveOut.close();
            driveOut = null;
            result = driveDestName == null ? "" : driveDestName;
        } catch (Exception e) {
            result = "";
        }
        driveOut = null;
        driveDestName = "";
        return result;
    }

    @JavascriptInterface
    public synchronized void cancelDriveFile() {
        if (driveOut != null) {
            try { driveOut.close(); } catch (Exception ignored) {}
        }
        driveOut = null;
        driveDestName = "";
    }

    /** Lista los archivos .ipv de la carpeta de Drive elegida (SAF). */
    @JavascriptInterface
    public synchronized String listDriveFiles() {
        JSONArray arr = new JSONArray();
        try {
            android.net.Uri treeUri = activity.driveTreeUri();
            if (treeUri == null) return "[]";
            String parentId = DocumentsContract.getTreeDocumentId(treeUri);
            android.net.Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentId);
            String[] cols = new String[]{
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_SIZE,
                DocumentsContract.Document.COLUMN_LAST_MODIFIED,
                DocumentsContract.Document.COLUMN_MIME_TYPE
            };
            List<JSONObject> items = new ArrayList<>();
            try (Cursor c = activity.getContentResolver().query(children, cols, null, null, null)) {
                while (c != null && c.moveToNext()) {
                    String name = c.getString(1);
                    if (name == null) continue;
                    String lower = name.toLowerCase();
                    if (!lower.endsWith(".ipv") && !lower.endsWith(".thumb.png")) continue;
                    String mime = c.getString(4);
                    if (mime != null && DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) continue;
                    JSONObject o = new JSONObject();
                    o.put("name", name);
                    o.put("size", c.isNull(2) ? 0 : c.getLong(2));
                    o.put("modified", c.isNull(3) ? 0 : c.getLong(3));
                    items.add(o);
                }
            } catch (Exception ignored) {}
            Collections.sort(items, new Comparator<JSONObject>() {
                @Override public int compare(JSONObject a, JSONObject b) {
                    return Long.compare(b.optLong("modified", 0), a.optLong("modified", 0));
                }
            });
            for (JSONObject o : items) arr.put(o);
        } catch (Exception ignored) {}
        return arr.toString();
    }

    @JavascriptInterface
    public synchronized boolean beginReadDriveFile(final String name) {
        endReadDriveFile();
        try {
            android.net.Uri treeUri = activity.driveTreeUri();
            if (treeUri == null || name == null) return false;
            String parentId = DocumentsContract.getTreeDocumentId(treeUri);
            String id = findChildId(treeUri, parentId, name);
            if (id == null) return false;
            android.net.Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, id);
            driveIn = activity.getContentResolver().openInputStream(docUri);
            return driveIn != null;
        } catch (Exception e) {
            endReadDriveFile();
            return false;
        }
    }

    @JavascriptInterface
    public synchronized String readDriveChunk() {
        if (driveIn == null) return "";
        try {
            byte[] buf = new byte[96 * 1024];
            int n = driveIn.read(buf);
            if (n <= 0) return "";
            return Base64.encodeToString(buf, 0, n, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public synchronized void endReadDriveFile() {
        if (driveIn != null) { try { driveIn.close(); } catch (Exception ignored) {} }
        driveIn = null;
    }

    @JavascriptInterface
    public synchronized boolean deleteDriveFile(final String name) {
        try {
            android.net.Uri treeUri = activity.driveTreeUri();
            if (treeUri == null || name == null) return false;
            String parentId = DocumentsContract.getTreeDocumentId(treeUri);
            String id = findChildId(treeUri, parentId, name);
            if (id == null) return false;
            android.net.Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, id);
            return DocumentsContract.deleteDocument(activity.getContentResolver(), docUri);
        } catch (Exception e) {
            return false;
        }
    }

    private static String sanitize(String name) {
        String s = name == null ? "" : name;
        s = s.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_").trim();
        if (s.isEmpty()) s = "krea-archivo";
        if (s.length() > 120) {
            int dot = s.lastIndexOf('.');
            if (dot > 0 && s.length() - dot <= 12) s = s.substring(0, 110) + s.substring(dot);
            else s = s.substring(0, 120);
        }
        return s;
    }

    @JavascriptInterface
    public synchronized boolean beginFile(String filename, String mime) {
        cancelFile();
        String safe = sanitize(filename);
        String m = (mime == null || mime.trim().isEmpty()) ? "application/octet-stream" : mime.trim();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                v.put(MediaStore.MediaColumns.MIME_TYPE, m);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Krea");
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri uri = activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                OutputStream os = activity.getContentResolver().openOutputStream(uri);
                if (os == null) {
                    try { activity.getContentResolver().delete(uri, null, null); } catch (Exception ignored) {}
                    return false;
                }
                out = os;
                pendingUri = uri;
                pendingName = safe;
                return true;
            } else {
                File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) dir = new File(activity.getFilesDir(), "descargas");
                if (!dir.exists() && !dir.mkdirs()) return false;
                File f = new File(dir, safe);
                if (f.exists()) {
                    int dot = safe.lastIndexOf('.');
                    String base = dot > 0 ? safe.substring(0, dot) : safe;
                    String ext = dot > 0 ? safe.substring(dot) : "";
                    for (int i = 1; i < 1000; i++) {
                        f = new File(dir, base + "-" + i + ext);
                        if (!f.exists()) break;
                    }
                }
                out = new FileOutputStream(f);
                pendingFile = f;
                pendingName = f.getName();
                return true;
            }
        } catch (Exception e) {
            cancelFile();
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean appendChunk(String base64) {
        if (out == null || base64 == null) return false;
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            out.write(bytes);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized String endFile() {
        if (out == null) return "";
        String result = "";
        try {
            out.flush();
            out.close();
            out = null;
            if (pendingUri != null && Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                activity.getContentResolver().update(pendingUri, v, null, null);
                result = "Descargas/Krea/" + pendingName;
            } else if (pendingFile != null) {
                result = pendingFile.getAbsolutePath();
            }
        } catch (Exception e) {
            result = "";
        }
        pendingUri = null;
        pendingFile = null;
        pendingName = null;
        return result;
    }

    @JavascriptInterface
    public synchronized void cancelFile() {
        try { if (out != null) out.close(); } catch (Exception ignored) {}
        out = null;
        if (pendingUri != null && Build.VERSION.SDK_INT >= 29) {
            try { activity.getContentResolver().delete(pendingUri, null, null); } catch (Exception ignored) {}
        }
        if (pendingFile != null) {
            try { pendingFile.delete(); } catch (Exception ignored) {}
        }
        pendingUri = null;
        pendingFile = null;
        pendingName = null;
    }

    @JavascriptInterface
    public String rustVersion() {
        return KreaRust.version();
    }

    @JavascriptInterface
    public float rustPressure(float pressure, float curve) {
        return KreaRust.pressureCurve(pressure, curve);
    }

    @JavascriptInterface
    public float rustClamp(float value, float minv, float maxv) { return KreaRust.clamp(value, minv, maxv); }

    @JavascriptInterface
    public float rustLerp(float a, float b, float t) { return KreaRust.lerp(a, b, t); }

    @JavascriptInterface
    public int rustBlendAlpha(int dst, int src, float alpha) { return KreaRust.blendAlpha(dst, src, alpha); }

    @JavascriptInterface
    public int rustLuma(int pixel) { return KreaRust.luma(pixel); }

    @JavascriptInterface
    public int rustInvertRgb(int pixel) { return KreaRust.invertRgb(pixel); }

    @JavascriptInterface
    public int rustLerpRgb(int a, int b, float t) { return KreaRust.lerpRgb(a, b, t); }

    @JavascriptInterface
    public String rustScaleNearestBase64(String b64, int sw, int sh, int dw, int dh) {
        try {
            byte[] src = android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.scaleNearest(src, sw, sh, dw, dh);
            if (out == null) return "";
            return android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public String rustScaleBilinearBase64(String b64, int sw, int sh, int dw, int dh) {
        try {
            byte[] src = android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.scaleBilinear(src, sw, sh, dw, dh);
            return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public String rustCropBase64(String b64, int w, int h, int x, int y, int cw, int ch) {
        try {
            byte[] src = android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.crop(src, w, h, x, y, cw, ch);
            return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public String rustRotate90Base64(String b64, int w, int h, int clockwise) {
        try {
            byte[] src = android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.rotate90(src, w, h, clockwise);
            return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public String rustBlendBufferBase64(String dstB64, String srcB64, int w, int h, int mode, float opacity) {
        try {
            byte[] dst = android.util.Base64.decode(dstB64 == null ? "" : dstB64, android.util.Base64.NO_WRAP);
            byte[] src = android.util.Base64.decode(srcB64 == null ? "" : srcB64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.blendBuffer(dst, src, w, h, mode, opacity);
            return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public String rustAdjustBufferBase64(String b64, int w, int h, int op, float p1, float p2) {
        try {
            byte[] src = android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.adjustBuffer(src, w, h, op, p1, p2);
            return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public String rustStampBufferBase64(String b64, int w, int h, float cx, float cy, float radius, int color, float alpha, float hardness) {
        try {
            byte[] src = android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.stampBuffer(src, w, h, cx, cy, radius, color, alpha, hardness);
            return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public String rustStampLineBase64(String b64, int w, int h, float x0, float y0, float x1, float y1, float radius, int color, float alpha, float hardness, float spacing, float p0, float p1) {
        try {
            byte[] src = android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP);
            byte[] out = KreaRust.stampLine(src, w, h, x0, y0, x1, y1, radius, color, alpha, hardness, spacing, p0, p1);
            return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public long rustCreateBufferBase64(String b64) {
        try { return KreaRust.createBuffer(android.util.Base64.decode(b64 == null ? "" : b64, android.util.Base64.NO_WRAP)); } catch (Throwable t) { return -1; }
    }

    @JavascriptInterface
    public void rustFreeBuffer(long handle) { KreaRust.freeBuffer(handle); }

    @JavascriptInterface
    public String rustReadBufferBase64(long handle) {
        try { byte[] out = KreaRust.readBuffer(handle); return out == null ? "" : android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP); } catch (Throwable t) { return ""; }
    }

    @JavascriptInterface
    public int rustStampLineHandle(long handle, int w, int h, float x0, float y0, float x1, float y1, float radius, int color, float alpha, float hardness, float spacing, float p0, float p1) {
        return KreaRust.stampLineHandle(handle, w, h, x0, y0, x1, y1, radius, color, alpha, hardness, spacing, p0, p1);
    }
}
