#!/usr/bin/env bash
# Krea · empaquetador Linux x64 (tar.gz portable con lanzador local)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$HERE/.." && pwd)"
BUILD="$HERE/build"
DIST="$HERE/dist"
source "$APP_ROOT/lang-build.inc.sh"
LANG_SUFFIX="$(krea_lang_suffix)"
VERSION_NAME="0.4.55-alpha"
PKG_NAME="Krea${LANG_SUFFIX}-v${VERSION_NAME}-linux-x64"
OUT_DIR="$DIST/$PKG_NAME"
OUT_ROOT="$(cd "$APP_ROOT/.." && pwd)/linux${LANG_SUFFIX}"
WWW="$OUT_DIR/www"
rm -rf "$BUILD" "$OUT_DIR" "$OUT_ROOT/$PKG_NAME.tar.gz"
mkdir -p "$OUT_DIR" "$WWW" "$OUT_ROOT"
copy() {
  local rel="$1"
  if [ ! -f "$APP_ROOT/$rel" ]; then echo "ERROR: falta $rel" >&2; exit 1; fi
  mkdir -p "$WWW/$(dirname "$rel")"
  cp -a "$APP_ROOT/$rel" "$WWW/$rel"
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
cp -a "$APP_ROOT/assets" "$WWW/assets"
krea_lang_patch_dir "$WWW"
cp -a "$HERE/krea-launcher.sh" "$OUT_DIR/Krea"
chmod +x "$OUT_DIR/Krea"
cat > "$OUT_DIR/LEEME.txt" <<'EOF'
Krea · Alpha para Linux x64
============================

1. Descomprime este paquete en una carpeta (por ejemplo ~/Krea).
2. Ejecuta:  ./Krea
   (o doble clic si tu escritorio permite ejecutar scripts)

Requisitos:
- Linux x64 con Python 3 y un navegador basado en Chromium (Google Chrome,
  Chromium, Microsoft Edge o Brave) para la ventana tipo app (--app).
- Si no hay navegador Chromium, Krea se abre en el navegador predeterminado
  manteniendo esta terminal abierta mientras dibujas.

Dónde se guardan tus dibujos:
- En este equipo, dentro del perfil local de Krea:
  ~/.local/share/krea/perfil-navegador
- Krea es 100 % local: sin cuentas, nube, anuncios ni telemetría.

Solución de problemas:
- Si ./Krea no arranca:  chmod +x Krea
- Si el puerto 41737 está ocupado, el lanzador usa el siguiente libre (41737–41760).
EOF
TAR="$OUT_DIR/../$PKG_NAME.tar.gz"
rm -f "$TAR"
( cd "$DIST" && tar -czf "$PKG_NAME.tar.gz" "$PKG_NAME" )
# Mover el tar.gz fuera de OUT_DIR/.. si quedó en dist
[ -f "$DIST/$PKG_NAME.tar.gz" ] && mv "$DIST/$PKG_NAME.tar.gz" "$OUT_ROOT/$PKG_NAME.tar.gz"
cp -a "$OUT_ROOT/$PKG_NAME.tar.gz" "$HOME/Descargas/$PKG_NAME.tar.gz"
# Copia también al servidor de descargas local (8089) junto al EXE de Windows
mkdir -p "$APP_ROOT/../windows${LANG_SUFFIX}"
cp -a "$OUT_ROOT/$PKG_NAME.tar.gz" "$APP_ROOT/../windows${LANG_SUFFIX}/$PKG_NAME.tar.gz"
HASH="$(sha256sum "$OUT_ROOT/$PKG_NAME.tar.gz" | cut -d' ' -f1)"
{
  grep -v "  $PKG_NAME.tar.gz\$" "$OUT_ROOT/SHA256SUMS.txt" 2>/dev/null || true
  echo "$HASH  $PKG_NAME.tar.gz"
} > "$OUT_ROOT/SHA256SUMS.new" && mv "$OUT_ROOT/SHA256SUMS.new" "$OUT_ROOT/SHA256SUMS.txt"
echo "Linux generado: $OUT_ROOT/$PKG_NAME.tar.gz ($(du -h "$OUT_ROOT/$PKG_NAME.tar.gz" | cut -f1))"
echo "SHA-256: $HASH"
