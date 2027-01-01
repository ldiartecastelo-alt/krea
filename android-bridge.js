/* Krea · puente local con el empaquetador Android (WebView propio).
   Solo actúa cuando existe window.KreaAndroid; en navegador/PWA no hace nada.
   - Descargas/exportaciones: los enlaces <a download> con blob: se escriben por
     el puente nativo en Descargas/Krea (MediaStore) sin salir de la app.
   - Guarda los blobs por URL para no depender de fetch() ni de que la URL siga
     viva cuando el código original la revoca a los pocos segundos. */
(() => {
  'use strict';
  const A = window.KreaAndroid;
  if (!A || window.__kreaAndroidBridge) return;
  window.__kreaAndroidBridge = true;
  try {
    if (typeof A.rustVersion === 'function') {
      window.KreaRust = {
        version: String(A.rustVersion() || ''),
        pressure: function (p, c) { try { return Number(A.rustPressure(Number(p) || 0, Number(c) || 1)); } catch (e) { return Number(p) || 0; } },
        clamp: function (v, a, b) { try { return Number(A.rustClamp(Number(v) || 0, Number(a) || 0, Number(b) || 0)); } catch (e) { return Math.max(a, Math.min(b, v)); } },
        lerp: function (a, b, t) { try { return Number(A.rustLerp(Number(a) || 0, Number(b) || 0, Number(t) || 0)); } catch (e) { return a + (b - a) * t; } },
        blendAlpha: function (d, s, a) { try { return Number(A.rustBlendAlpha(Number(d) | 0, Number(s) | 0, Number(a) || 0)); } catch (e) { return s; } },
        luma: function (p) { try { return Number(A.rustLuma(Number(p) | 0)); } catch (e) { return p; } },
        invertRgb: function (p) { try { return Number(A.rustInvertRgb(Number(p) | 0)); } catch (e) { return p; } },
        lerpRgb: function (a, b, t) { try { return Number(A.rustLerpRgb(Number(a) | 0, Number(b) | 0, Number(t) || 0)); } catch (e) { return a; } },
        scaleNearestBase64: function (b64, sw, sh, dw, dh) { try { return String(A.rustScaleNearestBase64(String(b64 || ''), sw | 0, sh | 0, dw | 0, dh | 0) || ''); } catch (e) { return ''; } },
        scaleBilinearBase64: function (b64, sw, sh, dw, dh) { try { return String(A.rustScaleBilinearBase64(String(b64 || ''), sw | 0, sh | 0, dw | 0, dh | 0) || ''); } catch (e) { return ''; } },
        cropBase64: function (b64, w, h, x, y, cw, ch) { try { return String(A.rustCropBase64(String(b64 || ''), w | 0, h | 0, x | 0, y | 0, cw | 0, ch | 0) || ''); } catch (e) { return ''; } },
        rotate90Base64: function (b64, w, h, clockwise) { try { return String(A.rustRotate90Base64(String(b64 || ''), w | 0, h | 0, clockwise ? 1 : 0) || ''); } catch (e) { return ''; } },
        blendBufferBase64: function (dst, src, w, h, mode, opacity) { try { return String(A.rustBlendBufferBase64(String(dst || ''), String(src || ''), w | 0, h | 0, mode | 0, Number(opacity == null ? 1 : opacity) || 0) || ''); } catch (e) { return ''; } },
        adjustBufferBase64: function (b64, w, h, op, p1, p2) { try { return String(A.rustAdjustBufferBase64(String(b64 || ''), w | 0, h | 0, op | 0, Number(p1) || 0, Number(p2) || 0) || ''); } catch (e) { return ''; } },
        stampBufferBase64: function (b64, w, h, cx, cy, radius, color, alpha, hardness) { try { return String(A.rustStampBufferBase64(String(b64 || ''), w | 0, h | 0, Number(cx) || 0, Number(cy) || 0, Number(radius) || 0, color | 0, Number(alpha == null ? 1 : alpha) || 0, Number(hardness == null ? 1 : hardness) || 0) || ''); } catch (e) { return ''; } },
        stampLineBase64: function (b64, w, h, x0, y0, x1, y1, radius, color, alpha, hardness, spacing, p0, p1) { try { return String(A.rustStampLineBase64(String(b64 || ''), w | 0, h | 0, Number(x0) || 0, Number(y0) || 0, Number(x1) || 0, Number(y1) || 0, Number(radius) || 0, color | 0, Number(alpha == null ? 1 : alpha) || 0, Number(hardness == null ? 1 : hardness) || 0, Number(spacing) || 1, Number(p0 == null ? 1 : p0) || 0, Number(p1 == null ? 1 : p1) || 0) || ''); } catch (e) { return ''; } },
        createBufferBase64: function (b64) { try { return Number(A.rustCreateBufferBase64(String(b64 || ''))); } catch (e) { return -1; } },
        freeBuffer: function (h) { try { A.rustFreeBuffer(Number(h)); } catch (e) {} },
        readBufferBase64: function (h) { try { return String(A.rustReadBufferBase64(Number(h)) || ''); } catch (e) { return ''; } },
        stampLineHandle: function (h, w, ht, x0, y0, x1, y1, radius, color, alpha, hardness, spacing, p0, p1) { try { return Number(A.rustStampLineHandle(Number(h), w | 0, ht | 0, Number(x0) || 0, Number(y0) || 0, Number(x1) || 0, Number(y1) || 0, Number(radius) || 0, color | 0, Number(alpha == null ? 1 : alpha) || 0, Number(hardness == null ? 1 : hardness) || 0, Number(spacing) || 1, Number(p0 == null ? 1 : p0) || 0, Number(p1 == null ? 1 : p1) || 0)); } catch (e) { return 0; } }
      };
      document.documentElement.classList.add('has-rust-layer');
    }
  } catch (e) {}
  try {
    document.documentElement.classList.add('platform-android-app', 'platform-android');
  } catch (e) {}

  function notify(msg) {
    try {
      if (window.Krea && typeof window.Krea.showToast === 'function') { window.Krea.showToast(msg); return; }
    } catch (e) {}
    try { if (A.toast) A.toast(msg); } catch (e) {}
  }

  // Sincroniza el color del contenedor nativo (barras del sistema/huecos) con la
  // pantalla visible: azul en Inicio, grafito oscuro en el editor. Así no quedan
  // franjas azules alrededor del editor ni parpadeos al cambiar de pantalla.
  function hexOf(cssColor) {
    const m = String(cssColor || '').match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (!m) return '';
    return '#' + [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, +n)).toString(16).padStart(2, '0')).join('');
  }
  function currentChromeColor() {
    try {
      const ed = document.getElementById('editorScreen');
      const home = document.getElementById('homeScreen');
      const visible = (el) => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
      const el = visible(ed) ? ed : (visible(home) ? home : document.body);
      return hexOf(getComputedStyle(el).backgroundColor) || '#14171c';
    } catch (e) { return '#14171c'; }
  }
  let lastChrome = '';
  function syncChromeColor() {
    if (typeof A.setChromeColor !== 'function') return;
    const c = currentChromeColor();
    if (c === lastChrome) return;
    lastChrome = c;
    try { A.setChromeColor(c); } catch (e) {}
  }
  try {
    const mo = new MutationObserver(() => syncChromeColor());
    ['editorScreen', 'homeScreen'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) mo.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    });
    window.addEventListener('load', syncChromeColor);
    setTimeout(syncChromeColor, 0);
    setTimeout(syncChromeColor, 400);
  } catch (e) {}


  // Entrega de la foto/vídeo elegido con los selectores nativos (Referencia, Capa o Fondo BG)
  window.KreaNativePick = {
    deliver() {
      try {
        const mode = (typeof A.takePickedMode === 'function' ? A.takePickedMode() : 'ref') || 'ref';
        const name = (typeof A.takePickedName === 'function' ? A.takePickedName() : '') || '';
        const data = (typeof A.takePickedData === 'function' ? A.takePickedData() : '') || '';
        if (!data) return;
        if (mode === 'qr' && window.KreaBrushQR && typeof window.KreaBrushQR.receiveNativeQrImage === 'function') {
          window.KreaBrushQR.receiveNativeQrImage(data, name);
        } else if (mode === 'layer' && window.KreaReskin && typeof window.KreaReskin.receiveNativeLayerImage === 'function') {
          window.KreaReskin.receiveNativeLayerImage(data, name);
        } else if (mode === 'bg' && window.KreaIO && typeof window.KreaIO.receiveNativeBackgroundMedia === 'function') {
          window.KreaIO.receiveNativeBackgroundMedia(data, name);
        } else if (window.KreaReskin && typeof window.KreaReskin.receiveNativeReference === 'function') {
          window.KreaReskin.receiveNativeReference(data);
        }
      } catch (e) {}
    }
  };

  const blobByUrl = new Map();
  const origCreate = URL.createObjectURL.bind(URL);
  const origRevoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = function (obj) {
    const u = origCreate(obj);
    try { if (obj && typeof obj.size === 'number' && typeof obj.slice === 'function') blobByUrl.set(u, obj); } catch (e) {}
    return u;
  };
  URL.revokeObjectURL = function (u) {
    try { blobByUrl.delete(u); } catch (e) {}
    return origRevoke(u);
  };

  const CHUNK = 128 * 1024;
  const STEP = 0x8000;
  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += STEP) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + STEP)));
    }
    return btoa(bin);
  }

  let queue = Promise.resolve();
  function saveBlob(blob, filename, mimeHint) {
    queue = queue.then(async () => {
      const name = String(filename || 'krea-archivo').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'krea-archivo';
      const mime = mimeHint || blob.type || 'application/octet-stream';
      if (!A.beginFile(name, mime)) { notify('No se pudo crear el archivo en Descargas'); return; }
      try {
        for (let off = 0; off < blob.size; off += CHUNK) {
          const ab = await blob.slice(off, off + CHUNK).arrayBuffer();
          if (!A.appendChunk(bytesToBase64(new Uint8Array(ab)))) throw new Error('escritura');
        }
        const dest = A.endFile();
        if (!dest) throw new Error('cierre');
        notify('Guardado en ' + dest);
        try { window.dispatchEvent(new CustomEvent('krea:android-saved', { detail: { name: name, dest: dest } })); } catch (e) {}
      } catch (e) {
        try { A.cancelFile(); } catch (e2) {}
        notify('No se pudo guardar ' + name);
      }
    }).catch(() => {});
    return queue;
  }

  function saveUrl(url, filename, mimeHint) {
    const blob = blobByUrl.get(url);
    if (blob) { saveBlob(blob, filename, mimeHint); return; }
    fetch(url).then((r) => r.blob()).then((b) => saveBlob(b, filename, mimeHint)).catch(() => notify('No se pudo leer el archivo para guardarlo'));
  }
  function isBlobDownload(a) { return !!(a && a.download && /^blob:/i.test(a.href || '')); }

  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (isBlobDownload(this)) { saveUrl(this.href, this.download, ''); return; }
    return origClick.apply(this, arguments);
  };
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (isBlobDownload(a)) {
      e.preventDefault(); e.stopPropagation();
      saveUrl(a.href, a.download, '');
    }
  }, true);
})();

