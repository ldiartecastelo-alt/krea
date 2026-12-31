package org.krea.estudio;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.Base64;
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Motor de dibujo nativo (Opción 2 · fase 1) para Krea.
 * La interfaz sigue siendo la web (WebView transparente encima); esta vista, situada
 * detrás, pinta el lienzo con Skia/Canvas nativo, gestiona los trazos de pincel/borrador
 * (sellos, presión, dinámica de velocidad, espaciado y estabilizador) y el pellizco de
 * zoom/paneo/rotación. Al soltar un trazo exporta la máscara PNG a JavaScript para que
 * el documento, las capas y el historial sigan siendo la fuente de verdad.
 */
public class KreaNativeView extends View {
    public interface Callback {
        void onStroke(String dataUrl, boolean isEraser, float opacity, int bx, int by, int bw, int bh);
        void onTransform(float zoom, float panX, float panY, float rot);
    }

    private Callback callback;
    private boolean active = false;
    private boolean interactive = false;

    // Geometría (CSS px; se multiplica por density al dibujar)
    private float density = 1f;
    private float lcx = 0f, lcy = 0f;       // centro de layout del stage (sin paneo)
    private float panX = 0f, panY = 0f;
    private float stageW = 100f, stageH = 100f;
    private float zoom = 1f, rot = 0f;
    private int docW = 1, docH = 1;
    private int editorBg = 0xFF14171C;
    private int workspaceBg = 0xFF9A9DA0;
    private float wsX = 0f, wsY = 0f, wsW = 0f, wsH = 0f;
    private float[] blockers = new float[0];

    // Bitmaps del documento
    private Bitmap snap, strokeBmp, compBmp;
    private Canvas strokeCv, compCv;
    private boolean strokeActive = false;

    // Pincel
    private int brushColor = 0xFF111827;
    private float brushSize = 24f, brushOpacity = 1f, brushHardness = 0.8f, brushFlow = 1f, brushSpacing = 0.1f;
    private boolean pressureOn = true, eraser = false;
    private float pressureMin = 0.2f, pressureOpacityMin = 1f, thickToSpeed = 0f, opToSpeed = 0f, stabilizer = 0.3f;
    private int brushShape = 0; // 0 = redonda

    private final Paint bmpPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint bgPaint = new Paint();
    private final Paint compPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint clearPaint = new Paint();
    private final Rect srcRect = new Rect();
    private final RectF dstRect = new RectF();
    private final Matrix matrix = new Matrix();
    private final Map<String, Bitmap> stampCache = new HashMap<>();

    // Estado del trazo
    private double accum = 0;
    private float smoothX = 0f, smoothY = 0f, lastInX = 0f, lastInY = 0f;
    private float lastDrawX = 0f, lastDrawY = 0f;
    private long lastTime = 0L;
    private float speed = 0f, pressureSmooth = 0.78f;
    private float sumP = 0f, sumK = 0f;
    private int nPts = 0;
    private boolean hasLastDraw = false;
    private float liveOpacity = 1f;
    private float strokeMinX = 0f, strokeMinY = 0f, strokeMaxX = 0f, strokeMaxY = 0f;

    // Táctil
    private boolean touchSession = false;
    private int mode = 0; // 0 ninguno, 1 trazo, 2 pellizco, 3 esperando a levantar dedos tras pellizco
    private int activePointerId = -1;
    private int pinchId0 = -1, pinchId1 = -1;
    private float pinchStartDist = 1f, pinchAngle0 = 0f, pinchZoom0 = 1f, pinchRot0 = 0f;
    private float pinchPanX0 = 0f, pinchPanY0 = 0f, pinchCx0 = 0f, pinchCy0 = 0f;
    private float pinchFDist = 1f, pinchFAng = 0f, pinchLastAng = 0f;
    private boolean pinchStarted = false;
    private long lastTransformNotify = 0L;

