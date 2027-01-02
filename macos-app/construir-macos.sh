#!/usr/bin/env bash
# Krea · empaquetador macOS (.app bundle portable en ZIP; sin firma Apple)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$HERE/.." && pwd)"
ROOT_PROJECT="$(cd "$APP_ROOT/.." && pwd)"
BUILD="$HERE/build"
DIST="$HERE/dist"
source "$APP_ROOT/lang-build.inc.sh"
LANG_SUFFIX="$(krea_lang_suffix)"
OUT="$ROOT_PROJECT/macos${LANG_SUFFIX}"
HUB="$ROOT_PROJECT/windows${LANG_SUFFIX}"
VERSION_NAME="0.4.55-alpha"
APP="$DIST/Krea.app"
PKG_NAME="Krea${LANG_SUFFIX}-v${VERSION_NAME}-macos"
ZIP="$OUT/${PKG_NAME}.zip"

rm -rf "$BUILD" "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/www" "$DIST" "$OUT"
WEB="$APP/Contents/Resources/www"

copy() {
  local rel="$1"
  if [ ! -f "$APP_ROOT/$rel" ]; then echo "ERROR: falta $rel" >&2; exit 1; fi
  mkdir -p "$WEB/$(dirname "$rel")"
  cp -a "$APP_ROOT/$rel" "$WEB/$rel"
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
cp -a "$APP_ROOT/assets" "$WEB/assets"
krea_lang_patch_dir "$WEB"

cp -a "$HERE/Info.plist" "$APP/Contents/Info.plist"
cp -a "$HERE/Krea" "$APP/Contents/MacOS/Krea"
chmod +x "$APP/Contents/MacOS/Krea"
echo -n "APPL????" > "$APP/Contents/PkgInfo"

# Icono .icns (PNG-based, compatible con macOS 10.7+) generado desde assets/logo.png
python3 - "$APP_ROOT/assets/logo.png" "$APP/Contents/Resources/krea.icns" <<'PYEOF_ICNS'
import io, struct, sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
img = Image.open(src).convert('RGBA')
def png(size):
    im = img.resize((size, size), Image.LANCZOS) if img.size != (size, size) else img
    b = io.BytesIO(); im.save(b, format='PNG'); return b.getvalue()
# Tipos ICNS modernos basados en PNG (16, 32, 64, 128, 256, 512, 1024)
entries = [('icp4', 16), ('icp5', 32), ('ic11', 32), ('ic12', 64), ('ic07', 128), ('ic13', 256), ('ic08', 256), ('ic14', 512), ('ic09', 512), ('ic10', 1024)]
body = b''
for typ, sz in entries:
    data = png(sz)
    body += typ.encode('ascii') + struct.pack('>I', len(data) + 8) + data
with open(out, 'wb') as f:
    f.write(b'icns' + struct.pack('>I', len(body) + 8) + body)
PYEOF_ICNS

cp -a "$HERE/LEEME-macOS.txt" "$APP/Contents/Resources/LEEME.txt" 2>/dev/null || true

# ZIP preservando permisos de ejecución
rm -f "$ZIP"
( cd "$DIST" && zip -9 -r -q -y "$ZIP" "Krea.app" )
mkdir -p "$HUB"
cp -a "$ZIP" "$HUB/${PKG_NAME}.zip"
cp -a "$ZIP" "$HOME/Descargas/${PKG_NAME}.zip" 2>/dev/null || true
HASH="$(sha256sum "$ZIP" | cut -d' ' -f1)"
{ grep -v "  ${PKG_NAME}.zip\$" "$OUT/SHA256SUMS.txt" 2>/dev/null || true; echo "$HASH  ${PKG_NAME}.zip"; } > "$OUT/SHA256SUMS.new" && mv "$OUT/SHA256SUMS.new" "$OUT/SHA256SUMS.txt"
echo "macOS generado: $ZIP ($(du -h "$ZIP" | cut -f1))"
echo "SHA-256: $HASH"
