#!/usr/bin/env bash
# Krea · empaquetador del proyecto Xcode iOS (sin compilar IPA: requiere macOS/Xcode)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$HERE/.." && pwd)"
ROOT_PROJECT="$(cd "$APP_ROOT/.." && pwd)"
BUILD="$HERE/build"
DIST="$HERE/dist"
source "$APP_ROOT/lang-build.inc.sh"
LANG_SUFFIX="$(krea_lang_suffix)"
OUT="$ROOT_PROJECT/ios${LANG_SUFFIX}"
HUB="$ROOT_PROJECT/windows${LANG_SUFFIX}"
VERSION_NAME="0.4.55-alpha"
PKG="Krea${LANG_SUFFIX}-v${VERSION_NAME}-ios-xcode"
SRC="$BUILD/$PKG"
ZIP="$OUT/${PKG}.zip"

rm -rf "$BUILD" && mkdir -p "$SRC/Krea" "$DIST" "$OUT"
cp -a "$HERE/Krea.xcodeproj" "$SRC/"
cp -a "$HERE/Krea/"*.swift "$SRC/Krea/"
cp -a "$HERE/Krea/Info.plist" "$SRC/Krea/Info.plist"
cp -a "$HERE/Krea/Assets.xcassets" "$SRC/Krea/Assets.xcassets"
cp -a "$HERE/LEEME-iOS.txt" "$SRC/LEEME-iOS.txt"

# www (misma lista que el resto de empaquetadores)
WEB="$SRC/Krea/www"
mkdir -p "$WEB"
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

# Icono AppIcon 1024x1024
python3 - "$APP_ROOT/assets/logo.png" "$SRC/Krea/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png" <<'PYEOF'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA')
if im.size != (1024, 1024): im = im.resize((1024, 1024), Image.LANCZOS)
im.save(sys.argv[2], 'PNG')
PYEOF

# Validaciones básicas del proyecto
python3 - "$SRC" <<'PYEOF'
import plistlib, re, sys, os
root = sys.argv[1]
plistlib.load(open(os.path.join(root, 'Krea/Info.plist'), 'rb'))
pbx = open(os.path.join(root, 'Krea.xcodeproj/project.pbxproj')).read()
assert pbx.count('{') == pbx.count('}'), 'pbxproj: llaves desbalanceadas'
assert pbx.count('(') == pbx.count(')'), 'pbxproj: paréntesis desbalanceados'
ids = set(re.findall(r'\b[A-F0-9]{24}\b', pbx))
refs = [r for r in ['A1000000000000000000000C /* www */', 'A1000000000000000000000B /* Assets.xcassets */'] if r not in pbx]
assert not refs, f'faltan referencias: {refs}'
for f in ['KreaApp.swift', 'WebView.swift', 'LocalServer.swift', 'Info.plist', 'Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png', 'www/index.html']:
    assert os.path.exists(os.path.join(root, 'Krea', f)), f'falta {f}'
print(f'Proyecto iOS validado: {len(ids)} IDs pbxproj, Info.plist OK, recursos OK')
PYEOF

rm -f "$ZIP"
( cd "$BUILD" && zip -9 -r -q "$ZIP" "$PKG" )
mkdir -p "$HUB"
cp -a "$ZIP" "$HUB/${PKG}.zip"
cp -a "$ZIP" "$HOME/Descargas/${PKG}.zip" 2>/dev/null || true
HASH="$(sha256sum "$ZIP" | cut -d' ' -f1)"
{ grep -v "  ${PKG}.zip\$" "$OUT/SHA256SUMS.txt" 2>/dev/null || true; echo "$HASH  ${PKG}.zip"; } > "$OUT/SHA256SUMS.new" && mv "$OUT/SHA256SUMS.new" "$OUT/SHA256SUMS.txt"
echo "iOS Xcode project: $ZIP ($(du -h "$ZIP" | cut -f1))"
echo "SHA-256: $HASH"
