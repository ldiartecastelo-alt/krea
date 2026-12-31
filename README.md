# Krea

**Estudio de dibujo local, libre y multiplataforma.**

Krea es una aplicación de dibujo y pintura que funciona en el navegador y se empaqueta para Windows, Linux, Android, macOS e iOS. Está diseñada para ser **100 % local**: sin backend propio, sin cuentas obligatorias, sin anuncios, sin telemetría y sin IA externa. El respaldo en Google Drive es opcional.

> **Estado:** Alpha `0.4.54`. El proyecto está en desarrollo activo y algunas funciones (especialmente la publicación en tiendas y la sincronización nativa en iOS) aún están incompletas.

Página pública: <https://sites.google.com/view/krea-dibujo> · Descargas: [GitHub Releases](https://github.com/ldiartecastelo-alt/krea/releases)

![Vista general de Krea](capturas-demo/00-vista-general.png)

## Características principales

- **Motor de dibujo táctil y con lápiz:** Pointer Events, presión, velocidad, inclinación, grosor/opacidad, pinceles y borradores.
- **Flujo de trabajo completo:** capas, selección, transformación, texto, filtros, relleno, lazo, formas, reglas/simetría, materiales locales y capas 3D.
- **Animación y Pixel Art:** animación cuadro a cuadro, cámara, exportación y herramientas de pixel art.
- **Todo se guarda localmente:** proyectos en IndexedDB/localStorage, exportación e importación `.ipv`, imágenes y respaldos.
- **Google Drive opcional:** copia automática de respaldos `.ipv` y miniaturas usando el permiso `drive.file`.
- **Multiplataforma:** app web, APK Android con WebView nativo, ejecutable portable para Windows, paquetes Linux (AppImage/DEB/RPM/tar.gz), `.app` para macOS y proyecto Xcode para iOS.
- **Interfaz en español** y diseño adaptable a PC, tableta y teléfono.

Capturas de la interfaz en [`capturas-demo/`](capturas-demo/).

## Inicio rápido (web)

Requisitos: Python 3 para levantar un servidor estático local y un navegador moderno.

```bash
./abrir-krea.sh
# o bien:
python3 -m http.server 8765 --bind 127.0.0.1
```

Abre <http://127.0.0.1:8765/>. No hay paso de compilación para la app web: HTML, CSS y JavaScript se sirven directamente.

## Pruebas

Requiere Node.js 18 o superior:

```bash
node --test tests/brush-qr.test.mjs
```

También puedes comprobar la sintaxis de los scripts:

```bash
for f in *.js; do node --check "$f"; done
```

## Compilación por plataforma

Los scripts de empaquetado están incluidos en el repositorio. Algunos generan archivos en carpetas hermanas (`../linux`, `../windows`), así que conviene ejecutarlos desde una copia de trabajo del proyecto.

| Plataforma | Comando | Requisitos aproximados | Salida |
|---|---|---|---|
| **Android** | `bash android-apk/construir-apk.sh` | Android SDK 35 (`platforms;android-35`, `build-tools;35.0.0`), JDK 17+ | APK firmado en `android-apk/dist/` |
| **Linux (portable)** | `bash linux-app/construir-linux.sh` | Bash, Python 3 | `tar.gz` portable en `linux/` |
| **Linux (distros)** | `bash linux-app/construir-distros.sh` | `dpkg-deb`, `rpmbuild`, `curl`, `zip` y herramientas de AppImage | DEB, RPM, AppImage y código fuente |
| **Windows x64** | `bash windows-app/construir-windows.sh` | `mingw-w64` (`x86_64-w64-mingw32-gcc`, `windres`), `zip` | `Krea.exe` portable y ZIP |
| **Windows x86** | `bash windows-app/construir-windows-x86.sh` | Toolchain `mingw-w64` de 32 bits | `Krea.exe` portable y ZIP |
| **macOS** | `bash macos-app/construir-macos.sh` | Bash, `zip`, Python 3 con Pillow | `Krea.app` portable en ZIP (sin firma Apple) |
| **iOS** | `bash ios-app/construir-ios.sh` | Bash; compilar/firmar requiere **macOS + Xcode** | Proyecto Xcode listo para abrir |

### Notas importantes de compilación

