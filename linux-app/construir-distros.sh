#!/usr/bin/env bash
# =============================================================================
# Krea · empaquetador Linux: DEB, RPM y AppImage (x64) + código fuente Alpha
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$HERE/.." && pwd)"
ROOT_PROJECT="$(cd "$APP_ROOT/.." && pwd)"
BUILD="$HERE/build"
DIST="$HERE/dist"
source "$APP_ROOT/lang-build.inc.sh"
LANG_SUFFIX="$(krea_lang_suffix)"
OUT="$ROOT_PROJECT/linux${LANG_SUFFIX}"
HUB="$ROOT_PROJECT/windows${LANG_SUFFIX}"
VERSION_NAME="0.4.55-alpha"
PKG_NAME="Krea${LANG_SUFFIX}-v${VERSION_NAME}-linux-x64"
APP_ID="krea"
mkdir -p "$OUT" "$HUB"

# 1) Paquete base Linux (launcher + www) si no existe
if [ ! -d "$DIST/$PKG_NAME/www" ]; then bash "$HERE/construir-linux.sh"; fi
BASE="$DIST/$PKG_NAME"
mkdir -p "$OUT" "$BUILD"

# 2) Árbol raíz para DEB/RPM
ROOT="$BUILD/linux-root"
rm -rf "$ROOT"
mkdir -p "$ROOT/opt/krea" "$ROOT/usr/bin" "$ROOT/usr/share/applications" \
         "$ROOT/usr/share/icons/hicolor/48x48/apps" "$ROOT/usr/share/icons/hicolor/192x192/apps" \
         "$ROOT/usr/share/doc/krea"
cp -a "$BASE/www" "$ROOT/opt/krea/www"
cp -a "$HERE/krea-launcher.sh" "$ROOT/opt/krea/Krea"
chmod +x "$ROOT/opt/krea/Krea"
ln -s /opt/krea/Krea "$ROOT/usr/bin/krea"
cat > "$ROOT/usr/share/applications/krea.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Krea
GenericName=Ilustración y Pixel Art
Comment=Estudio de dibujo local (Alpha) con pinceles, capas, animación y Pixel Art
Exec=/opt/krea/Krea
Icon=krea
Terminal=false
Categories=Graphics;2DGraphics;RasterGraphics;Paint;
Keywords=dibujo;pintura;pixel;animacion;capas;ibis;
StartupNotify=true
StartupWMClass=Krea
EOF
cp -a "$APP_ROOT/assets/logo-48.png" "$ROOT/usr/share/icons/hicolor/48x48/apps/krea.png"
cp -a "$APP_ROOT/assets/logo-192.png" "$ROOT/usr/share/icons/hicolor/192x192/apps/krea.png"
cp -a "$BASE/LEEME.txt" "$ROOT/usr/share/doc/krea/LEEME.txt"

# =============================================================================
# DEB (armado directo con ar + tar, sin dpkg-deb)
# =============================================================================
DEB="$OUT/${PKG_NAME}.deb"
rm -rf "$BUILD/deb" && mkdir -p "$BUILD/deb/control"
echo "2.0" > "$BUILD/deb/debian-binary"
INSTALLED_KB="$(du -sk "$ROOT/opt/krea" "$ROOT/usr" | awk '{s+=$1} END {print s}')"
cat > "$BUILD/deb/control/control" <<EOF
Package: krea
Version: 0.4.55~alpha-1
Section: graphics
Priority: optional
Architecture: amd64
Installed-Size: $INSTALLED_KB
Depends: python3
Recommends: chromium | google-chrome-stable | microsoft-edge-stable | brave-browser, xdg-utils
Maintainer: Krea Alpha <krea@local>
Homepage: https://local.krea/
Description: Krea Alpha - estudio de dibujo local (offline)
 Krea es una aplicacion de dibujo, pintura y Pixel Art 100 % local:
 pinceles con dinamicas de presion y velocidad, capas, animacion de
 sprites, importacion/exportacion de pinceles QR y galeria local.
 Incluye lanzador de escritorio y una ventana tipo app con Chromium/Chrome.
