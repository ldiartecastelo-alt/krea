#!/usr/bin/env bash
# =============================================================================
# Krea · empaquetador Android (APK) sin Gradle ni dependencias externas.
#
# Uso:
#   ./construir-apk.sh            -> APK alpha (release, firmado con clave local)
#   KREA_DEBUG=1 ./construir-apk.sh -> APK debug (WebView debugging activado)
#
# Requiere Android SDK con platform android-35 y build-tools 35.0.0
# (aapt2, d8, zipalign, apksigner). SDK por defecto:
#   $ANDROID_SDK_ROOT, $ANDROID_HOME, ~/.local/share/android-sdk o ~/Android/Sdk
#
# Salida: android-apk/dist/Krea-v0.1.0-alpha[-debug].apk
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$HERE/.." && pwd)"
BUILD="$HERE/build"
DIST="$HERE/dist"
source "$APP_ROOT/lang-build.inc.sh"
LANG_SUFFIX="$(krea_lang_suffix)"

VERSION_NAME="0.4.55-alpha"
VERSION_CODE="60"
MIN_SDK="24"
TARGET_SDK="35"
PKG="org.krea.estudio"

DEBUG="${KREA_DEBUG:-0}"

# --- Localizar SDK -----------------------------------------------------------
SDK=""
for cand in "${ANDROID_SDK_ROOT:-}" "${ANDROID_HOME:-}" "$HOME/.local/share/android-sdk" "$HOME/Android/Sdk" "/opt/android-sdk"; do
  if [ -n "$cand" ] && [ -d "$cand/platforms/android-$TARGET_SDK" ] && [ -d "$cand/build-tools" ]; then SDK="$cand"; break; fi
done
if [ -z "$SDK" ]; then
  echo "ERROR: no se encontró el Android SDK con platforms/android-$TARGET_SDK." >&2
  echo "Instala con sdkmanager: platforms;android-$TARGET_SDK build-tools;35.0.0" >&2
  exit 1
fi
BT="$SDK/build-tools/35.0.0"
if [ ! -x "$BT/aapt2" ]; then
  BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
fi
ANDROID_JAR="$SDK/platforms/android-$TARGET_SDK/android.jar"
if [ ! -x "$BT/aapt2" ] || [ ! -f "$ANDROID_JAR" ]; then
  echo "ERROR: faltan build-tools o platforms/android-$TARGET_SDK en $SDK" >&2
  exit 1
fi
# El JDK puede no tener jar/keytool enlazados en PATH: usar el bin del propio JDK
if command -v javac >/dev/null 2>&1; then
  JDK_BIN="$(dirname "$(readlink -f "$(command -v javac)")")"
  export PATH="$JDK_BIN:$PATH"
fi
for tool in javac jar keytool zip; do
  command -v "$tool" >/dev/null 2>&1 || { echo "ERROR: falta $tool en PATH" >&2; exit 1; }
done

echo "== Krea APK =="
echo "SDK: $SDK"
echo "build-tools: $BT"

# --- Limpiar build y copiar la app web a assets/www --------------------------
rm -rf "$BUILD"
mkdir -p "$BUILD/assets/www" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex" "$BUILD/res" "$DIST"

copy() {
  local rel="$1"
  local src="$APP_ROOT/$rel"
  if [ ! -e "$src" ]; then echo "ERROR: falta $src" >&2; exit 1; fi
  mkdir -p "$BUILD/assets/www/$(dirname "$rel")"
  cp -a "$src" "$BUILD/assets/www/$rel"
}
copy index.html
copy manifest.webmanifest
copy sw.js
copy styles.css
copy reskin.css
copy layout.css
copy android/layout.css
copy tablet/layout.css
copy desktop/layout.css
copy android-bridge.js
copy qrcode.min.js
copy app.js
copy features.js
copy features-io.js
copy drive-config.js
copy drive-backup.js
copy features-special.js
copy features-transform.js
copy features-3d.js
copy reskin.js
copy parity-layers.js
copy parity-tools.js
copy parity-text.js
copy parity-canvas.js
copy jsQR.min.js
copy jsQR.LICENSE.txt
copy parity-brush-qr.js
copy pixel-art.js
copy tablet-detect.js
copy changelog.js
copy parity-welcome.js
copy native-engine.js
copy react.production.min.js
copy react-dom.production.min.js
copy adaptive-engine.js
copy krea-wasm.js
copy krea-rust.wasm
copy lang-zh.js
copy assets
krea_lang_patch_dir "$BUILD/assets/www"

