package org.krea.estudio;

/** Capa nativa Rust (JNI) de Krea: mismas funciones de la app, cálculo de bajo nivel optimizado. */
public final class KreaRust {
    private static boolean loaded = false;
    static {
        try { System.loadLibrary("krea_rust"); loaded = true; } catch (Throwable ignored) { loaded = false; }
    }
    private KreaRust() {}
    private static native int nativeVersion();
    private static native float nativePressureCurve(float pressure, float curve);
    private static native float nativeClamp(float value, float minv, float maxv);
    private static native float nativeLerp(float a, float b, float t);
    private static native int nativeBlendAlpha(int dst, int src, float alpha);
    private static native int nativeLuma(int pixel);
    private static native int nativeInvertRgb(int pixel);
    private static native int nativeLerpRgb(int a, int b, float t);
    private static native byte[] nativeScaleNearest(byte[] rgba, int sw, int sh, int dw, int dh);
    private static native byte[] nativeScaleBilinear(byte[] rgba, int sw, int sh, int dw, int dh);
    private static native byte[] nativeCrop(byte[] rgba, int w, int h, int x, int y, int cw, int ch);
    private static native byte[] nativeRotate90(byte[] rgba, int w, int h, int clockwise);
    private static native byte[] nativeBlendBuffer(byte[] dst, byte[] src, int w, int h, int mode, float opacity);
    private static native byte[] nativeAdjustBuffer(byte[] src, int w, int h, int op, float p1, float p2);
    private static native byte[] nativeStampBuffer(byte[] src, int w, int h, float cx, float cy, float radius, int color, float alpha, float hardness);
    private static native byte[] nativeStampLine(byte[] src, int w, int h, float x0, float y0, float x1, float y1, float radius, int color, float alpha, float hardness, float spacing, float pressure0, float pressure1);
    private static native long nativeCreateBuffer(byte[] src);
    private static native void nativeFreeBuffer(long handle);
    private static native byte[] nativeReadBuffer(long handle);
    private static native int nativeStampLineHandle(long handle, int w, int h, float x0, float y0, float x1, float y1, float radius, int color, float alpha, float hardness, float spacing, float p0, float p1);
    public static int luma(int pixel) { if (!loaded) return pixel; try { return nativeLuma(pixel); } catch (Throwable t) { return pixel; } }
    public static int invertRgb(int pixel) { if (!loaded) return pixel; try { return nativeInvertRgb(pixel); } catch (Throwable t) { return pixel; } }
    public static int lerpRgb(int a, int b, float t) { if (!loaded) return a; try { return nativeLerpRgb(a, b, t); } catch (Throwable th) { return a; } }
    public static byte[] scaleNearest(byte[] rgba, int sw, int sh, int dw, int dh) {
        if (!loaded) return null;
        try { return nativeScaleNearest(rgba, sw, sh, dw, dh); } catch (Throwable t) { return null; }
    }
    public static byte[] scaleBilinear(byte[] rgba, int sw, int sh, int dw, int dh) { if (!loaded) return null; try { return nativeScaleBilinear(rgba, sw, sh, dw, dh); } catch (Throwable t) { return null; } }
    public static byte[] crop(byte[] rgba, int w, int h, int x, int y, int cw, int ch) { if (!loaded) return null; try { return nativeCrop(rgba, w, h, x, y, cw, ch); } catch (Throwable t) { return null; } }
    public static byte[] rotate90(byte[] rgba, int w, int h, int clockwise) { if (!loaded) return null; try { return nativeRotate90(rgba, w, h, clockwise); } catch (Throwable t) { return null; } }
    public static byte[] blendBuffer(byte[] dst, byte[] src, int w, int h, int mode, float opacity) { if (!loaded) return null; try { return nativeBlendBuffer(dst, src, w, h, mode, opacity); } catch (Throwable t) { return null; } }
    public static byte[] adjustBuffer(byte[] src, int w, int h, int op, float p1, float p2) { if (!loaded) return null; try { return nativeAdjustBuffer(src, w, h, op, p1, p2); } catch (Throwable t) { return null; } }
    public static byte[] stampBuffer(byte[] src, int w, int h, float cx, float cy, float radius, int color, float alpha, float hardness) { if (!loaded) return null; try { return nativeStampBuffer(src, w, h, cx, cy, radius, color, alpha, hardness); } catch (Throwable t) { return null; } }
    public static byte[] stampLine(byte[] src, int w, int h, float x0, float y0, float x1, float y1, float radius, int color, float alpha, float hardness, float spacing, float p0, float p1) { if (!loaded) return null; try { return nativeStampLine(src, w, h, x0, y0, x1, y1, radius, color, alpha, hardness, spacing, p0, p1); } catch (Throwable t) { return null; } }
    public static long createBuffer(byte[] src) { if (!loaded) return -1; try { return nativeCreateBuffer(src); } catch (Throwable t) { return -1; } }
    public static void freeBuffer(long h) { if (!loaded) return; try { nativeFreeBuffer(h); } catch (Throwable t) {} }
    public static byte[] readBuffer(long h) { if (!loaded) return null; try { return nativeReadBuffer(h); } catch (Throwable t) { return null; } }
    public static int stampLineHandle(long h, int w, int ht, float x0, float y0, float x1, float y1, float radius, int color, float alpha, float hardness, float spacing, float p0, float p1) { if (!loaded) return 0; try { return nativeStampLineHandle(h, w, ht, x0, y0, x1, y1, radius, color, alpha, hardness, spacing, p0, p1); } catch (Throwable t) { return 0; } }
    public static String version() { return (loaded && nativeVersion() == 1) ? "KreaRust 1.0.0" : "Rust no disponible"; }
    public static float pressureCurve(float pressure, float curve) {
        if (!loaded) return pressure;
        try { return nativePressureCurve(pressure, curve); } catch (Throwable t) { return pressure; }
    }
    public static float clamp(float value, float minv, float maxv) {
        if (!loaded) return Math.max(minv, Math.min(maxv, value));
        try { return nativeClamp(value, minv, maxv); } catch (Throwable t) { return Math.max(minv, Math.min(maxv, value)); }
    }
    public static float lerp(float a, float b, float t) {
        if (!loaded) return a + (b - a) * Math.max(0f, Math.min(1f, t));
        try { return nativeLerp(a, b, t); } catch (Throwable t2) { return a + (b - a) * t; }
    }
    public static int blendAlpha(int dst, int src, float alpha) {
        if (!loaded) return src;
        try { return nativeBlendAlpha(dst, src, alpha); } catch (Throwable t) { return src; }
    }
}
