/* Krea · Configuración opcional del respaldo directo a Google Drive en navegador.
 * En la app Android NO hace falta: el acceso a Drive se hace con la cuenta del
 * sistema (selector de Google Drive) y no requiere credenciales en la app.
 * Para el respaldo directo en navegador, coloca aquí tu ID de cliente OAuth web
 * (Google Cloud → Credenciales → ID de cliente OAuth → Aplicación web) con el
 * origen de esta página autorizado. Déjalo vacío para usar solo la app Android
 * o la copia local .ipv.
 *
 * El Client ID de una aplicación web de OAuth es público por diseño (no es un
 * secreto). Este es el cliente oficial de Krea; si haces un fork, registra tu
 * propio cliente y tus propias URLs de redirección, o déjalo vacío. */
window.KREA_DRIVE_CLIENT_ID = '490066916148-pcn59c1a1ar5c4t55uqh9lf3s41bno32.apps.googleusercontent.com';
