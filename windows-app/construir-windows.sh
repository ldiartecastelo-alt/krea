#!/usr/bin/env bash
# =============================================================================
# Krea · empaquetador Windows x64 (portable ZIP + Krea.exe nativo ligero)
#
# Uso:
#   ./construir-windows.sh
#
# Requisitos: compilador cruzado mingw-w64 (x86_64-w64-mingw32-gcc y windres),
# zip y un entorno Linux/macOS con bash. No requiere Wine ni Visual Studio.
#
# Salida:
#   dist/Krea-v<versión>-windows-x64/Krea.exe + www/ + LEEME.txt
#   dist/Krea-v<versión>-windows-x64.zip
#   ../windows/Krea-v<versión>-windows-x64.zip + SHA256SUMS.txt
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$HERE/.." && pwd)"
BUILD="$HERE/build"
DIST="$HERE/dist"
source "$APP_ROOT/lang-build.inc.sh"
LANG_SUFFIX="$(krea_lang_suffix)"

VERSION_NAME="0.4.55-alpha"
PKG_NAME="Krea${LANG_SUFFIX}-v${VERSION_NAME}-windows-x64"
OUT_DIR="$DIST/$PKG_NAME"
WEB_DIR="$BUILD/www"
OUT_ROOT="$(cd "$APP_ROOT/.." && pwd)/windows${LANG_SUFFIX}"

# --- Localizar compilador mingw-w64 -----------------------------------------
# 1) Toolchain del sistema (paquete mingw64-gcc).
# 2) Toolchain local extraído en ~/.cache/krea-win-build/mingwroot (sin root).
GCC=""; WINDRES=""; EXTRA_CFLAGS=(); EXTRA_LDFLAGS=()
if command -v x86_64-w64-mingw32-gcc >/dev/null 2>&1; then
  GCC="$(command -v x86_64-w64-mingw32-gcc)"
  WINDRES="$(command -v x86_64-w64-mingw32-windres || true)"
elif [ -x "$HOME/.cache/krea-win-build/mingwroot/usr/bin/x86_64-w64-mingw32-gcc" ]; then
  MG="$HOME/.cache/krea-win-build/mingwroot/usr"
  SYSROOT="/usr/x86_64-w64-mingw32/sys-root/mingw"
  if [ ! -d "$SYSROOT" ]; then SYSROOT="$MG/x86_64-w64-mingw32/sys-root/mingw"; fi
  GCC="$MG/bin/x86_64-w64-mingw32-gcc"
  WINDRES="$MG/bin/x86_64-w64-mingw32-windres"
  EXTRA_CFLAGS+=("-I$SYSROOT/include")
  EXTRA_LDFLAGS+=("-L$SYSROOT/lib" "-B$SYSROOT/lib" "-B$MG/libexec/gcc/x86_64-w64-mingw32/16.2.1" "-B$MG/bin")
fi
if [ -z "$GCC" ] || [ ! -x "$GCC" ]; then
  echo "ERROR: falta el compilador cruzado mingw-w64 (x86_64-w64-mingw32-gcc)." >&2
  echo "Instala mingw64-gcc y mingw64-binutils, o extrae el toolchain en ~/.cache/krea-win-build/mingwroot." >&2
  exit 1
fi
if [ -z "$WINDRES" ] || [ ! -x "$WINDRES" ]; then
  echo "ERROR: falta x86_64-w64-mingw32-windres (mingw64-binutils)." >&2
  exit 1
fi

echo "Compilador: $GCC"
echo "Recursos:   $WINDRES"

# --- Limpiar y preparar www --------------------------------------------------
rm -rf "$BUILD" "$OUT_DIR"
mkdir -p "$BUILD" "$WEB_DIR" "$DIST" "$OUT_ROOT"

