(() => {
  'use strict';
  // =========================================================================
  // Pinceles por código QR (100 % local)
  //  - Importa pinceles de ibisPaint: QR binario con datos «IPBZ» (deflate raw)
  //  - Importa y exporta pinceles de Krea: QR con «KREABRUSH:<base64>»
  //  - Reexporta el IPBZ original de un pincel importado de ibisPaint
  //  - Fuentes: imagen (jsQR local; BarcodeDetector si existe), cámara o texto
  // =========================================================================
  const K = window.Krea, U = window.KreaUI;
  if (!K || !U) return;
  // KreaReskin se expone cuando termina su init (DOMContentLoaded), no al cargar el script.
  const getR = () => window.KreaReskin || null;
  const $ = U.$;
  const clamp = K.clamp;
  const toast = (m) => K.showToast(m);

  // -------------------------------------------------------------------------
  // Utilidades binarias
  // -------------------------------------------------------------------------
  function bytesToBase64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function base64ToBytes(b64) {
    const s = atob(String(b64 || '').replace(/\s+/g, ''));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255;
    return out;
  }
  function bytesFromString(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
    return out;
  }
  function utf8Encode(str) { return new TextEncoder().encode(str); }
  function utf8Decode(u8) { try { return new TextDecoder('utf-8').decode(u8); } catch (e) { return ''; } }
  function b64EncodeText(str) { return bytesToBase64(utf8Encode(str)); }
  function b64DecodeText(b64) {
    const u8 = base64ToBytes(b64);
    return utf8Decode(u8);
  }
  function startsWithIpbz(b) {
    return b && b.length > 8 && b[0] === 0x49 && b[1] === 0x50 && b[2] === 0x42 && b[3] === 0x5a; // IPBZ
  }
  // Algunos extractores de QR entregan el binario como texto UTF-8 (doble codificación).
  // Se deshace tomando cada carácter UTF-8 como byte original.
  function undoDoubleUtf8(bytes) {
    try {
      const s = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      const out = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c > 255) return null;
        out[i] = c;
      }
      return out;
    } catch (e) { return null; }
  }
  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede descomprimir datos IPBZ');
    // El flujo IPBZ termina con un salto de línea (0x0A) que no forma parte del deflate.
    let end = u8.length;
    while (end > 0 && (u8[end - 1] === 0x0a || u8[end - 1] === 0x0d || u8[end - 1] === 0x20)) end--;
    if (end <= 0) throw new Error('Flujo IPBZ vacío');
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const reading = (async () => {
      const reader = ds.readable.getReader(); const chunks = []; let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); total += value.length;
      }
      const out = new Uint8Array(total); let o = 0;
      for (const c of chunks) { out.set(c, o); o += c.length; }
      return out;
    })();
    try { await writer.write(u8.subarray(0, end)); } catch (e) { /* el lector propagará el error si lo hay */ }
    try { await writer.close(); } catch (e) {}
    return await reading;
  }

  // -------------------------------------------------------------------------
  // Parser IPBZ (ibisPaint)
  // Estructura observada en muestras públicas del formato:
  //   «IPBZ» 00 01 [2 bytes] [flujo deflate raw] 0x0A
  //   al inflar: cabecera (0x00..0x13), 34 float32 big-endian (0x14..0x9B),
  //   bloque de 16 bytes (0x9C..0xC3), longitud del nombre u16 BE (0xC4),
  //   nombre UTF-8 y bloque final de ajustes.
  // -------------------------------------------------------------------------
  const IPBZ_FIELDS = 34;
  // Normalización de los valores IPBZ: el formato guarda fracciones 0..1 en unos
  // campos y porcentajes 0..100 en otros; además algunas versiones escriben basura
  // (NaN/Inf) o bytes de identificador en posiciones que no son parámetros.
  const ipbzUnit = (v, d) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return d;
    if (n > 1) return clamp(n / 100, 0, 1);       // algunas versiones usan 0..100
    if (n <= 0) return 0;
    return clamp(n, 0, 1);
  };
  // Opacidad/flujo: en los QR reales algunos pinceles guardan 2.0 para 100 %
  // (p. ej. «Line Art»); valores >1 se saturan a 1 en vez de dividirse.
  const ipbzRatio = (v, d) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return d;
    if (n <= 0) return 0;
    return clamp(n, 0, 1);
  };
  const ipbzPercent = (v, d, min = 0) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return d;
    if (n <= 0) return clamp(Math.round(d), min, 100);
    return clamp(Math.round(clamp(n, 0, 1) * 100), min, 100);
  };
  const ipbzSigned = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return clamp(Math.round(clamp(n, -1, 1) * 100), -100, 100);
  };
  // Localiza el nombre UTF-8: la longitud u16 BE está en 0xC4 para el diseño
  // habitual, pero si el payload trae bloques extra se busca un prefijo válido
  // cerca del final de la cabecera (antes del bloque de ajustes de 92 bytes).
  function findIpbzName(payload, dv) {
    const len = payload.length;
    const tryAt = (off) => {
      if (off + 2 > len) return null;
      const nlen = dv.getUint16(off, false);
      if (nlen <= 0 || nlen > 60 || off + 2 + nlen > len) return null;
      const name = utf8Decode(payload.subarray(off + 2, off + 2 + nlen)).replace(/[\u0000-\u001f\u007f]/g, '').trim();
      if (!name) return null;
      return { name, nlen, nameOff: off + 2, end: off + 2 + nlen };
    };
    const direct = tryAt(0xc4);
    if (direct) return direct;
    for (let off = 0xc0; off <= 0xd0; off++) { const r = tryAt(off); if (r) return r; }
    const scanFrom = Math.max(0x9c, len - 220), scanTo = Math.min(len - 2, 0xf0);
    for (let off = scanFrom; off <= scanTo; off++) {
      const r = tryAt(off);
      if (r && /[A-Za-z0-9\u00c0-\u024f]/.test(r.name)) return r;
    }
    return null;
  }
  function parseIpbzPayload(payload, rawStream) {
    const len = payload.length;
    if (len < 0xd0) throw new Error('Datos IPBZ demasiado cortos');
    const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
    const fields = [];
    for (let i = 0; i < IPBZ_FIELDS; i++) fields.push(dv.getFloat32(0x14 + i * 4, false));
    const nameInfo = findIpbzName(payload, dv);
    const name = (nameInfo && nameInfo.name) ? nameInfo.name.slice(0, 60) : 'Pincel ibisPaint';
    const fin = (i, d) => { const v = Number(fields[i]); return Number.isFinite(v) ? v : d; };
    // Mapa deducido de muestras públicas y de QR reales de ibisPaint:
    //   0  grosor (px)                 1  semilla/registro de tamaño
    //   2,3 punta cuadrada si ambos ~1 4  opacidad (0..1; >1 satura a 1)
    //   5  flujo (0..1; >1 satura a 1) 7  espaciado (fracción del grosor)
    //   8  dureza (0..1)               9  bytes de identificador (no es float)
    //   10 opacidad mínima con presión (0..1)
    //   25 curva de grosor por velocidad (−1..1)   26 curva de opacidad por velocidad
    //   29 grosor mínimo con presión cero (0..1)  33 estabilizador (0..1)
    const sizeRaw = fin(0, 24);
    const size = Math.round(clamp(sizeRaw > 0 ? sizeRaw : 24, 0.3, 220) * 100) / 100;
    const opRaw = fin(4, 1);
    const opacity = Math.round((opRaw > 0 ? ipbzRatio(opRaw, 1) : 1) * 100) / 100;
    const flowRaw = fin(5, 1);
    const flow = clamp(Math.round((flowRaw > 0 ? ipbzRatio(flowRaw, 1) : 1) * 100), 5, 100);
    const spacingRaw = fin(7, 0.1);
    const spacing = clamp(Math.round(ipbzUnit(spacingRaw, 0.1) * 100), 1, 100);
    const hdRaw = fin(8, 0.8);
    const hardness = Math.round(clamp(hdRaw > 0 ? ipbzRatio(hdRaw, 0.8) : 0.05, 0.01, 1) * 100) / 100;
    const pminRaw = fin(29, 1);
    const pressureMin = clamp(Math.round((pminRaw > 0 ? ipbzRatio(pminRaw, 1) : 1) * 100), 1, 100);
    const stabRaw = fin(33, 0.3);
    const stabilizer = clamp(Math.round(ipbzUnit(stabRaw, 0.3) * 100), 0, 100);
    // Punta: las muestras con campos 2/3 en 1 usan punta cuadrada (marcador).
    const squareTip = fin(2, 0) >= 0.9 && fin(3, 0) >= 0.9;
    const shape = squareTip ? 'square' : 'round';
    const roundness = squareTip ? 55 : 70;
    // Ángulo de la punta (campo 6, en grados; 360 equivale a 0).
    const angRaw = fin(6, 0);
    let angle = ((angRaw % 360) + 360) % 360;
    if (!Number.isFinite(angle)) angle = 0;
    if (angle > 180) angle -= 360;
    angle = Math.round(angle * 10) / 10;
    // Curvas de dinámica: la presión usa la opacidad mínima del campo 10; la
    // velocidad usa los coeficientes 25 (grosor) y 26 (opacidad, inverso).
    const pressureDyn = fin(10, 0);
    const pressureOpacityMin = clamp(Math.round(ipbzRatio(pressureDyn, 0) * 100), 0, 100);
    const thicknessToSpeed = ipbzSigned(fin(25, 0));
    const opacityToSpeed = (-ipbzSigned(fin(26, 0))) || 0;
    const speedBlur = 0;
    const pressureBlur = 0;
    const tiltRaw = fin(15, 0);
    const tiltStrength = tiltRaw > 0 ? clamp(Math.round(clamp(tiltRaw, 0, 1.4) * 100), 0, 140) : 60;
    const type = hardness <= 0.08 ? 'aerografo' : 'pluma';
    const brush = {
      name: name.slice(0, 40), size, opacity, hardness, flow, pressureMin, pressure: true, pressureOpacityMin,
      stabilizer, spacing, shape, roundness, angle, type, category: 'Personalizado',
      thicknessToSpeed, opacityToSpeed, speedBlur, pressureBlur, tilt: true, tiltStrength,
      sizeStart: 100, sizeEnd: 100, opacityStart: 100, opacityEnd: 100, fadeInPct: 0, fadeOutPct: 0,
      qrSource: 'ibispaint', ibisRaw: bytesToBase64(rawStream || new Uint8Array(0)),
      ibisMeta: {
        payloadSize: len, sizeRaw, opacityRaw: opRaw, hardnessRaw: hdRaw, flowRaw, spacingRaw,
        pressureMinRaw: pminRaw, stabilizerRaw: stabRaw, squareTip, pressureDyn,
        thicknessToSpeedRaw: fin(25, 0), opacityToSpeedRaw: fin(26, 0), tiltRaw, fields
      }
    };
    return {
      format: 'ipbz', brush,
      meta: {
        name, payloadSize: len, rawSize: (rawStream || []).length, sizeRaw,
        opacityRaw: opRaw, hardnessRaw: hdRaw, flowRaw, pressureMinRaw: pminRaw, fields
      }
    };
  }

  async function parseIpbz(bytes) {
    const candidates = [bytes];
    const norm = undoDoubleUtf8(bytes);
    if (norm && startsWithIpbz(norm)) candidates.push(norm);
    for (const b of candidates) {
      if (!startsWithIpbz(b)) continue;
      for (const off of [8, 11, 7, 9, 10, 12]) {
        if (b.length - off < 12) continue;
        try {
          const out = await inflateRaw(b.subarray(off));
          if (out && out.length >= 0xd0 && out[0] === 0x01) return parseIpbzPayload(out, b);
        } catch (e) { /* probar siguiente desplazamiento */ }
      }
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Formato Krea + saneado de pinceles
  // -------------------------------------------------------------------------
  // Listas completas de parámetros para que el QR conserve TODOS los ajustes
  // del pincel (incluidas dinámicas de velocidad/presión con valores negativos).
  const NUM_FIELDS = [
    ['size', 0.3, 220, 24], ['opacity', 0.01, 1, 1], ['hardness', 0, 1, 0.8], ['stabilizer', 0, 100, 30],
    ['sizeStart', 0, 200, 100], ['sizeEnd', 0, 200, 100], ['opacityStart', 0, 100, 100], ['opacityEnd', 0, 100, 100], ['startDuration', 0, 100, 0],
    ['jitterPosition', 0, 100, 0], ['jitterSize', 0, 100, 0], ['jitterOpacity', 0, 100, 0], ['jitterSpacing', 0, 100, 0], ['jitterAngle', 0, 100, 0],
    ['scatter', 0, 100, 0], ['pressureMin', 0, 100, 20], ['opacityToSpeed', -100, 100, 0], ['thicknessToSpeed', -100, 100, 0],
    ['speedBlur', -100, 100, 0], ['pressureBlur', -100, 100, 0],
    ['spacing', 1, 100, 10], ['angle', -180, 180, 0], ['roundness', 15, 100, 70], ['flow', 5, 100, 100], ['pressureOpacityMin', 0, 100, 100],
    ['fadeInPct', 0, 100, 0], ['fadeOutPct', 0, 100, 0],
    ['colorMix', 0, 100, 30], ['wetness', 0, 100, 30], ['dragging', 0, 100, 0],
    ['shadowSize', 0, 200, 40], ['shadowAngle', -180, 180, 45], ['shadowDistance', 0, 100, 20],
    ['blurDegree', 0, 100, 0], ['blurStart', 0, 100, 0], ['blurMiddle', 0, 100, 0], ['blurEnd', 0, 100, 0], ['jitterBlur', 0, 100, 0],
    ['patternOpacity', 5, 100, 100], ['patternScale', 15, 600, 100], ['patternAngle', -180, 180, 0], ['patternSize', 128, 1024, 256],
    ['jitterHue', 0, 100, 0], ['jitterBrightness', 0, 100, 0],
    ['particleSize', 0, 80, 0], ['particleDensity', 0, 100, 100], ['particleDeviation', -100, 100, 0],
    ['dot', 0, 100, 0], ['textureOpacity', 0, 100, 100], ['textureLowerLimit', 0, 100, 0], ['textureScale', 0, 200, 100],
    ['textureAngle', -180, 180, 0], ['textureMoving', 0, 100, 0],
    ['tiltStrength', 0, 140, 60], ['minSize', 0.3, 220, 0.3], ['maxSize', 0.3, 220, 220]
  ];
  const STR_FIELDS = [
    ['shape', 'round', 16], ['texture', 'none', 24], ['type', 'pluma', 24], ['fadeShape', 'linear', 16], ['stabMode', 'realtime', 16],
    ['blurShape', 'off', 16], ['blend', 'source-over', 24], ['brushType', 'mono', 16], ['jitterColorMode', 'pattern', 16],
    ['patternMode', 'mono', 16], ['patternBase', '#ffffff', 9], ['patternTemplate', 'dip-hard', 32],
    ['bodyColor', '#1f2937', 9], ['shadowColor', '#0b0b0b', 9]
  ];
  const BOOL_DEFAULTS = {
    pressure: true, fadeForce: true, tilt: true, opacitySaturation: true, decreaseOpacity: false, addOpacity: false,
    constantOpacity: false, spacingLess3: false, msaa: true, bindCenterElliptical: false, billboardArray: false,
    fixedThickness: false, arrayPerspective: false, maxSpacing30: false, jitterColorPerParticle: false,
    angleCenter: false, particleAbs: false, separateStroke: false, selectShadowColor: false, absoluteShadowSize: false,
    applyTextureShadow: false, absoluteTextureSize: false, textureAA: true, textureInvert: false, patternRotate: false,
    followRotation: false, antialias: true
  };
  const CURVE_KEYS = ['pressureSizeCurve', 'pressureOpacityCurve', 'speedThicknessCurve', 'speedOpacityCurve', 'tiltCurve'];
  const EXPORT_KEYS = Array.from(new Set([
    ...NUM_FIELDS.map((f) => f[0]), ...Object.keys(BOOL_DEFAULTS), ...STR_FIELDS.map((f) => f[0]), ...CURVE_KEYS, 'patternData'
  ]));
  function sanitizeBrush(src, fallbackName) {
    const s = (src && typeof src === 'object') ? src : {};
    const out = {
      name: String(s.name || fallbackName || 'Pincel importado').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Pincel importado',
      builtin: false, category: 'Personalizado'
    };
    NUM_FIELDS.forEach(([k, min, max, d]) => {
      const v = Number(s[k]);
      out[k] = Number.isFinite(v) ? clamp(v, min, max) : d;
    });
    out.size = Math.round(out.size * 100) / 100;
    out.opacity = clamp(out.opacity, 0.01, 1);
    out.hardness = clamp(out.hardness, 0, 1);
    if (out.maxSize < out.minSize) out.maxSize = out.minSize;
    if (out.minSize > out.maxSize) out.minSize = out.maxSize;
    out.patternSize = clamp(Math.round(out.patternSize), 128, 1024);
    Object.keys(BOOL_DEFAULTS).forEach((k) => { out[k] = s[k] === undefined || s[k] === null ? BOOL_DEFAULTS[k] : !!s[k]; });
    STR_FIELDS.forEach(([k, d, maxLen]) => {
      out[k] = (typeof s[k] === 'string' && s[k]) ? s[k].slice(0, maxLen) : d;
    });
    if (typeof s.patternData === 'string' && /^data:image\//i.test(s.patternData) && s.patternData.length <= 2600) out.patternData = s.patternData;
    if (typeof s.patternBase === 'string' && /^#[0-9a-f]{6}$/i.test(s.patternBase)) out.patternBase = s.patternBase;
    if (s.patternData && !out.patternData && (out.texture === 'custom' || out.texture === 'pattern')) out.texture = 'none';
    CURVE_KEYS.forEach((k) => {
      if (Array.isArray(s[k]) && s[k].length === 5) {
        const pts = s[k].map((v) => clamp(+v || 0, 0, 1));
        out[k] = pts.every((v, i) => Math.abs(v - i / 4) < 0.02) ? null : pts.map((v) => Math.round(v * 1000) / 1000);
      } else out[k] = null;
    });
    return out;
  }
  function parseKreaPayload(text) {
    const m = /^KREABRUSH[::]([\s\S]+)$/i.exec(String(text || '').trim());
    if (!m) return null;
    let obj;
    try { obj = JSON.parse(b64DecodeText(m[1])); } catch (e) { throw new Error('Código de pincel dañado'); }
    const src = (obj && typeof obj === 'object') ? (obj.b && typeof obj.b === 'object' ? obj.b : (obj.brush && typeof obj.brush === 'object' ? obj.brush : obj)) : null;
    if (!src) throw new Error('Código de pincel vacío');
    const brush = sanitizeBrush(Object.assign({}, src, { name: (obj && obj.n) || src.name || 'Pincel importado' }), 'Pincel importado');
    brush.qrSource = 'krea';
    return { format: 'krea', brush, meta: { name: brush.name } };
  }
  function parseBrushJson(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const src = (obj.b && typeof obj.b === 'object') ? obj.b : (obj.brush && typeof obj.brush === 'object' ? obj.brush : obj);
    if (!src || typeof src !== 'object') return null;
    const brush = sanitizeBrush(Object.assign({}, src, { name: obj.n || src.name || 'Pincel importado' }), 'Pincel importado');
    brush.qrSource = 'krea';
    return { format: 'krea', brush, meta: { name: brush.name } };
  }

  // -------------------------------------------------------------------------
  // Decodificación de QR (jsQR local + BarcodeDetector si el navegador lo trae)
  // -------------------------------------------------------------------------
  let bdInstance = null;
  function hasBarcodeDetector() { try { return typeof window.BarcodeDetector === 'function'; } catch (e) { return false; } }
  function getBarcodeDetector() {
    if (!hasBarcodeDetector()) return null;
    if (!bdInstance) { try { bdInstance = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { try { bdInstance = new window.BarcodeDetector(); } catch (e2) { bdInstance = null; } } }
    return bdInstance;
  }
  function decodeCanvasWithJsQR(canvas) {
    if (typeof window.jsQR !== 'function') return null;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const res = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    if (!res) return null;
    let bytes = null;
    if (res.binaryData && res.binaryData.length) bytes = new Uint8Array(res.binaryData);
    else if (res.data) bytes = bytesFromString(res.data);
    return { text: res.data || '', bytes, via: 'jsQR' };
  }
  function canvasFromImage(img, maxSide) {
    const w0 = img.naturalWidth || img.videoWidth || img.width || 1;
    const h0 = img.naturalHeight || img.videoHeight || img.height || 1;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, w, h);
    return c;
  }
  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')); };
      img.src = url;
    });
  }

  async function parseCandidate(cand) {
    if (!cand) return null;
    const text = String(cand.text || '').trim();
    if (/^KREABRUSH[::]/i.test(text)) return parseKreaPayload(text);
    if (/^\{/.test(text)) {
      try { const p = parseBrushJson(JSON.parse(text)); if (p) return p; } catch (e) { /* no es JSON */ }
    }
    const bytes = cand.bytes || bytesFromString(text);
    const ipbz = await parseIpbz(bytes);
    if (ipbz) return ipbz;
    // Algunos textos pegados empiezan por «IPBZ» en Base64
    if (/^IPBZ64[::]/i.test(text)) {
      try { const p2 = await parseIpbz(base64ToBytes(text.replace(/^IPBZ64[::]/i, ''))); if (p2) return p2; } catch (e) {}
    }
    return null;
  }

  async function decodeImageFile(file) {
    const img = await loadImageFile(file);
    const w0 = img.naturalWidth || img.width || 1, h0 = img.naturalHeight || img.height || 1;
    const maxSide = Math.max(w0, h0);
    const handheld = isHandheldDevice();
    const results = [], seen = new Set();
    const addParsed = (p) => {
      if (!p) return null;
      let key = '';
      try { key = [p.format, p.brush && p.brush.name, p.meta && p.meta.rawSize, p.meta && p.meta.payloadSize, p.brush && p.brush.size, p.brush && p.brush.spacing].join('|'); } catch (e) { key = JSON.stringify(p && p.meta); }
      // Para IPBZ el nombre puede repetirse en dos pinceles distintos: usa el payload bruto como clave fina
      try { if (p.format === 'ipbz' && p.brush && p.brush.ibisRaw) key += '|' + p.brush.ibisRaw.length + '|' + p.brush.ibisRaw.slice(0, 24); } catch (e) {}
      if (seen.has(key)) return null;
      seen.add(key); results.push(p); return p;
    };
    const tryCanvas = async (c) => {
      if (!c) return null;
      try {
        const cand = decodeCanvasWithJsQR(c);
        if (!cand) return null;
        const parsed = await parseCandidate(cand);
        return addParsed(parsed);
      } catch (e) { return null; } finally {
        // Liberar el canvas auxiliar de inmediato (memoria del WebView en móviles)
        try { c.width = 1; c.height = 1; } catch (e) {}
      }
    };
    // 1) Imagen completa: reducida (QR grande) y ampliada (QR pequeño en capturas).
    const sizes = handheld ? [Math.min(maxSide, 1280), Math.min(maxSide, 760), Math.min(maxSide, 420)]
      : [Math.min(maxSide, 1500), Math.min(maxSide, 760), Math.min(maxSide, 420)];
    if (maxSide < 1000) sizes.push(handheld ? 1200 : 1000, 1600);
    else if (maxSide < 1700) sizes.push(1600);
    for (const side of Array.from(new Set(sizes))) await tryCanvas(canvasFromImage(img, side));
    // 2) Recortes 2×2 con solape: varias imágenes de #ibispen traen dos QR pequeños
    //    en la misma captura y jsQR no siempre los ve en la imagen completa.
    //    En móvil se usan 4 recortes más ligeros para no agotar la memoria del WebView.
    const tiles = handheld ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [];
    if (!handheld) for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 3; tx++) tiles.push([tx, ty]);
    for (const [tx, ty] of tiles) {
      const cols = handheld ? 2 : 3;
      const cw = w0 / cols + (handheld ? 8 : 0), ch = h0 * 0.64;
      const sx = Math.max(0, Math.min(w0 - cw, tx * (w0 - cw) / Math.max(1, cols - 1))), sy = Math.max(0, ty * (h0 - ch));
      const sw = Math.min(w0 - sx, cw), sh = Math.min(h0 - sy, ch);
      const up = clamp(Math.round((handheld ? 820 : 1100) / Math.max(sw, sh)), 1, handheld ? 3 : 4);
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * up)); c.height = Math.max(1, Math.round(sh * up));
      const cx = c.getContext('2d', { willReadFrequently: true });
      cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      await tryCanvas(c);
      try { c.width = 1; c.height = 1; } catch (e) {}
    }
    // Solo se usa jsQR (decodificador local propio): no se invoca BarcodeDetector ni
    // servicios externos del sistema, evitando cierres del WebView al escanear fotos.
    if (!results.length) return null;
    const primary = results[0];
    primary.alternatives = results;
    results.forEach((r) => { r.alternatives = results; });
    return primary;
  }

  // -------------------------------------------------------------------------
  // Generación de QR
  // -------------------------------------------------------------------------
  function qrModel(text, binary) {
    if (typeof window.qrcode !== 'function') throw new Error('Generador de QR no disponible');
    let dataStr = text;
    if (binary) {
      let s = '';
      for (let i = 0; i < text.length; i += 0x8000) s += String.fromCharCode.apply(null, text.subarray(i, i + 0x8000));
      dataStr = s;
    }
    let lastErr = null;
    for (const ec of ['M', 'L']) {
      try {
        const qr = window.qrcode(0, ec); qr.addData(dataStr, 'Byte'); qr.make();
        return { qr, ec };
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('El pincel es demasiado grande para un QR');
  }
  function drawQr(canvas, model, size) {
    const n = model.qr.getModuleCount();
    const total = n + 8; // margen de 4 módulos
    const cell = Math.max(2, Math.floor(size / total));
    const dim = cell * total;
    canvas.width = dim; canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (model.qr.isDark(r, c)) ctx.fillRect((c + 4) * cell, (r + 4) * cell, cell, cell);
    return { modules: n, cell, size: dim };
  }
  function buildQrCanvas(canvas, payload, binary, size = 800) {
    const model = qrModel(payload, binary);
    const info = drawQr(canvas, model, size);
    return Object.assign({ ec: model.ec }, info);
  }

  // -------------------------------------------------------------------------
  // Interfaz: detección de dispositivo, diálogos y flujo de importación
  // -------------------------------------------------------------------------
  let pendingResult = null, pendingSource = '';
  let camStream = null, camTimer = 0, camScanning = false, camCanvas = null, camToken = 0;
  let exportInfo = null, handheldOverride = null;

  // La cámara solo se ofrece en Android, tablet y móvil; en PC (ratón/teclado) no aparece.
  function isHandheldDevice() {
    if (handheldOverride !== null) return handheldOverride;
    const ua = navigator.userAgent || '';
    if (/Android|iPad|iPhone|iPod|Mobile|Tablet|Silk|Kindle|PlayBook|HarmonyOS/i.test(ua)) return true;
    try {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      const noHover = window.matchMedia && window.matchMedia('(hover: none)').matches;
      if (coarse && (noHover || (navigator.maxTouchPoints || 0) > 0)) return true;
    } catch (e) {}
    return false;
  }
  function applyDeviceMode() {
    const dlg = $('brushQrImportDialog'); if (!dlg) return;
    const touch = isHandheldDevice();
    dlg.classList.toggle('bqr-touch', touch);
    dlg.classList.toggle('bqr-desktop', !touch);
    const note = $('bqrNote');
    if (note) note.textContent = touch
      ? 'Reconoce los QR de pinceles de ibisPaint y los QR de pincel en formato universal. La cámara y las imágenes se procesan solo en tu dispositivo.'
      : 'Reconoce los QR de pinceles de ibisPaint y los QR de pincel en formato universal. La imagen se procesa solo en tu dispositivo.';
    const hint = $('bqrScanHint');
    if (hint) hint.textContent = touch
      ? 'Apunta la cámara al código QR del pincel o elige una imagen guardada.'
      : 'Elige una imagen nítida del código QR del pincel.';
  }
  function ensureDialogs() {
    if (!$('brushQrImportDialog')) {
      document.body.insertAdjacentHTML('beforeend', `
        <dialog id="brushQrImportDialog" class="dialog parity-sheet bqr-dialog" tabindex="-1">
          <div class="ps-head"><h2>Importar código QR del pincel</h2><button class="ps-ok" type="button" data-close="brushQrImportDialog" aria-label="Listo"><svg><use href="#i-check"></use></svg></button></div>
          <div class="ps-body bqr-body">
            <div class="bqr-step" id="bqrStepPick">
              <div class="bqr-scan-card" id="bqrScanCard">
                <div class="bqr-banner" aria-hidden="true"></div>
                <strong>Lee el código QR de un pincel</strong>
                <span class="bqr-scan-hint" id="bqrScanHint"></span>
                <div class="bqr-pick-actions">
                  <button type="button" class="ps-pill bqr-primary bqr-touch-only" id="bqrCameraBtn"><svg><use href="#i-camera"></use></svg><span id="bqrCameraBtnLabel">Escanear con la cámara</span></button>
                  <button type="button" class="ps-pill bqr-primary" id="bqrPickImage"><svg><use href="#i-image"></use></svg><span>Elegir imagen</span></button>
                </div>
                <span class="bqr-drop-hint bqr-desktop-only">Arrastra y suelta aquí la imagen del QR</span>
              </div>
              <div id="bqrCameraWrap" class="bqr-camera hidden">
                <div class="bqr-cam-frame">
                  <video id="bqrVideo" playsinline muted></video>
                  <i class="bqr-corner bqr-tl"></i><i class="bqr-corner bqr-tr"></i><i class="bqr-corner bqr-bl"></i><i class="bqr-corner bqr-br"></i>
                </div>
                <div class="bqr-cam-status" id="bqrCamStatus">Apunta el código QR dentro del recuadro</div>
                <button type="button" class="ps-pill bqr-discard bqr-cam-stop" id="bqrCameraStopBtn">Detener cámara</button>
              </div>
              <p class="bqr-status" id="bqrPreviewLabel" role="status"></p>
              <details class="bqr-paste-details">
                <summary>¿Tienes un código de texto?</summary>
                <div class="bqr-paste-box">
                  <label class="bqr-paste-label" for="bqrPaste">Pega aquí un código de pincel o su JSON</label>
                  <textarea id="bqrPaste" rows="2" spellcheck="false" autocomplete="off" placeholder="Código del pincel…"></textarea>
                  <button type="button" class="ps-pill" id="bqrPasteBtn">Importar código pegado</button>
                </div>
              </details>
              <p class="settings-note" id="bqrNote"></p>
            </div>
          </div>
        </dialog>`);
    }
    // El selector de archivo vive directamente en <body> (fuera del diálogo) para que
    // Android WebView y los navegadores móviles siempre abran la galería sin cerrar la app.
    let qrFile = $('bqrImageFile');
    if (!qrFile) { qrFile = document.createElement('input'); qrFile.type = 'file'; qrFile.id = 'bqrImageFile'; qrFile.accept = 'image/*'; }
    if (qrFile.parentElement !== document.body) document.body.appendChild(qrFile);
    qrFile.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    if (!$('brushQrExportDialog')) {
      document.body.insertAdjacentHTML('beforeend', `
        <dialog id="brushQrExportDialog" class="dialog parity-sheet bqr-dialog bqe-dialog">
          <div class="ps-head"><h2>Exportar código QR del pincel</h2><button class="ps-ok" type="button" data-close="brushQrExportDialog" aria-label="Listo"><svg><use href="#i-check"></use></svg></button></div>
          <div class="ps-body">
            <div class="bqe-qr-wrap"><canvas id="bqeCanvas" width="720" height="720" aria-label="Código QR del pincel"></canvas></div>
            <div class="bqr-result-meta bqe-meta" id="bqeMeta"></div>
            <button type="button" class="ps-pill" id="bqeDownloadBtn">Guardar QR en PNG</button>
            <button type="button" class="ps-pill bqr-discard" id="bqeCopyBtn">Copiar código</button>
            <p class="settings-note" id="bqeNote"></p>
          </div>
        </dialog>`);
    }
  }

  function setStatus(msg, kind) {
    const el = $('bqrPreviewLabel'); if (!el) return;
    el.textContent = msg || ''; el.dataset.kind = kind || '';
  }
  function setScanning(on) {
    const step = $('bqrStepPick'); if (step) step.classList.toggle('bqr-scanning', !!on);
    const wrap = $('bqrCameraWrap'); if (wrap) wrap.classList.toggle('hidden', !on);
  }
  function scrollImportTop() { const b = document.querySelector('#brushQrImportDialog .ps-body'); if (b) b.scrollTop = 0; }
  function resetToPick(msg, kind) {
    pendingResult = null; pendingSource = '';
    stopCamera();
    $('bqrStepPick')?.classList.remove('hidden');
    const cv = $('bqrPreviewCanvas'); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    $('bqrScanCard')?.classList.remove('bqr-drag');
    setStatus(msg || '', kind || '');
    scrollImportTop();
  }
  // Importación directa, como ibisPaint: al leer un QR válido el pincel se añade
  // a «Personalizado» y solo aparece un aviso con su nombre (sin vista previa ni
  // paso de confirmación). Si una imagen contiene varios QR, se importan todos.
  function importParsed(parsed) {
    if (!parsed || !parsed.brush) return [];
    stopCamera();
    const R = getR();
    if (!R || typeof R.addImportedBrush !== 'function') { setStatus('El panel de pinceles aún no está listo', 'error'); return []; }
    const list = (Array.isArray(parsed.alternatives) && parsed.alternatives.length) ? parsed.alternatives : [parsed];
    const added = [], seen = new Set();
    for (const item of list) {
      try {
        const src = item && item.brush; if (!src) continue;
        const k = [src.name, src.size, src.spacing, src.opacity, src.ibisRaw || ''].join('|');
        if (seen.has(k)) continue; seen.add(k);
        const b = R.addImportedBrush(src);
        if (b) added.push(b);
      } catch (e) { /* seguir con el siguiente */ }
    }
    if (!added.length) { setStatus('No se pudo añadir el pincel importado', 'error'); return []; }
    try { const dlg = $('brushQrImportDialog'); if (dlg && dlg.open) dlg.close(); } catch (e) {}
    const names = added.map((b) => b.name);
    if (added.length === 1) toast(`Pincel importado: ${names[0]}`);
    else toast(`Pinceles importados (${added.length}): ${names.join(', ')}`);
    return added;
  }

  async function handleFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '') && !/\.(png|jpe?g|webp|bmp|gif|avif)$/i.test(file.name || '')) {
      const m = 'Ese archivo no es una imagen. Elige una captura o foto del código QR.';
      setStatus(m, 'error'); toast(m); return;
    }
    setStatus('Leyendo el código QR de la imagen…');
    try {
      const parsed = await decodeImageFile(file);
      if (!parsed) { const m = 'No se encontró un código QR de pincel en la imagen.'; setStatus(m, 'error'); toast(m); return; }
      importParsed(parsed);
    } catch (err) {
      const m = err && err.message ? err.message : 'No se pudo leer el QR';
      setStatus(m, 'error'); toast(m);
    }
  }
  // Abre directamente la galería (sin diálogo intermedio ni confirmación). En el APK usa el
  // selector nativo de fotos; si el usuario cancela, no se sale de Krea ni se pierde el estado.
  function pickQrImageDirect() {
    ensureDialogs();
    setStatus('');
    try {
      if (window.KreaAndroid && typeof KreaAndroid.pickImageMode === 'function') {
        if (KreaAndroid.pickImageMode('qr')) return;
      }
    } catch (e) {}
    try { const fi = $('bqrImageFile'); if (fi) { fi.value = ''; fi.click(); } } catch (e) {}
  }
  // Recibe la imagen elegida con el selector nativo de Android (modo «qr»).
  // Decodifica el data URL base64 directamente (sin fetch ni copias gigantes) para
  // evitar cierres/crashes del WebView al importar capturas grandes.
  function dataUrlToBlob(dataUrl) {
    try {
      const s = String(dataUrl || '');
      const comma = s.indexOf(',');
      if (comma < 0) return null;
      const head = s.slice(0, comma), b64 = s.slice(comma + 1);
      const m = /^data:([^;,]+)/i.exec(head);
      const mime = (m && m[1]) || 'image/png';
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    } catch (err) { return null; }
  }
  let qrBusy = false;
  async function receiveNativeQrImage(dataUrl, name) {
    if (qrBusy) return;
    qrBusy = true;
    try {
      if (!dataUrl) return;
      const blob = dataUrlToBlob(dataUrl);
      if (!blob || !blob.size) { toast('No se pudo leer la imagen del código QR'); return; }
      const file = new File([blob], name || 'qr.png', { type: blob.type || 'image/png' });
      await handleFile(file);
    } catch (err) { toast('No se pudo leer la imagen del código QR'); }
    finally { qrBusy = false; }
  }
  async function handlePasted() {
    const ta = $('bqrPaste'); const text = (ta && ta.value || '').trim();
    if (!text) { setStatus('Pega primero un código de pincel', 'error'); return; }
    try {
      const parsed = await parseCandidate({ text, bytes: bytesFromString(text) });
      if (!parsed) throw new Error('Código no reconocido. Pega un código de pincel válido o su JSON.');
      if (ta) ta.value = '';
      importParsed(parsed);
    } catch (err) { setStatus(err.message || 'Código no válido', 'error'); }
  }

  // Cámara (solo Android, tablet y móvil): vista previa local + lectura de fotogramas
  function stopCamera() {
    camToken++;
    if (camTimer) { clearTimeout(camTimer); camTimer = 0; }
    camScanning = false;
    if (camStream) { try { camStream.getTracks().forEach((t) => t.stop()); } catch (e) {} camStream = null; }
    const v = $('bqrVideo'); if (v) { try { v.pause(); } catch (e) {} try { v.srcObject = null; } catch (e) {} }
    setScanning(false);
    camCanvas = null;
  }
  function camStatus(msg, kind) { const el = $('bqrCamStatus'); if (el) { el.textContent = msg; el.dataset.kind = kind || ''; } }
  async function scanFrame() {
    if (!camScanning) return;
    const video = $('bqrVideo');
    try {
      if (video && video.readyState >= 2 && video.videoWidth) {
        if (!camCanvas) camCanvas = document.createElement('canvas');
        const w0 = video.videoWidth, h0 = video.videoHeight;
        const maxSide = 720; const scale = Math.min(1, maxSide / Math.max(w0, h0));
        const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
        if (camCanvas.width !== w || camCanvas.height !== h) { camCanvas.width = w; camCanvas.height = h; }
        camCanvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, w, h);
        const cand = decodeCanvasWithJsQR(camCanvas);
        let parsed = null;
        if (cand) { try { parsed = await parseCandidate(cand); } catch (e) { parsed = null; } }
        if (parsed) {
          camScanning = false;
          importParsed(parsed);
          return;
        }
      }
    } catch (e) { /* reintentar en el siguiente fotograma */ }
    if (camScanning) camTimer = setTimeout(scanFrame, 240);
  }
  async function startCamera() {
    if (!isHandheldDevice()) { applyDeviceMode(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('La cámara no está disponible en este navegador. Usa «Elegir imagen».', 'error'); return;
    }
    stopCamera();
    const token = camToken;
    setStatus('');
    const scanCard = $('bqrScanCard'); if (scanCard) scanCard.classList.remove('bqr-drag');
    setScanning(true);
    camStatus('Abriendo la cámara…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      // Si se cerró el diálogo o se detuvo mientras se pedía permiso, liberar la cámara.
      if (token !== camToken || !$('brushQrImportDialog') || !$('brushQrImportDialog').open) { try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {} return; }
      camStream = stream;
      const video = $('bqrVideo');
      video.srcObject = camStream;
      await video.play();
      camScanning = true;
      camStatus('Apunta el código QR dentro del recuadro…');
      scanFrame();
    } catch (err) {
      if (token !== camToken) return;
      stopCamera();
      setStatus('No se pudo abrir la cámara. Revisa el permiso del navegador o elige una imagen con QR.', 'error');
    }
  }

  function openImport() {
    ensureDialogs();
    applyDeviceMode();
    resetToPick('');
    const ta = $('bqrPaste'); if (ta) ta.value = '';
    const det = document.querySelector('#brushQrImportDialog .bqr-paste-details'); if (det) det.open = false;
    const dlg = $('brushQrImportDialog');
    if (!dlg.open) dlg.showModal();
    // Mantener la parte superior visible y evitar que el foco automático desplace la hoja en pantallas bajas
    try { dlg.focus({ preventScroll: true }); } catch (e) {}
    scrollImportTop();
    setTimeout(() => { try { dlg.focus({ preventScroll: true }); } catch (e) {} scrollImportTop(); }, 40);
  }

  // -------------------------------------------------------------------------
  // Exportación
  // -------------------------------------------------------------------------
  function openExport() {
    ensureDialogs();
    const R = getR();
    if (!R || typeof R.getCurrentBrushSnapshot !== 'function') { toast('El panel de pinceles aún no está listo'); return; }
    const custom = R.getCurrentCustomBrush ? R.getCurrentCustomBrush() : null;
    let name = '', bytes = null, text = '', binary = false, format = 'krea', error = '';
    if (custom && custom.ibisRaw) {
      try {
        bytes = base64ToBytes(custom.ibisRaw);
        if (!startsWithIpbz(bytes)) throw new Error('bad');
        binary = true; format = 'ibisPaint'; name = custom.name || 'Pincel';
      } catch (e) { bytes = null; }
    }
    let patternOmitted = false;
    // Valores por defecto: se omiten en el QR para reducir su tamaño; al importar
    // se rellenan automáticamente con sanitizeBrush.
    const QR_DEFAULTS = {};
    NUM_FIELDS.forEach(([k, , , d]) => { QR_DEFAULTS[k] = d; });
    Object.keys(BOOL_DEFAULTS).forEach((k) => { QR_DEFAULTS[k] = BOOL_DEFAULTS[k]; });
    STR_FIELDS.forEach(([k, d]) => { QR_DEFAULTS[k] = d; });
    const makeKreaPayload = (withPattern) => {
      const src = custom || R.getCurrentBrushSnapshot();
      const clean = {};
      EXPORT_KEYS.forEach((k) => {
        if (k === 'patternData' && !withPattern) return;
        if (src[k] === undefined) return;
        const v = src[k], d = QR_DEFAULTS[k];
        if (d !== undefined && k !== 'size' && k !== 'opacity' && k !== 'hardness') {
          if (typeof v === 'number' && typeof d === 'number' && Math.abs(v - d) < 1e-6) return;
          if (typeof v === 'boolean' && v === d) return;
          if (typeof v === 'string' && v === d) return;
        }
        clean[k] = v;
      });
      name = String(src.name || 'Pincel').slice(0, 40);
      const json = JSON.stringify({ k: 1, n: name, b: clean });
      return 'KREABRUSH:' + b64EncodeText(json);
    };
    if (!bytes) text = makeKreaPayload(true);
    const cv = $('bqeCanvas');
    try {
      if (binary) exportInfo = Object.assign({ format, name, payload: bytes, text: 'IPBZ64:' + bytesToBase64(bytes), binary: true }, buildQrCanvas(cv, bytes, true, 800));
      else {
        format = 'krea';
        try {
          exportInfo = Object.assign({ format, name, payload: text, text, binary: false }, buildQrCanvas(cv, text, false, 800));
        } catch (errBig) {
          // Si el patrón de imagen hace que el QR no quepa, se conserva el resto de ajustes
          if (custom && custom.patternData) {
            patternOmitted = true; text = makeKreaPayload(false);
            exportInfo = Object.assign({ format, name, payload: text, text, binary: false }, buildQrCanvas(cv, text, false, 800));
          } else throw errBig;
        }
      }
    } catch (err) {
      exportInfo = null; error = err && err.message ? err.message : 'No se pudo generar el QR';
    }
    const meta = $('bqeMeta'), note = $('bqeNote'), dl = $('bqeDownloadBtn'), cp = $('bqeCopyBtn');
    if (!exportInfo) {
      meta.textContent = error; note.textContent = ''; dl.disabled = true; cp.disabled = true;
    } else {
      dl.disabled = false; cp.disabled = false;
      const sizeTxt = binary ? `${exportInfo.payload.length} B de datos IPBZ originales` : `${exportInfo.text.length} caracteres del pincel`;
      meta.textContent = `${name} · ${binary ? 'QR compatible con ibisPaint (IPBZ)' : 'QR de pincel'} · ${exportInfo.modules}×${exportInfo.modules} módulos · ${sizeTxt}`;
      note.textContent = binary
        ? 'Este pincel se importó de un QR de ibisPaint: el QR generado contiene exactamente los mismos datos IPBZ originales, así que puede volver a leerse en ibisPaint y en la app (con los ajustes aproximados).'
        : (patternOmitted
          ? 'El QR guarda todos los ajustes del pincel (incluidas las dinámicas de velocidad y presión); el patrón de imagen no cabía en el QR y se omite solo en el código.'
          : 'El QR guarda el pincel actual con todos sus ajustes (dinámicas de velocidad y presión, temblores, textura, patrón, etc.). Puedes escanearlo o cargar su imagen desde «Importar código QR del pincel» en este u otro dispositivo.');
    }
    const dlg = $('brushQrExportDialog');
    if (!dlg.open) dlg.showModal();
  }
  function downloadExport() {
    if (!exportInfo) return;
    const cv = $('bqeCanvas'); if (!cv) return;
    const safe = String(exportInfo.name || 'pincel').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'pincel';
    try {
      cv.toBlob((blob) => {
        if (!blob) { toast('No se pudo generar el PNG del QR'); return; }
        U.downloadBlob(blob, `pincel-${safe}-qr.png`);
        toast('QR guardado como PNG');
      }, 'image/png');
    } catch (e) { toast('No se pudo descargar el QR'); }
  }
  async function copyExport() {
    if (!exportInfo) return;
    const txt = exportInfo.text;
    try { await navigator.clipboard.writeText(txt); toast('Código del pincel copiado'); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {}
      ta.remove(); toast(ok ? 'Código del pincel copiado' : 'No se pudo copiar; descarga el QR');
    }
  }

  // -------------------------------------------------------------------------
  // Eventos
  // -------------------------------------------------------------------------
  function bind() {
    ensureDialogs();
    // Menú ⋮ del panel Pincel (delegación: el menú se inyecta desde reskin.js)
    document.addEventListener('click', (e) => {
      const imp = e.target.closest('#brushQrImportBtn');
      const exp = e.target.closest('#brushQrExportBtn');
      if (imp) { e.preventDefault(); e.stopPropagation(); $('brushMoreMenu')?.classList.add('hidden'); pickQrImageDirect(); }
      else if (exp) { e.preventDefault(); e.stopPropagation(); $('brushMoreMenu')?.classList.add('hidden'); openExport(); }
    }, true);

    const impDlg = $('brushQrImportDialog');
    if (impDlg) {
      impDlg.addEventListener('click', (e) => {
        if (e.target === impDlg || e.target.closest('[data-close]')) { impDlg.close(); return; }
        if (e.target.closest('#bqrPickImage')) { pickQrImageDirect(); }
        else if (e.target.closest('#bqrCameraBtn')) startCamera();
        else if (e.target.closest('#bqrCameraStopBtn')) { stopCamera(); setStatus(''); }
        else if (e.target.closest('#bqrPasteBtn')) handlePasted();
      });
      impDlg.addEventListener('close', () => { pendingResult = null; resetToPick(''); });
      impDlg.addEventListener('cancel', () => { stopCamera(); });
      $('bqrImageFile')?.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        handleFile(f);
      });
      $('bqrPaste')?.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); handlePasted(); } });
      // Arrastrar y soltar una imagen con QR (especialmente útil en PC)
      impDlg.addEventListener('dragover', (e) => {
        if ($('bqrStepPick')?.classList.contains('hidden')) return;
        const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
        if (!types.includes('Files')) return;
        e.preventDefault(); try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
        $('bqrScanCard')?.classList.add('bqr-drag');
      });
      impDlg.addEventListener('dragleave', (e) => { if (!impDlg.contains(e.relatedTarget)) $('bqrScanCard')?.classList.remove('bqr-drag'); });
      impDlg.addEventListener('drop', (e) => {
        if ($('bqrStepPick')?.classList.contains('hidden')) return;
        e.preventDefault(); $('bqrScanCard')?.classList.remove('bqr-drag');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleFile(f);
      });
    }
    const expDlg = $('brushQrExportDialog');
    if (expDlg) {
      expDlg.addEventListener('click', (e) => {
        if (e.target === expDlg || e.target.closest('[data-close]')) { expDlg.close(); return; }
        if (e.target.closest('#bqeDownloadBtn')) downloadExport();
        else if (e.target.closest('#bqeCopyBtn')) copyExport();
      });
      expDlg.addEventListener('close', () => { exportInfo = null; });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else setTimeout(bind, 0);

  window.KreaBrushQR = {
    openImport, openExport, pickQrImageDirect, receiveNativeQrImage, dataUrlToBlob, decodeImageFile, parseCandidate, parseIpbz, parseKreaPayload, parseIpbzPayload,
    buildQrCanvas, inflateRaw, sanitizeBrush, isHandheldDevice, applyDeviceMode,
    _setHandheld: (v) => { handheldOverride = (v === null || v === undefined) ? null : !!v; applyDeviceMode(); },
    _state: () => ({ pending: null, scanning: camScanning, export: exportInfo, handheld: isHandheldDevice() })
  };
})();
