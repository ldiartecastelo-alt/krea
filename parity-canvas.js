(() => {
  'use strict';
  // =========================================================================
  // Acciones de lienzo (paridad ibisPaint): panel de acciones 3×3 + hojas
  // Recortar · Cambiar tamaño de lienzo · Cambiar tamaño (imagen) · Modo de color
  // =========================================================================
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) return;
  const $ = U.$;
  const clamp = K.clamp;
  const toast = (m) => K.showToast(m);
  const ws = () => K.el.workspace || document.getElementById('workspace');

  // ---------------- Snapshots y cambios de documento ----------------
  function snapshotDoc() {
    const doc = K.state.doc;
    return {
      width: doc.width, height: doc.height, dpi: doc.dpi, background: doc.background, colorMode: doc.colorMode || 'color', activeId: doc.activeLayerId,
      layers: doc.layers.map((l) => ({
        id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, clipped: !!l.clipped, alphaLock: !!l.alphaLock,
        locked: !!l.locked, solo: !!l.solo, type: l.type || 'raster', folder: l.folder || null,
        textData: l.textData ? JSON.parse(JSON.stringify(l.textData)) : null, adjust: l.adjust ? JSON.parse(JSON.stringify(l.adjust)) : null,
        model3d: l.model3d ? JSON.parse(JSON.stringify(l.model3d)) : null, canvas: K.copyCanvas(l.canvas)
      }))
    };
  }
  function refreshDocUI() {
    K.setupCanvasBacking(); K.fitCanvas();
    if (K.state.selection) K.updateSelectionState();
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.updateHistoryButtons(); K.updateHeader();
    K.markDirty(); try { U.drawAux(); } catch (e) {}
  }
  function restoreSnap(snap) {
    const doc = K.state.doc;
    doc.width = snap.width; doc.height = snap.height; doc.dpi = snap.dpi; doc.background = snap.background; doc.colorMode = snap.colorMode || 'color';
    doc.layers = snap.layers.map((s) => {
      const c = K.copyCanvas(s.canvas);
      return {
        id: s.id, name: s.name, canvas: c, ctx: c.getContext('2d'), visible: s.visible, opacity: s.opacity, blend: s.blend,
        clipped: s.clipped, alphaLock: s.alphaLock, locked: s.locked, solo: s.solo, type: s.type, folder: s.folder || null,
        textData: s.textData ? JSON.parse(JSON.stringify(s.textData)) : null, adjust: s.adjust ? JSON.parse(JSON.stringify(s.adjust)) : null,
        model3d: s.model3d ? JSON.parse(JSON.stringify(s.model3d)) : null
      };
    });
    doc.activeLayerId = doc.layers.some((l) => l.id === snap.activeId) ? snap.activeId : (doc.layers[doc.layers.length - 1] || {}).id;
    K.state.selection = null;
    refreshDocUI();
  }
  function applyDocChange(label, mutate) {
    if (!K.state.doc) return;
    const before = snapshotDoc();
    mutate(K.state.doc);
    const after = snapshotDoc();
    refreshDocUI();
    if (K.pushHistory) K.pushHistory({ undo() { restoreSnap(before); }, redo() { restoreSnap(after); } });
    if (label) toast(label);
  }
  function resizeLayers(doc, ox, oy, nw, nh, smooth) {
    for (const layer of doc.layers) {
      if (layer.type === 'adjust' || layer.type === 'folder') continue;
      const nc = K.createCanvas(nw, nh); const c = nc.getContext('2d');
      c.imageSmoothingEnabled = smooth !== false; c.imageSmoothingQuality = 'high';
      c.drawImage(layer.canvas, ox, oy);
      layer.canvas = nc; layer.ctx = nc.getContext('2d');
    }
    doc.width = nw; doc.height = nh;
    if (K.state.selection) K.state.selection = null;
  }
  function scaleLayers(doc, nw, nh, mode) {
    const ow = doc.width, oh = doc.height;
    for (const layer of doc.layers) {
      if (layer.type === 'adjust' || layer.type === 'folder') continue;
      const nc = K.createCanvas(nw, nh); const c = nc.getContext('2d');
      c.imageSmoothingEnabled = mode !== 'nearest'; c.imageSmoothingQuality = mode === 'bicubic' ? 'high' : (mode === 'bilinear' ? 'medium' : 'high');
      c.drawImage(layer.canvas, 0, 0, ow, oh, 0, 0, nw, nh);
      layer.canvas = nc; layer.ctx = nc.getContext('2d');
    }
    doc.width = nw; doc.height = nh;
    if (K.state.selection) K.state.selection = null;
  }
  function flipDoc(dir) {
    applyDocChange(dir === 'h' ? 'Lienzo volteado horizontalmente' : 'Lienzo volteado verticalmente', (doc) => {
      for (const layer of doc.layers) {
        if (layer.type === 'adjust' || layer.type === 'folder') continue;
        const nc = K.createCanvas(doc.width, doc.height); const c = nc.getContext('2d');
        if (dir === 'h') { c.translate(doc.width, 0); c.scale(-1, 1); } else { c.translate(0, doc.height); c.scale(1, -1); }
        c.drawImage(layer.canvas, 0, 0);
        layer.canvas = nc; layer.ctx = nc.getContext('2d');
      }
    });
  }
  function rotateDoc(deg) {
    applyDocChange(deg > 0 ? 'Lienzo rotado 90° a la derecha' : 'Lienzo rotado 90° a la izquierda', (doc) => {
      const ow = doc.width, oh = doc.height, nw = oh, nh = ow;
      for (const layer of doc.layers) {
        if (layer.type === 'adjust' || layer.type === 'folder') continue;
        const nc = K.createCanvas(nw, nh); const c = nc.getContext('2d');
        c.translate(nw / 2, nh / 2); c.rotate((deg > 0 ? 90 : -90) * Math.PI / 180);
        c.drawImage(layer.canvas, -ow / 2, -oh / 2);
        layer.canvas = nc; layer.ctx = nc.getContext('2d');
      }
      doc.width = nw; doc.height = nh;
      if (K.state.selection) K.state.selection = null;
    });
  }

  // ---------------- Panel de acciones del lienzo ----------------
  function ensureMenu() {
    if ($('canvasMenuDialog')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="canvasMenuDialog" class="canvas-menu-dialog" aria-label="Acciones del lienzo">
        <div class="cm-grid">
          <button type="button" class="cm-item" data-cm="resize-canvas"><span class="cm-ico"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="13" height="13" rx="1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2.4"/><path d="M15 17h5v-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></span><span>Cambiar tamaño de lienzo</span><i class="cm-dot"></i></button>
          <button type="button" class="cm-item" data-cm="crop"><span class="cm-ico"><svg><use href="#i-crop"></use></svg></span><span>Recortar</span><i class="cm-dot"></i></button>
          <button type="button" class="cm-item" data-cm="resize-image"><span class="cm-ico cm-dpi">DPI</span><span>Cambiar tamaño</span><i class="cm-dot"></i></button>
          <button type="button" class="cm-item" data-cm="color-mode"><span class="cm-ico"><svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="15" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="15" r="5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></span><span>Modo de color</span></button>
          <button type="button" class="cm-item" data-cm="rot-left"><span class="cm-ico"><svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 1 1 2 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M4 7v5h5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><text x="12.4" y="14.6" text-anchor="middle" font-size="6.4" font-weight="700" fill="currentColor" font-family="Arial, sans-serif">90</text></svg></span><span>Rotar a la izquierda</span></button>
          <button type="button" class="cm-item" data-cm="rot-right"><span class="cm-ico"><svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 0-2 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M20 7v5h-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><text x="11.6" y="14.6" text-anchor="middle" font-size="6.4" font-weight="700" fill="currentColor" font-family="Arial, sans-serif">90</text></svg></span><span>Rotar a la derecha</span></button>
          <button type="button" class="cm-item" data-cm="flip-h"><span class="cm-ico"><svg><use href="#i-flip-to-h"></use></svg></span><span>Invertir horizontal</span></button>
          <button type="button" class="cm-item" data-cm="flip-v"><span class="cm-ico"><svg><use href="#i-flip-to-v"></use></svg></span><span>Invertir vertical</span></button>
          <button type="button" class="cm-item cm-blank" tabindex="-1" aria-hidden="true"></button>
        </div>
        <div class="cm-side">
          <button type="button" class="cm-round" id="cmRenameBtn" title="Cambiar nombre del proyecto" aria-label="Cambiar nombre del proyecto"><svg><use href="#i-text"></use></svg></button>
          <button type="button" class="cm-round" id="cmMoreBtn" title="Más acciones" aria-label="Más acciones"><svg><use href="#i-more-v"></use></svg></button>
        </div>
        <div id="cmMorePop" class="cm-more hidden">
          <button type="button" data-cmextra="trim-sel">Recortar a la selección</button>
          <button type="button" data-cmextra="trim-alpha">Recortar bordes transparentes</button>
          <button type="button" data-cmextra="manga-tpl">Insertar plantilla de viñetas 2×2</button>
        </div>
      </dialog>`);
    const dlg = $('canvasMenuDialog');
    dlg.addEventListener('click', async (e) => {
      if (e.target === dlg) { dlg.close(); return; }
      const item = e.target.closest('[data-cm]'); if (item) { dlg.close(); handleAction(item.dataset.cm); return; }
      if (e.target.closest('#cmRenameBtn')) { dlg.close(); const name = U.askText ? await U.askText({ title: 'Renombrar proyecto', message: 'Nombre del proyecto:', value: K.state.doc.name || 'Sin título', okText: 'Guardar', maxLength: 60 }) : prompt('Nombre del proyecto:', K.state.doc.name || 'Sin título'); if (name && name.trim()) { K.state.doc.name = name.trim().slice(0, 60); K.updateHeader(); K.markDirty(); } return; }
      if (e.target.closest('#cmMoreBtn')) { $('cmMorePop')?.classList.toggle('hidden'); return; }
      const extra = e.target.closest('[data-cmextra]'); if (extra) { dlg.close(); handleExtra(extra.dataset.cmextra); }
    });
  }
  function openCanvasMenu() { ensureMenu(); const d = $('canvasMenuDialog'); $('cmMorePop')?.classList.add('hidden'); if (d && !d.open) d.showModal(); }
  function handleAction(act) {
    if (act === 'resize-canvas') openResizeCanvas();
    else if (act === 'crop') openCrop();
    else if (act === 'resize-image') openResizeImage();
    else if (act === 'color-mode') openColorMode();
    else if (act === 'rot-left') rotateDoc(-90);
    else if (act === 'rot-right') rotateDoc(90);
    else if (act === 'flip-h') flipDoc('h');
    else if (act === 'flip-v') flipDoc('v');
  }
  function handleExtra(act) {
    const doc = K.state.doc; if (!doc) return;
    if (act === 'trim-sel') {
      if (!K.state.selection) { toast('Crea una selección para recortar'); return; }
      const b = K.getSelectionBounds(K.state.selection); if (!b) { toast('La selección está vacía'); return; }
      applyDocChange('Lienzo recortado a la selección', (d) => { resizeLayers(d, -b.x, -b.y, b.width, b.height); });
    } else if (act === 'trim-alpha') {
      const comp = K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: false });
      const d = comp.getContext('2d').getImageData(0, 0, doc.width, doc.height).data;
      let minX = doc.width, minY = doc.height, maxX = -1, maxY = -1;
      for (let y = 0; y < doc.height; y++) for (let x = 0; x < doc.width; x++) if (d[(y * doc.width + x) * 4 + 3] > 4) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      if (maxX < 0) { toast('No hay contenido visible'); return; }
      if (minX === 0 && minY === 0 && maxX === doc.width - 1 && maxY === doc.height - 1) { toast('No hay bordes transparentes que recortar'); return; }
      applyDocChange('Lienzo recortado a los bordes', (dd) => { resizeLayers(dd, -minX, -minY, maxX - minX + 1, maxY - minY + 1); });
    } else if (act === 'manga-tpl') {
      const tpl = U.MANGA_TEMPLATES && U.MANGA_TEMPLATES.find((t) => t.id === 'm2x2');
      if (tpl && U.addGeneratedLayer) U.addGeneratedLayer('Manga: Viñetas 2×2', tpl.fn); else toast('No hay plantilla de viñetas disponible');
    }
  }

  // ---------------- Hoja: Cambiar tamaño de lienzo ----------------
  function ensureResizeCanvasSheet() {
    if ($('resizeCanvasSheet')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="resizeCanvasSheet" class="dialog parity-sheet rc-sheet">
        <div class="ps-head"><h2>Cambiar tamaño de lienzo</h2><button class="ps-x" data-rc-cancel type="button" aria-label="Cancelar"><svg><use href="#i-close"></use></svg></button><button class="ps-ok" id="rcApply" type="button" aria-label="Aplicar"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body">
          <div class="ps-card">
            <div class="ps-row"><span>Mantener la relación de aspecto</span><label class="ps-toggle"><input id="rcRatio" type="checkbox" checked><i></i></label></div>
            <div class="ps-row"><span>Anchura (píxeles)</span><input id="rcW" class="rc-num" type="number" min="16" max="4096" step="1" value="1024" aria-label="Anchura en píxeles"></div>
            <div class="ps-row"><span>Altura (píxeles)</span><input id="rcH" class="rc-num" type="number" min="16" max="4096" step="1" value="1024" aria-label="Altura en píxeles"></div>
            <div class="ps-row ps-origin-row"><span>Origen</span><div class="rc-origin" id="rcOrigin" role="group" aria-label="Origen">
              <button type="button" data-ox="0" data-oy="0" aria-label="Arriba izquierda"><svg viewBox="0 0 24 24"><path d="M18 6 7 17M7 8v9h9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" data-ox="0.5" data-oy="0" aria-label="Arriba"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" data-ox="1" data-oy="0" aria-label="Arriba derecha"><svg viewBox="0 0 24 24"><path d="M6 6l11 11M17 8v9h-9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" data-ox="0" data-oy="0.5" aria-label="Izquierda"><svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" data-ox="0.5" data-oy="0.5" class="active" aria-label="Centro"><span class="rc-dot"></span></button>
              <button type="button" data-ox="1" data-oy="0.5" aria-label="Derecha"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" data-ox="0" data-oy="1" aria-label="Abajo izquierda"><svg viewBox="0 0 24 24"><path d="M18 18 7 7M7 16V6h10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" data-ox="0.5" data-oy="1" aria-label="Abajo"><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" data-ox="1" data-oy="1" aria-label="Abajo derecha"><svg viewBox="0 0 24 24"><path d="M6 18 17 7M17 16V6H7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            </div></div>
          </div>
        </div>
      </dialog>`);
    const dlg = $('resizeCanvasSheet'); let ratio = true;
    const sync = () => { const doc = K.state.doc; if (!doc) return; ratio = true; $('rcW').value = doc.width; $('rcH').value = doc.height; $('rcW').max = '4096'; $('rcH').max = '4096'; $('rcRatio').checked = true; dlg.dataset.ox = '0.5'; dlg.dataset.oy = '0.5'; dlg.querySelectorAll('#rcOrigin button').forEach((b) => b.classList.toggle('active', b.dataset.ox === '0.5' && b.dataset.oy === '0.5')); };
    $('rcRatio').addEventListener('change', (e) => { ratio = e.target.checked; });
    $('rcW').addEventListener('input', () => { if (!ratio) return; const doc = K.state.doc; const nw = clamp(parseInt($('rcW').value, 10) || doc.width, 16, 4096); $('rcH').value = Math.max(16, Math.round(nw * doc.height / doc.width)); });
    $('rcH').addEventListener('input', () => { if (!ratio) return; const doc = K.state.doc; const nh = clamp(parseInt($('rcH').value, 10) || doc.height, 16, 4096); $('rcW').value = Math.max(16, Math.round(nh * doc.width / doc.height)); });
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-rc-cancel]') || e.target === dlg) { dlg.close(); return; }
      const b = e.target.closest('#rcOrigin button'); if (b) { dlg.dataset.ox = b.dataset.ox; dlg.dataset.oy = b.dataset.oy; dlg.querySelectorAll('#rcOrigin button').forEach((x) => x.classList.toggle('active', x === b)); return; }
      if (e.target.closest('#rcApply')) {
        const doc = K.state.doc; if (!doc) return;
        const nw = clamp(parseInt($('rcW').value, 10) || doc.width, 16, 4096), nh = clamp(parseInt($('rcH').value, 10) || doc.height, 16, 4096);
        const ox = +dlg.dataset.ox || 0, oy = +dlg.dataset.oy || 0;
        const dx = Math.round(-ox * (nw - doc.width)), dy = Math.round(-oy * (nh - doc.height));
        dlg.close();
        applyDocChange('Lienzo redimensionado', (d) => { resizeLayers(d, dx, dy, nw, nh); });
      }
    });
    dlg.addEventListener('input', (e) => { if (e.target.id === 'rcRatio') { ratio = e.target.checked; } });
    window.__kreaSyncResizeCanvas = sync; void ratio;
  }
  function openResizeCanvas() { ensureResizeCanvasSheet(); window.__kreaSyncResizeCanvas && window.__kreaSyncResizeCanvas(); const d = $('resizeCanvasSheet'); if (d && !d.open) d.showModal(); }

  // ---------------- Hoja: Cambiar tamaño (imagen / impresión) ----------------
  function ensureResizeImageSheet() {
    if ($('resizeImageSheet')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="resizeImageSheet" class="dialog parity-sheet ri-sheet">
        <div class="ps-head"><h2>Cambiar tamaño</h2><button class="ps-x" data-ri-cancel type="button" aria-label="Cancelar"><svg><use href="#i-close"></use></svg></button><button class="ps-ok" id="riApply" type="button" aria-label="Aplicar"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body">
          <div class="ps-card">
            <div class="ps-row"><span>Mantener la relación de aspecto</span><label class="ps-toggle"><input id="riRatio" type="checkbox" checked><i></i></label></div>
            <div class="ri-row"><span> Tipo</span><div class="ps-seg ri-type" id="riType" role="group" aria-label="Tipo"><button type="button" data-value="px" class="active">Píxeles</button><button type="button" data-value="print">Imprimir</button></div></div>
            <div class="ps-row"><span>Anchura (píxeles)</span><input id="riPxW" class="rc-num" type="number" min="16" max="8192" value="1024" aria-label="Anchura en píxeles"></div>
            <div class="ps-row"><span>Altura (píxeles)</span><input id="riPxH" class="rc-num" type="number" min="16" max="8192" value="1024" aria-label="Altura en píxeles"></div>
            <div class="ps-row"><span>Resolución (dpi)</span><input id="riDpi" class="rc-num" type="number" min="1" max="1200" value="96" aria-label="Resolución en dpi"></div>
            <div class="ri-row"><span>Unidad</span><div class="ps-seg ri-unit" id="riUnit" role="group" aria-label="Unidad"><button type="button" data-value="mm" class="active">mm</button><button type="button" data-value="inch">pulgada</button></div></div>
            <div class="ps-row ri-print"><span id="riWLabel">Anchura (mm)</span><input id="riW" class="rc-num" type="number" step="0.01" min="1" value="270.93" aria-label="Anchura"></div>
            <div class="ps-row ri-print"><span id="riHLabel">Altura (mm)</span><input id="riH" class="rc-num" type="number" step="0.01" min="1" value="270.93" aria-label="Altura"></div>
            <div class="ps-row"><span>Interpolación</span><select id="riInterp" aria-label="Interpolación"><option value="bicubic">Bicúbica</option><option value="bilinear" selected>Bilineal</option><option value="nearest">Vecino más próximo</option><option value="average">Color promedio</option></select></div>
          </div>
        </div>
      </dialog>`);
    const dlg = $('resizeImageSheet'); const st = { type: 'px', unit: 'mm', ratio: true };
    const mmOf = (px, dpi) => (px / dpi) * 25.4;
    const pxOf = (v, dpi) => Math.max(1, Math.round((v / 25.4) * dpi));
    const fmtLen = (px, dpi) => (st.unit === 'inch' ? mmOf(px, dpi) / 25.4 : mmOf(px, dpi)).toFixed(2);
    const sync = () => {
      const doc = K.state.doc; if (!doc) return; const dpi = +doc.dpi || 96;
      st.type = 'px'; st.unit = 'mm'; st.ratio = true;
      dlg.querySelectorAll('#riType [data-value]').forEach((b) => b.classList.toggle('active', b.dataset.value === 'px'));
      dlg.querySelectorAll('#riUnit [data-value]').forEach((b) => b.classList.toggle('active', b.dataset.value === 'mm'));
      $('riRatio').checked = true; $('riDpi').value = dpi; $('riPxW').value = doc.width; $('riPxH').value = doc.height;
      // En modo Pixel Art: vecino más próximo y mínimo 1 px (resolución de píxeles real)
      const pxArt = !!(window.KreaPixelArt && KreaPixelArt.isActive && KreaPixelArt.isActive());
      const minPx = pxArt ? 1 : 16;
      ['riPxW', 'riPxH'].forEach((id) => { const inp = $(id); if (inp) { inp.min = String(minPx); } });
      const interp = $('riInterp'); if (interp) { if (pxArt) interp.value = 'nearest'; else if (interp.value === 'nearest') interp.value = 'bilinear'; }
      $('riW').value = fmtLen(doc.width, dpi); $('riH').value = fmtLen(doc.height, dpi);
      $('riWLabel').textContent = 'Anchura (' + st.unit + ')'; $('riHLabel').textContent = 'Altura (' + st.unit + ')';
      syncPrint();
    };
    const syncPrint = () => {
      const dpi = clamp(parseInt($('riDpi').value, 10) || 96, 1, 1200);
      const pxArt0 = !!(window.KreaPixelArt && KreaPixelArt.isActive && KreaPixelArt.isActive()); const minPx0 = pxArt0 ? 1 : 16;
      const pxW = clamp(parseInt($('riPxW').value, 10) || minPx0, minPx0, 8192), pxH = clamp(parseInt($('riPxH').value, 10) || minPx0, minPx0, 8192);
      $('riW').value = fmtLen(pxW, dpi); $('riH').value = fmtLen(pxH, dpi);
      // En tipo Píxeles los campos de impresión se muestran atenuados (solo lectura)
      dlg.querySelectorAll('.ri-print').forEach((r) => r.classList.toggle('ri-dim', st.type === 'px'));
      dlg.querySelectorAll('#riUnit button').forEach((b) => (b.disabled = st.type === 'px'));
      $('riPxW').classList.toggle('ri-dim-input', st.type === 'print'); $('riPxH').classList.toggle('ri-dim-input', st.type === 'print');
    };
    const setPx = (w, h) => { const pxArt1 = !!(window.KreaPixelArt && KreaPixelArt.isActive && KreaPixelArt.isActive()); const mn = pxArt1 ? 1 : 16; $('riPxW').value = clamp(Math.round(w), mn, 8192); if (h != null) $('riPxH').value = clamp(Math.round(h), mn, 8192); syncPrint(); };
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-ri-cancel]') || e.target === dlg) { dlg.close(); return; }
      const ty = e.target.closest('#riType [data-value]'); if (ty) { st.type = ty.dataset.value; dlg.querySelectorAll('#riType [data-value]').forEach((b) => b.classList.toggle('active', b === ty)); syncPrint(); return; }
      const un = e.target.closest('#riUnit [data-value]'); if (un && !un.disabled) { st.unit = un.dataset.value; dlg.querySelectorAll('#riUnit [data-value]').forEach((b) => b.classList.toggle('active', b === un)); $('riWLabel').textContent = 'Anchura (' + st.unit + ')'; $('riHLabel').textContent = 'Altura (' + st.unit + ')'; syncPrint(); return; }
      if (e.target.closest('#riApply')) {
        const doc = K.state.doc; if (!doc) return;
        const dpi = clamp(parseInt($('riDpi').value, 10) || 96, 1, 1200);
        let nw, nh;
        if (st.type === 'px') { const mn2 = (window.KreaPixelArt && KreaPixelArt.isActive && KreaPixelArt.isActive()) ? 1 : 16; nw = clamp(parseInt($('riPxW').value, 10) || doc.width, mn2, 8192); nh = clamp(parseInt($('riPxH').value, 10) || doc.height, mn2, 8192); }
        else { const u = st.unit === 'inch' ? 25.4 : 1; nw = clamp(pxOf((+$('riW').value || 1) * u, dpi), 16, 8192); nh = clamp(pxOf((+$('riH').value || 1) * u, dpi), 16, 8192); }
        const mode = (window.KreaPixelArt && KreaPixelArt.isActive && KreaPixelArt.isActive()) ? 'nearest' : $('riInterp').value; dlg.close();
        applyDocChange(`Imagen redimensionada a ${nw} × ${nh} px`, (d) => { d.dpi = dpi; scaleLayers(d, nw, nh, mode); });
      }
    });
    dlg.addEventListener('input', (e) => {
      const t = e.target; const id = t.id;
      if (id === 'riRatio') { st.ratio = t.checked; return; }
      const doc = K.state.doc; if (!doc) return;
      if (id === 'riDpi') { syncPrint(); return; }
      if (id === 'riPxW') { if (st.type === 'px') { const mn3 = (window.KreaPixelArt && KreaPixelArt.isActive && KreaPixelArt.isActive()) ? 1 : 16; const v = clamp(parseInt(t.value, 10) || mn3, mn3, 8192); if (st.ratio) setPx(v, v * doc.height / doc.width); else syncPrint(); } return; }
      if (id === 'riPxH') { if (st.type === 'px') { const mn3 = (window.KreaPixelArt && KreaPixelArt.isActive && KreaPixelArt.isActive()) ? 1 : 16; const v = clamp(parseInt(t.value, 10) || mn3, mn3, 8192); if (st.ratio) setPx(v * doc.width / doc.height, v); else syncPrint(); } return; }
      if (id === 'riW' || id === 'riH') {
        if (st.type !== 'print') return;
        const dpi = clamp(parseInt($('riDpi').value, 10) || 96, 1, 1200); const u = st.unit === 'inch' ? 25.4 : 1;
        const val = Math.max(0.05, +t.value || 1) * u; const px = pxOf(val, dpi);
        if (id === 'riW') { if (st.ratio) setPx(px, px * doc.height / doc.width); else setPx(px, null); } else { if (st.ratio) setPx(px * doc.width / doc.height, px); else setPx(null, px); }
      }
    });
    window.__kreaSyncResizeImage = sync;
  }
  function openResizeImage() { ensureResizeImageSheet(); window.__kreaSyncResizeImage && window.__kreaSyncResizeImage(); const d = $('resizeImageSheet'); if (d && !d.open) d.showModal(); }

  // ---------------- Hoja: Recortar ----------------
  function ensureCropSheet() {
    if ($('cropSheet')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="cropSheet" class="dialog parity-sheet crop-sheet">
        <div class="ps-head"><h2>Recortar</h2><button class="ps-reset" id="cropReset" type="button" aria-label="Restablecer"><svg><use href="#i-restore"></use></svg></button><button class="ps-x" data-crop-cancel type="button" aria-label="Cancelar"><svg><use href="#i-close"></use></svg></button><button class="ps-ok" id="cropApply" type="button" aria-label="Aplicar"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body">
          <div class="ps-card">
            <div class="crop-row"><span class="crop-label">Posición</span><div class="crop-fields"><input id="cropX" type="number" min="-8192" max="8192" step="1" value="0" aria-label="Posición X"><input id="cropY" type="number" min="-8192" max="8192" step="1" value="0" aria-label="Posición Y"></div></div>
            <div class="crop-row"><span class="crop-label">Tamaño</span><div class="crop-fields"><input id="cropW" type="number" min="16" max="8192" step="1" value="1024" aria-label="Anchura"><input id="cropH" type="number" min="16" max="8192" step="1" value="1024" aria-label="Altura"></div></div>
            <p class="hint crop-hint">Recorta un tramo del lienzo o amplíalo: usa posición negativa o un tamaño mayor que el lienzo actual.</p>
            <div class="lp-slider-head"><span>Ángulo</span><output id="cropAngleVal">0.0°</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-crop-step="angle" data-delta="-1">−</button><input id="cropAngle" type="range" min="-180" max="180" step="0.5" value="0" aria-label="Ángulo"><button type="button" class="lp-step" data-crop-step="angle" data-delta="1">+</button></div>
          </div>
        </div>
      </dialog>`);
    const dlg = $('cropSheet');
    const sync = () => {
      const doc = K.state.doc; if (!doc) return;
      $('cropX').value = 0; $('cropY').value = 0;
      $('cropW').value = doc.width; $('cropH').value = doc.height;
      $('cropAngle').value = 0; $('cropAngleVal').textContent = '0.0°';
    };
    // Permite recortar o ampliar: la posición puede ser negativa y el tamaño mayor que el lienzo
    const sanitizeCrop = (changedId) => {
      const doc = K.state.doc; if (!doc) return;
      const x = clamp(Math.round(+$('cropX').value || 0), -8192, 8192);
      const y = clamp(Math.round(+$('cropY').value || 0), -8192, 8192);
      const w = clamp(Math.round(+$('cropW').value || doc.width), 16, 8192);
      const h = clamp(Math.round(+$('cropH').value || doc.height), 16, 8192);
      const maxArea = 67108864; // 8192 x 8192
      let cw = w, ch = h;
      if (cw * ch > maxArea) { const k = Math.sqrt(maxArea / (cw * ch)); cw = Math.max(16, Math.floor(cw * k)); ch = Math.max(16, Math.floor(ch * k)); }
      $('cropX').value = x; $('cropY').value = y; $('cropW').value = cw; $('cropH').value = ch;
    };
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-crop-cancel]') || e.target === dlg) { dlg.close(); return; }
      if (e.target.closest('#cropReset')) { sync(); return; }
      const st = e.target.closest('[data-crop-step]'); if (st) { const inp = $('cropAngle'); inp.value = String(clamp((+inp.value || 0) + (+st.dataset.delta || 0), -180, 180)); inp.dispatchEvent(new Event('input', { bubbles: true })); return; }
      if (e.target.closest('#cropApply')) {
        const doc = K.state.doc; if (!doc) return;
        const x = clamp(Math.round(+$('cropX').value || 0), -8192, 8192);
        const y = clamp(Math.round(+$('cropY').value || 0), -8192, 8192);
        let w = clamp(Math.round(+$('cropW').value || doc.width), 16, 8192);
        let h = clamp(Math.round(+$('cropH').value || doc.height), 16, 8192);
        const maxArea = 67108864;
        if (w * h > maxArea) { const k = Math.sqrt(maxArea / (w * h)); w = Math.max(16, Math.floor(w * k)); h = Math.max(16, Math.floor(h * k)); }
        const angle = clamp(+$('cropAngle').value || 0, -180, 180); dlg.close();
        const bigger = w > doc.width || h > doc.height || x < 0 || y < 0;
        applyDocChange(bigger ? 'Lienzo ampliado' : 'Lienzo recortado', (d) => {
          const rad = angle * Math.PI / 180, hasRot = Math.abs(rad) > 1e-6;
          const cxSrc = x + w / 2, cySrc = y + h / 2;
          for (const layer of d.layers) {
            if (layer.type === 'adjust' || layer.type === 'folder') continue;
            const nc = K.createCanvas(w, h); const c = nc.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
            if (!hasRot) {
              // Recto: dibuja la capa desplazada (-x,-y); soporta recorte y ampliación
              c.drawImage(layer.canvas, -x, -y);
            } else {
              // Recorte girado: el contenido gira alrededor del centro del recorte original
              c.translate(w / 2, h / 2);
              c.rotate(rad);
              c.translate(-cxSrc, -cySrc);
              c.drawImage(layer.canvas, 0, 0);
            }
            layer.canvas = nc; layer.ctx = nc.getContext('2d');
          }
          d.width = w; d.height = h;
          if (K.state.selection) K.state.selection = null;
        });
      }
    });
    dlg.addEventListener('input', (e) => {
      if (e.target.id === 'cropAngle') { $('cropAngleVal').textContent = (+e.target.value).toFixed(1) + '°'; return; }
      if (['cropX', 'cropY', 'cropW', 'cropH'].includes(e.target.id)) sanitizeCrop(e.target.id);
    });
    dlg.addEventListener('change', (e) => {
      if (['cropX', 'cropY', 'cropW', 'cropH'].includes(e.target.id)) sanitizeCrop(e.target.id);
    });
    window.__kreaSyncCrop = sync;
  }
  // =====================================================================
  // Recorte interactivo de lienzo (modo similar a Transformar)
  // Permite recortar o ampliar la zona del lienzo arrastrando el marco o sus
  // 8 asas, girarlo y ajustar X/Y/Ancho/Alto con una hoja flotante.
  // =====================================================================
  const cropMode = { active: false, x: 0, y: 0, w: 0, h: 0, angle: 0, drag: null };
  const CROP_MIN = 16, CROP_MAX = 8192, CROP_MAX_AREA = 67108864;
  function normalizeCropAngle(a) { while (a > 180) a -= 360; while (a < -180) a += 360; return a; }
  function cropSanitize() {
    let x = clamp(Math.round(cropMode.x), -CROP_MAX, CROP_MAX);
    let y = clamp(Math.round(cropMode.y), -CROP_MAX, CROP_MAX);
    let w = clamp(Math.round(cropMode.w), CROP_MIN, CROP_MAX);
    let h = clamp(Math.round(cropMode.h), CROP_MIN, CROP_MAX);
    if (w * h > CROP_MAX_AREA) {
      const k = Math.sqrt(CROP_MAX_AREA / (w * h));
      w = Math.max(CROP_MIN, Math.floor(w * k)); h = Math.max(CROP_MIN, Math.floor(h * k));
    }
    cropMode.x = x; cropMode.y = y; cropMode.w = w; cropMode.h = h;
  }
  function cropMetrics() {
    const view = K.el.view, w = ws(); if (!view || !w) return null;
    const vr = view.getBoundingClientRect(), wr = w.getBoundingClientRect();
    const doc = K.state.doc; if (!doc) return null;
    const scale = vr.width / Math.max(1, doc.width);
    return { vr, wr, scale, ox: vr.left - wr.left, oy: vr.top - wr.top };
  }
  function cropPointerDoc(e) {
    const m = cropMetrics(); if (!m) return null;
    return { x: (e.clientX - m.vr.left) / m.scale, y: (e.clientY - m.vr.top) / m.scale, scale: m.scale };
  }
  function cropSyncUI() {
    if (!cropMode.active) return;
    const m = cropMetrics(); if (!m) return;
    cropSanitize();
    const frame = document.getElementById('cropFrame'); if (!frame) return;
    const left = m.ox + cropMode.x * m.scale, top = m.oy + cropMode.y * m.scale;
    const w = Math.max(1, cropMode.w * m.scale), h = Math.max(1, cropMode.h * m.scale);
    frame.style.left = Math.round(left) + 'px'; frame.style.top = Math.round(top) + 'px';
    frame.style.width = Math.round(w) + 'px'; frame.style.height = Math.round(h) + 'px';
    frame.style.transform = Math.abs(cropMode.angle) > 1e-4 ? `rotate(${cropMode.angle}deg)` : '';
    const set = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = String(v); };
    set('cropModeX', cropMode.x); set('cropModeY', cropMode.y); set('cropModeW', cropMode.w); set('cropModeH', cropMode.h);
    const ang = document.getElementById('cropModeAngle'); if (ang && document.activeElement !== ang) ang.value = String(cropMode.angle);
    const av = document.getElementById('cropModeAngleVal'); if (av) av.textContent = (+cropMode.angle).toFixed(1) + '°';
  }
  function cropOnDown(e) {
    if (!cropMode.active) return;
    if (e.button != null && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const handle = e.target.closest('[data-crop-handle]');
    const rot = e.target.closest('#cropRotateHandle');
    const frame = e.target.closest('#cropFrame');
    if (!handle && !rot && !frame) return;
    const p = cropPointerDoc(e); if (!p) return;
    const base = { x: cropMode.x, y: cropMode.y, w: cropMode.w, h: cropMode.h, angle: cropMode.angle };
    const center = { x: base.x + base.w / 2, y: base.y + base.h / 2 };
    if (rot) cropMode.drag = { type: 'rotate', id: e.pointerId, startAng: Math.atan2(p.y - center.y, p.x - center.x), baseAngle: base.angle, center };
    else if (handle) cropMode.drag = { type: 'resize', dir: handle.dataset.cropHandle, id: e.pointerId, start: p, base, center };
    else cropMode.drag = { type: 'move', id: e.pointerId, start: p, base };
    try { document.getElementById('cropLayer').setPointerCapture(e.pointerId); } catch (err) {}
  }
  function cropOnMove(e) {
    if (!cropMode.active || !cropMode.drag || e.pointerId !== cropMode.drag.id) return;
    e.preventDefault(); e.stopPropagation();
    const p = cropPointerDoc(e); if (!p) return;
    const d = cropMode.drag;
    if (d.type === 'move') {
      cropMode.x = clamp(d.base.x + (p.x - d.start.x), -CROP_MAX, CROP_MAX);
      cropMode.y = clamp(d.base.y + (p.y - d.start.y), -CROP_MAX, CROP_MAX);
    } else if (d.type === 'rotate') {
      const ang = Math.atan2(p.y - d.center.y, p.x - d.center.x);
      cropMode.angle = normalizeCropAngle(d.baseAngle + (ang - d.startAng) * 180 / Math.PI);
    } else if (d.type === 'resize') {
      const dir = d.dir, b = d.base;
      const cos = Math.cos(b.angle * Math.PI / 180), sin = Math.sin(b.angle * Math.PI / 180);
      const dx = p.x - d.start.x, dy = p.y - d.start.y;
      const du = dx * cos + dy * sin, dv = -dx * sin + dy * cos;
      let nw = b.w, nh = b.h;
      if (dir.indexOf('e') >= 0) nw = b.w + du; else if (dir.indexOf('w') >= 0) nw = b.w - du;
      if (dir.indexOf('s') >= 0) nh = b.h + dv; else if (dir.indexOf('n') >= 0) nh = b.h - dv;
      nw = clamp(nw, CROP_MIN, CROP_MAX); nh = clamp(nh, CROP_MIN, CROP_MAX);
      if (nw * nh > CROP_MAX_AREA) { const k = Math.sqrt(CROP_MAX_AREA / (nw * nh)); nw = Math.max(CROP_MIN, Math.floor(nw * k)); nh = Math.max(CROP_MIN, Math.floor(nh * k)); }
      let cu = 0, cv = 0;
      if (dir.indexOf('e') >= 0) cu += (nw - b.w) / 2; else if (dir.indexOf('w') >= 0) cu -= (nw - b.w) / 2;
      if (dir.indexOf('s') >= 0) cv += (nh - b.h) / 2; else if (dir.indexOf('n') >= 0) cv -= (nh - b.h) / 2;
      const ncx = d.center.x + cu * cos - cv * sin, ncy = d.center.y + cu * sin + cv * cos;
      cropMode.x = clamp(ncx - nw / 2, -CROP_MAX, CROP_MAX);
      cropMode.y = clamp(ncy - nh / 2, -CROP_MAX, CROP_MAX);
      cropMode.w = nw; cropMode.h = nh;
    }
    cropSyncUI();
  }
  function cropOnUp(e) {
    if (!cropMode.active || !cropMode.drag || e.pointerId !== cropMode.drag.id) return;
    cropMode.drag = null;
    try { document.getElementById('cropLayer').releasePointerCapture(e.pointerId); } catch (err) {}
    cropSanitize(); cropSyncUI();
  }
  function ensureCropUI() {
    if (document.getElementById('cropLayer')) return;
    const w = ws(); if (!w) return;
    w.insertAdjacentHTML('beforeend', `
      <div id="cropLayer" class="crop-layer hidden" aria-hidden="true">
        <div id="cropFrame" class="crop-frame">
          <div class="crop-rule" aria-hidden="true"></div>
          <button type="button" class="crop-handle" data-crop-handle="nw" aria-label="Redimensionar recorte arriba izquierda"></button>
          <button type="button" class="crop-handle" data-crop-handle="n" aria-label="Redimensionar recorte arriba"></button>
          <button type="button" class="crop-handle" data-crop-handle="ne" aria-label="Redimensionar recorte arriba derecha"></button>
          <button type="button" class="crop-handle" data-crop-handle="e" aria-label="Redimensionar recorte derecha"></button>
          <button type="button" class="crop-handle" data-crop-handle="se" aria-label="Redimensionar recorte abajo derecha"></button>
          <button type="button" class="crop-handle" data-crop-handle="s" aria-label="Redimensionar recorte abajo"></button>
          <button type="button" class="crop-handle" data-crop-handle="sw" aria-label="Redimensionar recorte abajo izquierda"></button>
          <button type="button" class="crop-handle" data-crop-handle="w" aria-label="Redimensionar recorte izquierda"></button>
          <button type="button" id="cropRotateHandle" class="crop-rotate" title="Girar recorte" aria-label="Girar recorte"><svg><use href="#i-repeat"></use></svg></button>
        </div>
      </div>
      <div id="cropToolSheet" class="crop-tool-sheet hidden" role="dialog" aria-label="Recortar">
        <div class="crop-sheet-head">
          <strong>Recortar</strong>
          <span class="crop-sheet-hint">Arrastra el marco o sus asas para recortar o ampliar el lienzo</span>
          <button type="button" id="cropSheetCancel" class="crop-sheet-btn crop-sheet-x" title="Cancelar" aria-label="Cancelar"><svg><use href="#i-close"></use></svg></button>
          <button type="button" id="cropSheetApply" class="crop-sheet-btn crop-sheet-ok" title="Aplicar recorte" aria-label="Aplicar recorte"><svg><use href="#i-check"></use></svg></button>
        </div>
        <div class="crop-sheet-body">
          <div class="crop-nums">
            <label><span>X</span><input id="cropModeX" type="number" step="1" min="-8192" max="8192" aria-label="Posición X"></label>
            <label><span>Y</span><input id="cropModeY" type="number" step="1" min="-8192" max="8192" aria-label="Posición Y"></label>
            <label><span>Ancho</span><input id="cropModeW" type="number" step="1" min="16" max="8192" aria-label="Anchura"></label>
            <label><span>Alto</span><input id="cropModeH" type="number" step="1" min="16" max="8192" aria-label="Altura"></label>
          </div>
          <div class="crop-angle-row">
            <span>Ángulo</span>
            <button type="button" class="crop-step" data-crop-angle-step="-1" aria-label="Reducir ángulo">−</button>
            <input id="cropModeAngle" type="range" min="-180" max="180" step="0.5" value="0" aria-label="Ángulo">
            <button type="button" class="crop-step" data-crop-angle-step="1" aria-label="Aumentar ángulo">+</button>
            <output id="cropModeAngleVal">0.0°</output>
          </div>
          <div class="crop-sheet-actions"><button type="button" id="cropSheetReset" class="crop-ghost-btn">Restablecer</button></div>
        </div>
      </div>`);
    const layer = document.getElementById('cropLayer');
    layer.addEventListener('pointerdown', cropOnDown);
    layer.addEventListener('pointermove', cropOnMove);
    layer.addEventListener('pointerup', cropOnUp);
    layer.addEventListener('pointercancel', cropOnUp);
    document.getElementById('cropSheetCancel')?.addEventListener('click', () => closeCropMode());
    document.getElementById('cropSheetApply')?.addEventListener('click', () => applyCropMode());
    document.getElementById('cropSheetReset')?.addEventListener('click', () => {
      const doc = K.state.doc; if (!doc) return;
      cropMode.x = 0; cropMode.y = 0; cropMode.w = doc.width; cropMode.h = doc.height; cropMode.angle = 0; cropMode.drag = null; cropSyncUI();
    });
    document.getElementById('cropModeAngle')?.addEventListener('input', (e) => { cropMode.angle = clamp(+e.target.value || 0, -180, 180); cropSyncUI(); });
    ['cropModeX', 'cropModeY', 'cropModeW', 'cropModeH'].forEach((id) => document.getElementById(id)?.addEventListener('change', () => {
      if (!cropMode.active) return;
      cropMode.x = +document.getElementById('cropModeX').value || 0;
      cropMode.y = +document.getElementById('cropModeY').value || 0;
      cropMode.w = +document.getElementById('cropModeW').value || cropMode.w;
      cropMode.h = +document.getElementById('cropModeH').value || cropMode.h;
      cropSanitize(); cropSyncUI();
    }));
    document.querySelectorAll('#cropToolSheet [data-crop-angle-step]').forEach((b) => b.addEventListener('click', () => {
      cropMode.angle = normalizeCropAngle(cropMode.angle + (+b.dataset.cropAngleStep || 0)); cropSyncUI();
    }));
    window.addEventListener('resize', () => { if (cropMode.active) cropSyncUI(); });
    document.addEventListener('krea:render', () => { if (cropMode.active) cropSyncUI(); });
    document.addEventListener('keydown', (e) => {
      if (cropMode.active && e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.preventDefault(); closeCropMode(); }
    });
  }
  function openCrop() {
    const doc = K.state.doc; if (!doc) return;
    ensureCropUI();
    try { K.closePanel && K.closePanel(); } catch (e) {}
    try { K.closeToolPalette && K.closeToolPalette(); } catch (e) {}
    try { K.resetViewTransform && K.resetViewTransform(); } catch (e) {}
    cropMode.active = true; cropMode.x = 0; cropMode.y = 0; cropMode.w = doc.width; cropMode.h = doc.height; cropMode.angle = 0; cropMode.drag = null;
    const layer = document.getElementById('cropLayer'); layer.classList.remove('hidden'); layer.setAttribute('aria-hidden', 'false');
    const sheet = document.getElementById('cropToolSheet'); sheet.classList.remove('hidden');
    const w = ws(); if (w) w.classList.add('crop-mode');
    cropSyncUI();
    requestAnimationFrame(() => { try { cropSyncUI(); } catch (e) {} });
    setTimeout(() => { try { cropSyncUI(); } catch (e) {} }, 80);
    toast('Recortar: arrastra el marco o sus asas; amplía con valores negativos o mayores al lienzo');
  }
  function closeCropMode() {
    if (!cropMode.active) return;
    cropMode.active = false; cropMode.drag = null;
    document.getElementById('cropLayer')?.classList.add('hidden');
    document.getElementById('cropToolSheet')?.classList.add('hidden');
    const w = ws(); if (w) w.classList.remove('crop-mode');
    try { K.renderOverlay && K.renderOverlay(); } catch (e) {}
  }
  function applyCropMode() {
    if (!cropMode.active) return;
    const doc = K.state.doc; if (!doc) return;
    cropSanitize();
    const x = cropMode.x, y = cropMode.y, w = cropMode.w, h = cropMode.h, angle = cropMode.angle;
    closeCropMode();
    const bigger = w > doc.width || h > doc.height || x < 0 || y < 0;
    applyDocChange(bigger ? 'Lienzo ampliado' : 'Lienzo recortado', (d) => {
      const rad = angle * Math.PI / 180, hasRot = Math.abs(rad) > 1e-6;
      const cxSrc = x + w / 2, cySrc = y + h / 2;
      for (const layer of d.layers) {
        if (layer.type === 'adjust' || layer.type === 'folder') continue;
        const nc = K.createCanvas(w, h); const c = nc.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
        if (!hasRot) c.drawImage(layer.canvas, -x, -y);
        else { c.translate(w / 2, h / 2); c.rotate(rad); c.translate(-cxSrc, -cySrc); c.drawImage(layer.canvas, 0, 0); }
        layer.canvas = nc; layer.ctx = nc.getContext('2d');
      }
      d.width = w; d.height = h;
      if (K.state.selection) K.state.selection = null;
    });
  }

  // ---------------- Hoja: Modo de color ----------------
  const COLOR_MODES = [['color', 'Color'], ['gray', 'Escala de grises'], ['bw', 'Blanco y negro']];
  function ensureColorModeSheet() {
    if ($('colorModeSheet')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="colorModeSheet" class="dialog parity-sheet color-mode-sheet">
        <div class="ps-head"><h2>Modo de color</h2><button class="ps-ok" data-close="colorModeSheet" type="button" aria-label="Listo"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body">
          <div class="ps-card">
            <div class="ps-row"><span>Modo de color</span><select id="cmMode" aria-label="Modo de color">${COLOR_MODES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div>
          </div>
          <p class="hint">Al cambiar a escala de grises o blanco y negro se convierten las capas actuales. El modo se guarda con el proyecto y afecta también al manuscrito de manga.</p>
        </div>
      </dialog>`);
    const dlg = $('colorModeSheet');
    $('cmMode').addEventListener('change', (e) => {
      const mode = e.target.value; const doc = K.state.doc; if (!doc) return;
      if (mode === 'color') { doc.colorMode = 'color'; K.state.colorMode = 'color'; K.markDirty(); toast('Modo de color: Color'); return; }
      dlg.close();
      applyDocChange(mode === 'gray' ? 'Modo de color: Escala de grises' : 'Modo de color: Blanco y negro', (d) => {
        d.colorMode = mode; K.state.colorMode = mode;
        for (const layer of d.layers) {
          if (layer.type === 'adjust' || layer.type === 'folder' || !layer.ctx) continue;
          const img = layer.ctx.getImageData(0, 0, d.width, d.height); const px = img.data;
          for (let i = 0; i < px.length; i += 4) {
            if (px[i + 3] === 0) continue;
            const lum = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
            const v = mode === 'bw' ? (lum >= 128 ? 255 : 0) : lum;
            px[i] = px[i + 1] = px[i + 2] = v;
          }
          layer.ctx.putImageData(img, 0, 0);
        }
        if (d.background && d.background !== 'checker' && d.background !== 'checker-dark' && d.background !== 'transparent') {
          const [r, g, b] = K.hexToRgb(d.background); const lum = r * 0.299 + g * 0.587 + b * 0.114; const v = mode === 'bw' ? (lum >= 128 ? 255 : 0) : Math.round(lum);
          d.background = K.rgbToHex(v, v, v);
        }
      });
    });
  }
  function openColorMode() { ensureColorModeSheet(); const sel = $('cmMode'); if (sel) sel.value = (K.state.doc && K.state.doc.colorMode) || 'color'; const d = $('colorModeSheet'); if (d && !d.open) d.showModal(); }

  function init() {
    ensureMenu();
    const hook = () => { if (window.KreaIO) window.KreaIO.openCanvasDialog = openCanvasMenu; };
    hook(); setTimeout(hook, 80); setTimeout(hook, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

  window.KreaCanvas = { openCanvasMenu, openResizeCanvas, openCrop, openResizeImage, openColorMode, rotateDoc, flipDoc, cropActive: () => cropMode.active, cropInfo: () => ({ active: cropMode.active, x: cropMode.x, y: cropMode.y, w: cropMode.w, h: cropMode.h, angle: cropMode.angle }), _cropApply: applyCropMode, _cropCancel: closeCropMode };
})();
