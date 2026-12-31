# Seguridad

## Versiones compatibles

Krea está en fase **alpha**. Las correcciones de seguridad se aplican sobre la última versión publicada en la rama principal (`0.4.54-alpha` en adelante).

## Cómo reportar una vulnerabilidad

**No abras un issue público** para vulnerabilidades de seguridad.

Envía un informe privado a **ldiartecastelo@gmail.com** con:

- Descripción del problema y su impacto.
- Pasos para reproducirlo o prueba de concepto.
- Plataforma/versión afectada (web, Android, Windows, Linux, macOS, iOS).
- Si lo deseas, una propuesta de solución.

Si más adelante se habilita *Private vulnerability reporting* en GitHub, también podrás usar ese canal.

## Alcance y notas importantes

- Krea es una aplicación local: no tiene servidor propio ni base de datos en la nube.
- El Client ID de OAuth web incluido en `drive-config.js` es público por diseño y no se considera un secreto.
- **Nunca** publiques en issues, pull requests o capturas: keystores de firma Android, contraseñas, tokens de acceso, `client_secret`, respaldos `.ipv` personales ni datos de menores.
- El script de compilación Android incluye una keystore local de desarrollo. Para compilaciones de distribución oficial se debe usar una keystore privada y segura fuera del repositorio.
- La app solo solicita el permiso `drive.file` de Google Drive, que limita el acceso a los archivos creados o autorizados por Krea.

Gracias por ayudar a mantener Krea seguro para sus usuarios.