copy() {
  local rel="$1"
  if [ ! -f "$APP_ROOT/$rel" ]; then echo "ERROR: falta $rel" >&2; exit 1; fi
  mkdir -p "$WEB_DIR/$(dirname "$rel")"
  cp -a "$APP_ROOT/$rel" "$WEB_DIR/$rel"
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
cp -a "$APP_ROOT/assets" "$WEB_DIR/assets"
krea_lang_patch_dir "$WEB_DIR"

# --- Paquete web embebido (un solo Krea.exe autónomo) -------------------------
python3 - "$WEB_DIR" "$BUILD/www.pack" <<'PYEOF_PACK'
import os, struct, sys
root, out = sys.argv[1], sys.argv[2]
entries = []
for base, dirs, files in os.walk(root):
    dirs.sort(); files.sort()
    for f in files:
        full = os.path.join(base, f)
        rel = os.path.relpath(full, root).replace(os.sep, '/')
        with open(full, 'rb') as fh:
            entries.append((rel, fh.read()))
with open(out, 'wb') as fh:
    fh.write(b'KREAPACK')
    fh.write(struct.pack('<I', len(entries)))
    for rel, data in entries:
        nb = rel.encode('utf-8')
        fh.write(struct.pack('<H', len(nb))); fh.write(nb)
        fh.write(struct.pack('<I', len(data))); fh.write(data)
print(f'Empaquetados {len(entries)} archivos web ({os.path.getsize(out)} bytes) en www.pack')
PYEOF_PACK

# --- Icono y recursos Windows -------------------------------------------------
cp -a "$APP_ROOT/assets/favicon.ico" "$BUILD/favicon.ico"
cp -a "$HERE/krea.manifest" "$BUILD/krea.manifest"
cp -a "$HERE/krea.rc" "$BUILD/krea.rc"
"$WINDRES" -I "$BUILD" -I "$HERE" "$HERE/krea.rc" -O coff -o "$BUILD/krea.res.o"

# --- Compilar lanzador nativo -------------------------------------------------
CFLAGS=(-O2 -s -municode -mwindows -Wall -Wextra -Wno-unused-parameter)
LDFLAGS=(-static -static-libgcc -lws2_32 -lshell32 -ladvapi32 -lole32 -luuid)
"$GCC" "${CFLAGS[@]}" "${EXTRA_CFLAGS[@]}" "$HERE/launcher.c" "$BUILD/krea.res.o" -o "$BUILD/Krea.exe" "${EXTRA_LDFLAGS[@]}" "${LDFLAGS[@]}"

# --- Armar carpeta portable ---------------------------------------------------
mkdir -p "$OUT_DIR"
cp -a "$BUILD/Krea.exe" "$OUT_DIR/Krea.exe"
cat > "$OUT_DIR/LEEME.txt" <<'EOF'
Krea · Alpha para Windows x64
==============================

Krea.exe es un único archivo autónomo: la app web completa (HTML, CSS, JS,
iconos, paletas y rankings) va incrustada dentro del propio EXE.

1. Descomprime este ZIP (o copia Krea.exe a cualquier carpeta).
2. Haz doble clic en Krea.exe. No hace falta instalar nada más.

Requisitos:
- Windows 10 u 11 de 64 bits.
- Microsoft Edge (incluido de serie en Windows 10/11) o Google Chrome.
  Krea.exe abre la app en una ventana propia (modo --app) con un perfil
  aislado; no necesita instalador ni permisos de administrador.

Dónde se guardan tus dibujos:
- En este equipo, dentro del perfil local de Krea:
  %LOCALAPPDATA%\Krea\PerfilNavegador
- Krea es 100 % local: no hay cuentas, nube, anuncios ni telemetría.
- Para copias de seguridad usa Guardar/Exportar dentro de la app o la carpeta
  de respaldo local (Ajustes / Respaldos).

Solución de problemas:
- Si SmartScreen muestra un aviso por ser una Alpha sin firma comercial,
  pulsa "Más información" → "Ejecutar de todas formas".
- Si Krea.exe no encuentra Edge/Chrome, abrirá la app en tu navegador
  predeterminado mientras la ventana de Krea esté abierta.
EOF

# --- Comprobar binario --------------------------------------------------------
file "$OUT_DIR/Krea.exe" | tee "$BUILD/Krea.exe.info"
if command -v x86_64-w64-mingw32-objdump >/dev/null 2>&1; then
  x86_64-w64-mingw32-objdump -p "$OUT_DIR/Krea.exe" | grep -E "DLL Name" | head -12 || true
fi

# --- ZIP y copias -------------------------------------------------------------
ZIP="$DIST/$PKG_NAME.zip"
rm -f "$ZIP"
( cd "$DIST" && zip -9 -r -q "$ZIP" "$PKG_NAME" )
cp -a "$ZIP" "$OUT_ROOT/$PKG_NAME.zip"
HASH="$(sha256sum "$OUT_ROOT/$PKG_NAME.zip" | cut -d' ' -f1)"
{
  if [ -f "$OUT_ROOT/SHA256SUMS.txt" ]; then grep -v "  $PKG_NAME.zip\$" "$OUT_ROOT/SHA256SUMS.txt" || true; fi
  echo "$HASH  $PKG_NAME.zip"
} > "$OUT_ROOT/SHA256SUMS.new" && mv "$OUT_ROOT/SHA256SUMS.new" "$OUT_ROOT/SHA256SUMS.txt"
mkdir -p "$HOME/Descargas"
cp -a "$OUT_ROOT/$PKG_NAME.zip" "$HOME/Descargas/$PKG_NAME.zip"
EXE_OUT="Krea${LANG_SUFFIX}.exe"
cp -a "$OUT_DIR/Krea.exe" "$OUT_ROOT/$EXE_OUT"
cp -a "$OUT_DIR/Krea.exe" "$HOME/Descargas/$EXE_OUT"
EXE_HASH="$(sha256sum "$OUT_ROOT/$EXE_OUT" | cut -d' ' -f1)"
{
  grep -v "  $EXE_OUT\$" "$OUT_ROOT/SHA256SUMS.txt" || true
  echo "$EXE_HASH  $EXE_OUT"
} > "$OUT_ROOT/SHA256SUMS.new" && mv "$OUT_ROOT/SHA256SUMS.new" "$OUT_ROOT/SHA256SUMS.txt"

echo ""
echo "EXE autónomo: $OUT_ROOT/$EXE_OUT ($(du -h "$OUT_ROOT/$EXE_OUT" | cut -f1)) SHA-256 $EXE_HASH"
echo "Windows generado: $OUT_ROOT/$PKG_NAME.zip"
echo "Tamaño: $(du -h "$OUT_ROOT/$PKG_NAME.zip" | cut -f1)"
echo "SHA-256: $HASH"
echo "Carpeta portable: $OUT_DIR"
