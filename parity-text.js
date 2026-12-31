(() => {
  'use strict';
  // =========================================================================
  // Texto (paridad ibisPaint): capas de texto editables con hoja de pestañas
  // Texto · Tamaño · Estilo · Fondo · Espaciado · Orden · Eliminar, marco rojo
  // discontinuo con tiradores de rotación/mover y edición en vivo.
  // =========================================================================
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) return;
  const $ = U.$;
  const clamp = K.clamp;

  const FONTS = [
    ['system-ui, sans-serif', 'Sistema sans'], ['Georgia, serif', 'Georgia'], ["'Times New Roman', serif", 'Times New Roman'],
    ["'Courier New', monospace", 'Courier New'], ['Verdana, sans-serif', 'Verdana'], ['Impact, sans-serif', 'Impact'],
    ["'Comic Sans MS', cursive", 'Comic Sans MS'], ['cursive', 'Cursiva del sistema']
  ];
  const TEXT_DEFAULTS = {
    text: '', x: 0, y: 0, size: 78, font: 'system-ui, sans-serif', bold: true, italic: true,
    color: '#e03131', strokeWidth: 0, strokeColor: '#ffffff', borderColor: '#111111', borderStyle: 'round', shadow: 0,
    bg: false, bgColor: '#ffffff', bgOpacity: 100, padX: 30, padY: 30, spacing: 0, lineSpacing: 50, angle: 0, align: 'left', vertical: false
  };
  const editor = { layer: null, beforeCanvas: null, beforeState: null, sheetOpen: false, tab: 'text', drag: null };
  let measureCtx = null;

  const viewEl = () => document.getElementById('viewCanvas');
  const cssToDoc = (px) => { const d = K.state.doc, v = viewEl(); if (!d || !v) return px; return px / Math.max(0.05, v.getBoundingClientRect().width / d.width); };
  function ptFromEvent(e) { const doc = K.state.doc, cv = viewEl(); if (!doc || !cv) return { x: 0, y: 0 }; const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * doc.width, y: ((e.clientY - r.top) / Math.max(1, r.height)) * doc.height }; }

  function fontString(td) { return `${td.italic ? 'italic ' : ''}${td.bold ? '700' : '400'} ${Math.max(4, td.size)}px ${td.font || 'system-ui, sans-serif'}`; }
  function linesOf(td) {
    if (td.vertical) { const chars = String(td.text || '').replace(/\n/g, '').split(''); return chars.length ? chars : ['']; }
    return String(td.text || '').split('\n');
  }
  function textMetrics(td) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    const ctx = measureCtx;
    ctx.save(); ctx.font = fontString(td);
    const ls = (Math.max(4, td.size) * (td.spacing || 0)) / 100;
    if ('letterSpacing' in ctx) ctx.letterSpacing = ls + 'px';
    const lines = linesOf(td);
    const lineH = Math.max(4, td.size) * (1.08 + Math.max(0, td.lineSpacing == null ? 50 : td.lineSpacing) / 100 * 0.55);
    let maxW = 1;
    const widths = lines.map((ln) => { const w = Math.max(1, ctx.measureText(ln || ' ').width); if (w > maxW) maxW = w; return w; });
    ctx.restore();
    const textW = maxW, textH = Math.max(lineH, lines.length * lineH);
    const padX = td.bg ? Math.max(0, td.padX || 0) : 0, padY = td.bg ? Math.max(0, td.padY || 0) : 0;
    return { lines, widths, lineH, textW, textH, boxW: textW + padX * 0.6, boxH: textH + padY * 0.6, lineCount: lines.length };
  }
  function renderTextLayer(layer) {
    const doc = K.state.doc, td = layer.textData; if (!doc || !td || !layer.ctx) return;
    const ctx = layer.ctx; const w = doc.width, h = doc.height;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    if (!String(td.text || '').trim()) { ctx.restore(); return; }
    const m = textMetrics(td);
    ctx.translate(td.x || 0, td.y || 0); ctx.rotate(((td.angle || 0)) * Math.PI / 180);
    // Fondo
    if (td.bg) {
      const bw = m.boxW, bh = m.boxH;
      ctx.save(); ctx.globalAlpha = clamp((td.bgOpacity == null ? 100 : td.bgOpacity) / 100, 0, 1);
      ctx.fillStyle = td.bgColor || '#ffffff'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.restore();
    }
    ctx.font = fontString(td); ctx.textBaseline = 'middle';
    const ls = (Math.max(4, td.size) * (td.spacing || 0)) / 100;
    if ('letterSpacing' in ctx) ctx.letterSpacing = ls + 'px';
    const startY = -m.textH / 2 + m.lineH / 2;
    ctx.lineJoin = td.borderStyle === 'miter' ? 'miter' : 'round'; ctx.lineCap = td.borderStyle === 'miter' ? 'butt' : 'round';
    m.lines.forEach((ln, i) => {
      const lw = m.widths[i];
      let lx = -m.textW / 2;
      if (td.align === 'center') lx = -lw / 2; else if (td.align === 'right') lx = m.textW / 2 - lw;
      const y = startY + i * m.lineH;
      ctx.save();
      if (td.shadow > 0) { ctx.shadowColor = `rgba(0,0,0,${clamp(td.shadow / 100, 0, 1) * 0.75})`; ctx.shadowBlur = (td.shadow / 100) * td.size * 0.28 + 2; ctx.shadowOffsetX = (td.shadow / 100) * td.size * 0.08; ctx.shadowOffsetY = (td.shadow / 100) * td.size * 0.1; }
      if ((td.strokeWidth || 0) > 0) {
        ctx.strokeStyle = td.strokeColor || '#ffffff'; ctx.lineWidth = td.strokeWidth * 2;
        if (td.borderStyle !== 'none') { ctx.strokeText(ln, lx, y); }
      }
      ctx.fillStyle = td.color || '#e03131'; ctx.fillText(ln, lx, y);
      ctx.restore();
    });
    ctx.restore();
  }
  function textLayerActive() { const l = K.activeLayer(); return (l && l.type === 'text' && l.textData) ? l : null; }
  function textOverlayVisible() {
    if (!K.state.doc || K.state.tool !== 'text') return false;
    const l = textLayerActive(); if (!l) return false;
    return editor.sheetOpen || (editor.layer && editor.layer.id === l.id) || true;
  }
  function handlesOf(td) {
    const m = textMetrics(td); const a = (td.angle || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const c = { x: td.x || 0, y: td.y || 0 };
    const rot = (dx, dy) => ({ x: c.x + dx * ca - dy * sa, y: c.y + dx * sa + dy * ca });
    const off = cssToDoc(42);
    return {
      m,
      tl: rot(-m.boxW / 2, -m.boxH / 2), tr: rot(m.boxW / 2, -m.boxH / 2), br: rot(m.boxW / 2, m.boxH / 2), bl: rot(-m.boxW / 2, m.boxH / 2),
      rotHandle: rot(0, -m.boxH / 2 - off), rotBase: rot(0, -m.boxH / 2),
      moveHandle: rot(m.boxW / 2 + off, 0), moveBase: rot(m.boxW / 2, 0),
      center: c
    };
  }
  function pp(p) { return { x: p.x, y: p.y }; }

  // -------------------------------------------------------------------------
  // Overlay: marco rojo discontinuo + tiradores
  // -------------------------------------------------------------------------
  function drawOverlay() {
    if (!K.state.doc || K.state.tool !== 'text') return;
    const overlay = K.el.overlay; if (!overlay) return;
    const layer = textLayerActive(); if (!layer || !String(layer.textData.text || '').trim()) return;
    const td = layer.textData; const H = handlesOf(td);
    const ctx = overlay.getContext('2d'); const unit = cssToDoc(1);
    const lw = Math.max(1.3, 1.6 * unit);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Marco rojo discontinuo
    ctx.strokeStyle = '#e5484d'; ctx.lineWidth = lw; ctx.setLineDash([5 * unit, 4 * unit]);
    ctx.beginPath(); ctx.moveTo(H.tl.x, H.tl.y); ctx.lineTo(H.tr.x, H.tr.y); ctx.lineTo(H.br.x, H.br.y); ctx.lineTo(H.bl.x, H.bl.y); ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);
    // línea del tirador de rotación
    ctx.strokeStyle = 'rgba(120,124,130,.8)'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(H.rotBase.x, H.rotBase.y); ctx.lineTo(H.rotHandle.x, H.rotHandle.y); ctx.stroke();
    // tirador rotación: círculo negro con flecha
    const rr = 14 * unit;
    ctx.fillStyle = '#101214'; ctx.beginPath(); ctx.arc(H.rotHandle.x, H.rotHandle.y, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 1.25; ctx.beginPath(); ctx.arc(H.rotHandle.x, H.rotHandle.y, rr * 0.55, 0.2, Math.PI * 1.65); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath();
    const ax = H.rotHandle.x + Math.cos(0.2) * rr * 0.55, ay = H.rotHandle.y + Math.sin(0.2) * rr * 0.55;
    ctx.moveTo(ax + 4 * unit, ay - 3 * unit); ctx.lineTo(ax - 3.5 * unit, ay - 1 * unit); ctx.lineTo(ax + 1 * unit, ay + 4 * unit); ctx.closePath(); ctx.fill();
    // tirador mover: círculo negro con ↔
    const mr = 13 * unit;
    ctx.fillStyle = '#101214'; ctx.beginPath(); ctx.arc(H.moveHandle.x, H.moveHandle.y, mr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 1.3; ctx.beginPath();
    ctx.moveTo(H.moveHandle.x - mr * 0.52, H.moveHandle.y); ctx.lineTo(H.moveHandle.x + mr * 0.52, H.moveHandle.y);
    ctx.moveTo(H.moveHandle.x - mr * 0.52, H.moveHandle.y); ctx.lineTo(H.moveHandle.x - mr * 0.26, H.moveHandle.y - mr * 0.24);
    ctx.moveTo(H.moveHandle.x - mr * 0.52, H.moveHandle.y); ctx.lineTo(H.moveHandle.x - mr * 0.26, H.moveHandle.y + mr * 0.24);
    ctx.moveTo(H.moveHandle.x + mr * 0.52, H.moveHandle.y); ctx.lineTo(H.moveHandle.x + mr * 0.26, H.moveHandle.y - mr * 0.24);
    ctx.moveTo(H.moveHandle.x + mr * 0.52, H.moveHandle.y); ctx.lineTo(H.moveHandle.x + mr * 0.26, H.moveHandle.y + mr * 0.24);
    ctx.stroke();
    ctx.restore();
  }
  function refreshOverlay() { try { K.renderOverlay(); } catch (e) {} }

  // -------------------------------------------------------------------------
  // Arrastre directo (mover / rotar) con la herramienta Texto
  // -------------------------------------------------------------------------
  function onTextDown(e) {
    if (K.state.tool !== 'text' || !K.state.doc) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!editor.sheetOpen) return; // sin hoja abierta, el toque abre/crea el texto (lo gestiona openEditorAt)
    const layer = textLayerActive(); if (!layer) return;
    const td = layer.textData; if (!String(td.text || '').trim()) return;
    const pt = ptFromEvent(e); const H = handlesOf(td);
    const rHit = cssToDoc(24);
    const near = (p, rad) => Math.hypot(pt.x - p.x, pt.y - p.y) <= rad;
    let drag = null;
    if (near(H.rotHandle, rHit)) drag = { type: 'rotate', pointerId: e.pointerId, center: { x: td.x || 0, y: td.y || 0 }, startAng: Math.atan2(pt.y - (td.y || 0), pt.x - (td.x || 0)), baseAngle: td.angle || 0 };
    else {
      // ¿dentro del marco?
      const inside = (() => { const a = -(td.angle || 0) * Math.PI / 180; const dx = pt.x - (td.x || 0), dy = pt.y - (td.y || 0); const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a); return Math.abs(lx) <= H.m.boxW / 2 + cssToDoc(10) && Math.abs(ly) <= H.m.boxH / 2 + cssToDoc(10); })();
      if (inside || near(H.moveHandle, rHit)) drag = { type: 'move', pointerId: e.pointerId, start: pt, baseX: td.x || 0, baseY: td.y || 0 };
    }
    if (!drag) return;
    // Si la capa de texto no es la activa, activarla
    if (K.state.doc.activeLayerId !== layer.id) { K.state.doc.activeLayerId = layer.id; K.rebuildLayerList(); K.updateLayerProperties(); }
    e.preventDefault(); e.stopImmediatePropagation();
    editor.drag = Object.assign(drag, { layer, before: K.copyCanvas(layer.canvas), moved: false });
    try { viewEl()?.setPointerCapture(e.pointerId); } catch (err) {}
    window.addEventListener('pointermove', onTextMove, true);
    window.addEventListener('pointerup', onTextUp, true);
    window.addEventListener('pointercancel', onTextUp, true);
  }
  function onTextMove(e) {
    const d = editor.drag; if (!d || e.pointerId !== d.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const pt = ptFromEvent(e); const td = d.layer.textData;
    if (Math.hypot(pt.x - d.start.x, pt.y - d.start.y) > 2 && d.type === 'move') d.moved = true;
    if (d.type === 'move') { td.x = d.baseX + (pt.x - d.start.x); td.y = d.baseY + (pt.y - d.start.y); }
    else { const ang = Math.atan2(pt.y - d.center.y, pt.x - d.center.x); let deg = d.baseAngle + (ang - d.startAng) * 180 / Math.PI; while (deg > 180) deg -= 360; while (deg < -180) deg += 360; td.angle = Math.round(deg * 10) / 10; d.moved = true; }
    renderTextLayer(d.layer); K.renderComposite();
    refreshOverlay();
    if (editor.sheetOpen) syncSheetValues();
  }
  function onTextUp(e) {
    const d = editor.drag; if (!d || e.pointerId !== d.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    window.removeEventListener('pointermove', onTextMove, true); window.removeEventListener('pointerup', onTextUp, true); window.removeEventListener('pointercancel', onTextUp, true);
    editor.drag = null;
    if (d.moved) { try { K.pushPixelHistory(d.layer, d.before, 0, 0, K.state.doc.width, K.state.doc.height); } catch (err) {} K.updateLayerThumbnails && K.updateLayerThumbnails(); K.markDirty && K.markDirty(); }
    try { viewEl()?.releasePointerCapture(e.pointerId); } catch (err) {}
    refreshOverlay();
  }

  // -------------------------------------------------------------------------
  // Hoja de texto (no modal, para poder arrastrar en el lienzo)
  // -------------------------------------------------------------------------
  function ensureSheet() {
    if ($('textSheet')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="textSheet" class="parity-sheet text-sheet">
        <div class="ps-head"><h2 id="textSheetTitle">Texto</h2><button class="ps-ok" id="textSheetOk" type="button" aria-label="Listo"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ts-body">
          <div class="ts-pane" data-tspane="text">
            <textarea id="tsInput" class="ts-input" placeholder="Escribe aquí…" rows="3" spellcheck="false"></textarea>
            <div class="ts-pill-row">
              <button type="button" id="tsFontBtn" class="ts-pill-btn">Fuente</button>
              <button type="button" id="tsAlignBtn" class="ts-pill-btn">Izquierda</button>
              <button type="button" id="tsOrientBtn" class="ts-pill-btn">Vertical</button>
              <button type="button" id="tsBoldBtn" class="ts-pill-btn active" aria-pressed="true"><b>N</b></button>
              <button type="button" id="tsItalicBtn" class="ts-pill-btn active" aria-pressed="true"><i>C</i></button>
            </div>
            <div id="tsFontMenu" class="ts-font-menu hidden"></div>
          </div>
          <div class="ts-pane hidden" data-tspane="size">
            <div class="ts-range-row"><span class="ts-rlabel">AA</span><input id="tsSizeNum" class="ts-num" type="number" min="8" max="400" step="1" value="78" aria-label="Tamaño"><button type="button" class="lp-step" data-ts-step="size" data-delta="-2">−</button><input id="tsSize" type="range" min="8" max="400" step="1" value="78" aria-label="Tamaño"><button type="button" class="lp-step" data-ts-step="size" data-delta="2">+</button></div>
          </div>
          <div class="ts-pane hidden" data-tspane="style">
            <div class="ts-row"><span>Texto</span><label class="ts-swatch" id="tsColorSw"><input id="tsColor" type="color" value="#e03131" aria-label="Color del texto"></label><span>Trazo</span><label class="ts-swatch" id="tsStrokeColorSw"><input id="tsStrokeColor" type="color" value="#ffffff" aria-label="Color del trazo"></label></div>
            <div class="ts-range-row"><span class="ts-rlabel"><i class="ts-a-outline">A</i></span><input id="tsStrokeNum" class="ts-num" type="number" min="0" max="60" step="1" value="0" aria-label="Grosor del trazo"><button type="button" class="lp-step" data-ts-step="strokeWidth" data-delta="-1">−</button><input id="tsStrokeWidth" type="range" min="0" max="60" step="1" value="0" aria-label="Grosor del trazo"><button type="button" class="lp-step" data-ts-step="strokeWidth" data-delta="1">+</button></div>
            <div class="ts-row ts-border-row"><span>Color del borde</span><label class="ts-swatch small" id="tsBorderSw"><input id="tsBorderColor" type="color" value="#111111" aria-label="Color del borde"></label><select id="tsBorderStyle" aria-label="Estilo del borde"><option value="round">Rotulador vectorial</option><option value="miter">Pluma</option><option value="none">Sin trazo</option></select></div>
            <div class="ts-range-row"><span class="ts-rlabel"><i class="ts-shadow-ico"></i><b id="tsShadowState">OFF</b></span><input id="tsShadowNum" class="ts-num" type="number" min="0" max="100" step="1" value="0" aria-label="Sombra"><button type="button" class="lp-step" data-ts-step="shadow" data-delta="-5">−</button><input id="tsShadow" type="range" min="0" max="100" step="1" value="0" aria-label="Sombra"><button type="button" class="lp-step" data-ts-step="shadow" data-delta="5">+</button></div>
          </div>
          <div class="ts-pane hidden" data-tspane="bg">
            <div class="ts-row"><span>Fondo</span><button type="button" id="tsBgSwatch" class="ts-bg-swatch" title="Activar / desactivar fondo" aria-label="Fondo"></button><label class="ts-swatch small" id="tsBgColorSw"><input id="tsBgColor" type="color" value="#ffffff" aria-label="Color del fondo"></label></div>
            <div class="ts-range-row"><span class="ts-rlabel">Opac.</span><input id="tsBgOpNum" class="ts-num" type="number" min="0" max="100" step="1" value="100" aria-label="Opacidad del fondo"><button type="button" class="lp-step" data-ts-step="bgOpacity" data-delta="-5">−</button><input id="tsBgOp" type="range" min="0" max="100" step="1" value="100" aria-label="Opacidad del fondo"><button type="button" class="lp-step" data-ts-step="bgOpacity" data-delta="5">+</button></div>
            <div class="ts-range-row"><span class="ts-rlabel">↔</span><input id="tsPadXNum" class="ts-num" type="number" min="0" max="200" step="1" value="30" aria-label="Margen horizontal"><button type="button" class="lp-step" data-ts-step="padX" data-delta="-2">−</button><input id="tsPadX" type="range" min="0" max="200" step="1" value="30" aria-label="Margen horizontal"><button type="button" class="lp-step" data-ts-step="padX" data-delta="2">+</button></div>
            <div class="ts-range-row"><span class="ts-rlabel">↕</span><input id="tsPadYNum" class="ts-num" type="number" min="0" max="200" step="1" value="30" aria-label="Margen vertical"><button type="button" class="lp-step" data-ts-step="padY" data-delta="-2">−</button><input id="tsPadY" type="range" min="0" max="200" step="1" value="30" aria-label="Margen vertical"><button type="button" class="lp-step" data-ts-step="padY" data-delta="2">+</button></div>
          </div>
          <div class="ts-pane hidden" data-tspane="spacing">
            <div class="ts-range-row"><span class="ts-rlabel">VA</span><input id="tsSpacingNum" class="ts-num" type="number" min="-20" max="100" step="1" value="0" aria-label="Espaciado entre letras"><button type="button" class="lp-step" data-ts-step="spacing" data-delta="-1">−</button><input id="tsSpacing" type="range" min="-20" max="100" step="1" value="0" aria-label="Espaciado entre letras"><button type="button" class="lp-step" data-ts-step="spacing" data-delta="1">+</button></div>
            <div class="ts-range-row"><span class="ts-rlabel">A↕</span><input id="tsLineSpacingNum" class="ts-num" type="number" min="0" max="200" step="5" value="50" aria-label="Espaciado entre líneas"><button type="button" class="lp-step" data-ts-step="lineSpacing" data-delta="-5">−</button><input id="tsLineSpacing" type="range" min="0" max="200" step="5" value="50" aria-label="Espaciado entre líneas"><button type="button" class="lp-step" data-ts-step="lineSpacing" data-delta="5">+</button></div>
          </div>
          <div class="ts-pane hidden" data-tspane="order"><div id="tsOrderList" class="ts-order-list"></div></div>
          <div class="ts-pane hidden" data-tspane="delete"><p class="ts-delete-text">Borrar este texto.</p><button type="button" id="tsDeleteBtn" class="ps-pill">Eliminar</button></div>
        </div>
        <div class="ts-tabs" role="tablist" aria-label="Ajustes de texto">
          <button type="button" data-tstab="text" class="active" role="tab"><i class="ts-ico ts-ico-a">A</i><span>Texto</span></button>
          <button type="button" data-tstab="size" role="tab"><i class="ts-ico ts-ico-aa">AA</i><span>Tamaño</span></button>
          <button type="button" data-tstab="style" role="tab"><i class="ts-ico ts-ico-out">A</i><span>Estilo</span></button>
          <button type="button" data-tstab="bg" role="tab"><i class="ts-ico ts-ico-bg">A</i><span>Fondo</span></button>
          <button type="button" data-tstab="spacing" role="tab"><i class="ts-ico ts-ico-va">VA</i><span>Espaciado</span></button>
          <button type="button" data-tstab="order" role="tab"><i class="ts-ico"><svg viewBox="0 0 24 24"><path d="M8 4v16M8 20l-3-3M8 4l3 3M16 4v16M16 20l-3-3M16 4l3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></i><span>Orden</span></button>
          <button type="button" data-tstab="delete" role="tab"><i class="ts-ico"><svg><use href="#i-trash"></use></svg></i><span>Eliminar</span></button>
        </div>
      </dialog>`);
    if (!$('textAddBtn')) document.body.insertAdjacentHTML('beforeend', `<button id="textAddBtn" class="text-add-pill hidden" type="button" aria-label="Añadir texto"><span>Añadir texto</span></button>`);
    const sheet = $('textSheet');
    // Fuente: menú desplegable
    $('tsFontMenu').innerHTML = FONTS.map(([f, n]) => `<button type="button" data-font="${f}">${n}</button>`).join('');
    $('tsFontBtn').addEventListener('click', () => $('tsFontMenu').classList.toggle('hidden'));
    $('tsFontMenu').addEventListener('click', (e) => { const b = e.target.closest('[data-font]'); if (!b) return; const td = editor.layer && editor.layer.textData; if (!td) return; td.font = b.dataset.font; $('tsFontBtn').textContent = 'Fuente'; $('tsFontMenu').classList.add('hidden'); applyLive(); });
    $('tsAlignBtn').addEventListener('click', () => { const td = editor.layer && editor.layer.textData; if (!td) return; const order = ['left', 'center', 'right']; td.align = order[(order.indexOf(td.align || 'left') + 1) % order.length]; $('tsAlignBtn').textContent = td.align === 'center' ? 'Centro' : td.align === 'right' ? 'Derecha' : 'Izquierda'; applyLive(); });
    $('tsOrientBtn').addEventListener('click', () => { const td = editor.layer && editor.layer.textData; if (!td) return; td.vertical = !td.vertical; $('tsOrientBtn').textContent = td.vertical ? 'Horizontal' : 'Vertical'; applyLive(); });
    $('tsBoldBtn').addEventListener('click', () => { const td = editor.layer && editor.layer.textData; if (!td) return; td.bold = !td.bold; syncSheetValues(); applyLive(); });
    $('tsItalicBtn').addEventListener('click', () => { const td = editor.layer && editor.layer.textData; if (!td) return; td.italic = !td.italic; syncSheetValues(); applyLive(); });
    $('tsInput').addEventListener('input', (e) => { const td = editor.layer && editor.layer.textData; if (!td) return; td.text = e.target.value; applyLive(); if (editor.tab === 'order') renderOrderList(); });
    $('tsBgSwatch').addEventListener('click', () => { const td = editor.layer && editor.layer.textData; if (!td) return; td.bg = !td.bg; syncSheetValues(); applyLive(); });
    $('tsBgColor')?.addEventListener('input', (e) => { const td = editor.layer && editor.layer.textData; if (!td) return; td.bgColor = e.target.value; if (!td.bg) td.bg = true; syncSheetValues(); applyLive(); });
    $('tsDeleteBtn').addEventListener('click', () => { if (editor.layer) { K.deleteLayer && K.deleteLayer(); } closeSheet(); });
    // Cambio de pestaña
    sheet.querySelectorAll('[data-tstab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tstab)));
    // Pasos − / +
    sheet.addEventListener('click', (e) => { const st = e.target.closest('[data-ts-step]'); if (!st) return; const td = editor.layer && editor.layer.textData; if (!td) return; const k = st.dataset.tsStep; const d = +st.dataset.delta || 0; const lim = { size: [8, 400], strokeWidth: [0, 60], shadow: [0, 100], padX: [0, 200], padY: [0, 200], bgOpacity: [0, 100], spacing: [-20, 100], lineSpacing: [0, 200] }[k]; td[k] = clamp((+td[k] || 0) + d, lim[0], lim[1]); syncSheetValues(); applyLive(); });
    sheet.addEventListener('input', (e) => {
      const td = editor.layer && editor.layer.textData; if (!td) return; const t = e.target; const id = t.id;
      const numMap = { tsSize: ['size', 'tsSizeNum'], tsSizeNum: ['size', 'tsSize'], tsStrokeWidth: ['strokeWidth', 'tsStrokeNum'], tsStrokeNum: ['strokeWidth', 'tsStrokeWidth'], tsShadow: ['shadow', 'tsShadowNum'], tsShadowNum: ['shadow', 'tsShadow'], tsPadX: ['padX', 'tsPadXNum'], tsPadXNum: ['padX', 'tsPadX'], tsPadY: ['padY', 'tsPadYNum'], tsPadYNum: ['padY', 'tsPadY'], tsBgOp: ['bgOpacity', 'tsBgOpNum'], tsBgOpNum: ['bgOpacity', 'tsBgOp'], tsSpacing: ['spacing', 'tsSpacingNum'], tsSpacingNum: ['spacing', 'tsSpacing'], tsLineSpacing: ['lineSpacing', 'tsLineSpacingNum'], tsLineSpacingNum: ['lineSpacing', 'tsLineSpacing'] };
      if (numMap[id]) { const [key, other] = numMap[id]; const lim = { size: [8, 400], strokeWidth: [0, 60], shadow: [0, 100], padX: [0, 200], padY: [0, 200], bgOpacity: [0, 100], spacing: [-20, 100], lineSpacing: [0, 200] }[key]; td[key] = clamp(Number(t.value) || 0, lim[0], lim[1]); const o = $(other); if (o && document.activeElement !== o) o.value = String(Math.round(td[key])); if (key === 'shadow') $('tsShadowState').textContent = td.shadow > 0 ? 'ON' : 'OFF'; applyLive(); return; }
      if (id === 'tsColor') { td.color = t.value; $('tsColorSw').style.background = t.value; applyLive(); return; }
      if (id === 'tsStrokeColor') { td.strokeColor = t.value; $('tsStrokeColorSw').style.background = t.value; applyLive(); return; }
      if (id === 'tsBorderColor') { td.borderColor = t.value; $('tsBorderSw').style.background = t.value; applyLive(); return; }
    });
    $('tsBorderStyle').addEventListener('change', (e) => { const td = editor.layer && editor.layer.textData; if (!td) return; td.borderStyle = e.target.value; applyLive(); });
    $('textSheetOk').addEventListener('click', () => commitAndClose());
    // La hoja no debe cerrarse con Escape del navegador (non-modal): lo gestionamos aparte
    sheet.addEventListener('cancel', (e) => { e.preventDefault(); commitAndClose(); });
    // Pedir foco al textarea al abrir (en táctil abre el teclado)
    $('tsOrderList').addEventListener('click', (e) => { const b = e.target.closest('[data-order-move]'); if (!b) return; const layer = $('tsOrderList')._layer; const l = K.getLayer(b.dataset.orderId); if (!layer || !l) return; const arr = K.state.doc.layers; const dir = +b.dataset.orderMove; const idx = arr.indexOf(l); const target = idx + dir; if (target < 0 || target >= arr.length) return; const before = K.captureLayerState(); [arr[idx], arr[target]] = [arr[target], arr[idx]]; K.pushStructuralHistory(before); K.renderComposite(); K.rebuildLayerList(); K.updateLayerThumbnails(); K.markDirty(); renderOrderList(); try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'structure' } })); } catch (err) {} });
  }

  function setTab(tab) {
    editor.tab = tab;
    const sheet = $('textSheet'); if (!sheet) return;
    sheet.querySelectorAll('[data-tstab]').forEach((b) => b.classList.toggle('active', b.dataset.tstab === tab));
    sheet.querySelectorAll('.ts-pane').forEach((p) => p.classList.toggle('hidden', p.dataset.tspane !== tab));
    $('tsFontMenu')?.classList.add('hidden');
    if (tab === 'order') renderOrderList();
    const titles = { text: 'Texto', size: 'Tamaño', style: 'Estilo', bg: 'Fondo', spacing: 'Espaciado', order: 'Orden', delete: 'Eliminar' };
    const h = $('textSheetTitle'); if (h) h.textContent = titles[tab] || 'Texto';
    sheet.classList.toggle('tab-text', tab === 'text');
  }
  function renderOrderList() {
    const list = $('tsOrderList'); if (!list || !K.state.doc) return;
    const layer = editor.layer;
    const texts = K.state.doc.layers.map((l, i) => ({ l, i })).filter((x) => x.l.type === 'text');
    list.innerHTML = '';
    if (!texts.length) { list.innerHTML = '<p class="ts-empty">No hay capas de texto.</p>'; return; }
    texts.slice().reverse().forEach(({ l, i }) => {
      const row = document.createElement('div'); row.className = 'ts-order-row' + (layer && l.id === layer.id ? ' active' : '');
      const nm = document.createElement('span'); nm.className = 'ts-order-name'; nm.textContent = `${i + 1}: ${String(l.textData && l.textData.text || 'Texto').split('\n')[0]}`;
      const up = document.createElement('button'); up.type = 'button'; up.className = 'ts-order-btn'; up.dataset.orderMove = '1'; up.dataset.orderId = l.id; up.title = 'Subir'; up.innerHTML = '<svg><use href="#i-up"></use></svg>';
      const dn = document.createElement('button'); dn.type = 'button'; dn.className = 'ts-order-btn'; dn.dataset.orderMove = '-1'; dn.dataset.orderId = l.id; dn.title = 'Bajar'; dn.innerHTML = '<svg><use href="#i-down"></use></svg>';
      row.append(nm, up, dn); list.appendChild(row);
    });
    list._layer = layer;
  }
  function syncSheetValues() {
    const sheet = $('textSheet'); if (!sheet || !editor.sheetOpen) return;
    const layer = editor.layer; if (!layer || !layer.textData) return;
    const td = layer.textData;
    const set = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = v; };
    set('tsInput', td.text || '');
    set('tsSize', td.size); set('tsSizeNum', td.size);
    set('tsStrokeWidth', td.strokeWidth || 0); set('tsStrokeNum', td.strokeWidth || 0);
    set('tsShadow', td.shadow || 0); set('tsShadowNum', td.shadow || 0);
    set('tsPadX', td.padX == null ? 30 : td.padX); set('tsPadXNum', td.padX == null ? 30 : td.padX);
    set('tsPadY', td.padY == null ? 30 : td.padY); set('tsPadYNum', td.padY == null ? 30 : td.padY);
    set('tsBgOp', td.bgOpacity == null ? 100 : td.bgOpacity); set('tsBgOpNum', td.bgOpacity == null ? 100 : td.bgOpacity);
    $('tsBgColor').value = /^#[0-9a-f]{6}$/i.test(td.bgColor || '') ? td.bgColor : '#ffffff'; $('tsBgColorSw').style.background = td.bgColor || '#ffffff';
    set('tsSpacing', td.spacing || 0); set('tsSpacingNum', td.spacing || 0);
    set('tsLineSpacing', td.lineSpacing == null ? 50 : td.lineSpacing); set('tsLineSpacingNum', td.lineSpacing == null ? 50 : td.lineSpacing);
    $('tsColor').value = /^#[0-9a-f]{6}$/i.test(td.color || '') ? td.color : '#e03131'; $('tsColorSw').style.background = td.color || '#e03131';
    $('tsStrokeColor').value = /^#[0-9a-f]{6}$/i.test(td.strokeColor || '') ? td.strokeColor : '#ffffff'; $('tsStrokeColorSw').style.background = td.strokeColor || '#ffffff';
    $('tsBorderColor').value = /^#[0-9a-f]{6}$/i.test(td.borderColor || '') ? td.borderColor : '#111111'; $('tsBorderSw').style.background = td.borderColor || '#111111';
    $('tsBorderStyle').value = td.borderStyle || 'round';
    $('tsShadowState').textContent = (td.shadow || 0) > 0 ? 'ON' : 'OFF';
    $('tsAlignBtn').textContent = td.align === 'center' ? 'Centro' : td.align === 'right' ? 'Derecha' : 'Izquierda';
    $('tsOrientBtn').textContent = td.vertical ? 'Horizontal' : 'Vertical';
    const bb = $('tsBoldBtn'), ib = $('tsItalicBtn');
    if (bb) { bb.classList.toggle('active', td.bold !== false); bb.setAttribute('aria-pressed', td.bold !== false ? 'true' : 'false'); }
    if (ib) { ib.classList.toggle('active', td.italic !== false); ib.setAttribute('aria-pressed', td.italic !== false ? 'true' : 'false'); }
    const bgSw = $('tsBgSwatch'); if (bgSw) { bgSw.classList.toggle('on', !!td.bg); bgSw.style.background = td.bg ? (td.bgColor || '#ffffff') : ''; }
    sheet.classList.toggle('tab-text', editor.tab === 'text');
  }
  function applyLive() {
    const layer = editor.layer; if (!layer || !layer.textData) return;
    renderTextLayer(layer);
    try { K.renderComposite(); } catch (e) {}
    try { K.updateActiveLayerThumb && K.updateActiveLayerThumb(); } catch (e) {}
    try { K.markDirty && K.markDirty(); } catch (e) {}
    refreshOverlay();
    if (editor.sheetOpen && editor.tab === 'order') renderOrderList();
  }
  function findTextHit(pt) {
    const doc = K.state.doc; if (!doc) return null;
    for (let i = doc.layers.length - 1; i >= 0; i--) {
      const l = doc.layers[i]; if (l.type !== 'text' || !l.textData || !String(l.textData.text || '').trim() || l.visible === false) continue;
      const td = l.textData; const m = textMetrics(td); const a = -(td.angle || 0) * Math.PI / 180;
      const dx = pt.x - (td.x || 0), dy = pt.y - (td.y || 0); const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= m.boxW / 2 + 6 && Math.abs(ly) <= m.boxH / 2 + 6) return l;
    }
    return null;
  }
  function hideAddTextButton() {
    const b = $('textAddBtn'); if (b) b.classList.add('hidden');
    editor.pendingAt = null;
  }
  function showAddTextButton(pt, e) {
    if (!K.state.doc) return;
    const btn = $('textAddBtn'); if (!btn) return;
    let cx, cy;
    if (e && typeof e.clientX === 'number' && typeof e.clientY === 'number') { cx = e.clientX; cy = e.clientY; }
    else {
      const v = viewEl(); if (!v) return;
      const r = v.getBoundingClientRect(), d = K.state.doc;
      cx = r.left + (pt.x / Math.max(1, d.width)) * r.width;
      cy = r.top + (pt.y / Math.max(1, d.height)) * r.height;
    }
    editor.pendingAt = pt;
    const bw = 124, bh = 40;
    const left = clamp(cx - bw / 2, 8, Math.max(8, window.innerWidth - bw - 8));
    const top = clamp(cy - bh - 18, 8, Math.max(8, window.innerHeight - bh - 8));
    btn.style.left = Math.round(left) + 'px';
    btn.style.top = Math.round(top) + 'px';
    btn.style.setProperty('--arrow-x', Math.round(clamp(cx - left, 16, bw - 16)) + 'px');
    btn.classList.remove('hidden');
  }
  function createAndOpenTextAt(pt) {
    const doc = K.state.doc; if (!doc) return;
    const active = K.activeLayer();
    const ref = active || doc.layers[doc.layers.length - 1];
    if (ref && ref.locked) { K.showToast('La capa está bloqueada'); return; }
    if (ref && !ref.visible) { K.showToast('La capa activa está oculta.'); return; }
    if (ref && (ref.type === 'folder' || ref.type === '3d' || ref.type === 'adjust')) { K.showToast('Selecciona una capa de dibujo'); return; }
    // Crear capa de texto nueva sobre la capa activa
    const before = K.captureLayerState();
    const layer = K.makeLayer('Texto');
    layer.type = 'text';
    layer.textData = Object.assign({}, TEXT_DEFAULTS, { x: pt.x, y: pt.y, color: K.state.color || '#e03131' });
    if (active && active.folder) layer.folder = active.folder; // dentro de la carpeta activa
    const idx = doc.layers.indexOf(active);
    doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, layer);
    doc.activeLayerId = layer.id;
    if (K.normalizeFolders) K.normalizeFolders(doc);
    K.pushStructuralHistory(before);
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'structure' } })); } catch (e) {}
    openEditor(layer, before);
  }
  function openEditorAt(pt) {
    const doc = K.state.doc; if (!doc) return;
    hideAddTextButton();
    const hit = findTextHit(pt);
    if (hit) { openEditor(hit); return; }
    createAndOpenTextAt(pt);
  }
  function handleTextRequest(pt, e) {
    if (!K.state.doc) return;
    const hit = findTextHit(pt);
    if (hit) { hideAddTextButton(); if (editor.sheetOpen && editor.layer !== hit) commitAndClose(true); openEditor(hit); return; }
    if (editor.sheetOpen) commitAndClose(true);
    showAddTextButton(pt, e);
  }
  function openEditor(layer, beforeState) {
    if (!layer || layer.type !== 'text') return;
    ensureSheet();
    // Si ya había otra edición abierta, confirmarla primero
    if (editor.sheetOpen && editor.layer && editor.layer !== layer) commitAndClose(true);
    editor.layer = layer; editor.beforeCanvas = K.copyCanvas(layer.canvas); editor.beforeState = beforeState || null; editor.sheetOpen = true;
    if (!layer.textData) layer.textData = Object.assign({}, TEXT_DEFAULTS);
    if (K.state.doc.activeLayerId !== layer.id) { K.state.doc.activeLayerId = layer.id; K.rebuildLayerList(); K.updateLayerProperties(); }
    const sheet = $('textSheet'); if (sheet && !sheet.open) sheet.show();
    setTab(editor.tab || 'text');
    syncSheetValues();
    refreshOverlay();
    setTimeout(() => { try { const inp = $('tsInput'); if (inp && editor.tab === 'text') { inp.focus({ preventScroll: true }); const v = inp.value; inp.setSelectionRange(v.length, v.length); } } catch (e) {} }, 60);
  }
  function commitAndClose(silent) {
    const layer = editor.layer; const sheet = $('textSheet');
    editor.sheetOpen = false;
    if (sheet && sheet.open) sheet.close();
    if (layer) {
      const td = layer.textData || {};
      if (!String(td.text || '').trim()) {
        // Texto vacío: quitar la capa recién creada
        const doc = K.state.doc; const idx = doc.layers.indexOf(layer);
        if (idx >= 0) {
          const before = K.captureLayerState();
          doc.layers.splice(idx, 1);
          if (doc.layers.length) doc.activeLayerId = doc.layers[Math.min(idx, doc.layers.length - 1)].id;
          K.pushStructuralHistory(before);
          K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
          try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'structure' } })); } catch (e) {}
        }
      } else {
        if (editor.beforeState) { try { K.pushStructuralHistory(editor.beforeState); } catch (e) {} editor.beforeState = null; }
        try { if (editor.beforeCanvas) K.pushPixelHistory(layer, editor.beforeCanvas, 0, 0, K.state.doc.width, K.state.doc.height); } catch (e) {}
        K.rebuildLayerList && K.rebuildLayerList();
        K.updateLayerThumbnails && K.updateLayerThumbnails();
        K.updateLayerProperties && K.updateLayerProperties();
        K.markDirty && K.markDirty();
        try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'structure' } })); } catch (e) {}
        if (!silent) K.showToast('Texto aplicado');
      }
    }
    editor.layer = null; editor.beforeCanvas = null; editor.drag = null;
    hideAddTextButton();
    refreshOverlay();
  }

  function rerenderAll() {
    if (!K.state.doc) return;
    let any = false;
    K.state.doc.layers.forEach((l) => { if (l && l.type === 'text' && l.textData) { try { renderTextLayer(l); any = true; } catch (e) {} } });
    if (any) { try { K.renderComposite(); } catch (e) {} }
  }

  function init() {
    ensureSheet();
    K.hooks.openTextDialog = (pt, ev) => handleTextRequest(pt || { x: (K.state.doc.width || 512) / 2, y: (K.state.doc.height || 512) / 2 }, ev);
    $('textAddBtn')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); const p = editor.pendingAt; hideAddTextButton(); if (p) createAndOpenTextAt({ x: p.x, y: p.y }); });
    const v = viewEl();
    if (v) v.addEventListener('pointerdown', onTextDown, true);
    // Salir de la herramienta Texto confirma la edición en curso
    document.addEventListener('krea:tool', (e) => { const t = e.detail && e.detail.tool; if (t !== 'text') hideAddTextButton(); if (t !== 'text' && editor.sheetOpen) commitAndClose(true); setTimeout(refreshOverlay, 0); });
    window.addEventListener('resize', hideAddTextButton);
    window.addEventListener('scroll', hideAddTextButton, true);
    document.addEventListener('krea:render', () => { if (K.state.tool === 'text') refreshOverlay(); });
    document.addEventListener('krea:layerprops', () => { if (K.state.tool === 'text') { if (editor.sheetOpen && editor.layer && !K.getLayer(editor.layer.id)) { editor.sheetOpen = false; const s = $('textSheet'); if (s && s.open) s.close(); editor.layer = null; } refreshOverlay(); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editor.sheetOpen && e.target && e.target.id === 'tsInput') { e.preventDefault(); commitAndClose(); } });
    try { window.__kreaTextDraw = drawOverlay; } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

  window.KreaText = { renderTextLayer, rerenderAll, drawOverlay, openEditorAt, openEditor, commitAndClose, _editor: () => editor };
})();