EOF
cat > "$BUILD/deb/control/postinst" <<'EOF'
#!/bin/sh
set -e
if command -v update-desktop-database >/dev/null 2>&1; then update-desktop-database -q /usr/share/applications || true; fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true; fi
exit 0
EOF
cat > "$BUILD/deb/control/postrm" <<'EOF'
#!/bin/sh
set -e
if command -v update-desktop-database >/dev/null 2>&1; then update-desktop-database -q /usr/share/applications || true; fi
exit 0
EOF
chmod 755 "$BUILD/deb/control/postinst" "$BUILD/deb/control/postrm"
( cd "$ROOT" && find . -type f -printf '%P\0' | sort -z | xargs -0 -r md5sum ) > "$BUILD/deb/control/md5sums"
tar --numeric-owner --owner=0 --group=0 -C "$BUILD/deb/control" -czf "$BUILD/deb/control.tar.gz" .
tar --numeric-owner --owner=0 --group=0 -C "$ROOT" -cJf "$BUILD/deb/data.tar.xz" .
( cd "$BUILD/deb" && rm -f "$DEB" && ar rc "$DEB" debian-binary control.tar.gz data.tar.xz )
echo "DEB: $DEB"

# =============================================================================
# RPM (rpmbuild local; se usa el del sistema o el extraído en caché)
# =============================================================================
RPMBUILD="$(command -v rpmbuild || true)"
if [ -z "$RPMBUILD" ] && [ -x "$HOME/.cache/krea-win-build/rpmroot/usr/bin/rpmbuild" ]; then
  RPMBUILD="$HOME/.cache/krea-win-build/rpmroot/usr/bin/rpmbuild"
fi
if [ -n "$RPMBUILD" ]; then
  # rpmbuild no soporta rutas con espacios en _topdir/buildroot: usar caché sin espacios
  RPMTOP="$HOME/.cache/krea-rpmbuild"
  RPMSTAGE="$HOME/.cache/krea-rpm-stage"
  rm -rf "$RPMTOP" "$RPMSTAGE" && mkdir -p "$RPMTOP"/{BUILD,RPMS,SOURCES,SPECS,SRPMS,BUILDROOT}
  cp -a "$ROOT" "$RPMSTAGE"
  cat > "$RPMTOP/SPECS/krea.spec" <<'EOF'
%global debug_package %{nil}
%global _build_id_links none
%define __os_install_post %{nil}
%define _stageroot __STAGEROOT__
Name:           krea
Version:        0.4.54
Release:        0.1.alpha
Summary:        Krea Alpha - estudio de dibujo local (offline)
License:        Proprietary
URL:            https://local.krea/
BuildArch:      x86_64
AutoReqProv:    no
Requires:       python3
Recommends:     chromium

%description
Krea es una aplicacion de dibujo, pintura y Pixel Art 100 % local:
pinceles con dinamicas de presion y velocidad, capas, animacion de
sprites, importacion/exportacion de pinceles QR y galeria local.
Incluye lanzador de escritorio y una ventana tipo app con Chromium/Chrome.

%install
rm -rf %{buildroot}
mkdir -p %{buildroot}
cp -a "%{_stageroot}/." "%{buildroot}/"

%files
/opt/krea
/usr/bin/krea
/usr/share/applications/krea.desktop
/usr/share/icons/hicolor/48x48/apps/krea.png
/usr/share/icons/hicolor/192x192/apps/krea.png
/usr/share/doc/krea/LEEME.txt

