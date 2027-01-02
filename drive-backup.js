/* ============================================================================
 * Krea · Sección «Respaldos en Google Drive»
 * ----------------------------------------------------------------------------
 * Interfaz tipo ibisPaint: cabecera con cuenta de Google, estado de
 * sincronización, buscador, lista de copias .ipv con miniatura y menú ⋮, y
 * barra inferior Galería / Drive / Ajustes.
 *
 * Krea sigue siendo local y funciona sin conexión. La copia en Drive es
 * opcional y solo se activa al acceder con la cuenta de Google del usuario:
 *  - Android (APK): botón «Acceder a tu cuenta de Google» → selector de cuenta
 *    y carpeta de Google Drive del sistema (SAF) una sola vez; la app guarda y
 *    actualiza los .ipv automáticamente en esa carpeta, sin credenciales ni
 *    conexiones externas de la WebView.
 *  - Navegador: si drive-config.js define un ID de cliente OAuth web, el mismo
 *    botón abre el consentimiento de Google y usa Drive API v3 (drive.file);
 *    si no, permite guardar/restaurar copias locales .ipv.
 * ========================================================================== */
(() => {
  'use strict';
  const LS = { CONFIG: 'krea:driveConfig', AUTO: 'krea:driveAuto', LAST: 'krea:driveLast', PENDING: 'krea:driveOAuthPending', GMAIL: 'krea:driveGmail' };
  const CHUNK = 128 * 1024;
  const STEP = 0x8000;
  const SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.file';
  const GD = 'https://www.googleapis.com/drive/v3';
  const GU = 'https://www.googleapis.com/upload/drive/v3';

  let pageEl = null;
  let inited = false;
  let pageOpen = false;
  let busy = false;
  let syncing = false;
  let connecting = false;
  let token = null;            // { value, exp } solo en memoria
  let tokenClient = null;
  let gisPromise = null;
  let pendingDest = null;
  let autoTimer = 0;
  let lastAutoAt = 0;
  let folderCache = null;
  let lastFolderShown = null;
  let searchQuery = '';
  let listItems = [];
  let listLoading = false;
  let listError = '';
  let thumbUrls = [];
  let thumbCache = new Map();      // nombre de miniatura en Drive -> objectURL
  let thumbPending = new Map();
  let listSeq = 0;
  let listRenderSeq = 0;
  let menuOpenName = null;
  let driveError = '';
  let listErrorMsg = '';
  let accountInfo = { email: '', name: '' };
  let lastFlushAt = 0;

  const $ = (id) => document.getElementById(id);
  const toast = (msg) => {
    try { if (window.Krea && Krea.showToast) { Krea.showToast(msg); return; } } catch (e) {}
    try { if (window.KreaAndroid && KreaAndroid.toast) KreaAndroid.toast(msg); } catch (e) {}
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtSize = (n) => {
    n = +n || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  };
  const fmtDriveDate = (ts) => {
    ts = +ts || 0;
    if (!ts) return '';
    try {
      const d = new Date(ts), now = new Date();
      const sameDay = d.toDateString() === now.toDateString();
      const y = new Date(now.getTime() - 86400000);
      const yest = d.toDateString() === y.toDateString();
      const time = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
      if (sameDay) return 'Hoy, ' + time;
      if (yest) return 'Ayer, ' + time;
      return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (e) { return ''; }
  };
  const fmtLastDate = (ts) => {
    try { return new Date(ts).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return new Date(ts).toLocaleString(); }
  };
  const safeName = (name, fb) => {
    try { if (window.KreaUI && typeof KreaUI.safeName === 'function') return KreaUI.safeName(name, fb || 'krea'); } catch (e) {}
    return String(name || fb || 'krea').toLowerCase().replace(/[^\w\-]+/g, '-').replace(/^-+|-+$/g, '') || (fb || 'krea');
  };

  const ICON = {
    driveLogo: '<svg viewBox="0 0 87.3 78" class="drive-glogo" aria-hidden="true"><path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"/><path fill="#00ac47" d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"/><path fill="#ea4335" d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"/><path fill="#00832d" d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"/><path fill="#2684fc" d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"/><path fill="#ffba00" d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"/></svg>',
    googleG: '<svg viewBox="0 0 48 48" class="drive-google-g" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.3 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.4-.4-3.5z"/></svg>'
  };

  function nativeBridge() {
    try {
      const a = window.KreaAndroid;
      if (a && typeof a.driveAvailable === 'function' && a.driveAvailable()) return a;
    } catch (e) {}
    return null;
  }
  function hasAndroidShell() { return !!window.KreaAndroid; }

  function getConfig() {
    try { return Object.assign({ clientId: '' }, JSON.parse(localStorage.getItem(LS.CONFIG) || '{}')); }
    catch (e) { return { clientId: '' }; }
  }
  function configuredClientId() {
    try {
      if (window.KREA_DRIVE_CLIENT_ID && String(window.KREA_DRIVE_CLIENT_ID).trim()) return String(window.KREA_DRIVE_CLIENT_ID).trim();
    } catch (e) {}
    return (getConfig().clientId || '').trim();
  }
  function savedGmail() { try { return localStorage.getItem(LS.GMAIL) || ''; } catch (e) { return ''; } }
  function saveGmail(v) { try { localStorage.setItem(LS.GMAIL, String(v || '').trim()); } catch (e) {} }
  function openDriveWebLogin() {
    // Redirección directa y fiable en el navegador actual (sin ventanas emergentes que
    // Chromium en modo app puede bloquear). Google pide iniciar sesión si hace falta.
    const url = 'https://drive.google.com/drive/my-drive';
    try { location.assign(url); } catch (e) { try { location.href = url; } catch (e2) {} }
  }
  function autoEnabled() { try { return localStorage.getItem(LS.AUTO) === '1'; } catch (e) { return false; } }
  function setAuto(on) { try { localStorage.setItem(LS.AUTO, on ? '1' : '0'); } catch (e) {} }
  function getLast() {
    try { return JSON.parse(localStorage.getItem(LS.LAST) || 'null'); } catch (e) { return null; }
  }
  function rememberBackup(name, size, where, auto) {
    const rec = { at: Date.now(), name: name || 'respaldo.ipv', size: +size || 0, where: where || 'Google Drive' };
    try { localStorage.setItem(LS.LAST, JSON.stringify(rec)); } catch (e) {}
    if (auto) lastAutoAt = Date.now();
    try { document.dispatchEvent(new CustomEvent('krea:drive-backup', { detail: rec })); } catch (e) {}
  }
  function tokenValid() { return !!(token && token.value && Date.now() < token.exp); }
  function connectedNow() {
    const A = nativeBridge();
    if (A) return !!(A.driveFolderName && (A.driveFolderName() || ''));
    return tokenValid();
  }
  function folderNameNow() {
    const A = nativeBridge();
    return A && A.driveFolderName ? (A.driveFolderName() || '') : '';
  }
  function nativeAccountName() {
    const A = nativeBridge();
    try { return (A && typeof A.driveAccountName === 'function' && A.driveAccountName()) || ''; } catch (e) { return ''; }
  }
  function syncNativeAccount() {
    if (!nativeBridge()) return;
    const acc = nativeAccountName();
    accountInfo = { email: acc, name: acc };
  }

  // -------------------------------------------------------------------------
  // Utilidades de archivos / puente nativo Android (SAF)
  // -------------------------------------------------------------------------
  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += STEP) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + STEP)));
    }
    return btoa(bin);
  }
  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function saveNativeBlob(blob, filename, picked, mime) {
    const A = nativeBridge();
    if (!A) throw new Error('El puente de Android no está disponible');
    const opened = picked ? A.beginPickedDriveFile() : A.beginDriveFile(filename, mime || 'application/json');
    if (!opened) throw new Error('No se pudo abrir la carpeta de Drive. Vuelve a acceder con tu cuenta.');
    try {
      for (let off = 0; off < blob.size; off += CHUNK) {
        const ab = await blob.slice(off, off + CHUNK).arrayBuffer();
        if (!A.appendDriveChunk(bytesToBase64(new Uint8Array(ab)))) throw new Error('Error al escribir el respaldo');
      }
      const dest = A.endDriveFile();
      if (!dest) throw new Error('No se pudo finalizar el respaldo');
      return dest;
    } catch (e) {
      try { A.cancelDriveFile(); } catch (e2) {}
      throw e;
    }
  }

  async function readNativeBackupBlob(name) {
    const A = nativeBridge();
    if (!A || typeof A.beginReadDriveFile !== 'function') throw new Error('Lectura de Drive no disponible');
    if (!A.beginReadDriveFile(name)) throw new Error('No se pudo abrir la copia en Drive');
    const parts = []; let total = 0;
    try {
      for (;;) {
        const chunk = A.readDriveChunk();
        if (!chunk) break;
        const bytes = base64ToBytes(chunk);
        parts.push(bytes); total += bytes.length;
        if (total > 320 * 1024 * 1024) throw new Error('La copia es demasiado grande');
      }
    } finally { try { A.endReadDriveFile(); } catch (e) {} }
    return new Blob(parts, { type: 'application/json' });
  }

  function pickNativeDestination(filename) {
    return new Promise((resolve) => {
      const A = nativeBridge();
      if (!A || typeof A.pickDriveDestination !== 'function') { resolve({ ok: false, reason: 'Selector no disponible' }); return; }
      let done = false;
      const finish = (ok, reason) => {
        if (done) return; done = true;
        clearTimeout(timer); pendingDest = null;
        resolve({ ok: !!ok, reason: reason || '' });
      };
      const timer = setTimeout(() => finish(false, 'Tiempo agotado esperando el selector'), 180000);
      pendingDest = finish;
      try {
        const started = A.pickDriveDestination(filename, 'application/json');
        if (started === false) finish(false, 'No se pudo abrir el selector');
      } catch (e) { finish(false, String(e && e.message || e)); }
    });
  }

  // -------------------------------------------------------------------------
  // Google Drive directo en navegador (GIS token client + REST v3)
  // -------------------------------------------------------------------------
  function loadGis() {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-krea-gis]');
      const done = () => {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) resolve();
        else { gisPromise = null; reject(new Error('No se pudo cargar el acceso de Google')); }
      };
      if (existing) { existing.addEventListener('load', done, { once: true }); existing.addEventListener('error', () => { gisPromise = null; reject(new Error('Sin conexión con Google')); }, { once: true }); return; }
      const sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client';
      sc.async = true; sc.defer = true; sc.dataset.kreaGis = '1';
      const timer = setTimeout(() => { gisPromise = null; reject(new Error('Tiempo agotado cargando el acceso de Google')); }, 15000);
      sc.onload = () => { clearTimeout(timer); done(); };
      sc.onerror = () => { clearTimeout(timer); gisPromise = null; reject(new Error('Sin conexión con Google')); };
      document.head.appendChild(sc);
    });
    return gisPromise;
  }

  function oauthRedirectUri() {
    try { return location.origin + location.pathname; } catch (e) { return ''; }
  }
  function consumeOAuthRedirect() {
    try {
      const raw = String(location.hash || '').replace(/^#/, '');
      if (!raw || !/(access_token|error)=/.test(raw)) return null;
      const p = new URLSearchParams(raw);
      const tok = p.get('access_token');
      const err = p.get('error');
      let pending = null;
      try { pending = JSON.parse(localStorage.getItem(LS.PENDING) || 'null'); } catch (e) {}
      const hadPending = !!pending;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      if (tok) {
        if (pending && pending.state && p.get('state') && pending.state !== p.get('state')) {
          try { localStorage.removeItem(LS.PENDING); } catch (e) {}
          return { ok: false, pending: hadPending, error: 'La respuesta de Google no coincide con la solicitud' };
        }
        token = { value: tok, exp: Date.now() + ((Number(p.get('expires_in')) || 3600) * 1000) - 60000 };
        folderCache = null; accountInfo = { email: '', name: '' };
        try { localStorage.removeItem(LS.PENDING); } catch (e) {}
        setAuto(true);
        return { ok: true, pending: hadPending, token: tok };
      }
      if (err) {
        try { localStorage.removeItem(LS.PENDING); } catch (e) {}
        return { ok: false, pending: hadPending, error: p.get('error_description') || err };
      }
    } catch (e) {}
    return null;
  }
  async function connectDriveInternal() {
    const clientId = configuredClientId();
    if (!clientId) throw new Error('Configura primero el acceso de Google Drive');
    // Flujo de redirección completo (sin ventanas emergentes): el navegador actual
    // (Firefox/Chrome/Edge) va a la pantalla real de cuentas de Google y vuelve a Krea.
    const state = 'krea_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { localStorage.setItem(LS.PENDING, JSON.stringify({ state, at: Date.now() })); } catch (e) {}
    const q = new URLSearchParams({
      client_id: clientId,
      redirect_uri: oauthRedirectUri(),
      response_type: 'token',
      scope: SCOPE,
      state,
      prompt: 'select_account',
      include_granted_scopes: 'true'
    });
    const hint = savedGmail();
    if (hint && /@/.test(hint)) q.set('login_hint', hint);
    const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + q.toString();
    // La navegación completa recarga Krea en la misma pestaña/ventana; al volver,
    // consumeOAuthRedirect detecta el token y sincroniza automáticamente.
    try { location.assign(authUrl); } catch (e) { location.href = authUrl; }
    return new Promise(() => {});
  }

  async function refreshUserInfo(accessToken) {
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + accessToken } });
      if (res && res.ok) {
        const j = await res.json();
        if (j) { accountInfo = { email: String(j.email || ''), name: String(j.name || '') }; refreshDrivePage(); return; }
      }
    } catch (e) {}
    accountInfo = { email: '', name: '' };
  }

  async function connectDrive() {
    if (connecting) return false;
    connecting = true; refreshDrivePage();
    try {
      await connectDriveInternal();
      setAuto(true);
      lastAutoAt = 0;
      refreshDrivePage();
      toast('Cuenta de Google conectada · respaldo automático al salir');
      lastAutoAt = 0;
      return true;
    } catch (e) {
      console.warn('[KreaDrive] conexión:', e);
      toast(String(e && e.message || e));
      return false;
    } finally {
      connecting = false; refreshDrivePage();
    }
  }

  function revokeDriveThumbCache() {
    thumbCache.forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) {} });
    thumbCache.clear(); thumbPending.clear();
  }

  function disconnectWebDrive() {
    token = null; tokenClient = null; folderCache = null; accountInfo = { email: '', name: '' };
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = 0; }
    setAuto(false);
    listItems = []; listError = ''; listErrorMsg = ''; driveError = '';
    revokeDriveThumbCache();
    refreshDrivePage();
    toast('Cuenta de Google desconectada');
  }

  async function driveFetch(pathOrUrl, opts) {
    const isUpload = pathOrUrl.indexOf('/upload/') === 0;
    const url = /^https?:/i.test(pathOrUrl) ? pathOrUrl : ((isUpload ? GU : GD) + (isUpload ? pathOrUrl.slice(7) : pathOrUrl));
    const o = Object.assign({}, opts || {});
    o.headers = Object.assign({}, o.headers || {}, { Authorization: 'Bearer ' + token.value });
    const res = await fetch(url, o);
    if (res.status === 401) { token = null; throw new Error('La sesión de Drive caducó. Vuelve a acceder con tu cuenta.'); }
    if (!res.ok) {
      let msg = 'Error ' + res.status;
      try { const j = await res.json(); if (j && j.error && j.error.message) msg = j.error.message; } catch (e) {}
      throw new Error(msg);
    }
    if (res.status === 204) return {};
    try { return await res.json(); } catch (e) { return {}; }
  }

  const escQ = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  async function findFolder(name, parentId) {
    const q = `name='${escQ(name)}' and mimeType='application/vnd.google-apps.folder' and trashed=false and '${escQ(parentId)}' in parents`;
    const url = `${GD}/files?` + new URLSearchParams({ q, fields: 'files(id,name)', pageSize: '10', spaces: 'drive', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' }).toString();
    const data = await driveFetch(url);
    return (data.files && data.files[0] && data.files[0].id) || null;
  }
  async function createFolder(name, parentId) {
    const data = await driveFetch(`${GD}/files?fields=id,name&supportsAllDrives=true`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parentId || 'root'] })
    });
    if (!data.id) throw new Error('No se pudo crear la carpeta en Drive');
    return data.id;
  }
  async function ensureDriveFolder() {
    const cfg = configuredClientId();
    if (folderCache && folderCache.clientId === cfg) return folderCache;
    let kreaId = await findFolder('Krea', 'root');
    if (!kreaId) kreaId = await createFolder('Krea', 'root');
    let backupId = await findFolder('Respaldos', kreaId);
    if (!backupId) backupId = await createFolder('Respaldos', kreaId);
    folderCache = { clientId: cfg, kreaId, backupId };
    return folderCache;
  }
  async function uploadToDrive(blob, filename, mime) {
    if (!tokenValid()) throw new Error('Drive no conectado');
    const m = mime || blob.type || 'application/json';
    const folders = await ensureDriveFolder();
    const q = `name='${escQ(filename)}' and '${folders.backupId}' in parents and trashed=false`;
    const listUrl = `${GD}/files?` + new URLSearchParams({ q, fields: 'files(id,name)', pageSize: '10', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' }).toString();
    const found = await driveFetch(listUrl);
    const existingId = found.files && found.files[0] && found.files[0].id;
    if (existingId) {
      const updated = await driveFetch(`/upload/files/${encodeURIComponent(existingId)}?uploadType=media&fields=id,name,size&supportsAllDrives=true`, {
        method: 'PATCH', headers: { 'Content-Type': m }, body: blob
      });
      return { id: updated.id || existingId, name: updated.name || filename, size: updated.size || blob.size };
    }
    const boundary = 'krea-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    const metadata = JSON.stringify({ name: filename, parents: [folders.backupId], mimeType: m });
    const pre = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${m}\r\n\r\n`;
    const post = `\r\n--${boundary}--`;
    const body = new Blob([pre, blob, post], { type: 'multipart/related; boundary=' + boundary });
    const created = await driveFetch('/upload/files?uploadType=multipart&fields=id,name,size&supportsAllDrives=true', {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body
    });
    return { id: created.id, name: created.name || filename, size: created.size || blob.size };
  }

  async function listBackupsFromDrive() {
    const A = nativeBridge();
    if (A) {
      try {
        if (typeof A.listDriveFiles !== 'function') throw new Error('La app Android no permite listar Drive');
        const raw = A.listDriveFiles();
        const arr = JSON.parse(raw || '[]');
        return (Array.isArray(arr) ? arr : []).map((x) => ({
          name: String(x.name || ''), size: +x.size || 0, modified: +x.modified || 0, id: '', source: 'android'
        })).filter((x) => x.name);
      } catch (e) {
        console.warn('[KreaDrive] listar Android:', e);
        throw new Error('No se pudo leer la carpeta de Google Drive');
      }
    }
    if (!tokenValid()) return [];
    try {
      const folders = await ensureDriveFolder();
      const q = `'${folders.backupId}' in parents and trashed=false`;
      const url = `${GD}/files?` + new URLSearchParams({ q, fields: 'files(id,name,size,modifiedTime)', orderBy: 'modifiedTime desc', pageSize: '100', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' }).toString();
      const data = await driveFetch(url);
      return (data.files || []).filter((f) => f && f.name).map((f) => ({
        name: f.name, size: +f.size || 0, modified: Date.parse(f.modifiedTime) || 0, id: f.id || '', source: 'web'
      }));
    } catch (e) { console.warn('[KreaDrive] listar Drive:', e); throw e; }
  }

  async function downloadBackupBlob(item) {
    const A = nativeBridge();
    if (A) return readNativeBackupBlob(item.name);
    if (!tokenValid()) throw new Error('Drive no conectado');
    const url = `${GD}/files/${encodeURIComponent(item.id)}?alt=media&supportsAllDrives=true`;
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token.value } });
    if (res.status === 401) { token = null; throw new Error('La sesión de Drive caducó'); }
    if (!res.ok) throw new Error('No se pudo descargar la copia de Drive');
    return res.blob();
  }

  async function deleteBackupFromDrive(item) {
    const A = nativeBridge();
    if (A) {
      if (typeof A.deleteDriveFile !== 'function') throw new Error('Eliminar en Drive no disponible');
      if (!A.deleteDriveFile(item.name)) throw new Error('No se pudo eliminar la copia');
      return true;
    }
    if (!tokenValid()) throw new Error('Drive no conectado');
    await driveFetch(`${GD}/files/${encodeURIComponent(item.id)}?supportsAllDrives=true`, { method: 'DELETE' });
    return true;
  }

  async function persistBackupToDrive(built, thumbBlob) {
    const filename = built.filename;
    const thumbName = filename.replace(/\.ipv$/i, '') + '.thumb.png';
    const A = nativeBridge();
    if (A) {
      const folder = (A.driveFolderName && A.driveFolderName()) || '';
      if (!folder) throw new Error('Sin carpeta de Google Drive');
      const saved = await saveNativeBlob(built.blob, filename, false, 'application/json');
      if (thumbBlob) { try { await saveNativeBlob(thumbBlob, thumbName, false, 'image/png'); } catch (e) {} }
      return { name: saved || filename, size: built.size, native: true };
    }
    const up = await uploadToDrive(built.blob, filename, 'application/json');
    if (thumbBlob) { try { await uploadToDrive(thumbBlob, thumbName, 'image/png'); } catch (e) {} }
    return { name: up.name || filename, size: built.size, uploaded: true, id: up.id };
  }

  async function getCurrentThumbBlob() {
    try {
      if (!window.Krea || !Krea.dbGetAll) return null;
      const recs = await Krea.dbGetAll() || [];
      const id = Krea.state.currentProjectId || (Krea.state.doc && Krea.state.doc.id);
      const rec = recs.find((r) => r.id === id) || recs.find((r) => !r.deletedAt && r.name === (Krea.state.doc && Krea.state.doc.name));
      return rec && rec.thumb ? rec.thumb : null;
    } catch (e) { return null; }
  }

  // -------------------------------------------------------------------------
  // Copia manual / automática
  // -------------------------------------------------------------------------
  async function backupNow(opts) {
    const auto = !!(opts && opts.auto);
    const K = window.Krea;
    if (busy) { if (auto) scheduleAutoBackup(5000); return { ok: false, busy: true }; }
    if (!K || !K.state || !K.state.doc) { if (!auto) toast('No hay ningún dibujo abierto'); return { ok: false }; }
    if (!window.KreaIO || typeof window.KreaIO.buildBackupBlob !== 'function') { if (!auto) toast('El respaldo no está disponible'); return { ok: false }; }
    busy = true; refreshDrivePage();
    try {
      const built = await window.KreaIO.buildBackupBlob({ history: !auto });
      if (!built || !built.blob) throw new Error('No se pudo preparar el respaldo');
      const thumbBlob = await getCurrentThumbBlob();
      const A = nativeBridge();

      if (A) {
        const folder = (A.driveFolderName && A.driveFolderName()) || '';
        if (!folder && auto) return { ok: false, skipped: true };
        if (folder) {
          const saved = await persistBackupToDrive(built, thumbBlob);
          clearDriveError();
          rememberBackup(saved.name, built.size, 'Google Drive · ' + folder, auto);
          toast(auto ? 'Copia automática guardada en Google Drive' : 'Respaldo guardado en Drive: ' + saved.name);
          return { ok: true, where: 'drive', native: true, name: saved.name };
        }
        const picked = await pickNativeDestination(built.filename);
        if (!picked.ok) {
          if (picked.reason && picked.reason !== 'Cancelado') toast(picked.reason);
          return { ok: false, cancelled: true };
        }
        const savedName = await saveNativeBlob(built.blob, built.filename, true, 'application/json');
        clearDriveError();
        rememberBackup(savedName, built.size, 'Google Drive', auto);
        toast('Respaldo guardado: ' + savedName);
        return { ok: true, where: 'drive', native: true, name: savedName };
      }

      // Navegador / escritorio
      if (!tokenValid()) {
        const hasClient = !!configuredClientId();
        if (auto || !hasClient) {
          if (!auto) {
            downloadBlob(built.blob, built.filename);
            rememberBackup(built.filename, built.size, 'Copia local (.ipv)', false);
            toast('Sin cuenta de Google conectada: se guardó una copia local .ipv');
          }
          return { ok: false, needsConnect: true, downloaded: !auto };
        }
        const ok = await connectDrive();
        if (!ok || !tokenValid()) throw new Error('Drive no conectado');
      }
      const up = await persistBackupToDrive(built, thumbBlob);
      clearDriveError();
      rememberBackup(up.name || built.filename, built.size, 'Google Drive', auto);
      toast(auto ? 'Copia automática guardada en Google Drive' : 'Respaldo guardado en Google Drive: ' + (up.name || built.filename));
      return { ok: true, where: 'drive', uploaded: true, id: up.id, name: up.name || built.filename };
    } catch (e) {
      console.warn('[KreaDrive] respaldo:', e);
      setDriveError(String(e && e.message || e));
      if (!auto) toast(String(e && e.message || e));
      return { ok: false, error: String(e && e.message || e) };
    } finally {
      busy = false; refreshDrivePage();
    }
  }

  function autoSourceReady() {
    return connectedNow();
  }
  function scheduleAutoBackup(delay) {
    if (!autoEnabled()) return;
    if (autoTimer) clearTimeout(autoTimer);
    const minGap = 30000;
    const elapsed = Date.now() - lastAutoAt;
    const wait = Math.max(delay == null ? 10000 : delay, elapsed < minGap ? minGap - elapsed : 0);
    autoTimer = setTimeout(() => { autoTimer = 0; runAutoBackup(); }, wait);
  }
  async function runAutoBackup() {
    if (!autoEnabled() || busy || syncing) { if (busy || syncing) scheduleAutoBackup(5000); return; }
    if (!autoSourceReady()) return;
    const r = await backupNow({ auto: true });
    if (r && !r.ok && !r.skipped && !r.busy) scheduleAutoBackup(45000);
  }

  function downloadBlob(blob, filename) {
    try {
      const a = document.createElement('a');
      const url = URL.createObjectURL(blob);
      a.href = url; a.download = filename || 'krea.ipv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
    } catch (e) { toast('No se pudo descargar la copia local'); }
  }

  // -------------------------------------------------------------------------
  // Página / sección «Respaldos en Google Drive»
  // -------------------------------------------------------------------------
  function ensurePage() {
    if (pageEl) return pageEl;
    let sec = $('driveSection');
    if (!sec) {
      document.body.insertAdjacentHTML('beforeend', `
        <section id="driveSection" class="drive-section hidden" aria-label="Respaldos en Google Drive">
          <header class="drive-top">
            <button type="button" id="driveBackBtn" class="drive-back" aria-label="Atrás"><svg><use href="#i-chevron-left"></use></svg></button>
            <h1>Respaldos en Google Drive</h1>
            <div class="drive-logo" aria-hidden="true">${ICON.driveLogo}</div>
            <div class="drive-account" id="driveAccountBox"></div>
          </header>
          <div class="drive-syncbar">
            <span id="driveSyncStatus" class="drive-sync-status">Google Drive · sin conectar</span>
            <button type="button" id="driveSyncNowBtn" class="drive-sync-btn"><svg><use href="#i-drive"></use></svg><span>Sincronizar ahora</span></button>
          </div>
          <div class="drive-main">
            <label class="drive-search"><svg><use href="#i-search"></use></svg><input id="driveSearchInput" type="search" placeholder="Buscar en Drive..." autocomplete="off" spellcheck="false" aria-label="Buscar en Drive"></label>
            <div id="driveErrorBar" class="drive-error hidden"><span id="driveErrorText"></span><button type="button" id="driveRetryBtn">Reintentar</button></div>
            <div id="driveList" class="drive-card-list"></div>
            <div id="driveEmpty" class="drive-empty hidden"></div>
          </div>
          <nav class="drive-bottombar" aria-label="Navegación de Krea">
            <button type="button" data-drivetab="gallery"><svg><use href="#i-gallery"></use></svg><span>Galería</span></button>
            <button type="button" data-drivetab="drive" class="active"><svg><use href="#i-drive"></use></svg><span>Drive</span></button>
            <button type="button" data-drivetab="settings"><svg><use href="#i-sliders"></use></svg><span>Ajustes</span></button>
          </nav>
        </section>`);
      sec = $('driveSection');
    }
    pageEl = sec;
    $('driveBackBtn')?.addEventListener('click', closeDrivePage);
    $('driveSyncNowBtn')?.addEventListener('click', () => syncNow());
    $('driveSearchInput')?.addEventListener('input', (e) => { searchQuery = e.target.value || ''; renderDriveList(); });
    $('driveRetryBtn')?.addEventListener('click', () => retryDrive());
    sec.querySelector('.drive-bottombar')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-drivetab]'); if (!b) return;
      const tab = b.dataset.drivetab;
      if (tab === 'gallery') { closeDrivePage(); try { window.Krea && Krea.openGallery && Krea.openGallery(); } catch (err) {} }
      else if (tab === 'settings') { closeDrivePage(); try { window.KreaIO && KreaIO.openSettings && KreaIO.openSettings(); } catch (err) {} }
      else { try { refreshDriveList(); } catch (err) {} }
    });
    $('driveAccountBox')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('button'); if (!btn) return;
      if (btn.id === 'drivePageConnectBtn') { await connectFromPage(); return; }
      if (btn.id === 'drivePageDisconnectBtn') { await askDisconnect(); return; }
    });
    $('driveList')?.addEventListener('click', async (e) => {
      const more = e.target.closest('.drive-card-more');
      if (more) {
        e.stopPropagation();
        const card = more.closest('.drive-card-item'); const name = card && card.dataset.name;
        const menu = card && card.querySelector('.drive-card-menu');
        const willOpen = menu && menu.classList.contains('hidden');
        closeAllCardMenus();
        if (willOpen && menu) { menu.classList.remove('hidden'); menuOpenName = name; }
        return;
      }
      const act = e.target.closest('[data-drive-action]');
      if (act) {
        e.stopPropagation();
        const card = act.closest('.drive-card-item'); const name = card && card.dataset.name;
        const item = listItems.find((x) => x.name === name);
        closeAllCardMenus();
        if (!item) return;
        if (act.dataset.driveAction === 'restore') restoreBackupItem(item);
        else if (act.dataset.driveAction === 'delete') deleteBackupItem(item);
      }
    });
    return pageEl;
  }

  function closeAllCardMenus() {
    menuOpenName = null;
    document.querySelectorAll('#driveList .drive-card-menu').forEach((m) => m.classList.add('hidden'));
  }

  function setDriveError(msg) {
    driveError = msg ? String(msg) : '';
    updateErrorBar();
  }
  function clearDriveError() { driveError = ''; listError = ''; listErrorMsg = ''; updateErrorBar(); }
  function updateErrorBar() {
    const bar = $('driveErrorBar'); const txt = $('driveErrorText');
    if (!bar || !txt) return;
    const msg = driveError || listErrorMsg;
    bar.classList.toggle('hidden', !msg);
    txt.textContent = msg || '';
  }
  async function retryDrive() {
    if (!connectedNow()) { driveError = ''; listError = ''; listErrorMsg = ''; updateErrorBar(); await connectFromPage(); return; }
    const hadListError = !!listError || !!listErrorMsg;
    driveError = ''; listError = ''; listErrorMsg = '';
    updateErrorBar();
    if (hadListError) await refreshDriveList();
    else await syncNow();
  }

  function updatePageHeader() {
    if (!pageEl) return;
    syncNativeAccount();
    const connected = connectedNow();
    const A = nativeBridge();
    const folder = folderNameNow();
    const chosenAcc = nativeAccountName();
    const webAllowed = !hasAndroidShell();
    const canConnect = !!A || webAllowed;
    const accountBox = $('driveAccountBox');
    if (accountBox) {
      if (connected) {
        const label = accountInfo.email || accountInfo.name || 'Cuenta de Google';
        const initial = (label || folder || 'G').trim().charAt(0).toUpperCase() || 'G';
        const sub = accountInfo.email ? (folder || 'Google Drive') : (folder || 'Conectada');
        accountBox.innerHTML = `<button type="button" id="drivePageDisconnectBtn" class="drive-account-chip" title="Toca para desconectar tu cuenta de Google">
          <span class="drive-avatar">${esc(initial)}</span>
          <span class="drive-account-text"><b>${esc(label)}</b><small>${esc(sub)}</small></span>
        </button>`;
      } else {
        accountBox.innerHTML = `<button type="button" id="drivePageConnectBtn" class="drive-google-btn" title="Acceder a tu cuenta de Google" aria-label="Acceder a tu cuenta de Google"${canConnect ? '' : ' disabled'}>${ICON.googleG}<span>Acceder</span></button>`;
      }
    }
    const statusEl = $('driveSyncStatus');
    if (statusEl) {
      if (listLoading) statusEl.textContent = connected ? 'Sincronizando con Google Drive…' : 'Google Drive · sin conectar';
      else if (connected) {
        const n = listItems.length;
        statusEl.textContent = listError ? 'Google Drive conectado · no se pudo actualizar la lista'
          : `Sincronizado con Google Drive · ${n} archivo${n === 1 ? '' : 's'}`;
      } else if (chosenAcc) statusEl.textContent = `Cuenta Google: ${chosenAcc} · elige/crea la carpeta Krea en Google Drive para permitir el acceso`;
      else statusEl.textContent = 'Google Drive · sin conectar';
    }
    const syncBtn = $('driveSyncNowBtn');
    if (syncBtn) {
      syncBtn.disabled = syncing || busy;
      const lab = syncBtn.querySelector('span');
      if (lab) lab.textContent = (syncing || busy) ? 'Sincronizando…' : 'Sincronizar ahora';
    }
    updateErrorBar();
  }

  function releaseThumbUrls() {
    thumbUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) {} });
    thumbUrls = [];
  }

  function buildLocalRecordMap(records) {
    const map = new Map();
    (records || []).forEach((rec) => {
      if (!rec || !rec.name) return;
      try { map.set((safeName(rec.name, 'krea') + '.ipv').toLowerCase(), rec); } catch (e) {}
    });
    return map;
  }

  function loadDriveThumb(item) {
    if (!item || !item.thumb) return Promise.resolve(null);
    const key = item.thumb.name.toLowerCase();
    if (thumbCache.has(key)) return Promise.resolve(thumbCache.get(key));
    if (thumbPending.has(key)) return thumbPending.get(key);
    const p = (async () => {
      try {
        const blob = await downloadBackupBlob(item.thumb);
        const url = URL.createObjectURL(blob);
        thumbCache.set(key, url);
        return url;
      } catch (e) { return null; }
      finally { thumbPending.delete(key); }
    })();
    thumbPending.set(key, p);
    return p;
  }

  function renderDriveList(records) {
    if (!pageEl) return;
    const listEl = $('driveList'); const emptyEl = $('driveEmpty');
    if (!listEl || !emptyEl) return;
    const renderSeq = ++listRenderSeq;
    releaseThumbUrls();
    closeAllCardMenus();
    const connected = connectedNow();
    const A = nativeBridge();
    const webAllowed = !hasAndroidShell();
    const localMap = buildLocalRecordMap(records);
    const q = searchQuery.trim().toLowerCase();
    const visible = listItems.filter((x) => !q || x.name.toLowerCase().includes(q));
    listEl.innerHTML = '';

    if (!connected) {
      emptyEl.classList.remove('hidden');
      const hasClient = !!configuredClientId();
      const pendingAcc = nativeAccountName();
      const gmail = savedGmail();
      const gmailForm = (webAllowed && !hasClient) ? `<div class="drive-oauth-setup drive-gmail-setup">
          <label for="driveGmailInput">Correo de Gmail</label>
          <input id="driveGmailInput" type="email" inputmode="email" autocomplete="email" spellcheck="false" placeholder="tucorreo@gmail.com" value="${esc(gmail)}">
          <button type="button" class="drive-google-btn drive-google-btn-big" id="driveGmailBtn">${ICON.googleG}<span>Continuar con Gmail</span></button>
          <p class="hint">${hasClient ? 'Se abrirá la pantalla de cuentas de Google en el navegador y volverá a Krea para sincronizar automáticamente.' : 'En Android basta elegir la cuenta de Google. En PC se abrirá Google Drive en tu navegador para iniciar sesión con tu Gmail.'}</p>
          <details class="drive-advanced"><summary>Acceso automático en PC (opcional)</summary>
            <p class="hint">Solo si quieres que Krea sincronice solo en PC: crea una credencial OAuth web y autoriza el origen <b>${esc(location.origin)}</b> y la URI de redirección <b>${esc(oauthRedirectUri())}</b>.</p>
            <input id="driveClientIdInput" type="text" spellcheck="false" autocomplete="off" placeholder="ID de cliente OAuth web (.apps.googleusercontent.com)" value="${esc(getConfig().clientId || '')}">
            <button type="button" class="btn small" id="driveSaveClientBtn">Guardar acceso automático</button>
          </details>
        </div>` : '';
      emptyEl.innerHTML = `<div class="drive-empty-ico">${ICON.driveLogo}</div>
        <h3>Conecta tu cuenta de Google Drive</h3>
        <p>${A ? (pendingAcc ? `Cuenta elegida: <b>${esc(pendingAcc)}</b>. Elige o crea la carpeta Krea en Google Drive para permitir el acceso.` : 'Pulsa Acceder, elige tu cuenta de Google y luego la carpeta Krea en Google Drive. Krea guardará tus copias .ipv automáticamente.') : (webAllowed ? (hasClient ? 'Pulsa Acceder con Google: se abrirá la cuenta de Google en este navegador y volverás a Krea con tus respaldos sincronizados.' : 'Escribe tu Gmail y continúa: se abrirá Google para acceder a tu cuenta y a la carpeta de respaldos.') : 'El acceso con tu cuenta de Google está disponible en la app Android.')}</p>
        ${(A || (webAllowed && hasClient)) ? `<button type="button" class="drive-google-btn drive-google-btn-big" id="driveEmptyConnectBtn" data-connect="1">${ICON.googleG}<span>${A ? (pendingAcc ? 'Elegir carpeta de Google Drive' : 'Acceder con cuenta de Google') : 'Acceder con Google'}</span></button>` : ''}
        ${gmailForm}`;
      const b = $('driveEmptyConnectBtn');
      if (b) b.addEventListener('click', () => connectFromPage());
      const gbtn = $('driveGmailBtn');
      if (gbtn) gbtn.addEventListener('click', async () => {
        const g = $('driveGmailInput');
        const mail = String(g && g.value || '').trim();
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { toast('Escribe un correo de Gmail válido'); try { g.focus(); } catch (e) {} return; }
        if (mail) saveGmail(mail);
        if (configuredClientId()) { await connectDrive(); return; }
        // Sin Client ID: redirigir directamente a Google Drive en este navegador para
        // iniciar sesión con Gmail. (Google no permite sincronización API solo con correo.)
        toast('Abriendo Google Drive para iniciar sesión con tu Gmail…');
        openDriveWebLogin();
      });
      const saveClient = $('driveSaveClientBtn');
      if (saveClient) saveClient.addEventListener('click', async () => {
        const inp = $('driveClientIdInput'); const cid = String(inp && inp.value || '').trim();
        if (!cid) { toast('Escribe tu ID de cliente OAuth web'); return; }
        if (!/^[A-Za-z0-9_.-]+\.apps\.googleusercontent\.com$/i.test(cid)) { toast('El ID de cliente debe terminar en .apps.googleusercontent.com'); return; }
        localStorage.setItem(LS.CONFIG, JSON.stringify({ clientId: cid }));
        await connectDrive();
      });
      updatePageHeader();
      return;
    }

    if (!visible.length) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      if (listLoading) {
        emptyEl.innerHTML = `<div class="drive-empty-ico drive-spin">${ICON.driveLogo}</div><p>Buscando respaldos en Google Drive…</p>`;
      } else if (listError || listErrorMsg) {
        emptyEl.innerHTML = `<div class="drive-empty-ico">${ICON.driveLogo}</div><h3>No se pudo cargar la lista</h3><p>${esc(listErrorMsg || listError)}</p>`;
      } else if (q) {
        emptyEl.innerHTML = `<h3>Sin resultados</h3><p>No hay respaldos que coincidan con «${esc(searchQuery.trim())}».</p>`;
      } else {
        emptyEl.innerHTML = `<div class="drive-empty-ico">${ICON.driveLogo}</div><h3>Aún no hay respaldos en Drive</h3><p>Pulsa «Sincronizar ahora» para guardar una copia .ipv de tu proyecto actual.</p>`;
      }
      updatePageHeader();
      return;
    }

    emptyEl.classList.add('hidden');
    visible.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'drive-card-item';
      card.dataset.name = item.name;
      const rec = localMap.get(item.name.toLowerCase());
      const thumb = document.createElement('div'); thumb.className = 'drive-card-thumb';
      if (rec && rec.thumb) {
        try {
          const u = URL.createObjectURL(rec.thumb); thumbUrls.push(u);
          const img = document.createElement('img'); img.src = u; img.alt = item.name; thumb.appendChild(img);
        } catch (e) { thumb.innerHTML = '<div class="drive-thumb-ph"><span>IPV</span></div>'; }
      } else {
        thumb.innerHTML = `<div class="drive-thumb-ph"><svg><use href="#i-drive"></use></svg><span>IPV</span></div>`;
        if (item.thumb) {
          loadDriveThumb(item).then((url) => {
            if (!url || renderSeq !== listRenderSeq || !card.isConnected) return;
            thumb.innerHTML = '';
            const img = document.createElement('img'); img.src = url; img.alt = item.name; thumb.appendChild(img);
          }).catch(() => {});
        }
      }
      const info = document.createElement('div'); info.className = 'drive-card-info';
      const title = document.createElement('div'); title.className = 'drive-card-title'; title.textContent = item.name;
      const meta = document.createElement('div'); meta.className = 'drive-card-meta';
      const dateStr = fmtDriveDate(item.modified);
      meta.textContent = `${item.size ? fmtSize(item.size) : 'Copia .ipv'}${dateStr ? ' · ' + dateStr : ''}`;
      const badges = document.createElement('div'); badges.className = 'drive-card-badges';
      badges.innerHTML = `<span class="drive-badge-ext">.ipv</span><span class="drive-badge-ok"><span class="drive-check"><svg><use href="#i-check"></use></svg></span>Respaldado</span>`;
      const more = document.createElement('button'); more.type = 'button'; more.className = 'drive-card-more'; more.setAttribute('aria-label', 'Más opciones de ' + item.name);
      more.innerHTML = '<svg><use href="#i-more-v"></use></svg>';
      const menu = document.createElement('div'); menu.className = 'drive-card-menu hidden';
      menu.innerHTML = `<button type="button" data-drive-action="restore"><svg><use href="#i-restore"></use></svg><span>Restaurar copia</span></button>
        <button type="button" data-drive-action="delete" class="danger"><svg><use href="#i-trash"></use></svg><span>Eliminar de Drive</span></button>`;
      info.append(title, meta, badges);
      card.append(thumb, info, more, menu);
      listEl.appendChild(card);
    });
    updatePageHeader();
  }

  async function refreshDriveList() {
    if (!pageOpen) return;
    const seq = ++listSeq;
    const connected = connectedNow();
    if (!connected) {
      listItems = []; listLoading = false; listError = '';
      renderDriveList([]);
      return;
    }
    listLoading = true; listError = '';
    // Mostrar de inmediato el estado «Sincronizando…» sin borrar las tarjetas actuales
    updatePageHeader();
    let records = [];
    try { if (window.Krea && Krea.dbGetAll) records = await Krea.dbGetAll() || []; } catch (e) { records = []; }
    let items = [];
    try {
      const all = await listBackupsFromDrive();
      const thumbMap = new Map();
      const backups = [];
      for (const f of all || []) {
        const low = String(f.name || '').toLowerCase();
        if (low.endsWith('.thumb.png')) thumbMap.set(low, f);
        else if (low.endsWith('.ipv')) backups.push(f);
      }
      for (const b of backups) {
        const tn = b.name.replace(/\.ipv$/i, '') + '.thumb.png';
        b.thumb = thumbMap.get(tn.toLowerCase()) || null;
      }
      items = backups;
      if (seq === listSeq) { listError = ''; listErrorMsg = ''; if (!driveError) updateErrorBar(); }
    } catch (e) {
      if (seq === listSeq) { listError = 'list'; listErrorMsg = 'No se pudo actualizar Drive: ' + String(e && e.message || e); items = []; updateErrorBar(); }
    }
    if (seq !== listSeq || !pageOpen) return;
    listItems = items;
    listLoading = false;
    renderDriveList(records);
  }

  async function syncNow() {
    if (syncing || busy) return;
    const connected = connectedNow();
    if (!connected) {
      await connectFromPage();
      return;
    }
    syncing = true; driveError = ''; listError = ''; listErrorMsg = ''; updateErrorBar(); updatePageHeader();
    try {
      const K = window.Krea;
      if (K && K.state && K.state.doc && K.state.doc.dirty && K.saveProject) {
        try { await K.saveProject(true); } catch (e) {}
      }
      let records = [];
      try { records = await (K.dbGetAll ? K.dbGetAll() : Promise.resolve([])) || []; } catch (e) { records = []; }
      records = records.filter((r) => r && !r.deletedAt);
      if (!records.length) {
        const res = await backupNow({ auto: false });
        await refreshDriveList();
        return;
      }
      records.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const total = records.length;
      const curId = K.state.currentProjectId || (K.state.doc && K.state.doc.id);
      const where = nativeBridge() ? ('Google Drive · ' + (folderNameNow() || 'Drive')) : 'Google Drive';
      let okCount = 0, failCount = 0, lastOk = null;
      for (let i = 0; i < total; i++) {
        const rec = records[i];
        const statusEl = $('driveSyncStatus');
        if (statusEl) statusEl.textContent = `Sincronizando con Google Drive… ${i + 1}/${total}`;
        try {
          let built = null;
          if (rec.id === curId) {
            try { built = await window.KreaIO.buildBackupBlob({ history: false }); } catch (e) { built = null; }
          }
          if (!built) built = await window.KreaIO.buildBackupBlobForRecord(rec);
          if (!built) throw new Error('No se pudo preparar el respaldo');
          const saved = await persistBackupToDrive(built, rec.thumb || null);
          okCount++; lastOk = { name: saved.name || built.filename, size: built.size };
        } catch (e) {
          failCount++;
          console.warn('[KreaDrive] sincronizar', rec && rec.name, e);
          if (!driveError) setDriveError(String(e && e.message || e));
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      if (lastOk) { if (!autoEnabled()) {} rememberBackup(lastOk.name, lastOk.size, where, false); }
      listLoading = true; updatePageHeader();
      await refreshDriveList();
      if (failCount) toast(`${okCount} respaldo(s) sincronizado(s) · ${failCount} con error`);
      else toast(okCount === 1 ? 'Respaldo sincronizado con Google Drive' : `${okCount} respaldos sincronizados con Google Drive`);
    } catch (e) {
      console.warn('[KreaDrive] sincronización:', e);
      setDriveError(String(e && e.message || e));
      toast(String(e && e.message || e));
    } finally {
      syncing = false; listLoading = false; updatePageHeader();
    }
  }

  async function connectFromPage() {
    const A = nativeBridge();
    if (A) {
      if (connecting) return;
      connecting = true; updatePageHeader();
      try {
        const acc = nativeAccountName();
        // Si ya se eligió cuenta pero falta el permiso de Drive, ir directo a la carpeta;
        // si no, primero aparece el selector de cuentas de Google del sistema.
        toast(acc ? 'Elige o crea la carpeta Krea en Google Drive para permitir el acceso' : 'Elige tu cuenta de Google para continuar');
        if (!A.chooseDriveFolder || !A.chooseDriveFolder()) { toast('No se pudo abrir el acceso a la cuenta de Google'); connecting = false; updatePageHeader(); }
      } catch (e) { connecting = false; updatePageHeader(); toast(String(e && e.message || e)); }
      return;
    }
    if (hasAndroidShell()) { toast('Actualiza la app Android para acceder con tu cuenta de Google'); return; }
    if (configuredClientId()) { await connectDrive(); return; }
    const inp = $('driveGmailInput');
    if (inp) {
      const mail = String(inp.value || '').trim();
      if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { toast('Escribe un correo de Gmail válido'); try { inp.focus(); } catch (e) {} return; }
      if (mail) saveGmail(mail);
    }
    toast('Abriendo Google Drive para iniciar sesión con tu Gmail…');
    openDriveWebLogin();
  }

  async function askDisconnect() {
    const A = nativeBridge();
    const msg = '¿Desconectar tu cuenta de Google Drive? Los respaldos ya guardados no se borrarán.';
    let ok = true;
    try {
      if (window.KreaUI && typeof window.KreaUI.askConfirm === 'function') ok = await window.KreaUI.askConfirm(msg, { title: 'Desconectar Google Drive', okText: 'Desconectar', danger: true });
      else ok = window.confirm(msg);
    } catch (e) { ok = false; }
    if (!ok) return;
    if (A) {
      try { A.clearDriveFolder(); } catch (e) {}
    } else {
      disconnectWebDrive();
    }
  }

  async function restoreBackupItem(item) {
    if (!item) return;
    try {
      toast('Restaurando ' + item.name + '…');
      const blob = await downloadBackupBlob(item);
      const file = new File([blob], item.name, { type: 'application/json' });
      closeDrivePage();
      if (window.KreaIO && typeof window.KreaIO.importBackupFile === 'function') await window.KreaIO.importBackupFile(file);
      else toast('No se pudo importar la copia');
    } catch (e) { console.warn('[KreaDrive] restaurar:', e); toast(String(e && e.message || e)); }
  }

  async function deleteBackupItem(item) {
    if (!item) return;
    let ok = true;
    try {
      if (window.KreaUI && typeof window.KreaUI.askConfirm === 'function') ok = await window.KreaUI.askConfirm(`¿Eliminar «${item.name}» de Google Drive? Esta acción no se puede deshacer.`, { title: 'Eliminar de Drive', okText: 'Eliminar', danger: true });
      else ok = window.confirm(`¿Eliminar ${item.name} de Google Drive?`);
    } catch (e) { ok = false; }
    if (!ok) return;
    try {
      await deleteBackupFromDrive(item);
      if (item.thumb) { try { await deleteBackupFromDrive(item.thumb); } catch (e) {} }
      const tk = (item.name.replace(/\.ipv$/i, '') + '.thumb.png').toLowerCase();
      if (thumbCache.has(tk)) { try { URL.revokeObjectURL(thumbCache.get(tk)); } catch (e) {} thumbCache.delete(tk); }
      listItems = listItems.filter((x) => x.name !== item.name);
      refreshDriveList();
      toast('Copia eliminada de Google Drive');
    } catch (e) { console.warn('[KreaDrive] eliminar:', e); toast(String(e && e.message || e)); }
  }

  function refreshDrivePage() {
    if (!pageOpen || !pageEl) return;
    updatePageHeader();
    // Si cambia el estado conectado, recargar lista
    if (connectedNow() && !listLoading && !listItems.length && !listError) refreshDriveList();
  }

  function openDrivePage() {
    ensurePage();
    driveError = ''; listError = ''; listErrorMsg = '';
    try { if (window.KreaUI && KreaUI.closePopups) KreaUI.closePopups(); } catch (e) {}
    try { if (window.Krea && Krea.closePanel) Krea.closePanel(); } catch (e) {}
    try { if (window.Krea && Krea.closeToolPalette) Krea.closeToolPalette(); } catch (e) {}
    const A = nativeBridge();
    if (A && A.driveFolderName) lastFolderShown = A.driveFolderName() || '';
    pageOpen = true;
    searchQuery = '';
    const inp = $('driveSearchInput'); if (inp) inp.value = '';
    pageEl.classList.remove('hidden');
    try { document.documentElement.classList.add('drive-open'); } catch (e) {}
    try { if (window.Krea && Krea.onAppPause) {} } catch (e) {}
    updatePageHeader();
    refreshDriveList();
  }

  function closeDrivePage() {
    ensurePage();
    if (!pageOpen) return;
    pageOpen = false;
    try { pageEl.classList.add('hidden'); document.documentElement.classList.remove('drive-open'); } catch (e) {}
    releaseThumbUrls(); closeAllCardMenus(); revokeDriveThumbCache();
  }

  async function flushAutoBackup() {
    if (!autoEnabled() || busy || syncing || !autoSourceReady()) return;
    const now = Date.now();
    // Evita duplicar el mismo evento de salida (visibilitychange + onPause).
    if (now - lastFlushAt < 1200) return;
    lastFlushAt = now;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = 0; }
    try { await backupNow({ auto: true }); } catch (e) {}
  }

  // -------------------------------------------------------------------------
  // Callbacks desde Android
  // -------------------------------------------------------------------------
  window.KreaDrive = {
    open: openDrivePage,
    close: closeDrivePage,
    isOpen: () => pageOpen,
    backupNow: (opts) => backupNow(opts || { auto: false }),
    refresh: () => { if (pageOpen) refreshDriveList(); },
    flushAutoBackup: () => { flushAutoBackup(); },
    syncNow,
    getStatus: () => {
      const A = nativeBridge();
      return {
        androidBridge: !!A, androidShell: hasAndroidShell(), folder: folderNameNow(),
        auto: autoEnabled(), clientId: configuredClientId(), connected: connectedNow(), busy, syncing,
        open: pageOpen, count: listItems.length, last: getLast(), error: driveError || listErrorMsg || '',
        accountEmail: (nativeAccountName() || accountInfo.email || '')
      };
    },
    getList: () => listItems.slice(),
    onNativeFolderChange() {
      const A = nativeBridge();
      syncNativeAccount();
      const folder = A && A.driveFolderName ? (A.driveFolderName() || '') : '';
      const before = lastFolderShown;
      lastFolderShown = folder;
      connecting = false;
      if (folder && folder !== before) {
        setAuto(true);
        lastAutoAt = 0;
        updatePageHeader();
        toast('Cuenta de Google conectada · respaldo automático al salir');
        lastAutoAt = 0;
        refreshDriveList();
      } else if (!folder && before) {
        if (autoTimer) { clearTimeout(autoTimer); autoTimer = 0; }
        setAuto(false);
        listItems = [];
        refreshDriveList();
        toast('Cuenta de Google desconectada');
      } else {
        updatePageHeader();
        if (pageOpen) refreshDriveList();
      }
    },
    onNativeDestinationReady(ok, msg) { if (pendingDest) pendingDest(ok, msg); },
    connect: connectFromPage,
    _disconnect: askDisconnect,
    _uploadToDrive: uploadToDrive,
    _listBackupsFromDrive: listBackupsFromDrive,
    _downloadBackupBlob: downloadBackupBlob,
    _deleteBackupFromDrive: deleteBackupFromDrive,
    _testSetToken: (t) => { token = t ? { value: 'test', exp: Date.now() + 3600000 } : null; folderCache = null; if (pageOpen) refreshDriveList(); },
    _runAutoNow: runAutoBackup,
    _retry: retryDrive
  };

  function init() {
    if (inited) return; inited = true;
    const oauth = consumeOAuthRedirect();
    ensurePage();
    const bm = $('bmDriveBackup');
    if (bm) bm.addEventListener('click', () => { openDrivePage(); });
    // Botón Drive en la galería
    try {
      const tools = document.querySelector('#galleryDialog .gallery-tools');
      if (tools && !$('galleryDriveBtn')) {
        const b = document.createElement('button');
        b.id = 'galleryDriveBtn'; b.type = 'button'; b.className = 'btn small';
        b.innerHTML = '<svg><use href="#i-drive"></use></svg><span>Drive</span>';
        tools.insertBefore(b, tools.querySelector('#newFolderBtn') || null);
        b.addEventListener('click', () => {
          try { const gd = $('galleryDialog'); if (gd && gd.open) gd.close(); } catch (e) {}
          openDrivePage();
        });
      }
    } catch (e) {}
    // El respaldo automático en Drive solo se lanza al salir de la app
    // (Krea.onAppPause / visibilitychange hidden -> flushAutoBackup).
    document.addEventListener('krea:project-saved', () => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lastFlushAt = 0; });
    document.addEventListener('krea:drive-backup', () => { if (pageOpen) refreshDriveList(); });
    // Cerrar menús de tarjeta al tocar fuera
    document.addEventListener('pointerdown', (e) => {
      if (!pageOpen) return;
      if (e.target.closest && (e.target.closest('.drive-card-menu') || e.target.closest('.drive-card-more'))) return;
      closeAllCardMenus();
    }, true);
    syncNativeAccount();
    updatePageHeader();
    if (oauth) {
      if (oauth.ok) {
        openDrivePage();
        setTimeout(async () => {
          try {
            await refreshUserInfo(oauth.token);
            refreshDrivePage();
            toast('Cuenta de Google conectada · sincronizando respaldos…');
            await syncNow();
          } catch (e) { toast(String(e && e.message || e)); }
        }, 450);
      } else {
        setTimeout(() => toast('Google Drive: ' + (oauth.error || 'acceso cancelado')), 350);
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
