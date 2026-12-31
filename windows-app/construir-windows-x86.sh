#!/usr/bin/env bash
# Krea · empaquetador Windows x86 (32 bits): un solo Krea.exe autónomo
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$HERE/.." && pwd)"
BUILD="$HERE/build"
DIST="$HERE/dist"
source "$APP_ROOT/lang-build.inc.sh"
LANG_SUFFIX="$(krea_lang_suffix)"
VERSION_NAME="0.4.55-alpha"
PKG_NAME="Krea${LANG_SUFFIX}-v${VERSION_NAME}-windows-x86"
OUT_DIR="$DIST/$PKG_NAME"
OUT_ROOT="$(cd "$APP_ROOT/.." && pwd)/windows${LANG_SUFFIX}"

# Necesita el www.pack y recursos ya generados por la build x64
if [ ! -f "$BUILD/www.pack" ]; then bash "$HERE/construir-windows.sh"; fi

GCC=""; WINDRES=""; EXTRA_CFLAGS=(); EXTRA_LDFLAGS=()
if command -v i686-w64-mingw32-gcc >/dev/null 2>&1; then
  GCC="$(command -v i686-w64-mingw32-gcc)"
  WINDRES="$(command -v i686-w64-mingw32-windres || true)"
elif [ -x "$HOME/.cache/krea-win-build/mingw32root/usr/bin/i686-w64-mingw32-gcc" ]; then
  MG="$HOME/.cache/krea-win-build/mingw32root/usr"
  SYSROOT="/usr/i686-w64-mingw32/sys-root/mingw"
  INC="$MG/i686-w64-mingw32/sys-root/mingw/include"
  [ -d "$SYSROOT" ] || SYSROOT="$MG/i686-w64-mingw32/sys-root/mingw"
  [ -d "$INC" ] || INC="$SYSROOT/include"
  GCC="$MG/bin/i686-w64-mingw32-gcc"
  WINDRES="$MG/bin/i686-w64-mingw32-windres"
  EXTRA_CFLAGS+=("-I$INC")
  EXTRA_LDFLAGS+=("-L$SYSROOT/lib" "-B$SYSROOT/lib" "-B$MG/libexec/gcc/i686-w64-mingw32/16.2.1" "-B$MG/bin")
fi
if [ -z "$GCC" ] || [ ! -x "$GCC" ]; then echo "ERROR: falta compilador mingw32 (i686-w64-mingw32-gcc)." >&2; exit 1; fi
if [ -z "$WINDRES" ] || [ ! -x "$WINDRES" ]; then echo "ERROR: falta i686-w64-mingw32-windres (mingw32-binutils)." >&2; exit 1; fi

"$WINDRES" -I "$BUILD" -I "$HERE" "$HERE/krea.rc" -O coff -o "$BUILD/krea32.res.o"
CFLAGS=(-O2 -s -municode -mwindows -Wall -Wextra -Wno-unused-parameter)
LDFLAGS=(-static -static-libgcc -lws2_32 -lshell32 -ladvapi32 -lole32 -luuid)
"$GCC" "${CFLAGS[@]}" "${EXTRA_CFLAGS[@]}" "$HERE/launcher.c" "$BUILD/krea32.res.o" -o "$BUILD/Krea-x86.exe" "${EXTRA_LDFLAGS[@]}" "${LDFLAGS[@]}"

rm -rf "$OUT_DIR" && mkdir -p "$OUT_DIR"
cp -a "$BUILD/Krea-x86.exe" "$OUT_DIR/Krea.exe"
cat > "$OUT_DIR/LEEME.txt" <<'EOF'
Krea · Alpha para Windows x86 (32 bits)
=======================================

Krea.exe es un único archivo autónomo para Windows de 32 bits (funciona en
Windows 10/11 x86 y también en Windows x64). La app web completa va incrustada
dentro del propio EXE: no hace falta instalar nada más.

1. Descomprime este ZIP (o copia Krea.exe a cualquier carpeta).
2. Haz doble clic en Krea.exe.

Requisitos:
- Windows 10/11 de 32 o 64 bits.
- Microsoft Edge o Google Chrome para la ventana tipo app (--app). Si no se
  encuentra, abre Krea en el navegador predeterminado.
- Tus dibujos se guardan en %LOCALAPPDATA%\Krea\PerfilNavegador. 100 % local.
EOF

ZIP="$DIST/$PKG_NAME.zip"
rm -f "$ZIP"
( cd "$DIST" && zip -9 -r -q "$ZIP" "$PKG_NAME" )
cp -a "$ZIP" "$OUT_ROOT/$PKG_NAME.zip"
X86_OUT="Krea${LANG_SUFFIX}-x86.exe"
cp -a "$BUILD/Krea-x86.exe" "$OUT_ROOT/$X86_OUT"
cp -a "$ZIP" "$HOME/Descargas/$PKG_NAME.zip" 2>/dev/null || true
cp -a "$BUILD/Krea-x86.exe" "$HOME/Descargas/Krea-x86.exe" 2>/dev/null || true
echo "EXE 32 bits: $OUT_ROOT/$X86_OUT ($(du -h "$OUT_ROOT/$X86_OUT" | cut -f1))"
echo "ZIP 32 bits: $OUT_ROOT/$PKG_NAME.zip ($(du -h "$OUT_ROOT/$PKG_NAME.zip" | cut -f1))"
file "$BUILD/Krea-x86.exe"