%changelog
* Tue Dec 30 2026 Krea Alpha <krea@local> - 0.4.55-0.1.alpha
- Alpha 0.4.23 para Linux x64 (DEB/RPM/AppImage)
EOF
  sed -i "s|__STAGEROOT__|$RPMSTAGE|g" "$RPMTOP/SPECS/krea.spec"
  RPMCFG=()
  if [ -x "$HOME/.cache/krea-win-build/rpmroot/usr/bin/rpmbuild" ] && [ "$RPMBUILD" = "$HOME/.cache/krea-win-build/rpmroot/usr/bin/rpmbuild" ]; then
    RPMCFG+=(--define "_rpmconfigdir $HOME/.cache/krea-win-build/rpmroot/usr/lib/rpm" --define "__os_install_post %{nil}" --define "__arch_install_post /bin/true" --define "__check_buildroot /bin/true")
  fi
  "$RPMBUILD" "${RPMCFG[@]}" --define "_topdir $RPMTOP" -bb "$RPMTOP/SPECS/krea.spec" > "$BUILD/rpmbuild.log" 2>&1 || { tail -30 "$BUILD/rpmbuild.log"; exit 1; }
  RPM_FILE="$(find "$RPMTOP/RPMS" -name '*.rpm' | head -1)"
  rm -f "$OUT/${PKG_NAME}.rpm"
  cp -a "$RPM_FILE" "$OUT/${PKG_NAME}.rpm"
  echo "RPM: $OUT/${PKG_NAME}.rpm"
else
  echo "AVISO: rpmbuild no disponible; se omite RPM" >&2
fi

# =============================================================================
# AppImage tipo 2 (runtime AppImageKit + SquashFS)
# =============================================================================
RUNTIME="$HOME/.cache/krea-win-build/appimage/runtime-x86_64"
if [ ! -f "$RUNTIME" ]; then
  mkdir -p "$(dirname "$RUNTIME")"
  curl -sL --max-time 60 -o "$RUNTIME" "https://github.com/AppImage/AppImageKit/releases/download/continuous/runtime-x86_64"
fi
if [ -s "$RUNTIME" ]; then
  APPDIR="$BUILD/Krea.AppDir"
  rm -rf "$APPDIR" && mkdir -p "$APPDIR/opt/krea" "$APPDIR/usr/share/applications" \
      "$APPDIR/usr/share/icons/hicolor/48x48/apps" "$APPDIR/usr/share/icons/hicolor/192x192/apps"
  cp -a "$BASE/www" "$APPDIR/opt/krea/www"
  cp -a "$HERE/krea-launcher.sh" "$APPDIR/opt/krea/Krea" && chmod +x "$APPDIR/opt/krea/Krea"
  cat > "$APPDIR/AppRun" <<'EOF'
#!/bin/sh
HERE="${APPDIR:-$(dirname "$(readlink -f "$0")")}"
exec "$HERE/opt/krea/Krea" "$@"
EOF
  chmod +x "$APPDIR/AppRun"
  cat > "$APPDIR/krea.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Krea
GenericName=Ilustración y Pixel Art
Comment=Estudio de dibujo local (Alpha) con pinceles, capas, animación y Pixel Art
Exec=krea
Icon=krea
Terminal=false
Categories=Graphics;2DGraphics;RasterGraphics;Paint;
Keywords=dibujo;pintura;pixel;animacion;capas;ibis;
StartupNotify=true
StartupWMClass=Krea
EOF
  cp -a "$APP_ROOT/assets/logo-192.png" "$APPDIR/krea.png"
  cp -a "$APP_ROOT/assets/logo-48.png" "$APPDIR/usr/share/icons/hicolor/48x48/apps/krea.png"
  cp -a "$APP_ROOT/assets/logo-192.png" "$APPDIR/usr/share/icons/hicolor/192x192/apps/krea.png"
  cp -a "$APPDIR/krea.desktop" "$APPDIR/usr/share/applications/krea.desktop"
  mksquashfs "$APPDIR" "$BUILD/krea.squashfs" -root-owned -noappend -comp gzip -no-xattrs > "$BUILD/mksquashfs.log" 2>&1
  APPI="$OUT/${PKG_NAME}.AppImage"
  rm -f "$APPI"
  cat "$RUNTIME" "$BUILD/krea.squashfs" > "$APPI"
  chmod +x "$APPI"
  echo "AppImage: $APPI"