/* KreaRustStroke: superficie de trazo en Rust (respaldo JS permanece activo).
   Permite crear un buffer desde un lienzo, estampar segmentos nativos y volcar
   el resultado de vuelta; se usará progresivamente en el bucle de trazo. */
(function () {
  if (!window.KreaAndroid || typeof window.KreaAndroid.rustCreateBufferBase64 !== 'function') return;
  const A = window.KreaAndroid;
  function bytesToB64(u8) {
    let s = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    return btoa(s);
  }
  function b64ToBytes(b64) {
    const bin = atob(b64 || '');
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function rgbaPacked(r, g, b, a) { return (((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255)) | 0; }
  window.KreaRustStroke = {
    available: true,
    createFromCanvas: function (canvas) {
      try {
        const ctx = canvas.getContext('2d');
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const b64 = bytesToB64(new Uint8Array(img.data.buffer));
        const h = Number(A.rustCreateBufferBase64(b64));
        return h >= 0 ? { handle: h, width: canvas.width, height: canvas.height } : null;
      } catch (e) { return null; }
    },
    stampSegment: function (surface, x0, y0, x1, y1, radius, r, g, b, alpha, hardness, spacing, p0, p1) {
      try {
        if (!surface || surface.handle < 0) return 0;
        return Number(A.rustStampLineHandle(surface.handle, surface.width, surface.height,
          +x0 || 0, +y0 || 0, +x1 || 0, +y1 || 0, +radius || 1,
          rgbaPacked(r, g, b, 255), +alpha, +hardness, +spacing || 1, +p0 || 1, +p1 || 1));
      } catch (e) { return 0; }
    },
    blitToCanvas: function (surface, canvas) {
      try {
        if (!surface || surface.handle < 0) return false;
        const b64 = String(A.rustReadBufferBase64(surface.handle) || '');
        if (!b64) return false;
        const bytes = b64ToBytes(b64);
        const ctx = canvas.getContext('2d');
        const img = new ImageData(new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.byteLength), surface.width, surface.height);
        ctx.putImageData(img, 0, 0);
        return true;
      } catch (e) { return false; }
    },
    free: function (surface) { try { if (surface && surface.handle >= 0) A.rustFreeBuffer(surface.handle); } catch (e) {} },
    rgba: rgbaPacked,
    benchmark: function (w, h, segments) {
      try {
        w = Math.max(16, w | 0) || 256; h = Math.max(16, h | 0) || 256;
        segments = Math.max(1, segments | 0) || 200;
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const t0 = performance.now();
        const surface = this.createFromCanvas(cv);
        if (!surface) return { ok: false };
        const t1 = performance.now();
        for (let i = 0; i < segments; i++) {
          const x0 = (i * 37) % w, y0 = (i * 53) % h;
          const x1 = (x0 + 60) % w, y1 = (y0 + 40) % h;
          this.stampSegment(surface, x0, y0, x1, y1, 4, 32, 128, 255, 0.8, 0.7, 2, 0.5, 1);
        }
        const t2 = performance.now();
        this.blitToCanvas(surface, cv);
        this.free(surface);
        return { ok: true, createMs: +(t1 - t0).toFixed(2), stampMs: +(t2 - t1).toFixed(2), totalMs: +(performance.now() - t0).toFixed(2), segments };
      } catch (e) { return { ok: false, error: String(e) }; }
    },
    parityCheck: function () {
      try {
        const make = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; return c; };
        const a = make(), b = make();
        const sa = this.createFromCanvas(a);
        if (!sa) return { ok: false };
        this.stampSegment(sa, 8, 32, 56, 32, 4, 255, 0, 0, 1, 1, 1, 1, 1);
        this.blitToCanvas(sa, a); this.free(sa);
        const ctx = b.getContext('2d'); ctx.strokeStyle = '#ff0000'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(8, 32); ctx.lineTo(56, 32); ctx.stroke();
        const da = a.getContext('2d').getImageData(0, 0, 64, 64).data;
        const db = b.getContext('2d').getImageData(0, 0, 64, 64).data;
        let diff = 0, painted = 0;
        for (let i = 0; i < da.length; i += 4) {
          if (da[i + 3] > 16 || db[i + 3] > 16) {
            painted++;
            if (Math.abs(da[i + 3] - db[i + 3]) > 48 || Math.abs(da[i] - db[i]) > 48) diff++;
          }
        }
        const ratio = painted ? diff / painted : 0;
        return { ok: ratio < 0.25, painted, diff, ratio: +ratio.toFixed(3) };
      } catch (e) { return { ok: false, error: String(e) }; }
    },
    ready: function () {
      try {
        if (this._ready != null) return this._ready;
        const t = this.selfTest();
        const p = this.parityCheck();
        this._ready = !!(t && p && p.ok);
        this._parity = p || null;
        return this._ready;
      } catch (e) { this._ready = false; return false; }
    },
    status: function () {
      return { available: this.available, ready: this.ready(), parity: this._parity || null };
    },
    selfTest: function () {
      try {
        const cv = document.createElement('canvas'); cv.width = 32; cv.height = 32;
        const surface = this.createFromCanvas(cv);
        if (!surface) return false;
        this.stampSegment(surface, 4, 16, 28, 16, 3, 255, 0, 0, 1, 1, 2, 1, 1);
        const ok = this.blitToCanvas(surface, cv);
        this.free(surface);
        if (!ok) return false;
        const d = cv.getContext('2d').getImageData(16, 16, 1, 1).data;
        return d[3] > 0 && d[0] > 200;
      } catch (e) { return false; }
    }
  };
  document.documentElement.classList.add('has-rust-stroke');
})();
