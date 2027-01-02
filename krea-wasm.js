/* Krea · puente WebAssembly zero-copy con el núcleo Rust (krea-rust.wasm).
 * Mantiene el buffer RGBA dentro de la memoria WASM: sin base64 ni copias por frame. */
(function () {
  'use strict';
  const api = { ready: false, error: '', exports: null };
  let wasm = null;
  const b64chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function u8ToB64(u8) {
    let out = '';
    for (let i = 0; i < u8.length; i += 3) {
      const a = u8[i], b = i + 1 < u8.length ? u8[i + 1] : 0, c = i + 2 < u8.length ? u8[i + 2] : 0;
      out += b64chars[a >> 2] + b64chars[((a & 3) << 4) | (b >> 4)] +
        (i + 1 < u8.length ? b64chars[((b & 15) << 2) | (c >> 6)] : '=') +
        (i + 2 < u8.length ? b64chars[c & 63] : '=');
    }
    return out;
  }
  api.init = async function () {
    if (wasm) return wasm;
    try {
      let bytes;
      if (typeof fetch === 'function') {
        const res = await fetch('krea-rust.wasm', { cache: 'force-cache' });
        bytes = await res.arrayBuffer();
      }
      const mod = await WebAssembly.instantiate(bytes, {});
      wasm = mod.instance.exports;
      api.exports = wasm;
      api.ready = true;
      return wasm;
    } catch (e) { api.error = String(e); api.ready = false; return null; }
  };
  if (typeof fetch === 'function' && typeof WebAssembly === 'object') {
    api.init().catch(() => {});
  }
  api.createBufferFromCanvas = function (canvas) {
    if (!wasm) return null;
    try {
      const ctx = canvas.getContext('2d');
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const len = img.data.length;
      const ptr = wasm.k_alloc(len);
      if (!ptr) return null;
      new Uint8Array(wasm.memory.buffer, ptr, len).set(img.data);
      return { ptr, len, width: canvas.width, height: canvas.height, canvas };
    } catch (e) { return null; }
  };
  api.stampSegment = function (buf, x0, y0, x1, y1, radius, color, alpha, hardness, spacing, p0, p1) {
    if (!wasm || !buf || !buf.ptr) return 0;
    return wasm.k_stamp_line(buf.ptr, buf.len, buf.width, buf.height,
      +x0 || 0, +y0 || 0, +x1 || 0, +y1 || 0, +radius || 1,
      color >>> 0, +alpha, +hardness, +spacing || 1, +p0 || 1, +p1 || 1);
  };
  api.blitRect = function (buf, x, y, w, h) {
    if (!wasm || !buf || !buf.canvas) return false;
    try {
      x = Math.max(0, x | 0); y = Math.max(0, y | 0);
      w = Math.min(buf.width - x, Math.max(1, w | 0)); h = Math.min(buf.height - y, Math.max(1, h | 0));
      if (x >= buf.width || y >= buf.height || w <= 0 || h <= 0) return false;
      // Zero-copy y sin basura por frame: la vista/ImageData se reutilizan mientras
      // la memoria WASM no cambie; solo se sube el rectángulo sucio.
      let view = buf._blitView, img = buf._blitImg;
      if (!view || buf._blitPtr !== buf.ptr || view.buffer !== wasm.memory.buffer) {
        view = new Uint8ClampedArray(wasm.memory.buffer, buf.ptr, buf.len);
        img = new ImageData(view, buf.width, buf.height);
        buf._blitView = view; buf._blitImg = img; buf._blitPtr = buf.ptr;
      }
      const ctx = buf.canvas.getContext('2d');
      ctx.putImageData(img, 0, 0, x, y, w, h);
      return true;
    } catch (e) { return false; }
  };
  api.copyRectToImageData = function (buf, x, y, w, h, target) {
    if (!wasm || !buf || !buf.ptr) return null;
    try {
      x = Math.max(0, x | 0); y = Math.max(0, y | 0);
      w = Math.min(buf.width - x, Math.max(0, w | 0)); h = Math.min(buf.height - y, Math.max(0, h | 0));
      if (w <= 0 || h <= 0) return null;
      const src = new Uint8ClampedArray(wasm.memory.buffer, buf.ptr, buf.len);
      let img = target;
      if (!img || img.width !== w || img.height !== h || !img.data || img.data.length !== w * h * 4) {
        img = new ImageData(new Uint8ClampedArray(w * h * 4), w, h);
      }
      const out = img.data;
      const rowBytes = buf.width * 4, copyBytes = w * 4;
      if (x === 0 && w === buf.width) {
        const si = y * rowBytes;
        out.set(src.subarray(si, si + h * rowBytes));
      } else {
        for (let row = 0; row < h; row++) {
          const si = ((y + row) * buf.width + x) * 4;
          out.set(src.subarray(si, si + copyBytes), row * copyBytes);
        }
      }
      return img;
    } catch (e) { return null; }
  };
  api.blitAll = function (buf) { return buf ? api.blitRect(buf, 0, 0, buf.width, buf.height) : false; };
  api.free = function (buf) { try { if (wasm && buf && buf.ptr) wasm.k_free(buf.ptr, buf.len); } catch (e) {} buf.ptr = 0; };
  api.rgba = function (r, g, b, a) { return (((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255)) >>> 0; };
  api.selfTest = function () {
    try {
      const c = document.createElement('canvas'); c.width = 32; c.height = 32;
      const buf = api.createBufferFromCanvas(c); if (!buf) return false;
      api.stampSegment(buf, 4, 16, 28, 16, 3, api.rgba(255, 0, 0, 255), 1, 1, 2, 1, 1);
      const ok = api.blitAll(buf); api.free(buf);
      if (!ok) return false;
      const d = c.getContext('2d').getImageData(16, 16, 1, 1).data;
      return d[3] > 0 && d[0] > 200;
    } catch (e) { return false; }
  };
  api.selfTestBase64 = function () {
    try {
      const c = document.createElement('canvas'); c.width = 16; c.height = 16;
      const buf = api.createBufferFromCanvas(c); if (!buf) return '';
      api.stampSegment(buf, 2, 8, 14, 8, 2, api.rgba(0, 255, 0, 255), 1, 1, 2, 1, 1);
      const src = new Uint8Array(wasm.memory.buffer, buf.ptr, buf.len);
      const b64 = u8ToB64(src);
      api.free(buf);
      return b64;
    } catch (e) { return ''; }
  };
  api.parityCheck = function () {
    try {
      const mk = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; return c; };
      const a = mk(), b = mk();
      const buf = api.createBufferFromCanvas(a); if (!buf) return { ok: false };
      api.stampSegment(buf, 8, 32, 56, 32, 4, api.rgba(255, 0, 0, 255), 1, 1, 1, 1, 1);
      api.blitAll(buf); api.free(buf);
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
  };
  api.benchmark = function (w, h, segments) {
    try {
      w = Math.max(16, w | 0) || 256; h = Math.max(16, h | 0) || 256; segments = Math.max(1, segments | 0) || 200;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const t0 = performance.now();
      const buf = api.createBufferFromCanvas(cv); if (!buf) return { ok: false };
      const t1 = performance.now();
      for (let i = 0; i < segments; i++) {
        const x0 = (i * 37) % w, y0 = (i * 53) % h;
        api.stampSegment(buf, x0, y0, (x0 + 60) % w, (y0 + 40) % h, 4, api.rgba(32, 128, 255, 255), 0.8, 0.7, 2, 0.5, 1);
      }
      const t2 = performance.now();
      api.blitAll(buf); api.free(buf);
      return { ok: true, createMs: +(t1 - t0).toFixed(2), stampMs: +(t2 - t1).toFixed(2), totalMs: +(performance.now() - t0).toFixed(2), segments };
    } catch (e) { return { ok: false, error: String(e) }; }
  };
  api.ready = async function () { if (!wasm) await api.init(); return !!wasm && api.selfTest() && !!(api.parityCheck().ok); };
  api.status = function () { return { ready: !!wasm, parity: wasm ? api.parityCheck() : null }; };
  window.KreaWasm = api;
})();

/* Contador de FPS temporal para esta etapa de pruebas (solo visible, no afecta la app). */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') return;
  function mount() {
    if (document.getElementById('kreaFpsMeter')) return;
    const el = document.createElement('div');
    el.id = 'kreaFpsMeter';
    el.style.cssText = 'position:fixed;left:8px;bottom:10px;z-index:2147483000;pointer-events:none;padding:3px 7px;border-radius:6px;background:rgba(0,0,0,.62);color:#9ff7b0;font:600 12px/1.35 ui-monospace,monospace;letter-spacing:.02em;text-shadow:0 1px 1px rgba(0,0,0,.5)';
    el.textContent = '-- FPS';
    document.body.appendChild(el);
    let frames = 0, last = performance.now();
    function loop(now) {
      frames++;
      if (now - last >= 500) {
        const fps = Math.round((frames * 1000) / (now - last));
        el.textContent = fps + ' FPS';
        frames = 0; last = now;
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