else
  echo "AVISO: no se pudo obtener el runtime de AppImage; se omite AppImage" >&2
fi

# =============================================================================
# Código fuente de la Alpha (sin binarios ni cachés)
# =============================================================================
SRC_NAME="Krea${LANG_SUFFIX}-v${VERSION_NAME}-source"
SRC_TAR="$OUT/${SRC_NAME}-code.tar.gz"
SRC_STAGE="$BUILD/$SRC_NAME"
rm -rf "$SRC_STAGE" && mkdir -p "$SRC_STAGE/krea"
copy_src() { local rel="$1"; mkdir -p "$SRC_STAGE/krea/$(dirname "$rel")"; cp -a "$APP_ROOT/$rel" "$SRC_STAGE/krea/$rel"; }
for f in README.md index.html manifest.webmanifest sw.js styles.css reskin.css layout.css \
         android/layout.css tablet/layout.css desktop/layout.css android-bridge.js qrcode.min.js \
         app.js features.js features-io.js drive-config.js drive-backup.js features-special.js \
         features-transform.js features-3d.js reskin.js parity-layers.js parity-tools.js \
         parity-text.js parity-canvas.js jsQR.min.js jsQR.LICENSE.txt parity-brush-qr.js \
         pixel-art.js tablet-detect.js changelog.js parity-welcome.js native-engine.js \
         react.production.min.js react-dom.production.min.js adaptive-engine.js lang-zh.js krea-wasm.js krea-rust.wasm; do copy_src "$f"; done
cp -a "$APP_ROOT/assets" "$SRC_STAGE/krea/assets"
cp -a "$APP_ROOT/tests" "$SRC_STAGE/krea/tests"
# Empaquetadores (sin build/dist/keystore)
mkdir -p "$SRC_STAGE/krea/windows-app" "$SRC_STAGE/krea/linux-app" "$SRC_STAGE/krea/android-apk" "$SRC_STAGE/krea/macos-app" "$SRC_STAGE/krea/ios-app"
cp -a "$APP_ROOT/windows-app/"{launcher.c,krea.rc,krea.manifest,construir-windows.sh,construir-windows-x86.sh} "$SRC_STAGE/krea/windows-app/"
cp -a "$APP_ROOT/linux-app/"{krea-launcher.sh,construir-linux.sh,construir-distros.sh} "$SRC_STAGE/krea/linux-app/"
cp -a "$APP_ROOT/android-apk/"{AndroidManifest.xml,construir-apk.sh,src,res} "$SRC_STAGE/krea/android-apk/"
cp -a "$APP_ROOT/macos-app/"{Info.plist,Krea,LEEME-macOS.txt,construir-macos.sh} "$SRC_STAGE/krea/macos-app/"
cp -a "$APP_ROOT/ios-app/"{Krea.xcodeproj,Krea,LEEME-iOS.txt,construir-ios.sh} "$SRC_STAGE/krea/ios-app/"
rm -rf "$SRC_STAGE/krea/ios-app/Krea/www"
cp -a "$APP_ROOT/abrir-krea.sh" "$SRC_STAGE/krea/" 2>/dev/null || true
cat > "$SRC_STAGE/LEEME-FUENTE.txt" <<EOF
Krea Alpha ${VERSION_NAME} - código fuente
==========================================

Contenido:
- krea/ : aplicación web offline (HTML/CSS/JS), recursos propios, pruebas y README.
- krea/windows-app/ : launcher.c + recursos + construir-windows.sh (Krea.exe x64).
- krea/linux-app/   : krea-launcher.sh + construir-linux.sh + construir-distros.sh
                      (tar.gz, DEB, RPM, AppImage).
