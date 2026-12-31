/* Krea · Opción 2 (fase 1): motor de dibujo nativo Android (Skia/Canvas) con interfaz web.
   - La interfaz sigue siendo la web actual; el lienzo visible lo pinta una View nativa
     situada detrás del WebView transparente (KreaNativeView).
   - Este script manda al motor nativo: geometría del lienzo, ajustes de pincel, bloqueos
     de interfaz y una instantánea PNG del documento compuesto.
   - Los trazos de pincel/borrador simples y el pellizco zoom/paneo/rotación se ejecutan
     en nativo; al soltar, el trazo vuelve como PNG y se incorpora a la capa e historial
     de Krea (la lógica de capas, filtros, warp, etc. sigue en la web por ahora).
   - Si algo no es compatible (pinceles con textura/patrón/agua, lienzos >2048 px,
     selección, forma inteligente, etc.) se usa automáticamente el lienzo web de siempre. */
(() => {
  'use strict';
  const A = window.KreaAndroid;
  const K = window.Krea;
  if (!A || typeof A.nativeEngineAvailable !== 'function' || !A.nativeEngineAvailable() || !K || !window.KreaUI) return;
  // Motor nativo opcional (solo si se activa explícitamente con krea:nativeEngine=1).
  // Por defecto Krea usa el lienzo web + motor adaptativo GPU dentro del WebView
  // (con el WebView opaco), evitando los artefactos de transparencia hardware que
  // algunas GPU/WebView antiguas provocaban al componer KreaNativeView detrás.
  try { if (localStorage.getItem('krea:nativeEngine') !== '1') return; } catch (e) { return; }
  if (window.__kreaNativeEngineLoaded) return;
  window.__kreaNativeEngineLoaded = true;
  const $ = window.KreaUI.$ || ((id) => document.getElementById(id));
  const clamp = K.clamp;

  // Colores de fondo leídos antes de activar la clase native-engine (que los vuelve transparentes)
  function rgbToHex(s) {
    const m = String(s || '').match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (!m) return '';
    return '#' + [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, +n)).toString(16).padStart(2, '0')).join('');
  }
  let editorBg = '#14171c', workspaceBg = '#9a9da0';
  try {
    const ed = document.getElementById('editorScreen'), ws = document.getElementById('workspace');
    editorBg = rgbToHex(ed && getComputedStyle(ed).backgroundColor) || editorBg;
    workspaceBg = rgbToHex(ws && getComputedStyle(ws).backgroundColor) || workspaceBg;
  } catch (e) {}

  let active = false;
  let lastViewJson = '', lastBrushJson = '', lastBlockersJson = '', lastInteractive = null;
  let snapshotTimer = 0, snapshotDirty = false, snapshotBusy = false;
  let viewRaf = 0;

  const BLOCKER_SELECTORS = [
    '.editor-topbar', '.bottombar', '.quick-strip', '#sidebarPanel.open', '#toolPalette.open',
    '.popup-panel', '.anim-bar', '.special-bar', '#transformSheet:not(.hidden)', '.tf-move-actions:not(.hidden)',
    '#fillBar', '.fill-bar', '.ref-window.open', '.ref-menu', '.color-style-menu', '.brush-more-menu',
    '.anim-bar-menu', '.lp-pop', '#selectionStatus', '.exit-zen-btn', '.toast.show', '#driveSection:not(.hidden)'
  ];
  const UI_LOCK_SELECTORS = ['#sidebarPanel.open', '#toolPalette.open', 'dialog[open]', '.popup-panel.open', '.popup-panel.show', '.anim-bar-menu:not(.hidden)', '#transformSheet:not(.hidden)', '.color-style-menu:not(.hidden)', '#driveSection:not(.hidden)'];

  function computeBlockers() {
    const out = [];
    const w = window.innerWidth || 1, h = window.innerHeight || 1;
    try {
      if (document.querySelector('dialog[open]')) return [[0, 0, w, h]];
      const seen = new Set();
      for (const sel of BLOCKER_SELECTORS) {
        let els; try { els = document.querySelectorAll(sel); } catch (e) { continue; }
        els.forEach((el) => {
          if (seen.has(el)) return; seen.add(el);
          if (el.closest && el.closest('#panelSettings, #panelColor, #panelLayers') && sel.indexOf('sidebarPanel') < 0) return;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return;
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) return;
          out.push([Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]);
        });
      }
    } catch (e) {}
    return out;
  }

  function uiLocked() {
    for (const sel of UI_LOCK_SELECTORS) {
      try {
        const el = document.querySelector(sel);
        if (!el) continue;
        const cs = getComputedStyle(el);
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 2) return true;
      } catch (e) {}
    }
    return false;
  }

  // ¿El estado actual del documento/herramienta puede renderizarse en el motor nativo?
  // (independiente de si hay un panel/diálogo abierto encima)
  function canRenderNativeBase() {
    try {
      const st = K.state, doc = st && st.doc;
      if (!doc || doc.width > 2048 || doc.height > 2048) return false; // fase 1: documentos grandes siguen en web
      if (st._animVideoBg) return false; // vídeo de fondo del Modo clip: se dibuja en el lienzo web animado
      if (st.freeCanvasOn) return false; // Free Canvas: trazos fuera del documento en el lienzo web
      try { if (window.KreaIO && typeof window.KreaIO.hasActiveKeyframes === 'function' && window.KreaIO.hasActiveKeyframes()) return false; } catch (e) {}
      const tool = st.tool;
      if (tool !== 'brush' && tool !== 'eraser') return false;
      const layer = K.activeLayer && K.activeLayer();
      if (!layer || layer.type === 'folder' || layer.visible === false || layer.locked) return false;
      if (st.selection || st.smartShape) return false;
      if (st.ruler && st.ruler.mode && st.ruler.mode !== 'none') return false;
      if (window.Krea3D && Krea3D.active && Krea3D.active()) return false;
      if (window.KreaTransform && KreaTransform.active && KreaTransform.active()) return false;
      if (window.KreaSpecial && KreaSpecial.active && KreaSpecial.active()) return false;
      const opts = tool === 'eraser' ? st.eraser : st.brush;
      if (!opts) return false;
      const type = opts.type || 'pluma';
      if (!(type === 'pluma' || type === 'pincel' || type === 'borrador')) return false;
      if (opts.shape && opts.shape !== 'round' && opts.shape !== 'square') return false;
      if (opts.texture && opts.texture !== 'none') return false;
      if (opts.patternData) return false;
      if ((opts.brushType || 'mono') !== 'mono') return false;
      if (opts.blurShape && opts.blurShape !== 'off') return false;
      if ((opts.jitterPosition || 0) > 0 || (opts.jitterSize || 0) > 0 || (opts.jitterOpacity || 0) > 0 || (opts.scatter || 0) > 0 ||
          (opts.jitterSpacing || 0) > 0 || (opts.jitterAngle || 0) > 0 || (opts.jitterBlur || 0) > 0 ||
          (opts.jitterHue || 0) > 0 || (opts.jitterBrightness || 0) > 0) return false;
      if ((opts.sizeStart == null ? 100 : opts.sizeStart) !== 100 || (opts.sizeEnd == null ? 100 : opts.sizeEnd) !== 100 ||
          (opts.opacityStart == null ? 100 : opts.opacityStart) !== 100 || (opts.opacityEnd == null ? 100 : opts.opacityEnd) !== 100 ||
          (opts.startDuration || 0) > 0) return false;
      if (st.fadeForce !== false && ((st.fadeIn || 0) > 0 || (st.fadeOut || 0) > 0)) return false;
      if ((opts.speedBlur || 0) !== 0 || (opts.pressureBlur || 0) !== 0) return false;
      if (opts.followRotation) return false;
      return true;
    } catch (e) { return false; }
  }
  function computeEligibility() { return !!(active && canRenderNativeBase() && !uiLocked()); }

  function brushJson() {
    const st = K.state; const eraser = st.tool === 'eraser';
    const o = eraser ? st.eraser : st.brush; if (!o) return null;
    return JSON.stringify({
      color: st.color || '#111827', eraser, shape: (o.shape === 'square') ? 1 : 0,
      size: +o.size || 24, opacity: o.opacity == null ? 1 : +o.opacity, hardness: o.hardness == null ? 0.8 : +o.hardness,
      flow: (o.flow == null ? 100 : +o.flow) / 100, spacing: (o.spacing == null ? 10 : +o.spacing) / 100,
      pressure: o.pressure !== false, pressureMin: (o.pressureMin == null ? 20 : +o.pressureMin) / 100,
      pressureOpacityMin: (o.pressureOpacityMin == null ? 100 : +o.pressureOpacityMin) / 100,
      thicknessToSpeed: +(o.thicknessToSpeed || 0), opacityToSpeed: +(o.opacityToSpeed || 0),
      stabilizer: (st.usePrevStab === true ? (o.stabilizer == null ? 30 : +o.stabilizer) : (((st.stabConstant == null ? 10 : +st.stabConstant) + (st.stabFast == null ? 30 : +st.stabFast)) / 2)) / 100
    });
  }

  function computeView() {
    try {
      const doc = K.state && K.state.doc, stage = K.el && K.el.stage, ws = K.el && K.el.workspace;
      if (!doc || !stage || !ws) return null;
      const rect = stage.getBoundingClientRect();
      const cx = (rect.left + rect.right) / 2, cy = (rect.top + rect.bottom) / 2;
      const panX = +K.viewPanX || 0, panY = +K.viewPanY || 0;
      const wr = ws.getBoundingClientRect();
      return {
        density: window.devicePixelRatio || 1,
        lcx: cx - panX, lcy: cy - panY, panX, panY,
        stageW: stage.offsetWidth || 1, stageH: stage.offsetHeight || 1,
        zoom: +K.viewZoom || 1, rot: +K.viewRot || 0, docW: doc.width, docH: doc.height,
        editorBg, workspaceBg, wsX: wr.left, wsY: wr.top, wsW: wr.width, wsH: wr.height
      };
    } catch (e) { return null; }
  }

  function syncView() {
    if (!active) return;
    const v = computeView(); if (!v) return;
    const json = JSON.stringify(v);
    if (json !== lastViewJson) { lastViewJson = json; try { A.setNativeView(json); } catch (e) {} }
  }
  function onViewChanged() {
    if (!active || viewRaf) return;
    viewRaf = requestAnimationFrame(() => { viewRaf = 0; syncView(); });
  }

  function syncSnapshot() {
    if (!active || snapshotBusy) return;
    const doc = K.state && K.state.doc; if (!doc) return;
    snapshotDirty = false; snapshotBusy = true;
    try {
      // fase 1: solo se activa con documentos <= 2048 px, así que la instantánea es 1:1
      const cv = K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: true });
      const url = cv.toDataURL('image/png');
      try { A.setNativeDocument(url, doc.width, doc.height); } catch (e) {}
    } catch (e) {} finally {
      snapshotBusy = false;
      if (snapshotDirty && active) scheduleSnapshotSync(90);
    }
  }
  function scheduleSnapshotSync(delay) {
    snapshotDirty = true;
    if (snapshotTimer) return;
    snapshotTimer = setTimeout(() => { snapshotTimer = 0; if (snapshotDirty) syncSnapshot(); }, delay == null ? 140 : delay);
  }

  function setEngineActive(on) {
    on = !!on;
    if (on === active) return;
    active = on;
    const html = document.documentElement;
    try {
      if (on) {
        html.classList.add('native-engine');
        A.setNativeActive(true);
        lastViewJson = ''; lastBrushJson = ''; lastBlockersJson = ''; lastInteractive = null;
        setTimeout(() => { if (active) { syncView(); scheduleSnapshotSync(40); tick(); } }, 50);
      } else {
        html.classList.remove('native-engine');
        try { A.setNativeInteractive(false); } catch (e) {}
        try { A.setNativeActive(false); } catch (e) {}
        lastInteractive = false; lastViewJson = ''; lastBrushJson = ''; lastBlockersJson = '';
      }
    } catch (e) {}
  }

  let lastTickAt = 0, forceTick = false;
  function kickTick() {
    forceTick = true; lastTickAt = 0;
    setTimeout(() => { try { tick(); } catch (e) {} }, 20);
    setTimeout(() => { try { tick(); } catch (e) {} }, 110);
  }
  function tick() {
    if (!window.KreaAndroid) return;
    const ed = document.getElementById('editorScreen');
    const editorVisible = !!(ed && !ed.classList.contains('hidden'));
    // El motor nativo solo se activa cuando la herramienta/pincel/documento son compatibles;
    // si no (texturas, agua, formas, filtros, >2048 px, etc.) se usa el lienzo web de siempre.
    // Solo activo cuando no hay paneles/diálogos encima: así el WebView queda opaco
    // (composición hardware limpia) mientras se usan paneles y el lienzo nativo
    // se muestra únicamente cuando se está dibujando/pellizcando.
    const shouldNative = !!(editorVisible && canRenderNativeBase() && !uiLocked());
    if (shouldNative !== active) { setEngineActive(shouldNative); if (!shouldNative) return; }
    if (!active) return;
    const now = performance.now();
    if (!forceTick && now - lastTickAt < 100) return;
    forceTick = false; lastTickAt = now;
    syncView();
    const blockers = computeBlockers();
    const bJson = JSON.stringify(blockers);
    if (bJson !== lastBlockersJson) { lastBlockersJson = bJson; try { A.setNativeBlockers(bJson); } catch (e) {} }
    const bj = brushJson();
    if (bj && bj !== lastBrushJson) { lastBrushJson = bj; try { A.setNativeBrush(bj); } catch (e) {} }
    const ok = canRenderNativeBase() && !uiLocked();
    if (ok !== lastInteractive) { lastInteractive = ok; try { A.setNativeInteractive(ok); } catch (e) {} }
    if (snapshotDirty && !snapshotBusy && !snapshotTimer) scheduleSnapshotSync(60);
  }

  // --- Callbacks desde el motor nativo ---
  let skipNextSnapshot = false;
  function onNativeStroke(dataUrl, isEraser, opacity, bx, by, bw, bh) {
    try {
      const doc = K.state && K.state.doc; const layer = K.activeLayer && K.activeLayer();
      if (!doc || !layer || layer.type === 'folder' || !dataUrl) return;
      const crop = [bx, by, bw, bh].every((n) => typeof n === 'number' && isFinite(n)) && bw > 0 && bh > 0;
      const img = new Image();
      img.onload = () => {
        try {
          let x = 0, y = 0, w = doc.width, h = doc.height;
          if (crop) {
            x = Math.max(0, Math.min(doc.width - 1, Math.floor(bx)));
            y = Math.max(0, Math.min(doc.height - 1, Math.floor(by)));
            w = Math.max(1, Math.min(doc.width - x, Math.round(bw)));
            h = Math.max(1, Math.min(doc.height - y, Math.round(bh)));
          }
          const beforeCrop = K.copyCanvasRegion ? K.copyCanvasRegion(layer.canvas, x, y, w, h) : null;
          const before = beforeCrop ? null : K.copyCanvas(layer.canvas);
          layer.ctx.save();
          layer.ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
          layer.ctx.globalAlpha = clamp(+opacity || 1, 0.005, 1);
          if (crop) layer.ctx.drawImage(img, 0, 0, img.width, img.height, x, y, w, h);
          else layer.ctx.drawImage(img, 0, 0, doc.width, doc.height);
          layer.ctx.restore();
          try {
            if (beforeCrop) K.pushPixelHistory(layer, null, x, y, w, h, beforeCrop.getContext('2d').getImageData(0, 0, beforeCrop.width, beforeCrop.height));
            else K.pushPixelHistory(layer, before, 0, 0, doc.width, doc.height);
          } catch (e) {}
          try { K.updateLayerThumbnails && K.updateLayerThumbnails(); } catch (e) {}
          // El motor nativo ya actualizó su propia instantánea: se evita reenviar un PNG
          // completo de vuelta a Android tras cada trazo (fuente importante de lag).
          skipNextSnapshot = true;
          try { K.renderComposite(); K.markDirty && K.markDirty(); } catch (e) {}
          setTimeout(() => { skipNextSnapshot = false; }, 120);
        } catch (e) { skipNextSnapshot = false; }
      };
      img.onerror = () => {};
      img.src = dataUrl;
    } catch (e) {}
  }
  function onNativeTransform(zoom, panX, panY, rot) {
    try { if (K.setViewFromNative) K.setViewFromNative(zoom, panX, panY, rot); } catch (e) {}
  }

  window.KreaNativeBridge = { onNativeStroke, onNativeTransform };
  window.KreaNativeEngine = {
    onViewChanged, tick, isActive: () => active,
    enable: () => setEngineActive(true), disable: () => setEngineActive(false),
    syncSnapshot: () => scheduleSnapshotSync(20), _computeEligibility: computeEligibility
  };

  document.addEventListener('krea:render', () => {
    if (skipNextSnapshot) { skipNextSnapshot = false; return; }
    if (active) scheduleSnapshotSync(); else kickTick();
  });
  ['pointerdown', 'click', 'change'].forEach((evt) => document.addEventListener(evt, () => kickTick(), true));
  document.addEventListener('krea:tool', () => kickTick());
  window.addEventListener('resize', () => { if (active) { lastViewJson = ''; lastBlockersJson = ''; scheduleSnapshotSync(80); } else kickTick(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { lastViewJson = ''; lastBlockersJson = ''; lastTickAt = 0; tick(); } });

  // Arranque: si la sesión restaurada ya está en el editor, activar tras el primer frame
  setInterval(tick, 140);
  setTimeout(tick, 120);
  setTimeout(() => { try { tick(); } catch (e) {} }, 600);
})();
