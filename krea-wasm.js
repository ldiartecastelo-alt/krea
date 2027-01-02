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
      const src = new Uint8Array(wasm.memory.buffer, buf.ptr, buf.len);
      const out = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) {
        const si = ((y + row) * buf.width + x) * 4;
        out.set(src.subarray(si, si + w * 4), row * w * 4);
      }
      const ctx = buf.canvas.getContext('2d');
      ctx.putImageData(new ImageData(out, w, h), x, y);
      return true;
    } catch (e) { return false; }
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
  window.KreaWasm = api;
})();