- **Android:** el script genera una clave local en `android-apk/.keystore/` si no existe. Esa carpeta **no se sube al repositorio** y debe respaldarse en privado. Para publicar en Google Play se recomienda usar una keystore propia y segura, no la clave de desarrollo incluida.
- **Windows:** el ejecutable resultante no está firmado con un certificado Authenticode, por lo que SmartScreen puede mostrar un aviso.
- **macOS:** el `.app` no está firmado ni notarizado por Apple; Gatekeeper puede bloquearlo hasta que se firme con una cuenta de Apple Developer.
- **iOS:** el repositorio incluye el proyecto SwiftUI/WKWebView y el servidor local, pero no un IPA firmado. Hace falta una Mac con Xcode y una cuenta de Apple Developer para instalarlo o distribuirlo.

## Versiones en chino (繁體中文)

Krea incluye una capa de traducción (`lang-zh.js`) para generar distribuciones independientes en:

- **`zh-TW`**: chino tradicional / mandarín de Taiwán.
- **`zh-HK`**: chino tradicional / cantonés de Hong Kong (con terminología propia).

La versión en español no se modifica. Para construir una variante en chino, define `KREA_LANG` al ejecutar cualquier script de empaquetado:

```bash
KREA_LANG=zh-TW bash android-apk/construir-apk.sh
KREA_LANG=zh-HK bash linux-app/construir-distros.sh
KREA_LANG=zh-TW bash windows-app/construir-windows.sh
KREA_LANG=zh-HK bash macos-app/construir-macos.sh
KREA_LANG=zh-TW bash ios-app/construir-ios.sh
```

Los archivos generados llevan el sufijo `-zh-TW` o `-zh-HK` (por ejemplo `Krea-zh-TW-v0.4.55-alpha.apk`) y se guardan en carpetas `windows-zh-TW/` o `windows-zh-HK/` junto a `SHA256SUMS.txt`. La traducción se activa según `<html lang="zh-TW">` o `<html lang="zh-HK">` en `index.html`.

## Google Drive

- En **Android**, el acceso usa la cuenta de Google del sistema y el selector de carpeta de Drive (SAF). No requiere Client ID dentro de la app.
- En **PC/web**, el botón «Acceder con Google» usa OAuth 2.0 con el Client ID público de Krea incrustado en `drive-config.js`. Los orígenes/redirecciones locales registrados son `http://127.0.0.1:41737` a `41742`.
- Si haces un fork y cambias puertos o publicas la web en otro dominio, **registra tus propias URLs** en Google Cloud o deja `KREA_DRIVE_CLIENT_ID` vacío para usar Krea sin Drive.
- Un Client ID de aplicación web **no es un secreto**; aun así, nunca subas `client_secret`, tokens, contraseñas ni la keystore de Android.
- Limitaciones actuales de la sincronización: el token web dura aproximadamente una hora y no hay `refresh_token` persistente; la sincronización es principalmente de subida y restauración manual desde la lista de Drive, sin mezcla automática de conflictos entre dispositivos. La sincronización nativa en iOS está pendiente.

## Estructura del proyecto

```text
.
├── index.html, app.js, reskin.js, features*.js, parity-*.js   App web principal
├── layout.css, reskin.css, styles.css, android/, tablet/, desktop/
├── assets/                      Logos, iconos e imágenes propias
├── drive-backup.js              Respaldo y OAuth de Google Drive
├── drive-config.js              Client ID público de OAuth web
├── tests/                       Pruebas unitarias y fixtures
├── android-apk/                 WebView nativo Android (Java + recursos + script)
├── windows-app/                 Lanzador nativo Windows (C + mingw-w64)
├── linux-app/                   Lanzador Linux y empaquetado DEB/RPM/AppImage
├── macos-app/                   Lanzador macOS y creación del .app
├── ios-app/                     Proyecto Xcode iOS (SwiftUI + WKWebView)
├── capturas-demo/               Capturas de demostración
└── docs/NOTAS-DESARROLLO.md     Notas históricas detalladas de desarrollo
```

## Contribuir

Las contribuciones son bienvenidas: correcciones, mejoras de accesibilidad, nuevas herramientas de dibujo, traducciones, documentación, pruebas y empaquetado para más plataformas.

- Lee [`CONTRIBUTING.md`](CONTRIBUTING.md) antes de abrir un pull request.
- Usa las plantillas de issues en `.github/ISSUE_TEMPLATE/`.
- Para vulnerabilidades, sigue [`SECURITY.md`](SECURITY.md).
- Al participar aceptas el [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

## Licencia

Krea se distribuye bajo la licencia **MIT**. Consulta [`LICENSE`](LICENSE).

Incluye componentes de terceros con sus propias licencias; consulta [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Krea es un proyecto independiente. No está afiliado, patrocinado ni respaldado por ibisPaint; las menciones a otras aplicaciones son comparativas o de inspiración funcional y todos los recursos gráficos, iconos y código propios son originales de Krea.
