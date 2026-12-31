(() => {
  'use strict';
  // =========================================================================
  // Panel Capa v3 (paridad ibisPaint): menú +, rail de acciones, menú ⋮,
  // capas vectoriales / 3D / ajuste / texto, rasterizar y hoja de ajuste.
  // =========================================================================
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) return;
  const $ = U.$;
  const clamp = K.clamp;
  const toast = (m) => K.showToast(m);
  let built = false;
  let refreshPanel = () => {};

  const panel = () => document.querySelector('#panelLayers .layers-panel');
  const layerOpen = () => {
    const sb = $('sidebarPanel'); const ed = K.el.editorScreen;
    return !!(sb && sb.classList.contains('open') && ed && !ed.classList.contains('hidden'));
  };
  const notify = (kind) => { try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: kind || 'structure' } })); } catch (e) {} };
  const afterStructure = (msg) => {
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    notify('structure');
    if (msg) toast(msg);
    refreshPanel();
  };
  const afterPixels = (layer, before, msg) => {
    const doc = K.state.doc;
    K.pushPixelHistory(layer, before, 0, 0, doc.width, doc.height);
    K.renderComposite(); K.updateLayerThumbnails(); K.markDirty();
    if (msg) toast(msg);
    refreshPanel();
  };

  // ---------------- Capas nuevas ----------------
  function insertAbove(layer, name) {
    const doc = K.state.doc; const act = K.activeLayer();
    const idx = doc.layers.indexOf(act);
    const folder = act && act.folder ? act.folder : null;
    if (folder) layer.folder = folder;
    layer.name = name || layer.name;
    doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, layer);
    doc.activeLayerId = layer.id;
    if (K.normalizeFolders) K.normalizeFolders(doc);
    return layer;
  }
  function addVectorLayer() {
    if (!K.state.doc) return;
    const before = K.captureLayerState();
    const layer = insertAbove(K.makeLayer('Capa vectorial ' + (K.state.doc.layers.length + 1)), null);
    layer.type = 'vector';
    K.pushStructuralHistory(before);
    afterStructure('Capa vectorial añadida');
  }
  function addFolderLayer() {
    if (!K.state.doc) return;
    const doc = K.state.doc;
    const before = K.captureLayerState();
    let n = 1; const names = new Set(doc.layers.map((l) => l.folder).filter(Boolean));
    while (names.has('Carpeta ' + n)) n++;
    const fname = 'Carpeta ' + n;
    // En ibisPaint «Añadir carpeta» crea una carpeta vacía justo encima de la capa seleccionada
    const folderLayer = K.makeLayer(fname);
    folderLayer.type = 'folder'; folderLayer.folder = fname;
    const act = K.activeLayer();
    const idx = doc.layers.indexOf(act);
    doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, folderLayer);
    doc.activeLayerId = folderLayer.id;
    if (K.normalizeFolders) K.normalizeFolders(doc);
    K.pushStructuralHistory(before);
    afterStructure(fname + ' añadida (arrastra capas sobre la carpeta o pulsa + con la carpeta seleccionada)');
  }
  function addFromFolderLayer() {
    const doc = K.state.doc; if (!doc) return;
    const folder = K.activeLayer();
    if (!folder || folder.type !== 'folder') { toast('Selecciona una carpeta'); return; }
    const key = folder.folder || folder.name;
    const kids = doc.layers.filter((l) => l !== folder && l.type !== 'folder' && l.folder === key);
    if (!kids.length) { toast('La carpeta está vacía'); return; }
    const before = K.captureLayerState();
    const comp = K.createCanvas(doc.width, doc.height); const cctx = comp.getContext('2d');
    kids.forEach((l) => { if (l.visible === false) return; cctx.save(); cctx.globalAlpha = clamp(l.opacity == null ? 1 : l.opacity, 0, 1); cctx.globalCompositeOperation = K.resolveBlend(l.blend); cctx.drawImage(l.canvas, 0, 0); cctx.restore(); });
    const layer = K.makeLayer(folder.name + ' · combinada');
    layer.ctx.drawImage(comp, 0, 0);
    const fi = doc.layers.indexOf(folder);
    doc.layers.splice(fi + 1, 0, layer);
    doc.activeLayerId = layer.id;
    K.pushStructuralHistory(before);
    afterStructure('Nueva capa creada desde la carpeta ' + folder.name);
  }
  function mergeDownSmart() {
    const doc = K.state.doc; const layer = K.activeLayer(); if (!doc || !layer) return;
    if (layer.type === 'folder') { toast('Selecciona una capa para combinar hacia abajo'); return; }
    const arr = doc.layers; const i = arr.indexOf(layer);
    if (i < 0) return;
    const myFolder = layer.folder || null;
    let bi = -1;
    for (let j = i - 1; j >= 0; j--) { const b = arr[j]; if (b.type === 'folder') continue; if (myFolder && b.folder === myFolder) continue; bi = j; break; }
    if (bi < 0) { toast('No hay una capa inferior para combinar'); return; }
    const below = arr[bi];
    if (below.locked || layer.locked) { toast('Desbloquea las capas para combinarlas'); return; }
    if (below.type === 'adjust' || below.type === '3d' || below.type === 'vector') { toast('No se puede combinar sobre ese tipo de capa'); return; }
    const before = K.captureLayerState();
    below.ctx.save(); below.ctx.globalAlpha = clamp(layer.opacity, 0, 1); below.ctx.globalCompositeOperation = K.resolveBlend(layer.blend);
    if (layer.visible) below.ctx.drawImage(layer.canvas, 0, 0);
    below.ctx.restore();
    arr.splice(i, 1);
    doc.activeLayerId = below.id;
    if (K.normalizeFolders) K.normalizeFolders(doc);
    K.pushStructuralHistory(before);
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    notify('structure'); toast('Capas combinadas hacia abajo'); refreshPanel();
  }
  function add3DLayer() {
    if (!K.state.doc) return;
    if (window.Krea3D && typeof window.Krea3D.createEmptyLayer === 'function') { window.Krea3D.createEmptyLayer(); return; }
    const before = K.captureLayerState();
    const layer = K.makeLayer('3D'); layer.type = '3d'; layer.model3d = null;
    const doc = K.state.doc; const idx = doc.layers.indexOf(K.activeLayer());
    doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, layer); doc.activeLayerId = layer.id;
    K.pushStructuralHistory(before);
    afterStructure('Capa 3D añadida');
  }
  function addAdjustLayer() {
    if (!K.state.doc) return;
    const before = K.captureLayerState();
    const layer = K.makeLayer('Ajuste · Brillo');
    layer.type = 'adjust'; layer.adjust = { kind: 'brightness', params: { v: 20 } };
    insertAbove(layer, null);
    K.pushStructuralHistory(before);
    afterStructure('Capa de ajuste añadida');
    openAdjustDialog();
  }
  function addCanvasCaptureLayer() {
    if (!K.state.doc) return;
    const doc = K.state.doc;
    const before = K.captureLayerState();
    const comp = K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: false });
    const layer = K.makeLayer('Capa del lienzo');
    layer.ctx.drawImage(comp, 0, 0);
    insertAbove(layer, null);
    K.pushStructuralHistory(before);
    afterStructure('Capa creada desde el lienzo');
  }

  // ---------------- Acciones de capa ----------------
  function requireActive() {
    const layer = K.activeLayer();
    if (!layer) { toast('Selecciona una capa'); return null; }
    if (layer.locked) { toast('La capa está bloqueada'); return null; }
    if (layer.type === 'folder') { toast('Selecciona una capa de dibujo'); return null; }
    return layer;
  }
  function clearActiveLayer() {
    const layer = requireActive(); if (!layer) return;
    const doc = K.state.doc; const before = K.copyCanvas(layer.canvas);
    layer.ctx.save(); layer.ctx.setTransform(1, 0, 0, 1, 0, 0); layer.ctx.globalAlpha = 1; layer.ctx.globalCompositeOperation = 'source-over';
    layer.ctx.clearRect(0, 0, doc.width, doc.height); layer.ctx.restore();
    if (layer.type === 'text') layer.textData = null;
    afterPixels(layer, before, 'Capa limpiada');
  }
  function invertActiveLayer() {
    const layer = requireActive(); if (!layer) return;
    const doc = K.state.doc; const before = K.copyCanvas(layer.canvas);
    const img = layer.ctx.getImageData(0, 0, doc.width, doc.height); const d = img.data;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
    layer.ctx.putImageData(img, 0, 0);
    afterPixels(layer, before, 'Colores de la capa invertidos');
  }
  function flipActiveLayer(dir) {
    const layer = requireActive(); if (!layer) return;
    const doc = K.state.doc, w = doc.width, h = doc.height; const before = K.copyCanvas(layer.canvas);
    const tmp = K.copyCanvas(layer.canvas);
    const ctx = layer.ctx;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    ctx.translate(dir === 'h' ? w : 0, dir === 'v' ? h : 0);
    ctx.scale(dir === 'h' ? -1 : 1, dir === 'v' ? -1 : 1);
    ctx.drawImage(tmp, 0, 0); ctx.restore();
    afterPixels(layer, before, dir === 'h' ? 'Capa volteada horizontalmente' : 'Capa volteada verticalmente');
  }
  function rasterizeLayer(layer, silent) {
    if (!layer) return false;
    if (!layer.type || layer.type === 'raster') { if (!silent) toast('La capa ya es raster'); return false; }
    if (layer.type === '3d' || layer.type === 'adjust' || layer.type === 'folder') { if (!silent) toast('Esta capa no se puede rasterizar'); return false; }
    const before = K.captureLayerState();
    layer.type = 'raster'; layer.textData = null; layer.model3d = null;
    K.pushStructuralHistory(before);
    afterStructure(silent ? null : 'Capa rasterizada');
    return true;
  }
  function whiteToTransparent(mode) {
    const layer = requireActive(); if (!layer) return;
    const doc = K.state.doc; const w = doc.width, h = doc.height; const before = K.copyCanvas(layer.canvas);
    const img = layer.ctx.getImageData(0, 0, w, h); const d = img.data;
    let changed = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
      const a = Math.round(d[i + 3] * (1 - lum));
      if (a !== d[i + 3]) changed++;
      d[i + 3] = a;
      if (mode === 'gray') { d[i] = d[i + 1] = d[i + 2] = 0; }
    }
    layer.ctx.putImageData(img, 0, 0);
    afterPixels(layer, before, changed ? (mode === 'gray' ? 'Blanco a transparente (escala de grises)' : 'Blanco a transparente (color)') : 'No había zonas blancas que convertir');
  }
  function selectLayerOpacity() {
    const layer = requireActive(); if (!layer) return;
    const doc = K.state.doc; const w = doc.width, h = doc.height;
    const d = layer.ctx.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h); let count = 0;
    for (let i = 0, px = 0; i < d.length; i += 4, px++) { if (d[i + 3] > 8) { mask[px] = 1; count++; } }
    if (!count) { toast('La capa está vacía'); return; }
    const mc = K.maskCanvasFromBitmap(mask, w, h);
    K.combineSelectionMask(mc, 'new');
    toast('Opacidad de la capa convertida en selección');
  }
  function renameActiveLayer() {
    const row = document.querySelector('#layerList .layer-item.active .layer-name');
    if (!row) return;
    row.focus();
    const r = document.createRange(); r.selectNodeContents(row);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }

  // ---------------- Hoja de capa de filtro/ajuste en vivo ----------------
  function liveAdjustDefs() {
    try { if (window.KreaIO && typeof window.KreaIO.getLiveFilterDefs === 'function') { const a = window.KreaIO.getLiveFilterDefs(); if (a && a.length) return a; } } catch (e) {}
    return [
      { id: 'brightness', name: 'Brillo', group: 'Tonal', params: [{ k: 'v', label: 'Brillo', type: 'range', min: -100, max: 100, step: 1, val: 20 }] },
      { id: 'contrast', name: 'Contraste', group: 'Tonal', params: [{ k: 'v', label: 'Contraste', type: 'range', min: -100, max: 100, step: 1, val: 25 }] },
      { id: 'hsl', name: 'Tono / Saturación / Luminosidad', group: 'Tonal', params: [{ k: 'h', label: 'Tono', type: 'range', min: -180, max: 180, step: 1, val: 0 }, { k: 's', label: 'Saturación', type: 'range', min: -100, max: 100, step: 1, val: 20 }, { k: 'l', label: 'Luminosidad', type: 'range', min: -100, max: 100, step: 1, val: 0 }] }
    ];
  }
  function adjustNorm(adj) {
    try { if (window.KreaIO && typeof window.KreaIO.normalizeLiveAdjust === 'function') return window.KreaIO.normalizeLiveAdjust(adj); } catch (e) {}
    const kind = (adj && adj.kind) || 'brightness';
    return { id: (kind === 'saturation' || kind === 'hue') ? 'hsl' : kind, params: {} };
  }
  function ensureAdjustDialog() {
    if ($('adjustDialog')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="adjustDialog" class="dialog parity-sheet lp-adjust-dialog">
        <div class="ps-head"><h2>Capa de filtro / ajuste en vivo</h2><button type="button" class="icon-btn dialog-close" data-close="adjustDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body lp-adjust-body">
          <label class="lp-adjust-row"><span>Filtro / ajuste</span>
            <select id="adjustKind" aria-label="Filtro o ajuste en vivo"></select>
          </label>
          <div id="adjustParams" class="lp-adjust-params"></div>
          <p class="hint">Se aplica en tiempo real a las capas inferiores sin modificar sus píxeles (65 filtros locales). La opacidad de la capa mezcla el efecto.</p>
        </div>
        <div class="ps-foot"><button type="button" class="btn ghost" id="adjustResetBtn">Restablecer</button><button type="button" class="btn ghost" data-close="adjustDialog">Cancelar</button><button type="button" class="btn primary" id="adjustApplyBtn">Aplicar</button></div>
      </dialog>`);
    const sel = $('adjustKind');
    const defs = liveAdjustDefs();
    const groups = {};
    defs.forEach((d) => { const g = d.group || 'Otros'; (groups[g] = groups[g] || []).push(d); });
    sel.innerHTML = Object.entries(groups).map(([g, items]) => `<optgroup label="${g}">` + items.map((d) => `<option value="${d.id}">${d.name}</option>`).join('') + '</optgroup>').join('');
    let currentDef = defs.find((d) => d.id === 'brightness') || defs[0];
    let currentParams = {};
    const buildParams = (def, values) => {
      currentDef = def || { id: '', params: [] };
      currentParams = {};
      const host = $('adjustParams'); host.innerHTML = '';
      if (!currentDef.params || !currentDef.params.length) { host.innerHTML = '<p class="hint lp-adjust-noparam">Sin parámetros: se aplica directamente.</p>'; return; }
      (currentDef.params || []).forEach((p) => {
        const val = values && values[p.k] != null ? values[p.k] : p.val;
        currentParams[p.k] = val;
        if (p.type === 'check') {
          host.insertAdjacentHTML('beforeend', `<label class="check-row lp-adjust-check"><input type="checkbox" data-pk="${p.k}" ${val !== false ? 'checked' : ''}><span>${p.checkLabel || p.label || p.k}</span></label>`);
        } else if (p.type === 'select') {
          const opts = (p.options || []).map((o) => `<option value="${o[0]}" ${String(o[0]) === String(val) ? 'selected' : ''}>${o[1]}</option>`).join('');
          host.insertAdjacentHTML('beforeend', `<label class="lp-adjust-row lp-adjust-select"><span>${p.label || p.k}</span><select data-pk="${p.k}">${opts}</select></label>`);
        } else if (p.type === 'color') {
          host.insertAdjacentHTML('beforeend', `<label class="lp-adjust-row lp-adjust-color"><span>${p.label || p.k}</span><input type="color" data-pk="${p.k}" value="${val || '#000000'}"></label>`);
        } else {
          host.insertAdjacentHTML('beforeend', `<div class="lp-adjust-param"><div class="lp-slider-head"><span>${p.label || p.k}</span><output data-out="${p.k}">${val}</output></div><input type="range" data-pk="${p.k}" min="${p.min}" max="${p.max}" step="${p.step || 1}" value="${val}" aria-label="${p.label || p.k}"></div>`);
        }
      });
    };
    const readParam = (t) => {
      const k = t.dataset.pk; if (!k) return;
      currentParams[k] = t.type === 'checkbox' ? t.checked : (t.type === 'range' ? +t.value : t.value);
      const out = $('adjustParams').querySelector(`[data-out="${k}"]`); if (out) out.textContent = String(currentParams[k]);
    };
    $('adjustParams').addEventListener('input', (e) => readParam(e.target));
    $('adjustParams').addEventListener('change', (e) => readParam(e.target));
    sel.addEventListener('change', () => { const def = defs.find((d) => d.id === sel.value) || defs[0]; buildParams(def, null); });
    $('adjustResetBtn').addEventListener('click', () => { const def = defs.find((d) => d.id === sel.value) || defs[0]; buildParams(def, null); });
    $('adjustApplyBtn').addEventListener('click', () => {
      const layer = K.activeLayer();
      if (!layer || layer.type !== 'adjust') { $('adjustDialog').close(); return; }
      const id = sel.value; const def = defs.find((d) => d.id === id) || defs[0];
      layer.adjust = { kind: id, params: JSON.parse(JSON.stringify(currentParams)) };
      layer.name = 'Ajuste · ' + (def.name || id);
      K.rebuildLayerList(); K.updateLayerThumbnails(); K.renderComposite(); K.markDirty(); refreshPanel();
      $('adjustDialog').close();
      toast('Capa de filtro en vivo actualizada');
    });
    window.__kreaBuildAdjust = (id, params) => { sel.value = id; const def = defs.find((d) => d.id === id) || defs[0]; buildParams(def, params || null); };
  }
  function openAdjustDialog() {
    ensureAdjustDialog();
    const layer = K.activeLayer(); const dlg = $('adjustDialog');
    const norm = adjustNorm(layer && layer.adjust ? layer.adjust : { kind: 'brightness', value: 20 });
    if (window.__kreaBuildAdjust) window.__kreaBuildAdjust(norm.id, norm.params);
    if (!dlg.open) dlg.showModal();
  }

  // ---------------- Diálogo Rasterizar (bloqueo alfa en capa vectorial/texto) ----------------
  function ensureRasterizeDialog() {
    if ($('rasterizeDialog')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="rasterizeDialog" class="parity-alert">
        <h3>Rasterizar</h3>
        <p>La función de bloqueo alfa no se puede utilizar en una capa vectorial. ¿Desea rasterizar la capa actual?</p>
        <div class="parity-alert-actions"><button type="button" id="rasterizeCancelBtn">Cancelar</button><button type="button" id="rasterizeOkBtn">Aceptar</button></div>
      </dialog>`);
    $('rasterizeCancelBtn').addEventListener('click', () => $('rasterizeDialog').close());
    $('rasterizeOkBtn').addEventListener('click', () => { const cb = $('rasterizeDialog')._cb; $('rasterizeDialog').close(); if (typeof cb === 'function') cb(); });
    $('rasterizeDialog').addEventListener('click', (e) => { const d = $('rasterizeDialog'); if (e.target === d) d.close(); });
  }
  function requestRasterize(layer, cb) {
    ensureRasterizeDialog();
    const dlg = $('rasterizeDialog');
    dlg._cb = cb;
    if (!dlg.open) dlg.showModal();
  }

  // ---------------- Popovers y menús ----------------
  function closePops() {
    $('layerAddMenu')?.classList.add('hidden');
    $('layerMenuPop')?.classList.add('hidden');
  }
  function openAddMenu(anchorBtn) {
    const menu = $('layerAddMenu'); if (!menu) return;
    const wasHidden = menu.classList.contains('hidden');
    closePops();
    if (!wasHidden) return;
    const layer = K.activeLayer();
    const isFolder = !!(layer && layer.type === 'folder');
    // Menú de «Añade una Capa Especial»: con una carpeta seleccionada aparece «Añade una Capa desde la Carpeta» y «Clonar carpeta»
    const fromFolderItem = menu.querySelector('[data-addlayer="from-folder"]');
    if (fromFolderItem) fromFolderItem.classList.toggle('hidden-special', !isFolder);
    const cloneLabel = menu.querySelector('[data-addlayer="clone"] span');
    if (cloneLabel) cloneLabel.textContent = isFolder ? 'Clonar carpeta' : 'Clonar capa';
    menu.classList.remove('hidden');
    const anchor = anchorBtn || $('layerSpecialBtn');
    anchor?.classList.add('active');
    const pEl = panel();
    if (pEl && anchor) {
      const pr = pEl.getBoundingClientRect(), br = anchor.getBoundingClientRect();
      const mw = menu.offsetWidth || 320, mh = menu.offsetHeight || 300;
      menu.style.left = Math.round(clamp(br.left - pr.left, 8, Math.max(8, pr.width - mw - 8))) + 'px';
      menu.style.top = Math.max(8, Math.round(br.top - pr.top - mh - 6)) + 'px';
    }
  }
  function openMoreMenu() {
    const menu = $('layerMenuPop'); if (!menu) return;
    menu.classList.remove('hidden');
    const pEl = panel(), btn = document.querySelector('#lpRail [data-lp="more"]');
    if (pEl && btn) {
      const pr = pEl.getBoundingClientRect(), br = btn.getBoundingClientRect();
      const mw = menu.offsetWidth || 320, mh = menu.offsetHeight || 360;
      menu.style.left = Math.max(6, Math.round(br.left - pr.left - mw - 6)) + 'px';
      menu.style.right = 'auto';
      menu.style.top = Math.round(clamp(br.top - pr.top + br.height - mh * 0.55, 8, Math.max(8, pr.height - mh - 8))) + 'px';
    }
  }

  // ---------------- Eventos ----------------
  function bind() {
    const p = panel(); if (!p || built) return; built = true;
    ensureRasterizeDialog();
    K.hooks.requestRasterize = requestRasterize;

    // Previsualización de la capa activa
    const refresh = () => {
      const cv = $('layerPanelPreview'); const layer = K.activeLayer(); if (!cv) return;
      const ctx = cv.getContext('2d'); const s = cv.width;
      ctx.clearRect(0, 0, s, s);
      const doc = K.state.doc; if (!doc || !layer) return;
      ctx.fillStyle = '#c9ccd1'; ctx.fillRect(0, 0, s, s);
      const sc = Math.min(s / doc.width, s / doc.height);
      const dw = doc.width * sc, dh = doc.height * sc, ox = (s - dw) / 2, oy = (s - dh) / 2;
      ctx.fillStyle = '#e9ebee'; ctx.fillRect(ox, oy, dw, dh);
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = clamp(layer.opacity, 0, 1) * (layer.visible ? 1 : 0.35);
      try { ctx.drawImage(layer.canvas, ox, oy, dw, dh); } catch (e) {}
      ctx.restore();
      if (layer.type === 'adjust') {
        ctx.save(); ctx.fillStyle = 'rgba(59,130,246,.85)'; ctx.font = '600 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('FX', s / 2, s / 2); ctx.restore();
      }
      syncStates();
    };
    window.__kreaLayerRefresh = refresh;
    refreshPanel = refresh;

    const syncStates = () => {
      const layer = K.activeLayer(); if (!layer) return;
      $('lpAlphaBtn')?.classList.toggle('active', !!layer.alphaLock);
      $('lpAlphaBtn')?.classList.toggle('is-disabled', layer.type === 'folder');
      $('lpMergeDownBtn')?.classList.toggle('active', !!layer.clipped);
      const label = $('layerBlendBtnLabel'); if (label) label.textContent = K.BLEND_NAMES[layer.blend] || 'Normal';
      const blend = $('layerBlend'); if (blend && blend.value !== layer.blend) blend.value = layer.blend;
      const opv = $('layerOpacityVal'); const opi = $('layerOpacity');
      if (opi && document.activeElement !== opi) opi.value = String(Math.round(layer.opacity * 100));
      if (opv) opv.textContent = Math.round(layer.opacity * 100) + '%';
      const pill = $('edit3dLayerBtn'); if (pill) pill.classList.toggle('hidden', layer.type !== '3d');
      const rmenu = $('layerMenuPop'); if (rmenu) { const ras = rmenu.querySelector('[data-lmenu="rasterize"]'); if (ras) ras.classList.toggle('disabled', !layer.type || layer.type === 'raster' || layer.type === '3d' || layer.type === 'adjust' || layer.type === 'folder'); const lk = rmenu.querySelector('[data-lmenu="lock"]'); if (lk) lk.textContent = layer.locked ? 'Desbloquear capa' : 'Bloquear capa'; const so = rmenu.querySelector('[data-lmenu="solo"]'); if (so) so.textContent = layer.solo ? 'Salir del Modo Solo' : 'Iniciar Modo Solo'; }
    };

    // El primer «+» solo añade una capa; el «+» dentro del cuadrado (blanco) despliega el menú de capa especial
    $('addLayerBtn')?.addEventListener('click', (e) => {
      e.stopImmediatePropagation(); e.preventDefault(); e.stopPropagation();
      closePops();
      K.addLayer(); refresh();
    }, true);
    $('layerSpecialBtn')?.addEventListener('click', (e) => { e.stopPropagation(); openAddMenu(e.currentTarget); });
    $('duplicateLayerBtn')?.addEventListener('click', (e) => { e.stopImmediatePropagation(); K.duplicateLayer(); refresh(); }, true);

    $('layerAddMenu')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-addlayer]'); if (!b) return;
      closePops();
      const kind = b.dataset.addlayer;
      if (kind === 'folder') addFolderLayer();
      else if (kind === 'vector') addVectorLayer();
      else if (kind === '3d') add3DLayer();
      else if (kind === 'adjust') addAdjustLayer();
      else if (kind === 'clone') { K.duplicateLayer(); refresh(); }
      else if (kind === 'from-folder') addFromFolderLayer();
      else if (kind === 'canvas') { try { K.importPhotoAsLayer && K.importPhotoAsLayer(); } catch (e) {} }
    });

    // Rail derecho
    $('lpRail')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lp]'); if (!b) return;
      const act = b.dataset.lp;
      if (act === 'more') {
        e.stopPropagation();
        const menu = $('layerMenuPop'); if (!menu) return;
        const wasHidden = menu.classList.contains('hidden');
        closePops();
        if (wasHidden) { openMoreMenu(); syncStates(); }
        return;
      }
      closePops();
      if (act === 'clear') clearActiveLayer();
      else if (act === 'invert') invertActiveLayer();
      else if (act === 'move') { try { K.setTool('transform'); } catch (err) { toast('Transformar no disponible'); } }
      else if (act === 'flip-h') flipActiveLayer('h');
      else if (act === 'flip-v') flipActiveLayer('v');
      else if (act === 'merge-next') mergeDownSmart();
      else if (act === 'delete') K.deleteLayer();
      else if (act === 'fx') { const al = K.activeLayer(); if (al && al.type === 'adjust') openAdjustDialog(); else { try { window.KreaIO?.openFilters?.(); } catch (err) { toast('No se pudieron abrir los filtros'); } } }
      setTimeout(refresh, 60);
    });

    // Menú ⋮ (hoja blanca)
    $('layerMenuPop')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lmenu]'); if (!b || b.classList.contains('disabled')) return;
      closePops();
      const kind = b.dataset.lmenu; const layer = K.activeLayer();
      if (!layer) return;
      if (kind === 'white-gray') whiteToTransparent('gray');
      else if (kind === 'white-color') whiteToTransparent('color');
      else if (kind === 'select-opacity') selectLayerOpacity();
      else if (kind === 'rename') renameActiveLayer();
      else if (kind === 'lock') K.setLayerFlag('locked', !layer.locked);
      else if (kind === 'solo') K.setLayerFlag('solo', !layer.solo);
      else if (kind === 'up') { K.moveLayer(1); refresh(); }
      else if (kind === 'down') { K.moveLayer(-1); refresh(); }
      else if (kind === 'rasterize') rasterizeLayer(layer);
      else if (kind === 'png') { try { U.exportActiveLayerPng(); } catch (err) { toast('No se pudo exportar la capa'); } }
      refresh();
    });

    // Combinar hacia abajo, bloqueo alfa, fusión y opacidad
    // La flecha curvada (↳) es «Capa o máscara de recorte» (clipping), no combinar
    $('lpMergeDownBtn')?.addEventListener('click', () => { K.toggleLayerFlag('clipped'); refresh(); });
    $('lpAlphaBtn')?.addEventListener('click', () => { K.toggleLayerFlag('alphaLock'); refresh(); });
    $('lpMergeBtn')?.addEventListener('click', () => mergeDownSmart());
    $('lpCanvasLayerBtn')?.addEventListener('click', () => { try { K.importPhotoAsLayer && K.importPhotoAsLayer(); } catch (e) {} });

    $('layerBlendBtn')?.addEventListener('click', () => {
      const dlg = $('blendDialog'); if (!dlg) { toast('Selector de fusión no disponible'); return; }
      const cur = K.activeLayer() ? K.activeLayer().blend : 'source-over';
      dlg.querySelectorAll('#blendModeGrid .blend-row').forEach((b) => b.classList.toggle('active', b.dataset.blend === cur));
      dlg.querySelectorAll('[data-blend-tab]').forEach((b) => b.classList.toggle('active', b.dataset.blendTab === 'mode'));
      $('blendModePane')?.classList.remove('hidden'); $('blendTonePane')?.classList.add('hidden');
      dlg.showModal();
    });

    const opInput = $('layerOpacity');
    const opStep = (delta) => { if (!opInput) return; opInput.dispatchEvent(new Event('pointerdown', { bubbles: true })); opInput.value = String(clamp((+opInput.value || 100) + delta, 0, 100)); opInput.dispatchEvent(new Event('input', { bubbles: true })); opInput.dispatchEvent(new Event('change', { bubbles: true })); };
    $('layerOpMinus')?.addEventListener('click', () => opStep(-5));
    $('layerOpPlus')?.addEventListener('click', () => opStep(5));

    $('edit3dLayerBtn')?.addEventListener('click', () => { try { if (window.Krea3D && window.Krea3D.setEditMode) window.Krea3D.setEditMode(true); else if (window.Krea3D && window.Krea3D.openEdit) window.Krea3D.openEdit(); } catch (err) { toast('Vista 3D no disponible'); } });

    // Cerrar popovers al pulsar fuera / Escape
    document.addEventListener('click', (e) => { if (!e.target.closest('#layerAddMenu, #addLayerBtn, #layerSpecialBtn, #layerMenuPop, #lpRail [data-lp="more"]')) closePops(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePops(); });
    $('layerList')?.addEventListener('scroll', closePops, true);

    document.addEventListener('krea:layerprops', () => { if (layerOpen()) refresh(); else syncStates(); });
    document.addEventListener('krea:render', () => { if (layerOpen()) refresh(); });
    document.addEventListener('krea:layers', () => { if (layerOpen()) setTimeout(refresh, 30); });
    document.addEventListener('krea:tool', () => setTimeout(() => { if (layerOpen()) refresh(); }, 30));
    document.addEventListener('krea:animbar', (e) => { const on = !!(e.detail && e.detail.visible); $('animLayerBadge')?.classList.toggle('hidden', !on); });
    const sb = $('sidebarPanel');
    if (sb) new MutationObserver(() => { if (sb.classList.contains('open')) setTimeout(refresh, 60); }).observe(sb, { attributes: true, attributeFilter: ['class'] });
    $('railLayersBtn')?.addEventListener('click', () => setTimeout(refresh, 260));
    const list = $('layerList'); if (list) new MutationObserver(() => { if (layerOpen()) setTimeout(refresh, 40); }).observe(list, { childList: true });
    document.addEventListener('krea:editor', () => setTimeout(refresh, 100));
    syncStates();
  }

  function init() { bind(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

  window.KreaLayers = { refresh: () => window.__kreaLayerRefresh && window.__kreaLayerRefresh(), rasterizeLayer, requestRasterize, add3DLayer, addVectorLayer, addAdjustLayer, addFolderLayer, addFromFolderLayer, addCanvasCaptureLayer, mergeDownSmart, openAdjustDialog };
})();