- krea/android-apk/ : AndroidManifest.xml, construir-apk.sh, src/ Java y res/ XML.
- krea/macos-app/  : Krea.app (lanzador bash + www + icono) y construir-macos.sh.
- krea/ios-app/    : proyecto Xcode iOS (SwiftUI + WKWebView + servidor local) y construir-ios.sh.

Compilar (requiere las herramientas indicadas en cada script):
- Web: abrir krea/index.html con un servidor local (python3 -m http.server).
- Windows: bash krea/windows-app/construir-windows.sh  (mingw-w64)
- Linux:   bash krea/linux-app/construir-linux.sh       (tar.gz)
           bash krea/linux-app/construir-distros.sh       (DEB, RPM, AppImage)
- Android: bash krea/android-apk/construir-apk.sh        (Android SDK 35 + Java)
- macOS:   bash krea/macos-app/construir-macos.sh        (.app portable en ZIP)
- iOS:     abrir krea/ios-app/Krea.xcodeproj en Xcode 15+ (macOS; compilar/firmar)
- Pruebas: node --test krea/tests/brush-qr.test.mjs

Nota: el keystore de firma Android no se incluye en el código fuente.
Krea es 100 % local: sin backend, cuentas, nube, anuncios ni telemetría.
EOF
rm -f "$SRC_TAR"
( cd "$BUILD" && tar -czf "$SRC_TAR" "$SRC_NAME" )
echo "Código fuente: $SRC_TAR"

# =============================================================================
# Copias al hub de descargas (8089) y sumas SHA-256
# =============================================================================
mkdir -p "$HUB"
for f in "$DEB" "$OUT/${PKG_NAME}.rpm" "$OUT/${PKG_NAME}.AppImage" "$SRC_TAR"; do
  [ -f "$f" ] && cp -a "$f" "$HUB/" && cp -a "$f" "$HOME/Descargas/" 2>/dev/null || true
done
for f in "$DEB" "$OUT/${PKG_NAME}.rpm" "$OUT/${PKG_NAME}.AppImage"; do
  [ -f "$f" ] && {
    b="$(basename "$f")"; h="$(sha256sum "$f" | cut -d' ' -f1)"
    { grep -v "  $b\$" "$OUT/SHA256SUMS.txt" 2>/dev/null || true; echo "$h  $b"; } > "$OUT/SHA256SUMS.new" && mv "$OUT/SHA256SUMS.new" "$OUT/SHA256SUMS.txt"
  }
done
# Hub unificado de descargas
if [ -d "$HUB" ]; then
  ( cd "$HUB" && sha256sum Krea${LANG_SUFFIX}.exe Krea${LANG_SUFFIX}-x86.exe Krea${LANG_SUFFIX}-v${VERSION_NAME}-windows-x64.zip Krea${LANG_SUFFIX}-v${VERSION_NAME}-windows-x86.zip Krea${LANG_SUFFIX}-v${VERSION_NAME}-linux-x64.tar.gz Krea${LANG_SUFFIX}-v${VERSION_NAME}-android.apk 2>/dev/null; \
    for f in Krea${LANG_SUFFIX}-v${VERSION_NAME}-linux-x64.deb Krea${LANG_SUFFIX}-v${VERSION_NAME}-linux-x64.rpm Krea${LANG_SUFFIX}-v${VERSION_NAME}-linux-x64.AppImage Krea${LANG_SUFFIX}-v${VERSION_NAME}-source-code.tar.gz Krea${LANG_SUFFIX}-v${VERSION_NAME}-macos.zip Krea${LANG_SUFFIX}-v${VERSION_NAME}-ios-xcode.zip; do [ -f "$f" ] && sha256sum "$f"; done ) | sort -k2 > "$HUB/SHA256SUMS.new" && mv "$HUB/SHA256SUMS.new" "$HUB/SHA256SUMS.txt"
fi

echo ""
echo "=== Resultados Linux ==="
ls -lh "$OUT"
echo "=== Hub de descargas ==="
ls -lh "$HUB"
