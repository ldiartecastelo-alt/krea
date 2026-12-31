(() => {
  'use strict';
  const K = window.Krea;
  if (!K) { console.error('Krea no está disponible'); return; }
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // =========================================================================
  // Utilidades compartidas
  // =========================================================================
  const SAVE_MIME_BY_EXT = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.psd': 'image/vnd.adobe.photoshop', '.gif': 'image/gif', '.svg': 'image/svg+xml',
    '.json': 'application/json', '.ipv': 'application/json', '.zip': 'application/zip',
    '.webm': 'video/webm', '.mp4': 'video/mp4', '.txt': 'text/plain'
  };
  // Guardar archivo: en PC (Chromium/Edge y app de escritorio) abre el diálogo nativo
  // para elegir carpeta y nombre. En móvil/navegadores sin File System Access usa la descarga.
  async function downloadBlob(blob, filename, options) {
    const name = String(filename || 'krea');
    const opts = options || {};
    const supportsPicker = opts.picker !== false && typeof window.showSaveFilePicker === 'function'
      && !window.KreaAndroid && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (supportsPicker) {
      try {
        const extMatch = name.match(/\.[a-z0-9]+$/i);
        const ext = extMatch ? extMatch[0].toLowerCase() : '';
        const rawMime = String(blob && blob.type || '').split(';')[0].trim().toLowerCase();
        const mime = rawMime || SAVE_MIME_BY_EXT[ext] || 'application/octet-stream';
        const accept = { [mime]: [ext || '.bin'] };
        const handle = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: 'Archivo ' + (ext || name), accept }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return true;
      } catch (err) {
        if (err && (err.name === 'AbortError' || err.code === 20)) return false; // el usuario canceló
        // Sin permiso/activación o navegador que bloquea el diálogo: descarga normal.
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  }

  function canvasToBlob(canvas, type = 'image/png', quality) {
    return new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error('toBlob')), type, quality));
  }

  function dataURLToBlob(dataURL) {
    const parts = String(dataURL).split(',');
    const mime = (parts[0].match(/:(.*?);/) || [null, 'image/png'])[1];
    const bin = atob(parts[1] || '');
    const len = bin.length;
    const arr = new Uint8Array(len);
    for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function safeName(name, fallback = 'krea') {
    return (String(name || fallback).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)) || fallback;
  }

  // =========================================================================
  // Ajustes de vista + auxiliares (cuadrícula, reglas, onion skin)
  // =========================================================================
  const viewDefaults = { grid: false, gridSize: 64, gridColor: '#1f2328', gridColor2: '#1f2328', gridSub: 2, gridPosX: 0, gridPosY: 0, gridShow2: true, reference: false, zoomSmooth: true, floatingPanels: true, manga: false, docked: false };
  let viewState = { ...viewDefaults };
  try { Object.assign(viewState, JSON.parse(localStorage.getItem('krea:view') || '{}')); } catch (e) {}
  function saveView() { try { localStorage.setItem('krea:view', JSON.stringify(viewState)); } catch (e) {} }

  function hexToRgba(hex, a) {
    try { const [r, g, b] = K.hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; } catch (e) { return `rgba(16,185,129,${a})`; }
  }

  function applyViewSettings() {
    if (!K.el.stage) return;
    [K.el.view, K.el.overlay, $('gridCanvas')].forEach((c) => {
      if (c) c.style.imageRendering = viewState.zoomSmooth ? 'auto' : 'pixelated';
    });
    const ws = K.el.workspace;
    if (ws) {
      ws.classList.toggle('floating-off', !viewState.floatingPanels);
      ws.classList.toggle('panels-docked', !!viewState.docked);
    }
    const sb = $('sidebarPanel');
    if (sb) sb.classList.toggle('docked', !!viewState.docked);
    const refWin = $('referenceWindow');
    if (refWin) refWin.classList.toggle('open', !!viewState.reference);
    const vm = $('viewMenu');
    if (vm) {
      const set = (id, prop, val) => { const el = $(id); if (el) el[prop] = val; };
      set('vmGrid', 'checked', !!viewState.grid);
      set('vmRef', 'checked', !!viewState.reference);
      set('vmFloat', 'checked', !!viewState.floatingPanels);
      set('vmDocked', 'checked', !!viewState.docked);
      set('vmManga', 'checked', !!viewState.manga);
      set('vmZoom', 'value', viewState.zoomSmooth ? 'smooth' : 'crisp');
      const zseg = $('vmZoomSeg'); if (zseg) zseg.querySelectorAll('button[data-value]').forEach((b) => b.classList.toggle('active', (b.dataset.value === 'smooth') === !!viewState.zoomSmooth));
    }
    saveView();
    drawAux();
  }

  // Caché de la capa auxiliar estática (cuadrícula + regla + manuscrito): solo se
  // redibuja cuando cambia algún ajuste, no en cada trazo/movimiento del lápiz.
  let auxStaticKey = '';
  let auxStaticRaf = 0;
  function drawAux() {
    const doc = K.state.doc;
    const gc = $('gridCanvas');
    if (!doc || !gc) return;
    const key = JSON.stringify([
      doc.id, doc.width, doc.height, viewState.grid, viewState.gridSize, viewState.gridSub, viewState.gridPosX, viewState.gridPosY,
      viewState.gridShow2, viewState.gridColor, viewState.gridColor2, K.state.ruler || null, !!K.state.mangaEnabled, K.state.mangaSettings || null
    ]);
    const sizeOk = gc.width === doc.width && gc.height === doc.height;
    const needStatic = key !== auxStaticKey || !sizeOk;
    if (needStatic) {
      auxStaticKey = key;
      if (!sizeOk) { gc.width = doc.width; gc.height = doc.height; }
      const ctx = gc.getContext('2d');
      ctx.clearRect(0, 0, gc.width, gc.height);
      const s = Math.max(1, doc.width / 1400);

    if (viewState.grid) {
      const gs = Math.max(1, +viewState.gridSize || 16);
      const sub = Math.max(1, Math.min(20, Math.round(+viewState.gridSub || 2)));
      const px = Math.round(+viewState.gridPosX || 0), py = Math.round(+viewState.gridPosY || 0);
      const c1 = viewState.gridColor || '#1f2328', c2 = viewState.gridColor2 || c1;
      ctx.save();
      ctx.lineWidth = s;
      // Líneas principales (Intervalo de cuadrícula 1)
      ctx.strokeStyle = hexToRgba(c1, 0.85);
      ctx.beginPath();
      const startX = ((px % gs) + gs) % gs, startY = ((py % gs) + gs) % gs;
      for (let x = startX; x < doc.width; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, doc.height); }
      for (let y = startY; y < doc.height; y += gs) { ctx.moveTo(0, y); ctx.lineTo(doc.width, y); }
      ctx.stroke();
      // Líneas secundarias (Intervalo de cuadrícula 2: subdivisiones por celda)
      if (sub > 1 && viewState.gridShow2 !== false) {
        const step2 = gs / sub;
        ctx.strokeStyle = hexToRgba(c2, 0.5);
        ctx.lineWidth = Math.max(0.6, s * 0.7);
        ctx.beginPath();
        for (let x = startX; x < doc.width; x += gs) for (let k = 1; k < sub; k++) { const xx = x + k * step2; if (xx < doc.width) { ctx.moveTo(xx, 0); ctx.lineTo(xx, doc.height); } }
        for (let y = startY; y < doc.height; y += gs) for (let k = 1; k < sub; k++) { const yy = y + k * step2; if (yy < doc.height) { ctx.moveTo(0, yy); ctx.lineTo(doc.width, yy); } }
        ctx.stroke();
      }
      ctx.restore();
    }

    const r = K.state.ruler || {};
    const mode = r.mode || 'none';
    const symModes = ['mirror-x', 'mirror-y', 'mirror-xy', 'multiaxis', 'kaleidoscope', 'radial', 'array', 'perspective', 'isometric'];
    if (mode && mode !== 'none') {
      const w = doc.width, h = doc.height;
      const ocx = w / 2 + ((Number(r.offsetX) || 0) / 100) * (w / 2);
      const ocy = h / 2 + ((Number(r.offsetY) || 0) / 100) * (h / 2);
      const cx = ocx, cy = ocy;
      const diag = Math.hypot(w, h);
      const stroke = hexToRgba(symModes.includes(mode) ? (r.symColor || '#3b82f6') : (r.color || '#ef4444'), 0.82);
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1, s * 1.35);
      ctx.setLineDash([8 * s, 6 * s]);
      ctx.beginPath();
      if (mode === 'line') {
        const ang = ((r.angle || 0) * Math.PI) / 180;
        const dx = Math.cos(ang) * diag, dy = Math.sin(ang) * diag;
        ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy);
      } else if (mode === 'circle') {
        ctx.arc(cx, cy, Math.min(w, h) * 0.42, 0, Math.PI * 2);
      } else if (mode === 'ellipse') {
        ctx.ellipse(cx, cy, w * 0.42, h * 0.42, 0, 0, Math.PI * 2);
      } else if (mode === 'radial') {
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * diag, cy + Math.sin(a) * diag); }
      } else if (mode === 'mirror-x') {
        ctx.moveTo(cx, 0); ctx.lineTo(cx, h);
      } else if (mode === 'mirror-y') {
        ctx.moveTo(0, cy); ctx.lineTo(w, cy);
      } else if (mode === 'mirror-xy') {
        ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.moveTo(0, cy); ctx.lineTo(w, cy);
      } else if (mode === 'multiaxis') {
        ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.moveTo(0, cy); ctx.lineTo(w, cy);
        for (let i = 0; i < 4; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * diag, cy + Math.sin(a) * diag); }
      } else if (mode === 'kaleidoscope') {
        const n = Math.max(2, Math.round(r.segments || 6));
        for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * diag, cy + Math.sin(a) * diag); }
        ctx.moveTo(cx + Math.min(w, h) * 0.42, cy);
        ctx.arc(cx, cy, Math.min(w, h) * 0.42, 0, Math.PI * 2);
      } else if (mode === 'array') {
        const n = Math.max(2, Math.round(r.count || 2));
        for (let i = 1; i < n; i++) { ctx.moveTo(i * w / n, 0); ctx.lineTo(i * w / n, h); ctx.moveTo(0, i * h / n); ctx.lineTo(w, i * h / n); }
      } else if (mode === 'perspective') {
        const hy = h * 0.42 + (ocy - h / 2);
        ctx.moveTo(0, hy); ctx.lineTo(w, hy);
        for (let i = -4; i <= 4; i++) { ctx.moveTo(cx, hy); ctx.lineTo(cx + (i * w) / 4, h); }
      } else if (mode === 'isometric') {
        const step = Math.max(24, Math.round(Math.min(w, h) / 14));
        ctx.setLineDash([5 * s, 5 * s]);
        ctx.moveTo(0, cy); ctx.lineTo(w, cy);
        const dx = step, dy = step * 0.577;
        for (let x = -h; x < w + h; x += dx * 2) {
          ctx.moveTo(x, 0); ctx.lineTo(x + Math.ceil(h / dy) * dx, h);
          ctx.moveTo(x, 0); ctx.lineTo(x - Math.ceil(h / dy) * dx, h);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Manuscrito de manga: página, sangrado y marco interior (config mm / dpi)
    if (K.state.mangaEnabled) {
      const cfg = Object.assign({ colorMode: 'color', custom: false, unit: 'mm', width: 46.45, height: 46.45, bleed: 3, innerW: 32.35, innerH: 32.35, innerX: 0, innerY: 0, dpi: 350, frameColor: '#3b2fc9' }, K.state.mangaSettings || {});
      const w = doc.width, h = doc.height;
      const bw = Math.max(1, +cfg.width || 46.45), bh = Math.max(1, +cfg.height || 46.45);
      const pxPerMmX = w / bw, pxPerMmY = h / bh;
      const frame = cfg.colorMode === 'color' ? (cfg.frameColor || '#3b2fc9') : '#2a2d31';
      const sc = s;
      ctx.save();
      // Línea de sangrado (marco exterior)
      const bleedPxX = (+cfg.bleed || 0) * pxPerMmX, bleedPxY = (+cfg.bleed || 0) * pxPerMmY;
      if (bleedPxX > 0 || bleedPxY > 0) {
        ctx.strokeStyle = hexToRgba(frame, 0.85); ctx.lineWidth = Math.max(1, sc * 1.1);
        ctx.strokeRect(bleedPxX, bleedPxY, Math.max(1, w - bleedPxX * 2), Math.max(1, h - bleedPxY * 2));
      }
      // Marco interior (con desplazamiento)
      const iw = Math.max(0, (+cfg.innerW || 0)) * pxPerMmX, ih = Math.max(0, (+cfg.innerH || 0)) * pxPerMmY;
      if (iw > 0 && ih > 0) {
        const ix = (w - iw) / 2 + (+cfg.innerX || 0) * pxPerMmX, iy = (h - ih) / 2 + (+cfg.innerY || 0) * pxPerMmY;
        ctx.strokeStyle = hexToRgba(frame, 0.9); ctx.lineWidth = Math.max(1, sc * 1.25);
        ctx.strokeRect(ix, iy, iw, ih);
        // Guías centrales y zona segura interior suaves
        ctx.strokeStyle = hexToRgba(frame, 0.35); ctx.lineWidth = Math.max(1, sc); ctx.setLineDash([6 * sc, 5 * sc]);
        ctx.beginPath(); ctx.moveTo(ix + iw / 2, iy); ctx.lineTo(ix + iw / 2, iy + ih); ctx.moveTo(ix, iy + ih / 2); ctx.lineTo(ix + iw, iy + ih / 2); ctx.stroke(); ctx.setLineDash([]);
        if (cfg.showSafe !== false) {
          const pad = Math.min(iw, ih) * 0.06;
          ctx.strokeStyle = hexToRgba(frame, 0.28); ctx.setLineDash([4 * sc, 4 * sc]);
          ctx.strokeRect(ix + pad, iy + pad, Math.max(1, iw - pad * 2), Math.max(1, ih - pad * 2)); ctx.setLineDash([]);
        }
      }
      ctx.restore();
    }
    } // fin de la capa auxiliar estática cacheada

    const onion = window.KreaIO && typeof window.KreaIO.drawOnion === 'function' ? window.KreaIO.drawOnion : null;
    if (onion) { try { onion(); } catch (e) {} }
    if (window.KreaTransform && typeof window.KreaTransform.draw === 'function') { try { window.KreaTransform.draw(); } catch (e) {} }
    if (window.KreaSpecial && typeof window.KreaSpecial.draw === 'function') { try { window.KreaSpecial.draw(); } catch (e) {} }
    if (window.Krea3D && typeof window.Krea3D.drawOverlay === 'function') { try { window.Krea3D.drawOverlay(); } catch (e) {} }
    if (window.KreaText && typeof window.KreaText.drawOverlay === 'function') { try { window.KreaText.drawOverlay(); } catch (e) {} }
  }

  // =========================================================================
  // Construcción de interfaz adicional
  // =========================================================================
  function buildFeatureUI() {
    const ws = K.el.workspace;
    ws.insertAdjacentHTML('beforeend', `
      <div id="viewMenu" class="popup-panel popup-top-right view-menu vm-pop" role="dialog" aria-label="Menú de vista">
        <div class="popup-head vm-head"><span>Vista</span><button class="popup-close" type="button" data-popup-close aria-label="Cerrar">×</button></div>
        <div class="vm-body">
          <label class="vm-toggle-row"><span>Ventana de referencia</span><span class="vm-switch"><input id="vmRef" type="checkbox"><i></i></span></label>
          <label class="vm-toggle-row"><span>Cuadrícula</span><span class="vm-switch"><input id="vmGrid" type="checkbox"><i></i></span></label>
          <button id="vmGridOpenBtn" type="button" class="vm-pill">Configuración de cuadrícula</button>
          <label class="vm-toggle-row"><span>Manuscrito de manga</span><span class="vm-switch"><input id="vmManga" type="checkbox"><i></i></span></label>
          <button id="vmMangaCfgBtn" type="button" class="vm-pill">Configuración del manuscrito de manga</button>
          <div class="vm-label">Mostrar al hacer zoom</div>
          <div id="vmZoomSeg" class="vm-seg" role="group" aria-label="Mostrar al hacer zoom">
            <button type="button" data-value="smooth">Suave</button><button type="button" data-value="crisp">Pixelado</button>
          </div>
          <div class="vm-label">Rotación de la vista</div>
          <div class="vm-rot-row">
            <button id="vmRotMinus" class="vm-step" type="button" aria-label="Girar 15° a la izquierda">−</button>
            <input id="vmRot" type="range" min="-180" max="180" step="1" value="0" aria-label="Rotación de la vista">
            <button id="vmRotPlus" class="vm-step" type="button" aria-label="Girar 15° a la derecha">+</button>
            <output id="vmRotVal">0°</output>
          </div>
          <button id="vmResetViewBtn" type="button" class="vm-pill">Restablecer vista</button>
          <p class="vm-hint">Pellizca con dos dedos para ampliar hasta el píxel y girar. En PC: rueda para zoom y Mayús + rueda para girar.</p>
          <div class="vm-more">
            <div class="vm-sep"></div>
            <label class="vm-toggle-row"><span>Paneles flotantes</span><span class="vm-switch"><input id="vmFloat" type="checkbox"><i></i></span></label>
            <label class="vm-toggle-row"><span>Paneles acoplados (tablet / PC)</span><span class="vm-switch"><input id="vmDocked" type="checkbox"><i></i></span></label>
            <button id="vmFullscreenBtn" type="button" class="vm-pill vm-fullscreen-pill">Pantalla completa</button>
            <select id="vmZoom" hidden aria-hidden="true"><option value="smooth">Suave</option><option value="crisp">Pixelado</option></select>
          </div>
        </div>
      </div>

      <div id="selectionMenu" class="popup-panel popup-top-right selection-menu" role="dialog" aria-label="Área de selección">
        <div class="popup-head"><span>Área de selección</span><button class="popup-close" type="button" data-popup-close aria-label="Cerrar">×</button></div>
        <div class="menu-grid">
          <button type="button" class="menu-btn" data-sel="deselect">Eliminar área de selección</button>
          <button type="button" class="menu-btn" data-sel="invert">Invertir área de selección</button>
          <button type="button" class="menu-btn" data-sel="clear">Despejar capas</button>
          <button type="button" class="menu-btn" data-sel="opacity">Seleccionar opacidad</button>
          <button type="button" class="menu-btn" data-sel="color">Gama de colores</button>
          <button type="button" class="menu-btn" data-sel="expand">Ampliar +4 px</button>
          <button type="button" class="menu-btn" data-sel="contract">Contraer −4 px</button>
          <button type="button" class="menu-btn" data-sel="cut">Cortar</button>
          <button type="button" class="menu-btn" data-sel="copy">Copiar</button>
          <button type="button" class="menu-btn" data-sel="paste">Pegar</button>
        </div>
        <p class="hint">Usa la varita, el lazo o el marco para crear selecciones. Copiar sin selección copia la capa activa completa (Ctrl+C / Ctrl+V / Ctrl+X).</p>
      </div>

      <div id="stabilizerPanel" class="popup-panel popup-top-right wide stab-pop" role="dialog" aria-label="Estabilizador">
        <div class="popup-head stab-head"><span>Estabilizador</span><button class="popup-close" type="button" data-popup-close aria-label="Cerrar">×</button></div>
        <div class="stab-card">
          <label class="stab-toggle-row"><span>Aplicar al pincel actual</span><span class="vm-switch"><input id="stabApplyBtn" type="checkbox"><i></i></span></label>
          <div class="stab-label">Método</div>
          <div class="segmented stab-seg" id="stabModeSeg" role="group" aria-label="Método del estabilizador">
            <button type="button" data-value="realtime">Tiempo real</button><button type="button" data-value="later">Más tarde</button>
          </div>
          <div class="stab-field" id="stabOldRow" hidden><div class="stab-field-head"><span>Estabilizador</span><output id="stabStrengthVal">30</output></div>
            <div class="stab-step-row"><button id="stabMinus" class="stab-step" type="button" aria-label="Reducir">−</button><input id="stabStrength" type="range" min="0" max="100" value="30" aria-label="Estabilizador"><button id="stabPlus" class="stab-step" type="button" aria-label="Aumentar">+</button></div>
          </div>
          <div class="stab-field" id="stabConstRow"><div class="stab-field-head"><span>Constante</span><output id="stabConstVal">10</output></div>
            <div class="stab-step-row"><button id="stabConstMinus" class="stab-step" type="button" aria-label="Reducir constante">−</button><input id="stabConst" type="range" min="0" max="100" value="10" aria-label="Constante"><button id="stabConstPlus" class="stab-step" type="button" aria-label="Aumentar constante">+</button></div>
          </div>
          <div class="stab-field" id="stabFastRow"><div class="stab-field-head"><span>Trazos rápidos</span><output id="stabFastVal">30</output></div>
            <div class="stab-step-row"><button id="stabFastMinus" class="stab-step" type="button" aria-label="Reducir trazos rápidos">−</button><input id="stabFast" type="range" min="0" max="100" value="30" aria-label="Trazos rápidos"><button id="stabFastPlus" class="stab-step" type="button" aria-label="Aumentar trazos rápidos">+</button></div>
          </div>
          <label class="stab-toggle-row"><span>Usar el estabilizador anterior</span><span class="vm-switch"><input id="stabUseOld" type="checkbox"><i></i></span></label>
        </div>
        <div class="stab-section-title">Desvanecer</div>
        <div class="stab-card" id="stabFadeCard">
          <label class="stab-toggle-row"><span>Aplicar al pincel actual</span><span class="vm-switch"><input id="fadeApplyBtn" type="checkbox"><i></i></span></label>
          <label class="stab-toggle-row"><span>Forzar atenuación</span><span class="vm-switch"><input id="stabFadeForce" type="checkbox" checked><i></i></span></label>
          <div class="stab-field stab-fade-dim"><div class="stab-field-head"><span>Longitud de inicio</span><output id="stabFadeInPctVal">0%</output></div>
            <div class="stab-step-row"><button type="button" class="stab-step" data-stab-fade="stabFadeInPct" data-delta="-5" aria-label="Reducir longitud de inicio">−</button><input id="stabFadeInPct" type="range" min="0" max="100" value="0" aria-label="Longitud de inicio"><button type="button" class="stab-step" data-stab-fade="stabFadeInPct" data-delta="5" aria-label="Aumentar longitud de inicio">+</button></div>
          </div>
          <div class="stab-field stab-fade-dim"><div class="stab-field-head"><span>Longitud del final</span><output id="stabFadeOutPctVal">0%</output></div>
            <div class="stab-step-row"><button type="button" class="stab-step" data-stab-fade="stabFadeOutPct" data-delta="-5" aria-label="Reducir longitud del final">−</button><input id="stabFadeOutPct" type="range" min="0" max="100" value="0" aria-label="Longitud del final"><button type="button" class="stab-step" data-stab-fade="stabFadeOutPct" data-delta="5" aria-label="Aumentar longitud del final">+</button></div>
          </div>
          <div class="stab-label stab-fade-dim">Forma del desvanecido</div>
          <div class="stab-shape-seg stab-fade-dim" id="stabFadeShapeSeg" role="group" aria-label="Forma del desvanecido">
            <button type="button" data-fadeshape="linear" class="active" title="Lineal" aria-label="Lineal"><svg viewBox="0 0 64 26"><path d="M4 5h14c16 0 28 16 42 16H4Z" fill="currentColor"/></svg></button>
            <button type="button" data-fadeshape="suave" title="Suave" aria-label="Suave"><svg viewBox="0 0 64 26"><path d="M4 5h8c22 0 34 16 48 16H4Z" fill="currentColor"/></svg></button>
            <button type="button" data-fadeshape="curva" title="Curva" aria-label="Curva"><svg viewBox="0 0 64 26"><path d="M4 5h4c28 0 38 16 52 16H4Z" fill="currentColor"/></svg></button>
          </div>
          <select id="stabFadeShape" hidden aria-hidden="true"><option value="linear">Lineal</option><option value="suave">Suave</option><option value="curva">Curva</option></select>
        </div>
      </div>

      <div id="shapeMenu" class="popup-panel popup-top-right wide" role="dialog" aria-label="Herramienta de forma">
        <div class="popup-head"><span>Herramienta de forma</span><button class="popup-close" type="button" data-popup-close aria-label="Cerrar">×</button></div>
        <div class="shape-grid" id="shapeGrid">
          <button type="button" data-shape="off">OFF</button>
          <button type="button" data-shape="line">Línea</button>
          <button type="button" data-shape="rect">Rectángulo</button>
          <button type="button" data-shape="circle">Círculo</button>
          <button type="button" data-shape="hexagon">Hexágono</button>
          <button type="button" data-shape="arrow">Flecha</button>
          <button type="button" data-shape="ellipse">Óvalo</button>
          <button type="button" data-shape="roundedrect">Rect. redondeado</button>
          <button type="button" data-shape="bezier">Curva Bézier</button>
          <button type="button" data-shape="vectorbezier">Pluma vectorial (Bézier)</button>
          <button type="button" data-shape="polyline">Polilínea</button>
          <button type="button" data-shape="bubble">Globo de diálogo</button>
        </div>
        <label class="popup-check"><input id="shapeSmartChk" type="checkbox"><span>Forma inteligente</span></label>
        <button id="shapeSmartCfgBtn" class="btn small" type="button">Ajustes de la forma inteligente</button>
        <p class="hint">Arrastra para dibujar. En Curva Bézier y Polilínea, toca varios puntos y pulsa Intro o toca el primero para cerrar. Con 4 puntos, Curva Bézier crea una curva cúbica; Pluma vectorial trabaja en una capa vectorial.</p>
      </div>

      <div id="rulerMenu" class="popup-panel popup-top-right wide" role="dialog" aria-label="Regla">
        <div class="popup-head"><span>Regla</span><button class="popup-close" type="button" data-popup-close aria-label="Cerrar">×</button></div>
        <div id="rulerGrid" class="ruler-groups">
          <div class="back-sep">Regla</div>
          <div class="ruler-grid">
            <button type="button" data-ruler="none">Ninguna</button>
            <button type="button" data-ruler="line">Recta</button>
            <button type="button" data-ruler="circle">Circular</button>
            <button type="button" data-ruler="ellipse">Elíptica</button>
            <button type="button" data-ruler="radial">Radial</button>
          </div>
          <div class="back-sep">Regla de simetría</div>
          <div class="ruler-grid">
            <button type="button" data-ruler="mirror-x">Espejo</button>
            <button type="button" data-ruler="multiaxis">Multieje</button>
            <button type="button" data-ruler="kaleidoscope">Caleidoscopio</button>
            <button type="button" data-ruler="perspective">Perspectiva</button>
            <button type="button" data-ruler="isometric">Isométrica / cubo</button>
          </div>
        </div>
        <label class="popup-row"><span>Color de regla</span><input id="rulerColor" type="color" value="#ef4444"></label>
        <label class="popup-row"><span>Color de simetría</span><input id="rulerSymColor" type="color" value="#3b82f6"></label>
        <label class="slider-row" id="rulerAngleRow"><span>Ángulo</span><input id="rulerAngle" type="range" min="-90" max="90" value="0"><output id="rulerAngleVal">0°</output></label>
        <label class="slider-row" id="rulerSegRow"><span>Divisiones</span><input id="rulerSegments" type="range" min="2" max="24" value="6"><output id="rulerSegmentsVal">6</output></label>
        <label class="slider-row" id="rulerCountRow"><span>Repeticiones</span><input id="rulerCount" type="range" min="2" max="6" value="2"><output id="rulerCountVal">2×2</output></label>
        <label class="slider-row" id="rulerOffsetXRow"><span>Centro X</span><input id="rulerOffsetX" type="range" min="-100" max="100" step="1" value="0"><output id="rulerOffsetXVal">0%</output></label>
        <label class="slider-row" id="rulerOffsetYRow"><span>Centro Y</span><input id="rulerOffsetY" type="range" min="-100" max="100" step="1" value="0"><output id="rulerOffsetYVal">0%</output></label>
        <p class="hint">Las reglas de simetría multiplican el trazo; la regla recta lo guía sobre una línea.</p>
      </div>

      <div id="backMenu" class="popup-panel back-menu" role="dialog" aria-label="Menú Atrás">
        <div class="popup-head"><span>Atrás</span><button class="popup-close" type="button" data-popup-close aria-label="Cerrar">×</button></div>
        <button type="button" class="back-item primary-item" id="bmGallery"><span>Volver a Mi galería</span><small>Guardado automático</small></button>
        <div class="back-sep">Guardar</div>
        <button type="button" class="back-item" id="bmSaveProject">Guardar en galería local</button>
        <button type="button" class="back-item" id="bmPng">Guardar como PNG</button>
        <button type="button" class="back-item" id="bmPngAlpha">Guardar como PNG transparente</button>
        <button type="button" class="back-item" id="bmJpg">Guardar como JPG</button>
        <button type="button" class="back-item" id="bmPsd">Guardar como PSD</button>
        <button type="button" class="back-item" id="bmCmyk">Guardar como PSD CMYK</button>
        <button type="button" class="back-item" id="bmSpeedpaint">Guardar película (Speedpaint)</button>
        <button type="button" class="back-item" id="bmBackup">Guardar respaldo (.ipv)</button>
        <button type="button" class="back-item" id="bmDriveBackup"><svg><use href="#i-drive"></use></svg><span>Respaldos en Google Drive</span></button>
        <button type="button" class="back-item" id="bmExportDialog">Más formatos de exportación…</button>
        <div class="back-sep">Ajustes y ventanas</div>
        <button type="button" class="back-item" id="bmCanvasCfg">Configuración de lienzo</button>
        <button type="button" class="back-item" id="bmStabilizer">Estabilizador</button>
        <button type="button" class="back-item" id="bmFilters">Filtros locales</button>
        <button type="button" class="back-item" id="bmAnimation">Animación</button>
        <button type="button" class="back-item" id="bmSettings">Ajustes</button>
        <button type="button" class="back-item" id="bmPermissions">Permisos (cámara, micrófono y archivos)</button>
        <button type="button" class="back-item" id="bmHelp">Ayuda</button>
      </div>

      <div id="referenceWindow" class="ref-window" aria-label="Imagen de referencia">
        <div class="ref-head" id="refHead">
          <span>Referencia</span>
          <div class="ref-head-actions">
            <button type="button" class="ref-btn" id="refPickBtn" title="Elegir imagen local">Imagen…</button>
            <button type="button" class="popup-close" id="refCloseBtn" aria-label="Cerrar referencia">×</button>
          </div>
        </div>
        <div class="ref-body" id="refBody">
          <div id="refEmpty" class="ref-empty">Elige una imagen local para usarla como referencia flotante.</div>
          <img id="refImg" alt="Imagen de referencia">
        </div>
        <label class="slider-row compact ref-opacity"><span>Opacidad</span><input id="refOpacity" type="range" min="10" max="100" value="85"><output id="refOpacityVal">85%</output></label>
        <input type="file" id="refFile" accept="image/*" hidden>
      </div>
    `);

    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="materialsDialog" class="dialog materials-dialog">
        <div class="materials-head">
          <h2>Materiales</h2>
          <label class="mat-search"><svg><use href="#i-search"></use></svg><input id="matSearch" type="search" placeholder="Buscar material…" autocomplete="off" aria-label="Buscar material"></label>
          <button class="icon-btn dialog-close" type="button" data-close="materialsDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button>
        </div>
        <div class="materials-tabbar" id="materialsTabs" role="tablist">
          <button type="button" class="material-tab active" data-mtab="all" role="tab">Todos (<span id="matCountAll">0</span>)</button>
          <button type="button" class="material-tab" data-mtab="fav" role="tab">Favorito</button>
          <button type="button" class="material-tab" data-mtab="hot" role="tab">HOT</button>
          <button type="button" class="material-tab" data-mtab="history" role="tab">Historia</button>
          <button type="button" class="material-tab" data-mtab="3d" role="tab">3D</button>
          <button type="button" class="material-tab" data-mtab="manga" role="tab">Manga</button>
          <button type="button" class="material-tab" data-mtab="color" role="tab">Ajustar color</button>
        </div>
        <div class="materials-colorbar hidden" id="materialsColorbar">
          <label><span>Matiz</span><input id="matHue" type="range" min="-180" max="180" step="1" value="0"><output id="matHueVal">0°</output></label>
          <label><span>Saturación</span><input id="matSat" type="range" min="0" max="200" step="1" value="100"><output id="matSatVal">100%</output></label>
          <label><span>Brillo</span><input id="matBright" type="range" min="50" max="150" step="1" value="100"><output id="matBrightVal">100%</output></label>
          <button id="matColorReset" type="button">Restablecer</button>
        </div>
        <div class="dialog-body materials-body">
          <p id="materials3dInfo" class="materials-3d-info hidden">Los materiales 3D se añaden en una capa 3D: arrastra en el lienzo para girar el objeto o mover la cámara y ajusta la luz desde la barra 3D.</p>
          <div id="materialsPane" class="materials-grid"></div>
          <input type="file" id="material3dFile" accept=".obj,.json" hidden>
        </div>
      </dialog>

      <dialog id="textDialog" class="dialog">
        <div class="dialog-head"><h2>Añadir texto</h2>
          <button class="icon-btn dialog-close" type="button" data-close="textDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body">
          <label class="field-block"><span>Texto</span><textarea id="textInput" rows="3" placeholder="Escribe aquí…"></textarea></label>
          <div class="two-col">
            <label class="field-block"><span>Fuente local</span><select id="textFont">
              <option value="system-ui, sans-serif">Sistema sans</option>
              <option value="Georgia, serif">Georgia (serif)</option>
              <option value="'Times New Roman', serif">Times New Roman</option>
              <option value="'Courier New', monospace">Courier New</option>
              <option value="Verdana, sans-serif">Verdana</option>
              <option value="Impact, sans-serif">Impact</option>
              <option value="'Comic Sans MS', cursive">Comic Sans MS</option>
              <option value="cursive">Cursiva del sistema</option>
            </select></label>
            <label class="field-block"><span>Tamaño (px)</span><input id="textSize" type="number" min="8" max="400" value="64"></label>
          </div>
          <div class="text-style-row">
            <label class="check-row"><input id="textBold" type="checkbox" checked><span>Negrita</span></label>
            <label class="check-row"><input id="textItalic" type="checkbox"><span>Cursiva</span></label>
            <span class="hint">Color: se usa el color actual de la paleta.</span>
          </div>
        </div>
        <div class="dialog-foot"><button type="button" class="btn ghost" data-close="textDialog">Cancelar</button><button type="button" id="textConfirmBtn" class="btn primary">Añadir texto</button></div>
      </dialog>

      <dialog id="paletteQrDialog" class="dialog">
        <div class="dialog-head"><h2>Compartir paleta por QR</h2>
          <button class="icon-btn dialog-close" type="button" data-close="paletteQrDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body">
          <div class="qr-wrap"><canvas id="paletteQrCanvas" width="224" height="224"></canvas></div>
          <p class="hint">Escanea el QR o copia el código para importar esta paleta en otro dispositivo. La importación es local y no usa servidores.</p>
          <label class="field-block"><span>Código de paleta (copiar / pegar para importar)</span><textarea id="paletteCode" rows="4" spellcheck="false"></textarea></label>
        </div>
        <div class="dialog-foot"><button type="button" class="btn" id="paletteCopyBtn">Copiar código</button><button type="button" class="btn primary" id="paletteImportBtn">Importar código</button></div>
      </dialog>
    `);
  }

  // =========================================================================
  // Popups
  // =========================================================================
  let openPopupId = null;
  const popupButtons = { viewMenu: 'viewMenuBtn', selectionMenu: 'selectionMenuBtn', stabilizerPanel: 'stabilizerBtn', shapeMenu: 'shapeToolBtn', rulerMenu: 'rulerBtn', backMenu: 'backMenuBtn' };
  function closePopups() {
    document.querySelectorAll('.popup-panel').forEach((p) => { p.classList.remove('open'); p.classList.remove('hidden'); });
    Object.values(popupButtons).forEach((id) => { const b = $(id); if (b) b.classList.remove('active'); });
    openPopupId = null;
  }
  function showPopup(id) {
    if (openPopupId === id) { closePopups(); return; }
    closePopups();
    // Cerrar el panel lateral (Pincel/Color/Capa) para que el popover no quede tapado detrás
    try { if (K.isPanelOpen && K.isPanelOpen()) K.closePanel(); if (K.closeToolPalette) K.closeToolPalette(); } catch (e) {}
    const p = $(id);
    if (!p) return;
    p.classList.remove('hidden');
    p.classList.add('open');
    const btn = $(popupButtons[id] || '');
    if (btn) btn.classList.add('active');
    openPopupId = id;
    if (id === 'stabilizerPanel') syncStabilizerUI();
    if (id === 'shapeMenu') syncShapeUI();
    if (id === 'rulerMenu') syncRulerUI();
    if (id === 'backMenu') { const bm = $('backMenu'); bm.classList.add('open'); }
  }

  // =========================================================================
  // Vista: cuadrícula, zoom, paneles, referencia
  // =========================================================================
  function bindView() {
    $('viewMenuBtn')?.addEventListener('click', () => showPopup('viewMenu'));
    $('vmGrid')?.addEventListener('change', (e) => { viewState.grid = e.target.checked; applyViewSettings(); });
    $('vmGridColor')?.addEventListener('input', (e) => { viewState.gridColor = e.target.value; applyViewSettings(); });
    $('vmRef')?.addEventListener('change', (e) => {
      viewState.reference = e.target.checked; applyViewSettings();
      if (e.target.checked) K.showToast('Cambiado al modo de referencia.');
    });
    $('vmFloat')?.addEventListener('change', (e) => { viewState.floatingPanels = e.target.checked; applyViewSettings(); });
    $('vmDocked')?.addEventListener('change', (e) => { viewState.docked = e.target.checked; applyViewSettings(); if (viewState.docked) K.openPanel(K.state ? 'settings' : 'settings'); });
    $('vmManga')?.addEventListener('change', (e) => { viewState.manga = e.target.checked; K.state.mangaEnabled = e.target.checked; applyViewSettings(); });
    $('vmZoom')?.addEventListener('change', (e) => { viewState.zoomSmooth = e.target.value === 'smooth'; applyViewSettings(); });
    $('vmGridSize')?.addEventListener('change', (e) => { viewState.gridSize = +e.target.value; applyViewSettings(); });
    $('vmFullscreenBtn')?.addEventListener('click', () => { closePopups(); toggleUiTransparent(true); });
    $('vmMangaCfgBtn')?.addEventListener('click', () => { closePopups(); if (typeof window.KreaReskin?.openMangaConfig === 'function') window.KreaReskin.openMangaConfig(); else K.showToast('Configuración de manuscrito no disponible'); });
    $('vmGridOpenBtn')?.addEventListener('click', () => { closePopups(); if (window.KreaTools && typeof window.KreaTools.openGridConfig === 'function') window.KreaTools.openGridConfig(); else K.showToast('Configuración de cuadrícula no disponible'); });
    $('vmZoomSeg')?.addEventListener('click', (e) => { const b = e.target.closest('button[data-value]'); if (!b) return; viewState.zoomSmooth = b.dataset.value === 'smooth'; applyViewSettings(); });
    // Rotación de vista: espejo del gesto de dos dedos / Mayús+rueda, con control en el menú Vista.
    const normRot180 = (d) => { let x = +d || 0; while (x > 180) x -= 360; while (x < -180) x += 360; return x; };
    const syncVmRot = () => {
      const inp = $('vmRot'), out = $('vmRotVal'); if (!inp) return;
      const d = Math.round(normRot180(K.viewRot || 0));
      if (document.activeElement !== inp) inp.value = String(d);
      if (out) out.textContent = d + '°';
    };
    $('vmRot')?.addEventListener('input', (e) => { const v = +e.target.value || 0; K.setViewRotation && K.setViewRotation(v); if ($('vmRotVal')) $('vmRotVal').textContent = Math.round(v) + '°'; });
    $('vmRotMinus')?.addEventListener('click', () => { const v = normRot180((K.viewRot || 0) - 15); K.setViewRotation && K.setViewRotation(v); syncVmRot(); });
    $('vmRotPlus')?.addEventListener('click', () => { const v = normRot180((K.viewRot || 0) + 15); K.setViewRotation && K.setViewRotation(v); syncVmRot(); });
    $('vmResetViewBtn')?.addEventListener('click', () => { K.resetViewTransform && K.resetViewTransform(); syncVmRot(); });
    $('viewMenuBtn')?.addEventListener('click', () => setTimeout(syncVmRot, 0));
    document.addEventListener('krea:viewchange', () => { const vm = $('viewMenu'); if (vm && (vm.classList.contains('open') || vm.classList.contains('show'))) syncVmRot(); });
    syncVmRot();

    // Ventana de referencia básica (la navegación extra se añade en reskin.js)
    const refWin = $('referenceWindow');
    const refFile = $('refFile');
    const refImg = $('refImg');
    const refEmpty = $('refEmpty');
    $('refPickBtn')?.addEventListener('click', () => refFile.click());
    refFile?.addEventListener('change', () => {
      const file = refFile.files && refFile.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      refImg.onload = () => URL.revokeObjectURL(url);
      refImg.src = url;
      refImg.style.display = 'block';
      refEmpty.style.display = 'none';
      document.dispatchEvent(new CustomEvent('krea:refimage', { detail: { url } }));
    });
    $('refOpacity')?.addEventListener('input', (e) => {
      const v = +e.target.value;
      refImg.style.opacity = String(v / 100);
      $('refOpacityVal').textContent = v + '%';
    });
    $('refCloseBtn')?.addEventListener('click', () => { viewState.reference = false; applyViewSettings(); });
    let refDrag = null;
    $('refHead')?.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = refWin.getBoundingClientRect();
      refDrag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      refWin.style.right = 'auto'; refWin.style.left = r.left + 'px'; refWin.style.top = r.top + 'px';
      try { $('refHead').setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    $('refHead')?.addEventListener('pointermove', (e) => {
      if (!refDrag) return;
      const maxX = window.innerWidth - 100, maxY = window.innerHeight - 80;
      refWin.style.left = Math.min(maxX, Math.max(0, e.clientX - refDrag.dx)) + 'px';
      refWin.style.top = Math.min(maxY, Math.max(0, e.clientY - refDrag.dy)) + 'px';
    });
    $('refHead')?.addEventListener('pointerup', () => { refDrag = null; });
    $('refHead')?.addEventListener('pointercancel', () => { refDrag = null; });
    refImg.style.opacity = '0.85';
    refImg.style.display = 'none';
  }

  // =========================================================================
  // Menú de selección
  // =========================================================================
  function clearSelectedLayers() {
    const layer = K.activeLayer();
    if (!layer || !K.state.selection) { K.showToast('No hay selección activa'); return; }
    if (layer.locked) { K.showToast('La capa está bloqueada'); return; }
    const doc = K.state.doc;
    const before = K.copyCanvas(layer.canvas);
    layer.ctx.save();
    layer.ctx.globalCompositeOperation = 'destination-out';
    layer.ctx.drawImage(K.state.selection, 0, 0);
    layer.ctx.restore();
    K.pushPixelHistory(layer, before, 0, 0, doc.width, doc.height);
    K.updateLayerThumbnails(); K.renderComposite(); K.markDirty();
    K.showToast('Contenido seleccionado eliminado');
  }

  function selectLayerOpacity() {
    const layer = K.activeLayer();
    if (!layer) return;
    const doc = K.state.doc;
    const d = layer.ctx.getImageData(0, 0, doc.width, doc.height).data;
    const mask = new Uint8Array(doc.width * doc.height);
    let count = 0;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) { if (d[i + 3] > 8) { mask[p] = 1; count++; } }
    if (!count) { K.showToast('La capa no tiene contenido opaco'); return; }
    K.combineSelectionMask(K.maskCanvasFromBitmap(mask, doc.width, doc.height), 'new');
    K.showToast('Opacidad de la capa seleccionada');
  }

  function bindSelectionMenu() {
    $('selectionMenuBtn')?.addEventListener('click', () => showPopup('selectionMenu'));
    $('selectionMenu')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sel]');
      if (!btn) return;
      const act = btn.dataset.sel;
      if (act === 'cut') K.copySelection(true);
      else if (act === 'copy') K.copySelection(false);
      else if (act === 'paste') K.pasteClipboard();
      else if (act === 'invert') K.invertSelection();
      else if (act === 'deselect') K.clearSelection();
      else if (act === 'expand') K.resizeSelection(4);
      else if (act === 'contract') K.resizeSelection(-4);
      else if (act === 'color') K.selectColorRange();
      else if (act === 'clear') clearSelectedLayers();
      else if (act === 'opacity') selectLayerOpacity();
      closePopups();
    });
  }

  // =========================================================================
  // Estabilizador
  // =========================================================================
  function syncStabilizerUI() {
    const seg = $('stabModeSeg');
    if (seg) seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.value === K.state.stabMode));
    const opts = K.currentBrushOptions();
    const st = $('stabStrength');
    const useOld = K.state.usePrevStab === true;
    if (st) { st.value = K.state.stabPrevious != null && useOld ? K.state.stabPrevious : opts.stabilizer; $('stabStrengthVal').textContent = String(Math.round(+st.value || 0)); }
    if ($('stabUseOld')) $('stabUseOld').checked = useOld;
    const c = $('stabConst'), f = $('stabFast');
    if (c) { const v = K.clamp(Math.round(K.state.stabConstant == null ? 10 : +K.state.stabConstant), 0, 100); if (document.activeElement !== c) c.value = String(v); $('stabConstVal').textContent = String(v); }
    if (f) { const v = K.clamp(Math.round(K.state.stabFast == null ? 30 : +K.state.stabFast), 0, 100); if (document.activeElement !== f) f.value = String(v); $('stabFastVal').textContent = String(v); }
    const oldRow = $('stabOldRow'), constRow = $('stabConstRow'), fastRow = $('stabFastRow');
    if (oldRow) oldRow.hidden = !useOld;
    if (constRow) constRow.hidden = useOld;
    if (fastRow) fastRow.hidden = useOld;
    const fi = $('stabFadeIn'); if (fi) { fi.value = K.state.fadeIn || 0; $('stabFadeInVal').textContent = (K.state.fadeIn || 0) + ' px'; }
    const fo = $('stabFadeOut'); if (fo) { fo.value = K.state.fadeOut || 0; $('stabFadeOutVal').textContent = (K.state.fadeOut || 0) + ' px'; }
    const ss = $('stabSmartShape'); if (ss) ss.checked = !!K.state.smartShape;
  }

  function bindStabilizer() {
    $('stabilizerBtn')?.addEventListener('click', () => showPopup('stabilizerPanel'));
    $('stabModeSeg')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-value]');
      if (!btn) return;
      K.state.stabMode = btn.dataset.value;
      syncStabilizerUI();
    });
    $('stabStrength')?.addEventListener('input', (e) => {
      const opts = K.currentBrushOptions();
      opts.stabilizer = +e.target.value;
      $('stabStrengthVal').textContent = String(opts.stabilizer);
      K.syncToolSliders();
    });
    $('stabFadeIn')?.addEventListener('input', (e) => { K.state.fadeIn = +e.target.value; $('stabFadeInVal').textContent = e.target.value + ' px'; });
    $('stabFadeOut')?.addEventListener('input', (e) => { K.state.fadeOut = +e.target.value; $('stabFadeOutVal').textContent = e.target.value + ' px'; });
    $('stabSmartShape')?.addEventListener('change', (e) => { if (typeof K.setSmartShape === 'function') K.setSmartShape(e.target.checked); else K.state.smartShape = e.target.checked; });
  }

  // =========================================================================
  // Forma
  // =========================================================================
  function syncShapeUI() {
    const grid = $('shapeGrid');
    if (grid) grid.querySelectorAll('button[data-shape]').forEach((b) => b.classList.toggle('active', b.dataset.shape === (K.state.shape.type || 'off')));
    const sides = $('shapeSides');
    if (sides) { sides.value = K.state.shape.sides || 6; $('shapeSidesVal').textContent = String(K.state.shape.sides || 6); }
    const row = $('shapeSidesRow');
    if (row) row.style.opacity = (K.state.shape.type === 'polygon') ? '1' : '0.45';
  }

  function bindShape() {
    $('shapeToolBtn')?.addEventListener('click', () => showPopup('shapeMenu'));
    $('shapeGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-shape]');
      if (!btn) return;
      K.state.shape.type = btn.dataset.shape;
      K.setTool('shape');
      syncShapeUI();
      if (btn.dataset.shape !== 'polygon') { /* menú permanece abierto para consultar opciones */ }
    });
    $('shapeSides')?.addEventListener('input', (e) => {
      K.state.shape.sides = +e.target.value;
      $('shapeSidesVal').textContent = e.target.value;
    });
  }

  // =========================================================================
  // Regla
  // =========================================================================
  function syncRulerUI() {
    const grid = $('rulerGrid');
    const r = K.state.ruler;
    if (grid) grid.querySelectorAll('button[data-ruler]').forEach((b) => b.classList.toggle('active', b.dataset.ruler === r.mode));
    const a = $('rulerAngle'); if (a) { a.value = r.angle; $('rulerAngleVal').textContent = r.angle + '°'; }
    const s = $('rulerSegments'); if (s) { s.value = r.segments; $('rulerSegmentsVal').textContent = String(r.segments); }
    const c = $('rulerCount'); if (c) { c.value = r.count; $('rulerCountVal').textContent = `${r.count}×${r.count}`; }
    const ar = $('rulerAngleRow'); if (ar) ar.style.opacity = r.mode === 'line' ? '1' : '0.45';
    const sr = $('rulerSegRow'); if (sr) sr.style.opacity = (r.mode === 'kaleidoscope' || r.mode === 'radial') ? '1' : '0.45';
    const cr = $('rulerCountRow'); if (cr) cr.style.opacity = r.mode === 'array' ? '1' : '0.45';
    const ox = $('rulerOffsetX'); if (ox) { ox.value = Number(r.offsetX) || 0; $('rulerOffsetXVal').textContent = (Number(r.offsetX) || 0) + '%'; }
    const oy = $('rulerOffsetY'); if (oy) { oy.value = Number(r.offsetY) || 0; $('rulerOffsetYVal').textContent = (Number(r.offsetY) || 0) + '%'; }
    try { drawAux(); } catch (e) {}
  }

  function bindRuler() {
    $('rulerBtn')?.addEventListener('click', () => showPopup('rulerMenu'));
    $('rulerGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-ruler]');
      if (!btn) return;
      K.state.ruler.mode = btn.dataset.ruler;
      syncRulerUI();
      drawAux();
      const labels = { none: 'Sin regla', line: 'Regla recta', circle: 'Regla circular', ellipse: 'Regla elíptica', radial: 'Regla radial', 'mirror-x': 'Espejo vertical', 'mirror-y': 'Espejo horizontal', 'mirror-xy': 'Espejo 4 vías', kaleidoscope: 'Caleidoscopio', array: 'Arreglo', perspective: 'Perspectiva' };
      K.showToast(labels[btn.dataset.ruler] || 'Regla');
    });
    $('rulerAngle')?.addEventListener('input', (e) => { K.state.ruler.angle = +e.target.value; $('rulerAngleVal').textContent = e.target.value + '°'; drawAux(); });
    $('rulerSegments')?.addEventListener('input', (e) => { K.state.ruler.segments = +e.target.value; $('rulerSegmentsVal').textContent = e.target.value; drawAux(); });
    $('rulerCount')?.addEventListener('input', (e) => { K.state.ruler.count = +e.target.value; $('rulerCountVal').textContent = `${e.target.value}×${e.target.value}`; drawAux(); });
    $('rulerOffsetX')?.addEventListener('input', (e) => { K.state.ruler.offsetX = +e.target.value; $('rulerOffsetXVal').textContent = e.target.value + '%'; drawAux(); });
    $('rulerOffsetY')?.addEventListener('input', (e) => { K.state.ruler.offsetY = +e.target.value; $('rulerOffsetYVal').textContent = e.target.value + '%'; drawAux(); });
  }

  // =========================================================================
  // Materiales y manga
  // =========================================================================
  const MATERIALS = [
    { id: 'paper', name: 'Papel granulado', fn: (ctx, w, h) => {
      ctx.fillStyle = '#f6f1e7'; ctx.fillRect(0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h); const d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      ctx.putImageData(img, 0, 0);
    } },
    { id: 'canvas', name: 'Lienzo textil', fn: (ctx, w, h) => {
      ctx.fillStyle = '#eee7d8'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(120,100,70,0.16)'; ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 4) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    } },
    { id: 'tone-dots', name: 'Trama de puntos', fn: (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(20,20,24,0.92)'; const step = Math.max(8, Math.round(Math.min(w, h) / 64));
      for (let y = 0; y <= h; y += step) { for (let x = ((y / step) % 2) * step / 2; x <= w; x += step) { ctx.beginPath(); ctx.arc(x, y, step * 0.2, 0, Math.PI * 2); ctx.fill(); } }
    } },
    { id: 'tone-lines', name: 'Trama de líneas', fn: (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h); ctx.strokeStyle = 'rgba(20,20,24,0.85)'; ctx.lineWidth = Math.max(1, Math.min(w, h) / 500);
      const step = Math.max(7, Math.round(Math.min(w, h) / 70));
      ctx.beginPath();
      for (let x = -h; x < w + h; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x + h, h); }
      ctx.stroke();
    } },
    { id: 'halftone', name: 'Semitono degradado', fn: (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h); ctx.fillStyle = 'rgba(15,18,25,0.95)';
      const step = Math.max(9, Math.round(Math.min(w, h) / 52));
      for (let y = 0; y <= h; y += step) {
        for (let x = 0; x <= w; x += step) {
          const t = y / h; const r = (1 - t) * step * 0.44;
          if (r > 0.5) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
        }
      }
    } },
    { id: 'grid', name: 'Papel cuadriculado', fn: (ctx, w, h) => {
      ctx.fillStyle = '#fbfdff'; ctx.fillRect(0, 0, w, h);
      const gs = Math.max(16, Math.round(Math.min(w, h) / 32));
      ctx.strokeStyle = 'rgba(70,130,190,0.28)'; ctx.lineWidth = 1;
      ctx.beginPath(); for (let x = 0; x <= w; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, h); } for (let y = 0; y <= h; y += gs) { ctx.moveTo(0, y); ctx.lineTo(w, y); } ctx.stroke();
    } },
    { id: 'sky', name: 'Cielo con nubes', fn: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4f9ee8'); g.addColorStop(1, '#c9e8ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      for (let i = 0; i < 9; i++) {
        const cx = (i * 0.27 + 0.1) * w % w, cy = h * (0.55 + (i % 3) * 0.13), rw = w * (0.12 + (i % 2) * 0.08), rh = rw * 0.32;
        ctx.beginPath(); ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
      }
    } },
    { id: 'stars', name: 'Noche estrellada', fn: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1430'); g.addColorStop(1, '#243b70'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.7})`; const r = Math.random() * 2.2 + 0.4; ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2); ctx.fill(); }
    } },
    { id: 'speedlines', name: 'Líneas de velocidad', fn: (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h); ctx.strokeStyle = 'rgba(15,18,24,0.86)'; ctx.lineCap = 'round';
      const cx = w / 2, cy = h / 2;
      for (let i = 0; i < 160; i++) {
        const a = Math.random() * Math.PI * 2; const r0 = (0.45 + Math.random() * 0.25) * Math.min(w, h); const r1 = r0 + 40 + Math.random() * 180;
        ctx.lineWidth = 0.6 + Math.random() * 3.2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
      }
    } },
    { id: 'sphere', name: 'Esfera 3D', fn: (ctx, w, h) => {
      const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.3;
      const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.08, cx, cy, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, '#9ec5ea'); g.addColorStop(0.75, '#335c8c'); g.addColorStop(1, '#13243f');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(cx + r * 0.15, cy + r * 0.9, r * 0.8, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    } },
    { id: 'cube', name: 'Cubo isométrico 3D', fn: (ctx, w, h) => {
      const cx = w / 2, cy = h / 2, s = Math.min(w, h) * 0.2;
      const top = [cx, cy - s], right = [cx + s * 0.9, cy - s * 0.5], left = [cx - s * 0.9, cy - s * 0.5], center = [cx, cy];
      const bRight = [cx + s * 0.9, cy + s * 0.55], bLeft = [cx - s * 0.9, cy + s * 0.55], bBottom = [cx, cy + s * 1.1];
      const poly = (pts, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fill(); };
      poly([top, right, center, left], '#dbe7f6');
      poly([left, center, bBottom, bLeft], '#5f83ad');
      poly([center, right, bRight, bBottom], '#86a7cd');
    } },
    { id: 'gradient', name: 'Degradado neón', fn: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#22d3ee'); g.addColorStop(0.5, '#818cf8'); g.addColorStop(1, '#f472b6'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } },
    { id: 'gradient-soft', name: 'Amanecer', fn: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffb36b'); g.addColorStop(0.5, '#ff7a9c'); g.addColorStop(1, '#7b5cc7'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } },
    { id: 'trazo-ambos', name: 'Trazo (ambos)', fn: (ctx, w, h) => {
      ctx.fillStyle = '#fbfaf8'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        ctx.strokeStyle = i % 2 ? 'rgba(244,114,140,.5)' : 'rgba(239,68,68,.42)';
        ctx.lineWidth = 2 + (i % 4) * 2.4; ctx.lineCap = 'round';
        ctx.beginPath();
        const y0 = (i + 0.6) * (h / 14);
        ctx.moveTo(-w * 0.05, y0);
        ctx.bezierCurveTo(w * 0.3, y0 + Math.sin(i) * h * 0.12, w * 0.62, y0 - Math.cos(i * 1.3) * h * 0.12, w * 1.05, y0 + Math.sin(i * 0.7) * h * 0.05);
        ctx.stroke();
      }
    } },
    { id: 'vidrieras', name: 'Vidrieras', fn: (ctx, w, h) => {
      ctx.fillStyle = '#f2efe8'; ctx.fillRect(0, 0, w, h);
      const cols = ['#f6c453', '#ef6f6c', '#5fb3d9', '#7bc96f', '#b388eb', '#f59e76', '#4dd0c8'];
      const pts = [[0, 0], [w * 0.28, 0], [w * 0.55, 0], [w, 0], [w, h * 0.35], [w, h * 0.7], [w, h], [w * 0.7, h], [w * 0.4, h], [0, h], [0, h * 0.62], [0, h * 0.3], [w * 0.42, h * 0.32], [w * 0.66, h * 0.62], [w * 0.24, h * 0.68]];
      ctx.lineWidth = Math.max(2, w / 120); ctx.strokeStyle = '#1b1e22';
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 3) % pts.length], c = pts[(i + 9) % pts.length];
        ctx.fillStyle = cols[i % cols.length]; ctx.globalAlpha = 0.72;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } },
    { id: 'lado-humedo', name: 'Lado húmedo', fn: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#f8f1e7'); g.addColorStop(1, '#efe1cf'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const cols = ['rgba(239,111,108,.55)', 'rgba(95,179,217,.5)', 'rgba(123,201,111,.45)', 'rgba(179,136,235,.42)'];
      for (let i = 0; i < 6; i++) {
        const cx = (0.15 + (i * 0.17) % 0.75) * w, cy = (0.25 + ((i * 0.29) % 0.55)) * h;
        const rad = Math.min(w, h) * (0.2 + (i % 3) * 0.06);
        const rg = ctx.createRadialGradient(cx, cy, rad * 0.15, cx, cy, rad);
        rg.addColorStop(0, cols[i % cols.length]); rg.addColorStop(0.82, cols[i % cols.length]); rg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(cx, cy, rad * 1.2, rad * 0.85, i * 0.5, 0, Math.PI * 2); ctx.fill();
      }
    } }
  ];

  const MANGA_TEMPLATES = [
    { id: 'm2x2', name: 'Viñetas 2×2', fn: (ctx, w, h) => { ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(3, w / 180); const m = w * 0.06, g = w * 0.025; const x0 = m, y0 = m, ww = w - m * 2, hh = h - m * 2; ctx.strokeRect(x0, y0, ww, hh); ctx.beginPath(); ctx.moveTo(x0 + ww / 2, y0); ctx.lineTo(x0 + ww / 2, y0 + hh); ctx.moveTo(x0, y0 + hh / 2); ctx.lineTo(x0 + ww, y0 + hh / 2); ctx.stroke(); } },
    { id: 'm1x2', name: 'Tiras 1×2', fn: (ctx, w, h) => { ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(3, w / 180); const m = w * 0.06; const x0 = m, y0 = m, ww = w - m * 2, hh = h - m * 2; ctx.strokeRect(x0, y0, ww, hh); ctx.beginPath(); ctx.moveTo(x0, y0 + hh / 2); ctx.lineTo(x0 + ww, y0 + hh / 2); ctx.stroke(); } },
    { id: 'm4koma', name: '4-koma vertical', fn: (ctx, w, h) => { ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(3, w / 180); const m = w * 0.07; const x0 = m, y0 = m, ww = w - m * 2, hh = h - m * 2; ctx.strokeRect(x0, y0, ww, hh); for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x0, y0 + hh * i / 4); ctx.lineTo(x0 + ww, y0 + hh * i / 4); ctx.stroke(); } } },
    { id: 'diag', name: 'Viñeta diagonal', fn: (ctx, w, h) => { ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(3, w / 180); const m = w * 0.06; const x0 = m, y0 = m, ww = w - m * 2, hh = h - m * 2; ctx.strokeRect(x0, y0, ww, hh); ctx.beginPath(); ctx.moveTo(x0 + ww * 0.55, y0); ctx.lineTo(x0 + ww * 0.3, y0 + hh); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x0 + ww * 0.3, y0 + hh * 0.48); ctx.lineTo(x0 + ww, y0 + hh * 0.48); ctx.stroke(); } },
    { id: 'm_free', name: 'Marco simple', fn: (ctx, w, h) => { ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(3, w / 180); const m = w * 0.06; ctx.strokeRect(m, m, w - m * 2, h - m * 2); } }
  ];

  function makeMaterialCard(name, drawFn, opts = {}) {
    const card = document.createElement('button');
    card.type = 'button'; card.className = 'material-card' + (opts.extraClass ? ' ' + opts.extraClass : '');
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 180; cv.className = 'material-prev';
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#f3f4f6'; ctx.fillRect(0, 0, cv.width, cv.height);
    try { drawFn(ctx, cv.width, cv.height); } catch (e) {}
    const label = document.createElement('span'); label.className = 'material-name'; label.textContent = name;
    card.append(cv, label);
    return card;
  }

  function addGeneratedLayer(name, drawFn) {
    if (!K.state.doc) return;
    const before = K.captureLayerState();
    const layer = K.makeLayer(name);
    const ctx = layer.ctx;
    ctx.save();
    drawFn(ctx, K.state.doc.width, K.state.doc.height);
    ctx.restore();
    const idx = K.state.doc.layers.indexOf(K.activeLayer());
    K.state.doc.layers.splice(idx >= 0 ? idx + 1 : K.state.doc.layers.length, 0, layer);
    K.state.doc.activeLayerId = layer.id;
    K.pushStructuralHistory(before);
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    K.showToast(`Capa añadida: ${name}`);
    try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'structure' } })); } catch (e) {}
  }

  // -------------------------------------------------------------------------
  // Materiales (paridad ibis: Todos / HOT / Historia / 3D / Manga / Ajustar color)
  // -------------------------------------------------------------------------
  const MAT_HOT = ['3d-mannequin', '3d-mannequin-run', '3d-mannequin-jump', '3d-cube', 'paper', 'trazo-ambos', 'vidrieras', 'lado-humedo', 'sky', 'stars', 'halftone', 'tone-lines'];
  const matState = { tab: 'all', query: '', tint: { hue: 0, sat: 100, bright: 100 }, customModels: [] };
  function matHistory() { try { const a = JSON.parse(localStorage.getItem('krea:materialHistory') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function matFavs() { try { const a = JSON.parse(localStorage.getItem('krea:materialFavs') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function matToggleFav(id) {
    try { const a = matFavs(); const i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else a.push(id); localStorage.setItem('krea:materialFavs', JSON.stringify(a)); return i < 0; } catch (e) { return false; }
  }
  function matNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function matPushHistory(id) {
    try { const a = matHistory().filter((x) => x !== id); a.unshift(id); localStorage.setItem('krea:materialHistory', JSON.stringify(a.slice(0, 24))); } catch (e) {}
  }
  function matTintFilter() {
    const t = matState.tint;
    if (t.hue === 0 && t.sat === 100 && t.bright === 100) return '';
    return `hue-rotate(${t.hue}deg) saturate(${t.sat}%) brightness(${t.bright}%)`;
  }
  function allMaterials3D() {
    const builtin = (window.Krea3D && Array.isArray(window.Krea3D.MODELS)) ? window.Krea3D.MODELS : [];
    const stored = (window.Krea3D && window.Krea3D.getCustomModels) ? window.Krea3D.getCustomModels() : [];
    const seen = new Set(builtin.map((m) => m.id));
    const extra = matState.customModels.concat(stored).filter((m) => m && !seen.has(m.id) && (seen.add(m.id), true));
    return builtin.concat(extra);
  }
  function buildMaterialItems() {
    const items = [];
    MATERIALS.forEach((m) => items.push({ id: m.id, kind: 'raster', name: m.name, fn: m.fn }));
    allMaterials3D().forEach((m) => items.push({ id: '3d-' + m.id, kind: '3d', name: m.name, model: m }));
    MANGA_TEMPLATES.forEach((m) => items.push({ id: 'manga-' + m.id, kind: 'manga', name: m.name, fn: m.fn }));
    return items;
  }
  function renderMaterialsTab() {
    const grid = $('materialsPane'); if (!grid) return;
    const items = buildMaterialItems();
    const countEl = $('matCountAll'); if (countEl) countEl.textContent = String(MATERIALS.length + allMaterials3D().length + MANGA_TEMPLATES.length);
    const tab = matState.tab;
    let list = items;
    if (tab === 'hot') { const set = new Set(MAT_HOT); list = items.filter((i) => set.has(i.id)); }
    else if (tab === 'history') { const hist = matHistory(); list = hist.map((id) => items.find((i) => i.id === id)).filter(Boolean); if (!list.length) { const custom = matState.customModels.map((m) => ({ id: '3d-' + m.id, kind: '3d', name: m.name, model: m })); list = []; } }
    else if (tab === '3d') list = items.filter((i) => i.kind === '3d');
    else if (tab === 'manga') list = items.filter((i) => i.kind === 'manga');
    else if (tab === 'color') list = items.filter((i) => i.kind !== '3d');
    else if (tab === 'fav') { const set = new Set(matFavs()); list = items.filter((i) => set.has(i.id)); }
    // Buscador local de materiales (por nombre, sin distinguir mayúsculas ni tildes)
    const q = matNorm(matState.query).trim();
    if (q) list = list.filter((i) => matNorm(i.name).includes(q) || (i.kind === '3d' && i.id.includes(q)));
    grid.innerHTML = '';
    const filterCss = matTintFilter();
    const favSet = new Set(matFavs());
    const applyCard = (card, item) => {
      const cv = card.querySelector('canvas');
      if (filterCss && cv) cv.style.filter = filterCss;
      // Celda con botón de favorito (estrella) fuera del botón de la tarjeta
      const cell = document.createElement('div'); cell.className = 'mat-cell'; cell.dataset.matId = item.id;
      const star = document.createElement('button'); star.type = 'button'; star.className = 'mat-fav-btn' + (favSet.has(item.id) ? ' active' : '');
      star.title = favSet.has(item.id) ? 'Quitar de favoritos' : 'Añadir a favoritos';
      star.setAttribute('aria-label', star.title); star.setAttribute('aria-pressed', favSet.has(item.id) ? 'true' : 'false');
      star.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3.4l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8L6.6 20l1-6L3.3 9.8l6-.9L12 3.4Z" fill="currentColor"/></svg>';
      star.addEventListener('click', (ev) => {
        ev.stopPropagation(); ev.preventDefault();
        const on = matToggleFav(item.id);
        star.classList.toggle('active', on); star.setAttribute('aria-pressed', on ? 'true' : 'false');
        star.title = on ? 'Quitar de favoritos' : 'Añadir a favoritos';
        if (matState.tab === 'fav') renderMaterialsTab();
      });
      cell.append(card, star);
      grid.appendChild(cell);
    };
    list.forEach((item) => {
      let card;
      if (item.kind === 'raster' || item.kind === 'manga') {
        card = makeMaterialCard(item.name, item.fn);
        card.title = item.name;
        card.addEventListener('click', () => {
          const label = (item.kind === 'manga' ? 'Manga: ' : 'Material: ') + item.name;
          addGeneratedLayer(label, (ctx, w, h) => {
            ctx.save();
            const f = matTintFilter(); if (f) ctx.filter = f;
            item.fn(ctx, w, h);
            ctx.restore();
          });
          matPushHistory(item.id);
        });
      } else {
        card = makeMaterialCard(item.name, (ctx, w, h) => {
          try { if (window.Krea3D && window.Krea3D.drawPreview) window.Krea3D.drawPreview(ctx, w, h, item.model); else { ctx.fillStyle = '#dfe4ea'; ctx.fillRect(0, 0, w, h); } } catch (e) {}
        }, { extraClass: 'material-3d-card' });
        card.title = item.name + ' · capa 3D';
        card.addEventListener('click', () => {
          const dlg = $('materialsDialog');
          matPushHistory(item.id);
          if (dlg && dlg.open) dlg.close();
          setTimeout(() => {
            try {
              if (window.Krea3D && window.Krea3D.addModelToCanvas) window.Krea3D.addModelToCanvas(item.model, { tint: filterCss });
              else K.showToast('Soporte 3D no disponible');
            } catch (e) { K.showToast('No se pudo añadir el material 3D'); }
          }, 60);
        });
      }
      applyCard(card, item);
    });
    if (tab === '3d') {
      const imp = document.createElement('button'); imp.type = 'button'; imp.className = 'material-card material-import-card';
      imp.innerHTML = '<span class="material-import-ico"><svg><use href="#i-plus"></use></svg></span><span class="material-name">Importar modelo 3D (.obj)</span>';
      imp.title = 'Importar un modelo 3D local en formato OBJ';
      imp.addEventListener('click', () => $('material3dFile')?.click());
      grid.appendChild(imp);
      const help = document.createElement('div'); help.className = 'materials-3d-help-card';
      help.innerHTML = '<strong>Modelos integrados y .obj local</strong><span>Los modelos importados se guardan en este dispositivo. Usa la barra 3D para girar, encuadrar, cambiar luz o alternar objeto/cámara.</span>';
      grid.appendChild(help);
    }
    if (!list.length && tab !== '3d') {
      const empty = document.createElement('div'); empty.className = 'materials-empty';
      empty.textContent = q ? `No hay materiales que coincidan con «${matState.query.trim()}».`
        : tab === 'history' ? 'Aún no has usado materiales. Los que añadas aparecerán aquí.'
        : tab === 'fav' ? 'Aún no hay materiales favoritos. Pulsa la estrella de un material para añadirlo.'
        : 'No hay materiales en esta categoría.';
      grid.appendChild(empty);
    }
    document.querySelectorAll('#materialsTabs .material-tab').forEach((b) => b.classList.toggle('active', b.dataset.mtab === tab));
    const colorbar = $('materialsColorbar'); if (colorbar) colorbar.classList.toggle('hidden', tab !== 'color');
    const info3d = $('materials3dInfo'); if (info3d) info3d.classList.toggle('hidden', tab !== '3d');
  }

  function openMaterialsDialog() {
    const dialog = $('materialsDialog'); if (!dialog) return;
    if (window.Krea3D && typeof window.Krea3D.init === 'function') { try { window.Krea3D.init(); } catch (e) {} }
    if (window.Krea3D && typeof window.Krea3D.isEditMode === 'function' && window.Krea3D.isEditMode()) matState.tab = '3d';
    renderMaterialsTab();
    if (!dialog.open) dialog.showModal();
  }

  function bindMaterials() {
    $('materialsBtn')?.addEventListener('click', openMaterialsDialog);
    $('materialsTabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.material-tab'); if (!btn) return;
      matState.tab = btn.dataset.mtab || 'all';
      renderMaterialsTab();
      const body = document.querySelector('#materialsDialog .materials-body'); if (body) body.scrollTop = 0;
    });
    $('matSearch')?.addEventListener('input', (e) => { matState.query = e.target.value || ''; renderMaterialsTab(); const body = document.querySelector('#materialsDialog .materials-body'); if (body) body.scrollTop = 0; });
    const bindTint = (id, key, valId, suffix) => {
      $(id)?.addEventListener('input', (e) => {
        matState.tint[key] = +e.target.value;
        const out = $(valId); if (out) out.textContent = e.target.value + suffix;
        document.querySelectorAll('#materialsPane .material-prev').forEach((cv) => { cv.style.filter = matTintFilter(); });
      });
    };
    bindTint('matHue', 'hue', 'matHueVal', '°');
    bindTint('matSat', 'sat', 'matSatVal', '%');
    bindTint('matBright', 'bright', 'matBrightVal', '%');
    $('matColorReset')?.addEventListener('click', () => {
      matState.tint = { hue: 0, sat: 100, bright: 100 };
      if ($('matHue')) $('matHue').value = '0';
      if ($('matSat')) $('matSat').value = '100';
      if ($('matBright')) $('matBright').value = '100';
      if ($('matHueVal')) $('matHueVal').textContent = '0°';
      if ($('matSatVal')) $('matSatVal').textContent = '100%';
      if ($('matBrightVal')) $('matBrightVal').textContent = '100%';
      document.querySelectorAll('#materialsPane .material-prev').forEach((cv) => { cv.style.filter = ''; });
    });
    $('material3dFile')?.addEventListener('change', async () => {
      const inp = $('material3dFile'); const f = inp?.files && inp.files[0]; if (inp) inp.value = '';
      if (!f) return;
      if (!window.Krea3D || !window.Krea3D.importModelFile) { K.showToast('Soporte 3D no disponible'); return; }
      try {
        const model = await window.Krea3D.importModelFile(f);
        matState.customModels.push(model);
        matPushHistory('3d-' + model.id);
        const dlg = $('materialsDialog'); if (dlg && dlg.open) dlg.close();
        setTimeout(() => { try { window.Krea3D.addModelToCanvas(model, { tint: matTintFilter() }); } catch (e) {} }, 60);
        K.showToast('Modelo 3D importado: ' + model.name);
      } catch (err) { K.showToast('No se pudo leer el modelo 3D (.obj)'); }
    });
  }

  // =========================================================================
  // Texto
  // =========================================================================
  let textPoint = null;
  function bindText() {
    K.hooks.openTextDialog = (pt) => {
      textPoint = pt;
      const d = $('textDialog');
      if (!d) return;
      $('textInput').value = '';
      d.showModal();
      setTimeout(() => $('textInput').focus(), 40);
    };
  }

  function confirmText() {
    const text = ($('textInput')?.value || '').trim();
    if (!text) { K.showToast('Escribe algún texto'); return; }
    const layer = K.activeLayer();
    if (!layer) return;
    if (!layer.visible) { K.showToast('La capa activa está oculta'); return; }
    if (layer.locked) { K.showToast('La capa está bloqueada'); return; }
    const size = Math.max(6, parseInt($('textSize').value, 10) || 64);
    const family = $('textFont').value || 'sans-serif';
    const bold = $('textBold').checked;
    const italic = $('textItalic').checked;
    const doc = K.state.doc;
    const before = K.copyCanvas(layer.canvas);
    const ctx = layer.ctx;
    ctx.save();
    ctx.globalCompositeOperation = layer.alphaLock ? 'source-atop' : 'source-over';
    ctx.globalAlpha = K.clamp(K.currentBrushOptions().opacity, 0, 1);
    ctx.fillStyle = K.state.color;
    ctx.font = `${italic ? 'italic ' : ''}${bold ? '700' : '400'} ${size}px ${family}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const lines = text.split(/\r?\n/);
    const lineH = size * 1.22;
    lines.forEach((line, i) => ctx.fillText(line, textPoint.x, textPoint.y + i * lineH));
    ctx.restore();
    K.pushPixelHistory(layer, before, 0, 0, doc.width, doc.height);
    K.updateLayerThumbnails();
    K.renderComposite();
    K.markDirty();
    $('textDialog').close();
    K.showToast('Texto añadido');
  }

  // =========================================================================
  // Capas: flags avanzados, vector/raster, exportar PNG
  // =========================================================================
  function injectLayerControls() {
    const layersPanel = document.querySelector('.layers-panel');
    if (!layersPanel) return;
    const list = layersPanel.querySelector('.layer-list');
    const bgRow = layersPanel.querySelector('.bg-row');
    if (list && bgRow && !$('layerFlags')) {
      bgRow.insertAdjacentHTML('beforebegin', `
        <div class="layer-flags" id="layerFlags">
          <button type="button" class="flag-btn" data-flag="clipped" title="Máscara de recorte">Recorte</button>
          <button type="button" class="flag-btn" data-flag="alphaLock" title="Bloqueo alfa">Alfa</button>
          <button type="button" class="flag-btn" data-flag="locked" title="Bloqueo de capa">Bloqueo</button>
          <button type="button" class="flag-btn" data-flag="solo" title="Modo Solo">Solo</button>
          <button type="button" class="flag-btn" id="exportLayerBtn" title="Exportar capa en PNG">PNG capa</button>
        </div>`);
    }
    const toolbar = layersPanel.querySelector('.layer-toolbar');
    if (toolbar && !$('addVectorLayerBtn')) {
      toolbar.insertAdjacentHTML('beforeend', `
        <button id="addVectorLayerBtn" class="icon-btn" type="button" title="Nueva capa vectorial" aria-label="Nueva capa vectorial"><svg><use href="#i-shape"></use></svg></button>
        <button id="rasterizeLayerBtn" class="icon-btn" type="button" title="Rasterizar capa" aria-label="Rasterizar capa"><svg><use href="#i-image"></use></svg></button>`);
    }
  }

  function syncLayerFlagUI() {
    const layer = K.activeLayer();
    if (!layer) return;
    document.querySelectorAll('#layerFlags .flag-btn[data-flag]').forEach((b) => {
      b.classList.toggle('active', !!layer[b.dataset.flag]);
    });
    const vbtn = $('addVectorLayerBtn'), rbtn = $('rasterizeLayerBtn');
    if (vbtn) vbtn.classList.toggle('active', layer.type === 'vector');
    if (rbtn) rbtn.classList.toggle('active', layer.type !== 'vector');
  }

  function exportActiveLayerPng() {
    const layer = K.activeLayer();
    if (!layer) return;
    const doc = K.state.doc;
    const tmp = K.createCanvas(doc.width, doc.height);
    if (layer.type === 'folder') {
      // Exportar carpeta: composición de sus capas hijas visibles
      const key = layer.folder || layer.name; const tctx = tmp.getContext('2d');
      const cmap = {}; doc.layers.forEach((l) => { if (l.type === 'folder') cmap[l.folder || l.name] = l; });
      doc.layers.forEach((l) => {
        if (l === layer || l.type === 'folder' || l.folder !== key) return;
        if (l.visible === false) return;
        const fo = cmap[key]; const fop = fo && fo.opacity != null ? fo.opacity : 1;
        tctx.save(); tctx.globalAlpha = Math.max(0, Math.min(1, (l.opacity == null ? 1 : l.opacity) * fop)); tctx.globalCompositeOperation = K.resolveBlend(l.blend); tctx.drawImage(l.canvas, 0, 0); tctx.restore();
      });
    } else {
      tmp.getContext('2d').drawImage(layer.canvas, 0, 0);
    }
    canvasToBlob(tmp, 'image/png').then(async (blob) => {
      const saved = await downloadBlob(blob, `${safeName(K.state.doc.name)}-${safeName(layer.name, 'capa')}.png`);
      if (saved !== false) K.showToast('Capa exportada como PNG');
    }).catch(() => K.showToast('No se pudo exportar la capa'));
  }

  function bindLayerExtras() {
    document.addEventListener('krea:layerprops', syncLayerFlagUI);
    document.addEventListener('click', (e) => {
      const flagBtn = e.target.closest('#layerFlags .flag-btn[data-flag]');
      if (flagBtn) {
        const layer = K.activeLayer();
        if (layer) K.toggleLayerFlag(flagBtn.dataset.flag);
        return;
      }
      if (e.target.closest('#exportLayerBtn')) { exportActiveLayerPng(); return; }
      if (e.target.closest('#addVectorLayerBtn')) {
        const before = K.captureLayerState();
        const layer = K.makeLayer('Vector ' + (K.state.doc.layers.length + 1));
        layer.type = 'vector';
        const idx = K.state.doc.layers.indexOf(K.activeLayer());
        K.state.doc.layers.splice(idx >= 0 ? idx + 1 : K.state.doc.layers.length, 0, layer);
        K.state.doc.activeLayerId = layer.id;
        K.pushStructuralHistory(before);
        K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
        K.showToast('Capa vectorial creada (trazos editables por capas)');
        return;
      }
      if (e.target.closest('#rasterizeLayerBtn')) {
        const layer = K.activeLayer();
        if (!layer) return;
        if (layer.type === 'vector') {
          const before = K.captureLayerState();
          layer.type = 'raster';
          K.pushStructuralHistory(before);
          K.updateLayerProperties(); K.markDirty();
          K.showToast('Capa rasterizada');
        } else K.showToast('La capa ya es raster');
      }
    });
  }

  // =========================================================================
  // Rueda de color, paletas y QR
  // =========================================================================
  let palettes = [];
  let activePaletteIndex = 0;

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0; const s = max === 0 ? 0 : d / max; const v = max;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h, s, v];
  }
  function hsvToRgb(h, s, v) {
    h = ((h % 1) + 1) % 1;
    const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    let r, g, b;
    switch (i % 6) { case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break; case 2: r = p; g = v; b = t; break; case 3: r = p; g = q; b = v; break; case 4: r = t; g = p; b = v; break; default: r = v; g = p; b = q; }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }
  function hexToHsv(hex) { const [r, g, b] = K.hexToRgb(hex); return rgbToHsv(r, g, b); }
  function hsvToHex(h, s, v) { const [r, g, b] = hsvToRgb(h, s, v); return K.rgbToHex(r, g, b); }

  const wheelCanvas = () => $('colorWheel');
  let wheelDrag = false;
  let wheelMode = null;
  let wheelRectCache = null;
  let wheelHue = 0, wheelSat = 0, wheelVal = 1;
  const COLOR_STYLE_KEY = 'krea:colorPickerStyle';
  const COLOR_STYLES = ['rombo', 'cuadrado', 'triangulo', 'disco', 'barra-cuadrado'];
  let wheelStyle = 'rombo';
  try { const savedStyle = localStorage.getItem(COLOR_STYLE_KEY); if (COLOR_STYLES.includes(savedStyle)) wheelStyle = savedStyle; } catch (e) {}
  function setColorWheelStyle(style) {
    const next = COLOR_STYLES.includes(style) ? style : 'rombo';
    wheelStyle = next;
    try { localStorage.setItem(COLOR_STYLE_KEY, next); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('krea:color-style', { detail: { style: next } })); } catch (e) {}
    try { redrawColorWheel(); } catch (e) {}
  }
  function getColorWheelStyle() { return wheelStyle; }
  function wheelGeom(size) {
    const cx = size / 2, cy = size / 2, R = size / 2 - 4;
    const style = wheelStyle;
    if (style === 'barra-cuadrado') {
      const pad = Math.max(2, Math.round(size * 0.025));
      const barH = Math.max(14, Math.round(size * 0.17));
      const bar = { x: pad, y: pad, w: size - pad * 2, h: barH };
      const top = pad + barH + Math.max(4, Math.round(size * 0.04));
      const availH = size - top - pad, availW = size - pad * 2;
      const side = Math.max(24, Math.min(availW, availH));
      return { style, cx, cy, R, innerR: 0, d: side / 2, square: true, bar, sq: { x: (size - side) / 2, y: top + (availH - side) / 2, w: side, h: side } };
    }
    if (style === 'disco') return { style, cx, cy, R, innerR: 0, d: R, square: false };
    const square = style === 'cuadrado';
    const innerR = R * (square ? 0.70 : 0.68);
    let d = square ? innerR * 0.705 : innerR * 0.94;
    if (style === 'triangulo') d = innerR * 0.99;
    return { style, cx, cy, R, innerR, d, square, triangle: style === 'triangulo' };
  }
  function wheelTriPoints(g) {
    const r = g.d;
    return { A: { x: g.cx, y: g.cy - r }, B: { x: g.cx - r * 0.8660254, y: g.cy + r * 0.5 }, C: { x: g.cx + r * 0.8660254, y: g.cy + r * 0.5 } };
  }
  function wheelBary(px, py, A, B, C) {
    const den = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
    if (!den) return null;
    const a = ((B.y - C.y) * (px - C.x) + (C.x - B.x) * (py - C.y)) / den;
    const b = ((C.y - A.y) * (px - C.x) + (A.x - C.x) * (py - C.y)) / den;
    return { a, b, c: 1 - a - b };
  }
  function drawWheelMarker(ctx, x, y, mr, size) {
    ctx.beginPath(); ctx.arc(x, y, mr, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2.4, size * 0.016); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.stroke();
    ctx.lineWidth = Math.max(1.8, size * 0.012); ctx.strokeStyle = '#ffffff'; ctx.stroke();
  }

  // Caché de la rueda cromática: el degradado base solo se recalcula cuando cambia
  // el tono (o el estilo); arrastrar saturación/valor solo redibuja el marcador.
  // Además los redibujados se agrupan una vez por frame (requestAnimationFrame).
  let wheelBaseCanvas = null, wheelBaseKey = '', wheelRedrawRaf = 0;
  function redrawColorWheel() {
    if (wheelRedrawRaf) return;
    wheelRedrawRaf = requestAnimationFrame(() => {
      wheelRedrawRaf = 0;
      try { drawColorWheelNow(); } catch (e) {}
    });
  }
  function drawColorWheelNow() {
    const cv = wheelCanvas();
    if (!cv) return;
    // El estilo activo decide el recorte CSS del lienzo (p. ej. Barra + cuadrado no debe ser círculo)
    if (cv.dataset.style !== wheelStyle) cv.dataset.style = wheelStyle;
    const size = cv.width; const ctx = cv.getContext('2d');
    const g = wheelGeom(size); const { cx, cy, R, innerR, d: dd } = g;
    const tri = g.triangle ? wheelTriPoints(g) : null;
    const baseKey = size + '|' + wheelStyle + '|' + (wheelStyle === 'disco' ? 0 : Math.round(wheelHue * 360));
    if (!wheelBaseCanvas || wheelBaseCanvas.width !== size || wheelBaseCanvas.height !== size) {
      wheelBaseCanvas = document.createElement('canvas'); wheelBaseCanvas.width = size; wheelBaseCanvas.height = size; wheelBaseKey = '';
    }
    if (baseKey !== wheelBaseKey) {
      const bctx = wheelBaseCanvas.getContext('2d');
      const img = bctx.createImageData(size, size); const d = img.data;
      for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - cx, dy = y - cy; const dist = Math.hypot(dx, dy);
        const p = (y * size + x) * 4;
        if (g.style === 'barra-cuadrado') {
          if (x >= g.bar.x && x <= g.bar.x + g.bar.w && y >= g.bar.y && y <= g.bar.y + g.bar.h) {
            const h = K.clamp((x - g.bar.x) / g.bar.w, 0, 1);
            const [r, gg, b] = hsvToRgb(h, 1, 1);
            d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
          } else if (x >= g.sq.x && x <= g.sq.x + g.sq.w && y >= g.sq.y && y <= g.sq.y + g.sq.h) {
            const U = K.clamp((x - g.sq.x) / g.sq.w, 0, 1), V = 1 - K.clamp((y - g.sq.y) / g.sq.h, 0, 1);
            const [r, gg, b] = hsvToRgb(wheelHue, U, V);
            d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
          } else d[p + 3] = 0;
          continue;
        }
        if (g.style === 'disco') {
          if (dist > R) { d[p + 3] = 0; continue; }
          const h = ((-Math.atan2(dy, dx)) / (Math.PI * 2) + 1) % 1;
          const s = K.clamp(dist / R, 0, 1);
          const [r, gg, b] = hsvToRgb(h, s, 1);
          d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
          continue;
        }
        if (dist > R) { d[p + 3] = 0; continue; }
        if (dist >= innerR) {
          // Anillo exterior de tono
          const h = ((-Math.atan2(dy, dx)) / (Math.PI * 2) + 1) % 1;
          const [r, gg, b] = hsvToRgb(h, 0.96, 1);
          d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
        } else if (g.triangle) {
          const w = wheelBary(x, y, tri.A, tri.B, tri.C);
          if (!w || w.a < -0.012 || w.b < -0.012 || w.c < -0.012) { d[p + 3] = 0; continue; }
          const hc = hsvToRgb(wheelHue, 1, 1);
          const a = K.clamp(w.a, 0, 1), b = K.clamp(w.b, 0, 1), c = K.clamp(w.c, 0, 1);
          const r = Math.round(a * hc[0] + b * 255);
          const gg = Math.round(a * hc[1] + b * 255);
          const b2 = Math.round(a * hc[2] + b * 255);
          d[p] = K.clamp(r, 0, 255); d[p + 1] = K.clamp(gg, 0, 255); d[p + 2] = K.clamp(b2, 0, 255); d[p + 3] = 255;
        } else if (g.square) {
          // Cuadrado: campo HSV recto (horizontal = saturación, vertical = valor)
          if (Math.abs(dx) > dd || Math.abs(dy) > dd) { d[p + 3] = 0; continue; }
          const U = K.clamp((dx + dd) / (2 * dd), 0, 1), V = 1 - K.clamp((dy + dd) / (2 * dd), 0, 1);
          const [r, gg, b2] = hsvToRgb(wheelHue, U, V);
          d[p] = r; d[p + 1] = gg; d[p + 2] = b2; d[p + 3] = 255;
        } else {
          // Rombo (predeterminado / ibisPaint): rombo interior girado 45°
          const a = dx / dd, b = dy / dd;
          if (Math.abs(a) + Math.abs(b) > 1.002) { d[p + 3] = 0; continue; }
          const U = K.clamp((a + b + 1) / 2, 0, 1), V = K.clamp((b - a + 1) / 2, 0, 1);
          const [r, gg, b2] = hsvToRgb(wheelHue, U, 1 - V);
          d[p] = r; d[p + 1] = gg; d[p + 2] = b2; d[p + 3] = 255;
        }
      }
      }
      bctx.putImageData(img, 0, 0);
      wheelBaseKey = baseKey;
    }
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(wheelBaseCanvas, 0, 0);
    ctx.save();
    const hr = Math.max(5, size * 0.028);
    if (g.style === 'barra-cuadrado') {
      const hx = g.bar.x + K.clamp(wheelHue, 0, 1) * g.bar.w, hy = g.bar.y + g.bar.h / 2;
      drawWheelMarker(ctx, hx, hy, Math.max(5, g.bar.h * 0.34), size);
      const mx = g.sq.x + K.clamp(wheelSat, 0, 1) * g.sq.w;
      const my = g.sq.y + (1 - K.clamp(wheelVal, 0, 1)) * g.sq.h;
      drawWheelMarker(ctx, mx, my, hr, size);
    } else if (g.style === 'disco') {
      const ang = -wheelHue * Math.PI * 2;
      const rad = K.clamp(wheelSat, 0, 1) * R;
      drawWheelMarker(ctx, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, hr, size);
    } else {
      // Marcador del anillo de tono
      const ang = -wheelHue * Math.PI * 2;
      const rr = (R + innerR) / 2;
      drawWheelMarker(ctx, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, hr, size);
      const U = K.clamp(wheelSat, 0, 1), V = K.clamp(wheelVal, 0, 1);
      let mx, my;
      if (g.triangle) {
        const wA = V * U, wB = V * (1 - U), wC = 1 - V;
        mx = wA * tri.A.x + wB * tri.B.x + wC * tri.C.x;
        my = wA * tri.A.y + wB * tri.B.y + wC * tri.C.y;
      } else if (g.square) {
        mx = cx + (U * 2 - 1) * dd; my = cy + (1 - V * 2) * dd;
      } else {
        // Rombo: el marcador debe coincidir con el píxel bajo el cursor
        const ma = U + V - 1, mb = U - V; mx = cx + ma * dd; my = cy + mb * dd;
      }
      drawWheelMarker(ctx, mx, my, hr, size);
    }
    ctx.restore();
  }

  function syncColorControls() {
    const hex = K.state.color;
    const [h, s, v] = hexToHsv(hex);
    if (s > 0.015 && v > 0.015) wheelHue = h;
    wheelSat = s; wheelVal = v;
    const val = $('wheelValue');
    if (val) { val.value = Math.round(v * 100); const out = $('wheelValueVal'); if (out) out.textContent = Math.round(v * 100) + '%'; }
    const [r, g, b] = K.hexToRgb(hex);
    if ($('rgbR')) $('rgbR').value = Math.round(r * 255);
    if ($('rgbG')) $('rgbG').value = Math.round(g * 255);
    if ($('rgbB')) $('rgbB').value = Math.round(b * 255);
    if ($('hexInput')) $('hexInput').value = hex.toUpperCase();
    redrawColorWheel();
  }

  function pickWheel(e, forceMode) {
    const cv = wheelCanvas(); if (!cv) return;
    const rect = (wheelDrag && wheelRectCache) ? wheelRectCache : cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * cv.width;
    const y = ((e.clientY - rect.top) / rect.height) * cv.height;
    const g = wheelGeom(cv.width); const { cx, cy, R, innerR, d: dd } = g;
    const dx = x - cx, dy = y - cy; const dist = Math.hypot(dx, dy);
    const mode = forceMode || wheelMode;
    if (mode === 'ring') {
      wheelHue = ((-Math.atan2(dy, dx)) / (Math.PI * 2) + 1) % 1;
      wheelSat = Math.max(wheelSat, 0.08); wheelVal = Math.max(wheelVal, 0.1);
      K.setColor(hsvToHex(wheelHue, wheelSat, wheelVal)); return;
    }
    if (mode === 'bar') {
      wheelHue = K.clamp((x - g.bar.x) / g.bar.w, 0, 1);
      wheelSat = Math.max(wheelSat, 0.08); wheelVal = Math.max(wheelVal, 0.1);
      K.setColor(hsvToHex(wheelHue, wheelSat, wheelVal)); return;
    }
    if (mode === 'disc') {
      if (dist > R && !wheelDrag) return;
      wheelHue = ((-Math.atan2(dy, dx)) / (Math.PI * 2) + 1) % 1;
      wheelSat = K.clamp(dist / R, 0, 1); wheelVal = 1;
      K.setColor(hsvToHex(wheelHue, wheelSat, wheelVal)); return;
    }
    // Campo de saturación / valor
    if (g.style === 'barra-cuadrado') {
      wheelSat = K.clamp((x - g.sq.x) / g.sq.w, 0, 1);
      wheelVal = K.clamp(1 - (y - g.sq.y) / g.sq.h, 0, 1);
    } else if (g.style === 'triangulo') {
      const P = wheelTriPoints(g); const w = wheelBary(x, y, P.A, P.B, P.C);
      if (!w) return;
      if (!mode && (w.a < -0.02 || w.b < -0.02 || w.c < -0.02)) return;
      const v = K.clamp(w.a + w.b, 0, 1);
      wheelVal = v; wheelSat = v > 1e-6 ? K.clamp(w.a / v, 0, 1) : 0;
    } else if (g.square) {
      if (!mode && (Math.abs(dx) > dd || Math.abs(dy) > dd)) return;
      wheelSat = K.clamp((dx + dd) / (2 * dd), 0, 1);
      wheelVal = K.clamp(1 - (dy + dd) / (2 * dd), 0, 1);
    } else {
      const a = dx / dd, b = dy / dd;
      if (!mode && Math.abs(a) + Math.abs(b) > 1.02) return;
      wheelSat = K.clamp((a + b + 1) / 2, 0, 1); wheelVal = K.clamp(1 - (b - a + 1) / 2, 0, 1);
    }
    K.setColor(hsvToHex(wheelHue, wheelSat, wheelVal));
  }

  function loadPalettes() {
    try {
      const raw = JSON.parse(localStorage.getItem('krea:palettes') || 'null');
      if (Array.isArray(raw) && raw.length) {
        palettes = raw.filter((p) => p && typeof p.name === 'string' && Array.isArray(p.colors)).map((p) => ({ name: p.name, colors: p.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)) }));
      }
    } catch (e) {}
    const defaultPalettes = [
      { name: 'Básica', colors: K.PALETTE.slice() },
      { name: 'Esmeralda', colors: ['#052e2b', '#064e3b', '#065f46', '#047857', '#059669', '#10b981', '#34d399', '#6ee7b7', '#a7f3d0', '#d1fae5', '#14b8a6', '#0f766e'] },
      { name: 'Pizarra', colors: ['#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f1f5f9', '#ffffff', '#14171c', '#1c2129'] },
      { name: 'Cómic', colors: ['#111111', '#ffffff', '#ef4444', '#f97316', '#facc15', '#22c55e', '#0ea5e9', '#6366f1', '#ec4899', '#fda4af', '#fde68a', '#bae6fd'] },
      { name: 'Pastel', colors: ['#fecdd3', '#fed7aa', '#fef08a', '#bbf7d0', '#a5f3fc', '#bfdbfe', '#ddd6fe', '#f5d0fe', '#fce7f3', '#e7e5e4', '#d6d3d1', '#f5f5f4'] },
      { name: 'Tonos de piel', colors: ['#fff1e6', '#ffe0cc', '#f7c9a9', '#eab08c', '#d99a74', '#c6835c', '#a96a47', '#8a5237', '#6b3d29', '#4d2b1d', '#ffd9c7', '#e8b49a'] },
      { name: 'Anime', colors: ['#ffb7c5', '#ff8fa3', '#ffd6e0', '#a0e7e5', '#b4f8c8', '#a78bfa', '#7dd3fc', '#fde68a', '#fb7185', '#f472b6', '#60a5fa', '#c084fc'] },
      { name: 'Océano', colors: ['#0b2545', '#13315c', '#134074', '#1d5b91', '#2a7fb8', '#3fa7d6', '#6bc5e8', '#9be0f2', '#c9f0f7', '#e8f9fc', '#0f766e', '#14b8a6'] },
      { name: 'Atardecer', colors: ['#2b1b4d', '#4c2a72', '#7b3f8c', '#b4508f', '#e06d7e', '#f48b6b', '#fbb15c', '#ffd166', '#ffe6a7', '#fff3d6', '#ff8fa3', '#c9184a'] },
      { name: 'Sakura', colors: ['#fff5f8', '#ffe4ec', '#ffd0de', '#ffb7cd', '#ff9ebc', '#f78fb3', '#ec6f9a', '#d85a86', '#b84a72', '#8f3a5c', '#6e2d48', '#4f2034'] },
      { name: 'Neón', colors: ['#00f5d4', '#00bbf9', '#9b5de5', '#f15bb5', '#fee440', '#ff6b6b', '#39ff14', '#ff00a0', '#00e5ff', '#b026ff', '#ff9e00', '#faff00'] },
      { name: 'Retro', colors: ['#f4a261', '#e76f51', '#e9c46a', '#2a9d8f', '#264653', '#f6bd60', '#84a59d', '#f28482', '#6d6875', '#b5838d', '#ffcdb2', '#355070'] },
      { name: 'Tonos tierra', colors: ['#f5ebe0', '#e3d5ca', '#d5bdaf', '#c9ada7', '#b08968', '#9c6644', '#7f5539', '#6b4f3a', '#5c4033', '#4a3428', '#9a8c7a', '#d6c7b8'] },
      { name: 'Escala de grises', colors: ['#ffffff', '#f2f2f2', '#e0e0e0', '#c7c7c7', '#adadad', '#909090', '#737373', '#595959', '#404040', '#2b2b2b', '#171717', '#000000'] },
      { name: 'Joyas', colors: ['#0b6e4f', '#0a7e8c', '#1b4d89', '#3b2f8f', '#6a2c91', '#9c1f6b', '#c2185b', '#a61b1b', '#c76b16', '#d4a017', '#1f7a4d', '#0f9b8e'] },
      { name: 'Cálidos', colors: ['#fff3e0', '#ffe0b2', '#ffcc80', '#ffb74d', '#ffa726', '#ff8a65', '#ff7043', '#f4511e', '#e64a19', '#d84315', '#bf360c', '#ffd54f'] },
      { name: 'Fríos', colors: ['#e3f2fd', '#bbdefb', '#90caf9', '#64b5f6', '#42a5f5', '#2196f3', '#1e88e5', '#1976d2', '#1565c0', '#0d47a1', '#4dd0e1', '#26c6da'] },
      { name: 'Bosque', colors: ['#f1f8e9', '#dcedc8', '#c5e1a5', '#aed581', '#9ccc65', '#8bc34a', '#7cb342', '#689f38', '#558b2f', '#33691e', '#2e7d32', '#1b5e20'] },
      { name: 'Cyberpunk', colors: ['#0d0221', '#0f084b', '#26408b', '#a6cfd5', '#c2e7d9', '#ff2a6d', '#f706cf', '#05d9e8', '#01ffc3', '#ffb000', '#7b2ff7', '#ff3864'] },
      { name: 'Dulce', colors: ['#fff0f5', '#ffd6e8', '#ffc2d9', '#ffa8c9', '#ff8fb3', '#ffb38a', '#ffe29a', '#c8f7c5', '#a8e6cf', '#b5d8ff', '#d8c4ff', '#f5c6ff'] }
    ];
    palettes.forEach((p) => { if (p.name === 'Krea básica') p.name = 'Básica'; });
    if (!palettes.length) palettes = defaultPalettes.map((p) => ({ name: p.name, colors: p.colors.slice() }));
    else { const names = new Set(palettes.map((p) => p.name)); defaultPalettes.forEach((p) => { if (!names.has(p.name)) palettes.push({ name: p.name, colors: p.colors.slice() }); }); }
    if (activePaletteIndex >= palettes.length) activePaletteIndex = 0;
  }

  function savePalettes() {
    try { localStorage.setItem('krea:palettes', JSON.stringify(palettes)); } catch (e) {}
  }

  function renderPaletteSwatches() {
    const container = $('palette');
    if (!container) return;
    container.innerHTML = '';
    const p = palettes[activePaletteIndex] || palettes[0];
    if (!p) return;
    p.colors.forEach((color) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.style.background = color; b.title = color;
      b.addEventListener('click', () => K.setColor(color));
      container.appendChild(b);
    });
    const sel = $('paletteSelect');
    if (sel) sel.value = String(activePaletteIndex);
    try { document.dispatchEvent(new CustomEvent('krea:palettes')); } catch (e) {}
  }

  function renderPaletteManager() {
    const sel = $('paletteSelect');
    if (sel) {
      sel.innerHTML = '';
      palettes.forEach((p, i) => { const o = document.createElement('option'); o.value = String(i); o.textContent = p.name; sel.appendChild(o); });
      sel.value = String(activePaletteIndex);
    }
    renderPaletteSwatches();
  }

  function renderQRCode(text) {
    const cv = $('paletteQrCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    try {
      if (typeof window.qrcode !== 'function') throw new Error('QR no disponible');
      const qr = window.qrcode(0, 'M');
      qr.addData(text); qr.make();
      const n = qr.getModuleCount();
      const margin = 4; const cell = Math.floor((cv.width - margin * 2 * 2) / n);
      const offset = Math.floor((cv.width - cell * n) / 2);
      ctx.fillStyle = '#000000';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(offset + c * cell, offset + r * cell, cell, cell);
    } catch (e) {
      ctx.fillStyle = '#334155'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('QR no disponible; copia el código.', cv.width / 2, cv.height / 2);
    }
  }

  function openPaletteQR() {
    const p = palettes[activePaletteIndex];
    if (!p) return;
    const payload = JSON.stringify({ kreaPalette: 1, name: p.name, colors: p.colors });
    let code = '';
    try { code = 'KREAPAL:' + btoa(unescape(encodeURIComponent(payload))); } catch (e) { code = payload; }
    const dlg = $('paletteQrDialog');
    if ($('paletteCode')) $('paletteCode').value = code;
    renderQRCode(code);
    if (dlg) dlg.showModal();
  }

  function importPaletteCode() {
    const code = ($('paletteCode')?.value || '').trim();
    if (!code) { K.showToast('Pega un código de paleta'); return; }
    try {
      let json = code;
      if (code.startsWith('KREAPAL:')) json = decodeURIComponent(escape(atob(code.slice(8))));
      const data = JSON.parse(json);
      const colors = Array.isArray(data) ? data : (Array.isArray(data.colors) ? data.colors : null);
      if (!colors) throw new Error('formato');
      const valid = colors.filter((c) => /^#[0-9a-f]{6}$/i.test(String(c))).slice(0, 64);
      if (!valid.length) throw new Error('sin colores');
      const name = (data && data.name ? String(data.name) : 'Paleta importada').slice(0, 32) + (palettes.some((p) => p.name === String(data.name || 'Paleta importada')) ? ' (importada)' : '');
      palettes.push({ name, colors: valid });
      activePaletteIndex = palettes.length - 1;
      savePalettes(); renderPaletteManager(); syncColorControls();
      $('paletteQrDialog').close();
      K.showToast('Paleta importada');
    } catch (e) {
      K.showToast('Código de paleta no válido');
    }
  }

  function injectColorUI() {
    const pane = $('panelColor');
    if (!pane) return;
    const panel = pane.querySelector('.panel');
    if (!panel) return;
    panel.insertAdjacentHTML('beforeend', `
      <div class="color-wheel-wrap">
        <canvas id="colorWheel" width="230" height="230"></canvas>
        <div class="wheel-side">
          <label class="slider-row compact"><span>Valor</span><input id="wheelValue" type="range" min="0" max="100" value="100"><output id="wheelValueVal">100%</output></label>
          <div class="rgb-row">
            <label>R<input id="rgbR" type="number" min="0" max="255" value="31"></label>
            <label>G<input id="rgbG" type="number" min="0" max="255" value="41"></label>
            <label>B<input id="rgbB" type="number" min="0" max="255" value="55"></label>
          </div>
          <label class="field-row"><span>Hex</span><input id="hexInput" type="text" maxlength="7" value="#1F2937"></label>
          <p class="hint">Toca la rueda para elegir tono y saturación; ajusta el valor con el deslizador.</p>
        </div>
      </div>
      <div class="palette-manager">
        <label class="field-row"><span>Paleta</span><select id="paletteSelect" aria-label="Paleta activa"></select></label>
        <div class="palette-actions">
          <button id="paletteAddBtn" class="btn small" type="button">+ Color</button>
          <button id="paletteNewBtn" class="btn small" type="button">Nueva</button>
          <button id="paletteDelBtn" class="btn small" type="button">Borrar</button>
          <button id="paletteQrBtn" class="btn small" type="button">QR</button>
        </div>
      </div>`);
  }

  function bindColor() {
    injectColorUI();
    loadPalettes();
    renderPaletteManager();
    syncColorControls();
    document.addEventListener('krea:color', syncColorControls);
    const cv = $('colorWheel');
    const startWheel = (e) => {
      if (!cv) return;
      wheelDrag = true; try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      const rect = wheelRectCache = cv.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * cv.width, y = ((e.clientY - rect.top) / rect.height) * cv.height;
      const g = wheelGeom(cv.width); const dx = x - g.cx, dy = y - g.cy; const dist = Math.hypot(dx, dy);
      if (g.style === 'barra-cuadrado') {
        const inBar = x >= g.bar.x && x <= g.bar.x + g.bar.w && y >= g.bar.y - 6 && y <= g.bar.y + g.bar.h + 6;
        const inSq = x >= g.sq.x && x <= g.sq.x + g.sq.w && y >= g.sq.y && y <= g.sq.y + g.sq.h;
        if (inBar) wheelMode = 'bar'; else if (inSq) wheelMode = 'field'; else { wheelDrag = false; return; }
      } else if (g.style === 'disco') {
        if (dist <= g.R) wheelMode = 'disc'; else { wheelDrag = false; return; }
      } else if (dist >= g.innerR && dist <= g.R) wheelMode = 'ring';
      else if (g.triangle) {
        const P = wheelTriPoints(g); const w = wheelBary(x, y, P.A, P.B, P.C);
        if (w && w.a >= -0.02 && w.b >= -0.02 && w.c >= -0.02) wheelMode = 'field'; else { wheelDrag = false; return; }
      } else if (g.square ? (Math.abs(dx) <= g.d && Math.abs(dy) <= g.d) : (Math.abs(dx / g.d) + Math.abs(dy / g.d) <= 1.02)) wheelMode = 'field';
      else { wheelDrag = false; return; }
      pickWheel(e, wheelMode);
    };
    cv?.addEventListener('pointerdown', startWheel);
    cv?.addEventListener('pointermove', (e) => { if (wheelDrag) pickWheel(e, wheelMode); });
    cv?.addEventListener('pointerup', () => { wheelDrag = false; wheelMode = null; wheelRectCache = null; });
    cv?.addEventListener('pointercancel', () => { wheelDrag = false; wheelMode = null; wheelRectCache = null; });
    $('wheelValue')?.addEventListener('input', (e) => {
      const v = +e.target.value / 100;
      $('wheelValueVal').textContent = e.target.value + '%';
      const [h, s] = hexToHsv(K.state.color);
      K.setColor(hsvToHex(h, s, v));
    });
    ['rgbR', 'rgbG', 'rgbB'].forEach((id) => $(id)?.addEventListener('change', () => {
      const r = K.clamp(parseInt($('rgbR').value, 10) || 0, 0, 255);
      const g = K.clamp(parseInt($('rgbG').value, 10) || 0, 0, 255);
      const b = K.clamp(parseInt($('rgbB').value, 10) || 0, 0, 255);
      K.setColor(K.rgbToHex(r, g, b));
    }));
    $('hexInput')?.addEventListener('change', (e) => {
      let v = e.target.value.trim(); if (!v.startsWith('#')) v = '#' + v;
      if (/^#[0-9a-fA-F]{6}$/.test(v)) K.setColor(v.toLowerCase()); else syncColorControls();
    });
    $('paletteSelect')?.addEventListener('change', (e) => { activePaletteIndex = +e.target.value || 0; renderPaletteSwatches(); });
    $('paletteAddBtn')?.addEventListener('click', () => {
      const p = palettes[activePaletteIndex]; if (!p) return;
      if (!p.colors.includes(K.state.color)) { p.colors.push(K.state.color); savePalettes(); renderPaletteSwatches(); K.showToast('Color añadido a la paleta'); }
      else K.showToast('El color ya está en la paleta');
    });
    $('paletteNewBtn')?.addEventListener('click', async () => {
      const name = window.KreaUI && window.KreaUI.askText
        ? await window.KreaUI.askText({ title: 'Nueva paleta', message: 'Nombre de la nueva paleta:', value: 'Mi paleta', okText: 'Crear', maxLength: 32 })
        : prompt('Nombre de la nueva paleta:', 'Mi paleta');
      if (name === null) return;
      const clean = name.trim().slice(0, 32) || 'Mi paleta';
      palettes.push({ name: clean, colors: [K.state.color] });
      activePaletteIndex = palettes.length - 1;
      savePalettes(); renderPaletteManager(); K.showToast('Paleta creada');
    });
    $('paletteDelBtn')?.addEventListener('click', async () => {
      if (palettes.length <= 1) { K.showToast('Debe quedar al menos una paleta'); return; }
      const p = palettes[activePaletteIndex];
      const ok = window.KreaUI && window.KreaUI.askConfirm
        ? await window.KreaUI.askConfirm(`¿Eliminar la paleta "${p.name}"?`, { title: 'Eliminar paleta', okText: 'Eliminar', danger: true })
        : confirm(`¿Eliminar la paleta "${p.name}"?`);
      if (!ok) return;
      palettes.splice(activePaletteIndex, 1);
      activePaletteIndex = Math.max(0, activePaletteIndex - 1);
      savePalettes(); renderPaletteManager();
    });
    $('paletteQrBtn')?.addEventListener('click', openPaletteQR);
    $('paletteImportBtn')?.addEventListener('click', importPaletteCode);
    $('paletteCopyBtn')?.addEventListener('click', async () => {
      const code = $('paletteCode')?.value || '';
      try { await navigator.clipboard.writeText(code); K.showToast('Código copiado'); }
      catch (e) { $('paletteCode')?.select(); document.execCommand && document.execCommand('copy'); K.showToast('Selecciona y copia el código'); }
    });
  }

  // =========================================================================
  // Pantalla completa (botón flecha abajo): oculta sliders y transparenta barras
  // =========================================================================
  let uiTransparent = false, fsHistoryPushed = false;
  function toggleUiTransparent(force) {
    uiTransparent = typeof force === 'boolean' ? force : !uiTransparent;
    const ed = K.el.editorScreen;
    if (ed) ed.classList.toggle('ui-transparent', uiTransparent);
    const exit = $('exitZenBtn'); if (exit) exit.classList.add('hidden');
    if (uiTransparent) {
      closePopups();
      if (!fsHistoryPushed) { try { history.pushState({ kreaFullscreen: true }, ''); fsHistoryPushed = true; } catch (e) {} }
      // Fullscreen nativo solo en tablet/PC; en Android priorizamos transparencia sin barras del sistema
      if (window.innerWidth >= 1024) {
        try { if (document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
      }
    } else {
      if (fsHistoryPushed) {
        fsHistoryPushed = false;
        try { if (history.state && history.state.kreaFullscreen) history.back(); } catch (e) {}
      }
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) {}
    }
    syncFullscreenToggleBtn();
    requestAnimationFrame(() => { try { K.fitCanvas(); K.renderOverlay(); drawAux(); } catch (e) {} });
  }
  // La flecha de la barra inferior es el botón de modo toggle (transparentar la
  // interfaz para dibujar a pantalla completa): ↓ normal / ↑ en modo toggle.
  function syncFullscreenToggleBtn() {
    const btn = $('fullScreenBtn'); if (!btn) return;
    btn.classList.toggle('active', uiTransparent);
    btn.setAttribute('aria-pressed', uiTransparent ? 'true' : 'false');
    const label = uiTransparent ? 'Salir del modo toggle (mostrar interfaz)' : 'Modo toggle (transparentar interfaz)';
    btn.title = label; btn.setAttribute('aria-label', label);
    const use = btn.querySelector('svg use'); if (use) use.setAttribute('href', uiTransparent ? '#i-arrow-up' : '#i-arrow-down');
    if (document.activeElement === btn) { try { btn.blur(); } catch (e) {} }
  }
  function toggleZen(force) { toggleUiTransparent(force); }
  function isZen() { return uiTransparent; }

  // 5.º botón de la barra inferior: muestra/oculta SOLO los sliders flotantes
  // (grosor/opacidad) sin ocultar ni transparentar el resto de la interfaz.
  function toggleSlidersFree(force) {
    const ws = K.el.workspace; if (!ws) return;
    const collapsed = typeof force === 'boolean' ? force : !ws.classList.contains('sliders-collapsed');
    ws.classList.toggle('sliders-collapsed', collapsed);
    const btn = $('fullScreenBtn');
    if (btn) {
      btn.classList.toggle('active', collapsed);
      btn.setAttribute('aria-pressed', collapsed ? 'true' : 'false');
      btn.title = collapsed ? 'Mostrar sliders' : 'Ocultar sliders';
      btn.setAttribute('aria-label', collapsed ? 'Mostrar sliders de grosor y opacidad' : 'Ocultar sliders de grosor y opacidad');
      const use = btn.querySelector('svg use');
      if (use) use.setAttribute('href', collapsed ? '#i-arrow-up' : '#i-arrow-down');
      if (document.activeElement === btn) { try { btn.blur(); } catch (e) {} }
    }
    setTimeout(() => { try { K.fitCanvas(); K.renderOverlay(); drawAux(); } catch (e) {} }, 0);
  }

  function bindFullscreen() {
    syncFullscreenToggleBtn();
    $('fullScreenBtn')?.addEventListener('click', () => toggleUiTransparent());
    $('exitZenBtn')?.addEventListener('click', () => toggleUiTransparent(false));
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && uiTransparent) toggleUiTransparent(false); });
    window.addEventListener('popstate', () => { if (fsHistoryPushed && uiTransparent) { fsHistoryPushed = false; toggleUiTransparent(false); } });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && uiTransparent && !document.querySelector('dialog[open]')) { e.preventDefault(); toggleUiTransparent(false); }
    });
  }

  // =========================================================================
  // Popups: cierre global, teclado y botones de cabecera
  // =========================================================================
  function bindGlobalPopups() {
    document.addEventListener('click', (e) => {
      if (!openPopupId) return;
      if (e.target.closest('.popup-panel')) return;
      const trigger = e.target.closest('#viewMenuBtn,#selectionMenuBtn,#stabilizerBtn,#shapeToolBtn,#rulerBtn,#backMenuBtn');
      if (trigger) return;
      closePopups();
    });
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-popup-close]')) { closePopups(); }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openPopupId) { closePopups(); }
    });
    // Cerrar al abrir otra ventana flotante desde la barra inferior
    ['railBrushBtn', 'railLayersBtn', 'railColorBtn', 'toolPaletteBtn'].forEach((id) => {
      $(id)?.addEventListener('click', () => { if (openPopupId) closePopups(); });
    });
  }

  // =========================================================================
  // Inicialización
  // =========================================================================
  function init() {
    buildFeatureUI();
    injectLayerControls();
    bindView();
    bindSelectionMenu();
    bindStabilizer();
    bindShape();
    bindRuler();
    bindMaterials();
    bindText();
    bindLayerExtras();
    bindColor();
    bindFullscreen();
    bindGlobalPopups();
    $('textConfirmBtn')?.addEventListener('click', confirmText);

    // El coral de la interfaz: botones de la barra inferior y acciones ya existentes
    $('railColorBtn')?.addEventListener('click', () => { closePopups(); setTimeout(syncColorControls, 60); });
    document.querySelectorAll('.sheet-tab').forEach((b) => b.addEventListener('click', () => { if (b.dataset.panelTab === 'color') setTimeout(syncColorControls, 60); }));

    K.hooks.afterRender = drawAux;
    setTimeout(() => { applyViewSettings(); syncColorControls(); }, 300);
    document.addEventListener('krea:render', () => { /* hook afterRender ya se encarga */ });
  }

  window.__kreaOpenMaterials3D = () => { matState.tab = '3d'; openMaterialsDialog(); };
  window.KreaUI = {
    $, sleep, downloadBlob, canvasToBlob, dataURLToBlob, safeName,
    viewState, applyViewSettings, saveView, drawAux, showPopup, closePopups, popupButtons, getOpenPopup: () => openPopupId,
    MATERIALS, MANGA_TEMPLATES, makeMaterialCard, addGeneratedLayer, exportActiveLayerPng,
    rgbToHsv, hsvToRgb, hexToHsv, hsvToHex, syncColorControls, redrawColorWheel,
    getColorWheelStyle, setColorWheelStyle,
    getPalettes: () => palettes, getActivePaletteIndex: () => activePaletteIndex,
    commitPalettes: () => { savePalettes(); renderPaletteManager(); },
    setActivePaletteIndex: (i) => { const n = Math.max(0, palettes.length - 1); activePaletteIndex = Math.max(0, Math.min(n, Math.round(+i || 0))); savePalettes(); renderPaletteManager(); },
    openPaletteQR,
    toggleZen, toggleUiTransparent, isZen
  };

  init();
})();
