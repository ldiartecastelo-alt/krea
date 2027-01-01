package org.krea.estudio;

/** Capa nativa Rust (JNI) de Krea: optimizaciones de bajo nivel sin cambiar las funciones de la app. */
public final class KreaRust {
    private static boolean loaded = false;
    static {
        try { System.loadLibrary("krea_rust"); loaded = true; } catch (Throwable ignored) { loaded = false; }
    }
    private KreaRust() {}
    private static native int nativeVersion();
    private static native float nativePressureCurve(float pressure, float curve);
    public static String version() { return (loaded && nativeVersion() == 1) ? "KreaRust 0.1.0" : "Rust no disponible"; }
    public static float pressureCurve(float pressure, float curve) {
        if (!loaded) return pressure;
        try { return nativePressureCurve(pressure, curve); } catch (Throwable t) { return pressure; }
    }
}
