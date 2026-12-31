# Cómo contribuir a Krea

¡Gracias por tu interés en mejorar Krea! Cualquier ayuda cuenta: código, pruebas, documentación, traducciones, iconos propios, reportes de errores o tareas de empaquetado.

## Antes de empezar

- Revisa los issues abiertos y las plantillas en `.github/ISSUE_TEMPLATE/`.
- Para cambios grandes, abre primero un issue para acordar el enfoque.
- Al participar aceptas el [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
- Las contribuciones de código se aceptan bajo la licencia **MIT** del proyecto.

## Entorno de desarrollo

La app web no necesita compilación ni `npm install`:

```bash
./abrir-krea.sh
# o:
python3 -m http.server 8765 --bind 127.0.0.1
```

Abre <http://127.0.0.1:8765/> en un navegador moderno (Chrome/Chromium, Edge o Firefox).

Requisitos para pruebas: Node.js 18+.

```bash
node --test tests/brush-qr.test.mjs
for f in *.js; do node --check "$f"; done
for f in $(find . -name '*.sh' -not -path '*/build/*' -not -path '*/dist/*'); do bash -n "$f"; done
```

## Estilo del código

- Mantén el estilo existente: JavaScript vanilla, sin bundler ni framework adicional en la app web.
- La interfaz está en español; usa textos claros y coherentes con el resto de la app.
- No añadas dependencias externas ni servicios en la nube sin discutirlo antes: Krea es una app local y sin telemetría.
- Conecta siempre los controles nuevos a estado real y persistente; evita botones decorativos o funciones simuladas.
- Conserva los recursos propios de Krea. **No copies código, iconos, nombres, logotipos ni recursos de ibisPaint ni de otras apps**; si te inspiras en una función, impleméntala con recursos y código originales.
- Respeta las licencias de dependencias de terceros (ver [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).

## Flujo de trabajo con Git

1. Haz un fork del repositorio y crea una rama descriptiva:
   ```bash
   git checkout -b fix/descripcion-corta
   ```
2. Realiza cambios pequeños y enfocados.
3. Ejecuta las pruebas y comprobaciones de sintaxis.
4. Si añades una función visible, actualiza `changelog.js`/`docs/NOTAS-DESARROLLO.md` si aplica y describe la prueba manual realizada.
5. Abre un pull request explicando qué problema resuelve y cómo probarlo.

## Qué no se debe subir

- `android-apk/.keystore/` ni ningún archivo `.keystore`, `.jks`, `.p12`, `.pem` o `.key`.
- Contraseñas, tokens de OAuth, `client_secret` o credenciales personales.
- Archivos generados en `build/`, `dist/`, APK, EXE, DEB, RPM, AppImage, ZIP o logotipos/capturas privadas.
- Respaldos de proyectos personales o datos de usuarios.

El Client ID web de OAuth incluido en `drive-config.js` es público por diseño (no es un secreto). Para tus pruebas, puedes usar el de Krea o registrar tu propio cliente OAuth.

## Probar cambios de interfaz

- Prueba en navegador de escritorio y, cuando aplique, en móvil/tableta (o con las herramientas de desarrollo).
- Verifica que los botones nuevos funcionen con ratón, táctil y lápiz (Pointer Events).
- Comprueba que no se rompan los atajos de teclado ni el guardado local.
- Si el cambio afecta a Google Drive, indícalo claramente en el PR y no publiques capturas con datos personales.

## Compilaciones nativas

Cada plataforma tiene su script en `android-apk/`, `windows-app/`, `linux-app/`, `macos-app/` e `ios-app/`. Las instrucciones y requisitos están en el [`README.md`](README.md). Los cambios a empaquetadores deben indicar en el PR si se compilaron y probaron, y en qué sistema.

## Reportar problemas

Usa las plantillas de issues incluyendo:

- Plataforma y versión de Krea (`Ajustes` o `changelog.js`).
- Navegador o sistema operativo.
- Pasos para reproducirlo.
- Resultado esperado y resultado real.
- Capturas o consola de errores si es posible (sin datos personales).

Para vulnerabilidades de seguridad, sigue [`SECURITY.md`](SECURITY.md) en lugar de abrir un issue público.