# --- Capa nativa Rust (JNI) ------------------------------------------------
RUST_DIR="$HERE/rust"
if [ -f "$RUST_DIR/Cargo.toml" ] && [ -x "$HOME/.cargo/bin/cargo" ]; then
  NDK_DIR="$(find "$HOME/.local/share/android-sdk/ndk" -maxdepth 1 -mindepth 1 -type d | sort -V | tail -1)"
  NDK_BIN="$NDK_DIR/toolchains/llvm/prebuilt/linux-x86_64/bin"
  export PATH="$HOME/.cargo/bin:$PATH"
  build_rust_abi() {
    local target="$1" abi="$2" cc="$3" envname="$4"
    local linker="$NDK_BIN/${cc}"
    if [ ! -x "$linker" ]; then echo "AVISO: sin clang NDK para $target"; return 0; fi
    env "CARGO_TARGET_${envname}_LINKER=$linker" "CC_${target//-/_}=$linker" cargo build --manifest-path "$RUST_DIR/Cargo.toml" --target "$target" --release -q
    mkdir -p "$BUILD/lib/$abi"
    cp -a "$RUST_DIR/target/$target/release/libkrea_rust.so" "$BUILD/lib/$abi/libkrea_rust.so"
  }
  build_rust_abi aarch64-linux-android arm64-v8a aarch64-linux-android24-clang AARCH64_LINUX_ANDROID
  build_rust_abi x86_64-linux-android x86_64 x86_64-linux-android24-clang X86_64_LINUX_ANDROID
  build_rust_abi armv7-linux-androideabi armeabi-v7a armv7a-linux-androideabi24-clang ARMV7_LINUX_ANDROIDEABI
  echo "Rust libs:"; find "$BUILD/lib" -type f -name '*.so' -printf '  %p %s bytes\n' 2>/dev/null || true
fi

# --- Manifest (debug opcional) ----------------------------------------------
cp "$HERE/AndroidManifest.xml" "$BUILD/AndroidManifest.xml"
if [ "$DEBUG" = "1" ]; then
  python3 - "$BUILD/AndroidManifest.xml" <<'PY'
import sys
p = sys.argv[1]
s = open(p).read()
assert 'android:allowBackup="false"' in s
s = s.replace('android:allowBackup="false"', 'android:allowBackup="false" android:debuggable="true"', 1)
open(p, 'w').write(s)
PY
fi

# --- Recursos (aapt2) + R.java ----------------------------------------------
cp -a "$HERE/res/." "$BUILD/res/"
"$BT/aapt2" compile --dir "$BUILD/res" -o "$BUILD/res.zip"
"$BT/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest "$BUILD/AndroidManifest.xml" \
  -o "$BUILD/base.apk" \
  --java "$BUILD/gen" \
  --min-sdk-version "$MIN_SDK" --target-sdk-version "$TARGET_SDK" \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -A "$BUILD/assets" \
  --auto-add-overlay \
  "$BUILD/res.zip"

# --- Java -> classes.jar -> classes.dex (d8) ---------------------------------
mapfile -t SOURCES < <(find "$HERE/src" "$BUILD/gen" -name '*.java' -print | sort)
javac --release 11 -Xlint:-options -classpath "$ANDROID_JAR" -d "$BUILD/classes" "${SOURCES[@]}"
jar cf "$BUILD/classes.jar" -C "$BUILD/classes" .
"$BT/d8" --release --min-api "$MIN_SDK" --lib "$ANDROID_JAR" --output "$BUILD/dex" "$BUILD/classes.jar"
( cd "$BUILD/dex" && zip -q -u "$BUILD/base.apk" classes.dex )
if [ -d "$BUILD/lib" ]; then
  ( cd "$BUILD" && zip -q -u -r base.apk lib )
fi

# --- Alinear y firmar --------------------------------------------------------
"$BT/zipalign" -f -p 4 "$BUILD/base.apk" "$BUILD/aligned.apk"

KS_DIR="$HERE/.keystore"
KS="$KS_DIR/krea-alpha.keystore"
if [ ! -f "$KS" ]; then
  mkdir -p "$KS_DIR"
  echo "Generando clave local de firma (se conserva para futuras actualizaciones)..."
  keytool -genkeypair -v -keystore "$KS" -storetype PKCS12 -alias krea \
    -storepass kreaalpha -keypass kreaalpha \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Krea Alpha, OU=Local, O=Krea, L=Local, ST=Local, C=ES" >/dev/null 2>&1
fi
if [ "$DEBUG" = "1" ]; then
  OUT="$DIST/Krea${LANG_SUFFIX}-v$VERSION_NAME-debug.apk"
else
  OUT="$DIST/Krea${LANG_SUFFIX}-v$VERSION_NAME.apk"
fi
"$BT/apksigner" sign \
  --ks "$KS" --ks-key-alias krea \
  --ks-pass pass:kreaalpha --key-pass pass:kreaalpha \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT" "$BUILD/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT" >/dev/null
rm -f "$OUT.idsig"

echo
echo "APK generado: $OUT"
ls -lh "$OUT" | awk '{print "Tamaño:", $5}'
"$BT/aapt2" dump badging "$OUT" | grep -E "^(package|sdkVersion|targetSdkVersion|application-label|launchable-activity)" | head -8