    public KreaNativeView(Context ctx) {
        super(ctx);
        setBackgroundColor(Color.TRANSPARENT);
        clearPaint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        compPaint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_OUT));
    }

    public void setCallback(Callback cb) { this.callback = cb; }
    public boolean isActive() { return active; }

    public void setActive(boolean on) {
        active = on;
        if (!on) { strokeActive = false; touchSession = false; mode = 0; }
        invalidate();
    }

    public void setInteractive(boolean on) { interactive = on; }

    public void setBlockers(String json) {
        try {
            JSONArray arr = new JSONArray(json == null ? "[]" : json);
            float[] b = new float[arr.length() * 4];
            for (int i = 0; i < arr.length(); i++) {
                JSONArray r = arr.getJSONArray(i);
                b[i * 4] = (float) r.optDouble(0, 0);
                b[i * 4 + 1] = (float) r.optDouble(1, 0);
                b[i * 4 + 2] = (float) r.optDouble(2, 0);
                b[i * 4 + 3] = (float) r.optDouble(3, 0);
            }
            blockers = b;
        } catch (Exception e) { blockers = new float[0]; }
    }

    public void setView(String json) {
        try {
            JSONObject o = new JSONObject(json);
            density = Math.max(0.5f, (float) o.optDouble("density", density));
            lcx = (float) o.optDouble("lcx", lcx);
            lcy = (float) o.optDouble("lcy", lcy);
            panX = (float) o.optDouble("panX", panX);
            panY = (float) o.optDouble("panY", panY);
            stageW = Math.max(1f, (float) o.optDouble("stageW", stageW));
            stageH = Math.max(1f, (float) o.optDouble("stageH", stageH));
            zoom = Math.max(0.1f, (float) o.optDouble("zoom", zoom));
            rot = (float) o.optDouble("rot", rot);
            int nw = Math.max(1, o.optInt("docW", docW));
            int nh = Math.max(1, o.optInt("docH", docH));
            if (nw != docW || nh != docH) { docW = nw; docH = nh; allocateDoc(); }
            editorBg = parseColor(o.optString("editorBg", "#14171c"), editorBg);
            workspaceBg = parseColor(o.optString("workspaceBg", "#9a9da0"), workspaceBg);
            wsX = (float) o.optDouble("wsX", wsX); wsY = (float) o.optDouble("wsY", wsY);
            wsW = (float) o.optDouble("wsW", wsW); wsH = (float) o.optDouble("wsH", wsH);
            invalidate();
        } catch (Exception ignored) {}
    }

    public void setBrush(String json) {
        try {
            JSONObject o = new JSONObject(json);
            brushColor = parseColor(o.optString("color", "#111827"), brushColor);
            brushSize = Math.max(1f, (float) o.optDouble("size", brushSize));
            brushOpacity = clamp((float) o.optDouble("opacity", brushOpacity), 0.01f, 1f);
            brushHardness = clamp((float) o.optDouble("hardness", brushHardness), 0f, 1f);
            brushFlow = clamp((float) o.optDouble("flow", brushFlow), 0.02f, 1f);
            brushSpacing = Math.max(0.01f, Math.min(1f, (float) o.optDouble("spacing", 0.1f)));
            pressureOn = o.optBoolean("pressure", true);
            eraser = o.optBoolean("eraser", false);
            pressureMin = clamp((float) o.optDouble("pressureMin", pressureMin), 0.04f, 1f);
            pressureOpacityMin = clamp((float) o.optDouble("pressureOpacityMin", pressureOpacityMin), 0.02f, 1f);
            thickToSpeed = (float) o.optDouble("thicknessToSpeed", 0.0);
            opToSpeed = (float) o.optDouble("opacityToSpeed", 0.0);
            stabilizer = clamp((float) o.optDouble("stabilizer", 0.3), 0f, 1f);
            brushShape = o.optInt("shape", 0);
        } catch (Exception ignored) {}
    }

    public void setDocument(String dataUrl, int w, int h) {
        try {
            if (w > 0 && h > 0 && (w != docW || h != docH)) { docW = w; docH = h; allocateDoc(); }
            if (dataUrl == null || dataUrl.isEmpty()) return;
            int comma = dataUrl.indexOf(',');
            String b64 = comma >= 0 ? dataUrl.substring(comma + 1) : dataUrl;
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            Bitmap decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (decoded == null) return;
            // El bitmap debe ser mutable para poder aplicar los trazos nativos encima
            Bitmap mutable = Bitmap.createBitmap(docW, docH, Bitmap.Config.ARGB_8888);
            Canvas mc = new Canvas(mutable);
            mc.drawBitmap(decoded, null, new Rect(0, 0, docW, docH), bmpPaint);
            decoded.recycle();
            if (snap != null) snap.recycle();
            snap = mutable;
            if (strokeBmp == null) allocateDoc();
            invalidate();
        } catch (Exception ignored) {}
    }

    public void clearStroke() {
        strokeActive = false;
        if (strokeCv != null) strokeCv.drawRect(0, 0, docW, docH, clearPaint);
        invalidate();
    }

    private static float clamp(float v, float a, float b) { return v < a ? a : (v > b ? b : v); }

    private static int parseColor(String s, int fallback) {
        try {
            String h = s == null ? "" : s.trim();
            if (h.startsWith("#")) {
                if (h.length() == 4) h = "#" + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2) + h.charAt(3) + h.charAt(3);
                if (h.length() == 7) return Color.parseColor(h);
                if (h.length() == 9) return Color.parseColor(h);
            }
            if (h.startsWith("rgb")) {
                String[] p = h.replaceAll("[^0-9,.]", "").split(",");
                if (p.length >= 3) return Color.rgb((int) Float.parseFloat(p[0]), (int) Float.parseFloat(p[1]), (int) Float.parseFloat(p[2]));
            }
        } catch (Exception ignored) {}
        return fallback;
    }

    private void allocateDoc() {
        if (docW <= 1 || docH <= 1) return;
        try {
            if (strokeBmp != null) strokeBmp.recycle();
            strokeBmp = Bitmap.createBitmap(docW, docH, Bitmap.Config.ARGB_8888);
            strokeCv = new Canvas(strokeBmp);
            if (compBmp != null) { compBmp.recycle(); compBmp = null; compCv = null; }
        } catch (OutOfMemoryError e) { strokeBmp = null; strokeCv = null; }
    }

    // ---------------------------------------------------------------------
    // Transformaciones CSS (viewport) <-> documento
    // ---------------------------------------------------------------------
    private float centerCssX() { return lcx + panX; }
    private float centerCssY() { return lcy + panY; }
    private float scaleX() { return (stageW / (float) docW) * zoom; }
    private float scaleY() { return (stageH / (float) docH) * zoom; }

    private float[] screenToDoc(float xPx, float yPx) {
        float x = xPx / density - centerCssX(), y = yPx / density - centerCssY();
        double a = Math.toRadians(rot), c = Math.cos(a), s = Math.sin(a);
        float rx = (float) (x * c + y * s);
        float ry = (float) (-x * s + y * c);
        float dx = rx / Math.max(0.0001f, scaleX()) + docW / 2f;
        float dy = ry / Math.max(0.0001f, scaleY()) + docH / 2f;
        return new float[]{clamp(dx, -docW, docW * 2f), clamp(dy, -docH, docH * 2f)};
    }

    private boolean insideStage(float xPx, float yPx) {
        float x = xPx / density - centerCssX(), y = yPx / density - centerCssY();
        double a = Math.toRadians(-rot), c = Math.cos(a), s = Math.sin(a);
        float rx = (float) (x * c - y * s) / zoom;
        float ry = (float) (x * s + y * c) / zoom;
        float lx = rx + stageW / 2f, ly = ry + stageH / 2f;
        return lx >= 0 && lx <= stageW && ly >= 0 && ly <= stageH;
    }

    private boolean inBlocker(float xCss, float yCss) {
        for (int i = 0; i + 3 < blockers.length; i += 4) {
            if (xCss >= blockers[i] && xCss <= blockers[i + 2] && yCss >= blockers[i + 1] && yCss <= blockers[i + 3]) return true;
        }
        return false;
    }

    public boolean shouldHandleTouch(float xPx, float yPx) {
        if (!active || !interactive) return false;
        float xCss = xPx / density, yCss = yPx / density;
        if (inBlocker(xCss, yCss)) return false;
        return insideStage(xPx, yPx);
    }

    // ---------------------------------------------------------------------
    // Dibujo nativo
    // ---------------------------------------------------------------------
    @Override
    protected void onDraw(Canvas canvas) {
        if (!active) return;
        canvas.drawColor(editorBg);
        if (wsW > 0 && wsH > 0) {
            bgPaint.setColor(workspaceBg);
            canvas.drawRect(wsX * density, wsY * density, (wsX + wsW) * density, (wsY + wsH) * density, bgPaint);
        }
        if (snap == null || strokeBmp == null) return;
        float cx = centerCssX() * density, cy = centerCssY() * density;
        float sx = scaleX() * density, sy = scaleY() * density;
        canvas.save();
        canvas.translate(cx, cy);
        if (Math.abs(rot) > 0.001f) canvas.rotate(rot);
        canvas.scale(sx, sy);
        canvas.translate(-docW / 2f, -docH / 2f);
        if (strokeActive && mode == 1 && eraser) {
            if (compBmp == null) {
                try { compBmp = Bitmap.createBitmap(docW, docH, Bitmap.Config.ARGB_8888); compCv = new Canvas(compBmp); } catch (OutOfMemoryError e) { compBmp = null; compCv = null; }
            }
            if (compBmp != null) {
                compCv.drawBitmap(snap, 0, 0, null);
                Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                p.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_OUT));
                p.setAlpha(Math.round(clamp(liveOpacity, 0.005f, 1f) * 255f));
                compCv.drawBitmap(strokeBmp, 0, 0, p);
                canvas.drawBitmap(compBmp, 0, 0, bmpPaint);
            }
        } else {
            canvas.drawBitmap(snap, 0, 0, bmpPaint);
            if (strokeActive && mode == 1) {
                bmpPaint.setAlpha(Math.round(clamp(liveOpacity, 0.005f, 1f) * 255f));
                canvas.drawBitmap(strokeBmp, 0, 0, bmpPaint);
                bmpPaint.setAlpha(255);
            }
        }
        canvas.restore();
    }

    // ---------------------------------------------------------------------
    // Sellos / motor de pincel
    // ---------------------------------------------------------------------
    private Bitmap getStamp(int color) {
        int hKey = Math.round(clamp(brushHardness, 0f, 1f) * 100f);
        String key = Integer.toHexString(color) + "|" + hKey + "|" + brushShape;
        Bitmap cached = stampCache.get(key);
        if (cached != null) return cached;
        final int S = 256;
        Bitmap b = Bitmap.createBitmap(S, S, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int r = (color >> 16) & 0xff, g = (color >> 8) & 0xff, bl = color & 0xff, a = (color >>> 24) & 0xff;
        float cx = S / 2f, rad = S / 2f - 2f;
        if (brushShape == 1) {
            p.setColor(color);
            c.drawRect(cx - rad * 0.9f, cx - rad * 0.9f, cx + rad * 0.9f, cx + rad * 0.9f, p);
        } else if (brushHardness >= 0.985f) {
            p.setColor(color);
            c.drawCircle(cx, cx, rad, p);
        } else {
            float h = clamp(brushHardness, 0.02f, 0.98f);
            int c0 = Color.argb(a, r, g, bl);
            int cm = Color.argb(Math.round(a * 0.62f), r, g, bl);
            int ce = Color.argb(0, r, g, bl);
            RadialGradient grad = new RadialGradient(cx, cx, rad, new int[]{c0, c0, cm, ce},
                new float[]{0f, Math.min(0.94f, h * 0.82f), Math.min(0.975f, h * 0.96f), 1f}, Shader.TileMode.CLAMP);
            p.setShader(grad);
            c.drawCircle(cx, cx, rad, p);
        }
        if (stampCache.size() > 12) stampCache.clear();
        stampCache.put(key, b);
        return b;
    }

    private float pressureOf(MotionEvent ev, int index) {
        int tool = ev.getToolType(index);
        if (!pressureOn) return 1f;
        float raw = ev.getPressure(index);
        float p;
        if (tool == MotionEvent.TOOL_TYPE_STYLUS) p = raw > 0f ? clamp(raw, 0.02f, 1f) : 0.5f;
        else if (tool == MotionEvent.TOOL_TYPE_FINGER) p = (raw > 0f && raw < 1f) ? clamp(raw, 0.05f, 1f) : 0.78f;
        else p = 0.78f;
        return clamp(Math.round(p * 100f) / 100f, 0.02f, 1f);
    }

    private float speedNorm() { return Math.max(420f, 1400f * (docW / 900f)); }

    private float compositeOpacity() {
        float op = clamp(brushOpacity, 0.01f, 1f);
        if (nPts > 0) {
            float avgP = sumP / nPts, avgK = sumK / nPts;
            if (pressureOn) op *= pressureOpacityMin + (1f - pressureOpacityMin) * avgP;
            if (opToSpeed != 0f) {
                if (opToSpeed > 0f) op *= (1f - (opToSpeed / 100f) * 0.75f * (1f - avgK));
                else op *= (1f - ((-opToSpeed) / 100f) * 0.9f * avgK);
            }
        }
        return clamp(op, 0.005f, 1f);
    }

    private void stampAt(float x, float y, float pressure, float kSp) {
        if (strokeCv == null) return;
        float pFactor = (pressureOn) ? (pressureMin + (1f - pressureMin) * clamp(pressure, 0f, 1f)) : 1f;
        float radius = Math.max(0.35f, (brushSize / 2f) * pFactor);
        if (kSp > 0.001f && thickToSpeed != 0f) {
            if (thickToSpeed > 0f) radius *= clamp(1f + (thickToSpeed / 100f) * kSp * 0.85f, 0.15f, 2.2f);
            else radius *= clamp(1f - ((-thickToSpeed) / 100f) * kSp * 0.85f, 0.15f, 1f);
        }
        Bitmap stamp = getStamp(eraser ? 0xFF000000 : brushColor);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        p.setAlpha(Math.round(clamp(brushFlow, 0.02f, 1f) * 255f));
        srcRect.set(0, 0, stamp.getWidth(), stamp.getHeight());
        dstRect.set(x - radius, y - radius, x + radius, y + radius);
        if (dstRect.left < strokeMinX) strokeMinX = dstRect.left;
        if (dstRect.top < strokeMinY) strokeMinY = dstRect.top;
        if (dstRect.right > strokeMaxX) strokeMaxX = dstRect.right;
        if (dstRect.bottom > strokeMaxY) strokeMaxY = dstRect.bottom;
        strokeCv.drawBitmap(stamp, srcRect, dstRect, p);
    }

    private void addPoint(float dx, float dy, float pressure, long now) {
        if (strokeCv == null) return;
        if (!hasLastDraw) {
            smoothX = dx; smoothY = dy; lastInX = dx; lastInY = dy; lastTime = now;
            pressureSmooth = pressure;
            sumP += pressure; sumK += 0f; nPts++;
            stampAt(dx, dy, pressure, 0f);
            lastDrawX = dx; lastDrawY = dy; hasLastDraw = true;
            liveOpacity = compositeOpacity();
            return;
        }
        long dt = Math.max(1L, now - lastTime);
        float rawSpeed = (float) (Math.hypot(dx - lastInX, dy - lastInY) / dt * 1000.0);
        speed = speed * 0.5f + rawSpeed * 0.5f;
        float strength = clamp(stabilizer, 0f, 1f) * 0.94f;
        float factor = strength <= 0.001f ? 1f : Math.max(0.06f, 1f - strength);
        float sx = smoothX + (dx - smoothX) * factor;
        float sy = smoothY + (dy - smoothY) * factor;
        smoothX = sx; smoothY = sy; lastInX = dx; lastInY = dy; lastTime = now;
        pressureSmooth = pressureSmooth * 0.55f + pressure * 0.45f;
        float pUse = clamp(pressureSmooth, 0.02f, 1f);
        float kSp = clamp(speed / speedNorm(), 0f, 1f);
        sumP += pUse; sumK += kSp; nPts++;
        float ddx = sx - lastDrawX, ddy = sy - lastDrawY;
        float dist = (float) Math.hypot(ddx, ddy);
        if (dist < 0.001f) return;
        float spacing = Math.max(0.5f, brushSize * clamp(brushSpacing, 0.01f, 1f));
        double d = spacing - accum;
        if (d <= 0) d = spacing;
        if (d <= dist) {
            double lastD = d;
            while (lastD <= dist) {
                float u = (float) (lastD / dist);
                stampAt(lastDrawX + ddx * u, lastDrawY + ddy * u, pUse, kSp);
                lastD += spacing;
            }
            accum = dist - (lastD - spacing);
        } else {
            accum += dist;
        }
        lastDrawX = sx; lastDrawY = sy;
        liveOpacity = compositeOpacity();
    }

    private void beginStroke(MotionEvent ev, int index) {
        if (strokeCv == null) return;
        strokeCv.drawRect(0, 0, docW, docH, clearPaint);
        accum = 0; speed = 0f; sumP = 0f; sumK = 0f; nPts = 0; hasLastDraw = false;
        strokeMinX = Float.POSITIVE_INFINITY; strokeMinY = Float.POSITIVE_INFINITY;
        strokeMaxX = Float.NEGATIVE_INFINITY; strokeMaxY = Float.NEGATIVE_INFINITY;
        liveOpacity = clamp(brushOpacity, 0.01f, 1f);
        strokeActive = true;
        float[] d = screenToDoc(ev.getX(index), ev.getY(index));
        addPoint(d[0], d[1], pressureOf(ev, index), ev.getEventTime());
        invalidate();
    }

    private void moveStroke(MotionEvent ev, int index) {
        if (!strokeActive) return;
        int hs = ev.getHistorySize();
        for (int h = 0; h < hs; h++) {
            float[] d = screenToDoc(ev.getHistoricalX(index, h), ev.getHistoricalY(index, h));
            addPoint(d[0], d[1], pressureOf(ev, index), ev.getHistoricalEventTime(h));
        }
        float[] d = screenToDoc(ev.getX(index), ev.getY(index));
        addPoint(d[0], d[1], pressureOf(ev, index), ev.getEventTime());
        invalidate();
    }

    private void finishStroke() {
        if (!strokeActive || strokeBmp == null) { strokeActive = false; return; }
        liveOpacity = compositeOpacity();
        if (snap != null) {
            Canvas sc = new Canvas(snap);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            if (eraser) p.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_OUT));
            p.setAlpha(Math.round(clamp(liveOpacity, 0.005f, 1f) * 255f));
            sc.drawBitmap(strokeBmp, 0, 0, p);
        }
        strokeActive = false;
        invalidate();
        try {
            int bx = Math.max(0, (int) Math.floor(strokeMinX) - 2);
            int by = Math.max(0, (int) Math.floor(strokeMinY) - 2);
            int ex = Math.min(docW, (int) Math.ceil(strokeMaxX) + 2);
            int ey = Math.min(docH, (int) Math.ceil(strokeMaxY) + 2);
            int bw = ex - bx, bh = ey - by;
            if (bw > 0 && bh > 0) {
                // Solo se exporta el rectángulo tocado por el trazo (menos PNG/base64 y
                // menos trabajo para JS al incorporarlo a la capa y al historial).
                Bitmap crop = Bitmap.createBitmap(strokeBmp, bx, by, bw, bh);
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                crop.compress(Bitmap.CompressFormat.PNG, 100, bos);
                crop.recycle();
                String dataUrl = "data:image/png;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                if (callback != null) callback.onStroke(dataUrl, eraser, liveOpacity, bx, by, bw, bh);
            }
        } catch (Exception ignored) {}
        if (strokeCv != null) strokeCv.drawRect(0, 0, docW, docH, clearPaint);
    }

    private void cancelStroke() {
        strokeActive = false;
        if (strokeCv != null) strokeCv.drawRect(0, 0, docW, docH, clearPaint);
        invalidate();
    }

    // ---------------------------------------------------------------------
    // Pellizco nativo (zoom, paneo, rotación)
    // ---------------------------------------------------------------------
    private float[] pointerCss(MotionEvent ev, int id) {
        int idx = ev.findPointerIndex(id);
        if (idx < 0) return null;
        return new float[]{ev.getX(idx) / density, ev.getY(idx) / density};
    }

    private void beginPinch(MotionEvent ev) {
        pinchId0 = ev.getPointerId(0);
        pinchId1 = ev.getPointerId(1);
        float[] a = pointerCss(ev, pinchId0), b = pointerCss(ev, pinchId1);
        if (a == null || b == null) { mode = 3; return; }
        pinchStartDist = Math.max(1f, (float) Math.hypot(a[0] - b[0], a[1] - b[1]));
        pinchAngle0 = (float) Math.atan2(b[1] - a[1], b[0] - a[0]);
        pinchZoom0 = zoom; pinchRot0 = rot; pinchPanX0 = panX; pinchPanY0 = panY;
        pinchCx0 = (a[0] + b[0]) / 2f; pinchCy0 = (a[1] + b[1]) / 2f;
        pinchFDist = pinchStartDist; pinchFAng = pinchAngle0; pinchLastAng = pinchAngle0;
        pinchStarted = false;
        mode = 2;
    }

    private void movePinch(MotionEvent ev) {
        float[] a = pointerCss(ev, pinchId0), b = pointerCss(ev, pinchId1);
        if (a == null || b == null) return;
        float dist = Math.max(1f, (float) Math.hypot(a[0] - b[0], a[1] - b[1]));
        float ang = (float) Math.atan2(b[1] - a[1], b[0] - a[0]);
        float cx = (a[0] + b[0]) / 2f, cy = (a[1] + b[1]) / 2f;
        float dRaw = ang - pinchAngle0;
        while (dRaw > Math.PI) dRaw -= Math.PI * 2;
        while (dRaw < -Math.PI) dRaw += Math.PI * 2;
        float movedDist = Math.abs(dist - pinchStartDist);
        float movedAng = (float) Math.abs(Math.toDegrees(dRaw));
        float movedCenter = (float) Math.hypot(cx - pinchCx0, cy - pinchCy0);
        if (!pinchStarted) {
            if (movedDist < 6f && movedAng < 3f && movedCenter < 6f) return;
            pinchStarted = true;
            pinchZoom0 = zoom; pinchRot0 = rot; pinchPanX0 = panX; pinchPanY0 = panY;
            pinchStartDist = dist; pinchAngle0 = ang; pinchCx0 = cx; pinchCy0 = cy;
            pinchFDist = dist; pinchFAng = ang; pinchLastAng = ang;
            return;
        }
        pinchFDist = pinchFDist * 0.12f + dist * 0.88f;
        float dAng = ang - pinchLastAng;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng < -Math.PI) dAng += Math.PI * 2;
        pinchLastAng = ang;
        pinchFAng += dAng * 0.82f;
        float dRot = pinchFAng - pinchAngle0;
        float ratioRaw = clamp(pinchFDist / pinchStartDist, 0.2f, 5f);
        float newZoom = clamp(pinchZoom0 * (float) Math.pow(ratioRaw, 0.96), 0.5f, 8f);
        float newRot = pinchRot0 + (float) Math.toDegrees(dRot) * 0.95f;
        float ratio = newZoom / pinchZoom0;
        float v0x = pinchCx0 - (lcx + pinchPanX0), v0y = pinchCy0 - (lcy + pinchPanY0);
        double cd = Math.cos(dRot), sd = Math.sin(dRot);
        float newPanX = cx - lcx - (float) (ratio * (v0x * cd - v0y * sd));
        float newPanY = cy - lcy - (float) (ratio * (v0x * sd + v0y * cd));
        zoom = newZoom; rot = newRot; panX = newPanX; panY = newPanY;
        invalidate();
        long now = System.currentTimeMillis();
        if (callback != null && now - lastTransformNotify > 16) {
            lastTransformNotify = now;
            callback.onTransform(zoom, panX, panY, rot);
        }
    }

    // ---------------------------------------------------------------------
    // Eventos táctiles (reenviados por MainActivity cuando el toque cae en el lienzo)
    // ---------------------------------------------------------------------
    public boolean handleTouch(MotionEvent ev) {
        int action = ev.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            touchSession = true; mode = 1; strokeActive = false;
            activePointerId = ev.getPointerId(0);
            beginStroke(ev, ev.getActionIndex());
            return true;
        }
        if (!touchSession) return false;
        switch (action) {
            case MotionEvent.ACTION_POINTER_DOWN:
                if (mode == 1) {
                    cancelStroke();
                    beginPinch(ev);
                } else if (mode == 2) {
                    // tercer dedo: se ignora
                }
                return true;
            case MotionEvent.ACTION_MOVE:
                if (mode == 1) {
                    int idx = ev.findPointerIndex(activePointerId);
                    if (idx >= 0) moveStroke(ev, idx);
                } else if (mode == 2 && ev.getPointerCount() >= 2) {
                    movePinch(ev);
                }
                return true;
            case MotionEvent.ACTION_POINTER_UP:
                if (mode == 2) mode = 3; // un dedo sigue apoyado: no pintar hasta levantar todo
                return true;
            case MotionEvent.ACTION_UP:
                if (mode == 1) finishStroke();
                else if (mode == 2) { /* pellizco de un solo movimiento */ }
                mode = 0; touchSession = false; activePointerId = -1;
                return true;
            case MotionEvent.ACTION_CANCEL:
                if (mode == 1) cancelStroke();
                mode = 0; touchSession = false; activePointerId = -1;
                return true;
        }
        return true;
    }
}
