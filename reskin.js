/* =====================================================================
   KREA — RESKIN GRAFITO / ESMERALDA
   Módulo de experiencia local: inicio/galería, referencia, capas,
   biblioteca y editor de pinceles, color, guardado y ajustes.
   Todo el estado vive en este navegador. Sin cuentas, red ni nube.
   ===================================================================== */
(() => {
  'use strict';
  const K = window.Krea, U = window.KreaUI, IO = window.KreaIO;
  if (!K || !U) { console.error('Krea no está disponible'); return; }
  const $ = U.$, toast = (m) => K.showToast(m);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = K.clamp;
  const LS = {
    get(key, fallback) { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }
  };

  // ---------------------------------------------------------------------
  // Diálogos y desplegables propios estilo ibisPaint (sin prompt/confirm/select vanilla)
  // ---------------------------------------------------------------------
  let ibisModalResolve = null, ibisSelectEl = null, ibisSelectTarget = null;
  function ensureIbisModal() {
    if ($('ibisModalDialog')) return $('ibisModalDialog');
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="ibisModalDialog" class="dialog ibis-modal-dialog" aria-modal="true">
        <div class="dialog-head"><h2 id="ibisModalTitle">Krea</h2></div>
        <div class="dialog-body">
          <p class="hint" id="ibisModalMessage"></p>
          <input id="ibisModalInput" type="text" maxlength="120" autocomplete="off" spellcheck="false" aria-label="Texto">
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" id="ibisModalCancel">Cancelar</button>
          <button type="button" class="btn primary" id="ibisModalOk">Aceptar</button>
        </div>
      </dialog>`);
    const dlg = $('ibisModalDialog'), input = $('ibisModalInput');
    const finish = (val) => {
      const r = ibisModalResolve; ibisModalResolve = null;
      try { if (dlg.open) dlg.close(); } catch (e) { dlg.removeAttribute('open'); }
      if (r) { try { r(val); } catch (e) {} }
    };
    dlg._ibisFinish = finish;
    $('ibisModalOk').addEventListener('click', () => {
      const mode = dlg.dataset.mode || 'confirm';
      finish(mode === 'prompt' ? input.value : true);
    });
    $('ibisModalCancel').addEventListener('click', () => finish(dlg.dataset.mode === 'confirm' ? false : null));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(dlg.dataset.mode === 'confirm' ? false : null); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) finish(dlg.dataset.mode === 'confirm' ? false : null); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); $('ibisModalOk').click(); }
    });
    return dlg;
  }
  function ibisModal(opts) {
    opts = opts || {};
    const dlg = ensureIbisModal(), input = $('ibisModalInput');
    if (dlg.open) { try { dlg._ibisFinish(dlg.dataset.mode === 'confirm' ? false : null); } catch (e) {} }
    const mode = opts.mode === 'prompt' ? 'prompt' : 'confirm';
    dlg.dataset.mode = mode;
    $('ibisModalTitle').textContent = opts.title || (mode === 'prompt' ? 'Escribir nombre' : 'Confirmar');
    $('ibisModalMessage').textContent = opts.message || '';
    $('ibisModalMessage').style.display = opts.message ? '' : 'none';
    $('ibisModalOk').textContent = opts.okText || 'Aceptar';
    $('ibisModalCancel').textContent = opts.cancelText || 'Cancelar';
    $('ibisModalOk').classList.toggle('danger', !!opts.danger);
    $('ibisModalOk').classList.toggle('primary', !opts.danger);
    const body = dlg.querySelector('.dialog-body');
    if (mode === 'prompt') {
      body.classList.add('has-input');
      input.style.display = '';
      input.value = opts.value == null ? '' : String(opts.value);
      input.placeholder = opts.placeholder || '';
      input.maxLength = opts.maxLength || 120;
    } else {
      body.classList.remove('has-input');
      input.style.display = 'none';
    }
    return new Promise((resolve) => {
      ibisModalResolve = resolve;
      try { if (!dlg.open) dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
      if (mode === 'prompt') setTimeout(() => { try { input.focus(); input.select(); } catch (e) {} }, 40);
    });
  }
  function askText(title, value, opts) {
    let o = opts || {}, ttl = title, val = value;
    // Compatibilidad: askText({ title, message, value, okText, ... }) o askText(título, valor, opts)
    if (title && typeof title === 'object') {
      o = Object.assign({}, title, (value && typeof value === 'object') ? value : {});
      ttl = o.title || o.message || 'Escribir'; val = o.value;
    }
    return ibisModal({ mode: 'prompt', title: o.title || ttl || 'Escribir', message: o.message != null ? o.message : (ttl || ''), value: val == null ? '' : val, placeholder: o.placeholder || '', okText: o.okText || 'Aceptar', cancelText: o.cancelText || 'Cancelar', maxLength: o.maxLength });
  }
  function askConfirm(message, opts) {
    opts = opts || {};
    return ibisModal({ mode: 'confirm', title: opts.title || 'Confirmar', message: message || '', okText: opts.okText || 'Aceptar', cancelText: opts.cancelText || 'Cancelar', danger: !!opts.danger });
  }
  function closeIbisSelect() {
    if (!ibisSelectEl) return false;
    const el = ibisSelectEl; ibisSelectEl = null; ibisSelectTarget = null;
    try { if (el.open) el.close(); } catch (e) {}
    try { el.remove(); } catch (e) {}
    return true;
  }
  function openIbisSelect(sel) {
    if (!sel) return;
    closeIbisSelect();
    ibisSelectTarget = sel;
    const menu = document.createElement('dialog');
    menu.id = 'ibisSelectMenu'; menu.className = 'ibis-select-menu'; menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-modal', 'false');
    menu.addEventListener('click', (ev) => {
      if (ev.target === menu) { ev.preventDefault(); closeIbisSelect(); }
    });
    menu.addEventListener('cancel', (ev) => { ev.preventDefault(); closeIbisSelect(); });
    const label = sel.getAttribute('aria-label') || sel.closest('label')?.querySelector('span')?.textContent || sel.closest('.field-row')?.querySelector('span')?.textContent || sel.closest('.save-row')?.querySelector('span')?.textContent || sel.title || 'Elegir opción';
    const head = document.createElement('div'); head.className = 'ibis-select-head'; head.textContent = String(label).trim().slice(0, 60); menu.appendChild(head);
    const list = document.createElement('div'); list.className = 'ibis-select-list';
    const opts = [...sel.options];
    opts.forEach((opt, idx) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ibis-select-item' + (idx === sel.selectedIndex ? ' active' : '') + (opt.disabled ? ' disabled' : ''); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', idx === sel.selectedIndex ? 'true' : 'false');
      b.dataset.value = opt.value;
      const txt = document.createElement('span'); txt.textContent = opt.textContent || opt.value;
      const chk = document.createElement('i'); chk.className = 'ibis-select-check'; chk.setAttribute('aria-hidden', 'true');
      b.append(txt, chk);
      if (opt.disabled) b.disabled = true;
      b.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (opt.disabled) return;
        const changed = sel.value !== opt.value;
        sel.value = opt.value;
        try { sel.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
        closeIbisSelect();
        if (!changed) return;
      });
      list.appendChild(b);
    });
    menu.appendChild(list);
    document.body.appendChild(menu);
    ibisSelectEl = menu;
    const r = sel.getBoundingClientRect();
    const mobile = window.innerWidth <= 600;
    if (mobile) {
      menu.classList.add('sheet');
      menu.style.left = '8px'; menu.style.right = '8px'; menu.style.bottom = '12px'; menu.style.top = 'auto'; menu.style.width = 'auto'; menu.style.maxHeight = 'min(68dvh, 440px)';
    } else {
      const mw = Math.min(320, Math.max(220, r.width), window.innerWidth - 16);
      const mh = Math.min(360, 70 + opts.length * 44);
      const left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.left));
      let top = r.bottom + 6;
      if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
      menu.style.left = Math.round(left) + 'px'; menu.style.top = Math.round(top) + 'px'; menu.style.width = Math.round(mw) + 'px';
    }
    try { if (!menu.open) menu.showModal(); } catch (e) { menu.setAttribute('open', ''); }
  }
  function installIbisUI() {
    ensureIbisModal();
    U.askText = askText; U.askPrompt = askText; U.askConfirm = askConfirm; U.promptDialog = askText; U.confirmDialog = askConfirm;
    U.openSelectMenu = openIbisSelect; U.closeIbisSelect = closeIbisSelect;
    if (document.documentElement.dataset.ibisVanillaUi) return;
    document.documentElement.dataset.ibisVanillaUi = '1';
    // Desplegables <select> con menú propio redondeado (sin el picker nativo blanco)
    document.addEventListener('pointerdown', (e) => {
      const sel = e.target && e.target.closest ? e.target.closest('select') : null;
      if (!sel || sel.disabled || sel.multiple || sel.dataset.nativeSelect === '1') return;
      if (sel.closest('#ibisSelectMenu')) return;
      e.preventDefault(); e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err) {}
      sel._ibisOpenedAt = performance.now();
      openIbisSelect(sel);
    }, true);
    document.addEventListener('click', (e) => {
      const sel = e.target && e.target.closest ? e.target.closest('select') : null;
      if (!sel || sel.disabled || sel.multiple || sel.dataset.nativeSelect === '1') return;
      if (sel._ibisOpenedAt && performance.now() - sel._ibisOpenedAt < 900) { e.preventDefault(); e.stopPropagation(); return; }
      e.preventDefault(); e.stopPropagation();
      openIbisSelect(sel);
    }, true);
    document.addEventListener('pointerdown', (e) => {
      if (!ibisSelectEl) return;
      if (e.target.closest && e.target.closest('#ibisSelectMenu')) return;
      closeIbisSelect();
    }, true);
    window.addEventListener('resize', () => { if (ibisSelectEl) closeIbisSelect(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ibisSelectEl) { e.preventDefault(); closeIbisSelect(); } });
    // Evitar el menú contextual "vanilla" del navegador/WebView en la interfaz (se permite en campos de texto)
    document.addEventListener('contextmenu', (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
    }, true);
  }

  // ---------------------------------------------------------------------
  // Ajustes locales (bloque 6)
  // ---------------------------------------------------------------------
  const SETTINGS_DEFAULTS = {
    gestureUndo2: true, gestureRedo3: true, quickPickTime: 0.5, showRotation: true,
    refWindow: false, themeColor: 'normal', zoomInterp: 'smooth', pixelSmall: true,
    suggestAfterImport: true, leftToolbar: true, toolPaletteMode: 'side', toolPaletteCols: 2,
    toolLabels: true, undoMsg: true, sound: false, layerRowNormal: 75, layerRowFloating: 51,
    dragLeftReorder: false, thumbMode: 'all', bgColor: '#9a9da0', bgTextureStrength: 100, videoWatermark: true,
    showShortcuts: true, pickerNoLayerSelect: true,
    pressureOn: true, pressurePoints: [[0, 0], [0.5, 0.5], [1, 1]],
    touchDX: 0, touchDY: 0,
    cursorBrush: 'circle', cursorOther: 'crosshair', cursorCross: false, cursorMouse: 'default', cursorContext: true,
    palmRejection: true, penPressure: true, penButton1: 'undo', penButton2: 'toggle',
    proSaveFill: false, proSaveStab: false, proSaveShape: false, proSaveSelect: false, proSaveFilter: false, proSaveAdjust: false,
    proLayerActive: true, proSizeCanvas: false, proAutoMem: true, proPredict: false, proTouchHistory: true,
    tutorialsSeen: false
  };
  const settings = Object.assign({}, SETTINGS_DEFAULTS, LS.get('krea:settings2', {}));
  settings.pressurePoints = Array.isArray(settings.pressurePoints) && settings.pressurePoints.length >= 2 ? settings.pressurePoints : SETTINGS_DEFAULTS.pressurePoints;
  // Tema normal ibisPaint por defecto: se retira el antiguo modo oscuro/claro de la interfaz
  if (settings.themeColor !== 'normal') {
    settings.themeColor = 'normal';
    try { LS.set('krea:settings2', settings); } catch (e) {}
  }
  // Migración: la curva antigua de 5 puntos con ondulaciones se sustituye por una curva limpia (0,0)-(0.5,0.5)-(1,1)
  if (JSON.stringify(settings.pressurePoints) === JSON.stringify([[0, 0], [0.25, 0.2], [0.5, 0.5], [0.75, 0.8], [1, 1]])) settings.pressurePoints = SETTINGS_DEFAULTS.pressurePoints.map((p) => p.slice());
  if (!settings.bgColor || settings.bgColor === '#14171c' || settings.bgColor === '#f4f2ed' || settings.bgColor === '#b9b9b6') settings.bgColor = '#9a9da0';
  // Interpolación monótona (sin ondulaciones) para la curva de presión
  function monotoneEval(pts, t) {
    const n = pts.length; if (!n) return clamp(t, 0, 1); if (n === 1) return clamp(pts[0][1], 0, 1);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (t <= xs[0]) return clamp(ys[0], 0, 1); if (t >= xs[n - 1]) return clamp(ys[n - 1], 0, 1);
    const h = [], d = [];
    for (let i = 0; i < n - 1; i++) { h[i] = Math.max(1e-5, xs[i + 1] - xs[i]); d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    const m = new Array(n).fill(0); m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
    let k = 0; while (k < n - 2 && t > xs[k + 1]) k++;
    const hh = h[k], u = (t - xs[k]) / hh, u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    return clamp(h00 * ys[k] + h10 * hh * m[k] + h01 * ys[k + 1] + h11 * hh * m[k + 1], 0, 1);
  }
  const proSnapshot = { fill: null, stab: null, shape: null, select: null };

  function saveSettings2() { LS.set('krea:settings2', settings); }

  // ---------------------------------------------------------------------
  // Tema normal ibisPaint (único): la personalización visual es el color
  // del exterior del lienzo (settings.bgColor), no un modo oscuro global.
  // ---------------------------------------------------------------------
  function applyTheme() {
    document.documentElement.classList.remove('theme-light');
    settings.themeColor = 'normal';
  }

  function initTheme() {
    // Logo original de Krea en esmeralda/teal (sin azul marino ni degradados ajenos)
    document.querySelectorAll('#kreaGradHomeBig stop, #kreaGradHomeMini stop').forEach((stop, i) => {
      const colors = ['#34d399', '#10b981', '#0d9488'];
      stop.setAttribute('stop-color', colors[i % 3]);
    });
    document.querySelectorAll('.home-logo path, .home-mark path').forEach((p) => p.setAttribute('stroke', '#06251b'));
    applyTheme();
    // Cabecera de inicio como ibis: cómo utilizar y ajustes (sin duplicar Mi galería / Nuevo lienzo)
    $('homeHelpTopBtn')?.addEventListener('click', () => { U.closePopups && U.closePopups(); const d = $('helpDialog'); if (d && !d.open) d.showModal(); });
    $('homeSettingsTopBtn')?.addEventListener('click', () => {
      U.closePopups && U.closePopups();
      fillSettingsUI();
      const d = $('settingsDialog'); if (d && !d.open) d.showModal();
      setTimeout(() => { window.__kreaRedrawPressure && window.__kreaRedrawPressure(); }, 30);
    });
  }

  // ---------------------------------------------------------------------
  // Bloque 1 — Galería, papelera, almacenamiento, nuevo lienzo
  // ---------------------------------------------------------------------
  let gallerySelected = null;
  const gallerySelectedSet = new Set();
  let galleryMediaMap = {};
  function refreshMediaMap() { galleryMediaMap = LS.get('krea:media', {}) || {}; }
  function storageFolder() { return localStorage.getItem('krea:storageFolder') || 'Almacenamiento interno / Galería local'; }
  function importPath() { return localStorage.getItem('krea:importPath') || 'Importaciones / Lienzo y referencia'; }
  function fmtBytes(n) { if (!n) return '0 KB'; if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB'; return (n / (1024 * 1024)).toFixed(1) + ' MB'; }

  async function updateGalleryInfo(records) {
    const info = $('galleryStatusInfo');
    if (!info) return;
    if (!records) { try { records = await K.dbGetAll(); } catch (e) { records = []; } }
    const active = records.filter((r) => !r.deletedAt);
    const trash = records.filter((r) => r.deletedAt);
    const bytes = records.reduce((a, r) => a + (r.thumb ? r.thumb.size || 0 : 0) + (Array.isArray(r.layers) ? r.layers.reduce((b, l) => b + (l.blob && l.blob.size ? l.blob.size : 0), 0) : 0), 0);
    const sel = gallerySelected ? active.find((r) => r.id === gallerySelected) : null;
    info.innerHTML = `<span class="k-chip">${active.length} obras</span><span class="k-chip">${trash.length} en papelera</span><span class="k-chip">${fmtBytes(bytes)}</span><span class="k-chip" title="Carpeta de almacenamiento interno">${esc(storageFolder())}</span>${sel ? `<span class="k-chip" style="color:var(--accent-3)">Seleccionada: ${esc(sel.name || 'Sin título')}</span>` : ''}`;
    const editBtn = $('galEditBtn');
    if (editBtn) editBtn.classList.toggle('ready', gallerySelectedSet.size > 0 || !!sel);
    const bb = $('galleryBatchBar');
    if (bb) { bb.classList.toggle('hidden', !gallerySelectedSet.size && !dlgSelecting()); $('gbCount').textContent = gallerySelectedSet.size + ' seleccionada' + (gallerySelectedSet.size === 1 ? '' : 's'); }
  }

  function dlgSelecting() { const d = K.el && K.el.galleryDialog; return !!(d && d.classList.contains('selecting')); }
  function setGallerySelected(id, forceOn) {
    if (!id) return;
    const on = forceOn === true ? true : (forceOn === false ? false : !gallerySelectedSet.has(id));
    if (on) { gallerySelectedSet.add(id); gallerySelected = id; } else { gallerySelectedSet.delete(id); if (gallerySelected === id) gallerySelected = Array.from(gallerySelectedSet).pop() || null; }
    document.querySelectorAll('#galleryGrid .gallery-card').forEach((card) => {
      const rid = card.dataset.recordId; const sel = gallerySelectedSet.has(rid);
      card.classList.toggle('selected', sel);
      const chk = card.querySelector('.gal-select');
      if (chk) chk.classList.toggle('on', sel);
    });
    updateGalleryInfo();
  }

  function decorateGallery() {
    refreshMediaMap();
    const grid = K.el.galleryGrid;
    if (!grid) return;
    grid.querySelectorAll('.gallery-card').forEach((card) => {
      // Asociar la tarjeta con su registro por miniatura/nombre mediante la lista de la galería
    });
    // La galería original no expone data-id: lo añadimos observando el DOM tras renderGallery
    K.dbGetAll().then((records) => {
      const active = records.filter((r) => !r.deletedAt).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const recById = new Map(records.map((r) => [r.id, r]));
      const cards = Array.from(grid.querySelectorAll('.gallery-card'));
      cards.forEach((card, i) => {
        let rec = card.dataset.recordId ? recById.get(card.dataset.recordId) : null;
        if (!rec) { rec = active[i]; if (rec) card.dataset.recordId = rec.id; }
        if (!rec) return;
        card.dataset.recordId = rec.id;
        if (!card.querySelector('.gal-select') && !card.querySelector('.gallery-folder-select') === false) {
          const btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'gal-select' + (gallerySelectedSet.has(rec.id) ? ' on' : ''); btn.title = 'Seleccionar obra';
          btn.setAttribute('aria-label', 'Seleccionar obra');
          btn.innerHTML = '<svg><use href="#i-check"></use></svg>';
          btn.addEventListener('click', (ev) => { ev.stopPropagation(); setGallerySelected(rec.id); });
          card.appendChild(btn);
        }
        const media = galleryMediaMap[rec.id];
        if (rec.patternBrush && !card.querySelector('.project-badge')) {
          const b = document.createElement('span'); b.className = 'project-badge pattern-badge'; b.title = 'Pincel con patrón original';
          b.innerHTML = '<svg><use href="#i-brush"></use></svg>';
          card.appendChild(b);
        } else if (media && media.type === 'animation' && !card.querySelector('.project-badge')) {
          const b = document.createElement('span'); b.className = 'project-badge animation-badge'; b.title = 'Animación';
          b.innerHTML = '<svg><use href="#i-film"></use></svg>';
          card.appendChild(b);
        }
        if (rec.deletedAt) card.dataset.deleted = '1';
        card.classList.toggle('selected', gallerySelectedSet.has(rec.id));
      });
      const t = $('galTitle'); if (t) t.textContent = `Mi galería (${active.length})`;
      updateGalleryInfo(records);
    }).catch(() => {});
  }

  function initGallery() {
    const dlg = K.el.galleryDialog;
    if (!dlg) return;
    const obs = new MutationObserver(() => { if (dlg.open) decorateGallery(); });
    obs.observe(K.el.galleryGrid, { childList: true });
    // Cabecera tipo referencia: ‹ Atrás | Mi galería (N) | Seleccionar
    const head = dlg.querySelector('.dialog-head');
    if (head && !$('galSelectModeBtn')) {
      const h2 = head.querySelector('h2'); const sub = head.querySelector('.dialog-sub'); const closeBtn = head.querySelector('.dialog-close');
      if (h2) {
        const wrap = h2.parentElement;
        h2.id = 'galTitle'; h2.textContent = 'Mi galería';
        if (sub) sub.remove();
        head.insertBefore(h2, head.firstChild);
        if (wrap && wrap !== head && !wrap.children.length) wrap.remove();
      }
      const toggle = document.createElement('button'); toggle.type = 'button'; toggle.id = 'galSelectModeBtn'; toggle.className = 'gal-select-toggle'; toggle.textContent = 'Seleccionar';
      if (closeBtn) { closeBtn.innerHTML = '‹ Atrás'; closeBtn.classList.add('gal-back-btn'); closeBtn.setAttribute('aria-label', 'Atrás'); }
      head.append(toggle, closeBtn);
      toggle.addEventListener('click', () => {
        const on = dlg.classList.toggle('selecting');
        toggle.textContent = on ? 'Cancelar' : 'Seleccionar';
        if (!on) { gallerySelected = null; gallerySelectedSet.clear(); document.querySelectorAll('#galleryGrid .gallery-card').forEach((c) => { c.classList.remove('selected'); c.querySelector('.gal-select')?.classList.remove('on'); }); updateGalleryInfo(); }
      });
    }
    // Barra de acciones en lote para selección múltiple
    const ensureBatchBar = () => {
      if ($('galleryBatchBar') || !dlg.querySelector('.gallery-bottombar')) return;
      const bar = document.createElement('div'); bar.id = 'galleryBatchBar'; bar.className = 'gallery-batch-bar hidden';
      bar.innerHTML = '<span id="gbCount">0 seleccionadas</span><button type="button" id="gbAll">Todas</button><button type="button" id="gbMove">Mover</button><button type="button" id="gbExport">Exportar</button><button type="button" id="gbDelete">Eliminar</button><button type="button" id="gbCancel">Cancelar</button>';
      const foot = dlg.querySelector('.gallery-bottombar'); foot.parentNode.insertBefore(bar, foot);
      $('gbCancel')?.addEventListener('click', () => { gallerySelectedSet.clear(); gallerySelected = null; dlg.classList.remove('selecting'); const tg = $('galSelectModeBtn'); if (tg) tg.textContent = 'Seleccionar'; dlg.querySelectorAll('.gallery-card').forEach((c) => { c.classList.remove('selected'); c.querySelector('.gal-select')?.classList.remove('on'); }); updateGalleryInfo(); });
      $('gbAll')?.addEventListener('click', () => { dlg.querySelectorAll('#galleryGrid .gallery-card').forEach((c) => { if (c.dataset.recordId) { gallerySelectedSet.add(c.dataset.recordId); c.classList.add('selected'); c.querySelector('.gal-select')?.classList.add('on'); } }); gallerySelected = Array.from(gallerySelectedSet).pop() || null; updateGalleryInfo(); });
      $('gbMove')?.addEventListener('click', async () => {
        const ids = Array.from(gallerySelectedSet); if (!ids.length) return;
        const name = U.askText ? await U.askText({ title: 'Mover a carpeta', message: 'Nombre de la carpeta (existente o nueva; vacío = Sin carpeta):', value: '', okText: 'Mover', maxLength: 40 }) : prompt('Carpeta:', '');
        if (name === null) return;
        const clean = String(name).trim().slice(0, 40); const folders = K.getFolders(); if (clean && !folders.includes(clean)) { folders.push(clean); K.saveFolders && K.saveFolders(folders); }
        let n = 0; for (const id of ids) { const rec = await K.dbGet(id); if (!rec) continue; rec.folder = clean || null; await K.dbPut(rec); n++; }
        gallerySelectedSet.clear(); gallerySelected = null; updateGalleryInfo(); await K.renderGallery(); toast(n + ' proyecto' + (n === 1 ? '' : 's') + ' movido' + (n === 1 ? '' : 's') + (clean ? ' a «' + clean + '»' : ' a Sin carpeta'));
      });
      $('gbExport')?.addEventListener('click', async () => {
        const ids = Array.from(gallerySelectedSet); let n = 0;
        for (const id of ids) { const rec = await K.dbGet(id); if (!rec || !rec.thumb) continue; const fname = (U.safeName ? U.safeName(rec.name || 'krea', 'krea') : 'krea') + '.png'; if (U.downloadBlob) U.downloadBlob(rec.thumb, fname); n++; }
        toast(n ? 'Exportadas ' + n + ' miniaturas PNG' : 'Las obras seleccionadas no tienen miniatura exportable');
      });
      $('gbDelete')?.addEventListener('click', async () => {
        const ids = Array.from(gallerySelectedSet); if (!ids.length) return;
        const ok = U.askConfirm ? await U.askConfirm(`¿Eliminar ${ids.length} obra${ids.length === 1 ? '' : 's'} seleccionada${ids.length === 1 ? '' : 's'}?`, { title: 'Eliminar seleccionadas', okText: 'Eliminar', danger: true }) : confirm('¿Eliminar seleccionadas?');
        if (!ok) return;
        const trashMode = $('galleryTrashBtn')?.classList.contains('active');
        for (const id of ids) { if (trashMode) await K.dbDelete(id); else { const rec = await K.dbGet(id); if (rec) { rec.deletedAt = Date.now(); rec.updatedAt = Date.now(); await K.dbPut(rec); } } }
        gallerySelectedSet.clear(); gallerySelected = null; updateGalleryInfo(); await K.renderGallery(); toast(ids.length + ' obra' + (ids.length === 1 ? '' : 's') + ' ' + (trashMode ? 'eliminada' + (ids.length === 1 ? '' : 's') + ' definitivamente' : 'movida' + (ids.length === 1 ? '' : 's') + ' a la papelera'));
      });
    };
    ensureBatchBar();
    // Selector de orden de la galería (recientes / antiguos / nombre)
    const gtools = dlg.querySelector('.gallery-tools');
    if (gtools && !$('gallerySort')) {
      const sel = document.createElement('select'); sel.id = 'gallerySort'; sel.setAttribute('aria-label', 'Ordenar galería');
      sel.innerHTML = '<option value="recent">Recientes</option><option value="oldest">Más antiguos</option><option value="name">Nombre A–Z</option>';
      sel.addEventListener('change', () => { try { K.setGallerySort && K.setGallerySort(sel.value); } catch (e) {} });
      gtools.insertBefore(sel, gtools.firstChild);
    }
    // ⋮ de la galería: acciones que en ibis viven en el menú, no como botones sueltos arriba
    const gm = $('galleryMoreMenu');
    if (gm && !$('galNewFolderItem')) {
      const mkItem = (id, text, handler) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'back-item'; b.textContent = text; b.addEventListener('click', handler); return b; };
      gm.insertBefore(mkItem('galNewFolderItem', 'Nueva carpeta…', () => { gm.classList.add('hidden'); $('newFolderBtn')?.click(); }), $('galTrashItem'));
      gm.insertBefore(mkItem('galImportBackupItem', 'Importar respaldo .ipv…', () => { gm.classList.add('hidden'); $('importBackupBtn')?.click(); }), $('galTrashItem'));
    }
    dlg.addEventListener('close', () => { gallerySelected = null; gallerySelectedSet.clear(); dlg.classList.remove('selecting'); const tg = $('galSelectModeBtn'); if (tg) tg.textContent = 'Seleccionar'; const m = $('galleryMoreMenu'); if (m) m.classList.add('hidden'); });
    dlg.addEventListener('click', async (e) => {
      if (!dlg.classList.contains('selecting')) return;
      const card = e.target.closest('.gallery-card');
      if (card && !e.target.closest('button,select') && card.dataset.recordId) setGallerySelected(card.dataset.recordId);
    });

    const openSelected = async () => {
      const rec = gallerySelected ? await K.dbGet(gallerySelected) : null;
      return rec;
    };
    $('galNewBtn2')?.addEventListener('click', () => { dlg.close(); K.openNewDialog(); });
    $('galInfoBtn')?.addEventListener('click', () => {
      const info = $('galleryStatusInfo'); if (!info) return;
      info.classList.toggle('expanded');
      updateGalleryInfo();
    });
    $('galPlayBtn')?.addEventListener('click', async () => {
      const rec = await openSelected();
      if (!rec) { toast('Selecciona una obra con ▶ para reproducir su animación'); return; }
      await K.openProjectRecord(rec);
      setTimeout(() => { try { IO.openAnimation(); } catch (err) { toast('Abre la animación desde el menú ←'); } }, 450);
    });
    $('galShareBtn')?.addEventListener('click', async () => {
      const rec = await openSelected();
      if (!rec) { toast('Selecciona una obra para compartir'); return; }
      try {
        const blob = rec.thumb || (rec.layers && rec.layers[rec.layers.length - 1] && rec.layers[rec.layers.length - 1].blob);
        if (!blob) { toast('Esta obra aún no tiene miniatura exportable'); return; }
        const file = new File([blob], `${U.safeName(rec.name || 'krea', 'krea')}.png`, { type: blob.type || 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: rec.name || 'Krea' }); toast('Compartido'); }
        else { U.downloadBlob(blob, file.name); toast('Imagen descargada para compartir (sin red)'); }
      } catch (err) { if (err && err.name !== 'AbortError') toast('No se pudo compartir'); }
    });
    $('galMoreBtn')?.addEventListener('click', (e) => { e.stopPropagation(); $('galleryMoreMenu')?.classList.toggle('hidden'); });
    document.addEventListener('click', (e) => { if (e.target.closest('#galleryMoreMenu,#galMoreBtn')) return; const m = $('galleryMoreMenu'); if (m && !m.classList.contains('hidden')) m.classList.add('hidden'); });
    $('galTrashItem')?.addEventListener('click', () => {
      $('galleryMoreMenu')?.classList.add('hidden');
      const trashBtn = $('galleryTrashBtn');
      if (trashBtn && !trashBtn.classList.contains('active')) trashBtn.click();
      toast('Obras eliminadas recientemente: pulsa Restaurar para recuperarlas');
    });
    $('galStorageItem')?.addEventListener('click', async () => {
      $('galleryMoreMenu')?.classList.add('hidden');
      const next = U.askText
        ? await U.askText({ title: 'Carpeta de almacenamiento', message: 'Carpeta de almacenamiento interno (se guarda en este dispositivo):', value: storageFolder(), okText: 'Guardar', maxLength: 120 })
        : prompt('Carpeta de almacenamiento interno (se guarda en este dispositivo):', storageFolder());
      if (next === null) return;
      const clean = next.trim().slice(0, 120) || 'Almacenamiento interno / Galería local';
      localStorage.setItem('krea:storageFolder', clean);
      updateGalleryInfo(); toast('Carpeta de almacenamiento interno actualizada');
    });
    $('galImportPathItem')?.addEventListener('click', () => {
      $('galleryMoreMenu')?.classList.add('hidden');
      const p = importPath();
      LS.set('krea:importPath', p);
      toast('Ruta de importación: ' + p);
      const info = $('galleryStatusInfo');
      if (info) { info.classList.add('expanded'); info.insertAdjacentHTML('beforeend', `<span class="k-chip" style="color:var(--accent-3)">Importación: ${esc(p)}</span>`); }
    });
    $('galEditBtn')?.addEventListener('click', async () => {
      const rec = await openSelected();
      if (!rec) { toast('Toca una miniatura para seleccionarla y pulsa Editar'); return; }
      dlg.close();
      await K.openProjectRecord(rec);
    });
    // La galería se vuelve a pintar en varios pasos: decoramos en cuanto haya tarjetas sin identificar.
    setInterval(() => {
      if (!dlg.open) return;
      const cards = K.el.galleryGrid.querySelectorAll('.gallery-card');
      if (cards.length && Array.from(cards).some((c) => !c.dataset.recordId)) decorateGallery();
    }, 220);
  }

  let openAnimSizeDialog = () => {};
  const animCustomPrefs = (() => { try { const o = JSON.parse(localStorage.getItem('krea:animCustom') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } })();
  const animCustom = {
    w: clamp(Math.round(+animCustomPrefs.w || 1000), 64, 1920),
    h: clamp(Math.round(+animCustomPrefs.h || 738), 64, 1920),
    fps: clamp(Math.round(+animCustomPrefs.fps || 12), 1, 60)
  };
  function initAnimSizeDialog() {
    const dlg = $('animSizeDialog'); if (!dlg) return;
    const cv = $('animSizePreview'), ctx = cv ? cv.getContext('2d') : null;
    let raf = 0, start = 0;
    const sync = () => {
      const setVal = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = String(v); };
      setVal('animSizeWRange', animCustom.w); setVal('animSizeWNum', animCustom.w);
      setVal('animSizeHRange', animCustom.h); setVal('animSizeHNum', animCustom.h);
      setVal('animSizeFps', animCustom.fps);
      const ro = $('animSizeReadout'); if (ro) ro.textContent = `${animCustom.w} × ${animCustom.h}`;
      const fv = $('animSizeFpsVal'); if (fv) fv.textContent = String(animCustom.fps);
    };
    const drawRunner = (now) => {
      if (!ctx || !dlg.open) return;
      const w = cv.width, h = cv.height;
      if (!start) start = now;
      const t = ((now - start) / 1000) * Math.max(1, animCustom.fps) / 8; // ciclo de zancada
      ctx.fillStyle = '#f4f4f1'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cfcfca'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, h * 0.72); ctx.lineTo(w, h * 0.72); ctx.stroke();
      const cx = w * 0.56, base = h * 0.72, s = Math.min(w, h) / 260;
      const ph = Math.sin(t * Math.PI * 2), ph2 = Math.cos(t * Math.PI * 2);
      ctx.save();
      ctx.strokeStyle = '#24282d'; ctx.fillStyle = '#24282d'; ctx.lineWidth = 4.5 * s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // cabeza
      ctx.beginPath(); ctx.arc(cx + 6 * s, base - 92 * s, 11 * s, 0, Math.PI * 2); ctx.stroke();
      // torso inclinado
      ctx.beginPath(); ctx.moveTo(cx + 4 * s, base - 80 * s); ctx.lineTo(cx - 10 * s, base - 45 * s); ctx.stroke();
      // brazos
      ctx.beginPath();
      ctx.moveTo(cx + 2 * s, base - 74 * s); ctx.lineTo(cx + (24 + 10 * ph) * s, base - (58 - 6 * ph) * s); ctx.lineTo(cx + (34 + 8 * ph) * s, base - (48 + 6 * ph) * s);
      ctx.moveTo(cx + 1 * s, base - 74 * s); ctx.lineTo(cx + (-16 - 12 * ph) * s, base - (56 + 5 * ph) * s); ctx.lineTo(cx + (-26 - 8 * ph) * s, base - (42 - 5 * ph) * s);
      ctx.stroke();
      // piernas
      ctx.beginPath();
      const knee1x = cx + (12 + 18 * ph) * s, knee1y = base - (26 - 4 * ph) * s, foot1x = cx + (8 + 34 * ph) * s, foot1y = base - Math.max(0, 8 * ph) * s;
      ctx.moveTo(cx - 10 * s, base - 45 * s); ctx.lineTo(knee1x, knee1y); ctx.lineTo(foot1x, foot1y);
      const knee2x = cx + (-18 - 16 * ph2) * s, knee2y = base - (24 + 4 * ph2) * s, foot2x = cx + (-6 - 30 * ph2) * s, foot2y = base - Math.max(0, -8 * ph2) * s;
      ctx.moveTo(cx - 10 * s, base - 45 * s); ctx.lineTo(knee2x, knee2y); ctx.lineTo(foot2x, foot2y);
      ctx.stroke();
      ctx.restore();
      raf = requestAnimationFrame(drawRunner);
    };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; start = 0; };
    dlg.addEventListener('close', stop);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close(); } });
    const setW = (v) => { animCustom.w = clamp(Math.round(+v || 1000), 64, 1920); sync(); };
    const setH = (v) => { animCustom.h = clamp(Math.round(+v || 738), 64, 1920); sync(); };
    const setFps = (v) => { animCustom.fps = clamp(Math.round(+v || 12), 1, 60); sync(); };
    $('animSizeWRange')?.addEventListener('input', (e) => setW(e.target.value));
    $('animSizeWNum')?.addEventListener('change', (e) => setW(e.target.value));
    $('animSizeWMinus')?.addEventListener('click', () => setW(animCustom.w - 16));
    $('animSizeWPlus')?.addEventListener('click', () => setW(animCustom.w + 16));
    $('animSizeHRange')?.addEventListener('input', (e) => setH(e.target.value));
    $('animSizeHNum')?.addEventListener('change', (e) => setH(e.target.value));
    $('animSizeHMinus')?.addEventListener('click', () => setH(animCustom.h - 16));
    $('animSizeHPlus')?.addEventListener('click', () => setH(animCustom.h + 16));
    $('animSizeFps')?.addEventListener('input', (e) => setFps(e.target.value));
    $('animSizeFpsMinus')?.addEventListener('click', () => setFps(animCustom.fps - 1));
    $('animSizeFpsPlus')?.addEventListener('click', () => setFps(animCustom.fps + 1));
    $('animSizeAccept')?.addEventListener('click', () => {
      try { localStorage.setItem('krea:animCustom', JSON.stringify(animCustom)); } catch (e) {}
      const preset = dlg._customPreset || document.querySelector('.anim-custom-preset');
      if (preset) {
        preset.dataset.w = String(animCustom.w); preset.dataset.h = String(animCustom.h); preset.dataset.fps = String(animCustom.fps); preset.dataset.dpi = '96';
        const meta = preset.querySelector('.size-meta'); if (meta) meta.textContent = `${animCustom.w} × ${animCustom.h}`;
        document.querySelectorAll('#presetGrid .preset').forEach((b) => b.classList.toggle('active', b === preset));
      }
      if ($('newWidth')) $('newWidth').value = animCustom.w;
      if ($('newHeight')) $('newHeight').value = animCustom.h;
      if ($('newDpi')) $('newDpi').value = 96;
      if (typeof dlg._onAccept === 'function') dlg._onAccept({ w: animCustom.w, h: animCustom.h, fps: animCustom.fps });
      dlg.close();
    });
    openAnimSizeDialog = (preset, onAccept) => {
      dlg._customPreset = preset || null; dlg._onAccept = onAccept || null;
      const src = preset && preset.dataset ? preset : null;
      if (src && src.dataset.w) { animCustom.w = clamp(Math.round(+src.dataset.w || animCustom.w), 64, 1920); animCustom.h = clamp(Math.round(+src.dataset.h || animCustom.h), 64, 1920); }
      sync();
      if (!dlg.open) dlg.showModal();
      stop(); raf = requestAnimationFrame(drawRunner);
    };
  }

  // =====================================================================
  // Diálogo «Nuevo» estilo ibisPaint: filas Carpeta / Importar foto arriba,
  // presets con píldora de resolución y desplegable de variantes de resolución.
  // =====================================================================
  const NEW_RES_VARIANTS = {
    '1080x2408': [[540,1204,144,'SD'],[1080,2408,144,'HD'],[1409,3141,144,'FHD'],[1838,4096,144,'UHD']],
    '2048x2048': [[2048,2048,144],[4096,4096,144],[1024,1024,144],[512,512,96]],
    '1536x2048': [[1536,2048,144],[3072,4096,144],[1200,1600,144],[768,1024,144]],
    '1080x1920': [[1080,1920,144],[2160,3840,144],[720,1280,144],[540,960,144]],
    '1500x500': [[1500,500,96],[2048,683,96],[1024,342,96]],
    '370x320': [[370,320,96],[740,640,96],[185,160,96]],
    '690x4096': [[690,4096,144],[1080,4096,144],[480,2048,144]],
    '1181x1748': [[1181,1748,300],[1378,2039,350],[591,874,150]],
    '1240x1754': [[1240,1754,150],[2480,3508,300],[595,842,72]],
    '874x1240': [[874,1240,150],[1748,2480,300],[419,595,72]],
    '1476x2085': [[1476,2085,150],[1968,2780,200],[738,1043,75]],
    '1039x1476': [[1039,1476,150],[2078,2952,300],[519,738,75]]
  };
  function newResLabel(w, h, dpi, isPrint) {
    return isPrint ? `${dpi} dpi · ${w} × ${h}` : `${w} × ${h}`;
  }
  function newResOptionLabel(w, h, dpi, isPrint, tag) {
    const base = newResLabel(w, h, dpi, isPrint);
    return tag ? `${tag} · ${base}` : base;
  }
  // Diálogo «Tamaño personalizado» (como ibisPaint): W/H con deslizador y campo numérico.
  function ensureNewCustomSizeDialog() {
    if ($('newCustomSizeDialog')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="newCustomSizeDialog" class="dialog new-custom-size-dialog" aria-label="Tamaño personalizado">
        <div class="ncs-head"><h2>Tamaño personalizado</h2><button type="button" class="ncs-close" id="ncsClose" aria-label="Cerrar">×</button></div>
        <div class="ncs-body" tabindex="-1">
          <div class="ncs-preview">
            <div class="ncs-shape-wrap"><i class="ncs-shape" id="ncsShape"></i></div>
            <div class="ncs-dims" id="ncsDims">1024 x 1024</div>
          </div>
          <div class="ncs-row">
            <span class="ncs-lbl">W</span>
            <button type="button" class="ncs-step" data-ncs="-1" data-ncs-key="w" aria-label="Reducir ancho">−</button>
            <input type="range" id="ncsWRange" min="1" max="4096" step="1" value="32" aria-label="Ancho">
            <button type="button" class="ncs-step" data-ncs="1" data-ncs-key="w" aria-label="Aumentar ancho">+</button>
            <input type="number" id="ncsWNum" min="1" max="4096" step="1" value="32" inputmode="numeric" aria-label="Ancho en píxeles">
          </div>
          <div class="ncs-row">
            <span class="ncs-lbl">H</span>
            <button type="button" class="ncs-step" data-ncs="-1" data-ncs-key="h" aria-label="Reducir alto">−</button>
            <input type="range" id="ncsHRange" min="1" max="4096" step="1" value="32" aria-label="Alto">
            <button type="button" class="ncs-step" data-ncs="1" data-ncs-key="h" aria-label="Aumentar alto">+</button>
            <input type="number" id="ncsHNum" min="1" max="4096" step="1" value="32" inputmode="numeric" aria-label="Alto en píxeles">
          </div>
          <p class="ncs-error hidden" id="ncsError">Debe introducir un valor</p>
          <button type="button" class="ncs-ok" id="ncsOk">Aceptar</button>
        </div>
      </dialog>`);
    const dlg = $('newCustomSizeDialog'); if (!dlg) return;
    const updateNcsPreview = () => {
      const w = clamp(parseInt($('ncsWNum')?.value, 10) || 1, 1, 4096);
      const h = clamp(parseInt($('ncsHNum')?.value, 10) || 1, 1, 4096);
      const dims = $('ncsDims'); if (dims) dims.textContent = `${w} x ${h}`;
      const shape = $('ncsShape');
      if (shape) {
        const box = 42, k = box / Math.max(w, h);
        shape.style.width = Math.max(5, Math.round(w * k)) + 'px';
        shape.style.height = Math.max(5, Math.round(h * k)) + 'px';
      }
    };
    const sync = (which, val, fromNum) => {
      const r = which === 'w' ? $('ncsWRange') : $('ncsHRange');
      const n = which === 'w' ? $('ncsWNum') : $('ncsHNum');
      const raw = String(val).trim();
      if (r && fromNum) r.value = Number.isFinite(+raw) && raw !== '' ? clamp(Math.round(+raw), 1, 4096) : r.value;
      if (n && !fromNum) n.value = String(clamp(Math.round(+val), 1, 4096));
      if (r) r.style.setProperty('--fill', clamp(((+r.value || 1) - 1) / 4095 * 100, 0, 100) + '%');
      const err = $('ncsError'); if (err) err.classList.add('hidden');
      updateNcsPreview();
    };
    ['w', 'h'].forEach((k) => {
      const r = k === 'w' ? $('ncsWRange') : $('ncsHRange');
      const n = k === 'w' ? $('ncsWNum') : $('ncsHNum');
      r?.addEventListener('input', () => sync(k, r.value, false));
      n?.addEventListener('input', () => { if (n.value !== '') sync(k, n.value, true); });
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('#ncsClose')) { dlg.close(); return; }
      const step = e.target.closest('[data-ncs]');
      if (step) {
        const k = step.dataset.ncsKey, dir = +step.dataset.ncs || 0;
        const n = k === 'w' ? $('ncsWNum') : $('ncsHNum');
        const cur = Number.isFinite(+n.value) && n.value !== '' ? +n.value : 32;
        sync(k, clamp(Math.round(cur + dir * 16), 1, 4096), false);
        return;
      }
      if (e.target.closest('#ncsOk')) {
        const wRaw = ($('ncsWNum').value || '').trim(), hRaw = ($('ncsHNum').value || '').trim();
        const w = parseInt(wRaw, 10), h = parseInt(hRaw, 10);
        const bad = (txt) => { const err = $('ncsError'); if (err) { err.textContent = txt; err.classList.remove('hidden'); } };
        if (!wRaw || !hRaw || !Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1 || w > 4096 || h > 4096) { bad('Debe introducir un valor (1–4096 px)'); return; }
        const nw = $('newWidth'), nh = $('newHeight');
        if (nw) { nw.value = String(w); nw.dispatchEvent(new Event('input', { bubbles: true })); }
        if (nh) { nh.value = String(h); nh.dispatchEvent(new Event('input', { bubbles: true })); }
        const nd = $('newDpi'); if (nd) nd.value = 96;
        const ndlg = $('newDialog');
        const cb = ndlg?.querySelector('.preset[data-custom-edit="1"]');
        if (cb) {
          cb.dataset.w = String(w); cb.dataset.h = String(h); cb.dataset.dpi = '96';
          const cm = cb.querySelector('.size-meta'); if (cm) cm.textContent = `${w} × ${h}`;
        }
        ndlg?.querySelectorAll('#presetGrid .preset').forEach((b) => b.classList.remove('active'));
        if (cb) cb.classList.add('active');
        dlg.close();
      }
    });
  }
  function openNewCustomSizeDialog() {
    ensureNewCustomSizeDialog();
    const dlg = $('newCustomSizeDialog'); if (!dlg) return;
    const curW = clamp(parseInt($('newWidth')?.value, 10) || 32, 1, 4096);
    const curH = clamp(parseInt($('newHeight')?.value, 10) || 32, 1, 4096);
    const set = (k, v) => { const r = $(k === 'w' ? 'ncsWRange' : 'ncsHRange'), n = $(k === 'w' ? 'ncsWNum' : 'ncsHNum'); if (r) { r.value = v; r.style.setProperty('--fill', clamp((v - 1) / 4095 * 100, 0, 100) + '%'); } if (n) n.value = String(v); };
    set('w', curW); set('h', curH);
    const dims = $('ncsDims'); if (dims) dims.textContent = `${curW} x ${curH}`;
    const shape = $('ncsShape');
    if (shape) { const box = 42, k = box / Math.max(curW, curH); shape.style.width = Math.max(5, Math.round(curW * k)) + 'px'; shape.style.height = Math.max(5, Math.round(curH * k)) + 'px'; }
    $('ncsError')?.classList.add('hidden');
    try { if (!dlg.open) dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    try { dlg.querySelector('.ncs-body')?.focus({ preventScroll: true }); } catch (e) {}
  }

  function enhanceNewPresetsLayout() {
    const dlg = $('newDialog'); if (!dlg || dlg.dataset.enhanced) return;
    dlg.dataset.enhanced = '1';
    const body = dlg.querySelector('.new-canvas-body');
    const grid = $('presetGrid');
    const advSummary = dlg.querySelector('#newAdvanced > summary span');
    if (advSummary) advSummary.textContent = 'Nombre del proyecto';
    // Filas superiores: Carpeta e Importar foto (como la hoja «Nuevo» de ibisPaint)
    if (body && grid && !$('newTopRows')) {
      const top = document.createElement('div'); top.id = 'newTopRows'; top.className = 'new-top-rows';
      top.innerHTML = `
        <button type="button" class="new-top-row" id="newFolderRow"><svg class="ntr-ico"><use href="#i-folder"></use></svg><span class="ntr-label">Carpeta</span><small id="newFolderRowVal">Sin carpeta</small><svg class="ntr-chev"><use href="#i-chevron-right"></use></svg></button>
        <button type="button" class="new-top-row" id="newImportPhotoRow"><svg class="ntr-ico"><use href="#i-camera"></use></svg><span class="ntr-label">Importar foto</span></button>`;
      body.insertBefore(top, grid);
    }
    // Menú de carpetas para la fila superior (sin select nativo)
    const closeFolderPop = () => { document.querySelectorAll('.new-folder-pop').forEach((p) => p.remove()); };
    const selectNewFolder = (val) => {
      const nf = $('newFolder'); if (!nf) return;
      if (!Array.from(nf.options).some((o) => o.value === val)) { const o = document.createElement('option'); o.value = val; o.textContent = val; nf.insertBefore(o, nf.lastElementChild); }
      nf.value = val;
      try { nf.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
      const fr = $('newFolderRowVal'); if (fr) fr.textContent = val || 'Sin carpeta';
    };
    const openFolderMenu = () => {
      closeFolderPop();
      const row = $('newFolderRow'); if (!row) return;
      const pop = document.createElement('div'); pop.className = 'new-folder-pop';
      const cur = $('newFolder')?.value || '';
      const folders = K.getFolders ? K.getFolders() : [];
      const add = (val, text, icon) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'nfp-item' + (cur === val ? ' active' : '');
        b.innerHTML = `<svg class="nfp-ico"><use href="#${icon || 'i-folder'}"></use></svg><span>${esc(text)}</span>${cur === val ? '<svg class="nfp-check"><use href="#i-check"></use></svg>' : ''}`;
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (val === '__new__') {
            closeFolderPop();
            const name = U.askText ? await U.askText({ title: 'Nueva carpeta', message: 'Nombre de la nueva carpeta:', value: '', placeholder: 'Mi carpeta', okText: 'Crear', maxLength: 40 }) : prompt('Nombre de la nueva carpeta:');
            if (name === null || !String(name).trim()) return;
            const clean = String(name).trim().slice(0, 40);
            const list = K.getFolders ? K.getFolders() : []; if (!list.includes(clean)) { list.push(clean); K.saveFolders && K.saveFolders(list); }
            selectNewFolder(clean);
          } else { closeFolderPop(); selectNewFolder(val); }
        });
        pop.appendChild(b);
      };
      add('', 'Sin carpeta', 'i-folder');
      folders.forEach((f) => add(f, f, 'i-folder'));
      add('__new__', 'Nueva carpeta…', 'i-folder-plus');
      document.body.appendChild(pop);
      const r = row.getBoundingClientRect(), pw = Math.min(280, window.innerWidth - 24);
      pop.style.width = pw + 'px'; pop.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - pw - 8, r.left))) + 'px';
      const ph = pop.offsetHeight; let top = r.bottom + 4; if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 4);
      pop.style.top = Math.round(top) + 'px';
    };
    $('newFolderRow')?.addEventListener('click', (e) => { e.stopPropagation(); openFolderMenu(); });
    $('newImportPhotoRow')?.addEventListener('click', () => { closeFolderPop(); $('newImportPhotoBtn')?.click(); });
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.new-folder-pop') && !e.target.closest('#newFolderRow')) closeFolderPop(); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFolderPop(); }, true);
    // Ajustar el resumen plegable: solo el nombre del proyecto
    const origBefore = window.__kreaBeforeNewDialog;
    window.__kreaBeforeNewDialog = async () => {
      closeFolderPop();
      if (origBefore) return origBefore();
    };
    if (!grid) return;
    // Presets con variantes de resolución: píldora blanca + botón de desplegable
    grid.querySelectorAll('.preset-section').forEach((sec) => {
      const isPrint = /imprimir/i.test(sec.querySelector('h3')?.textContent || '');
      sec.querySelectorAll(':scope > .preset.size-row').forEach((btn) => {
        if (btn.classList.contains('anim-preset') || btn.dataset.anim === '1') return;
        // Personalizado (32×32): al pulsar se editan los campos de tamaño personalizado
        if (!isPrint && /Personalizado/.test(btn.querySelector('.size-name')?.textContent || '')) {
          btn.dataset.customEdit = '1';
          btn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopImmediatePropagation();
            openNewCustomSizeDialog();
          }, true);
          return;
        }
        const key = `${btn.dataset.w}x${btn.dataset.h}`;
        const list = NEW_RES_VARIANTS[key]; if (!list) return;
        const wrap = document.createElement('div'); wrap.className = 'preset-wrap has-variants';
        const line = document.createElement('div'); line.className = 'preset-line';
        btn.parentNode.insertBefore(wrap, btn);
        line.appendChild(btn); wrap.appendChild(line);
        // La píldora de resolución sale del botón de fila y pasa a ser su propio botón
        // que abre un desplegable flotante (no una fila completa expandida).
        const meta = btn.querySelector('.size-meta');
        const metaText = meta ? meta.textContent : newResLabel(+btn.dataset.w, +btn.dataset.h, +btn.dataset.dpi || 96, isPrint);
        if (meta) meta.remove();
        const pill = document.createElement('button'); pill.type = 'button'; pill.className = 'size-pill';
        pill.setAttribute('aria-haspopup', 'listbox'); pill.setAttribute('aria-expanded', 'false');
        pill.setAttribute('aria-label', 'Elegir resolución de ' + (btn.querySelector('.size-name')?.textContent || 'preset'));
        pill.innerHTML = `<span class="sp-meta">${esc(metaText)}</span><svg><use href="#i-chevron-down"></use></svg>`;
        line.appendChild(pill);
        const drop = document.createElement('div'); drop.className = 'size-dropdown'; drop.hidden = true; drop.setAttribute('role', 'listbox');
        wrap.appendChild(drop);
        const markActive = (w, h, dpi) => {
          drop.querySelectorAll('.size-option').forEach((v) => {
            const on = v.dataset.w === String(w) && v.dataset.h === String(h) && v.dataset.dpi === String(dpi);
            v.classList.toggle('active', on); v.setAttribute('aria-selected', on ? 'true' : 'false');
          });
        };
        const closeDrop = () => { drop.hidden = true; wrap.classList.remove('open'); pill.setAttribute('aria-expanded', 'false'); };
        list.forEach(([w, h, dpi, tag]) => {
          const v = document.createElement('button'); v.type = 'button'; v.className = 'size-option'; v.setAttribute('role', 'option');
          v.dataset.w = w; v.dataset.h = h; v.dataset.dpi = dpi;
          v.innerHTML = `<span class="so-dim">${esc(newResOptionLabel(w, h, dpi, isPrint, tag))}</span><svg class="so-check"><use href="#i-check"></use></svg>`;
          if (String(w) === String(btn.dataset.w) && String(h) === String(btn.dataset.h)) v.classList.add('active');
          v.addEventListener('click', (e) => {
            e.stopPropagation();
            btn.dataset.w = String(w); btn.dataset.h = String(h); btn.dataset.dpi = String(dpi);
            const sp = pill.querySelector('.sp-meta'); if (sp) sp.textContent = newResLabel(w, h, dpi, isPrint);
            markActive(w, h, dpi);
            const nw = $('newWidth'), nh = $('newHeight'), nd = $('newDpi');
            if (nw) { nw.value = w; nw.dispatchEvent(new Event('input', { bubbles: true })); }
            if (nh) { nh.value = h; nh.dispatchEvent(new Event('input', { bubbles: true })); }
            if (nd) nd.value = dpi;
            grid.querySelectorAll('.preset').forEach((b) => b.classList.toggle('active', b === btn));
            closeDrop();
          });
          drop.appendChild(v);
        });
        const closeOthers = () => { grid.querySelectorAll('.preset-wrap.open').forEach((o) => { if (o !== wrap) { o.classList.remove('open'); const d = o.querySelector('.size-dropdown'); if (d) d.hidden = true; o.querySelector('.size-pill')?.setAttribute('aria-expanded', 'false'); } }); };
        pill.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = drop.hidden;
          closeOthers(); closeFolderPop && closeFolderPop();
          drop.hidden = !willOpen; wrap.classList.toggle('open', willOpen); pill.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
          if (willOpen) markActive(btn.dataset.w, btn.dataset.h, btn.dataset.dpi);
        });
        // Un clic fuera cierra el desplegable; Escape también.
        document.addEventListener('pointerdown', (e) => { if (!wrap.contains(e.target)) closeDrop(); }, true);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrop(); }, true);
        // Si se pulsa la fila principal, se aplica la resolución actualmente elegida.
        btn.addEventListener('click', () => {
          const nm = $('newName'); void nm;
          const sp = pill.querySelector('.sp-meta'); if (sp) sp.textContent = newResLabel(+btn.dataset.w, +btn.dataset.h, +btn.dataset.dpi || 96, isPrint);
          markActive(btn.dataset.w, btn.dataset.h, btn.dataset.dpi);
        });
      });
    });
  }

  function initNewDialog() {
    const dlg = $('newDialog'); if (!dlg) return;
    const nh = dlg.querySelector('.dialog-head h2'); if (nh) nh.textContent = 'Nuevo';
    const file = $('newImportPhotoFile');
    let pendingPhoto = null;
    let pendingAnim = null;
    $('newImportPhotoBtn')?.addEventListener('click', () => file && file.click());
    file?.addEventListener('change', () => {
      const f = file.files && file.files[0]; file.value = '';
      if (!f) return;
      if (!/^image\//.test(f.type)) { toast('Elige una imagen local'); return; }
      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const w = clamp(img.naturalWidth || 1024, 1, 4096), h = clamp(img.naturalHeight || 1024, 1, 4096);
        $('newWidth').value = w; $('newHeight').value = h; $('newDpi').value = 96;
        $('newName').value = (f.name || 'Foto importada').replace(/\.[^.]+$/, '').slice(0, 60);
        document.querySelectorAll('#presetGrid .preset').forEach((b) => b.classList.remove('active'));
        pendingPhoto = f;
        const hint = dlg.querySelector('.new-canvas-body > .hint');
        if (hint) hint.textContent = `Foto lista: ${w} × ${h} px. Se colocará como capa sobre el lienzo (máx. 4096 px por lado).`;
        toast('Foto importada al nuevo lienzo');
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast('No se pudo leer la imagen'); };
      img.src = url;
    });
    window.__kreaBeforeNewDialog = async () => {
      pendingPhoto = null; pendingAnim = null;
      const nf = $('newFolder');
      if (nf) {
        const folders = K.getFolders();
        nf.innerHTML = '<option value="">Sin carpeta</option>' + folders.map((f) => `<option value="${esc(f)}">${esc(f)}</option>`).join('') + '<option value="__new__">＋ Nueva carpeta…</option>';
      }
      const hint = dlg.querySelector('.new-canvas-body > .hint');
      if (hint) hint.textContent = 'Máximo 4096 px por lado. Los proyectos se guardan solo en este navegador; nada sale de tu dispositivo.';
    };
    $('newFolder')?.addEventListener('change', async (e) => {
      if (e.target.value !== '__new__') return;
      const nf = e.target;
      const name = U.askText ? await U.askText({ title: 'Nueva carpeta', message: 'Nombre de la nueva carpeta:', value: '', placeholder: 'Mi carpeta', okText: 'Crear', maxLength: 40 }) : prompt('Nombre de la nueva carpeta:');
      if (name === null || !name.trim()) { nf.value = ''; return; }
      const folders = K.getFolders(); const clean = name.trim().slice(0, 40);
      if (!folders.includes(clean)) { folders.push(clean); K.saveFolders(folders); }
      const opt = document.createElement('option'); opt.value = clean; opt.textContent = clean; nf.insertBefore(opt, nf.lastElementChild); nf.value = clean;
    });
    window.__kreaAfterCreate = async () => {
      if (pendingPhoto) {
        const f = pendingPhoto; pendingPhoto = null;
        try { await K.importImageLayer(f); toast('Foto colocada como capa'); } catch (e) { toast('No se pudo colocar la foto'); }
      }
      if (pendingAnim) {
        const info = pendingAnim; pendingAnim = null;
        try { window.KreaIO && window.KreaIO.startAnimationProject && window.KreaIO.startAnimationProject(info.fps); } catch (e) {}
      }
    };
    // Resumen plegable de nombre y carpeta (siempre coherente con los campos)
    const syncNewSummary = () => {
      const sum = $('newAdvancedSummary'); if (!sum) return;
      const nm = ($('newName')?.value || '').trim() || 'Sin título';
      const fdRaw = $('newFolder')?.selectedOptions?.[0]?.textContent || 'Sin carpeta';
      const fd = fdRaw === '＋ Nueva carpeta…' ? 'Sin carpeta' : fdRaw;
      sum.textContent = nm;
      const fr = $('newFolderRowVal'); if (fr) fr.textContent = fd;
    };
    $('newName')?.addEventListener('input', syncNewSummary);
    $('newFolder')?.addEventListener('change', syncNewSummary);
    const _beforeNew = window.__kreaBeforeNewDialog;
    window.__kreaBeforeNewDialog = async () => { syncNewSummary(); if (_beforeNew) return _beforeNew(); };
    enhanceNewPresetsLayout();
    setTimeout(syncNewSummary, 0);
    // Los presets exactos ya están en el HTML; aseguramos que «Personalizado 32×32» sea editable
    dlg.addEventListener('click', (e) => {
      const b = e.target.closest('.preset'); if (!b || !b.dataset.w) return;
      pendingPhoto = null;
      if (b.classList.contains('anim-custom-preset')) {
        // app.js ya aplicó w/h del preset; abrimos el diálogo de tamaño personalizado de animación
        e.preventDefault();
        openAnimSizeDialog(b, (vals) => {
          pendingAnim = { fps: vals.fps };
          pendingPhoto = null;
          toast(`Animación personalizada: ${vals.w} × ${vals.h} · ${vals.fps} fps`);
        });
        return;
      }
      if (b.dataset.anim === '1') {
        pendingAnim = { fps: clamp(Math.round(+b.dataset.fps || 12), 1, 60) };
        return;
      }
      pendingAnim = null;
      const adv = $('newAdvanced');
      if (adv && adv.open) setTimeout(() => { $('newName')?.focus(); $('newName')?.select(); }, 0);
    });
    // Sincronizar el preset personalizado de animación con lo último aceptado
    const customAnimPreset = dlg.querySelector('.anim-custom-preset');
    if (customAnimPreset) {
      customAnimPreset.dataset.w = String(animCustom.w); customAnimPreset.dataset.h = String(animCustom.h); customAnimPreset.dataset.fps = String(animCustom.fps);
      const meta = customAnimPreset.querySelector('.size-meta'); if (meta) meta.textContent = `${animCustom.w} × ${animCustom.h}`;
    }
    // Flujo ibisPaint: Nuevo → Patrón de pincel → Confirmación → Crear patrón de pincel
    // El diálogo Nuevo permanece detrás, igual que en ibisPaint.
    $('newBrushPatternBtn')?.addEventListener('click', () => {
      const nd = $('patternNoticeDialog'); if (nd && !nd.open) { try { nd.showModal(); } catch (e) {} }
    });
    $('patternNoticeCancel')?.addEventListener('click', () => { try { $('patternNoticeDialog')?.close(); } catch (e) {} });
    $('patternNoticeOk')?.addEventListener('click', () => {
      try { $('patternNoticeDialog')?.close(); } catch (e) {}
      // Deja Nuevo abierto detrás de Crear patrón de pincel (se cierra al aceptar y entrar al editor)
      openPatternCreator('new', { from: 'new' });
    });
  }

  // ---------------------------------------------------------------------
  // Bloque 2 — Referencia flotante completa
  // ---------------------------------------------------------------------
  // Las referencias se guardan en IndexedDB (sin límite de fotos ni cuota de 5 MB).
  // refList = [{ id, data, created }, ...] en orden de carga.
  let refList = [];
  let refIndex = -1;
  let refFit = true;
  let refDbPromise = null;
  // Vista de cada referencia: zoom (1–8×), paneo interior y volteo
  const refViews = new Map();
  let refView = { zoom: 1, panX: 0, panY: 0 };
  function refDb() {
    if (refDbPromise) return refDbPromise;
    refDbPromise = new Promise((resolve, reject) => {
      try {
        if (!window.indexedDB) { reject(new Error('sin IndexedDB')); return; }
        const req = indexedDB.open('krea-refs-db', 1);
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('refs')) db.createObjectStore('refs', { keyPath: 'id' }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('IDB bloqueado'));
      } catch (e) { reject(e); }
    }).catch((e) => { refDbPromise = null; throw e; });
    return refDbPromise;
  }
  async function refDbAll() {
    const db = await refDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('refs', 'readonly'); const rq = tx.objectStore('refs').getAll();
      rq.onsuccess = () => resolve(rq.result || []); rq.onerror = () => reject(rq.error);
    });
  }
  async function refDbPut(item) {
    const db = await refDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('refs', 'readwrite'); tx.objectStore('refs').put(item);
      tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    });
  }
  async function refDbDelete(id) {
    const db = await refDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('refs', 'readwrite'); tx.objectStore('refs').delete(id);
      tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error);
    });
  }
  async function refDbClear() {
    const db = await refDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('refs', 'readwrite'); tx.objectStore('refs').clear();
      tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error);
    });
  }
  function refId() { return 'r' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  async function loadRefsFromDb() {
    try {
      const all = await refDbAll();
      all.sort((a, b) => (a.created || 0) - (b.created || 0));
      refList = all.filter((r) => r && r.data).map((r) => ({ id: r.id || refId(), data: r.data, created: r.created || Date.now() }));
      // Migración única desde el almacenamiento antiguo (localStorage)
      const legacy = LS.get('krea:refs', []);
      if (Array.isArray(legacy) && legacy.length) {
        for (const url of legacy) {
          if (!url) continue;
          const item = { id: refId(), data: String(url), created: Date.now() + refList.length };
          refList.push(item);
          try { await refDbPut(item); } catch (e) {}
        }
        try { localStorage.removeItem('krea:refs'); } catch (e) {}
      }
    } catch (e) {
      // Respaldo sin IndexedDB
      const legacy = LS.get('krea:refs', []);
      refList = Array.isArray(legacy) ? legacy.filter(Boolean).map((d) => ({ id: refId(), data: String(d), created: Date.now() })) : [];
    }
    refIndex = refList.length ? refList.length - 1 : -1;
    return refList;
  }

  function saveRefView() {
    if (refIndex >= 0 && refList[refIndex]) refViews.set(refList[refIndex].id, { zoom: refView.zoom, panX: refView.panX, panY: refView.panY });
  }
  function clampRefView(v) {
    const img = $('refImg'), body = $('refBody');
    const z = clamp(+v.zoom || 1, 1, 8);
    let px = +v.panX || 0, py = +v.panY || 0;
    const bw = body ? body.clientWidth : 0, bh = body ? body.clientHeight : 0;
    const nw = img && img.naturalWidth ? img.naturalWidth : 0, nh = img && img.naturalHeight ? img.naturalHeight : 0;
    if (bw > 0 && bh > 0 && nw > 0 && nh > 0) {
      const contain = img.classList.contains('fit');
      const base = contain ? Math.min(bw / nw, bh / nh) : Math.max(bw / nw, bh / nh);
      const dw = nw * base * z, dh = nh * base * z;
      const maxX = Math.max(0, (dw - bw) / 2), maxY = Math.max(0, (dh - bh) / 2);
      px = clamp(px, -maxX, maxX); py = clamp(py, -maxY, maxY);
    } else { px = 0; py = 0; }
    v.zoom = z; v.panX = px; v.panY = py;
    return v;
  }
  function applyRefView() {
    const img = $('refImg'); if (!img) return;
    clampRefView(refView);
    const flip = img.classList.contains('flipped');
    img.style.transform = `translate(${refView.panX.toFixed(2)}px, ${refView.panY.toFixed(2)}px) scale(${refView.zoom.toFixed(3)}) scaleX(${flip ? -1 : 1})`;
    const zl = $('refZoom'); if (zl) zl.textContent = Math.round(refView.zoom * 100) + '%';
  }
  function setRefZoom(nz, cx, cy) {
    const body = $('refBody'); if (!body) return;
    const br = body.getBoundingClientRect();
    const old = refView.zoom || 1;
    const next = clamp(+nz || 1, 1, 8);
    const bx = (cx == null ? br.width / 2 : cx - br.left) - br.width / 2;
    const by = (cy == null ? br.height / 2 : cy - br.top) - br.height / 2;
    const ratio = next / old;
    refView.zoom = next;
    refView.panX = bx - (bx - refView.panX) * ratio;
    refView.panY = by - (by - refView.panY) * ratio;
    applyRefView(); saveRefView();
  }
  function resetRefView() {
    refView.zoom = 1; refView.panX = 0; refView.panY = 0;
    applyRefView(); saveRefView();
  }
  // Muestrea el color real de la imagen de referencia bajo el puntero (respetando zoom, paneo y volteo)
  function pickReferenceColor(e) {
    const img = $('refImg'), body = $('refBody');
    if (!img || !body || !img.naturalWidth || !img.naturalHeight) { toast('No hay imagen de referencia'); return; }
    const br = body.getBoundingClientRect();
    if (!(br.width > 0) || e.clientX < br.left || e.clientX > br.right || e.clientY < br.top || e.clientY > br.bottom) return;
    const bw = br.width, bh = br.height, nw = img.naturalWidth, nh = img.naturalHeight;
    const contain = img.classList.contains('fit');
    const base = contain ? Math.min(bw / nw, bh / nh) : Math.max(bw / nw, bh / nh);
    const cw = nw * base, ch = nh * base, ox = (bw - cw) / 2, oy = (bh - ch) / 2;
    const bx = (e.clientX - br.left) - bw / 2, by = (e.clientY - br.top) - bh / 2;
    const lx = (bx - refView.panX) / refView.zoom + bw / 2 - ox;
    const ly = (by - refView.panY) / refView.zoom + bh / 2 - oy;
    if (lx < 0 || ly < 0 || lx >= cw || ly >= ch) { toast('Toca dentro de la imagen de referencia'); return; }
    let u = lx / cw; if (img.classList.contains('flipped')) u = 1 - u;
    const v = ly / ch;
    const sx = Math.min(nw - 1, Math.max(0, Math.floor(u * nw)));
    const sy = Math.min(nh - 1, Math.max(0, Math.floor(v * nh)));
    try {
      const c = document.createElement('canvas'); c.width = 1; c.height = 1;
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      if (d[3] === 0) { toast('Ese punto de la referencia es transparente'); return; }
      const hex = '#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join('');
      K.setColor(hex);
      toast('Color tomado de la referencia: ' + hex.toUpperCase());
    } catch (err) { toast('No se pudo leer el color de la referencia'); }
  }
  function showRefAt(i) {
    const img = $('refImg'), empty = $('refEmpty'), cnt = $('refCount');
    if (!img) return;
    saveRefView();
    if (!refList.length) {
      img.style.display = 'none'; img.removeAttribute('src');
      if (empty) { empty.style.display = 'flex'; empty.textContent = 'Elige una imagen local o captura el lienzo actual con la cámara.'; }
      if (cnt) cnt.textContent = '0 / 0';
      const zl = $('refZoom'); if (zl) zl.textContent = '100%';
      refIndex = -1; refView = { zoom: 1, panX: 0, panY: 0 }; return;
    }
    refIndex = ((i % refList.length) + refList.length) % refList.length;
    const saved = refViews.get(refList[refIndex].id);
    refView = saved ? { zoom: saved.zoom, panX: saved.panX, panY: saved.panY } : { zoom: 1, panX: 0, panY: 0 };
    img.classList.toggle('fit', refFit);
    img.src = refList[refIndex].data;
    img.style.display = 'block';
    if (empty) empty.style.display = 'none';
    if (cnt) cnt.textContent = `${refIndex + 1} / ${refList.length}`;
    const op = $('refOpacity'); if (op) img.style.opacity = String((+op.value || 85) / 100);
    applyRefView();
  }
  async function saveAllRefsToDb() {
    try { const db = await refDb(); await new Promise((resolve, reject) => { const tx = db.transaction('refs', 'readwrite'); const st = tx.objectStore('refs'); st.clear(); refList.forEach((r) => st.put(r)); tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); }); return true; } catch (e) { return false; }
  }
  // Reduce la imagen de referencia (máx. 1280 px, JPEG) para que quepa de sobra en
  // el almacenamiento local del móvil y se muestre siempre como miniatura nítida.
  function compressReferenceImage(dataUrl, cb) {
    let done = false; const finish = (v) => { if (!done) { done = true; cb(v); } };
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const maxSide = 1280;
          const k = Math.min(1, maxSide / Math.max(1, img.naturalWidth || img.width, img.naturalHeight || img.height));
          const w = Math.max(1, Math.round((img.naturalWidth || img.width) * k)), h = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
          ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          finish(c.toDataURL('image/jpeg', 0.86));
        } catch (e) { finish(dataUrl); }
      };
      img.onerror = () => finish(null);
      img.src = dataUrl;
    } catch (e) { finish(dataUrl); }
  }
  // Sin límite de fotos: cada referencia se guarda como su propio registro en IndexedDB
  function addReference(dataUrl) {
    if (!dataUrl) return;
    compressReferenceImage(dataUrl, async (compressed) => {
      const url = compressed || dataUrl;
      const item = { id: refId(), data: url, created: Date.now() };
      refList.push(item);
      showRefAt(refList.length - 1);
      const ok = await (async () => { try { await refDbPut(item); return true; } catch (e) { return saveAllRefsToDb(); } })();
      if (!ok) toast('Referencia añadida a la sesión (no se pudo guardar en el dispositivo)');
    });
  }
  function receiveNativeReference(dataUrl) {
    if (!dataUrl) { toast('No se pudo leer la imagen elegida'); return; }
    addReference(dataUrl);
    toast('Imagen añadida a Referencia');
  }
  function captureCurrentAsReference() {
    if (!K.state.doc) { toast('No hay lienzo para capturar'); return; }
    const doc = K.state.doc;
    const scale = Math.min(1, 900 / Math.max(doc.width, doc.height));
    const w = Math.max(1, Math.round(doc.width * scale)), h = Math.max(1, Math.round(doc.height * scale));
    const c = K.composeDocumentCanvas(w, h, { includeBackground: true });
    addReference(c.toDataURL('image/png'));
    toast('Lienzo actual capturado como referencia');
  }

  function initReferenceWindow() {
    const win = $('referenceWindow'); if (!win) return;
    win.innerHTML = `
      <div class="ref-card">
        <div class="ref-head" id="refHead">
          <span class="ref-grab" aria-hidden="true"></span>
          <button type="button" class="ref-round ref-snap" id="refSnapBtn" title="Importar imagen desde la galería" aria-label="Importar imagen desde la galería"><svg><use href="#i-camera"></use></svg></button>
          <div class="ref-top-actions">
            <button type="button" class="ref-round" id="refMoreBtn" title="Más opciones de referencia" aria-label="Más opciones"><svg><use href="#i-more"></use></svg></button>
            <button type="button" class="ref-round" id="refCloseBtn" title="Cerrar referencia" aria-label="Cerrar referencia"><svg><use href="#i-close"></use></svg></button>
          </div>
        </div>
        <div class="ref-body" id="refBody">
          <div id="refEmpty" class="ref-empty"><svg><use href="#i-image"></use></svg><span>Elige una imagen local o captura el lienzo con la cámara.</span></div>
          <img id="refImg" alt="Imagen de referencia" draggable="false">
        </div>
        <div class="ref-bottom">
          <button type="button" class="ref-round" id="refPrevBtn" title="Referencia anterior" aria-label="Referencia anterior"><svg><use href="#i-chevron-left"></use></svg></button>
          <span class="ref-title"><small id="refCount">0 / 0</small><small id="refZoom" class="ref-zoom">100%</small></span>
          <button type="button" class="ref-round" id="refNextBtn" title="Referencia siguiente" aria-label="Referencia siguiente"><svg><use href="#i-chevron-right"></use></svg></button>
        </div>
        <div id="refMenu" class="ref-menu hidden">
          <button type="button" class="back-item" id="refPickBtn" data-refact="pick"><span>Añadir imagen local…</span></button>
          <button type="button" class="back-item" data-refact="snap"><span>Usar el lienzo actual</span></button>
          <button type="button" class="back-item" data-refact="fit"><span>Ajustar al cuadro / tamaño original</span></button>
          <button type="button" class="back-item" data-refact="zoomin"><span>Acercar referencia (+)</span></button>
          <button type="button" class="back-item" data-refact="zoomout"><span>Alejar referencia (−)</span></button>
          <button type="button" class="back-item" data-refact="resetview"><span>Restablecer zoom y posición de la imagen</span></button>
          <button type="button" class="back-item" data-refact="flip"><span>Voltear horizontalmente</span></button>
          <button type="button" class="back-item" data-refact="resetpos"><span>Restablecer posición y tamaño de la ventana</span></button>
          <button type="button" class="back-item k-danger-btn" data-refact="clear"><span>Quitar referencia actual</span></button>
          <label class="slider-row compact ref-opacity"><span>Opacidad</span><input id="refOpacity" type="range" min="10" max="100" value="85"><output id="refOpacityVal">85%</output></label>
        </div>
        <span class="ref-resize" id="refResize" title="Redimensionar referencia" aria-label="Redimensionar referencia"></span>
      </div>
      <input type="file" id="refFile" accept="image/*" class="ref-file-input" tabindex="-1" aria-hidden="true">`;
    const refImg = $('refImg'), refFile = $('refFile'), refEmpty = $('refEmpty');
    // Posición y tamaño persistente de la ventana de referencia (ventana estática)
    const REF_GEOM_KEY = 'krea:refWindowGeom';
    const readRefGeom = () => { try { const g = JSON.parse(localStorage.getItem(REF_GEOM_KEY) || 'null'); return g && typeof g === 'object' ? g : null; } catch (e) { return null; } };
    const saveRefGeom = () => {
      try {
        const g = { left: win.style.left || '', top: win.style.top || '', right: win.style.right || '', width: win.style.width || '', height: win.style.height || '', maxWidth: win.style.maxWidth || '', resized: win.classList.contains('ref-resized') };
        if (g.left || g.top || g.width || g.height || g.resized) localStorage.setItem(REF_GEOM_KEY, JSON.stringify(g));
      } catch (e) {}
    };
    const clearRefGeom = () => { try { localStorage.removeItem(REF_GEOM_KEY); } catch (e) {} };
    const applyRefGeom = () => {
      const g = readRefGeom(); if (!g) return;
      if (g.left) { win.style.left = g.left; win.style.right = 'auto'; }
      if (g.top) win.style.top = g.top;
      if (g.width) win.style.width = g.width;
      if (g.height) win.style.height = g.height;
      if (g.maxWidth) win.style.maxWidth = g.maxWidth;
      if (g.resized) win.classList.add('ref-resized');
    };
    try { applyRefGeom(); } catch (e) {}
    // En el APK usa primero el selector nativo de imágenes (más fiable en WebView);
    // si no está disponible, abre el input de archivo normal.
    const pickRefImage = () => {
      try {
        if (window.KreaAndroid && typeof window.KreaAndroid.pickImage === 'function' && window.KreaAndroid.pickImage()) return;
      } catch (e) {}
      try { refFile.click(); } catch (e) {}
    };
    // (El clic de #refPickBtn lo gestiona el delegado de #refMenu con data-refact="pick";
    //  no se añade otro listener para no abrir el selector dos veces.)
    refFile.addEventListener('change', () => {
      const f = refFile.files && refFile.files[0]; refFile.value = '';
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => { addReference(String(reader.result)); toast('Imagen añadida a Referencia'); };
      reader.onerror = () => toast('No se pudo leer la imagen');
      reader.readAsDataURL(f);
    });
    $('refPrevBtn').addEventListener('click', () => { if (!refList.length) { toast('Aún no hay referencias'); return; } showRefAt(refIndex - 1); });
    $('refNextBtn').addEventListener('click', () => { if (!refList.length) { toast('Aún no hay referencias'); return; } showRefAt(refIndex + 1); });
    $('refSnapBtn').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); pickRefImage(); });
    $('refMoreBtn').addEventListener('click', (e) => { e.stopPropagation(); $('refMenu').classList.toggle('hidden'); });
    $('refCloseBtn').addEventListener('click', () => { $('refMenu').classList.add('hidden'); U.viewState.reference = false; U.applyViewSettings(); });
    $('refMenu').addEventListener('click', (e) => {
      const b = e.target.closest('[data-refact]'); if (!b) return;
      const act = b.dataset.refact; $('refMenu').classList.add('hidden');
      if (act === 'pick') pickRefImage();
      else if (act === 'snap') captureCurrentAsReference();
      else if (act === 'fit') { refFit = !refFit; refImg.classList.toggle('fit', refFit); applyRefView(); toast(refFit ? 'Referencia ajustada al cuadro' : 'Referencia a tamaño original'); }
      else if (act === 'zoomin') { setRefZoom(refView.zoom * 1.35); toast(`Referencia: ${Math.round(refView.zoom * 100)} %`); }
      else if (act === 'zoomout') { setRefZoom(refView.zoom / 1.35); toast(`Referencia: ${Math.round(refView.zoom * 100)} %`); }
      else if (act === 'resetview') { resetRefView(); refImg.classList.remove('flipped'); applyRefView(); saveRefView(); toast('Zoom y posición de la imagen restablecidos'); }
      else if (act === 'flip') { const on = refImg.classList.toggle('flipped'); applyRefView(); toast(on ? 'Referencia volteada' : 'Volteado desactivado'); }
      else if (act === 'resetpos') {
        win.style.left = ''; win.style.top = ''; win.style.right = ''; win.style.width = ''; win.style.height = ''; win.style.maxWidth = '';
        win.classList.remove('ref-resized'); refImg.classList.remove('flipped'); applyRefView(); clearRefGeom();
        toast('Posición y tamaño de la ventana restablecidos');
      }
      else if (act === 'clear') {
        if (refIndex >= 0 && refList[refIndex]) {
          const id = refList[refIndex].id;
          refList.splice(refIndex, 1);
          showRefAt(Math.max(0, Math.min(refIndex, refList.length - 1)));
          try { refDbDelete(id); } catch (e) {}
          toast('Referencia quitada');
        }
      }
    });
    $('refOpacity').addEventListener('input', (e) => { refImg.style.opacity = String((+e.target.value) / 100); $('refOpacityVal').textContent = e.target.value + '%'; });
    document.addEventListener('click', (e) => { if (e.target.closest('#refMenu,#refMoreBtn')) return; const m = $('refMenu'); if (m && !m.classList.contains('hidden')) m.classList.add('hidden'); });
    // Mover la ventana sujetando el encabezado y redimensionar en 2D desde la esquina
    let drag = null, resizing = null;
    const clampPos = (x, y) => {
      return { x: Math.min(Math.max(4, window.innerWidth - 80), Math.max(4, x)), y: Math.min(Math.max(4, window.innerHeight - 70), Math.max(4, y)) };
    };
    const onMove = (e) => {
      if (drag && e.pointerId === drag.id) {
        const p = clampPos(e.clientX - drag.dx, e.clientY - drag.dy);
        win.style.left = p.x + 'px'; win.style.top = p.y + 'px';
        win.style.right = 'auto';
      } else if (resizing && e.pointerId === resizing.id) {
        const maxW = Math.max(150, window.innerWidth - resizing.left - 6);
        const maxH = Math.max(130, window.innerHeight - resizing.top - 6);
        const w = clamp(resizing.w + (e.clientX - resizing.x), 150, maxW);
        const h = clamp(resizing.h + (e.clientY - resizing.y), 130, maxH);
        win.style.width = w + 'px'; win.style.height = h + 'px';
      }
    };
    const onUp = (e) => {
      let changed = false;
      if (drag && e.pointerId === drag.id) { drag = null; changed = true; }
      if (resizing && e.pointerId === resizing.id) { resizing = null; applyRefView(); changed = true; }
      if (changed) { try { saveRefGeom(); } catch (err) {} }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    $('refHead').addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,#refResize')) return;
      const r = win.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
      win.style.right = 'auto'; win.style.left = r.left + 'px'; win.style.top = r.top + 'px';
      e.preventDefault();
    });
    $('refResize').addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const r = win.getBoundingClientRect();
      win.style.maxWidth = 'none';
      win.style.right = 'auto'; win.style.left = r.left + 'px'; win.style.top = r.top + 'px';
      win.classList.add('ref-resized');
      resizing = { x: e.clientX, y: e.clientY, w: r.width, h: r.height, left: r.left, top: r.top, id: e.pointerId };
      try { $('refResize').setPointerCapture(e.pointerId); } catch (err) {}
    });
    $('refResize').addEventListener('dblclick', () => {
      win.style.width = ''; win.style.height = ''; win.style.left = ''; win.style.top = ''; win.style.right = ''; win.style.maxWidth = '';
      win.classList.remove('ref-resized'); applyRefView(); clearRefGeom(); toast('Tamaño de referencia restablecido');
    });
    // Arrastrar con un dedo dentro de la referencia = mover la imagen (paneo interno)
    // Pellizco de dos dedos o rueda = zoom; doble toque = 100 % / 250 %
    const refBodyEl = $('refBody');
    const refPointers = new Map();
    let refPinch = null, refPan = null, refLastTap = 0;
    if (refBodyEl) {
      refBodyEl.addEventListener('pointerdown', (e) => {
        if (K.state && K.state.tool === 'eyedropper') {
          e.preventDefault(); e.stopPropagation();
          pickReferenceColor(e);
          return;
        }
        if (e.target.closest('button, input, label, select')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        $('refMenu')?.classList.add('hidden');
        e.preventDefault(); e.stopPropagation();
        refPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { refBodyEl.setPointerCapture(e.pointerId); } catch (err) {}
        if (refPointers.size === 1) {
          refPan = { id: e.pointerId, startX: e.clientX, startY: e.clientY, panX: refView.panX, panY: refView.panY, moved: false, t: performance.now() };
          refPinch = null;
        } else if (refPointers.size === 2) {
          const pts = [...refPointers.values()];
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          refPinch = { dist: Math.max(1, dist), mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }, zoom: refView.zoom, panX: refView.panX, panY: refView.panY };
          refPan = null;
        }
      });
      const moveRef = (e) => {
        if (!refPointers.has(e.pointerId)) return;
        refPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        e.preventDefault();
        if (refPinch && refPointers.size >= 2) {
          const pts = [...refPointers.values()];
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
          const br = refBodyEl.getBoundingClientRect();
          const cx = mid.x - br.left - br.width / 2, cy = mid.y - br.top - br.height / 2;
          const p0x = refPinch.mid.x - br.left - br.width / 2, p0y = refPinch.mid.y - br.top - br.height / 2;
          const nz = clamp(refPinch.zoom * (dist / refPinch.dist), 1, 8);
          const ratio = nz / refPinch.zoom;
          refView.zoom = nz;
          refView.panX = cx - (p0x - refPinch.panX) * ratio;
          refView.panY = cy - (p0y - refPinch.panY) * ratio;
          applyRefView(); saveRefView();
        } else if (refPan && e.pointerId === refPan.id) {
          const dx = e.clientX - refPan.startX, dy = e.clientY - refPan.startY;
          if (Math.hypot(dx, dy) > 3) refPan.moved = true;
          refView.panX = refPan.panX + dx; refView.panY = refPan.panY + dy;
          applyRefView(); saveRefView();
        }
      };
      const endRef = (e) => {
        if (!refPointers.has(e.pointerId)) return;
        const wasTap = !!(refPan && refPan.id === e.pointerId && !refPan.moved && performance.now() - refPan.t < 260 && refPointers.size === 1);
        refPointers.delete(e.pointerId);
        if (refPointers.size < 2) refPinch = null;
        if (refPointers.size === 1) {
          const [id, p] = [...refPointers.entries()][0];
          refPan = { id, startX: p.x, startY: p.y, panX: refView.panX, panY: refView.panY, moved: true, t: performance.now() };
        } else if (refPointers.size === 0) refPan = null;
        if (wasTap) {
          const now = performance.now();
          if (now - refLastTap < 320) {
            refLastTap = 0;
            if (refView.zoom > 1.01) { refView.zoom = 1; refView.panX = 0; refView.panY = 0; }
            else { refView.zoom = 2.5; refView.panX = 0; refView.panY = 0; }
            applyRefView(); saveRefView();
          } else refLastTap = now;
        }
      };
      refBodyEl.addEventListener('pointermove', moveRef);
      refBodyEl.addEventListener('pointerup', endRef);
      refBodyEl.addEventListener('pointercancel', endRef);
      refBodyEl.addEventListener('wheel', (e) => {
        if (e.ctrlKey) return;
        e.preventDefault(); e.stopPropagation();
        setRefZoom(refView.zoom * (e.deltaY < 0 ? 1.14 : 1 / 1.14), e.clientX, e.clientY);
      }, { passive: false });
      refBodyEl.addEventListener('dblclick', (e) => { if (e.target.closest('button, input, label, select')) return; setRefZoom(refView.zoom > 1.01 ? 1 : 2.5, e.clientX, e.clientY); });
    }
    refImg.addEventListener('load', () => applyRefView());
    refImg.addEventListener('dragstart', (e) => e.preventDefault());
    // Restaurar estado inicial y cargar todas las referencias guardadas (sin límite)
    if (U.viewState.reference) win.classList.add('open');
    refImg.classList.add('fit');
    showRefAt(refIndex);
    loadRefsFromDb().then(() => showRefAt(refList.length - 1)).catch(() => {});
    // Aviso al activar la referencia desde Vista
    $('vmRef')?.addEventListener('change', (e) => { if (e.target.checked) { if (!refList.length) $('refEmpty').textContent = 'Elige una imagen local o captura el lienzo actual con la cámara.'; } });
    // Rueda del ratón sobre la referencia: Ctrl + rueda = opacidad (rueda normal = zoom en el cuerpo)
    win.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const op = $('refOpacity'); op.value = clamp(+op.value + (e.deltaY < 0 ? 5 : -5), 10, 100); op.dispatchEvent(new Event('input')); }, { passive: false });
    window.addEventListener('resize', () => { try { applyRefView(); } catch (e) {} });
  }

  // ---------------------------------------------------------------------
  // Estabilizador (controles nuevos), Forma inteligente y Regla
  // ---------------------------------------------------------------------
  function syncStabOldNewUI() {
    const st = K.state; const opts = K.currentBrushOptions();
    const useOld = st.usePrevStab === true;
    const oldRow = $('stabOldRow'), constRow = $('stabConstRow'), fastRow = $('stabFastRow');
    if (oldRow) oldRow.hidden = !useOld;
    if (constRow) constRow.hidden = useOld;
    if (fastRow) fastRow.hidden = useOld;
    if ($('stabUseOld')) $('stabUseOld').checked = useOld;
    if ($('stabStrength')) { const ov = st.stabPrevious != null && useOld ? st.stabPrevious : opts.stabilizer; $('stabStrength').value = ov; if ($('stabStrengthVal')) $('stabStrengthVal').textContent = String(Math.round(+ov || 0)); }
    const c = clamp(Math.round(st.stabConstant == null ? 10 : +st.stabConstant), 0, 100);
    const f = clamp(Math.round(st.stabFast == null ? 30 : +st.stabFast), 0, 100);
    if ($('stabConst')) { if (document.activeElement !== $('stabConst')) $('stabConst').value = String(c); if ($('stabConstVal')) $('stabConstVal').textContent = String(c); }
    if ($('stabFast')) { if (document.activeElement !== $('stabFast')) $('stabFast').value = String(f); if ($('stabFastVal')) $('stabFastVal').textContent = String(f); }
    syncStabSliderFills();
  }
  function syncStabSliderFills() {
    ['stabStrength', 'stabConst', 'stabFast'].forEach((id) => {
      const el = $(id); if (!el) return;
      const mn = +el.min || 0, mx = +el.max || 100, v = +el.value || 0;
      el.style.setProperty('--fill', clamp((v - mn) / Math.max(1, mx - mn) * 100, 0, 100).toFixed(1) + '%');
    });
  }
  function syncStabPanel() {
    const seg = $('stabModeSeg');
    if (seg) seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.value === K.state.stabMode));
    syncStabOldNewUI();
    if (typeof window.KreaTools?.syncStabFade === 'function') { try { window.KreaTools.syncStabFade(); } catch (e) {} }
    else {
      if ($('stabFadeForce')) $('stabFadeForce').checked = K.state.fadeForce !== false;
      if ($('stabFadeInPct')) { $('stabFadeInPct').value = K.state.fadeInPct || 0; $('stabFadeInPctVal').textContent = (K.state.fadeInPct || 0) + '%'; }
      if ($('stabFadeOutPct')) { $('stabFadeOutPct').value = K.state.fadeOutPct || 0; $('stabFadeOutPctVal').textContent = (K.state.fadeOutPct || 0) + '%'; }
      if ($('stabFadeShape')) $('stabFadeShape').value = K.state.fadeShape || 'linear';
    }
  }
  // Guarda el desvanecido actual en el pincel activo (cuando «Aplicar al pincel actual» está activo)
  function applyFadeToCurrentBrush() {
    const st = K.state;
    const fade = {
      fadeInPct: clamp(+st.fadeInPct || 0, 0, 100), fadeOutPct: clamp(+st.fadeOutPct || 0, 0, 100),
      fadeShape: st.fadeShape || 'linear', fadeForce: st.fadeForce !== false
    };
    if (currentBrushRef) {
      currentBrushRef.snap = Object.assign({}, currentBrushRef.snap || {}, fade);
      if (currentBrushRef.kind === 'custom' && currentBrushRef.id) {
        const cb = customBrushes.find((b) => b.id === currentBrushRef.id);
        if (cb) { Object.assign(cb, fade); persistCustomBrushes(); }
      }
    }
    persistBrushStateSoon();
  }
  function initStabilizerPanel() {
    const stepStab = (id, delta) => { const s = $(id); if (!s) return; s.value = String(clamp((+s.value || 0) + delta, 0, 100)); s.dispatchEvent(new Event('input', { bubbles: true })); };
    $('stabMinus')?.addEventListener('click', () => stepStab('stabStrength', -1));
    $('stabPlus')?.addEventListener('click', () => stepStab('stabStrength', 1));
    $('stabConstMinus')?.addEventListener('click', () => stepStab('stabConst', -1));
    $('stabConstPlus')?.addEventListener('click', () => stepStab('stabConst', 1));
    $('stabFastMinus')?.addEventListener('click', () => stepStab('stabFast', -1));
    $('stabFastPlus')?.addEventListener('click', () => stepStab('stabFast', 1));
    $('stabConst')?.addEventListener('input', (e) => { K.state.stabConstant = clamp(Math.round(+e.target.value || 0), 0, 100); if ($('stabConstVal')) $('stabConstVal').textContent = String(K.state.stabConstant); syncStabSliderFills(); try { window.KreaNativeEngine && KreaNativeEngine.tick && KreaNativeEngine.tick(); } catch (err) {} });
    $('stabFast')?.addEventListener('input', (e) => { K.state.stabFast = clamp(Math.round(+e.target.value || 0), 0, 100); if ($('stabFastVal')) $('stabFastVal').textContent = String(K.state.stabFast); syncStabSliderFills(); try { window.KreaNativeEngine && KreaNativeEngine.tick && KreaNativeEngine.tick(); } catch (err) {} });
    $('stabStrength')?.addEventListener('input', syncStabSliderFills);
    $('stabApplyBtn')?.addEventListener('click', () => {
      const opts = K.currentBrushOptions(); const old = opts.stabilizer;
      K.state.stabPrevious = old;
      if (K.state.usePrevStab === true) {
        opts.stabilizer = clamp(Math.round(+$('stabStrength').value || 0), 0, 100);
      } else {
        K.state.stabConstant = clamp(Math.round(+($('stabConst')?.value || 0)), 0, 100);
        K.state.stabFast = clamp(Math.round(+($('stabFast')?.value || 0)), 0, 100);
        opts.stabConstant = K.state.stabConstant; opts.stabFast = K.state.stabFast;
        opts.stabilizer = Math.round((K.state.stabConstant + K.state.stabFast) / 2);
      }
      K.syncToolSliders(); syncStabOldNewUI(); toast(K.state.usePrevStab === true ? 'Estabilizador anterior aplicado al pincel actual' : 'Estabilizador nuevo aplicado al pincel actual');
    });
    $('stabUseOld')?.addEventListener('change', (e) => {
      K.state.usePrevStab = !!e.target.checked;
      if (K.state.usePrevStab) {
        const opts = K.currentBrushOptions();
        if (K.state.stabPrevious == null) K.state.stabPrevious = opts.stabilizer;
      }
      syncStabOldNewUI();
      try { window.KreaNativeEngine && KreaNativeEngine.tick && KreaNativeEngine.tick(); } catch (err) {}
      toast(K.state.usePrevStab ? 'Estabilizador anterior activado' : 'Estabilizador nuevo activado: Constante y Trazos rápidos');
    });
    // Los controles de Desvanecer (Forzar atenuación, longitudes y forma) los gestiona
    // parity-tools.js (bindStabilizerV2) para que el interruptor maestro funcione igual
    // desde el botón superior y desde Ajustes → Avanzado.
    $('stabilizerBtn')?.addEventListener('click', () => setTimeout(syncStabPanel, 0));
    new MutationObserver(() => { if ($('stabilizerPanel')?.classList.contains('open')) syncStabPanel(); }).observe($('stabilizerPanel'), { attributes: true, attributeFilter: ['class'] });
  }

  function injectSmartShapeDialog() {
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="smartShapeDialog" class="dialog">
        <div class="dialog-head"><h2>Ajustes de la forma inteligente</h2><button class="icon-btn dialog-close" type="button" data-close="smartShapeDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body">
          <p class="hint">La forma inteligente reconoce líneas, círculos, arcos, óvalos y polígonos (de cualquier forma) al levantar el dedo o el lápiz. No hace falta cerrar el trazo por completo: si rodea un centro se cierra solo y, si no, se conserva abierto. Ajusta su tolerancia y el tipo preferido.</p>
          <label class="slider-row"><span>Tolerancia de reconocimiento</span><input id="smartTol" type="range" min="0.005" max="0.2" step="0.005" value="0.035"><output id="smartTolVal">0.035</output></label>
          <label class="field-row"><span>Forma preferida</span><select id="smartMode"><option value="auto">Automática</option><option value="line">Línea</option><option value="circle">Círculo</option><option value="ellipse">Óvalo</option><option value="rect">Rectángulo</option></select></label>
          <label class="check-row"><input id="smartEnable" type="checkbox"><span>Activar forma inteligente</span></label>
        </div>
        <div class="dialog-foot"><button type="button" class="btn ghost" data-close="smartShapeDialog">Cerrar</button><button type="button" id="smartSaveBtn" class="btn primary">Guardar ajustes</button></div>
      </dialog>`);
    const cfg = () => (K.state.smartShapeSettings = K.state.smartShapeSettings || { tolerance: 0.035, shapeMode: 'auto' });
    $('smartTol').addEventListener('input', (e) => { $('smartTolVal').textContent = (+e.target.value).toFixed(3); });
    $('smartSaveBtn').addEventListener('click', () => {
      const c = cfg(); c.tolerance = +$('smartTol').value; c.shapeMode = $('smartMode').value;
      if (typeof K.setSmartShape === 'function') K.setSmartShape($('smartEnable').checked, { silent: true });
      else { K.state.smartShape = $('smartEnable').checked; if ($('shapeSmartChk')) $('shapeSmartChk').checked = K.state.smartShape; if ($('stabSmartShape')) $('stabSmartShape').checked = K.state.smartShape; }
      $('smartShapeDialog').close(); toast(K.state.smartShape ? 'Ajustes guardados · Forma inteligente activada' : 'Ajustes de forma inteligente guardados');
    });
  }
  function initShapePanel() {
    injectSmartShapeDialog();
    const grid = $('shapeGrid'); if (!grid) return;
    // Sustituimos el manejador antiguo clonando el nodo
    const fresh = grid.cloneNode(true); grid.parentNode.replaceChild(fresh, grid);
    fresh.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-shape]'); if (!btn) return;
      const origType = btn.dataset.shape;
      if (origType === 'vectorbezier') {
        // Pluma vectorial: asegura una capa vectorial activa y usa Curva Bézier
        const doc = K.state.doc, active = K.activeLayer();
        if (doc && (!active || active.type !== 'vector')) {
          const before = K.captureLayerState();
          const layer = K.makeLayer('Vector ' + (doc.layers.length + 1)); layer.type = 'vector';
          const idx = doc.layers.indexOf(active);
          doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, layer);
          doc.activeLayerId = layer.id;
          K.pushStructuralHistory(before); K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
        }
        K.state.shape.type = 'bezier';
        if (K.state.smartShape && typeof K.setSmartShape === 'function') K.setSmartShape(false, { silent: true });
        K.setTool('shape');
        try { window.__kreaSyncVectorBar && window.__kreaSyncVectorBar(); } catch (err) {}
        fresh.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        toast('Pluma vectorial (Bézier) en capa vectorial · toca puntos y pulsa Intro para terminar');
        return;
      }
      const type = origType;
      K.state.shape.type = type;
      if (type === 'off') { K.setTool(K.state.tool === 'eraser' ? 'eraser' : 'brush'); toast('Forma desactivada'); }
      else { if (K.state.smartShape && typeof K.setSmartShape === 'function') K.setSmartShape(false, { silent: true }); K.setTool('shape'); toast('Herramienta de forma: ' + btn.textContent); }
      try { window.__kreaSyncVectorBar && window.__kreaSyncVectorBar(); } catch (err) {}
      fresh.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn || (origType === 'vectorbezier' && b.dataset.shape === 'bezier' && K.state.shape.type === 'bezier')));
    });
    $('shapeSmartChk')?.addEventListener('change', (e) => {
      if (typeof K.setSmartShape === 'function') K.setSmartShape(e.target.checked);
      else K.state.smartShape = e.target.checked;
    });
    $('shapeSmartCfgBtn')?.addEventListener('click', () => {
      const c = K.state.smartShapeSettings || { tolerance: 0.035, shapeMode: 'auto' };
      $('smartTol').value = c.tolerance; $('smartTolVal').textContent = (+c.tolerance).toFixed(3);
      $('smartMode').value = c.shapeMode || 'auto'; $('smartEnable').checked = !!K.state.smartShape;
      $('smartShapeDialog').showModal();
    });
    $('shapeToolBtn')?.addEventListener('click', () => setTimeout(() => {
      const t = K.state.shape.type || 'off';
      fresh.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.shape === t));
      if ($('shapeSmartChk')) $('shapeSmartChk').checked = !!K.state.smartShape;
    }, 0));
  }

  function initRulerPanel() {
    const syncColors = () => {
      const r = K.state.ruler || {};
      if ($('rulerColor')) $('rulerColor').value = r.color || '#10b981';
      if ($('rulerSymColor')) $('rulerSymColor').value = r.symColor || '#f59e0b';
    };
    $('rulerColor')?.addEventListener('input', (e) => { K.state.ruler.color = e.target.value; U.drawAux(); });
    $('rulerSymColor')?.addEventListener('input', (e) => { K.state.ruler.symColor = e.target.value; U.drawAux(); });
    $('rulerBtn')?.addEventListener('click', () => setTimeout(syncColors, 0));
    const grid = $('rulerGrid');
    grid?.addEventListener('click', (e) => {
      if (e.target.closest('[data-ruler]')) {
        const mode = e.target.closest('[data-ruler]').dataset.ruler;
        // Si la regla no es de simetría, no debe romper el pincel; las de simetría sí dibujan reflejado.
        syncColors();
        const labels = { none: 'Sin regla', line: 'Regla recta', circle: 'Regla circular', ellipse: 'Regla elíptica', radial: 'Regla radial', multiaxis: 'Simetría multieje', 'mirror-x': 'Simetría espejo', kaleidoscope: 'Caleidoscopio', perspective: 'Perspectiva', isometric: 'Isométrica / cubo' };
        if (labels[mode]) toast(labels[mode]);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Menú ←, barra inferior de 9 controles
  // ---------------------------------------------------------------------
  function initMenusAndBars() {
    const bm = $('backMenu');
    if (bm) {
      const head = bm.querySelector('.popup-head');
      const mkSep = (text) => { const d = document.createElement('div'); d.className = 'back-sep'; d.textContent = text; return d; };
      const order = [];
      const get = (id) => $(id);
      const withIcon = (icon, text) => `<svg><use href="#${icon}"></use></svg><span>${text}</span>`;
      // Opciones de empaquetado de animación accesibles desde la flecha inferior derecha
      const ensureBm = (id, icon, text) => {
        let n = get(id);
        if (!n) { n = document.createElement('button'); n.type = 'button'; n.className = 'back-item'; n.id = id; bm.appendChild(n); }
        n.innerHTML = withIcon(icon, text);
        return n;
      };
      ensureBm('bmAnimPngZip', 'i-layers', 'Secuencia PNG (.zip)');
      // Opciones exclusivas del modo de creación de patrón de pincel (se ocultan en dibujo normal)
      const bmHow = ensureBm('bmPatternHow', 'i-help', 'Cómo crear un patrón de pincel');
      const bmAbout = ensureBm('bmPatternAbout', 'i-pattern', 'Acerca de las obras de patrón de pincel');
      bmHow.classList.add('bm-pattern-only'); bmAbout.classList.add('bm-pattern-only');
      // Orden y contenido como la captura de ibis: Cómo utilizar, Ajustes, Guardar imagen, empaquetado y Regresar a Mi Galería
      const idsPrimary = ['bmPatternHow', 'bmPatternAbout', 'bmHelp', 'bmSettings', 'bmExportDialog', 'bmDriveBackup', 'bmAnimPngZip', 'bmAnimation', 'bmGallery'];
      const idsSave = ['bmSaveProject', 'bmPng', 'bmPngAlpha', 'bmJpg', 'bmPsd', 'bmCmyk', 'bmSpeedpaint', 'bmBackup'];
      const idsTools = ['bmCanvasCfg', 'bmStabilizer', 'bmFilters'];
      const label = (id, txt) => { const n = get(id); if (!n) return; n.innerHTML = txt; };
      label('bmHelp', withIcon('i-help', 'Cómo utilizar'));
      label('bmSettings', withIcon('i-sliders', 'Ajustes'));
      label('bmAnimation', withIcon('i-download', 'Guardar vídeo animado'));
      label('bmExportDialog', withIcon('i-download', 'Guardar imagen'));
      label('bmDriveBackup', withIcon('i-drive', 'Respaldos en Google Drive'));
      label('bmGallery', withIcon('i-back', 'Regresar a Mi Galería'));
      label('bmSaveProject', 'Guardar proyecto');
      idsPrimary.forEach((id) => order.push(get(id)));
      order.push(mkSep('Guardar y exportar'));
      idsSave.forEach((id) => order.push(get(id)));
      order.push(mkSep('Ventanas de trabajo'));
      idsTools.forEach((id) => order.push(get(id)));
      // Quitar nodos antiguos y reinsertar en orden conservando listeners
      Array.from(bm.children).forEach((ch) => { if (ch !== head) ch.remove(); });
      order.forEach((n) => { if (n) bm.appendChild(n); });
      // Lo que no aparece en el menú ← de ibis se oculta aquí y sigue disponible desde Ajustes → Avanzado y local
      bm.querySelectorAll('.back-sep').forEach((x) => x.classList.add('bm-extra'));
      [...idsSave, ...idsTools].forEach((id) => get(id)?.classList.add('bm-extra'));
      get('bmAnimation')?.classList.remove('bm-extra');
      // Regresar a Mi Galería: guardar y abrir la galería local
      bm.addEventListener('click', async (e) => {
        if (!e.target.closest('#bmGallery')) return;
        e.stopPropagation(); e.preventDefault();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (patMode.active) { await patFinishToGallery(); return; }
        if (K.state.dirty && K.state.doc) await K.saveProject(true);
        U.closePopups(); K.showHome();
        setTimeout(() => K.openGallery(), 80);
      }, true);
    }

  }

  // ---------------------------------------------------------------------
  // Bloque 3 — Capas: modos de combinación, tramas de semitonos, carpetas
  // ---------------------------------------------------------------------
  const BLEND_OPTIONS = [
    ['source-over', 'Normal'], ['darken', 'Oscurecer'], ['multiply', 'Multiplicar'], ['color-burn', 'Subexponer color'],
    ['linear-burn', 'Subexposición lineal'], ['darker-color', 'Color más oscuro'], ['lighten', 'Aclarar'], ['screen', 'Trama'],
    ['color-dodge', 'Sobreexponer color'], ['linear-dodge', 'Sobreexposición lineal'], ['lighter', 'Añadir'], ['lighter-color', 'Color más claro'],
    ['overlay', 'Superponer'], ['contrast', 'Contraste'], ['hard-light', 'Luz fuerte'], ['soft-light', 'Luz suave'],
    ['difference', 'Diferencia'], ['exclusion', 'Exclusión'], ['hue', 'Tono'], ['saturation', 'Saturación'], ['color', 'Color'], ['luminosity', 'Luminosidad']
  ];
  const HALFTONE_OPTIONS = [];
  [['punto', 'Punto'], ['horizontal', 'Horizontal'], ['vertical', 'Vertical']].forEach(([kind, label]) => {
    [4, 6, 8, 12, 16].forEach((n) => HALFTONE_OPTIONS.push({ kind, level: n, label: `${label} L${n}` }));
  });
  HALFTONE_OPTIONS.splice(5, 0, { kind: 'noise', level: 6, label: 'Ruido' });

  function currentBlendLabel() {
    const layer = K.activeLayer();
    return layer ? (K.BLEND_NAMES[layer.blend] || 'Normal') : 'Normal';
  }
  function syncBlendButton() {
    const btn = $('layerBlendBtn');
    if (!btn) return;
    // Panel Capa v3: solo actualiza la etiqueta (el botón conserva su diseño de píldora «Normal»)
    if (btn.closest('.layers-panel[data-v3]')) {
      const label = $('layerBlendBtnLabel'); if (label) label.textContent = currentBlendLabel();
      return;
    }
    btn.innerHTML = `<span class="blend-dot"></span><span>Modo de combinación</span><strong id="layerBlendBtnLabel">${esc(currentBlendLabel())}</strong><svg><use href="#i-chevron-right"></use></svg>`;
  }
  function applyBlend(key) {
    if (!(key in K.BLEND_NAMES)) return;
    const layer = K.activeLayer(); if (!layer) return;
    if (layer.locked) { toast('La capa está bloqueada'); return; }
    const before = K.captureLayerState();
    layer.blend = key;
    K.pushStructuralHistory(before);
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    syncBlendButton();
    document.querySelectorAll('#blendModeGrid .blend-row').forEach((b) => b.classList.toggle('active', b.dataset.blend === key));
    toast('Modo de combinación: ' + (K.BLEND_NAMES[key] || key));
  }
  function applyHalftone(kind, level) {
    const doc = K.state.doc, active = K.activeLayer(); if (!doc) return;
    const before = K.captureLayerState();
    const layer = K.makeLayer(`Trama ${kind === 'noise' ? 'Ruido' : kind + ' L' + level}`);
    const ctx = layer.ctx, w = doc.width, h = doc.height;
    const ink = K.state.color || '#111827';
    ctx.save(); ctx.fillStyle = ink; ctx.strokeStyle = ink;
    const tile = clamp((window.devicePixelRatio || 1) * level, 4, 40);
    if (kind === 'noise') {
      const count = Math.round(w * h / 310);
      for (let i = 0; i < count; i++) { const x = Math.random() * w, y = Math.random() * h, r = Math.random() * tile * 0.55 + 0.6; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    } else if (kind === 'horizontal') {
      ctx.lineWidth = Math.max(1, tile * 0.32);
      for (let y = tile / 2; y < h; y += tile) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    } else if (kind === 'vertical') {
      ctx.lineWidth = Math.max(1, tile * 0.32);
      for (let x = tile / 2; x < w; x += tile) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    } else {
      const r = tile * 0.3;
      let row = 0;
      for (let y = tile * 0.5; y < h; y += tile * 0.866, row++) {
        for (let x = (row % 2 ? tile * 0.5 : 0) + tile * 0.5; x < w; x += tile) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    ctx.restore();
    const idx = active ? doc.layers.indexOf(active) : doc.layers.length - 1;
    doc.layers.splice(idx + 1, 0, layer);
    doc.activeLayerId = layer.id;
    K.pushStructuralHistory(before);
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    toast('Trama aplicada en una capa nueva: ' + (kind === 'noise' ? 'Ruido' : kind + ' L' + level));
  }

  function injectBlendDialog() {
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="blendDialog" class="blend-popup-dialog">
        <div class="blend-popup">
          <div class="sheet-tabs blend-tabs" role="tablist">
            <button type="button" class="sheet-tab active" data-blend-tab="mode" role="tab">Modo de combinación</button>
            <button type="button" class="sheet-tab" data-blend-tab="halftone" role="tab">Trama de semitonos</button>
          </div>
          <div id="blendModePane" class="blend-pane">
            <div id="blendModeGrid" class="blend-list"></div>
          </div>
          <div id="blendTonePane" class="blend-pane hidden">
            <div id="halftoneGrid" class="tono-list"></div>
          </div>
        </div>
      </dialog>`);
    const labelOf = Object.fromEntries(BLEND_OPTIONS);
    const sections = [
      ['', ['source-over']],
      ['Oscurecer', ['darken', 'multiply', 'color-burn', 'linear-burn', 'darker-color']],
      ['Aclarar', ['lighten', 'screen', 'color-dodge', 'linear-dodge', 'lighter', 'lighter-color']],
      ['Contraste', ['overlay', 'contrast', 'hard-light', 'soft-light']],
      ['Otros', ['difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity']]
    ];
    const mg = $('blendModeGrid');
    sections.forEach(([title, keys]) => {
      if (title) { const h = document.createElement('div'); h.className = 'blend-section-title'; h.textContent = title; mg.appendChild(h); }
      keys.forEach((key) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'blend-row'; b.dataset.blend = key;
        b.innerHTML = `<svg><use href="#i-check"></use></svg><span>${esc(labelOf[key] || key)}</span>`;
        b.addEventListener('click', () => applyBlend(key));
        mg.appendChild(b);
      });
    });
    const hg = $('halftoneGrid');
    HALFTONE_OPTIONS.forEach((o) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tono-row';
      b.innerHTML = `<span class="tono-thumb thumb-${o.kind} l${o.level}"></span><span>${esc(o.label)}</span>`;
      b.addEventListener('click', () => { applyHalftone(o.kind, o.level); $('blendDialog').close(); });
      hg.appendChild(b);
    });
    const dlg = $('blendDialog');
    dlg.addEventListener('click', (e) => {
      const t = e.target.closest('[data-blend-tab]');
      if (t) {
        dlg.querySelectorAll('[data-blend-tab]').forEach((b) => b.classList.toggle('active', b === t));
        $('blendModePane').classList.toggle('hidden', t.dataset.blendTab !== 'mode');
        $('blendTonePane').classList.toggle('hidden', t.dataset.blendTab !== 'halftone');
        return;
      }
      if (e.target === dlg) {
        const r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      }
    });
  }

  function mergeDownLayer() {
    const doc = K.state.doc; const layer = K.activeLayer(); if (!doc || !layer) return;
    const i = doc.layers.indexOf(layer);
    if (i <= 0) { toast('No hay una capa inferior para combinar'); return; }
    const below = doc.layers[i - 1];
    if (below.locked || layer.locked) { toast('Desbloquea las capas para combinarlas'); return; }
    const before = K.captureLayerState();
    below.ctx.save();
    below.ctx.globalAlpha = clamp(layer.opacity, 0, 1);
    below.ctx.globalCompositeOperation = K.resolveBlend(layer.blend);
    if (layer.visible) below.ctx.drawImage(layer.canvas, 0, 0);
    below.ctx.restore();
    doc.layers.splice(i, 1);
    doc.activeLayerId = below.id;
    K.pushStructuralHistory(before);
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    syncBlendButton(); toast('Capas combinadas hacia abajo');
  }

  function splitLayer() {
    const doc = K.state.doc; const layer = K.activeLayer(); if (!doc || !layer) return;
    if (layer.locked) { toast('La capa está bloqueada'); return; }
    const w = doc.width, h = doc.height;
    let img;
    try { img = layer.ctx.getImageData(0, 0, w, h); } catch (e) { toast('No se pudo dividir la capa'); return; }
    const d = img.data;
    // Si hay selección, se divide por su rectángulo; si no, por la mitad horizontal.
    const b = K.state.selection ? K.getSelectionBounds() : null;
    const splitY = b && b.height > 4 ? Math.round(b.y + b.height / 2) : Math.round(h / 2);
    const before = K.captureLayerState();
    const top = K.makeLayer(layer.name + ' · superior');
    const topImg = top.ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (y < splitY) { topImg.data[i] = d[i]; topImg.data[i + 1] = d[i + 1]; topImg.data[i + 2] = d[i + 2]; topImg.data[i + 3] = d[i + 3]; d[i + 3] = 0; }
      }
    }
    top.ctx.putImageData(topImg, 0, 0);
    layer.ctx.putImageData(img, 0, 0);
    layer.name = layer.name.replace(/ · superior$/, '') + ' · inferior';
    const idx = doc.layers.indexOf(layer);
    doc.layers.splice(idx + 1, 0, top);
    doc.activeLayerId = top.id;
    K.pushStructuralHistory(before);
    K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
    syncBlendButton(); toast('Capa dividida en dos');
  }

  async function assignFolder() {
    const layer = K.activeLayer(); if (!layer) return;
    const cur = layer.folder || '';
    const name = U.askText
      ? await U.askText({ title: 'Carpeta de la capa', message: 'Carpeta de la capa (vacío para quitarla):', value: cur, placeholder: 'Sin carpeta', okText: 'Aplicar', maxLength: 32 })
      : prompt('Carpeta de la capa (vacío para quitarla):', cur);
    if (name === null) return;
    const clean = name.trim().slice(0, 32);
    const before = K.captureLayerState();
    layer.folder = clean || null;
    K.pushStructuralHistory(before);
    K.rebuildLayerList(); K.updateLayerThumbnails(); K.markDirty();
    toast(clean ? `Capa movida a la carpeta "${clean}"` : 'Capa fuera de carpeta');
  }

  // ---------------------------------------------------------------------
  // Importar foto como capa (galería nativa/web) + conversión a boceto estilo ibisPaint
  // ---------------------------------------------------------------------
  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    const m = /^data:([^;]+)/.exec(parts[0] || '');
    const mime = (m && m[1]) || 'image/jpeg';
    const bin = atob(parts[1] || '');
    const len = bin.length; const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }
  async function receiveNativeLayerImage(dataUrl, name) {
    if (!dataUrl) { toast('No se pudo leer la foto elegida'); return; }
    try {
      const blob = dataUrlToBlob(dataUrl);
      let fileName = String(name || 'Foto importada').replace(/[\\/:*?"<>|]/g, '_').trim() || 'Foto importada';
      if (!/\.[a-z0-9]{2,5}$/i.test(fileName)) fileName += (blob.type === 'image/png' ? '.png' : '.jpg');
      const f = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
      await K.importImageLayer(f);
    } catch (e) { toast('No se pudo importar la foto'); }
  }
  function convertLayerToSketch(layer) {
    const doc = K.state && K.state.doc; if (!doc || !layer || !layer.ctx) return;
    const w = layer.canvas.width, h = layer.canvas.height;
    if (w < 3 || h < 3) return;
    const before = K.copyCanvas(layer.canvas);
    const img = layer.ctx.getImageData(0, 0, w, h); const src = img.data;
    const lum = new Float32Array(w * h), blur = new Float32Array(w * h);
    for (let i = 0, p = 0; i < src.length; i += 4, p++) {
      const a = src[i + 3] / 255;
      lum[p] = (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) * a + 255 * (1 - a);
    }
    // Suavizado 3×3 para quitar ruido de la foto antes de detectar bordes
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - 1), y1 = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - 1), x1 = Math.min(w - 1, x + 1);
        let s = 0, n = 0;
        for (let yy = y0; yy <= y1; yy++) { const row = yy * w; for (let xx = x0; xx <= x1; xx++) { s += lum[row + xx]; n++; } }
        blur[y * w + x] = s / n;
      }
    }
    const out = new Uint8ClampedArray(src);
    const edge = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      const r0 = (y - 1) * w, r1 = y * w, r2 = (y + 1) * w;
      for (let x = 1; x < w - 1; x++) {
        const gx = -blur[r0 + x - 1] - 2 * blur[r1 + x - 1] - blur[r2 + x - 1] + blur[r0 + x + 1] + 2 * blur[r1 + x + 1] + blur[r2 + x + 1];
        const gy = -blur[r0 + x - 1] - 2 * blur[r0 + x] - blur[r0 + x + 1] + blur[r2 + x - 1] + 2 * blur[r2 + x] + blur[r2 + x + 1];
        const mag = Math.sqrt(gx * gx + gy * gy);
        edge[r1 + x] = clamp((mag - 8) * 1.35, 0, 255);
      }
    }
    for (let p = 0; p < w * h; p++) {
      const i = p * 4;
      const v = Math.round(255 - edge[p]);
      out[i] = out[i + 1] = out[i + 2] = v;
      // El canal alfa se conserva para mantener la forma original de la foto
    }
    img.data.set(out);
    layer.ctx.putImageData(img, 0, 0);
    try { K.pushPixelHistory(layer, before, 0, 0, w, h); } catch (e) {}
    try {
      const base = String(layer.name || 'Foto').replace(/\s*\(boceto\)$/i, '');
      layer.name = base + ' (boceto)';
      K.rebuildLayerList(); K.updateLayerProperties();
    } catch (e) {}
    try { K.updateLayerThumbnails(); K.renderComposite(); K.markDirty && K.markDirty(); } catch (e) {}
    toast('Imagen convertida a boceto');
  }
  let sketchPendingLayer = null;
  function askSketchConversion(layer) {
    if (!layer) return;
    if (!$('sketchConvertDialog')) {
      document.body.insertAdjacentHTML('beforeend', `
        <dialog id="sketchConvertDialog" class="dialog sketch-convert-dialog" aria-label="Convertir a imagen de boceto">
          <div class="dialog-head"><h2>Imagen importada</h2><button class="icon-btn dialog-close" type="button" data-sketch-cancel aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
          <div class="dialog-body"><p class="hint">¿Quieres convertir esta foto a imagen de boceto?</p></div>
          <div class="dialog-foot"><button type="button" class="btn ghost" data-sketch-cancel>No, mantener foto</button><button type="button" class="btn primary" id="sketchConvertOk">Sí, convertir a boceto</button></div>
        </dialog>`);
      const dlg = $('sketchConvertDialog');
      dlg.addEventListener('click', (e) => {
        if (e.target.closest('[data-sketch-cancel]')) { sketchPendingLayer = null; try { dlg.close(); } catch (err) {} return; }
        if (e.target.closest('#sketchConvertOk')) {
          const l = sketchPendingLayer; sketchPendingLayer = null;
          try { dlg.close(); } catch (err) {}
          if (l) { toast('Convirtiendo a imagen de boceto…'); setTimeout(() => { try { convertLayerToSketch(l); } catch (err) { toast('No se pudo convertir a boceto'); } }, 40); }
        }
      });
      dlg.addEventListener('cancel', () => { sketchPendingLayer = null; });
    }
    sketchPendingLayer = layer;
    const dlg = $('sketchConvertDialog');
    if (dlg && !dlg.open) { try { dlg.showModal(); } catch (e) {} }
  }

  function initLayers() {
    injectBlendDialog();
    if (document.querySelector('#panelLayers .layers-panel[data-v3]')) return; // panel v3 (parity-layers.js)
    const props = document.querySelector('#panelLayers .layer-props');
    const blendSelect = $('layerBlend');
    if (props && blendSelect && !$('layerBlendBtn')) {
      const row = blendSelect.closest('.field-row');
      if (row) row.classList.add('legacy-blend-row');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.id = 'layerBlendBtn'; btn.className = 'blend-btn';
      row.parentNode.insertBefore(btn, row);
      btn.addEventListener('click', () => {
        const cur = K.activeLayer() ? K.activeLayer().blend : 'source-over';
        document.querySelectorAll('#blendModeGrid .blend-row').forEach((b) => b.classList.toggle('active', b.dataset.blend === cur));
        $('blendDialog').querySelectorAll('[data-blend-tab]').forEach((b) => b.classList.toggle('active', b.dataset.blendTab === 'mode'));
        $('blendModePane')?.classList.remove('hidden'); $('blendTonePane')?.classList.add('hidden');
        $('blendDialog').showModal();
      });
    }
    syncBlendButton();
    document.addEventListener('krea:layerprops', syncBlendButton);
    document.addEventListener('krea:render', () => { if ($('blendDialog')?.open) return; syncBlendButton(); });

    const flags = $('layerFlags');
    if (flags && !$('layerFolderBtn')) {
      flags.insertAdjacentHTML('beforeend', `<button type="button" class="flag-btn" id="layerFolderBtn" title="Mover la capa a una carpeta">Carpeta</button><button type="button" class="flag-btn" id="layerUngroupBtn" title="Sacar la capa de su carpeta">Sin carpeta</button><button type="button" class="flag-btn" id="layerFxBtn" title="Filtros y efectos (FX) de la capa activa">FX</button><button type="button" class="flag-btn" id="layerMoreBtn" title="Más acciones de capa" aria-label="Más acciones de capa">⋮</button>`);
      const panel = document.querySelector('#panelLayers .layers-panel');
      panel.insertAdjacentHTML('beforeend', `<div id="layerMoreMenu" class="layer-more-menu hidden">
        <button type="button" class="back-item" data-lmore="import">Importar imagen como capa…</button>
        <button type="button" class="back-item" data-lmore="export">Exportar capa activa en PNG</button>
        <button type="button" class="back-item" data-lmore="merge">Combinar hacia abajo</button>
        <button type="button" class="back-item" data-lmore="split">Dividir capa en dos</button>
        <button type="button" class="back-item" data-lmore="folder">Mover a carpeta…</button>
        <button type="button" class="back-item" data-lmore="fx">Abrir filtros de capa (FX)</button>
        <button type="button" class="back-item k-danger-btn" data-lmore="delete">Eliminar capa</button>
      </div>`);
      $('layerFxBtn').addEventListener('click', () => { try { IO.openFilters(); } catch (e) { toast('No se pudieron abrir los filtros'); } });
      $('layerMoreBtn').addEventListener('click', (e) => { e.stopPropagation(); $('layerMoreMenu').classList.toggle('hidden'); });
      document.addEventListener('click', (e) => { if (e.target.closest('#layerMoreMenu,#layerMoreBtn')) return; const m = $('layerMoreMenu'); if (m && !m.classList.contains('hidden')) m.classList.add('hidden'); });
      $('layerMoreMenu').addEventListener('click', (e) => {
        const b = e.target.closest('[data-lmore]'); if (!b) return; $('layerMoreMenu').classList.add('hidden');
        if (b.dataset.lmore === 'import') $('importLayerBtn')?.click();
        else if (b.dataset.lmore === 'export') U.exportActiveLayerPng();
        else if (b.dataset.lmore === 'merge') mergeDownLayer();
        else if (b.dataset.lmore === 'split') splitLayer();
        else if (b.dataset.lmore === 'folder') assignFolder();
        else if (b.dataset.lmore === 'fx') { try { IO.openFilters(); } catch (err) { toast('No se pudieron abrir los filtros'); } }
        else if (b.dataset.lmore === 'delete') $('deleteLayerBtn')?.click();
      });
      $('layerFolderBtn').addEventListener('click', assignFolder);
      $('layerUngroupBtn').addEventListener('click', () => { const l = K.activeLayer(); if (!l) return; const before = K.captureLayerState(); l.folder = null; K.pushStructuralHistory(before); K.rebuildLayerList(); K.updateLayerThumbnails(); K.markDirty(); toast('Capa fuera de carpeta'); });
    }
    const toolbar = document.querySelector('#panelLayers .layer-toolbar');
    if (toolbar && !$('mergeDownBtn')) {
      toolbar.insertAdjacentHTML('beforeend', `
        <button id="mergeDownBtn" class="icon-btn" type="button" title="Combinar hacia abajo" aria-label="Combinar hacia abajo"><svg><use href="#i-layers"></use></svg></button>
        <button id="splitLayerBtn" class="icon-btn" type="button" title="Dividir capa en dos" aria-label="Dividir capa"><svg><use href="#i-crop"></use></svg></button>`);
      $('mergeDownBtn').addEventListener('click', mergeDownLayer);
      $('splitLayerBtn').addEventListener('click', splitLayer);
    }
  }

  // ---------------------------------------------------------------------
  // Bloque 4 — Selector de pinceles, categorías, historial y editor
  // ---------------------------------------------------------------------
  let customBrushes = LS.get('krea:customBrushes', []);
  if (!Array.isArray(customBrushes)) customBrushes = [];
  let brushHistory = LS.get('krea:brushHistory', []);
  if (!Array.isArray(brushHistory)) brushHistory = [];
  // Migración: descartar entradas basura de versiones anteriores (duplicados de historial y ajustes manuales)
  brushHistory = brushHistory.filter((h) => h && typeof h === 'object' && h.snap && !/\(historial\)$/.test(h.name || '') && h.name !== 'Ajuste manual');
  const brushUI = { tab: 'basic', category: 'Todos', query: '', history: false, selectedCustom: null, editing: null, editingBuiltin: null, inlineOpen: true, inlineCat: 'basic', reorder: false, foldersOpen: false, folder: 'all', assignBrushId: null, assignBrushKeys: [], selectMode: false, selectedKeys: new Set() };
  let brushLibRenderToken = 0, brushLibScrollCleanup = null;
  let brushPanelPreviewRaf = 0, brushInlinePatchRaf = 0;
  let brushLibNeedsRender = true;
  let brushEditorInited = false;
  // Cola de miniaturas de pinceles: se dibujan por frame (presupuesto ~6 ms)
  // para que abrir el panel sea inmediato aunque haya decenas de pinceles.
  let brushRowPreviewQueue = [], brushRowPreviewRaf = 0, brushPanelPreviewTimer = 0;
  function pumpBrushRowPreviews() {
    brushRowPreviewRaf = 0;
    const sb = $('sidebarPanel');
    if (!sb || !sb.classList.contains('open')) { brushRowPreviewQueue.length = 0; return; }
    const q = brushRowPreviewQueue;
    const t0 = performance.now();
    while (q.length && performance.now() - t0 < 4) {
      const item = q.shift();
      if (!item || !item.cv || !item.cv.isConnected) continue;
      try { brushPreview(item.cv, item.snap, '#f4f2ed'); } catch (e) {}
    }
    if (q.length) brushRowPreviewRaf = requestAnimationFrame(pumpBrushRowPreviews);
  }
  function scheduleBrushRowPreview(cv, snap) {
    brushRowPreviewQueue.push({ cv, snap });
    if (!brushRowPreviewRaf) brushRowPreviewRaf = requestAnimationFrame(pumpBrushRowPreviews);
  }
  function clearBrushRowPreviews() {
    brushRowPreviewQueue.length = 0;
    if (brushRowPreviewRaf) { try { cancelAnimationFrame(brushRowPreviewRaf); } catch (e) {} brushRowPreviewRaf = 0; }
  }
  function cancelBrushPreviews() {
    clearBrushRowPreviews();
    if (brushPanelPreviewRaf) { try { cancelAnimationFrame(brushPanelPreviewRaf); } catch (e) {} brushPanelPreviewRaf = 0; }
    if (brushPanelPreviewTimer) { clearTimeout(brushPanelPreviewTimer); brushPanelPreviewTimer = 0; }
    if (inlineChromeRaf) { try { cancelAnimationFrame(inlineChromeRaf); } catch (e) {} inlineChromeRaf = 0; }
    if (inlineChromeTimer) { clearTimeout(inlineChromeTimer); inlineChromeTimer = 0; }
  }
  const DYN_DEFAULTS = { size: 24, opacity: 1, hardness: 0.8, stabilizer: 30, pressure: true, sizeStart: 100, sizeEnd: 100, opacityStart: 100, opacityEnd: 100, startDuration: 0, jitterPosition: 0, jitterSize: 0, jitterOpacity: 0, scatter: 0, pressureMin: 20, opacityToSpeed: 0, thicknessToSpeed: 0, spacing: 10, angle: 0, roundness: 70, flow: 100, pressureOpacityMin: 100, shape: 'round', texture: 'none', type: 'pluma', brushType: 'mono', colorMix: 30, wetness: 30, dragging: 0, shadowSize: 40, shadowAngle: 45, shadowDistance: 20, blurShape: 'off', blurDegree: 0, blurStart: 0, blurMiddle: 0, blurEnd: 0, jitterBlur: 0, patternOpacity: 100, patternData: '', patternMode: 'mono', patternBase: '#ffffff', patternSize: 256, patternTemplate: 'dip-hard', patternScale: 100, patternAngle: 0, patternRotate: false, followRotation: false, antialias: true, jitterSpacing: 0, jitterAngle: 0, particleSize: 0, particleDensity: 100, particleDeviation: 0, speedBlur: 0, pressureBlur: 0, tilt: true, tiltStrength: 60, minSize: 0.3, maxSize: 220, blend: 'source-over', opacitySaturation: true, decreaseOpacity: false, dot: 0, addOpacity: false, constantOpacity: false, spacingLess3: false, msaa: true, bindCenterElliptical: false, billboardArray: false, fixedThickness: false, arrayPerspective: false, maxSpacing30: false, jitterHue: 0, jitterBrightness: 0, jitterColorMode: 'pattern', jitterColorPerParticle: false, angleCenter: false, particleAbs: false, separateStroke: false, selectShadowColor: false, bodyColor: '#1f2937', shadowColor: '#0b0b0b', absoluteShadowSize: false, applyTextureShadow: false, textureOpacity: 100, textureLowerLimit: 0, absoluteTextureSize: false, textureScale: 100, textureAngle: 0, textureMoving: 0, textureAA: true, textureInvert: false, pressureSizeCurve: null, pressureOpacityCurve: null, speedThicknessCurve: null, speedOpacityCurve: null, tiltCurve: null };
  const BRUSH_CATS = ['Todos', 'Simple', 'Bosquejo', 'Cómic', 'Tinta', 'Vector', 'Aerógrafo', 'Acuarela (plana)', 'Acuarela', 'Óleo', 'Pastel', 'Pincel seco', 'Textura', 'Patrón', 'Efectos', 'Caligrafía', 'Cera', 'Lápiz de color'];
  function persistCustomBrushes() { LS.set('krea:customBrushes', customBrushes); }
  function persistBrushHistory() { LS.set('krea:brushHistory', brushHistory.slice(0, 24)); }

  // ---------------------------------------------------------------------
  // Carpetas para separar pinceles personalizados (estilo ibisPaint)
  // ---------------------------------------------------------------------
  // ---------------------------------------------------------------------
  // Carpetas y Favoritos para TODOS los pinceles (Básico/defecto, Historia y Personalizado)
  // Claves compuestas: default:<id>, history:<id>, custom:<id>.
  // Persistencia local: krea:brushFolders, krea:brushFolderMap, krea:favoriteBrushKeys
  // y espejo unificado krea:brushLibrary {folders, folderId, favoriteBrushKeys}.
  // ---------------------------------------------------------------------
  const newBrushFolderId = () => 'bf_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const libStore = LS.get('krea:brushLibrary', null) || {};
  let customBrushFolders = LS.get('krea:brushFolders', null);
  if (!Array.isArray(customBrushFolders)) customBrushFolders = LS.get('krea:customBrushFolders', []);
  if (!Array.isArray(customBrushFolders) && Array.isArray(libStore.folders)) customBrushFolders = libStore.folders;
  if (!Array.isArray(customBrushFolders)) customBrushFolders = [];
  customBrushFolders = customBrushFolders.map((f) => {
    if (typeof f === 'string' && f.trim()) return { id: newBrushFolderId(), name: f.trim().slice(0, 28) };
    if (f && typeof f === 'object' && f.name) return { id: String(f.id || newBrushFolderId()), name: String(f.name).trim().slice(0, 28) || 'Carpeta' };
    return null;
  }).filter(Boolean);
  { const seen = new Set(); customBrushFolders.forEach((f, i) => { if (seen.has(f.id)) f.id = 'bf_' + i + '_' + Math.random().toString(36).slice(2, 7); seen.add(f.id); }); }
  let brushFolderMap = LS.get('krea:brushFolderMap', null);
  if (!brushFolderMap || typeof brushFolderMap !== 'object' || Array.isArray(brushFolderMap)) brushFolderMap = (libStore.folderId && typeof libStore.folderId === 'object' && !Array.isArray(libStore.folderId)) ? Object.assign({}, libStore.folderId) : {};
  let favoriteBrushKeys = LS.get('krea:favoriteBrushKeys', null);
  if (!Array.isArray(favoriteBrushKeys)) favoriteBrushKeys = Array.isArray(libStore.favoriteBrushKeys) ? libStore.favoriteBrushKeys : [];
  favoriteBrushKeys = Array.from(new Set(favoriteBrushKeys.filter((k) => typeof k === 'string' && k)));
  const favoriteBrushSet = new Set(favoriteBrushKeys);

  function defaultBrushKey(id) { return 'default:' + String(id == null ? '' : id); }
  function customBrushKey(id) { return 'custom:' + String(id == null ? '' : id); }
  function historyBrushKey(h, idx) {
    const raw = (h && h.id != null && h.id !== '') ? String(h.id) : (h && h.at != null ? 't' + h.at : 'i' + (idx == null ? 0 : idx));
    return 'history:' + raw;
  }
  function itemBrushKey(it, idx) {
    if (!it) return '';
    if (it.key) return it.key;
    if (it.entry) return historyBrushKey(it.entry, idx);
    if (it.kind === 'custom') return customBrushKey(it.id);
    if (it.kind === 'basic' || it.kind === 'default') return defaultBrushKey(it.id);
    if (it.kind === 'snapshot') return historyBrushKey(it, idx);
    return (it.kind || 'item') + ':' + (it.id != null ? it.id : (it.name || ''));
  }
  function catalogKeys() {
    const keys = [];
    K.BRUSH_PRESETS.forEach((p) => keys.push(defaultBrushKey(p.id)));
    brushHistory.forEach((h, i) => keys.push(historyBrushKey(h, i)));
    customBrushes.forEach((b) => keys.push(customBrushKey(b.id)));
    return Array.from(new Set(keys));
  }
  function persistBrushLibrary() {
    LS.set('krea:favoriteBrushKeys', favoriteBrushKeys);
    LS.set('krea:brushFolders', customBrushFolders);
    LS.set('krea:customBrushFolders', customBrushFolders);
    LS.set('krea:brushFolderMap', brushFolderMap);
    LS.set('krea:brushLibrary', { folders: customBrushFolders, folderId: brushFolderMap, favoriteBrushKeys: favoriteBrushKeys });
  }
  function persistCustomBrushFolders() { persistBrushLibrary(); }
  function persistBrushFolderMap() { persistBrushLibrary(); }
  function persistFavoriteBrushKeys() { persistBrushLibrary(); }
  function brushFolderById(id) { return customBrushFolders.find((f) => f.id === id) || null; }
  function folderBrushSvg(plus) { return `<svg><use href="#i-folder-brush${plus ? '-plus' : ''}"></use></svg>`; }
  function getBrushFolderId(key) {
    const fid = brushFolderMap[key];
    return (fid && brushFolderById(fid)) ? fid : null;
  }
  function isFavoriteKey(key) { return favoriteBrushSet.has(key); }
  function isUnifiedBrushFilter() { const f = brushUI.folder; return f === 'favorites' || f === 'none' || !!brushFolderById(f); }
  // Mantener compatibilidad con carpetas antiguas guardadas en customBrushes[].folder
  (function normalizeBrushLibrary() {
    let changed = false;
    customBrushes.forEach((b) => {
      if (!b || typeof b !== 'object') return;
      const key = customBrushKey(b.id);
      if (b.folder && brushFolderById(b.folder)) { if (!brushFolderMap[key]) brushFolderMap[key] = b.folder; }
      else if (b.folder) { delete b.folder; changed = true; }
    });
    Object.keys(brushFolderMap).forEach((k) => {
      const fid = brushFolderMap[k];
      if (typeof k !== 'string' || !k || !fid || !brushFolderById(fid)) { delete brushFolderMap[k]; changed = true; }
    });
    if (changed) persistCustomBrushes();
    persistBrushLibrary();
  })();
  function brushMatchesFolderFilter(b) {
    if (brushUI.folder === 'all') return true;
    if (brushUI.folder === 'favorites') return favoriteBrushSet.has(customBrushKey(b.id));
    const fid = getBrushFolderId(customBrushKey(b.id));
    if (brushUI.folder === 'none') return !fid;
    return fid === brushUI.folder;
  }
  // Diálogo de nombre inmediato dentro de la app (sin prompt nativo): aparece al
  // instante, con el campo enfocado y listo para escribir.
  function askFolderName(title, message, value, okText) {
    if (U && typeof U.askText === 'function') {
      return U.askText({ title, message, value: value || '', placeholder: 'Mi carpeta', okText: okText || 'Aceptar', maxLength: 28 });
    }
    return Promise.resolve(prompt(message || title, value || ''));
  }
  async function createCustomBrushFolder() {
    const raw = await askFolderName('Nueva carpeta', 'Nombre de la nueva carpeta:', '', 'Crear');
    if (raw == null) return null;
    const name = String(raw).trim().replace(/\s+/g, ' ').slice(0, 28);
    if (!name) { toast('Escribe un nombre para la carpeta'); return null; }
    if (customBrushFolders.some((f) => f.name.toLowerCase() === name.toLowerCase())) { toast('Ya existe una carpeta con ese nombre'); return null; }
    const folder = { id: newBrushFolderId(), name };
    customBrushFolders.push(folder); persistCustomBrushFolders();
    brushUI.foldersOpen = true;
    toast('Carpeta creada: ' + name);
    return folder;
  }
  async function renameCustomBrushFolder(id) {
    const folder = brushFolderById(id); if (!folder) return;
    const raw = await askFolderName('Renombrar carpeta', 'Nuevo nombre de la carpeta:', folder.name, 'Renombrar');
    if (raw == null) return;
    const name = String(raw).trim().replace(/\s+/g, ' ').slice(0, 28);
    if (!name) { toast('Escribe un nombre para la carpeta'); return; }
    if (customBrushFolders.some((f) => f.id !== id && f.name.toLowerCase() === name.toLowerCase())) { toast('Ya existe una carpeta con ese nombre'); return; }
    folder.name = name; persistCustomBrushFolders(); renderBrushLibrary(); toast('Carpeta renombrada: ' + name);
  }
  async function deleteCustomBrushFolder(id) {
    const folder = brushFolderById(id); if (!folder) return;
    const keysIn = Object.keys(brushFolderMap).filter((k) => brushFolderMap[k] === id);
    const count = keysIn.length;
    const msg = count ? `¿Eliminar la carpeta "${folder.name}"? Sus ${count} pincel${count === 1 ? '' : 'es'} pasarán a «Sin carpeta».` : `¿Eliminar la carpeta "${folder.name}"?`;
    const ok = (U && typeof U.askConfirm === 'function') ? await U.askConfirm(msg, { title: 'Eliminar carpeta', okText: 'Eliminar', danger: true }) : confirm(msg);
    if (!ok) return;
    customBrushFolders = customBrushFolders.filter((f) => f.id !== id);
    keysIn.forEach((k) => {
      delete brushFolderMap[k];
      if (k.indexOf('custom:') === 0) { const b = customBrushes.find((x) => x.id === k.slice(7)); if (b) delete b.folder; }
    });
    persistCustomBrushFolders(); persistCustomBrushes();
    if (brushUI.folder === id) brushUI.folder = 'all';
    renderBrushLibrary(); toast('Carpeta eliminada: ' + folder.name);
  }
  // Mover/quitar de carpeta un pincel o un lote (cualquier catálogo por clave compuesta)
  function setBrushesFolder(keys, folderId, silent) {
    const folder = folderId ? brushFolderById(folderId) : null;
    if (folderId && !folder) return false;
    const list = (Array.isArray(keys) ? keys : [keys]).filter((k) => typeof k === 'string' && k);
    if (!list.length) return false;
    list.forEach((key) => {
      if (folder) brushFolderMap[key] = folder.id; else delete brushFolderMap[key];
      if (key.indexOf('custom:') === 0) {
        const b = customBrushes.find((x) => x.id === key.slice(7));
        if (b) { if (folder) b.folder = folder.id; else delete b.folder; }
      }
    });
    if (list.some((k) => k.indexOf('custom:') === 0)) persistCustomBrushes();
    persistBrushFolderMap();
    if (!silent) toast(list.length > 1 ? `${list.length} pinceles movidos a ${folder ? '«' + folder.name + '»' : '«Sin carpeta»'}` : ('Pincel movido a ' + (folder ? '«' + folder.name + '»' : '«Sin carpeta»')));
    return true;
  }
  function setCustomBrushFolder(brushId, folderId) {
    const b = customBrushes.find((x) => x.id === brushId); if (!b) return false;
    return setBrushesFolder([customBrushKey(brushId)], folderId, false);
  }
  function setFavoriteKeys(keys, fav) {
    let changed = false;
    (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
      if (typeof k !== 'string' || !k) return;
      if (fav) { if (!favoriteBrushSet.has(k)) { favoriteBrushSet.add(k); favoriteBrushKeys.push(k); changed = true; } }
      else if (favoriteBrushSet.has(k)) { favoriteBrushSet.delete(k); changed = true; }
    });
    if (changed) { favoriteBrushKeys = favoriteBrushKeys.filter((k) => favoriteBrushSet.has(k)); persistFavoriteBrushKeys(); }
    return changed;
  }
  function updateFavoriteButtons(key) {
    const on = favoriteBrushSet.has(key);
    document.querySelectorAll('.brush-star-btn[data-fav-key]').forEach((btn) => {
      if (btn.dataset.favKey !== key) return;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const tip = on ? 'Quitar de Favoritos' : 'Añadir a Favoritos';
      btn.title = tip; btn.setAttribute('aria-label', tip);
    });
  }
  function toggleFavoriteKey(key) {
    if (!key) return false;
    const next = !favoriteBrushSet.has(key);
    setFavoriteKeys([key], next);
    if (isUnifiedBrushFilter()) { renderBrushLibrary(); }
    else { updateFavoriteButtons(key); renderBrushFolderBar(); updateBrushBulkBar(); }
    return next;
  }
  function renderBrushFolderBar() {
    const wrap = $('brushFolderWrap'), toggle = $('brushFolderToggle'), list = $('brushFolderList'), count = $('brushFolderCount');
    if (!wrap || !toggle || !list) return;
    if (brushUI.folder !== 'all' && brushUI.folder !== 'none' && brushUI.folder !== 'favorites' && !brushFolderById(brushUI.folder)) brushUI.folder = 'all';
    if (count) count.textContent = String(customBrushFolders.length);
    toggle.setAttribute('aria-expanded', brushUI.foldersOpen ? 'true' : 'false');
    list.hidden = !brushUI.foldersOpen;
    if (!brushUI.foldersOpen) { list.innerHTML = ''; return; }
    list.innerHTML = '';
    const validKeys = catalogKeys();
    const counts = new Map(customBrushFolders.map((f) => [f.id, 0]));
    let none = 0, favs = 0;
    validKeys.forEach((key) => {
      if (favoriteBrushSet.has(key)) favs++;
      const fid = getBrushFolderId(key);
      if (fid) counts.set(fid, (counts.get(fid) || 0) + 1); else none++;
    });
    const chip = (key, label, cnt, editable, iconKey, extraCls) => {
      const el = document.createElement('div'); el.className = 'brush-folder-chip' + (brushUI.folder === key ? ' active' : '') + (extraCls ? ' ' + extraCls : '');
      const main = document.createElement('button'); main.type = 'button'; main.className = 'bf-main';
      const ico = iconKey === 'star' ? '<svg><use href="#i-star"></use></svg>' : (iconKey || folderBrushSvg(false));
      main.innerHTML = `<span class="bf-ico">${ico}</span><span class="bf-name">${esc(label)}</span><span class="bf-count">${cnt}</span>`;
      main.addEventListener('click', () => { brushUI.folder = key; brushUI.selectedKeys.clear(); renderBrushLibrary(); });
      el.appendChild(main);
      if (editable) {
        const ren = document.createElement('button'); ren.type = 'button'; ren.className = 'bf-act'; ren.title = 'Renombrar carpeta'; ren.setAttribute('aria-label', 'Renombrar carpeta ' + label); ren.innerHTML = '<svg><use href="#i-pencil"></use></svg>';
        ren.addEventListener('click', async (e) => { e.stopPropagation(); await renameCustomBrushFolder(key); });
        const del = document.createElement('button'); del.type = 'button'; del.className = 'bf-act'; del.title = 'Eliminar carpeta'; del.setAttribute('aria-label', 'Eliminar carpeta ' + label); del.innerHTML = '<svg><use href="#i-trash"></use></svg>';
        del.addEventListener('click', async (e) => { e.stopPropagation(); await deleteCustomBrushFolder(key); });
        el.append(ren, del);
      }
      return el;
    };
    list.appendChild(chip('all', 'Todos', validKeys.length, false, folderBrushSvg(false), 'is-all'));
    list.appendChild(chip('favorites', 'Favoritos', favs, false, 'star', 'is-fav'));
    list.appendChild(chip('none', 'Sin carpeta', none, false, folderBrushSvg(false), 'is-none'));
    customBrushFolders.forEach((f) => list.appendChild(chip(f.id, f.name, counts.get(f.id) || 0, true, folderBrushSvg(false), 'is-folder')));
    const add = document.createElement('button'); add.type = 'button'; add.className = 'brush-folder-new';
    add.innerHTML = `${folderBrushSvg(true)}<span>Nueva carpeta</span>`;
    add.addEventListener('click', async () => { const f = await createCustomBrushFolder(); if (f) { brushUI.folder = f.id; brushUI.selectedKeys.clear(); renderBrushLibrary(); } });
    list.appendChild(add);
  }
  function ensureBrushFolderDialog() {
    if ($('brushFolderAssignDialog')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="brushFolderAssignDialog" class="dialog brush-folder-dialog" aria-label="Mover pincel a carpeta">
        <div class="bfd-head"><h3>Mover a carpeta</h3><button type="button" class="bfd-close" id="brushFolderAssignClose" aria-label="Cerrar">×</button></div>
        <div class="bfd-body">
          <div class="bfd-brush" id="brushFolderAssignBrush"></div>
          <div class="bfd-list" id="brushFolderAssignList"></div>
          <button type="button" class="bfd-new" id="brushFolderAssignNew">＋ Nueva carpeta…</button>
        </div>
      </dialog>`);
    const dlg = $('brushFolderAssignDialog'); if (!dlg) return;
    $('brushFolderAssignClose')?.addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    $('brushFolderAssignNew')?.addEventListener('click', async () => {
      const keys = brushUI.assignBrushKeys && brushUI.assignBrushKeys.length ? brushUI.assignBrushKeys.slice() : (brushUI.assignBrushId ? [customBrushKey(brushUI.assignBrushId)] : []);
      const folder = await createCustomBrushFolder();
      if (!folder) return;
      if (keys.length) setBrushesFolder(keys, folder.id, true);
      if (isUnifiedBrushFilter() && brushUI.tab !== 'custom') brushUI.folder = folder.id;
      dlg.close(); renderBrushLibrary(); toast(keys.length > 1 ? `${keys.length} pinceles movidos a «${folder.name}»` : `Pincel movido a «${folder.name}»`);
    });
  }
  function openBrushFolderAssignDialog(keysOrId) {
    let keys = [];
    if (Array.isArray(keysOrId)) keys = keysOrId.filter((k) => typeof k === 'string' && k);
    else if (typeof keysOrId === 'string') keys = [keysOrId.indexOf(':') >= 0 ? keysOrId : customBrushKey(keysOrId)];
    keys = Array.from(new Set(keys));
    if (!keys.length) { toast('Selecciona al menos un pincel'); return; }
    ensureBrushFolderDialog();
    const dlg = $('brushFolderAssignDialog'); if (!dlg) return;
    brushUI.assignBrushKeys = keys.slice();
    brushUI.assignBrushId = keys.length === 1 && keys[0].indexOf('custom:') === 0 ? keys[0].slice(7) : null;
    let label = keys.length > 1 ? `${keys.length} pinceles seleccionados` : 'Pincel';
    if (keys.length === 1) {
      if (keys[0].indexOf('custom:') === 0) { const b = customBrushes.find((x) => x.id === keys[0].slice(7)); label = 'Pincel: ' + ((b && b.name) || 'Personalizado'); }
      else if (keys[0].indexOf('default:') === 0) { const p = K.BRUSH_PRESETS.find((x) => x.id === keys[0].slice(8)); label = 'Pincel: ' + ((p && p.name) || keys[0].slice(8)); }
      else { const h = brushHistory.find((x, i) => historyBrushKey(x, i) === keys[0]); label = 'Pincel: ' + ((h && h.name) || 'Historial'); }
    }
    const nameEl = $('brushFolderAssignBrush'); if (nameEl) nameEl.textContent = label;
    const listEl = $('brushFolderAssignList'); if (!listEl) return;
    listEl.innerHTML = '';
    const counts = new Map(customBrushFolders.map((f) => [f.id, 0])); let none = 0;
    catalogKeys().forEach((k) => { const fid = getBrushFolderId(k); if (fid) counts.set(fid, (counts.get(fid) || 0) + 1); else none++; });
    const currentFolders = new Set(keys.map((k) => getBrushFolderId(k) || ''));
    const addItem = (text, folderId, count) => {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bfd-item' + (currentFolders.size === 1 && currentFolders.has(folderId) ? ' active' : '');
      btn.innerHTML = `<span class="bf-ico">${folderId ? folderBrushSvg(false) : folderBrushSvg(false)}</span><span class="bf-name">${esc(text)}</span><span class="bf-count">${count}</span>`;
      btn.addEventListener('click', () => {
        setBrushesFolder(keys, folderId, true);
        dlg.close(); brushUI.selectedKeys.clear(); renderBrushLibrary();
        toast(folderId ? (keys.length > 1 ? `${keys.length} pinceles movidos a «${brushFolderById(folderId).name}»` : `Pincel movido a «${brushFolderById(folderId).name}»`) : (keys.length > 1 ? `${keys.length} pinceles quitados de su carpeta` : 'Pincel quitado de su carpeta'));
      });
      listEl.appendChild(btn);
    };
    addItem('Sin carpeta', '', none);
    customBrushFolders.forEach((f) => addItem(f.name, f.id, counts.get(f.id) || 0));
    try { if (!dlg.open) dlg.showModal(); } catch (e) { try { dlg.setAttribute('open', ''); } catch (e2) {} }
  }

  function snapshotOpts(opts) {
    const o = Object.assign({}, DYN_DEFAULTS, opts);
    const out = {};
    Object.keys(DYN_DEFAULTS).forEach((k) => { out[k] = o[k]; });
    out.size = o.size; out.opacity = o.opacity; out.hardness = o.hardness; out.stabilizer = o.stabilizer; out.pressure = o.pressure !== false;
    out.shape = o.shape || 'round'; out.texture = o.texture || 'none'; out.type = o.type || 'pluma'; out.brushType = o.brushType || 'mono';
    out.patternData = o.patternData || ''; out.patternMode = ['mono','color','texture','blur'].includes(o.patternMode) ? o.patternMode : 'mono'; out.patternBase = /^#[0-9a-f]{6}$/i.test(o.patternBase || '') ? o.patternBase : '#ffffff'; out.patternSize = clamp(Math.round(+o.patternSize || 512), 128, 1024); out.patternTemplate = o.patternTemplate || 'light-diamond';
    out.patternScale = clamp(o.patternScale == null ? 100 : +o.patternScale, 15, 600); out.patternAngle = clamp(o.patternAngle == null ? 0 : +o.patternAngle, -180, 180); out.patternRotate = !!o.patternRotate;
    out.tilt = o.tilt !== false; out.tiltStrength = clamp(o.tiltStrength == null ? 60 : +o.tiltStrength, 0, 140);
    out.minSize = clamp(o.minSize == null ? 0.3 : +o.minSize, 0.3, 220); out.maxSize = clamp(o.maxSize == null ? 220 : +o.maxSize, out.minSize, 220);
    out.fadeInPct = K.state.fadeInPct || 0; out.fadeOutPct = K.state.fadeOutPct || 0; out.fadeShape = K.state.fadeShape || 'linear'; out.fadeForce = K.state.fadeForce !== false; out.fadeApplyToBrush = !!K.state.fadeApplyToBrush;
    out.stabMode = K.state.stabMode || 'realtime';
    return out;
  }

  // Convierte un pincel de biblioteca en opciones completas (incluye dinámicas y opciones nuevas)
  const PRESET_META_KEYS = new Set(['id', 'name', 'category', 'builtin']);
  function presetToSnap(p) {
    const snap = Object.assign({}, DYN_DEFAULTS, {
      pressure: true, fadeInPct: K.state.fadeInPct || 0, fadeOutPct: K.state.fadeOutPct || 0,
      fadeShape: K.state.fadeShape || 'linear', fadeForce: K.state.fadeForce !== false, fadeApplyToBrush: !!K.state.fadeApplyToBrush, stabMode: K.state.stabMode || 'realtime'
    });
    Object.keys(p || {}).forEach((k) => { if (!PRESET_META_KEYS.has(k)) snap[k] = p[k]; });
    return snap;
  }

  let currentBrushRef = null;

  // ---------------------------------------------------------------------
  // Persistencia del apartado de pinceles (pincel activo, grosor, opacidad,
  // dinámicas, borrador y pestaña visible) entre sesiones
  // ---------------------------------------------------------------------
  const BRUSH_STATE_KEY = 'krea:brushState';
  let brushStateTimer = 0;
  function persistBrushState() {
    try {
      const cur = K.currentBrushOptions() || K.state.brush;
      const data = {
        v: 1,
        kind: currentBrushRef ? currentBrushRef.kind : null,
        id: currentBrushRef ? currentBrushRef.id : null,
        name: currentBrushRef ? currentBrushRef.name : null,
        snap: snapshotOpts(K.state.brush || cur),
        eraser: Object.assign({}, DYN_DEFAULTS, K.state.eraser || {}),
        activeBrushPreset: K.state.activeBrushPreset || null,
        selectedCustom: brushUI.selectedCustom || null,
        tab: brushUI.tab,
        category: brushUI.category
      };
      LS.set(BRUSH_STATE_KEY, data);
    } catch (e) {}
  }
  function persistBrushStateSoon() { clearTimeout(brushStateTimer); brushStateTimer = setTimeout(persistBrushState, 120); }
  function restoreBrushState() {
    const st = LS.get(BRUSH_STATE_KEY, null); if (!st || typeof st !== 'object') return;
    try {
      const snap = st.snap && typeof st.snap === 'object' ? st.snap : null;
      if (snap) {
        Object.assign(K.state.brush, DYN_DEFAULTS, snap);
        try { if (snap.patternData && K.loadBrushPattern) K.loadBrushPattern(snap.patternData); } catch (e) {}
        K.state.brush.pressure = snap.pressure !== false;
        K.state.fadeInPct = clamp(+snap.fadeInPct || 0, 0, 100); K.state.fadeOutPct = clamp(+snap.fadeOutPct || 0, 0, 100);
        K.state.fadeShape = snap.fadeShape || 'linear'; K.state.fadeForce = snap.fadeForce !== false; K.state.fadeApplyToBrush = snap.fadeApplyToBrush === true;
        if (snap.stabMode) K.state.stabMode = snap.stabMode;
        const doc = K.state.doc; const base = doc ? Math.min(doc.width, doc.height) : 1000;
        K.state.fadeIn = Math.round(base * K.state.fadeInPct / 100); K.state.fadeOut = Math.round(base * K.state.fadeOutPct / 100);
      }
      if (st.eraser && typeof st.eraser === 'object') Object.assign(K.state.eraser, DYN_DEFAULTS, st.eraser, { type: 'borrador' });
      let kind = st.kind || null, id = st.id || null, name = st.name || null;
      if (kind === 'custom') {
        let b = customBrushes.find((x) => x.id === id);
        if (!b) b = customBrushes.find((x) => x.name === name);
        if (b) { id = b.id; name = b.name; } else { kind = null; id = null; }
      } else if (kind === 'basic') {
        const p = K.BRUSH_PRESETS.find((x) => x.id === id);
        if (p) name = p.name; else { kind = null; id = null; }
      } else if (kind) { kind = null; id = null; }
      currentBrushRef = kind ? { kind, id, name: name || 'Pincel', snap: snapshotOpts(K.state.brush) } : null;
      if (kind === 'basic') { K.state.activeBrushPreset = id; brushUI.selectedCustom = null; }
      else if (kind === 'custom') { K.state.activeBrushPreset = null; brushUI.selectedCustom = id; }
      else { K.state.activeBrushPreset = null; brushUI.selectedCustom = null; }
      if (st.tab === 'custom' || st.tab === 'basic') brushUI.tab = st.tab;
      if (st.category && BRUSH_CATS.includes(st.category)) brushUI.category = st.category;
      if (brushUI.tab === 'custom') brushUI.category = 'Todos';
      K.syncToolSliders(); syncBrushBar(); renderBrushLibrary(); try { K.renderOverlay(); } catch (e) {}
    } catch (e) { console.warn('Estado de pincel:', e); }
  }
  // La paleta resalta «Vector» cuando está activa la pluma vectorial; el resto usa data-tool
  function syncPaletteToolState() {
    const pal = document.getElementById('toolPalette'); if (!pal) return;
    const tool = K.state.tool;
    const vector = tool === 'brush' && K.state.activeBrushPreset === 'vector';
    const vbtn = $('paletteVectorBtn');
    if (vbtn) vbtn.classList.toggle('active', vector);
    pal.querySelectorAll('[data-tool]').forEach((b) => { if (b === vbtn) return; b.classList.toggle('active', !vector && b.dataset.tool === tool); });
  }

  function historySignature(h) { return (h.kind || 'snapshot') + '|' + (h.id || '') + '|' + JSON.stringify(h.snap || {}); }
  function pushHistoryEntry(entry) {
    if (!entry) return;
    const sig = historySignature(entry);
    brushHistory = [entry, ...brushHistory.filter((h) => historySignature(h) !== sig && !(entry.id && h.kind === entry.kind && h.id === entry.id))].slice(0, 24);
    persistBrushHistory();
  }
  function rememberCurrentBrush() {
    if (!currentBrushRef) return;
    const snap = snapshotOpts(K.currentBrushOptions());
    pushHistoryEntry({ kind: currentBrushRef.kind, id: currentBrushRef.id || null, name: currentBrushRef.name || 'Pincel', snap, at: Date.now() });
  }
  function applyBrushOptions(snap) {
    const opts = K.currentBrushOptions();
    Object.assign(opts, DYN_DEFAULTS, snap);
    const mnS = clamp(opts.minSize == null ? 0.3 : (+opts.minSize || 0.3), 0.3, 220);
    const mxS = clamp(opts.maxSize == null ? 220 : (+opts.maxSize || 220), mnS, 220);
    opts.minSize = mnS; opts.maxSize = mxS; opts.size = clamp(opts.size == null ? 24 : opts.size, mnS, mxS);
    opts.pressure = snap.pressure !== false;
    K.state.fadeInPct = snap.fadeInPct || 0; K.state.fadeOutPct = snap.fadeOutPct || 0;
    const doc = K.state.doc; const base = doc ? Math.min(doc.width, doc.height) : 1000;
    K.state.fadeIn = Math.round(base * K.state.fadeInPct / 100);
    K.state.fadeOut = Math.round(base * K.state.fadeOutPct / 100);
    K.state.fadeShape = snap.fadeShape || 'linear'; K.state.fadeForce = snap.fadeForce !== false; K.state.fadeApplyToBrush = snap.fadeApplyToBrush === true;
    if (snap.stabMode) K.state.stabMode = snap.stabMode;
    try { if (opts.patternData && K.loadBrushPattern) K.loadBrushPattern(opts.patternData); } catch (e) {}
    K.syncToolSliders();
    try { if (typeof syncBrushBar === 'function') syncBrushBar({ light: true }); } catch (e) {}
    K.renderOverlay();
  }
  function ensureBrushTool() {
    if (K.state.tool !== 'brush' && K.state.tool !== 'eraser') K.setTool('brush');
    if (K.state.tool === 'eraser') K.setTool('brush');
  }
  // Aplica un pincel. El pincel ANTERIOR pasa al historial; el actual nunca se duplica en «Historia».
  function applyOptsSnapshot(snap, kind, id, name, opts = {}) {
    ensureBrushTool();
    const newSnap = Object.assign({}, DYN_DEFAULTS, snap);
    const same = currentBrushRef && currentBrushRef.kind === kind && ((id && currentBrushRef.id === id) || (!id && kind === 'snapshot' && JSON.stringify(currentBrushRef.snap) === JSON.stringify(snapshotOpts(newSnap))));
    if (!same && !opts.fromHistory) rememberCurrentBrush();
    applyBrushOptions(newSnap);
    currentBrushRef = { kind, id: id || null, name: name || 'Pincel', snap: snapshotOpts(newSnap) };
    if (kind === 'custom') { brushUI.selectedCustom = id || null; K.state.activeBrushPreset = null; }
    else if (kind === 'basic') { brushUI.selectedCustom = null; K.state.activeBrushPreset = id || null; }
    else { brushUI.selectedCustom = opts.keepCustom ? brushUI.selectedCustom : null; K.state.activeBrushPreset = null; }
    persistBrushHistory();
    persistBrushState();
    syncPaletteToolState();
  }
  function applyHistoryEntry(entry) {
    if (!entry) return;
    const idx = brushHistory.indexOf(entry);
    if (idx >= 0) brushHistory.splice(idx, 1);
    ensureBrushTool();
    rememberCurrentBrush();
    applyBrushOptions(entry.snap);
    currentBrushRef = { kind: entry.kind || 'snapshot', id: entry.id || null, name: entry.name || 'Pincel', snap: snapshotOpts(entry.snap) };
    if (entry.kind === 'custom') { brushUI.selectedCustom = entry.id; K.state.activeBrushPreset = null; }
    else if (entry.kind === 'basic') { brushUI.selectedCustom = null; K.state.activeBrushPreset = entry.id; }
    else { brushUI.selectedCustom = null; K.state.activeBrushPreset = null; }
    persistBrushHistory(); persistBrushState(); syncPaletteToolState(); renderBrushLibrary(); toast('Pincel del historial: ' + (entry.name || 'Pincel'));
  }
  function pushBrushHistory() { /* compatibilidad: el historial se gestiona al cambiar de pincel */ }

  function applyLibraryBrush(kind, id) {
    if (kind === 'basic') {
      const p = K.BRUSH_PRESETS.find((b) => b.id === id); if (!p) return;
      const snap = presetToSnap(p);
      applyOptsSnapshot(snap, 'basic', id, p.name);
      renderBrushLibrary();
      toast(`Pincel: ${p.name} · ${p.size} px`);
    } else {
      const b = customBrushes.find((x) => x.id === id); if (!b) return;
      applyOptsSnapshot(b, 'custom', id, b.name);
      renderBrushLibrary();
      toast(`Pincel personalizado: ${b.name}`);
    }
  }

  const uiPatternCache = new Map();
  function uiPatternImage(data) {
    if (!data) return null;
    let e = uiPatternCache.get(data);
    if (e) return e.ready ? e.img : null;
    e = { ready: false, img: null };
    uiPatternCache.set(data, e);
    try {
      const img = new Image();
      img.onload = () => {
        e.img = img; e.ready = true;
        requestAnimationFrame(() => {
          try { if ($('brushEditorDialog')?.open) drawBePreview(true); } catch (err) {}
          try { if ($('sidebarPanel')?.classList.contains('open')) renderBrushLibrary(); } catch (err) {}
        });
      };
      img.src = data;
    } catch (err) {}
    return null;
  }
  function brushPreview(cv, snap, bg) {
    const ctx = cv.getContext('2d'); const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    // 'checker': fondo transparente (la tarjeta CSS ya dibuja el damero) con trazo oscuro.
    const transparentBg = bg === 'checker';
    if (bg && !transparentBg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
    const lightBg = transparentBg || (!!bg && bg.toLowerCase() !== '#101419');
    const color = lightBg ? '#161b22' : (document.documentElement.classList.contains('theme-light') ? '#1b2430' : '#e9eef3');
    const size = Math.max(2, Math.min(h * 0.55, (snap.size || 20) / 5));
    // Patrón personalizado: se pinta el trazo en un lienzo auxiliar y se recorta con la textura
    const patOn = !!(snap.patternData && (snap.texture === 'custom' || snap.texture === 'pattern'));
    const work = patOn ? document.createElement('canvas') : cv;
    if (patOn) { work.width = w; work.height = h; }
    const wctx = patOn ? work.getContext('2d') : ctx;
    const softEdge = (snap.hardness == null ? 0.8 : snap.hardness) < 0.7 || snap.shape === 'air';
    const n = Math.max(softEdge ? 28 : 48, Math.min(softEdge ? 110 : 180, Math.ceil((w - 20) / Math.max(1.6, size * (softEdge ? 0.9 : 0.5))))); const seed = (snap.jitterPosition || 0) * 0.1 + 1;
    const rnd = (k) => { const v = Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i <= n; i++) {
      const t = i / n; const x = 10 + t * (w - 20); const y = h / 2 + Math.sin(t * Math.PI * 2.2) * h * 0.18;
      let r = size * ((snap.sizeStart == null ? 100 : snap.sizeStart) / 100 + ((snap.sizeEnd == null ? 100 : snap.sizeEnd) - (snap.sizeStart == null ? 100 : snap.sizeStart)) / 100 * t) * 0.5;
      let a = (snap.opacity == null ? 1 : snap.opacity) * ((snap.opacityStart == null ? 100 : snap.opacityStart) / 100 + ((snap.opacityEnd == null ? 100 : snap.opacityEnd) - (snap.opacityStart == null ? 100 : snap.opacityStart)) / 100 * t);
      if (snap.fadeForce !== false && (snap.fadeInPct || 0) > 0) a *= clamp(t * 100 / snap.fadeInPct, 0.08, 1);
      if (snap.fadeForce !== false && (snap.fadeOutPct || 0) > 0) a *= clamp((1 - t) * 100 / snap.fadeOutPct, 0.08, 1);
      if (snap.startDuration) { const k = clamp(t * 100 / snap.startDuration, 0, 1); r *= (snap.sizeStart == null ? 100 : snap.sizeStart) / 100 + (1 - (snap.sizeStart == null ? 100 : snap.sizeStart) / 100) * k; }
      let ox = 0, oy = 0;
      if ((snap.scatter || 0) > 0) { const ang = rnd(i * 3 + 1) * Math.PI * 2, d = rnd(i * 7 + 2) * (size * 0.6) * (snap.scatter / 100); ox += Math.cos(ang) * d; oy += Math.sin(ang) * d; }
      if ((snap.jitterPosition || 0) > 0) { ox += (rnd(i * 11) - 0.5) * size * 0.5 * (snap.jitterPosition / 100); oy += (rnd(i * 13) - 0.5) * size * 0.5 * (snap.jitterPosition / 100); }
      if ((snap.jitterSize || 0) > 0) r *= 1 + (rnd(i * 17) - 0.5) * (snap.jitterSize / 100) * 0.7;
      if ((snap.jitterOpacity || 0) > 0) a *= clamp(1 + (rnd(i * 19) - 0.5) * (snap.jitterOpacity / 100) * 0.8, 0.1, 1);
      // Dinámica de velocidad: el trazo frena en los extremos y se acelera en el centro.
      // Con grosor según velocidad negativo (<0) los bordes quedan gruesos y el centro delgado.
      const ks = Math.pow(clamp(Math.sin(Math.PI * t), 0, 1), 1.15);
      const tSp = Number(snap.thicknessToSpeed) || 0;
      if (tSp > 0) r *= clamp(1 + (tSp / 100) * ks * 0.9, 0.12, 2.4);
      else if (tSp < 0) r *= clamp(1 - ((-tSp) / 100) * ks * 0.8, 0.18, 1);
      const oSp = Number(snap.opacityToSpeed) || 0;
      if (oSp > 0) a *= (1 - (oSp / 100) * 0.75 * (1 - ks));
      else if (oSp < 0) a *= (1 - ((-oSp) / 100) * 0.9 * ks);
      let hd = clamp(snap.hardness == null ? 0.8 : snap.hardness, 0, 1);
      const sB = Number(snap.speedBlur) || 0;
      if (sB > 0) hd = clamp(hd - (sB / 100) * ks * 0.55, 0.02, 1);
      else if (sB < 0) hd = clamp(hd + ((-sB) / 100) * ks * 0.3, 0.02, 1);
      const type = snap.shape || 'round';
      wctx.save();
      wctx.translate(x + ox, y + oy);
      wctx.globalAlpha = clamp(a, 0.02, 1) * 0.92;
      if (hd < 0.7 || type === 'air') { wctx.shadowColor = color; wctx.shadowBlur = (1 - hd) * size * 0.9 + (type === 'air' ? size * 0.6 : 0); wctx.fillStyle = color; }
      else { wctx.shadowBlur = 0; wctx.fillStyle = color; }
      wctx.beginPath();
      if (type === 'square' || type === 'flat') { if (type === 'flat') wctx.ellipse(0, 0, r * 1.15, r * 0.35, -0.25, 0, Math.PI * 2); else wctx.rect(-r, -r, r * 2, r * 2); }
      else wctx.arc(0, 0, Math.max(0.4, r), 0, Math.PI * 2);
      wctx.fill();
      wctx.restore();
    }
    wctx.globalAlpha = 1; wctx.shadowBlur = 0;
    if (patOn) {
      const pimg = uiPatternImage(snap.patternData);
      if (pimg) {
        const tile = Math.max(6, size * 2.6 * clamp((snap.patternScale == null ? 100 : +snap.patternScale) / 100, 0.15, 6));
        const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
        const tc = tmp.getContext('2d');
        tc.save(); tc.translate(w / 2, h / 2); tc.rotate(((Number(snap.patternAngle) || 0) * Math.PI) / 180);
        const nn = Math.ceil(Math.max(w, h) / tile) + 2;
        for (let gy = -nn; gy <= nn; gy++) for (let gx = -nn; gx <= nn; gx++) tc.drawImage(pimg, gx * tile - tile / 2, gy * tile - tile / 2, tile, tile);
        tc.restore();
        wctx.save(); wctx.globalCompositeOperation = (snap.patternMode === 'color') ? 'source-in' : 'destination-in'; wctx.globalAlpha = 1; wctx.drawImage(tmp, 0, 0); wctx.restore();
      }
      ctx.drawImage(work, 0, 0);
    }
  }

  // ---------------------------------------------------------------------
  // Pulsación larga (o clic derecho) sobre un pincel: menú para moverlo a una
  // carpeta existente sin arrastrar, o crear una carpeta nueva al instante.
  // ---------------------------------------------------------------------
  let brushLPMenuKey = null;
  const brushLP = { timer: 0, key: null, x: 0, y: 0, sx: 0, sy: 0, pid: null, suppressClick: false };
  function brushKeyLabel(key) {
    if (!key) return 'Pincel';
    if (key.indexOf('custom:') === 0) { const b = customBrushes.find((x) => x.id === key.slice(7)); return (b && b.name) || 'Pincel personalizado'; }
    if (key.indexOf('default:') === 0) { const id = key.slice(8); const b = K.BRUSH_PRESETS.find((x) => x.id === id); return (b && b.name) || id; }
    if (key.indexOf('history:') === 0) { const h = brushHistory.find((x, i) => historyBrushKey(x, i) === key); return (h && h.name) || 'Historial'; }
    return 'Pincel';
  }
  function ensureBrushLongPressMenu() {
    if ($('brushLongPressMenu')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="brushLongPressMenu" class="brush-lp-menu hidden" role="menu" aria-label="Mover pincel a carpeta">
        <div class="blp-title" id="brushLongPressTitle"></div>
        <div class="blp-sub">Mover a carpeta</div>
        <div class="blp-list" id="brushLongPressList"></div>
      </div>`);
    document.addEventListener('pointerdown', (e) => {
      const m = $('brushLongPressMenu'); if (!m || m.classList.contains('hidden')) return;
      if (!e.target.closest('#brushLongPressMenu')) closeBrushLongPressMenu();
    }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBrushLongPressMenu(); }, true);
    window.addEventListener('resize', closeBrushLongPressMenu);
  }
  function closeBrushLongPressMenu() {
    const m = $('brushLongPressMenu'); if (m) m.classList.add('hidden');
    brushLPMenuKey = null;
  }
  function moveBrushFromMenu(key, folderId) {
    const cur = getBrushFolderId(key) || '';
    const target = folderId || '';
    closeBrushLongPressMenu();
    if (cur === target) return;
    setBrushesFolder([key], target || null, true);
    const f = target ? brushFolderById(target) : null;
    toast(f ? `Pincel movido a «${f.name}»` : 'Pincel quitado de su carpeta');
    renderBrushLibrary();
  }
  function openBrushLongPressMenu(key, x, y) {
    if (!key) return;
    ensureBrushLongPressMenu();
    const menu = $('brushLongPressMenu'), list = $('brushLongPressList'), title = $('brushLongPressTitle');
    if (!menu || !list) return;
    brushLPMenuKey = key;
    if (title) title.textContent = brushKeyLabel(key);
    list.innerHTML = '';
    const counts = new Map(customBrushFolders.map((f) => [f.id, 0])); let none = 0;
    catalogKeys().forEach((k) => { const fid = getBrushFolderId(k); if (fid) counts.set(fid, (counts.get(fid) || 0) + 1); else none++; });
    const cur = getBrushFolderId(key) || '';
    const addItem = (text, folderId, cnt, icon) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'blp-item' + (cur === (folderId || '') ? ' active' : '');
      b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', cur === (folderId || '') ? 'true' : 'false');
      b.innerHTML = `<span class="blp-ico">${icon}</span><span class="blp-name">${esc(text)}</span><span class="blp-count">${cnt}</span>${cur === (folderId || '') ? '<svg class="blp-check"><use href="#i-check"></use></svg>' : ''}`;
      b.addEventListener('click', (e) => { e.stopPropagation(); moveBrushFromMenu(key, folderId || ''); });
      list.appendChild(b);
    };
    addItem('Sin carpeta', '', none, folderBrushSvg(false));
    customBrushFolders.forEach((f) => addItem(f.name, f.id, counts.get(f.id) || 0, folderBrushSvg(false)));
    const nw = document.createElement('button'); nw.type = 'button'; nw.className = 'blp-item blp-new';
    nw.setAttribute('role', 'menuitem');
    nw.innerHTML = `<span class="blp-ico">${folderBrushSvg(true)}</span><span class="blp-name">Nueva carpeta…</span>`;
    nw.addEventListener('click', async (e) => {
      e.stopPropagation(); closeBrushLongPressMenu();
      const folder = await createCustomBrushFolder();
      if (!folder) return;
      setBrushesFolder([key], folder.id, true);
      renderBrushLibrary(); toast(`Pincel movido a «${folder.name}»`);
    });
    list.appendChild(nw);
    menu.classList.remove('hidden');
    const r = menu.getBoundingClientRect(), mw = r.width || 250, mh = r.height || 260;
    const left = Math.max(8, Math.min(window.innerWidth - mw - 8, x - 14));
    let top = y + 12;
    if (top + mh > window.innerHeight - 8) top = y - mh - 12;
    top = Math.max(8, Math.min(window.innerHeight - mh - 8, top));
    menu.style.left = Math.round(left) + 'px'; menu.style.top = Math.round(top) + 'px';
  }
  function initBrushLongPress() {
    if (document.documentElement.dataset.brushLongPress) return;
    document.documentElement.dataset.brushLongPress = '1';
    ensureBrushLongPressMenu();
    const clearLP = () => { if (brushLP.timer) { clearTimeout(brushLP.timer); brushLP.timer = 0; } brushLP.key = null; brushLP.pid = null; };
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const row = e.target && e.target.closest ? e.target.closest('#brushLibList .brush-row') : null;
      if (!row || !row.dataset.brushKey) return;
      // Los botones propios de la fila (estrella, carpeta, ›, +, casilla) conservan su acción.
      if (e.target.closest('button') && !e.target.closest('.brush-row-main')) return;
      clearLP();
      brushLP.key = row.dataset.brushKey; brushLP.pid = e.pointerId;
      brushLP.sx = brushLP.x = e.clientX; brushLP.sy = brushLP.y = e.clientY;
      brushLP.timer = setTimeout(() => {
        brushLP.timer = 0;
        if (!brushLP.key) return;
        brushLP.suppressClick = true;
        try { K.hapticTick && K.hapticTick(14); } catch (err) {}
        openBrushLongPressMenu(brushLP.key, brushLP.x, brushLP.y);
        setTimeout(() => { brushLP.suppressClick = false; }, 500);
      }, 480);
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (!brushLP.timer || e.pointerId !== brushLP.pid) return;
      if (Math.hypot(e.clientX - brushLP.sx, e.clientY - brushLP.sy) > 9) clearLP();
    }, true);
    document.addEventListener('pointerup', clearLP, true);
    document.addEventListener('pointercancel', clearLP, true);
    document.addEventListener('contextmenu', (e) => {
      const row = e.target && e.target.closest ? e.target.closest('#brushLibList .brush-row') : null;
      if (!row || !row.dataset.brushKey) return;
      e.preventDefault(); clearLP();
      openBrushLongPressMenu(row.dataset.brushKey, e.clientX, e.clientY);
    }, true);
    document.addEventListener('click', (e) => {
      if (!brushLP.suppressClick) return;
      const row = e.target && e.target.closest ? e.target.closest('#brushLibList .brush-row') : null;
      if (!row) return;
      e.preventDefault(); e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err) {}
      brushLP.suppressClick = false;
    }, true);
  }

  function buildUnifiedBrushItems(filter, q) {
    const ql = String(q || '').trim().toLowerCase();
    const out = []; const seen = new Set();
    const add = (it, key) => {
      if (seen.has(key)) return; seen.add(key); it.key = key;
      const fid = getBrushFolderId(key);
      let ok = false;
      if (filter === 'favorites') ok = favoriteBrushSet.has(key);
      else if (filter === 'none') ok = !fid;
      else ok = fid === filter;
      if (!ok) return;
      if (ql && !((it.name || '').toLowerCase().includes(ql) || (it.category || '').toLowerCase().includes(ql))) return;
      out.push(it);
    };
    // Defecto (Básico), Historia y Personalizado comparten la misma vista de Favoritos/Carpetas.
    K.BRUSH_PRESETS.forEach((p) => add({ kind: 'basic', id: p.id, name: p.name, category: p.category || 'Simple', snap: presetToSnap(p), active: K.state.activeBrushPreset === p.id }, defaultBrushKey(p.id)));
    brushHistory.forEach((h, idx) => add({ kind: h.kind || 'snapshot', id: h.id || null, name: h.name || 'Pincel', category: 'Historial', snap: h.snap, active: false, entry: h }, historyBrushKey(h, idx)));
    customBrushes.forEach((b) => add({ kind: 'custom', id: b.id, name: b.name, category: b.category || 'Personalizado', snap: b, active: brushUI.selectedCustom === b.id }, customBrushKey(b.id)));
    return out;
  }
  function visibleBrushKeys() {
    const q = String(brushUI.query || '').trim().toLowerCase();
    if (isUnifiedBrushFilter()) return buildUnifiedBrushItems(brushUI.folder, brushUI.query).map((it) => it.key);
    const keys = [];
    if (brushUI.tab === 'basic') {
      K.BRUSH_PRESETS.forEach((p) => {
        const cat = p.category || 'Simple';
        if (brushUI.category !== 'Todos' && cat !== brushUI.category) return;
        if (q && !((p.name || '').toLowerCase().includes(q) || cat.toLowerCase().includes(q))) return;
        keys.push(defaultBrushKey(p.id));
      });
    } else if (brushUI.tab === 'custom') {
      const isCurrentEntry = (h) => currentBrushRef && ((h.kind === 'custom' && currentBrushRef.kind === 'custom' && h.id === currentBrushRef.id) || (h.kind === 'basic' && currentBrushRef.kind === 'basic' && h.id === currentBrushRef.id) || ((h.name || '') === (currentBrushRef.name || '') && (h.kind === 'snapshot' || h.kind === currentBrushRef.kind)));
      brushHistory.filter((h) => !isCurrentEntry(h) && (!q || (h.name || '').toLowerCase().includes(q))).slice(0, 3).forEach((h) => keys.push(historyBrushKey(h, brushHistory.indexOf(h))));
      customBrushes.filter((b) => (!q || (b.name || '').toLowerCase().includes(q))).forEach((b) => keys.push(customBrushKey(b.id)));
    }
    return Array.from(new Set(keys));
  }
  function toggleBrushSelection(key, force) {
    if (!key) return;
    const on = force === true ? true : (force === false ? false : !brushUI.selectedKeys.has(key));
    if (on) brushUI.selectedKeys.add(key); else brushUI.selectedKeys.delete(key);
    document.querySelectorAll('.brush-row[data-brush-key]').forEach((row) => {
      if (row.dataset.brushKey !== key) return;
      row.classList.toggle('selected', on);
      const chk = row.querySelector('.brush-select-check');
      if (chk) { chk.classList.toggle('checked', on); chk.setAttribute('aria-pressed', on ? 'true' : 'false'); chk.title = on ? 'Quitar de la selección' : 'Seleccionar pincel'; chk.setAttribute('aria-label', chk.title); }
    });
    updateBrushBulkBar();
  }
  function updateBrushBulkBar() {
    const bar = $('brushBulkBar'); if (!bar) return;
    const on = !!brushUI.selectMode;
    bar.classList.toggle('hidden', !on);
    const lib = $('brushLib'); if (lib) lib.classList.toggle('is-selecting', on);
    if (!on) return;
    const n = brushUI.selectedKeys.size;
    const cnt = $('brushBulkCount'); if (cnt) cnt.textContent = n + ' seleccionado' + (n === 1 ? '' : 's');
    bar.querySelectorAll('.bb-btn').forEach((b) => {
      if (b.id === 'brushBulkAll') return;
      b.disabled = n === 0; b.classList.toggle('disabled', n === 0);
    });
    const keys = visibleBrushKeys(); const allSel = keys.length > 0 && keys.every((k) => brushUI.selectedKeys.has(k));
    const allBtn = $('brushBulkAll'); if (allBtn) allBtn.textContent = allSel ? 'Quitar todos' : 'Todos';
  }
  function renderUnifiedList(items, list, makeRow, renderToken, filter, q) {
    if (!items.length) {
      const empty = document.createElement('div'); empty.className = 'brush-empty light';
      let msg;
      if (filter === 'favorites') msg = q ? 'Ningún pincel favorito coincide con la búsqueda.' : 'Aún no hay pinceles favoritos. Toca la estrella ☆ de cualquier pincel (Básico, Historia o Personalizado) para añadirlo aquí.';
      else if (filter === 'none') msg = q ? 'Ningún pincel sin carpeta coincide con la búsqueda.' : 'Todos los pinceles están asignados a alguna carpeta.';
      else msg = q ? 'Ningún pincel de esta carpeta coincide con la búsqueda.' : 'No hay pinceles en esta carpeta. Pulsa «Editar», selecciona pinceles y usa «Mover a carpeta».';
      empty.innerHTML = `<p>${msg}</p>`;
      list.appendChild(empty); updateBrushPanelChrome(); updateBrushBulkBar(); return;
    }
    const BATCH = 36; let shown = 0, finished = false, loading = false;
    const sentinel = document.createElement('div'); sentinel.className = 'brush-scroll-sentinel'; sentinel.setAttribute('aria-hidden', 'true');
    let observer = null, resizeHandler = null;
    const cleanup = () => {
      list.removeEventListener('scroll', onScroll);
      if (resizeHandler) window.removeEventListener('resize', resizeHandler);
      if (observer) { try { observer.disconnect(); } catch (e) {} observer = null; }
      if (brushLibScrollCleanup === cleanup) brushLibScrollCleanup = null;
    };
    const appendBatch = () => {
      if (renderToken !== brushLibRenderToken || finished || loading) return;
      loading = true;
      const end = Math.min(items.length, shown + BATCH);
      const frag = document.createDocumentFragment();
      for (let i = shown; i < end; i++) frag.appendChild(makeRow(items[i]));
      shown = end;
      if (sentinel.parentNode) list.insertBefore(frag, sentinel); else { list.appendChild(frag); list.appendChild(sentinel); }
      if (shown >= items.length) { finished = true; sentinel.remove(); cleanup(); }
      updateBrushPanelChrome({ previewOnly: true }); updateBrushBulkBar(); loading = false;
      if (!finished) requestAnimationFrame(() => {
        if (renderToken !== brushLibRenderToken) return;
        if (list.clientHeight > 0 && list.scrollHeight <= list.clientHeight + 60) appendBatch();
      });
    };
    const onScroll = () => {
      if (renderToken !== brushLibRenderToken || finished) return;
      if (list.scrollTop + list.clientHeight >= list.scrollHeight - 220) appendBatch();
    };
    appendBatch();
    if (!finished) {
      list.addEventListener('scroll', onScroll, { passive: true });
      resizeHandler = () => { if (!finished && list.scrollTop + list.clientHeight >= list.scrollHeight - 220) appendBatch(); };
      window.addEventListener('resize', resizeHandler);
      brushLibScrollCleanup = cleanup;
      if (typeof IntersectionObserver === 'function') {
        observer = new IntersectionObserver((entries) => { if (entries.some((en) => en.isIntersecting) && !finished) appendBatch(); }, { root: list, rootMargin: '260px 0px' });
        observer.observe(sentinel);
      }
    }
  }

  function renderBrushLibrary() {
    const list = $('brushLibList'), catsEl = $('brushCategoryTabs'), histEl = $('brushHistoryList');
    if (!list) return;
    // Arranque rápido: la lista de 410 pinceles (y sus vistas previas) se construye
    // solo la primera vez que se abre el panel Pincel, no al iniciar la app.
    const sbEl = $('sidebarPanel');
    if (!sbEl || !sbEl.classList.contains('open')) { brushLibNeedsRender = true; return; }
    brushLibNeedsRender = false;
    if (brushLibScrollCleanup) { try { brushLibScrollCleanup(); } catch (e) {} brushLibScrollCleanup = null; }
    const lib = $('brushLib');
    const q = brushUI.query.trim().toLowerCase();
    const isCustom = brushUI.tab === 'custom';
    const isOnline = brushUI.tab === 'online';
    const unifiedFilter = isUnifiedBrushFilter() ? brushUI.folder : null;
    if (lib) lib.classList.toggle('is-online', isOnline);
    if (isOnline) {
      if (catsEl) { catsEl.innerHTML = ''; catsEl.style.display = 'none'; }
      if (histEl) histEl.classList.add('hidden');
      list.classList.remove('hidden'); list.innerHTML = '';
      const box = document.createElement('div'); box.className = 'brush-empty light brush-online-empty';
      box.innerHTML = '<b>Pinceles en línea</b><p>Krea es 100 % local y sin nube: no hay catálogo en línea. Usa los pinceles Básicos, los Personalizados o importa pinceles por código QR desde ⋮.</p>';
      list.appendChild(box);
      if (lib) { lib.classList.remove('is-custom'); lib.classList.add('is-basic'); }
      document.querySelectorAll('#brushLib [data-brush-tab]').forEach((b) => b.classList.toggle('active', b.dataset.brushTab === brushUI.tab));
      updateBrushPanelChrome();
      return;
    }
    if (catsEl) catsEl.style.display = unifiedFilter ? 'none' : '';
    if (catsEl && !unifiedFilter) {
      const cats = BRUSH_CATS.slice();
      if (!cats.includes(brushUI.category)) brushUI.category = 'Todos';
      catsEl.innerHTML = '';
      const icoMap = { Todos: 'i-cat-todos', Simple: 'i-cat-simple', Bosquejo: 'i-cat-bosquejo', 'Cómic': 'i-cat-comic', Tinta: 'i-cat-tinta', Vector: 'i-cat-vector', 'Aerógrafo': 'i-cat-aero', 'Acuarela (plana)': 'i-cat-water', 'Acuarela': 'i-cat-water', 'Óleo': 'i-drop-blur', 'Pastel': 'i-cat-bosquejo', 'Pincel seco': 'i-brush', 'Textura': 'i-cat-comic', 'Patrón': 'i-cat-todos', 'Efectos': 'i-spark', 'Caligrafía': 'i-text', 'Cera': 'i-cat-simple', 'Lápiz de color': 'i-cat-bosquejo' };
      cats.forEach((c) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'brush-cat' + (brushUI.category === c ? ' active' : '');
        const ico = icoMap[c] && document.querySelector('symbol#' + icoMap[c]) ? icoMap[c] : 'i-brush';
        b.innerHTML = `<svg><use href="#${ico}"></use></svg><span>${esc(c)}</span>`;
        b.addEventListener('click', () => { brushUI.category = c; brushUI.history = false; renderBrushLibrary(); });
        catsEl.appendChild(b);
      });
    } else if (catsEl) catsEl.innerHTML = '';
    if (lib) lib.classList.toggle('is-unified', !!unifiedFilter);
    if (lib) lib.classList.toggle('is-custom', isCustom);
    if (lib) lib.classList.toggle('is-basic', !isCustom);
    document.querySelectorAll('#brushLib [data-brush-tab]').forEach((b) => b.classList.toggle('active', b.dataset.brushTab === brushUI.tab));
    if (histEl) histEl.classList.add('hidden');
    list.classList.remove('hidden');
    list.innerHTML = '';
    renderBrushFolderBar();

    brushLibRenderToken++;
    clearBrushRowPreviews();
    const renderToken = brushLibRenderToken;
    const makeRow = (it) => {
      const key = it.key || itemBrushKey(it); it.key = key;
      const selecting = !!brushUI.selectMode;
      const selected = selecting && brushUI.selectedKeys.has(key);
      const row = document.createElement('div'); row.className = 'brush-row' + (it.active ? ' active' : '') + (it.kind === 'snapshot' ? ' history' : '') + (selected ? ' selected' : '');
      row.dataset.brushKey = key;
      const main = document.createElement('button'); main.type = 'button'; main.className = 'brush-row-main';
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 46; cv.className = 'brush-row-prev';
      scheduleBrushRowPreview(cv, it.snap);
      const name = document.createElement('span'); name.className = 'bp-name'; name.textContent = it.name;
      main.append(cv, name);
      const size = document.createElement('span'); size.className = 'bp-size'; size.textContent = it.snap.size == null ? '' : (Math.round(it.snap.size * 10) / 10).toString();
      const meta = document.createElement('span'); meta.className = 'bp-meta';
      meta.textContent = it.category || (it.kind === 'custom' ? 'Personalizado' : (it.kind === 'snapshot' ? 'Historial' : ''));
      main.append(size, meta);
      const isBasicDefault = it.kind === 'basic' && !it.entry;
      const addBtn = document.createElement('button'); addBtn.type = 'button'; addBtn.className = 'brush-circle brush-row-add' + (isBasicDefault ? ' brush-add-custom' : '');
      addBtn.title = isBasicDefault ? 'Añadir a pincel personalizado' : 'Aplicar pincel';
      addBtn.setAttribute('aria-label', addBtn.title);
      addBtn.innerHTML = '<svg><use href="#i-plus"></use></svg>';
      const editBtn = document.createElement('button'); editBtn.type = 'button'; editBtn.className = 'brush-circle brush-row-open brush-open-adjust'; editBtn.title = 'Desplegar los ajustes del pincel'; editBtn.setAttribute('aria-label', editBtn.title);
      editBtn.innerHTML = '<svg><use href="#i-chevron-right"></use></svg>';
      const apply = () => {
        brushUI.inlineOpen = true;
        if (it.entry) { applyHistoryEntry(it.entry); return; }
        if (it.kind === 'snapshot') { applyOptsSnapshot(Object.assign({}, it.snap), 'snapshot', null, it.name, { keepCustom: false }); renderBrushLibrary(); toast('Pincel del historial: ' + it.name); }
        else applyLibraryBrush(it.kind, it.id);
      };
      addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isBasicDefault) { duplicateBasicToCustom(it.id); return; }
        apply();
      });
      main.addEventListener('click', (e) => { if (brushUI.selectMode) { e.preventDefault(); e.stopPropagation(); toggleBrushSelection(key); return; } apply(); });
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (it.entry) { applyHistoryEntry(it.entry); return; }
        if (!row.classList.contains('active')) apply();
        // El botón › abre el editor completo del pincel (como ibisPaint), no un panel inline.
        setTimeout(() => {
          try {
            if (it.kind === 'custom' && it.id) openBrushEditor(it.id);
            else if (it.kind === 'basic') openBrushEditor(null, it.id);
            else openBrushEditor(null, null);
          } catch (err) {}
        }, 30);
      });
      let folderBtn = null;
      if (!selecting && it.kind === 'custom' && it.id) {
        folderBtn = document.createElement('button');
        folderBtn.type = 'button'; folderBtn.className = 'brush-circle brush-row-folder';
        folderBtn.title = 'Mover a carpeta'; folderBtn.setAttribute('aria-label', 'Mover pincel a carpeta');
        folderBtn.innerHTML = folderBrushSvg(false);
        folderBtn.addEventListener('click', (e) => { e.stopPropagation(); openBrushFolderAssignDialog([key]); });
      }
      // Estrella de Favoritos para TODOS los pinceles (Básico/defecto, Historia y Personalizado)
      const favOn = favoriteBrushSet.has(key);
      const favBtn = document.createElement('button');
      favBtn.type = 'button'; favBtn.className = 'brush-star-btn' + (favOn ? ' active' : '');
      favBtn.dataset.favKey = key;
      favBtn.title = favOn ? 'Quitar de Favoritos' : 'Añadir a Favoritos';
      favBtn.setAttribute('aria-label', favBtn.title);
      favBtn.setAttribute('aria-pressed', favOn ? 'true' : 'false');
      favBtn.innerHTML = '<svg><use href="#i-star"></use></svg>';
      favBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleFavoriteKey(key); });
      let selectBtn = null;
      if (selecting) {
        selectBtn = document.createElement('button');
        selectBtn.type = 'button'; selectBtn.className = 'brush-select-check' + (selected ? ' checked' : '');
        selectBtn.title = selected ? 'Quitar de la selección' : 'Seleccionar pincel';
        selectBtn.setAttribute('aria-label', selectBtn.title);
        selectBtn.setAttribute('aria-pressed', selected ? 'true' : 'false');
        selectBtn.innerHTML = '<svg><use href="#i-check"></use></svg>';
        selectBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleBrushSelection(key); });
        row.append(selectBtn);
      } else {
        row.append(addBtn);
      }
      row.append(main);
      if (folderBtn) row.append(folderBtn);
      row.append(favBtn);
      row.append(editBtn);
      return row;
    };
    if (unifiedFilter) {
      const items = buildUnifiedBrushItems(unifiedFilter, q);
      renderUnifiedList(items, list, makeRow, renderToken, unifiedFilter, q);
      if (renderToken === brushLibRenderToken) { updateBrushPanelChrome(); updateBrushBulkBar(); }
      return;
    }

    if (isCustom) {
      brushUI.category = 'Todos';
      renderBrushFolderBar();
      const folderLabel = brushUI.folder === 'none' ? 'Sin carpeta' : (brushUI.folder !== 'all' ? ((brushFolderById(brushUI.folder) || {}).name || '') : '');
      const section = (title) => { const h = document.createElement('div'); h.className = 'brush-section-title'; h.textContent = title; list.appendChild(h); };
      const isCurrentEntry = (h) => currentBrushRef && ((h.kind === 'custom' && currentBrushRef.kind === 'custom' && h.id === currentBrushRef.id) || (h.kind === 'basic' && currentBrushRef.kind === 'basic' && h.id === currentBrushRef.id) || ((h.name || '') === (currentBrushRef.name || '') && (h.kind === 'snapshot' || h.kind === currentBrushRef.kind)));
      // Historia: 3 filas fijas (con marcadores vacíos si faltan) para que la sección
      // Personalizado no se desplace al seleccionar pinceles personalizados.
      const hist = brushHistory.filter((h) => !isCurrentEntry(h) && (!q || (h.name || '').toLowerCase().includes(q))).slice(0, 3);
      section('Historia');
      hist.forEach((h) => {
        const rowHist = makeRow({ kind: h.kind || 'snapshot', id: h.id || null, name: h.name, snap: h.snap, active: false, entry: h, key: historyBrushKey(h, brushHistory.indexOf(h)) });
        rowHist.classList.add('brush-history-row');
        list.appendChild(rowHist);
      });
      for (let i = hist.length; i < 3; i++) { const ph = document.createElement('div'); ph.className = 'brush-history-placeholder'; list.appendChild(ph); }
      if (brushUI.reorder) {
        section('Personalizado' + (folderLabel ? ' · ' + folderLabel : '') + ' · arrastra para ordenar');
        let items = customBrushes.filter((b) => brushMatchesFolderFilter(b)).map((b) => ({ kind: 'custom', id: b.id, name: b.name, category: b.category || 'Personalizado', snap: b, active: brushUI.selectedCustom === b.id }));
        items = items.filter((it) => !q || it.name.toLowerCase().includes(q));
        if (!items.length) {
          const empty = document.createElement('div'); empty.className = 'brush-empty light'; empty.innerHTML = '<p>No hay pinceles personalizados que ordenar.</p>';
          list.appendChild(empty);
        } else {
          items.forEach((it) => {
            const row = makeRow(it);
            row.classList.add('brush-reorder-row'); row.dataset.customId = it.id;
            const handle = document.createElement('span'); handle.className = 'brush-drag-handle'; handle.title = 'Arrastra para reordenar'; handle.setAttribute('aria-label', 'Arrastra para reordenar');
            handle.innerHTML = '<svg><use href="#i-list"></use></svg>';
            row.appendChild(handle);
            handle.addEventListener('pointerdown', (e) => {
              e.preventDefault(); e.stopPropagation();
              const startY = e.clientY; let moved = false;
              row.classList.add('dragging');
              const els = () => Array.from(list.querySelectorAll('.brush-reorder-row'));
              const onMove = (ev) => {
                if (Math.abs(ev.clientY - startY) > 4) moved = true;
                els().forEach((r) => r.classList.remove('drag-over'));
                const target = els().find((r) => { const b = r.getBoundingClientRect(); return ev.clientY >= b.top && ev.clientY <= b.bottom; });
                if (target && target !== row) target.classList.add('drag-over');
              };
              const onUp = (ev) => {
                window.removeEventListener('pointermove', onMove, true);
                window.removeEventListener('pointerup', onUp, true);
                window.removeEventListener('pointercancel', onUp, true);
                row.classList.remove('dragging');
                const listEls = els(); listEls.forEach((r) => r.classList.remove('drag-over'));
                if (!moved) return;
                const target = listEls.find((r) => { const b = r.getBoundingClientRect(); return ev.clientY >= b.top && ev.clientY <= b.bottom; });
                if (!target || target === row) return;
                const from = customBrushes.findIndex((b) => b.id === it.id);
                const to = customBrushes.findIndex((b) => b.id === target.dataset.customId);
                if (from < 0 || to < 0 || from === to) return;
                const [mv] = customBrushes.splice(from, 1); customBrushes.splice(to, 0, mv);
                persistCustomBrushes(); renderBrushLibrary(); toast('Orden de pinceles actualizado');
              };
              window.addEventListener('pointermove', onMove, true);
              window.addEventListener('pointerup', onUp, true);
              window.addEventListener('pointercancel', onUp, true);
            });
            list.appendChild(row);
          });
        }
      } else {
        section('Personalizado' + (folderLabel ? ' · ' + folderLabel : ''));
        let customs = customBrushes.filter((b) => brushMatchesFolderFilter(b)).map((b) => ({ kind: 'custom', id: b.id, name: b.name, category: b.category || 'Personalizado', snap: b, active: brushUI.selectedCustom === b.id }));
        customs = customs.filter((it) => !q || it.name.toLowerCase().includes(q));
        if (!customs.length) {
          const empty = document.createElement('div'); empty.className = 'brush-empty light';
          const noFolderFilter = brushUI.folder === 'all' && !q;
          const msg = q ? 'Ningún pincel personalizado coincide con la búsqueda.'
            : (brushUI.folder !== 'all' ? 'No hay pinceles en esta carpeta. Usa el botón de carpeta de cada pincel para moverlo aquí.' : 'Aún no tienes pinceles personalizados.');
          empty.innerHTML = `<p>${msg}</p>` + (noFolderFilter ? '<button type="button" class="btn small primary" id="brushEmptyAdd">＋ Crear pincel personalizado</button>' : '');
          list.appendChild(empty); $('brushEmptyAdd')?.addEventListener('click', createCustomBrushFromCurrent);
        } else customs.forEach((it) => list.appendChild(makeRow(it)));
      }
    } else {
      let items = K.BRUSH_PRESETS.map((p) => ({ kind: 'basic', id: p.id, name: p.name, category: p.category || 'Simple', snap: presetToSnap(p), active: K.state.activeBrushPreset === p.id }));
      items = items.filter((it) => (brushUI.category === 'Todos' || it.category === brushUI.category) && (!q || it.name.toLowerCase().includes(q) || it.category.toLowerCase().includes(q)));
      if (!items.length) {
        const empty = document.createElement('div'); empty.className = 'brush-empty light'; empty.innerHTML = '<p>Ningún pincel coincide con la búsqueda o la categoría.</p>';
        list.appendChild(empty);
      } else {
        // Carga progresiva al scrollear (sin botón «Mostrar más»): los pinceles se
        // van añadiendo por lotes a medida que la lista llega al final.
        const BATCH = 12; let shown = 0, finished = false, loading = false;
        const sentinel = document.createElement('div'); sentinel.className = 'brush-scroll-sentinel'; sentinel.setAttribute('aria-hidden', 'true');
        let observer = null, resizeHandler = null;
        const cleanup = () => {
          list.removeEventListener('scroll', onScroll);
          if (resizeHandler) window.removeEventListener('resize', resizeHandler);
          if (observer) { try { observer.disconnect(); } catch (e) {} observer = null; }
          brushLibScrollCleanup = null;
        };
        const appendBatch = () => {
          if (renderToken !== brushLibRenderToken || finished || loading) return;
          loading = true;
          const end = Math.min(items.length, shown + BATCH);
          const frag = document.createDocumentFragment();
          for (let i = shown; i < end; i++) frag.appendChild(makeRow(items[i]));
          shown = end;
          if (sentinel.parentNode) list.insertBefore(frag, sentinel); else { list.appendChild(frag); list.appendChild(sentinel); }
          if (shown >= items.length) {
            finished = true;
            sentinel.remove();
            cleanup();
          }
          updateBrushPanelChrome({ previewOnly: true });
          loading = false;
          if (!finished) requestAnimationFrame(() => {
            if (renderToken !== brushLibRenderToken) return;
            // Solo rellenar automáticamente si la lista está visible y aún no llena el alto
            if (list.clientHeight > 0 && list.scrollHeight <= list.clientHeight + 60) appendBatch();
          });
        };
        const onScroll = () => {
          if (renderToken !== brushLibRenderToken || finished) return;
          if (list.scrollTop + list.clientHeight >= list.scrollHeight - 220) appendBatch();
        };
        appendBatch();
        if (!finished) {
          list.addEventListener('scroll', onScroll, { passive: true });
          resizeHandler = () => { if (!finished && list.scrollTop + list.clientHeight >= list.scrollHeight - 220) appendBatch(); };
          window.addEventListener('resize', resizeHandler);
          brushLibScrollCleanup = cleanup;
          if (typeof IntersectionObserver === 'function') {
            observer = new IntersectionObserver((entries) => { if (entries.some((en) => en.isIntersecting) && !finished) appendBatch(); }, { root: list, rootMargin: '260px 0px' });
            observer.observe(sentinel);
          }
        }
      }
    }
    if (renderToken === brushLibRenderToken) { updateBrushPanelChrome(); updateBrushBulkBar(); }
  }

  // Dibuja la tarjeta de vista previa grande del panel de pincel (una sola vez por frame)
  function drawBrushPanelPreviewNow() {
    const cv = $('brushPanelPreview'); if (!cv) return;
    if (!($('sidebarPanel') && $('sidebarPanel').classList.contains('open'))) return;
    let snap, name = 'Pincel actual';
    const preset = K.BRUSH_PRESETS.find((p) => p.id === K.state.activeBrushPreset);
    const custom = customBrushes.find((b) => b.id === brushUI.selectedCustom);
    const live = Object.assign({}, DYN_DEFAULTS, K.currentBrushOptions());
    const ref = currentBrushRef;
    if (ref && ref.kind === 'custom') { const cb = customBrushes.find((b) => b.id === ref.id); snap = cb || live; name = (cb && cb.name) || ref.name || 'Pincel personalizado'; }
    else if (ref && ref.kind === 'basic') { snap = live; name = ref.name || (preset && preset.name) || 'Pincel'; }
    else if (preset) { snap = live; name = preset.name; }
    else if (custom && brushUI.tab === 'custom') { snap = custom; name = custom.name; }
    else { snap = snapshotOpts(K.currentBrushOptions()); name = (ref && ref.name) || (K.currentBrushOptions().type === 'borrador' ? 'Borrador' : 'Pluma (Fuerte)'); }
    // Tamaño fijo de respaldo: evita getBoundingClientRect (layout forzado) al abrir el panel.
    if (cv.width !== 560 || cv.height !== 280) { cv.width = 560; cv.height = 280; }
    brushPreview(cv, snap, 'checker');
    if ($('brushPanelPreviewName')) $('brushPanelPreviewName').textContent = name;
  }
  function scheduleBrushPanelPreview() {
    if (brushPanelPreviewRaf || brushPanelPreviewTimer) return;
    brushPanelPreviewRaf = requestAnimationFrame(() => {
      brushPanelPreviewRaf = 0;
      brushPanelPreviewTimer = setTimeout(() => {
        brushPanelPreviewTimer = 0;
        try { drawBrushPanelPreviewNow(); } catch (e) {}
      }, 0);
    });
  }
  let inlineChromeRaf = 0, inlineChromeTimer = 0;
  function updateBrushPanelChrome(opts) {
    const lib = $('brushLib'); if (!lib) return;
    const previewOnly = !!(opts && opts.previewOnly);
    const total = K.BRUSH_PRESETS.length + customBrushes.length;
    const title = $('toolPanelTitle');
    const base = K.state.tool === 'eraser' ? 'Borrador' : 'Pincel';
    const wanted = `${base} (${total})`;
    if (title && title.textContent !== wanted) title.textContent = wanted;
    lib.classList.toggle('is-custom', brushUI.tab === 'custom');
    lib.classList.toggle('is-reordering', brushUI.tab === 'custom' && brushUI.reorder);
    // Vista previa grande del panel (diferida a un frame y omitida si el panel está cerrado)
    const sb = $('sidebarPanel');
    if (sb && sb.classList.contains('open')) scheduleBrushPanelPreview();
    // La fila de herramientas (Nuevo / Editar / Eliminar) se muestra; Eliminar solo aplica a personalizados
    const tools = lib.querySelector('.brush-tools-row') || document.querySelector('.brush-tools-row');
    if (tools) tools.style.removeProperty('display');
    const editToolBtn = $('brushEditBtn');
    if (editToolBtn) editToolBtn.textContent = brushUI.selectMode ? 'Hecho' : 'Editar';
    if (!previewOnly) {
      // Los ajustes inline (muchos controles + curvas) se construyen después de
      // pintar el panel para que abrirlo sea inmediato.
      if (inlineChromeRaf) { try { cancelAnimationFrame(inlineChromeRaf); } catch (e) {} }
      inlineChromeRaf = requestAnimationFrame(() => {
        inlineChromeRaf = 0;
        inlineChromeTimer = setTimeout(() => {
          inlineChromeTimer = 0;
          const sbEl = $('sidebarPanel');
          if (!sbEl || !sbEl.classList.contains('open')) return;
          try { renderBrushInlineSettings(); } catch (e) {}
          try { updateBrushBulkBar(); } catch (e) {}
        }, 0);
      });
    }
  }

  function populateBrushCats() {
    const catsEl = $('brushCategoryTabs');
    if (!catsEl) return;
    const sel = document.createElement('select');
  }

  // opts.light: solo actualiza números de la barra (se usa en cada krea:render mientras se dibuja)
  function syncBrushBar(opts) {
    const light = !!(opts && opts.light);
    const optsB = K.currentBrushOptions();
    const bounds = K.brushSizeBounds ? K.brushSizeBounds(optsB) : { mn: 0.3, mx: 220 };
    optsB.size = clamp(optsB.size, bounds.mn, bounds.mx);
    if ($('brushBarSize')) {
      const bs = $('brushBarSize'); bs.min = String(bounds.mn); bs.max = String(bounds.mx); bs.value = optsB.size;
      if ($('brushBarSizeVal')) $('brushBarSizeVal').textContent = (Math.round(optsB.size * 10) / 10).toFixed(1) + 'px';
      bs.style.setProperty('--fill', clamp((optsB.size - bounds.mn) / Math.max(1, bounds.mx - bounds.mn) * 100, 0, 100) + '%');
    }
    if ($('brushBarOpacity')) { const op = Math.round(optsB.opacity * 100); $('brushBarOpacity').value = op; $('brushBarOpacityVal').textContent = op + '%'; $('brushBarOpacity').style.setProperty('--fill', op + '%'); }
    if (light) return; // sin reconstruir el panel ni redibujar vistas previas
    // Solo se actualiza la vista previa (nunca se reconstruye el panel de ajustes: así el scroll no salta)
    if (typeof updateBrushPanelChrome === 'function') updateBrushPanelChrome({ previewOnly: true });
  }
  function changeBrushBar(field, delta) {
    if (K.state.tool !== 'brush' && K.state.tool !== 'eraser') return;
    const opts = K.currentBrushOptions();
    if (field === 'size') opts.size = K.clampBrushSize ? K.clampBrushSize(opts, opts.size + delta) : clamp(opts.size + delta, 0.3, 220);
    else opts.opacity = clamp(opts.opacity + delta / 100, 0.01, 1);
    K.syncToolSliders(); syncBrushBar(); persistBrushStateSoon();
  }

  function injectBrushLibrary() {
    const panel = document.querySelector('#panelSettings .brush-window'); if (!panel || $('brushLib')) return;
    const head = panel.querySelector('.panel-head');
    const oldHead = panel.querySelector('.brush-presets-head');
    if (oldHead) oldHead.style.display = 'none';
    if (K.el.brushPresetList) K.el.brushPresetList.style.display = 'none';
    head.insertAdjacentHTML('afterend', `
      <div id="brushLib" class="brush-lib">
        <div class="brush-lib-top">
          <div class="sheet-tabs brush-tabs" role="tablist">
            <button type="button" class="sheet-tab active" data-brush-tab="basic" role="tab">Básico</button>
            <button type="button" class="sheet-tab" data-brush-tab="custom" role="tab">Personalizado</button>
            <button type="button" class="sheet-tab" data-brush-tab="online" role="tab">En línea</button>
          </div>
          <button type="button" class="brush-edit-main" id="brushEditBtn" title="Editar pincel seleccionado">Editar</button>
        </div>
        <div class="brush-tools-row">
          <button type="button" class="brush-tool-btn" id="brushHistoryBtn">Historia</button>
          <button type="button" class="brush-tool-btn" id="brushDeleteBtn">Borrar</button>
          <button type="button" class="brush-tool-btn" id="brushAddBtn" title="Nuevo pincel personalizado"><svg><use href="#i-plus"></use></svg><span>Nuevo</span></button>
          <button type="button" class="brush-tool-btn" id="brushMoreBtn" title="Importar o exportar pinceles">›</button>
          <div id="brushMoreMenu" class="brush-more-menu hidden">
            <button type="button" class="back-item" id="brushQrImportBtn" role="menuitem"><svg><use href="#i-arrow-up"></use></svg><span>Importar código QR del pincel</span></button>
            <button type="button" class="back-item" id="brushQrExportBtn" role="menuitem"><svg><use href="#i-arrow-down"></use></svg><span>Exportar código QR del pincel</span></button>
          </div>
        </div>
        <label class="brush-search"><svg><use href="#i-search"></use></svg><input id="brushSearch" type="search" placeholder="Buscar pincel por nombre o categoría…" autocomplete="off"></label>
        <div id="brushCategoryTabs" class="brush-cats"></div>
        <div id="brushLibList" class="brush-lib-list"></div>
        <div id="brushHistoryList" class="brush-lib-list hidden"></div>
        <div class="brush-lib-bar">
          <div class="brush-bar-field"><span>Grosor</span><button type="button" data-bar="size" data-delta="-2">−</button><input id="brushBarSize" type="range" min="0.3" max="220" step="0.1" value="24"><button type="button" data-bar="size" data-delta="2">+</button><output id="brushBarSizeVal">24 px</output></div>
          <div class="brush-bar-field"><span>Opacidad</span><button type="button" data-bar="opacity" data-delta="-5">−</button><input id="brushBarOpacity" type="range" min="1" max="100" value="100"><button type="button" data-bar="opacity" data-delta="5">+</button><output id="brushBarOpacityVal">100%</output></div>
        </div>
        <input type="file" id="brushImportFile" accept=".json,application/json" hidden>
      </div>`);
    // Estructura de la referencia: vista previa grande, pestañas + búsqueda, categorías laterales, lista y barra fija
    const libEl = $('brushLib');
    libEl.insertAdjacentHTML('afterbegin', `<div class="brush-preview-card" id="brushPreviewCard"><canvas id="brushPanelPreview" width="640" height="150"></canvas><span class="brush-preview-lock" title="Pincel activo"><svg><use href="#i-lock"></use></svg></span><span class="brush-preview-name" id="brushPanelPreviewName">Pincel</span></div>`);
    const mainWrap = document.createElement('div'); mainWrap.className = 'brush-main';
    const catsEl = $('brushCategoryTabs'), listEl = $('brushLibList'), histEl = $('brushHistoryList');
    libEl.insertBefore(mainWrap, catsEl);
    mainWrap.append(catsEl, listEl, histEl);
    mainWrap.insertAdjacentHTML('afterbegin', `
      <div id="brushBulkBar" class="brush-bulk-bar hidden" role="region" aria-label="Acciones de selección múltiple">
        <span id="brushBulkCount" class="bb-count">0 seleccionados</span>
        <button type="button" class="bb-btn bb-all" id="brushBulkAll">Todos</button>
        <button type="button" class="bb-btn" id="brushBulkFav" title="Marcar como favoritos"><svg><use href="#i-star"></use></svg><span>Favorito</span></button>
        <button type="button" class="bb-btn" id="brushBulkUnfav" title="Quitar de favoritos"><svg><use href="#i-star"></use></svg><span>Quitar fav.</span></button>
        <button type="button" class="bb-btn" id="brushBulkMove" title="Mover a carpeta"><svg><use href="#i-folder-brush"></use></svg><span>Mover</span></button>
        <button type="button" class="bb-btn" id="brushBulkUnassign" title="Quitar de carpeta"><span>Quitar carpeta</span></button>
      </div>
      <div id="brushFolderWrap" class="brush-folder-wrap">
        <button type="button" id="brushFolderToggle" class="brush-folder-toggle" aria-expanded="false" aria-controls="brushFolderList">
          <span class="brush-folder-ico"><svg><use href="#i-folder-brush"></use></svg></span>
          <span class="brush-folder-toggle-label">Carpetas de pinceles</span>
          <span id="brushFolderCount" class="brush-folder-count">0</span>
          <svg class="brush-folder-chevron"><use href="#i-chevron-right"></use></svg>
        </button>
        <div id="brushFolderList" class="brush-folder-list" hidden></div>
      </div>`);
    ensureBrushFolderDialog();
    // Mover Editar a la fila de acciones y reorganizar
    const toolsRow = libEl.querySelector('.brush-tools-row');
    const editBtn = $('brushEditBtn'); if (toolsRow && editBtn) toolsRow.appendChild(editBtn);
    if ($('brushHistoryBtn')) $('brushHistoryBtn').style.display = 'none';
    // El menú ⋮ de la cabecera queda simplificado a las dos acciones de código QR (como ibisPaint)
    // Menú ⋮ de la cabecera del panel (siempre visible, como en la referencia)
    const bwHead = panel.querySelector('.panel-head');
    if (bwHead && !$('brushHeaderMoreBtn')) {
      bwHead.insertAdjacentHTML('beforeend', '<button type="button" class="brush-header-more" id="brushHeaderMoreBtn" title="Más opciones de pinceles" aria-label="Más opciones de pinceles"><svg><use href="#i-more"></use></svg></button>');
      $('brushHeaderMoreBtn').addEventListener('click', (e) => {
        e.stopPropagation(); const m = $('brushMoreMenu'); if (!m) return;
        m.classList.toggle('hidden'); $('brushHeaderMoreBtn').classList.toggle('active', !m.classList.contains('hidden'));
      });
    }
    if ($('brushMoreMenu')) libEl.appendChild($('brushMoreMenu'));
    // Botón de búsqueda circular: se expande al pulsarlo
    const searchLabel = libEl.querySelector('.brush-search');
    if (searchLabel) {
      const libTop = libEl.querySelector('.brush-lib-top'); if (libTop) libTop.appendChild(searchLabel);
      searchLabel.insertAdjacentHTML('beforeend', '<span class="brush-search-trigger" aria-hidden="true"><svg><use href="#i-search"></use></svg></span>');
      searchLabel.addEventListener('click', (e) => { if (!libEl.classList.contains('searching') || e.target === searchLabel) { libEl.classList.add('searching'); $('brushSearch')?.focus(); } });
      $('brushSearch')?.addEventListener('blur', () => { if (!($('brushSearch').value || '').trim()) libEl.classList.remove('searching'); });
      $('brushSearch')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
    }
    // Columnas para la vista de tableta/PC (en móvil se comportan como display:contents)
    const leftCol = document.createElement('div'); leftCol.className = 'brush-col brush-col-left';
    const rightCol = document.createElement('div'); rightCol.className = 'brush-col brush-col-right';
    const libTopEl = libEl.querySelector('.brush-lib-top');
    const previewCardEl = libEl.querySelector('.brush-preview-card');
    const barEl = libEl.querySelector('.brush-lib-bar');
    if (libTopEl) leftCol.appendChild(libTopEl);
    if (toolsRow) leftCol.appendChild(toolsRow);
    leftCol.appendChild(mainWrap);
    if (previewCardEl) rightCol.appendChild(previewCardEl);
    if (barEl) rightCol.appendChild(barEl);
    const inlinePanel = document.createElement('div'); inlinePanel.id = 'brushInlinePanel'; inlinePanel.className = 'brush-inline-panel';
    rightCol.appendChild(inlinePanel);
    const anchorEl = $('brushMoreMenu') || $('brushImportFile');
    libEl.insertBefore(leftCol, anchorEl || null);
    libEl.insertBefore(rightCol, anchorEl || null);
    if (typeof ResizeObserver === 'function' && previewCardEl) {
      let roRaf = 0;
      const refreshPreviewChrome = () => {
        if (roRaf) return;
        roRaf = requestAnimationFrame(() => {
          roRaf = 0;
          try { scheduleBrushPanelPreview(); } catch (e) {}
        });
      };
      const ro = new ResizeObserver(refreshPreviewChrome);
      ro.observe(previewCardEl);
      try {
        const sbEl = $('sidebarPanel');
        if (sbEl) new MutationObserver(() => { if (sbEl.classList.contains('open')) { setTimeout(refreshPreviewChrome, 60); setTimeout(refreshPreviewChrome, 320); } }).observe(sbEl, { attributes: true, attributeFilter: ['class'] });
      } catch (e) {}
    }
    $('brushLib').addEventListener('click', (e) => {
      const tab = e.target.closest('[data-brush-tab]'); if (!tab) return;
      brushUI.tab = tab.dataset.brushTab; brushUI.category = 'Todos'; brushUI.history = false; brushUI.reorder = false;
      brushUI.selectMode = false; brushUI.selectedKeys.clear(); brushUI.folder = 'all';
      brushUI.inlineOpen = true;
      renderBrushLibrary();
    });
    $('brushFolderToggle')?.addEventListener('click', () => { brushUI.foldersOpen = !brushUI.foldersOpen; renderBrushLibrary(); });
    // Acciones en lote del modo «Editar» (selección múltiple)
    $('brushBulkAll')?.addEventListener('click', () => {
      const keys = visibleBrushKeys();
      const allSel = keys.length > 0 && keys.every((k) => brushUI.selectedKeys.has(k));
      brushUI.selectedKeys.clear();
      if (!allSel) keys.forEach((k) => brushUI.selectedKeys.add(k));
      renderBrushLibrary();
    });
    $('brushBulkFav')?.addEventListener('click', () => {
      const keys = Array.from(brushUI.selectedKeys); if (!keys.length) { toast('Selecciona al menos un pincel'); return; }
      setFavoriteKeys(keys, true);
      if (brushUI.folder === 'favorites') { /* siguen visibles */ }
      renderBrushLibrary(); toast(keys.length + ' pincel' + (keys.length === 1 ? '' : 'es') + ' marcado' + (keys.length === 1 ? '' : 's') + ' como favorito' + (keys.length === 1 ? '' : 's'));
    });
    $('brushBulkUnfav')?.addEventListener('click', () => {
      const keys = Array.from(brushUI.selectedKeys); if (!keys.length) { toast('Selecciona al menos un pincel'); return; }
      setFavoriteKeys(keys, false);
      if (brushUI.folder === 'favorites') brushUI.selectedKeys.clear();
      renderBrushLibrary(); toast(keys.length + ' pincel' + (keys.length === 1 ? '' : 'es') + ' quitado' + (keys.length === 1 ? '' : 's') + ' de favoritos');
    });
    $('brushBulkMove')?.addEventListener('click', () => {
      const keys = Array.from(brushUI.selectedKeys); if (!keys.length) { toast('Selecciona al menos un pincel'); return; }
      openBrushFolderAssignDialog(keys);
    });
    $('brushBulkUnassign')?.addEventListener('click', () => {
      const keys = Array.from(brushUI.selectedKeys); if (!keys.length) { toast('Selecciona al menos un pincel'); return; }
      setBrushesFolder(keys, '', true);
      if (isUnifiedBrushFilter()) brushUI.selectedKeys.clear();
      renderBrushLibrary(); toast(keys.length + ' pincel' + (keys.length === 1 ? '' : 'es') + ' quitado' + (keys.length === 1 ? '' : 's') + ' de su carpeta');
    });
    // Menú de ajuste del pincel en la columna derecha (#3)
    inlinePanel.addEventListener('click', (e) => {
      const catBtn = e.target.closest('[data-bip-cat]');
      if (catBtn) {
        // Construye solo la categoría seleccionada (el resto no existe en el DOM).
        brushUI.inlineCat = catBtn.dataset.bipCat;
        renderBrushInlineSettings();
        const body = inlinePanel.querySelector('.bip-body'); if (body) body.scrollTop = 0;
        return;
      }
      const stepBtn = e.target.closest('[data-bip-step]');
      if (stepBtn) {
        const key = stepBtn.dataset.bipTarget, dir = +stepBtn.dataset.bipStep || 0;
        const inp = inlinePanel.querySelector(`input[type="range"][data-bip="${key}"]`);
        if (inp) {
          const step = parseFloat(inp.step) || 1, mn = parseFloat(inp.min), mx = parseFloat(inp.max);
          const rawNow = key === 'hardness' ? Math.round(parseFloat(inp.value)) : parseFloat(inp.value);
          const next = clamp(rawNow + dir * step, mn, mx);
          inp.value = String(next);
          applyInlineBrushValue(key, next, true);
        }
        return;
      }
      if (e.target.closest('#brushInlineToggle')) {
        brushUI.inlineOpen = !(brushUI.inlineOpen !== false);
        renderBrushInlineSettings();
        return;
      }
      if (e.target.closest('#brushInlineFullEdit')) {
        if (currentBrushRef && currentBrushRef.kind === 'custom' && currentBrushRef.id) openBrushEditor(currentBrushRef.id);
        else if (K.state.activeBrushPreset) openBrushEditor(null, K.state.activeBrushPreset);
        else openBrushEditor(null, null);
        return;
      }
      if (e.target.closest('#brushInlineSaveCustom')) { saveCurrentAsCustomBrush(); return; }
    });
    inlinePanel.addEventListener('input', (e) => {
      const t = e.target; const key = t.dataset && t.dataset.bip; if (!key) return;
      if (t.type === 'checkbox' || t.tagName === 'SELECT') return;
      applyInlineBrushValue(key, t.value, false);
    });
    inlinePanel.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset && t.dataset.curveToggle) {
        setInlineBrushCurve(t.dataset.curveToggle, t.checked ? linearCurve() : null);
        return;
      }
      const key = t.dataset && t.dataset.bip; if (!key) return;
      if (t.type === 'checkbox') applyInlineBrushValue(key, t.checked, true);
      else if (t.tagName === 'SELECT') applyInlineBrushValue(key, t.value, true);
      else if (t.type === 'range') applyInlineBrushValue(key, t.value, true);
    });
    $('brushSearch').addEventListener('input', (e) => { brushUI.query = e.target.value || ''; renderBrushLibrary(); });
    $('brushHistoryBtn').addEventListener('click', () => { brushUI.history = !brushUI.history; renderBrushLibrary(); });
    $('brushAddBtn').addEventListener('click', createCustomBrushFromCurrent);
    $('brushEditBtn').addEventListener('click', () => {
      // «Editar» activa la selección múltiple (mover/quitar de carpeta, favoritos en lote).
      // En «Personalizado» sin filtro también permite arrastrar para reordenar.
      brushUI.selectMode = !brushUI.selectMode;
      brushUI.selectedKeys.clear();
      brushUI.reorder = brushUI.selectMode && brushUI.tab === 'custom' && !isUnifiedBrushFilter();
      renderBrushLibrary();
      toast(brushUI.selectMode ? 'Selecciona pinceles: mueve a carpeta o marca favoritos en lote' : 'Selección múltiple cerrada');
    });
    $('brushDeleteBtn').addEventListener('click', () => {
      const id = brushUI.selectedCustom;
      if (brushUI.tab !== 'custom' || !id) { toast('Selecciona un pincel personalizado para eliminarlo'); return; }
      deleteCustomBrush(id);
    });
    $('brushMoreBtn').addEventListener('click', (e) => { e.stopPropagation(); $('brushMoreMenu').classList.toggle('hidden'); });
    document.addEventListener('click', (e) => {
      if (e.target.closest('#brushMoreMenu,#brushMoreBtn,#brushHeaderMoreBtn')) return;
      const bm = $('brushMoreMenu'); if (bm && !bm.classList.contains('hidden')) bm.classList.add('hidden');
      const bh = $('brushHeaderMoreBtn'); if (bh && bh.classList.contains('active')) bh.classList.remove('active');
    });
    // Los botones de archivo JSON viven en Ajustes del editor de pincel (initBrushEditor)
    $('brushImportFile').addEventListener('change', async () => {
      const f = $('brushImportFile').files && $('brushImportFile').files[0]; $('brushImportFile').value = '';
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const arr = Array.isArray(data) ? data : (Array.isArray(data.brushes) ? data.brushes : []);
        let added = 0;
        arr.forEach((b) => {
          if (!b || typeof b !== 'object') return;
          const clean = Object.assign({}, DYN_DEFAULTS, { size: 20, opacity: 1, hardness: 0.8, stabilizer: 20, fadeInPct: 0, fadeOutPct: 0 }, b);
          clean.id = K.uid(); clean.name = String(b.name || 'Pincel importado').slice(0, 40);
          customBrushes.push(clean); added++;
        });
        if (!added) throw new Error('vacío');
        persistCustomBrushes(); brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false; renderBrushLibrary();
        toast(`${added} pincel${added === 1 ? '' : 'es'} importado${added === 1 ? '' : 's'}`);
      } catch (err) { toast('Archivo de pinceles no válido'); }
    });
    // Diálogos claros de confirmación de ibisPaint (añadir / borrar pincel personalizado)
    if ($('customBrushAddedDialog') && !$('customBrushAddedDialog').dataset.bound) {
      const dlgA = $('customBrushAddedDialog'); dlgA.dataset.bound = '1';
      const finishPendingAdd = () => { const id = brushUI.pendingAddId; brushUI.pendingAddId = null; if (id) finishAddCustomBrush(id); };
      $('customBrushAddedOk')?.addEventListener('click', () => { dlgA.close(); });
      dlgA.addEventListener('close', finishPendingAdd);
      const dlgD = $('customBrushDeleteDialog');
      if (dlgD) {
        dlgD.dataset.bound = '1';
        $('customBrushDeleteCancel')?.addEventListener('click', () => { brushUI.pendingDeleteId = null; dlgD.close(); });
        $('customBrushDeleteOk')?.addEventListener('click', () => { const id = brushUI.pendingDeleteId; brushUI.pendingDeleteId = null; dlgD.close(); if (id) deleteCustomBrushNow(id); });
        dlgD.addEventListener('close', () => { brushUI.pendingDeleteId = null; });
      }
    }
    $('brushLib').addEventListener('click', (e) => {
      const b = e.target.closest('[data-bar]'); if (b) changeBrushBar(b.dataset.bar, +b.dataset.delta);
    });
    $('brushBarSize').addEventListener('input', (e) => { if (K.state.tool === 'brush' || K.state.tool === 'eraser') { const o = K.currentBrushOptions(); o.size = K.clampBrushSize ? K.clampBrushSize(o, +e.target.value) : +e.target.value; K.syncToolSliders(); syncBrushBar(); } });
    $('brushBarOpacity').addEventListener('input', (e) => { if (K.state.tool === 'brush' || K.state.tool === 'eraser') { K.currentBrushOptions().opacity = +e.target.value / 100; K.syncToolSliders(); syncBrushBar(); } });
    ['optSize', 'optOpacity', 'qSize', 'qOpacity'].forEach((id) => $(id)?.addEventListener('input', () => syncBrushBar()));
    // Mientras se dibuja solo se refrescan los números (no se reconstruye nada)
    document.addEventListener('krea:render', () => { if ($('sidebarPanel')?.classList.contains('open')) syncBrushBar({ light: true }); });
    // Al abrir el panel Pincel se redibuja su vista previa (antes no se dibujaba con el panel cerrado)
    document.addEventListener('krea:panelopen', (e) => {
      if (!e.detail || e.detail.tab !== 'settings') return;
      if (brushLibNeedsRender) { try { renderBrushLibrary(); } catch (err) {} }
      scheduleBrushPanelPreview();
    });
    document.addEventListener('krea:panelclose', cancelBrushPreviews);
    // Historial: registrar también los cambios de opciones realizados desde el panel

    syncBrushBar();
    try { renderBrushInlineSettings(); } catch (err) {}
    brushLibNeedsRender = true; // la lista se renderiza al abrir el panel
  }

  function uniqueCustomBrushName(base) {
    let name = base, n = 2;
    const used = new Set(customBrushes.map((b) => String(b.name || '').toLowerCase()));
    while (used.has(name.toLowerCase())) name = `${base} ${n++}`;
    return name;
  }
  function scrollBrushPanelToActive() {
    setTimeout(() => {
      try {
        const row = document.querySelector('#brushLibList .brush-row.active');
        if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
        const p = $('brushInlinePanel'); if (p && p.scrollIntoView) p.scrollIntoView({ block: 'nearest' });
      } catch (e) {}
    }, 40);
  }
  // «+» en un pincel por defecto: añade una copia a Personalizado y muestra la
  // confirmación de ibisPaint («Pincel personalizado añadido.» → Aceptar).
  function finishAddCustomBrush(id) {
    const brush = customBrushes.find((b) => b.id === id); if (!brush) return;
    brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false; brushUI.selectedCustom = id; brushUI.inlineOpen = true;
    applyOptsSnapshot(brush, 'custom', id, brush.name);
    brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false; brushUI.selectedCustom = id; brushUI.inlineOpen = true;
    renderBrushLibrary();
    scrollBrushPanelToActive();
  }
  function duplicateBasicToCustom(presetId) {
    const p = K.BRUSH_PRESETS.find((x) => x.id === presetId); if (!p) return null;
    const base = Object.assign({}, DYN_DEFAULTS, presetToSnap(p));
    const id = K.uid();
    const name = uniqueCustomBrushName((p.name || 'Pincel') + ' personalizado');
    const brush = Object.assign({}, base, { id, name, category: 'Personalizado', builtin: false });
    customBrushes.push(brush); persistCustomBrushes();
    const dlg = $('customBrushAddedDialog');
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      brushUI.pendingAddId = id;
      try { dlg.showModal(); return brush; } catch (e) {}
    }
    finishAddCustomBrush(id);
    return brush;
  }
  function saveCurrentAsCustomBrush() {
    const snap = Object.assign({}, DYN_DEFAULTS, snapshotOpts(K.currentBrushOptions()));
    const id = K.uid();
    const rawName = currentBrushRef && currentBrushRef.name ? currentBrushRef.name.replace(/ personalizado$/i, '') : 'Pincel';
    const name = uniqueCustomBrushName(rawName + ' personalizado');
    const brush = Object.assign({}, snap, { id, name, category: 'Personalizado', builtin: false });
    customBrushes.push(brush); persistCustomBrushes();
    brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false; brushUI.selectedCustom = id; brushUI.inlineOpen = true;
    applyOptsSnapshot(brush, 'custom', id, name);
    brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false; brushUI.selectedCustom = id; brushUI.inlineOpen = true;
    renderBrushLibrary();
    scrollBrushPanelToActive();
    toast(`Guardado en Personalizado: ${name}`);
    return brush;
  }
  const INLINE_PCT_KEYS = new Set([
    'sizeStart','sizeEnd','opacityStart','opacityEnd','startDuration','fadeInPct','fadeOutPct',
    'blurDegree','blurStart','blurMiddle','blurEnd','jitterBlur','roundness','spacing','dot',
    'jitterPosition','jitterSize','jitterOpacity','jitterSpacing','jitterAngle','scatter','jitterHue','jitterBrightness',
    'colorMix','wetness','dragging','shadowSize','shadowDistance','thicknessToSpeed','opacityToSpeed','speedBlur',
    'pressureBlur','pressureMin','pressureOpacityMin','tiltStrength','stabilizer','flow','patternOpacity'
  ]);
  const INLINE_DEG_KEYS = new Set(['angle', 'shadowAngle']);
  const INLINE_NUM_BOUNDS = {
    sizeStart:[0,200], sizeEnd:[0,200], opacityStart:[0,100], opacityEnd:[0,100], startDuration:[0,90],
    fadeInPct:[0,100], fadeOutPct:[0,100], blurDegree:[0,100], blurStart:[0,100], blurMiddle:[0,100], blurEnd:[0,100], jitterBlur:[0,100],
    hardness:[0,1], angle:[-180,180], roundness:[15,100], spacing:[1,100], dot:[0,100],
    jitterPosition:[0,100], jitterSize:[0,100], jitterOpacity:[0,100], jitterSpacing:[0,100], jitterAngle:[0,100], scatter:[0,100], jitterHue:[0,100], jitterBrightness:[0,100],
    colorMix:[0,100], wetness:[0,100], dragging:[0,100], shadowSize:[0,200], shadowDistance:[0,100], shadowAngle:[-180,180],
    thicknessToSpeed:[-100,100], opacityToSpeed:[-100,100], speedBlur:[-100,100], pressureBlur:[-100,100],
    pressureMin:[0,100], pressureOpacityMin:[0,100], tiltStrength:[0,140], stabilizer:[0,100], flow:[5,100], spacingStab:[0,100],
    minSize:[0.3,220], maxSize:[0.3,220], patternOpacity:[5,100], textureOpacity:[0,100]
  };
  const BRUSH_CURVE_KEYS = ['pressureSizeCurve', 'pressureOpacityCurve', 'speedThicknessCurve', 'speedOpacityCurve', 'tiltCurve'];
  const linearCurve = () => [0, 0.25, 0.5, 0.75, 1];
  function normalizeBrushCurve(arr) {
    if (!Array.isArray(arr) || arr.length !== 5) return null;
    return arr.map((v) => Math.round(clamp(+v || 0, 0, 1) * 1000) / 1000);
  }
  function drawBipCurveCanvas(cv, pts) {
    if (!cv) return;
    const ctx = cv.getContext('2d'); const w = cv.width, h = cv.height;
    const pad = 12;
    const on = Array.isArray(pts) && pts.length === 5;
    const P = on ? pts : linearCurve();
    ctx.clearRect(0, 0, w, h);
    // Marco del gráfico (como las curvas grandes de ibisPaint)
    ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = 1.4;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const x = pad + (w - pad * 2) * i / 4, y = pad + (h - pad * 2) * i / 4;
      ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, h - pad); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - pad, y); ctx.stroke();
    }
    const xy = (v, i) => [pad + (w - pad * 2) * i / 4, pad + (h - pad * 2) * (1 - clamp(v, 0, 1))];
    ctx.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,.6)'; ctx.lineWidth = on ? 2.4 : 1.8; ctx.lineJoin = 'round'; ctx.beginPath();
    P.forEach((v, i) => { const [x, y] = xy(v, i); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();
    if (on) {
      P.forEach((v, i) => { const [x, y] = xy(v, i); ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1; ctx.stroke(); });
    } else {
      const [x, y] = xy(0, 0); ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
    }
  }
  function drawAllBipCurves(panel) {
    if (!panel) return;
    const o = Object.assign({}, DYN_DEFAULTS, K.currentBrushOptions());
    panel.querySelectorAll('canvas[data-curve-canvas]').forEach((cv) => { drawBipCurveCanvas(cv, o[cv.dataset.curveCanvas]); });
  }
  function setInlineBrushCurve(key, pts) {
    const o = K.currentBrushOptions(); if (!o) return;
    const norm = pts == null ? null : normalizeBrushCurve(pts);
    o[key] = norm;
    if (currentBrushRef && currentBrushRef.snap) currentBrushRef.snap[key] = norm;
    if (currentBrushRef && currentBrushRef.kind === 'custom' && currentBrushRef.id) {
      const cb = customBrushes.find((b) => b.id === currentBrushRef.id);
      if (cb) { cb[key] = norm; persistCustomBrushes(); }
    }
    const cv = document.querySelector(`#brushInlinePanel canvas[data-curve-canvas="${key}"]`);
    if (cv) drawBipCurveCanvas(cv, norm);
    const box = document.querySelector(`#brushInlinePanel [data-curve-box="${key}"]`);
    if (box) box.classList.toggle('on', !!norm);
    const cb = document.querySelector(`#brushInlinePanel [data-curve-toggle="${key}"]`);
    if (cb) cb.checked = !!norm;
    persistBrushStateSoon();
    try { updateBrushPanelChrome({ previewOnly: true }); } catch (e) {}
  }
  // Curva grande e interactiva (5 puntos) con interruptor de ajuste, como ibisPaint.
  function bindBipCurveCanvas(cv) {
    if (!cv || cv.dataset.curveBound) return;
    cv.dataset.curveBound = '1';
    const key = cv.dataset.curveCanvas;
    const fromEvent = (e) => {
      const r = cv.getBoundingClientRect(); const padX = 12 / cv.width * r.width, padY = 12 / cv.height * r.height;
      const o = Object.assign({}, DYN_DEFAULTS, K.currentBrushOptions());
      let pts = (Array.isArray(o[key]) && o[key].length === 5 ? o[key] : linearCurve()).slice();
      const ux = clamp((e.clientX - r.left - padX) / Math.max(1, r.width - padX * 2), 0, 1);
      const idx = clamp(Math.round(ux * 4), 0, 4);
      const y = clamp(1 - ((e.clientY - r.top - padY) / Math.max(1, r.height - padY * 2)), 0, 1);
      pts[idx] = Math.round(y * 1000) / 1000;
      return pts;
    };
    let dragging = false;
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); dragging = true; try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      const o = Object.assign({}, DYN_DEFAULTS, K.currentBrushOptions());
      if (!Array.isArray(o[key])) setInlineBrushCurve(key, linearCurve());
      setInlineBrushCurve(key, fromEvent(e));
    });
    cv.addEventListener('pointermove', (e) => { if (!dragging) return; e.preventDefault(); setInlineBrushCurve(key, fromEvent(e)); });
    const end = (e) => { dragging = false; try { cv.releasePointerCapture(e.pointerId); } catch (err) {} };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }
  function inlineDisplayValue(key, v) {
    if (key === 'hardness') return Math.round((+v || 0) * 100) + '%';
    if (key === 'minSize' || key === 'maxSize') return (Math.round((+v || 0) * 10) / 10) + ' px';
    if (INLINE_PCT_KEYS.has(key)) return Math.round(+v || 0) + '%';
    if (INLINE_DEG_KEYS.has(key)) return Math.round(+v || 0) + '°';
    return String(Math.round(+v || 0));
  }
  // Pestañas del menú de personalización con icono, como la referencia de ibisPaint:
  // Básico · Desvanecer · Forma · Temblor · Tipo · Dinámico · Ajustes
  const INLINE_BRUSH_CATS = [
    ['basic', 'Básico', 'i-brush'],
    ['fade', 'Desvanecer', 'i-blur'],
    ['shape', 'Forma', 'i-shape'],
    ['jitter', 'Temblor', 'i-spark'],
    ['type', 'Tipo', 'i-cat-tinta'],
    ['dynamic', 'Dinámico', 'i-sliders'],
    ['settings', 'Ajustes', 'i-settings']
  ];
  function inlineRangeFill(val, min, max) {
    const p = clamp(((+val || 0) - min) / Math.max(1e-6, max - min) * 100, 0, 100);
    return (Math.round(p * 10) / 10) + '%';
  }
  function renderBrushInlineSettings() {
    const panel = $('brushInlinePanel'); if (!panel) return;
    const prevBody = panel.querySelector('.bip-body'); const keepScroll = prevBody ? prevBody.scrollTop : 0;
    const o = Object.assign({}, DYN_DEFAULTS, K.currentBrushOptions());
    const open = brushUI.inlineOpen !== false;
    panel.classList.toggle('collapsed', !open);
    if (!INLINE_BRUSH_CATS.some(([k]) => k === brushUI.inlineCat)) brushUI.inlineCat = 'basic';
    const activeCat = brushUI.inlineCat;
    const sel = (key, label, opts, cur) => `<label class="bip-field"><span>${label}</span><select data-bip="${key}">${opts.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    const row = (key, label, val, min, max, step = 1, displayVal = val) => {
      const fill = inlineRangeFill(val, min, max);
      return `<div class="bip-row" data-bip-row="${key}"><div class="bip-row-top"><span>${label}</span><output data-bip-out="${key}">${inlineDisplayValue(key, displayVal)}</output></div><div class="bip-row-ctl"><button type="button" class="bip-step" data-bip-step="-1" data-bip-target="${key}" aria-label="Reducir ${label}">−</button><input type="range" data-bip="${key}" min="${min}" max="${max}" step="${step}" value="${val}" style="--fill:${fill}" aria-label="${label}"><button type="button" class="bip-step" data-bip-step="1" data-bip-target="${key}" aria-label="Aumentar ${label}">+</button></div></div>`;
    };
    const chk = (key, label) => `<label class="bip-check"><input type="checkbox" data-bip="${key}"${o[key] !== false && o[key] ? ' checked' : ''}><span>${label}</span></label>`;
    const hard = clamp(o.hardness == null ? 0.8 : o.hardness, 0, 1);
    const pct = (key, d = 0) => Math.round(o[key] == null ? d : +o[key] || 0);
    const grp = (key, inner) => `<div class="bip-group${activeCat === key ? ' active' : ''}" data-bip-group="${key}">${inner}</div>`;
    const curveBlock = (key, vLabel, hLabel) => {
      const on = Array.isArray(o[key]);
      return `<div class="bip-curve-block${on ? ' on' : ''}" data-curve-box="${key}"><div class="bip-curve-switch"><span>${vLabel}</span><label class="bip-switch" title="Activar ajuste de ${vLabel.toLowerCase()}"><input type="checkbox" data-curve-toggle="${key}"${on ? ' checked' : ''}><i></i></label></div><div class="bip-graph-wrap"><span class="bip-axis-y">${vLabel}</span><canvas width="420" height="190" data-curve-canvas="${key}" aria-label="Curva ${vLabel} · ${hLabel}"></canvas><span class="bip-axis-x">${hLabel}</span></div></div>`;
    };
    const groupsHtml = {
      basic: `
          ${row('sizeStart', 'Grosor del inicio', pct('sizeStart', 100), 0, 200)}
          ${row('sizeEnd', 'Grosor del final', pct('sizeEnd', 100), 0, 200)}
          ${row('opacityStart', 'Opacidad de inicio', pct('opacityStart', 100), 0, 100)}
          ${row('opacityEnd', 'Opacidad de fin', pct('opacityEnd', 100), 0, 100)}
          ${row('startDuration', 'Duración del inicio', pct('startDuration', 0), 0, 90)}
        `,
      fade: `
          ${row('fadeInPct', 'Longitud de inicio', pct('fadeInPct', 0), 0, 100)}
          ${row('fadeOutPct', 'Longitud del final', pct('fadeOutPct', 0), 0, 100)}
          ${sel('fadeShape', 'Forma', [['linear', 'Lineal'], ['suave', 'Suave'], ['curva', 'Curva']], o.fadeShape || 'linear')}
          ${sel('blurShape', 'Forma del desenfoque', [['off', 'Desactivado'], ['soft', 'Suave'], ['round', 'Redondeado']], o.blurShape || 'off')}
          ${row('blurDegree', 'Grado de desenfoque', pct('blurDegree', 0), 0, 100)}
          ${row('blurStart', 'Desenfoque al inicio', pct('blurStart', 0), 0, 100)}
          ${row('blurMiddle', 'Desenfoque en el centro', pct('blurMiddle', 0), 0, 100)}
          ${row('blurEnd', 'Desenfoque al final', pct('blurEnd', 0), 0, 100)}
          ${row('jitterBlur', 'Temblor de desenfoque', pct('jitterBlur', 0), 0, 100)}
        `,
      shape: `
          ${sel('shape', 'Forma de la punta', [['round', 'Redonda'], ['square', 'Cuadrada'], ['flat', 'Plana (caligráfica)'], ['air', 'Aerógrafo']], o.shape || 'round')}
          ${row('hardness', 'Dureza', Math.round(hard * 100), 0, 100, 1, hard)}
          ${row('angle', 'Ángulo inicial', Math.round(o.angle || 0), -180, 180)}
          ${row('roundness', 'Aspecto de la punta', pct('roundness', 70), 15, 100)}
          ${row('spacing', 'Espaciado', pct('spacing', 10), 1, 100)}
          ${row('dot', 'Puntos', pct('dot', 0), 0, 100)}
        `,
      jitter: `
          ${row('jitterPosition', 'Posición del temblor', pct('jitterPosition', 0), 0, 100)}
          ${row('jitterSize', 'Grosor del temblor', pct('jitterSize', 0), 0, 100)}
          ${row('jitterOpacity', 'Opacidad del temblor', pct('jitterOpacity', 0), 0, 100)}
          ${row('jitterSpacing', 'Espaciado del temblor', pct('jitterSpacing', 0), 0, 100)}
          ${row('jitterAngle', 'Ángulo del temblor', pct('jitterAngle', 0), 0, 100)}
          ${row('jitterHue', 'Tono del temblor', pct('jitterHue', 0), 0, 100)}
          ${row('jitterBrightness', 'Brillo del temblor', pct('jitterBrightness', 0), 0, 100)}
          ${row('scatter', 'Dispersión', pct('scatter', 0), 0, 100)}
        `,
      type: `
          ${sel('brushType', 'Tipo de pincel', [['mono', 'Mono'], ['water', 'Agua'], ['double', 'Doble'], ['color', 'Color']], o.brushType || 'mono')}
          ${sel('type', 'Estilo de pincel', [['pluma', 'Pluma'], ['marcador', 'Marcador'], ['pincel', 'Pincel'], ['aerografo', 'Aerógrafo'], ['vector', 'Vector'], ['borrador', 'Borrador']], o.type || 'pluma')}
          ${row('colorMix', 'Mezcla de color', pct('colorMix', 30), 0, 100)}
          ${row('wetness', 'Humedad', pct('wetness', 30), 0, 100)}
          ${row('dragging', 'Arrastre', pct('dragging', 0), 0, 100)}
          ${row('shadowSize', 'Tamaño de sombra', pct('shadowSize', 40), 0, 200)}
          ${row('shadowAngle', 'Ángulo de sombra', pct('shadowAngle', 45), -180, 180)}
          ${row('shadowDistance', 'Distancia de sombra', pct('shadowDistance', 20), 0, 100)}
        `,
      dynamic: `
          <div class="bip-sec-title">Presión del lápiz</div>
          ${row('pressureMin', 'Presión - Grosor', pct('pressureMin', 20), 0, 100)}
          ${row('pressureOpacityMin', 'Presión - Opacidad', pct('pressureOpacityMin', 100), 0, 100)}
          ${row('pressureBlur', 'Presión - Difuminado', pct('pressureBlur', 0), -100, 100)}
          <div class="bip-checks">${chk('pressure', 'Usar sensibilidad a la presión del lápiz')}</div>
          <div class="bip-sec-title">Ajuste de presión</div>
          ${curveBlock('pressureSizeCurve', 'Grosor', 'Presión del lápiz')}
          ${curveBlock('pressureOpacityCurve', 'Opacidad', 'Presión del lápiz')}
          <div class="bip-sec-title">Velocidad</div>
          ${row('thicknessToSpeed', 'Velocidad - Grosor', pct('thicknessToSpeed', 0), -100, 100)}
          ${row('opacityToSpeed', 'Velocidad - Opacidad', pct('opacityToSpeed', 0), -100, 100)}
          ${row('speedBlur', 'Velocidad - Desenfoque', pct('speedBlur', 0), -100, 100)}
          <div class="bip-sec-title">Ajuste de velocidad</div>
          ${curveBlock('speedThicknessCurve', 'Grosor', 'Velocidad')}
          ${curveBlock('speedOpacityCurve', 'Opacidad', 'Velocidad')}
          <div class="bip-sec-title">Inclinación del lápiz</div>
          ${row('tiltStrength', 'Inclinación', pct('tiltStrength', 60), 0, 140)}
          <div class="bip-checks">${chk('tilt', 'Usar inclinación del lápiz (tiltX / tiltY)')}</div>
          <div class="bip-sec-title">Ajuste de inclinación</div>
          ${curveBlock('tiltCurve', 'Grosor', 'Inclinación')}
          <div class="bip-sec-title">Estabilizador y flujo</div>
          ${row('stabilizer', 'Estabilizador', pct('stabilizer', 30), 0, 100)}
          ${row('flow', 'Flujo', pct('flow', 100), 5, 100)}
        `,
      settings: `
          ${row('minSize', 'Grosor mínimo', Math.round((o.minSize == null ? 0.3 : +o.minSize) * 10) / 10, 0.3, 220, 0.1, o.minSize == null ? 0.3 : o.minSize)}
          ${row('maxSize', 'Grosor máximo', Math.round((o.maxSize == null ? 220 : +o.maxSize) * 10) / 10, 0.3, 220, 0.1, o.maxSize == null ? 220 : o.maxSize)}
          ${row('patternOpacity', 'Opacidad del patrón', pct('patternOpacity', 100), 5, 100)}
          ${sel('blend', 'Modo de fusión', [['source-over', 'Normal'], ['multiply', 'Multiplicar'], ['screen', 'Trama'], ['overlay', 'Superponer'], ['darken', 'Oscurecer'], ['lighten', 'Aclarar'], ['color-dodge', 'Sobreexponer color'], ['color-burn', 'Subexponer color'], ['hard-light', 'Luz fuerte'], ['soft-light', 'Luz suave'], ['difference', 'Diferencia'], ['luminosity', 'Luminosidad']], o.blend || 'source-over')}
          <div class="bip-checks">${chk('antialias', 'Antialias (bordes suaves)')}${chk('fixedThickness', 'Grosor fijo (ignorar presión)')}</div>
        `
    };
    // Solo se construye la categoría activa: reduce drásticamente el HTML/layout al abrir.
    panel.innerHTML = `
      <div class="bip-head">
        <span class="bip-title">Ajustes del pincel</span>
        <button type="button" class="bip-toggle" id="brushInlineToggle" aria-expanded="${open}">${open ? 'Ocultar' : 'Mostrar'}<svg><use href="#i-chevron-down"></use></svg></button>
      </div>
      <div class="bip-cats" role="tablist" aria-label="Categorías de ajustes del pincel">
        ${INLINE_BRUSH_CATS.map(([k, n, ico]) => `<button type="button" role="tab" data-bip-cat="${k}" class="${activeCat === k ? 'active' : ''}" aria-selected="${activeCat === k ? 'true' : 'false'}" aria-label="${n}"><svg><use href="#${ico}"></use></svg><span>${n}</span></button>`).join('')}
      </div>
      <div class="bip-body">
        ${grp(activeCat, groupsHtml[activeCat] || groupsHtml.basic)}
      </div>
      `;
    panel.querySelectorAll('canvas[data-curve-canvas]').forEach((cv) => { bindBipCurveCanvas(cv); drawBipCurveCanvas(cv, o[cv.dataset.curveCanvas]); });
    const body = panel.querySelector('.bip-body'); if (body && keepScroll) body.scrollTop = keepScroll;
  }
  let inlineExternalRaf = 0;
  function scheduleInlineExternalSync() {
    if (inlineExternalRaf) return;
    inlineExternalRaf = requestAnimationFrame(() => {
      inlineExternalRaf = 0;
      try { K.syncToolSliders(); } catch (e) {}
      try { syncBrushBar({ light: true }); } catch (e) {}
      scheduleBrushPanelPreview();
    });
  }
  function applyInlineBrushValue(key, raw, isCommit) {
    const o = K.currentBrushOptions(); if (!o) return;
    let v = raw;
    if (key === 'hardness') v = clamp((+raw || 0) / 100, 0, 1);
    else if (key === 'pressure' || key === 'tilt' || key === 'antialias' || key === 'fixedThickness') v = !!raw;
    else if (key === 'brushType') v = ['mono', 'water', 'double', 'color'].includes(raw) ? raw : 'mono';
    else if (key === 'type') v = String(raw || 'pluma');
    else if (key === 'shape') v = ['round', 'square', 'flat', 'air'].includes(raw) ? raw : 'round';
    else if (key === 'fadeShape') v = ['linear', 'suave', 'curva'].includes(raw) ? raw : 'linear';
    else if (key === 'blurShape') v = ['off', 'soft', 'round'].includes(raw) ? raw : 'off';
    else if (key === 'blend') v = String(raw || 'source-over');
    else if (INLINE_NUM_BOUNDS[key]) {
      const b = INLINE_NUM_BOUNDS[key]; let n = +raw; if (!Number.isFinite(n)) n = b[0];
      v = clamp(n, b[0], b[1]);
      if (['thicknessToSpeed', 'opacityToSpeed', 'angle', 'shadowAngle', 'tiltStrength', 'minSize', 'maxSize'].includes(key)) v = Math.round(v * 10) / 10;
      else v = Math.round(v);
    } else v = +raw;
    if (key === 'minSize' && v > (o.maxSize || 220)) { o.maxSize = v; const mx = document.querySelector('#brushInlinePanel [data-bip="maxSize"]'); if (mx) { mx.value = v; mx.style.setProperty('--fill', inlineRangeFill(v, 0.3, 220)); const mo = document.querySelector('#brushInlinePanel [data-bip-out="maxSize"]'); if (mo) mo.textContent = inlineDisplayValue('maxSize', v); } }
    if (key === 'maxSize' && v < (o.minSize == null ? 0.3 : o.minSize)) { o.minSize = v; const mn = document.querySelector('#brushInlinePanel [data-bip="minSize"]'); if (mn) { mn.value = v; mn.style.setProperty('--fill', inlineRangeFill(v, 0.3, 220)); const mo = document.querySelector('#brushInlinePanel [data-bip-out="minSize"]'); if (mo) mo.textContent = inlineDisplayValue('minSize', v); } }
    o[key] = v;
    // Si el pincel activo es personalizado, el cambio se guarda en su ficha
    if (currentBrushRef && currentBrushRef.kind === 'custom' && currentBrushRef.id) {
      const cb = customBrushes.find((b) => b.id === currentBrushRef.id);
      if (cb) { cb[key] = v; persistCustomBrushes(); }
    }
    if (currentBrushRef && currentBrushRef.snap) currentBrushRef.snap[key] = v;
    const out = document.querySelector(`#brushInlinePanel [data-bip-out="${key}"]`);
    if (out) out.textContent = inlineDisplayValue(key, v);
    const inp = document.querySelector(`#brushInlinePanel input[type="range"][data-bip="${key}"]`);
    if (inp && key !== 'hardness') {
      const mn = parseFloat(inp.min), mx = parseFloat(inp.max);
      inp.style.setProperty('--fill', inlineRangeFill(v, mn, mx));
      if (document.activeElement !== inp) inp.value = String(v);
    } else if (inp && key === 'hardness') {
      const mn = parseFloat(inp.min), mx = parseFloat(inp.max);
      inp.style.setProperty('--fill', inlineRangeFill(v * 100, mn, mx));
    }
    persistBrushStateSoon();
    scheduleInlineExternalSync();
  }

  function createCustomBrushFromCurrent() {
    // Abre el editor con los ajustes del pincel actual; solo se guarda al pulsar «Guardar pincel»
    if (K.state.activeBrushPreset === 'vector') { try { K.applyBrushPreset('round'); } catch (e) {} }
    brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false;
    renderBrushLibrary();
    openBrushEditor(null, null);
  }

  function deleteCustomBrush(id) {
    const i = customBrushes.findIndex((b) => b.id === id); if (i < 0) { toast('Ese pincel no se puede eliminar'); return; }
    const dlg = $('customBrushDeleteDialog');
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      brushUI.pendingDeleteId = id;
      try { dlg.showModal(); return; } catch (e) {}
    }
    deleteCustomBrushNow(id);
  }
  function deleteCustomBrushNow(id) {
    const i = customBrushes.findIndex((b) => b.id === id); if (i < 0) { toast('Ese pincel no se puede eliminar'); return; }
    const name = customBrushes[i].name;
    customBrushes.splice(i, 1); persistCustomBrushes();
    brushHistory = brushHistory.filter((h) => !(h.kind === 'custom' && h.id === id)); persistBrushHistory();
    if (currentBrushRef && currentBrushRef.kind === 'custom' && currentBrushRef.id === id) currentBrushRef = null;
    if (brushUI.selectedCustom === id) brushUI.selectedCustom = null;
    if (brushUI.editing === id) { try { $('brushEditorDialog').close(); } catch (e) {} brushUI.editing = null; }
    persistBrushStateSoon(); syncPaletteToolState();
    renderBrushLibrary(); toast(`Pincel eliminado: ${name}`);
  }

  function injectBrushEditor() {
    if ($('brushEditorDialog')) return;
    const sl = (id, label, min, max, step, val, suf) => `<label class="slider-row be-row"><span>${label}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step || 1}" value="${val}"><output id="${id}Val">${val}${suf || ''}</output></label>`;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="brushEditorDialog" class="dialog wide brush-editor-dialog" data-slot="BrushEditor">
        <div class="dialog-head be-head">
          <button type="button" class="be-back" id="beBackBtn"><svg><use href="#i-chevron-left"></use></svg><span>Pincel</span></button>
          <div class="be-title"><h2 id="beHeading">Editor de pincel</h2><small id="beSub">Pincel personalizado</small></div>
          <div class="be-head-actions">
            <button type="button" class="icon-btn" id="beMoreBtn" title="Más acciones" aria-label="Más acciones"><svg><use href="#i-more"></use></svg></button>
            <div id="beMoreMenu" class="brush-more-menu be-more-menu hidden">
              <button type="button" class="back-item" data-beact="duplicate">Duplicar pincel</button>
              <button type="button" class="back-item" data-beact="export">Exportar este pincel (.json)</button>
              <button type="button" class="back-item" data-beact="reset">Restablecer valores</button>
              <button type="button" class="back-item k-danger-btn" data-beact="delete">Eliminar pincel</button>
            </div>
          </div>
        </div>
        <div class="dialog-body be-body">
          <div class="be-top">
            <div class="be-preview-wrap">
              <canvas id="bePreview" width="520" height="122" title="Vista previa del pincel (toca para bloquear o desbloquear)"></canvas>
              <span class="be-lock-pill" id="beLockPill">Vista previa bloqueable</span>
              <button type="button" class="be-lock-btn" id="beLockBtn" title="Bloquear vista previa mientras editas"><svg><use href="#i-lock"></use></svg></button>
            </div>
            <label class="field-block be-name"><span>Nombre del pincel</span><input id="beName" type="text" maxlength="48" spellcheck="false" placeholder="Nombre del pincel"></label>
          </div>
          <div class="be-tabs sheet-tabs" role="tablist">
            <button type="button" class="sheet-tab active" data-be-tab="basic"><span>Básico</span></button>
            <button type="button" class="sheet-tab" data-be-tab="fade"><span>Desvanecer</span></button>
            <button type="button" class="sheet-tab" data-be-tab="shape"><span>Forma</span></button>
            <button type="button" class="sheet-tab" data-be-tab="jitter"><span>Temblor</span></button>
            <button type="button" class="sheet-tab" data-be-tab="type"><span>Tipo</span></button>
            <button type="button" class="sheet-tab" data-be-tab="dynamic"><span>Dinámico</span></button>
            <button type="button" class="sheet-tab" data-be-tab="settings"><span>Ajustes</span></button>
          </div>
          <div class="be-panes">
            <div class="be-pane active" data-be-pane="basic">
              <h3>Grosor y opacidad</h3>
              ${sl('beSize', 'Grosor', 0.3, 220, 0.1, 24, ' px')}
              ${sl('beOpacity', 'Opacidad', 1, 100, 1, 100, '%')}
              <h3>Entrada y salida del trazo</h3>
              ${sl('beSizeStart', 'Grosor de inicio', 0, 200, 1, 100, '%')}
              ${sl('beSizeEnd', 'Grosor de fin', 0, 200, 1, 100, '%')}
              ${sl('beOpacityStart', 'Opacidad de inicio', 0, 100, 1, 100, '%')}
              ${sl('beOpacityEnd', 'Opacidad de fin', 0, 100, 1, 100, '%')}
              <label class="check-row"><input id="beFadeForce" type="checkbox" checked><span>Forzar atenuación</span></label>
              ${sl('beStartDuration', 'Duración de inicio', 0, 90, 1, 0, '%')}
              <p class="hint">La duración de inicio aplica la transición de grosor y opacidad durante ese porcentaje del trazo.</p>
            </div>
            <div class="be-pane" data-be-pane="fade">
              <h3>Desvanecer</h3>
              ${sl('beFadeInPct', 'Longitud de inicio', 0, 100, 1, 0, '%')}
              ${sl('beFadeOutPct', 'Longitud del final', 0, 100, 1, 0, '%')}
              <label class="field-row"><span>Forma del desvanecido</span><select id="beFadeShape"><option value="linear">Lineal</option><option value="suave">Suave</option><option value="curva">Curva</option></select></label>
              <h3>Desenfoque</h3>
              <label class="field-row"><span>Forma del desenfoque</span><select id="beBlurShape"><option value="off">Desactivado</option><option value="soft">Suave</option><option value="round">Redondeado</option></select></label>
              ${sl('beBlurDegree', 'Grado de desenfoque', 0, 100, 1, 0, '%')}
              ${sl('beBlurStart', 'Desenfoque al inicio', 0, 100, 1, 0, '%')}
              ${sl('beBlurMiddle', 'Desenfoque en el centro', 0, 100, 1, 0, '%')}
              ${sl('beBlurEnd', 'Desenfoque al final', 0, 100, 1, 0, '%')}
              ${sl('beJitterBlur', 'Temblor de desenfoque', 0, 100, 1, 0, '%')}
            </div>
            <div class="be-pane" data-be-pane="shape">
              <h3>Patrón de pincel</h3>
              <div class="be-pattern-block" id="bePatternBlock">
                <div class="be-pattern-field">
                  <span>Patrón de pincel</span>
                  <button type="button" class="be-pattern-current" id="bePatternCurrentBtn" aria-haspopup="listbox" aria-expanded="false">
                    <canvas id="bePatternCurrentPrev" width="40" height="40" aria-hidden="true"></canvas>
                    <span id="bePatternCurrentName">Ninguno</span>
                    <svg><use href="#i-chevron-down"></use></svg>
                  </button>
                </div>
                <div class="be-pattern-picker hidden" id="bePatternPicker">
                  <div class="be-pattern-tabs" role="tablist" aria-label="Origen del patrón">
                    <button type="button" class="active" data-be-pattern-tab="basic" role="tab">Básico</button>
                    <button type="button" data-be-pattern-tab="original" role="tab">Original</button>
                    <button type="button" data-be-pattern-tab="imported" role="tab">Importado</button>
                  </div>
                  <div class="be-pattern-list" id="bePatternList" role="listbox"></div>
                </div>
                <div class="be-pattern-card">
                  <div class="be-pattern-thumb" id="bePatternThumb">
                    <canvas id="bePatternPreview" width="128" height="128"></canvas>
                    <span class="be-pattern-empty" id="bePatternEmpty">Sin patrón</span>
                  </div>
                  <div class="be-pattern-info">
                    <strong id="bePatternTitle">Patrón de pincel</strong>
                    <p class="hint" id="bePatternMeta">Crea un patrón propio con el editor estilo ibisPaint: plantilla, tipo, tamaño, dibujo y prueba de trazo.</p>
                    <button type="button" class="btn primary be-pattern-create" id="bePatternCreateBtn"><svg><use href="#i-pattern"></use></svg><span>Crear patrón de pincel…</span></button>
                    <div class="be-pattern-mini-actions">
                      <button type="button" id="bePatternEditBtn">Editar</button>
                      <button type="button" id="bePatternImportBtn">Importar…</button>
                      <button type="button" id="bePatternFromCanvas">Usar lienzo</button>
                      <button type="button" id="bePatternClear">Quitar</button>
                    </div>
                  </div>
                </div>
              </div>
              ${sl('bePatternOpacity', 'Opacidad del patrón', 5, 100, 1, 100, '%')}
              ${sl('beSpacing', 'Espaciado', 1, 100, 1, 10, '%')}
              <label class="check-row"><input id="beOpacitySaturation" type="checkbox" checked><span>Saturación de opacidad (no sobrepasar la opacidad del pincel al repintar)</span></label>
              <label class="check-row"><input id="beDecreaseOpacity" type="checkbox"><span>Disminuir opacidad (pinta por debajo del valor de opacidad)</span></label>
              ${sl('bePatternScale', 'Escala del patrón', 15, 600, 5, 100, '%')}
              ${sl('bePatternAngle', 'Rotación del patrón', -180, 180, 1, 0, '°')}
              <label class="check-row"><input id="bePatternRotate" type="checkbox"><span>Rotar el patrón con el trazo</span></label>
              <p class="hint">El patrón se guarda dentro del pincel en este dispositivo. En «Patrón de pincel (Mono)» el color lo aporta el pincel; en «Patrón de pincel (Color)» el color actual tiñe el patrón tomando el <b>Color base</b> como referencia.</p>
              <input type="hidden" id="bePatternData" value="">
              <input type="hidden" id="bePatternMode" value="mono">
              <input type="hidden" id="bePatternBase" value="#ffffff">
              <input type="hidden" id="bePatternSize" value="256">
              <input type="hidden" id="bePatternTemplate" value="light-diamond">
              <input type="hidden" id="bePatternSource" value="basic">
              <input type="hidden" id="bePatternName" value="">
              <input type="file" id="bePatternFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
              <h3>Forma de la punta</h3>
              <label class="field-row"><span>Forma</span><select id="beShape"><option value="round">Redonda</option><option value="square">Cuadrada</option><option value="flat">Plana (caligráfica)</option><option value="air">Aerógrafo</option></select></label>
              ${sl('beHardness', 'Dureza', 0, 100, 1, 80, '%')}
              ${sl('beAngle', 'Ángulo inicial', -180, 180, 1, 0, '°')}
              ${sl('beRoundness', 'Aspecto / redondez de la punta', 15, 100, 1, 70, '%')}
              <label class="check-row"><input id="beFollowRotation" type="checkbox"><span>Rotación de la punta siguiendo el trazo</span></label>
              <label class="check-row"><input id="beAntialias" type="checkbox" checked><span>Antialias (bordes suaves)</span></label>
              <h3>Avanzado</h3>
              ${sl('beDot', 'Puntos (posiciones discretas)', 0, 100, 1, 0, '%')}
              <label class="check-row"><input id="beAddOpacity" type="checkbox"><span>Añadir opacidad (los sellos se suman con «Añadir»)</span></label>
              <label class="check-row"><input id="beConstantOpacity" type="checkbox"><span>Opacidad constante del patrón</span></label>
              <label class="check-row"><input id="beSpacingLess3" type="checkbox"><span>Espaciado para menos de 3 px</span></label>
              <label class="check-row"><input id="beMsaa" type="checkbox" checked><span>MSAA (borde de alta calidad)</span></label>
              <label class="check-row"><input id="beBindCenter" type="checkbox"><span>Vincular el centro en la regla elíptica</span></label>
              <label class="check-row"><input id="beBillboardArray" type="checkbox"><span>Mostrar cartel en la regla de matriz</span></label>
              <label class="check-row"><input id="beFixedThickness" type="checkbox"><span>Grosor fijo (ignorar la presión en el grosor)</span></label>
              <label class="check-row"><input id="beArrayPerspective" type="checkbox"><span>Matriz en perspectiva</span></label>
              <label class="check-row"><input id="beMaxSpacing30" type="checkbox"><span>Espaciado máximo para 30 px de grosor</span></label>
            </div>
            <div class="be-pane" data-be-pane="jitter">
              <h3>Temblor</h3>
              ${sl('beJitterPosition', 'Posición del temblor', 0, 100, 1, 0, '%')}
              ${sl('beJitterSize', 'Grosor del temblor', 0, 100, 1, 0, '%')}
              ${sl('beJitterOpacity', 'Opacidad del temblor', 0, 100, 1, 0, '%')}
              ${sl('beJitterSpacing', 'Espaciado del temblor', 0, 100, 1, 0, '%')}
              ${sl('beJitterAngle', 'Ángulo del temblor', 0, 100, 1, 0, '%')}
              <h3>Temblor de color</h3>
              <label class="field-row"><span>Modo de color</span><select id="beJitterColorMode"><option value="pattern">Patrón</option><option value="endpoint">Extremo</option><option value="stroke">Trazo</option></select></label>
              ${sl('beJitterHue', 'Tono del temblor', 0, 100, 1, 0, '%')}
              ${sl('beJitterBrightness', 'Brillo del temblor', 0, 100, 1, 0, '%')}
              <label class="check-row"><input id="beJitterColorPerParticle" type="checkbox"><span>Color aleatorio por partícula</span></label>
              <h3>Dispersión de partículas</h3>
              <label class="check-row"><input id="beScatterOn" type="checkbox"><span>Dispersión</span></label>
              ${sl('beScatter', 'Cantidad de dispersión', 1, 100, 1, 40, '%')}
              <label class="check-row"><input id="beParticleAbs" type="checkbox"><span>Tamaño absoluto de partícula</span></label>
              ${sl('beParticleSize', 'Tamaño de partícula', 1, 80, 1, 12, ' px')}
              ${sl('beParticleDensity', 'Densidad de partículas', 0, 100, 1, 100, '%')}
              ${sl('beParticleDeviation', 'Desviación de partículas (exterior − / interior +)', -100, 100, 1, 0, '%')}
              <label class="check-row"><input id="beAngleCenter" type="checkbox"><span>Ángulo basado en el centro</span></label>
              <p class="hint">Con dispersión activada, los sellos se reparten alrededor del trazo; el tamaño de partícula de 0 usa el grosor del pincel.</p>
            </div>
            <div class="be-pane" data-be-pane="type">
              <div class="be-brush-only">
                <h3>Tipo de pincel</h3>
                <div class="be-seg" id="beBrushTypeSeg" role="group" aria-label="Tipo de pincel">
                  <button type="button" data-betype="mono">Mono</button>
                  <button type="button" data-betype="water">Agua</button>
                  <button type="button" data-betype="double">Doble</button>
                  <button type="button" data-betype="color">Color</button>
                </div>
                <input type="hidden" id="beBrushType" value="mono">
                <label class="check-row"><input id="beSeparateStroke" type="checkbox"><span>Separar cada trazo</span></label>
                <div class="be-subgroup" data-betype-group="water">
                  <h3>Agua</h3>
                  ${sl('beColorMix', 'Mezcla de color', 0, 100, 1, 30, '%')}
                  ${sl('beWetness', 'Humedad', 0, 100, 1, 30, '%')}
                  ${sl('beDragging', 'Arrastre', 0, 100, 1, 0, '%')}
                </div>
                <div class="be-subgroup" data-betype-group="double">
                  <h3>Doble</h3>
                  <label class="check-row"><input id="beSelectShadowColor" type="checkbox"><span>Seleccionar color de sombra</span></label>
                  <label class="field-row"><span>Color del cuerpo</span><input id="beBodyColor" type="color" value="#1f2937"></label>
                  <label class="field-row"><span>Color del contorno / sombra</span><input id="beShadowColor" type="color" value="#0b0b0b"></label>
                  <label class="check-row"><input id="beAbsoluteShadowSize" type="checkbox"><span>Tamaño absoluto de sombra</span></label>
                  ${sl('beShadowSize', 'Tamaño de sombra', 0, 200, 1, 40, '%')}
                  ${sl('beShadowAngle', 'Ángulo de sombra', -180, 180, 1, 45, '°')}
                  ${sl('beShadowDistance', 'Distancia de sombra', 0, 100, 1, 20, '%')}
                  <label class="check-row"><input id="beApplyTextureShadow" type="checkbox"><span>Aplicar textura a la sombra</span></label>
                </div>
                <h3>Estilo</h3>
                <label class="field-row"><span>Estilo de pincel</span><select id="beType"><option value="pluma">Pluma</option><option value="marcador">Marcador</option><option value="pincel">Pincel</option><option value="aerografo">Aerógrafo</option><option value="vector">Vector</option><option value="borrador">Borrador</option></select></label>
                <div class="be-preview-row"><span>Vista previa</span><canvas id="bePreviewSmall" width="260" height="62"></canvas></div>
              </div>
              <div class="be-texture-section">
                <h3>Textura</h3>
                <label class="field-row"><span>Patrón de textura</span><select id="beTexture"><option value="none">Desactivado</option><option value="grain">Grano fino</option><option value="paper">Papel</option><option value="dots">Trama de puntos</option><option value="canvas">Lienzo</option><option value="chalk">Tiza</option><option value="noise">Ruido</option><option value="stripes">Rayas</option><option value="grid">Cuadrícula</option><option value="halftone">Semitono</option><option value="custom">Patrón de pincel personalizado</option></select></label>
                ${sl('beTextureOpacity', 'Opacidad de la textura', 0, 100, 1, 100, '%')}
                ${sl('beTextureLowerLimit', 'Límite inferior', 0, 100, 1, 0, '%')}
                <label class="check-row"><input id="beAbsoluteTextureSize" type="checkbox"><span>Tamaño absoluto de textura</span></label>
                ${sl('beTextureScale', 'Escala', 0, 200, 1, 100, '%')}
                ${sl('beTextureAngle', 'Ángulo', -180, 180, 1, 0, '°')}
                ${sl('beTextureMoving', 'Movimiento', 0, 100, 1, 0, '%')}
                <label class="check-row"><input id="beTextureAA" type="checkbox" checked><span>Antialias de la textura</span></label>
                <label class="check-row"><input id="beTextureInvert" type="checkbox"><span>Invertir textura</span></label>
                <p class="hint">El tipo Agua suaviza y mezcla; Doble añade contorno/sombra; Color mezcla con el color inferior; Vector pinta con borde nítido. En el borrador esta pestaña se muestra como «Textura».</p>
              </div>
            </div>
            <div class="be-pane" data-be-pane="dynamic">
              <h3>Velocidad</h3>
              ${sl('beThicknessSpeed', 'Velocidad - Grosor (− adelgaza / + engrosa al acelerar)', -100, 100, 1, 0, '%')}
              ${sl('beOpacitySpeed', 'Velocidad - Opacidad (− se aclara / + se intensifica al acelerar)', -100, 100, 1, 0, '%')}
              ${sl('beSpeedBlur', 'Velocidad - Desenfoque (− nítido / + difuminado al acelerar)', -100, 100, 1, 0, '%')}
              <h3>Presión</h3>
              <label class="check-row"><input id="bePressure" type="checkbox" checked><span>Usar sensibilidad a la presión del lápiz</span></label>
              ${sl('bePressureMin', 'Presión - Grosor (grosor mínimo)', 0, 100, 1, 20, '%')}
              ${sl('bePressureOpacity', 'Presión - Opacidad (opacidad mínima)', 0, 100, 1, 100, '%')}
              ${sl('bePressureBlur', 'Presión - Desenfoque', -100, 100, 1, 0, '%')}
              <h3>Estabilizador</h3>
              ${sl('beStab', 'Estabilizador', 0, 100, 1, 30, '')}
              <label class="field-row"><span>Método del estabilizador</span><select id="beStabMode"><option value="realtime">Tiempo real</option><option value="later">Más tarde</option><option value="fast">Trazos rápidos</option></select></label>
              ${sl('beFlow', 'Flujo por sello', 5, 100, 1, 100, '%')}
              <h3>Inclinación del lápiz</h3>
              <label class="check-row"><input id="beTilt" type="checkbox" checked><span>Usar inclinación del lápiz (tiltX / tiltY)</span></label>
              ${sl('beTiltStrength', 'Fuerza de la inclinación', 0, 140, 5, 60, '%')}
              <p class="hint">Al tumbar el lápiz compatible, el sello se ensancha y se orienta según la inclinación, como en ibisPaint. La velocidad se mide en pantalla (independiente de la resolución del lienzo) y la vista previa muestra el efecto al acelerar en el centro del trazo.</p>
            </div>
            <div class="be-pane" data-be-pane="settings">
              <h3>Límites de grosor y fusión</h3>
              ${sl('beMinSize', 'Grosor mínimo', 0.3, 220, 0.1, 0.3, ' px')}
              ${sl('beMaxSize', 'Grosor máximo', 0.3, 220, 0.1, 220, ' px')}
              <label class="field-row"><span>Modo de fusión</span><select id="beBlend"><option value="source-over">Normal</option><option value="multiply">Multiplicar</option><option value="screen">Trama</option><option value="overlay">Superponer</option><option value="darken">Oscurecer</option><option value="lighten">Aclarar</option><option value="soft-light">Luz suave</option><option value="hard-light">Luz fuerte</option><option value="color-dodge">Sobreexponer color</option><option value="color-burn">Subexponer color</option><option value="difference">Diferencia</option><option value="exclusion">Exclusión</option><option value="hue">Tono</option><option value="saturation">Saturación</option><option value="color">Color</option><option value="luminosity">Luminosidad</option></select></label>
              <div class="be-reset-row">
                <button type="button" class="btn small" id="beRenameBtn">Renombrar pincel</button>
                <button type="button" class="btn small" id="beResetBtn">Restablecer pincel básico</button>
                <button type="button" class="btn small" id="beResetCustomBtn">Restablecer pincel personalizado</button>
              </div>
              <h3>Ajustes del pincel</h3>
              <label class="field-row"><span>Categoría</span><select id="beCategory"><option>Personalizado</option><option>Simple</option><option>Bosquejo</option><option>Cómic</option><option>Tinta</option><option>Vector</option><option>Aerógrafo</option><option>Acuarela (plana)</option><option>Acuarela</option><option>Óleo</option><option>Pastel</option><option>Pincel seco</option><option>Textura</option><option>Patrón</option><option>Efectos</option><option>Caligrafía</option><option>Cera</option><option>Lápiz de color</option></select></label>
              <label class="check-row"><input id="beLockPreview" type="checkbox"><span>Bloquear vista previa mientras edito</span></label>
              <p class="hint" id="beInfo">Los pinceles personalizados se guardan en este dispositivo. Puedes exportarlos o importarlos como archivo JSON local.</p>
            </div>
          </div>
        </div>
        <div class="dialog-foot"><button type="button" class="btn ghost" data-close="brushEditorDialog">Cancelar</button><button type="button" id="beSaveBtn" class="btn primary">Guardar pincel</button></div>
      </dialog>`);
  }

  function beSet(id, val) {
    const el = $(id); if (!el) return;
    if (el.type === 'checkbox') el.checked = !!val; else el.value = val;
    const out = $(id + 'Val');
    if (out) {
      const suffix = id === 'beSize' ? ' px' : (['beSizeStart', 'beSizeEnd', 'beOpacityStart', 'beOpacityEnd', 'beStartDuration', 'beFadeInPct', 'beFadeOutPct', 'beHardness', 'beJitterPosition', 'beJitterSize', 'beJitterOpacity', 'beScatter', 'beOpacity', 'bePressureMin', 'beOpacitySpeed', 'beThicknessSpeed'].includes(id) ? '%' : '');
      out.textContent = val + suffix;
    }
  }

  function readEditorBrush() {
    const num = (id, d = 0) => { const el = $(id); if (!el) return d; const v = +el.value; return Number.isFinite(v) ? v : d; };
    const minSize = clamp(num('beMinSize', 0.3), 0.3, 220);
    const maxSize = clamp(num('beMaxSize', 220), minSize, 220);
    return {
      name: ($('beName')?.value || '').trim().slice(0, 48) || 'Pincel personalizado',
      category: $('beCategory')?.value || 'Personalizado',
      size: clamp(num('beSize', 24), minSize, maxSize), minSize, maxSize,
      opacity: clamp(num('beOpacity', 100) / 100, 0.01, 1), hardness: clamp(num('beHardness', 80) / 100, 0, 1),
      stabilizer: num('beStab', 30), pressure: !!$('bePressure')?.checked,
      shape: $('beShape')?.value || 'round', texture: (() => { const t = $('beTexture')?.value || 'none'; return t === 'custom' && !($('bePatternData')?.value) ? 'none' : t; })(), type: $('beType')?.value || 'pluma', brushType: $('beBrushType')?.value || 'mono',
      colorMix: clamp(num('beColorMix', 30), 0, 100), wetness: clamp(num('beWetness', 30), 0, 100), dragging: clamp(num('beDragging', 0), 0, 100),
      shadowSize: clamp(num('beShadowSize', 40), 0, 200), shadowAngle: clamp(num('beShadowAngle', 45), -180, 180), shadowDistance: clamp(num('beShadowDistance', 20), 0, 100),
      blurShape: $('beBlurShape')?.value || 'off', blurDegree: clamp(num('beBlurDegree', 0), 0, 100), blurStart: clamp(num('beBlurStart', 0), 0, 100),
      blurMiddle: clamp(num('beBlurMiddle', 0), 0, 100), blurEnd: clamp(num('beBlurEnd', 0), 0, 100), jitterBlur: clamp(num('beJitterBlur', 0), 0, 100),
      patternOpacity: clamp(num('bePatternOpacity', 100), 5, 100), followRotation: !!$('beFollowRotation')?.checked, antialias: $('beAntialias')?.checked !== false,
      jitterSpacing: clamp(num('beJitterSpacing', 0), 0, 100), jitterAngle: clamp(num('beJitterAngle', 0), 0, 100),
      particleSize: clamp(num('beParticleSize', 0), 0, 80), particleDensity: clamp(num('beParticleDensity', 100), 0, 100), particleDeviation: clamp(num('beParticleDeviation', 0), -100, 100),
      sizeStart: num('beSizeStart', 100), sizeEnd: num('beSizeEnd', 100), opacityStart: num('beOpacityStart', 100), opacityEnd: num('beOpacityEnd', 100), startDuration: num('beStartDuration', 0),
      jitterPosition: clamp(num('beJitterPosition', 0), 0, 100), jitterSize: clamp(num('beJitterSize', 0), 0, 100), jitterOpacity: clamp(num('beJitterOpacity', 0), 0, 100), scatter: clamp(num('beScatter', 0), 0, 100),
      pressureMin: clamp(num('bePressureMin', 20), 0, 100), pressureOpacityMin: clamp(num('bePressureOpacity', 100), 0, 100),
      opacityToSpeed: clamp(num('beOpacitySpeed', 0), -100, 100), thicknessToSpeed: clamp(num('beThicknessSpeed', 0), -100, 100),
      speedBlur: clamp(num('beSpeedBlur', 0), -100, 100), pressureBlur: clamp(num('bePressureBlur', 0), -100, 100),
      angle: clamp(num('beAngle', 0), -180, 180), roundness: clamp(num('beRoundness', 70), 15, 100), flow: clamp(num('beFlow', 100), 5, 100), spacing: clamp(num('beSpacing', 10), 1, 100),
      fadeInPct: clamp(num('beFadeInPct', 0), 0, 100), fadeOutPct: clamp(num('beFadeOutPct', 0), 0, 100), fadeForce: !!$('beFadeForce')?.checked, fadeShape: $('beFadeShape')?.value || 'linear',
      stabMode: $('beStabMode')?.value || 'realtime', blend: $('beBlend')?.value || 'source-over',
      patternData: $('bePatternData')?.value || '', patternMode: $('bePatternMode')?.value || 'mono', patternBase: $('bePatternBase')?.value || '#ffffff',
      patternSize: clamp(Math.round(num('bePatternSize', 256)), 128, 1024), patternTemplate: $('bePatternTemplate')?.value || 'light-diamond',
      patternScale: clamp(num('bePatternScale', 100), 15, 600), patternAngle: clamp(num('bePatternAngle', 0), -180, 180), patternRotate: !!$('bePatternRotate')?.checked,
      patternSource: $('bePatternSource')?.value || 'created', patternName: $('bePatternName')?.value || '',
      tilt: $('beTilt')?.checked !== false, tiltStrength: clamp(num('beTiltStrength', 60), 0, 140),
      // Parámetros adicionales de las guías de ibisPaint (lección 186)
      opacitySaturation: $('beOpacitySaturation')?.checked !== false, decreaseOpacity: !!$('beDecreaseOpacity')?.checked,
      dot: clamp(num('beDot', 0), 0, 100), addOpacity: !!$('beAddOpacity')?.checked, constantOpacity: !!$('beConstantOpacity')?.checked,
      spacingLess3: !!$('beSpacingLess3')?.checked, msaa: $('beMsaa')?.checked !== false,
      bindCenterElliptical: !!$('beBindCenter')?.checked, billboardArray: !!$('beBillboardArray')?.checked,
      fixedThickness: !!$('beFixedThickness')?.checked, arrayPerspective: !!$('beArrayPerspective')?.checked,
      maxSpacing30: !!$('beMaxSpacing30')?.checked,
      jitterHue: clamp(num('beJitterHue', 0), 0, 100), jitterBrightness: clamp(num('beJitterBrightness', 0), 0, 100),
      jitterColorMode: $('beJitterColorMode')?.value || 'pattern', jitterColorPerParticle: !!$('beJitterColorPerParticle')?.checked,
      scatter: $('beScatterOn')?.checked ? clamp(num('beScatter', 40) || 1, 1, 100) : 0,
      particleAbs: !!$('beParticleAbs')?.checked, angleCenter: !!$('beAngleCenter')?.checked,
      separateStroke: !!$('beSeparateStroke')?.checked, selectShadowColor: !!$('beSelectShadowColor')?.checked,
      bodyColor: $('beBodyColor')?.value || '#1f2937', shadowColor: $('beShadowColor')?.value || '#0b0b0b',
      absoluteShadowSize: !!$('beAbsoluteShadowSize')?.checked, applyTextureShadow: !!$('beApplyTextureShadow')?.checked,
      textureOpacity: clamp(num('beTextureOpacity', 100), 0, 100), textureLowerLimit: clamp(num('beTextureLowerLimit', 0), 0, 100),
      absoluteTextureSize: !!$('beAbsoluteTextureSize')?.checked, textureScale: clamp(num('beTextureScale', 100), 0, 200),
      textureAngle: clamp(num('beTextureAngle', 0), -180, 180), textureMoving: clamp(num('beTextureMoving', 0), 0, 100),
      textureAA: $('beTextureAA')?.checked !== false, textureInvert: !!$('beTextureInvert')?.checked
    };
  }

  function syncBeSizeLimits() {
    const minEl = $('beMinSize'), maxEl = $('beMaxSize'); if (!minEl || !maxEl) return { mn: 0.3, mx: 220 };
    const mn = clamp(+minEl.value || 0.3, 0.3, 220);
    const mx = clamp(+maxEl.value || 220, mn, 220);
    ['beSize', 'beFootSize'].forEach((id) => {
      const el = $(id); if (!el) return;
      el.min = String(mn); el.max = String(mx); el.step = '0.1';
      if (+el.value < mn) el.value = String(mn);
      if (+el.value > mx) el.value = String(mx);
    });
    return { mn, mx };
  }

  function syncBeTypeUI() {
    const dlg = $('brushEditorDialog'); if (!dlg) return;
    const type = ($('beBrushType')?.value) || 'mono';
    dlg.querySelectorAll('#beBrushTypeSeg [data-betype]').forEach((b) => b.classList.toggle('active', b.dataset.betype === type));
    dlg.querySelectorAll('[data-be-pane="type"] .be-subgroup[data-betype-group]').forEach((g) => g.classList.toggle('hidden', g.dataset.betypeGroup !== type));
  }
  function refreshBeOutputs() {
    syncBeSizeLimits();
    const map = { beSize: ' px', beSizeStart: '%', beSizeEnd: '%', beOpacityStart: '%', beOpacityEnd: '%', beStartDuration: '%', beFadeInPct: '%', beFadeOutPct: '%', beHardness: '%', beJitterPosition: '%', beJitterSize: '%', beJitterOpacity: '%', beScatter: '%', beOpacity: '%', bePressureMin: '%', bePressureOpacity: '%', beOpacitySpeed: '%', beThicknessSpeed: '%', beFlow: '%', beSpacing: '%', beAngle: '°', beRoundness: '%',
      beBlurDegree: '%', beBlurStart: '%', beBlurMiddle: '%', beBlurEnd: '%', beJitterBlur: '%', bePatternOpacity: '%', beJitterSpacing: '%', beJitterAngle: '%', beParticleSize: ' px', beParticleDensity: '%', beParticleDeviation: '%',
      beColorMix: '%', beWetness: '%', beDragging: '%', beShadowSize: '%', beShadowAngle: '°', beShadowDistance: '%', beSpeedBlur: '%', bePressureBlur: '%', beMinSize: ' px', beMaxSize: ' px',
      bePatternScale: '%', bePatternAngle: '°', beTiltStrength: '%', beDot: '%', beJitterHue: '%', beJitterBrightness: '%',
      beTextureOpacity: '%', beTextureLowerLimit: '%', beTextureScale: '%', beTextureAngle: '°', beTextureMoving: '%' };
    Object.entries(map).forEach(([id, suf]) => { const el = $(id), out = $(id + 'Val'); if (!el || !out) return; const txt = el.value + suf; if (out.textContent !== txt) out.textContent = txt; });
    const chk = $('beLockPreview')?.checked;
    $('beLockBtn')?.classList.toggle('locked', !!chk);
    const lockPill = $('beLockPill'); if (lockPill) { const txt = chk ? 'Vista previa bloqueada' : 'Vista previa bloqueable'; if (lockPill.textContent !== txt) lockPill.textContent = txt; }
    // Sincronizar barra fija del pie
    const sz = +($('beSize')?.value || 24), op = +($('beOpacity')?.value || 100);
    const fsz = $('beFootSize'); if (fsz) { if (fsz.value !== String(sz)) fsz.value = sz; const v = $('beFootSizeVal'); if (v && v.textContent !== sz + 'px') v.textContent = sz + 'px'; const fill = clamp((sz - 0.3) / 219.7 * 100, 0, 100) + '%'; if (fsz.style.getPropertyValue('--fill') !== fill) fsz.style.setProperty('--fill', fill); }
    const fop = $('beFootOpacity'); if (fop) { if (fop.value !== String(op)) fop.value = op; const v = $('beFootOpacityVal'); if (v && v.textContent !== op + '%') v.textContent = op + '%'; const fill = clamp(op, 0, 100) + '%'; if (fop.style.getPropertyValue('--fill') !== fill) fop.style.setProperty('--fill', fill); }
  }

  let bePreviewRaf = 0, bePreviewForce = false;
  function drawBePreviewNow() {
    const b = readEditorBrush();
    const cv = $('bePreview'); if (cv) brushPreview(cv, b, '#f6f6f6');
    const cv2 = $('bePreviewSmall'); if (cv2) brushPreview(cv2, b, '#f6f6f6');
  }
  // Agrupa todas las ediciones de sliders en un solo redibujado por frame.
  function drawBePreview(force) {
    if (force) bePreviewForce = true;
    if (bePreviewRaf) return;
    bePreviewRaf = requestAnimationFrame(() => {
      bePreviewRaf = 0;
      const f = bePreviewForce; bePreviewForce = false;
      if (!f && $('beLockPreview')?.checked) return;
      drawBePreviewNow();
    });
  }

  // ---------------------------------------------------------------------
  // Patrón de pincel personalizado (flujo estilo ibisPaint)
  // 1) Configuración: Plantilla · Tipo · Tamaño · OK
  // 2) Editor: lienzo del patrón, Editar patrón / Probar trazo,
  //    grosor/opacidad, formas rápidas, importar, usar lienzo.
  // ---------------------------------------------------------------------
  const PC_TEMPLATES = [
    { id: 'dip-soft', name: 'Pluma (Suave)', category: 'Básico', shape: 'round', hardness: 0.25, size: 34, preset: 'soft', short: 'dip-soft' },
    { id: 'dip-hard', name: 'Pluma (Fuerte)', category: 'Básico', shape: 'round', hardness: 1, size: 34, preset: 'round', short: 'dip' },
    { id: 'pencil', name: 'Lápiz (Difuminado)', category: 'Básico', shape: 'round', hardness: 0.55, size: 26, preset: 'grain', short: 'pencil' },
    { id: 'marker', name: 'Rotulador (Fuerte)', category: 'Básico', shape: 'square', hardness: 0.95, size: 34, preset: 'square', short: 'marker' },
    { id: 'air', name: 'Aerógrafo', category: 'Básico', shape: 'air', hardness: 0.1, size: 50, preset: 'air', short: 'air' },
    { id: 'light-diamond', name: 'Diamante claro', category: 'Básico', shape: 'round', hardness: 1, size: 42, preset: 'lightdiamond', short: 'diamond' },
    { id: 'star', name: 'Estrella', category: 'Básico', shape: 'round', hardness: 1, size: 42, preset: 'star', short: 'star' },
    { id: 'pentagram', name: 'Pentagrama', category: 'Básico', shape: 'round', hardness: 1, size: 42, preset: 'pentagram', short: 'pentagram' },
    { id: 'hexagram', name: 'Hexagrama', category: 'Básico', shape: 'round', hardness: 1, size: 42, preset: 'hexagram', short: 'hexagram' },
    { id: 'heart', name: 'Corazón', category: 'Básico', shape: 'round', hardness: 1, size: 42, preset: 'heart', short: 'heart' },
    { id: 'dots', name: 'Lunares', category: 'Básico', shape: 'round', hardness: 1, size: 40, preset: 'dots', short: 'dots' },
    { id: 'stripes', name: 'Rayas', category: 'Básico', shape: 'round', hardness: 1, size: 40, preset: 'stripes', short: 'stripes' },
    { id: 'circle', name: 'Círculo', category: 'Básico', shape: 'round', hardness: 1, size: 42, preset: 'round', short: 'circle' },
    { id: 'square', name: 'Cuadrado', category: 'Básico', shape: 'square', hardness: 1, size: 42, preset: 'square', short: 'square' },
    { id: 'blank', name: 'Lienzo vacío', category: 'Básico', shape: 'round', hardness: 0.8, size: 34, preset: 'blank', short: 'blank' }
  ];
  // Plantillas que se ofrecen como patrones básicos listos para usar en Forma > Patrón de pincel
  const PC_BASIC_PATTERN_IDS = ['light-diamond', 'star', 'pentagram', 'hexagram', 'heart', 'dots', 'stripes', 'circle', 'square'];
  const PC_TYPES = [
    { id: 'mono', name: 'Patrón de pincel (Mono)' },
    { id: 'color', name: 'Patrón de pincel (Color)' },
    { id: 'texture', name: 'Patrón de textura' },
    { id: 'blur', name: 'Forma de desenfoque' }
  ];
  const pcState = {
    step: 'setup', mode: 'edit', tool: 'draw', template: 'light-diamond', type: 'mono', size: 256,
    color: '#1b1f24', baseColor: '#1b1f24', sizeVal: 36, opacity: 100, scale: 100, angle: 0, mobileTab: 'pattern',
    strokes: [], drawing: null, testFrame: 0, bound: false,
    editUndo: [], editRedo: [], testUndo: [], testRedo: [],
    pickerOpen: false, pickerQuery: '', basePopOpen: false, leaveMenuOpen: false, helpOpen: false
  };
  const pcImgCache = new Map();
  function pcTpl(id) { return PC_TEMPLATES.find((t) => t.id === id) || PC_TEMPLATES[0]; }
  function pcTypeName(id) { const t = PC_TYPES.find((x) => x.id === id); return t ? t.name : PC_TYPES[0].name; }
  function pcHexA(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '#000000');
    if (!m) return `rgba(0,0,0,${a})`;
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function pcTemplateShort(tpl) {
    const t = tpl || pcTpl(pcState.template);
    return t.short || String(t.id || 'patron').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  }
  function pcTemplateDataURL(tplId, size, color) {
    const N = [256, 512, 1024].includes(+size) ? +size : 256;
    const c = document.createElement('canvas'); c.width = c.height = N;
    pcPaintTemplate(tplId, c, color || '#1b1f24');
    return c.toDataURL('image/png');
  }
  function pcHexToHsl(hex) {
    const rgb = K.hexToRgb ? K.hexToRgb(hex || '#000000') : [0, 0, 0];
    const h = K.rgbToHsl ? K.rgbToHsl(rgb[0], rgb[1], rgb[2]) : [0, 0, 0];
    return { h: Math.round(h[0] * 360), s: Math.round(h[1] * 100), l: Math.round(h[2] * 100) };
  }
  function pcHslToHex(h, s, l) {
    const rgb = K.hslToRgb ? K.hslToRgb(((+h || 0) % 360) / 360, clamp((+s || 0) / 100, 0, 1), clamp((+l || 0) / 100, 0, 1)) : [0, 0, 0];
    return K.rgbToHex ? K.rgbToHex(rgb[0], rgb[1], rgb[2]) : '#000000';
  }
  function pcTplLabel(tpl) { return `${tpl.category || 'Básico'} > ${tpl.name}`; }
  function pcCanvasEl() { return $('pcCanvas'); }
  function pcTestCanvasEl() { return $('pcTestCanvas'); }
  function pcHasInk(cv) {
    if (!cv) return false;
    try {
      const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data;
      for (let i = 3; i < d.length; i += 4) { if (d[i] > 8) return true; }
    } catch (e) {}
    return false;
  }
  function pcDrawTplShape(ctx, cx, cy, r, kind, color) {
    ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (kind === 'soft' || kind === 'air') {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      const inner = kind === 'air' ? 0.28 : 0.58;
      g.addColorStop(0, pcHexA(color, 1));
      g.addColorStop(inner, pcHexA(color, 0.82));
      g.addColorStop(1, pcHexA(color, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'square') {
      const side = r * 1.72; ctx.fillRect(cx - side / 2, cy - side / 2, side, side);
    } else if (kind === 'lightdiamond') {
      // Diamante claro: rombo de 4 puntas con lados cóncavos (plantilla predeterminada)
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.quadraticCurveTo(cx + r * 0.16, cy - r * 0.16, cx + r, cy);
      ctx.quadraticCurveTo(cx + r * 0.16, cy + r * 0.16, cx, cy + r);
      ctx.quadraticCurveTo(cx - r * 0.16, cy + r * 0.16, cx - r, cy);
      ctx.quadraticCurveTo(cx - r * 0.16, cy - r * 0.16, cx, cy - r);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'pentagram') {
      ctx.lineWidth = Math.max(1, r * 0.1); ctx.beginPath();
      for (let i = 0; i <= 5; i++) {
        const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else if (kind === 'hexagram') {
      ctx.lineWidth = Math.max(1, r * 0.09);
      for (let t = 0; t < 2; t++) {
        ctx.beginPath();
        for (let i = 0; i <= 3; i++) {
          const a = -Math.PI / 2 + t * Math.PI / 3 + (i * 2 * Math.PI) / 3;
          const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
      }
    } else if (kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 === 0 ? r : r * 0.42;
        const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    } else if (kind === 'heart') {
      ctx.save(); ctx.translate(cx, cy); const s = r / 11.5; ctx.scale(s, s);
      ctx.beginPath(); ctx.moveTo(0, 8.6);
      ctx.bezierCurveTo(-14.5, -2.2, -11, -11.2, -5, -10.4);
      ctx.bezierCurveTo(-2.2, -10.1, 0, -7.7, 0, -5.6);
      ctx.bezierCurveTo(0, -7.7, 2.2, -10.1, 5, -10.4);
      ctx.bezierCurveTo(11, -11.2, 14.5, -2.2, 0, 8.6);
      ctx.fill(); ctx.restore();
    } else if (kind === 'grain') {
      const g = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
      g.addColorStop(0, pcHexA(color, 0.95)); g.addColorStop(0.75, pcHexA(color, 0.72)); g.addColorStop(1, pcHexA(color, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      let seed = 913; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < 80; i++) {
        const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r * 0.92;
        ctx.globalAlpha = 0.12 + rnd() * 0.25; ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.max(0.6, r * 0.045 * rnd()), 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function pcPaintTemplate(tplId, target, colorOverride) {
    const cv = target || pcCanvasEl(); if (!cv) return;
    const N = cv.width, ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, N, N);
    const tpl = pcTpl(tplId), kind = tpl.preset;
    if (kind === 'blank') return;
    const color = colorOverride || pcState.color || '#1b1f24';
    if (kind === 'dots') {
      ctx.fillStyle = color;
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) {
        const cx = N * (0.26 + gx * 0.48), cy = N * (0.26 + gy * 0.48);
        ctx.beginPath(); ctx.arc(cx, cy, N * 0.075, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    if (kind === 'stripes') {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = N * 0.075; ctx.lineCap = 'butt';
      for (let i = -N; i < N * 2; i += N * 0.19) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + N, N); ctx.stroke(); }
      ctx.restore(); return;
    }
    pcDrawTplShape(ctx, N / 2, N / 2, N * 0.44, kind, color);
  }
  function pcLoadInto(cv, data, cb) {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!data) { if (cb) cb(); return; }
    const img = new Image();
    img.onload = () => {
      try { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height); } catch (e) {}
      if (cb) cb();
    };
    img.onerror = () => { if (cb) cb(); };
    img.src = data;
  }
  function injectPatternCreator() {
    if ($('patternCreatorDialog')) return;
    const tplOpts = PC_TEMPLATES.map((t) => `<option value="${t.id}">${esc(pcTplLabel(t))}</option>`).join('');
    const typeOpts = PC_TYPES.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="patternCreatorDialog" class="dialog pattern-creator-dialog" aria-label="Crear patrón de pincel" data-slot="BrushPatternEditor">
        <div class="dialog-head pc-head">
          <button type="button" class="pc-back" id="pcBackBtn"><svg><use href="#i-chevron-left"></use></svg><span id="pcBackLabel">Atrás</span></button>
          <div class="pc-title"><h2 id="pcHeading">Crear patrón de pincel</h2><small id="pcSub">100 % local · sin conexión</small></div>
          <div class="pc-head-actions">
            <button type="button" class="icon-btn pc-more" id="pcMoreBtn" title="Más acciones del patrón" aria-label="Más acciones del patrón" aria-haspopup="menu" aria-expanded="false"><svg><use href="#i-more-v"></use></svg></button>
            <div id="pcMoreMenu" class="pc-more-menu hidden" role="menu">
              <button type="button" class="pc-menu-item" id="pcApplyToBrushBtn" role="menuitem"><svg><use href="#i-check"></use></svg><span>Aplicar al pincel</span></button>
              <button type="button" class="pc-menu-item" id="pcUseCanvasBtn" role="menuitem"><svg><use href="#i-image"></use></svg><span>Usar lienzo actual</span></button>
              <button type="button" class="pc-menu-item" id="pcImportBtn" role="menuitem"><svg><use href="#i-download"></use></svg><span>Importar imagen…</span></button>
              <button type="button" class="pc-menu-item" id="pcInvertBtn" role="menuitem"><svg><use href="#i-invert"></use></svg><span>Invertir</span></button>
              <button type="button" class="pc-menu-item" id="pcClearTestBtn" role="menuitem"><svg><use href="#i-trash"></use></svg><span>Limpiar prueba</span></button>
            </div>
            <button type="button" class="icon-btn pc-close" id="pcCloseBtn" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button>
          </div>
        </div>
        <div class="dialog-body pc-body">
          <section class="pc-setup" id="pcSetup">
            <div class="pc-form">
              <div class="pc-field pc-field-template">
                <span>Plantilla</span>
                <button type="button" class="pc-template-btn" id="pcTemplateBtn" aria-haspopup="listbox" aria-expanded="false">
                  <canvas id="pcTemplateBtnPrev" width="44" height="44" aria-hidden="true"></canvas>
                  <span id="pcTemplateBtnName">Diamante claro</span>
                  <svg><use href="#i-chevron-down"></use></svg>
                </button>
                <select id="pcTemplate" aria-hidden="true" tabindex="-1">${tplOpts}</select>
              </div>
              <label class="pc-field"><span>Tipo</span><select id="pcType">${typeOpts}</select></label>
              <label class="pc-field"><span>Tamaño</span><select id="pcSize"><option value="256" selected>256 x 256</option><option value="512">512 x 512</option><option value="1024">1024 x 1024</option></select></label>
            </div>
            <div class="pc-picker hidden" id="pcTemplatePicker" role="dialog" aria-label="Seleccionar pincel">
              <div class="pc-picker-head"><strong>Seleccionar pincel</strong><button type="button" class="pc-picker-close" id="pcTemplatePickerClose" aria-label="Cerrar selector"><svg><use href="#i-close"></use></svg></button></div>
              <label class="pc-picker-search"><svg><use href="#i-search"></use></svg><input id="pcTemplateSearch" type="search" placeholder="Buscar plantilla…" autocomplete="off"></label>
              <div class="pc-picker-list" id="pcTemplateList" role="listbox"></div>
            </div>
          </section>
          <section class="pc-editor hidden" id="pcEditor">
            <div class="pc-mobile-tabs" id="pcMobileTabs" role="tablist" aria-label="Secciones del patrón">
              <button type="button" data-pc-tab="params" role="tab" aria-selected="false">Parámetros</button>
              <button type="button" data-pc-tab="pattern" class="active" role="tab" aria-selected="true">Patrón</button>
              <button type="button" data-pc-tab="test" role="tab" aria-selected="false">Prueba</button>
            </div>
            <div class="pc-workspace">
              <div class="pc-stage-wrap">
                <div class="pc-stage" id="pcStage">
                  <canvas id="pcCanvas" width="256" height="256" aria-label="Lienzo del patrón de pincel"></canvas>
                  <canvas id="pcTestCanvas" class="hidden" width="256" height="256" aria-label="Lienzo de prueba de trazo"></canvas>
                  <span class="pc-stage-tip" id="pcStageTip">Editar patrón</span>
                </div>
                <p class="pc-mode-hint" id="pcModeHint">Editar patrón: lo que dibujes se convertirá en la punta del pincel.</p>
              </div>
              <aside class="pc-side">
                <div class="pc-side-card pc-preview-card">
                  <div class="pc-preview-head"><span>Pincel de prueba</span><em id="pcPreviewMeta">—</em></div>
                  <canvas id="pcPreview" width="340" height="96"></canvas>
                  <div class="pc-stamp-row"><canvas id="pcStampPreview" width="86" height="86"></canvas><div><strong id="pcStampName">Punta del pincel</strong><small id="pcStampMeta">Se repite a lo largo del trazo.</small></div></div>
                </div>
                <div class="pc-side-card pc-tile-card">
                  <div class="pc-preview-head"><span>Mosaico / repetición</span><em>Patrón + alineación</em></div>
                  <canvas id="pcTilePreview" width="180" height="180"></canvas>
                </div>
                <div class="pc-side-card pc-params-card">
                  <div class="pc-preview-head"><span>Parámetros del patrón</span></div>
                  <label class="pc-mini-field"><span>Escala</span><input id="pcPatternScale" type="range" min="25" max="400" step="5" value="100"><output id="pcPatternScaleVal">100%</output></label>
                  <label class="pc-mini-field"><span>Ángulo</span><input id="pcPatternAngle" type="range" min="-180" max="180" step="1" value="0"><output id="pcPatternAngleVal">0°</output></label>
                  <label class="pc-mini-field pc-mini-select"><span>Forma rápida</span>
                    <select id="pcQuickForm">
                      <option value="">Elegir forma…</option>
                      <option value="dots">Lunares</option>
                      <option value="grid">Cuadrícula</option>
                      <option value="stripes">Rayas</option>
                      <option value="checker">Tablero</option>
                      <option value="stars">Estrellas</option>
                      <option value="hearts">Corazones</option>
                      <option value="waves">Ondas</option>
                      <option value="rings">Aros</option>
                      <option value="noise">Ruido</option>
                    </select>
                  </label>
                </div>
              </aside>
            </div>
            <div class="pc-bottom" id="pcBottomBar">
              <div class="pc-bottom-row pc-bottom-tools">
                <button type="button" class="pc-bar-back" id="pcBottomBackBtn" title="Atrás" aria-label="Atrás"><svg><use href="#i-chevron-left"></use></svg><span>Atrás</span></button>
                <div class="pc-tool-toggles">
                  <button type="button" class="pc-tool active" id="pcDrawBtn" title="Pincel" aria-label="Pincel"><svg><use href="#i-brush"></use></svg></button>
                  <button type="button" class="pc-tool" id="pcEraseBtn" title="Borrador" aria-label="Borrador"><svg><use href="#i-eraser"></use></svg></button>
                  <label class="pc-color" id="pcColorWrap" title="Color actual"><input type="color" id="pcColor" value="#1b1f24" aria-label="Color actual"></label>
                </div>
                <div class="pc-history-btns">
                  <button type="button" class="pc-tool pc-undo" id="pcUndoBtn" title="Deshacer" aria-label="Deshacer" disabled><svg><use href="#i-undo"></use></svg></button>
                  <button type="button" class="pc-tool pc-redo" id="pcRedoBtn" title="Rehacer" aria-label="Rehacer" disabled><svg><use href="#i-redo"></use></svg></button>
                </div>
                <div class="pc-mode-seg" role="group" aria-label="Modo de edición">
                  <button type="button" id="pcModeEdit" class="active">Editar patrón</button>
                  <button type="button" id="pcModeTest">Probar trazo</button>
                </div>
                <button type="button" class="pc-base-btn hidden" id="pcBaseColorBtn" title="Color base del patrón" aria-haspopup="dialog" aria-expanded="false">
                  <span class="pc-base-swatch" id="pcBaseColorSwatch"></span><span>Color base</span>
                </button>
              </div>
              <div class="pc-bottom-row pc-bottom-sliders">
                <label class="pc-slider"><span>Grosor</span><button type="button" data-pcstep="size" data-delta="-2" aria-label="Reducir grosor">−</button><input id="pcBrushSize" type="range" min="1" max="140" step="1" value="36"><button type="button" data-pcstep="size" data-delta="2" aria-label="Aumentar grosor">+</button><output id="pcBrushSizeVal">36</output></label>
                <label class="pc-slider"><span>Opacidad</span><button type="button" data-pcstep="opacity" data-delta="-5" aria-label="Reducir opacidad">−</button><input id="pcBrushOpacity" type="range" min="5" max="100" step="1" value="100"><button type="button" data-pcstep="opacity" data-delta="5" aria-label="Aumentar opacidad">+</button><output id="pcBrushOpacityVal">100%</output></label>
              </div>
            </div>
            <div class="pc-base-pop hidden" id="pcBaseColorPop" role="dialog" aria-label="Configuración del color base">
              <div class="pc-base-pop-head"><strong>Configuración del color base</strong><button type="button" id="pcBasePopClose" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
              <div class="pc-base-preview"><span id="pcBasePreviewSwatch"></span><output id="pcBaseHexOut">#1b1f24</output></div>
              <label class="pc-mini-field"><span>Tono</span><input id="pcBaseHue" type="range" min="0" max="360" step="1" value="0"><output id="pcBaseHueVal">0°</output></label>
              <label class="pc-mini-field"><span>Saturación</span><input id="pcBaseSat" type="range" min="0" max="100" step="1" value="0"><output id="pcBaseSatVal">0%</output></label>
              <label class="pc-mini-field"><span>Luminosidad</span><input id="pcBaseLum" type="range" min="0" max="100" step="1" value="0"><output id="pcBaseLumVal">0%</output></label>
            </div>
            <div class="pc-leave-menu hidden" id="pcLeaveMenu" role="menu">
              <button type="button" class="pc-leave-item" id="pcLeaveHelpCreate" role="menuitem"><svg><use href="#i-help"></use></svg><span>Cómo crear un patrón de pincel</span></button>
              <button type="button" class="pc-leave-item" id="pcLeaveAbout" role="menuitem"><svg><use href="#i-help"></use></svg><span>Acerca de las obras de patrón de pincel</span></button>
              <button type="button" class="pc-leave-item" id="pcLeaveHelp" role="menuitem"><svg><use href="#i-help"></use></svg><span>Cómo utilizar</span></button>
              <button type="button" class="pc-leave-item" id="pcLeaveSettings" role="menuitem"><svg><use href="#i-sliders"></use></svg><span>Ajustes</span></button>
              <button type="button" class="pc-leave-item" id="pcLeaveSave" role="menuitem"><svg><use href="#i-download"></use></svg><span>Guardar imagen</span></button>
              <button type="button" class="pc-leave-item" id="pcLeaveGallery" role="menuitem"><svg><use href="#i-chevron-left"></use></svg><span>Regresar a Mi Galería</span></button>
            </div>
            <div class="pc-help-panel hidden" id="pcHelpPanel" role="dialog" aria-label="Ayuda del patrón de pincel">
              <div class="pc-help-head"><strong id="pcHelpTitle">Cómo crear un patrón de pincel</strong><button type="button" id="pcHelpClose" aria-label="Cerrar ayuda"><svg><use href="#i-close"></use></svg></button></div>
              <div id="pcHelpBody"></div>
            </div>
          </section>
          <input type="file" id="pcFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
        </div>
        <div class="dialog-foot pc-foot" id="pcFoot">
          <button type="button" class="btn ghost" id="pcCancelBtn">Cancelar</button>
          <button type="button" class="btn primary" id="pcOkBtn">OK</button>
        </div>
      </dialog>
      <dialog id="pcRegisterDialog" class="dialog pc-register-dialog" aria-label="Confirmación">
        <div class="pc-register-body">
          <h3>Confirmación</h3>
          <p>El patrón de pincel se ha cargado y está listo para usarse. ¿Quieres registrar un pincel que has estado usando para un dibujo de prueba como pincel personalizado?</p>
          <div class="pc-register-actions">
            <button type="button" class="btn ghost" id="pcRegisterCancel">Cancelar</button>
            <button type="button" class="btn primary" id="pcRegisterOk">Aceptar</button>
          </div>
        </div>
      </dialog>`);
  }
  function pcSyncTemplateButton() {
    const sel = $('pcTemplate');
    const tpl = pcTpl(sel ? sel.value : pcState.template);
    if ($('pcTemplateBtnName')) $('pcTemplateBtnName').textContent = tpl.name;
    const cv = $('pcTemplateBtnPrev');
    if (cv) { const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); pcPaintTemplate(tpl.id, cv, '#1c2029'); }
  }
  function pcRenderTemplateList() {
    const list = $('pcTemplateList'); if (!list) return;
    const q = (pcState.pickerQuery || '').trim().toLowerCase();
    const sel = $('pcTemplate')?.value || pcState.template;
    const items = PC_TEMPLATES.filter((t) => !q || (pcTplLabel(t) + ' ' + t.name + ' ' + (t.category || '')).toLowerCase().includes(q));
    list.innerHTML = '';
    if (!items.length) {
      const d = document.createElement('div'); d.className = 'pc-picker-empty'; d.textContent = 'Sin plantillas que coincidan.'; list.appendChild(d); return;
    }
    items.forEach((t) => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'pc-picker-item' + (t.id === sel ? ' active' : '');
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', t.id === sel ? 'true' : 'false');
      const cv = document.createElement('canvas'); cv.width = cv.height = 38; cv.className = 'pc-picker-prev';
      pcPaintTemplate(t.id, cv, '#1c2029');
      const info = document.createElement('span'); info.className = 'pc-picker-info';
      const cat = document.createElement('small'); cat.textContent = (t.category || 'Básico') + ' >';
      const nm = document.createElement('strong'); nm.textContent = t.name;
      info.append(cat, nm);
      const sz = document.createElement('span'); sz.className = 'pc-picker-size'; sz.textContent = (Number(t.size) || 40).toFixed(1);
      b.append(cv, info, sz);
      b.addEventListener('click', () => pcPickTemplate(t.id));
      list.appendChild(b);
    });
  }
  function pcSyncPicker() {
    const picker = $('pcTemplatePicker'), btn = $('pcTemplateBtn');
    if (picker) picker.classList.toggle('hidden', !pcState.pickerOpen);
    if (btn) btn.setAttribute('aria-expanded', pcState.pickerOpen ? 'true' : 'false');
    if (pcState.pickerOpen) pcRenderTemplateList();
  }
  function pcPickTemplate(id) {
    const sel = $('pcTemplate');
    const tpl = pcTpl(id);
    if (sel) sel.value = tpl.id;
    pcState.template = tpl.id;
    pcState.pickerOpen = false;
    pcSyncPicker(); pcSyncTemplateButton();
  }
  function pcSyncChrome() {
    const setup = $('pcSetup'), editor = $('pcEditor'); if (!setup || !editor) return;
    const dlg = $('patternCreatorDialog');
    const inSetup = pcState.step === 'setup';
    const pcDlg = $('patternCreatorDialog');
    if (pcDlg) {
      pcDlg.classList.toggle('pc-setup-mode', inSetup);
      pcDlg.classList.toggle('pc-edit-mode', !inSetup && pcState.mode === 'edit');
      pcDlg.classList.toggle('pc-test-mode', !inSetup && pcState.mode === 'test');
      pcDlg.classList.toggle('pc-tab-params', !inSetup && pcState.mobileTab === 'params');
      pcDlg.classList.toggle('pc-tab-pattern', !inSetup && pcState.mobileTab === 'pattern');
      pcDlg.classList.toggle('pc-tab-test', !inSetup && pcState.mobileTab === 'test');
      pcDlg.classList.toggle('pc-color-type', pcState.type === 'color');
    }
    setup.classList.toggle('hidden', !inSetup);
    editor.classList.toggle('hidden', inSetup);
    $('pcFoot')?.classList.toggle('hidden', !inSetup);
    const head = $('pcHeading'), sub = $('pcSub');
    if (head) head.textContent = inSetup ? 'Crear patrón de pincel' : (pcState.mode === 'test' ? 'Probar trazo' : 'Editar patrón');
    if (sub) sub.textContent = inSetup ? '' : `${pcTpl(pcState.template).name} · ${pcTypeName(pcState.type)} · ${pcState.size} x ${pcState.size}`;
    const bl = $('pcBackLabel'); if (bl) bl.textContent = 'Atrás';
    const ok = $('pcOkBtn'); if (ok) ok.textContent = inSetup ? 'Aceptar' : 'Aplicar patrón';
    if (inSetup) {
      pcSyncTemplateButton(); pcSyncPicker();
      return;
    }
    if (dlg) {
      dlg.classList.toggle('pc-base-open', pcState.basePopOpen && pcState.type === 'color');
      dlg.classList.toggle('pc-leave-open', pcState.leaveMenuOpen);
    }
    const sz = $('pcBrushSize'), op = $('pcBrushOpacity'), col = $('pcColor');
    if (sz) { if (document.activeElement !== sz) sz.value = String(pcState.sizeVal); sz.style.setProperty('--fill', clamp((pcState.sizeVal - 1) / 139 * 100, 0, 100) + '%'); }
    if ($('pcBrushSizeVal')) $('pcBrushSizeVal').textContent = String(pcState.sizeVal);
    if (op) { if (document.activeElement !== op) op.value = String(pcState.opacity); op.style.setProperty('--fill', clamp(pcState.opacity, 0, 100) + '%'); }
    if ($('pcBrushOpacityVal')) $('pcBrushOpacityVal').textContent = pcState.opacity + '%';
    if (col) col.value = pcState.color;
    const baseBtn = $('pcBaseColorBtn');
    if (baseBtn) baseBtn.classList.toggle('hidden', pcState.type !== 'color');
    if ($('pcBaseColorSwatch')) $('pcBaseColorSwatch').style.background = pcState.baseColor || '#ffffff';
    if ($('pcBasePreviewSwatch')) $('pcBasePreviewSwatch').style.background = pcState.baseColor || '#ffffff';
    if ($('pcBaseHexOut')) $('pcBaseHexOut').textContent = (pcState.baseColor || '#ffffff').toUpperCase();
    $('pcBaseColorPop')?.classList.toggle('hidden', !(pcState.basePopOpen && pcState.type === 'color'));
    $('pcBaseColorBtn')?.setAttribute('aria-expanded', pcState.basePopOpen && pcState.type === 'color' ? 'true' : 'false');
    $('pcLeaveMenu')?.classList.toggle('hidden', !pcState.leaveMenuOpen);
    $('pcHelpPanel')?.classList.toggle('hidden', !pcState.helpOpen);
    $('pcDrawBtn')?.classList.toggle('active', pcState.tool === 'draw');
    $('pcEraseBtn')?.classList.toggle('active', pcState.tool === 'erase');
    $('pcModeEdit')?.classList.toggle('active', pcState.mode === 'edit');
    $('pcModeTest')?.classList.toggle('active', pcState.mode === 'test');
    if ($('pcStageTip')) $('pcStageTip').textContent = pcState.mode === 'test' ? 'Probar trazo' : (pcState.tool === 'erase' ? 'Borrador de patrón' : 'Editar patrón');
    if ($('pcModeHint')) $('pcModeHint').textContent = pcState.mode === 'test'
      ? 'Probar trazo: dibuja en el lienzo para ver cómo queda el pincel con este patrón.'
      : 'Editar patrón: lo que dibujes se convertirá en la punta del pincel.';
    if ($('pcStampName')) $('pcStampName').textContent = pcTpl(pcState.template).name;
    if ($('pcStampMeta')) $('pcStampMeta').textContent = `${pcTypeName(pcState.type)} · ${pcState.size} px`;
    const sc = $('pcPatternScale'), an = $('pcPatternAngle');
    if (sc) { if (document.activeElement !== sc) sc.value = String(pcState.scale); sc.style.setProperty('--pc-fill', clamp((pcState.scale - 25) / 375 * 100, 0, 100) + '%'); }
    if (an) { if (document.activeElement !== an) an.value = String(pcState.angle); an.style.setProperty('--pc-fill', clamp((pcState.angle + 180) / 360 * 100, 0, 100) + '%'); }
    if ($('pcPatternScaleVal')) $('pcPatternScaleVal').textContent = pcState.scale + '%';
    if ($('pcPatternAngleVal')) $('pcPatternAngleVal').textContent = pcState.angle + '°';
    dlg.querySelectorAll('[data-pc-tab]').forEach((b) => {
      const on = b.dataset.pcTab === pcState.mobileTab;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const cv = pcCanvasEl(), tcv = pcTestCanvasEl();
    if (cv) cv.classList.toggle('hidden', pcState.mode === 'test');
    if (tcv) tcv.classList.toggle('hidden', pcState.mode !== 'test');
    pcUpdateHistoryButtons();
  }
  function pcUpdateHistoryButtons() {
    const isTest = pcState.mode === 'test';
    const u = $('pcUndoBtn'), r = $('pcRedoBtn');
    if (u) u.disabled = (isTest ? pcState.testUndo.length : pcState.editUndo.length) === 0;
    if (r) r.disabled = (isTest ? pcState.testRedo.length : pcState.editRedo.length) === 0;
  }
  function pcPushEditUndo() {
    const cv = pcCanvasEl(); if (!cv) return;
    try {
      pcState.editUndo.push(cv.toDataURL('image/png'));
      if (pcState.editUndo.length > 20) pcState.editUndo.shift();
      pcState.editRedo.length = 0;
    } catch (e) {}
    pcUpdateHistoryButtons();
  }
  function pcPushTestUndo() {
    try {
      pcState.testUndo.push(JSON.stringify(pcState.strokes));
      if (pcState.testUndo.length > 20) pcState.testUndo.shift();
      pcState.testRedo.length = 0;
    } catch (e) {}
    pcUpdateHistoryButtons();
  }
  function pcUndo() {
    if (pcState.mode === 'test') {
      if (!pcState.testUndo.length) return;
      try { pcState.testRedo.push(JSON.stringify(pcState.strokes)); } catch (e) {}
      const prev = pcState.testUndo.pop();
      try { pcState.strokes = JSON.parse(prev || '[]'); } catch (e) { pcState.strokes = []; }
      pcRenderTest(); pcUpdatePreviews(); pcUpdateHistoryButtons(); return;
    }
    const cv = pcCanvasEl(); if (!cv || !pcState.editUndo.length) return;
    const current = cv.toDataURL('image/png');
    const prev = pcState.editUndo.pop(); pcState.editRedo.push(current);
    pcLoadInto(cv, prev, () => { pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest(); pcUpdateHistoryButtons(); });
    pcUpdateHistoryButtons();
  }
  function pcRedo() {
    if (pcState.mode === 'test') {
      if (!pcState.testRedo.length) return;
      try { pcState.testUndo.push(JSON.stringify(pcState.strokes)); } catch (e) {}
      const next = pcState.testRedo.pop();
      try { pcState.strokes = JSON.parse(next || '[]'); } catch (e) { pcState.strokes = []; }
      pcRenderTest(); pcUpdatePreviews(); pcUpdateHistoryButtons(); return;
    }
    const cv = pcCanvasEl(); if (!cv || !pcState.editRedo.length) return;
    const current = cv.toDataURL('image/png');
    const next = pcState.editRedo.pop(); pcState.editUndo.push(current);
    pcLoadInto(cv, next, () => { pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest(); pcUpdateHistoryButtons(); });
    pcUpdateHistoryButtons();
  }
  function pcDrawPatternTiles(ctx, destW, destH, scale, angle) {
    const pcv = pcCanvasEl(); if (!pcv) return false;
    const base = Math.min(destW, destH);
    const t = Math.max(4, base * clamp((scale == null ? 100 : +scale) / 100, 0.15, 6));
    ctx.save(); ctx.translate(destW / 2, destH / 2); ctx.rotate(((Number(angle) || 0) * Math.PI) / 180);
    const nn = Math.ceil(Math.max(destW, destH) / t) + 2;
    for (let gy = -nn; gy <= nn; gy++) for (let gx = -nn; gx <= nn; gx++) {
      ctx.drawImage(pcv, gx * t - t / 2, gy * t - t / 2, t, t);
    }
    ctx.restore(); return true;
  }
  function pcBuildStamp(px) {
    const size = Math.max(4, Math.round(px || 64));
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const tpl = pcTpl(pcState.template);
    const color = pcState.color || '#1b1f24';
    pcDrawTplShape(ctx, size / 2, size / 2, size * 0.46, tpl.preset === 'blank' ? 'round' : tpl.preset, color);
    const pcv = pcCanvasEl();
    if (!pcv || !pcHasInk(pcv)) return c;
    const pimg = document.createElement('canvas'); pimg.width = pimg.height = size;
    const pctx = pimg.getContext('2d');
    pcDrawPatternTiles(pctx, size, size, pcState.scale, pcState.angle);
    const bimg = ctx.getImageData(0, 0, size, size); const bd = bimg.data;
    const pdat = pctx.getImageData(0, 0, size, size).data;
    // El patrón ES la punta del pincel (no se recorta con la forma de la plantilla)
    if (pcState.type === 'color') {
      for (let i = 0; i < bd.length; i += 4) bd[i + 3] = 255;
      if (K.tintPatternPixels) {
        K.tintPatternPixels(pdat, bd, pcState.color || '#1b1f24', pcState.baseColor || '#1b1f24');
      } else {
        for (let i = 0; i < bd.length; i += 4) {
          const pa = pdat[i + 3] / 255;
          if (pa <= 0) { bd[i + 3] = 0; continue; }
          bd[i] = pdat[i]; bd[i + 1] = pdat[i + 1]; bd[i + 2] = pdat[i + 2];
          bd[i + 3] = Math.round(255 * pa);
        }
      }
    } else {
      const rgb = K.hexToRgb ? K.hexToRgb(pcState.color || '#1b1f24') : [27, 31, 36];
      for (let i = 0; i < bd.length; i += 4) {
        bd[i] = rgb[0]; bd[i + 1] = rgb[1]; bd[i + 2] = rgb[2];
        bd[i + 3] = pdat[i + 3];
      }
    }
    ctx.putImageData(bimg, 0, 0);
    return c;
  }
  function pcUpdatePreviews() {
    if (pcState.step !== 'editor') return;
    const data = pcHasInk(pcCanvasEl()) ? pcCanvasEl().toDataURL('image/png') : '';
    const tpl = pcTpl(pcState.template);
    const meta = $('pcPreviewMeta');
    if (meta) meta.textContent = `${tpl.name} · ${pcState.size} x ${pcState.size}`;
    const base = pcState.type === 'color' ? (pcState.baseColor || pcState.color) : '#ffffff';
    const snap = Object.assign({}, DYN_DEFAULTS, {
      size: Math.max(12, tpl.size), opacity: 1, hardness: tpl.hardness, shape: tpl.shape, stabilizer: 0, pressure: false,
      texture: tpl.id === 'pencil' ? 'grain' : 'none', type: 'pluma', brushType: 'mono',
      patternData: data, patternMode: pcState.type, patternBase: base,
      patternScale: pcState.scale, patternAngle: pcState.angle, patternRotate: false
    });
    const pv = $('pcPreview');
    if (pv) {
      // Vista previa real del trazo con el patrón, el color actual y el color base
      const c = pv.getContext('2d'); const W = pv.width, H = pv.height;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#f4f3f0'; c.fillRect(0, 0, W, H);
      const st = pcBuildStamp(64);
      const rr = Math.max(7, Math.min(H * 0.34, (Number(tpl.size) || 34) * 0.5));
      const steps = 96;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps; const x = 14 + t * (W - 28); const y = H / 2 + Math.sin(t * Math.PI * 2.2) * H * 0.2;
        c.drawImage(st, x - rr, y - rr, rr * 2, rr * 2);
      }
    }
    const sv = $('pcStampPreview');
    if (sv) {
      const c = sv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, sv.width, sv.height);
      const st = pcBuildStamp(86); c.drawImage(st, 0, 0, sv.width, sv.height);
    }
    const tv = $('pcTilePreview');
    if (tv) {
      const c = tv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, tv.width, tv.height);
      if (data) {
        const tileBase = Math.min(tv.width, tv.height) * 0.5;
        const t = Math.max(6, tileBase * clamp(pcState.scale / 100, 0.2, 4));
        c.save(); c.translate(tv.width / 2, tv.height / 2); c.rotate((pcState.angle * Math.PI) / 180);
        const nn = Math.ceil(Math.max(tv.width, tv.height) / t) + 2;
        for (let gy = -nn; gy <= nn; gy++) for (let gx = -nn; gx <= nn; gx++) c.drawImage(pcCanvasEl(), gx * t - t / 2, gy * t - t / 2, t, t);
        c.restore();
      }
    }
  }
  function pcRenderTest() {
    const cv = pcTestCanvasEl(); if (!cv) return;
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    const stamp = pcBuildStamp(64);
    const scale = W / 256; const r = Math.max(1, (pcState.sizeVal * scale) / 2);
    const spacing = Math.max(0.8, r * 0.2); const alpha = clamp(pcState.opacity / 100, 0.05, 1);
    for (const pts of pcState.strokes) {
      if (!pts || !pts.length) continue;
      ctx.globalAlpha = alpha;
      if (pts.length === 1) { ctx.drawImage(stamp, pts[0].x - r, pts[0].y - r, r * 2, r * 2); continue; }
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i]; const dx = b.x - a.x, dy = b.y - a.y; const dist = Math.hypot(dx, dy);
        if (dist < 0.001) { ctx.drawImage(stamp, b.x - r, b.y - r, r * 2, r * 2); continue; }
        const n = Math.max(1, Math.ceil(dist / spacing));
        for (let k = 0; k <= n; k++) { const u = k / n; const x = a.x + dx * u, y = a.y + dy * u; ctx.drawImage(stamp, x - r, y - r, r * 2, r * 2); }
      }
    }
    ctx.globalAlpha = 1;
  }
  function pcSetMode(mode) {
    pcState.mode = mode === 'test' ? 'test' : 'edit';
    pcState.basePopOpen = false; pcState.leaveMenuOpen = false; pcState.helpOpen = false;
    if (pcState.mode === 'test') { pcState.strokes = []; pcState.testUndo = []; pcState.testRedo = []; pcRenderTest(); }
    pcSyncChrome();
  }
  function pcOpenSetup(pre) {
    injectPatternCreator();
    pcState.step = 'setup'; pcState.mode = 'edit'; pcState.drawing = null; pcState.pickerOpen = false; pcState.pickerQuery = '';
    const tplSel = $('pcTemplate'), tySel = $('pcType'), szSel = $('pcSize');
    const wantTpl = pcTpl((pre && pre.template) || pcState.template || 'light-diamond').id;
    if (tplSel) tplSel.value = wantTpl;
    if (tySel) tySel.value = (pre && pre.type) || pcState.type || 'mono';
    if (szSel) szSel.value = String((pre && pre.size) || pcState.size || 256);
    pcState.template = tplSel ? tplSel.value : wantTpl;
    pcState.type = tySel ? tySel.value : pcState.type;
    pcState.size = szSel ? +szSel.value : pcState.size;
    if ($('pcTemplateSearch')) $('pcTemplateSearch').value = '';
    pcSyncChrome();
  }
  function pcReadSetup() {
    const tplSel = $('pcTemplate'), tySel = $('pcType'), szSel = $('pcSize');
    if (tplSel) pcState.template = pcTpl(tplSel.value).id;
    if (tySel) pcState.type = ['mono', 'color', 'texture', 'blur'].includes(tySel.value) ? tySel.value : 'mono';
    if (szSel) pcState.size = [256, 512, 1024].includes(+szSel.value) ? +szSel.value : 256;
  }
  function pcOpenEditor(opts) {
    injectPatternCreator();
    opts = opts || {};
    const size = [256, 512, 1024].includes(+opts.size) ? +opts.size : 256;
    pcState.step = 'editor'; pcState.mode = 'edit'; pcState.tool = 'draw'; pcState.size = size;
    pcState.type = ['mono', 'color', 'texture', 'blur'].includes(opts.type) ? opts.type : 'mono';
    pcState.template = pcTpl(opts.template).id;
    const ink = /^#[0-9a-f]{6}$/i.test(opts.color || '') ? opts.color : '#1b1f24';
    pcState.color = ink;
    pcState.baseColor = /^#[0-9a-f]{6}$/i.test(opts.baseColor || '') ? opts.baseColor : ink;
    pcState.sizeVal = clamp(Math.round(+opts.sizeVal || 36), 1, 140); pcState.opacity = clamp(Math.round(+opts.opacity || 100), 5, 100);
    pcState.scale = clamp(Math.round(+(opts.scale == null ? 100 : opts.scale)), 25, 400);
    pcState.angle = clamp(Math.round(+(opts.angle || 0)), -180, 180);
    pcState.mobileTab = opts.mobileTab || 'pattern';
    pcState.strokes = []; pcState.drawing = null;
    pcState.editUndo = []; pcState.editRedo = []; pcState.testUndo = []; pcState.testRedo = [];
    pcState.basePopOpen = false; pcState.leaveMenuOpen = false; pcState.helpOpen = false; pcState.pickerOpen = false;
    const cv = pcCanvasEl(), tcv = pcTestCanvasEl();
    if (cv) { cv.width = cv.height = size; }
    if (tcv) { tcv.width = tcv.height = size; }
    if (opts.data) pcLoadInto(cv, opts.data, () => { if (pcState.step === 'editor') { pcUpdatePreviews(); pcRenderTest(); pcSyncChrome(); } });
    else pcPaintTemplate(pcState.template, cv);
    pcSetMode('edit');
    pcUpdatePreviews(); pcRenderTest(); pcSyncChrome();
  }
  function pcImageToCanvas(src, size, mode) {
    const N = size, sw = src.width || src.naturalWidth || 0, sh = src.height || src.naturalHeight || 0;
    if (!(sw > 0 && sh > 0)) return null;
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = N;
    const tc = tmp.getContext('2d', { willReadFrequently: true });
    const side = Math.min(sw, sh), sx = (sw - side) / 2, sy = (sh - side) / 2;
    try { tc.drawImage(src, sx, sy, side, side, 0, 0, N, N); } catch (e) { return null; }
    if (mode === 'color') {
      try {
        const img = tc.getImageData(0, 0, N, N); const d = img.data; let opaque = true;
        for (let i = 3; i < d.length; i += 4) { if (d[i] < 250) { opaque = false; break; } }
        if (opaque) {
          for (let i = 0; i < d.length; i += 4) {
            const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
            if (lum > 242 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 20) d[i + 3] = 0;
          }
          tc.putImageData(img, 0, 0);
        }
      } catch (e) {}
      return tmp;
    }
    try {
      const img = tc.getImageData(0, 0, N, N); const d = img.data;
      let sumA = 0, sumLum = 0;
      for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a > 0) { sumA += a; sumLum += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) * a; } }
      const opaqueRatio = sumA / (255 * N * N);
      const avgLum = sumA > 0 ? sumLum / sumA : 128;
      const useDark = avgLum > 128;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3] / 255;
        const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        let mask = opaqueRatio < 0.08 ? 255 : (useDark ? (255 - lum) : lum);
        const v = Math.round(mask * a);
        d[i] = 27; d[i + 1] = 35; d[i + 2] = 45; d[i + 3] = v;
      }
      tc.putImageData(img, 0, 0);
    } catch (e) {}
    return tmp;
  }
  function pcApplyImage(src) {
    const cv = pcCanvasEl(); if (!cv || !src) return;
    const out = pcImageToCanvas(src, cv.width, pcState.type);
    if (!out) { toast('No se pudo leer la imagen'); return; }
    pcPushEditUndo();
    const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(out, 0, 0);
    pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest();
  }
  function pcDrawPreset(kind) {
    const cv = pcCanvasEl(); if (!cv) return;
    pcPushEditUndo();
    const N = cv.width, u = N / 512, ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, N, N);
    const color = pcState.color || '#1b1f24';
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const star = (cx, cy, R, r) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 === 0 ? R : r; const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath(); ctx.fill();
    };
    const heart = (cx, cy, s) => {
      ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
      ctx.beginPath(); ctx.moveTo(0, 8.6); ctx.bezierCurveTo(-14.5, -2.2, -11, -11.2, -5, -10.4); ctx.bezierCurveTo(-2.2, -10.1, 0, -7.7, 0, -5.6); ctx.bezierCurveTo(0, -7.7, 2.2, -10.1, 5, -10.4); ctx.bezierCurveTo(11, -11.2, 14.5, -2.2, 0, 8.6);
      ctx.fill(); ctx.restore();
    };
    if (kind === 'dots') {
      for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) { const cx = N * (0.125 + gx * 0.25) + (gy % 2 ? 0 : N * 0.125), cy = N * (0.125 + gy * 0.25); ctx.beginPath(); ctx.arc(cx, cy, N * 0.042, 0, Math.PI * 2); ctx.fill(); }
    } else if (kind === 'grid') {
      ctx.lineWidth = 6 * u; for (let i = 0; i <= N; i += N / 4) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(N, i); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, N); ctx.stroke(); }
    } else if (kind === 'stripes') {
      ctx.lineWidth = 7 * u; for (let i = -N; i < N * 2; i += 26 * u) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + N, N); ctx.stroke(); }
    } else if (kind === 'checker') {
      const cell = N / 4; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * cell, y * cell, cell, cell);
    } else if (kind === 'stars') {
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) star(N * (0.27 + gx * 0.46), N * (0.27 + gy * 0.46), N * 0.11, N * 0.046);
    } else if (kind === 'hearts') {
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) heart(N * (0.27 + gx * 0.46), N * (0.27 + gy * 0.46), (N / 512) * 12);
    } else if (kind === 'waves') {
      ctx.lineWidth = 6 * u; for (let y = 0; y < N; y += N / 8) { ctx.beginPath(); for (let x = 0; x <= N; x += 4 * u) { const yy = y + Math.sin((x / N) * Math.PI * 2 * 2) * N * 0.035; if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); } ctx.stroke(); }
    } else if (kind === 'rings') {
      ctx.lineWidth = 6 * u; for (let k = 1; k <= 5; k++) { ctx.beginPath(); ctx.arc(N / 2, N / 2, (N * 0.085) * k, 0, Math.PI * 2); ctx.stroke(); }
    } else if (kind === 'noise') {
      let seed = 20260318; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const cell = Math.max(2, Math.round(4 * u));
      for (let y = 0; y < N; y += cell) for (let x = 0; x < N; x += cell) if (rnd() < 0.56) ctx.fillRect(x, y, cell, cell);
    }
    pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest();
  }
  function pcUseCurrentCanvas() {
    const doc = K.state.doc; if (!doc) { toast('No hay lienzo abierto'); return; }
    let src = null;
    try { src = K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: true }); } catch (e) {}
    if (!src) { const l = K.activeLayer(); src = l && l.canvas ? l.canvas : null; }
    if (!src) { toast('No se pudo leer el lienzo'); return; }
    pcApplyImage(src); toast('Lienzo actual convertido en patrón');
  }
  function pcApplyToBrushEditor() {
    const cv = pcCanvasEl();
    if (!cv || !pcHasInk(cv)) { toast('Dibuja algo en el patrón antes de aplicarlo'); return; }
    const data = cv.toDataURL('image/png');
    const setv = (id, v) => { const el = $(id); if (el) el.value = v; };
    const tpl = pcTpl(pcState.template);
    setv('bePatternData', data); setv('bePatternMode', pcState.type); setv('bePatternBase', pcState.type === 'color' ? (pcState.baseColor || pcState.color) : '#ffffff');
    setv('bePatternSize', String(cv.width)); setv('bePatternTemplate', pcState.template);
    setv('bePatternScale', String(pcState.scale)); setv('bePatternAngle', String(pcState.angle));
    setv('bePatternSource', 'created');
    setv('bePatternName', 'original_brush_' + pcTemplateShort(tpl));
    const ps = $('bePatternScale'), pa = $('bePatternAngle');
    if (ps) ps.value = String(pcState.scale); if (pa) pa.value = String(pcState.angle);
    const tex = $('beTexture'); if (tex) tex.value = 'custom';
    try { $('pcRegisterDialog')?.close(); } catch (e) {}
    try { refreshBeOutputs(); } catch (e) {}
    beRefreshPatternTab();
    try { $('patternCreatorDialog').close(); } catch (e) {}
    drawBePreview(true);
    toast('Patrón aplicado al pincel');
  }
  function pcDownloadPattern() {
    const cv = pcCanvasEl();
    if (!cv || !pcHasInk(cv)) { toast('Dibuja algo en el patrón antes de guardarlo'); return; }
    const tpl = pcTpl(pcState.template);
    cv.toBlob((blob) => {
      if (!blob) { toast('No se pudo guardar la imagen'); return; }
      try { U.downloadBlob(blob, 'original_brush_' + pcTemplateShort(tpl) + '.png'); toast('Imagen del patrón guardada'); } catch (e) { toast('No se pudo guardar la imagen'); }
    }, 'image/png');
  }
  function pcShowHelp(kind) {
    const title = $('pcHelpTitle'), body = $('pcHelpBody');
    if (!title || !body) return;
    if (kind === 'about') {
      title.textContent = 'Acerca de las obras de patrón de pincel';
      body.innerHTML = '<p class="pc-help-text">Las obras de patrón de pincel se guardan como proyectos en <b>Mi galería</b> dentro de este dispositivo. Krea es 100 % local: no se suben a Internet, no se comparten con otros usuarios y no incluyen datos personales.</p>';
    } else if (kind === 'use') {
      title.textContent = 'Cómo utilizar';
      body.innerHTML = '<ol><li>En <b>Editar patrón</b> dibuja el motivo con el pincel, el borrador, los colores y las capas de Krea.</li><li>Pulsa <b>Dibujo de prueba</b> para pintar en un lienzo de prueba con el pincel resultante.</li><li>Si el tipo es <b>Patrón de pincel (Color)</b>, elige el <b>Color base</b> representativo del motivo.</li><li>Pulsa <b>Atrás → Regresar a Mi Galería</b> para guardar la obra y registrar el pincel como personalizado.</li></ol>';
    } else {
      title.textContent = 'Cómo crear un patrón de pincel';
      body.innerHTML = '<ol><li>Elige una <b>Plantilla</b> (por ejemplo, Diamante claro o Estrella) y pulsa <b>Aceptar</b>.</li><li>En <b>Editar patrón</b> dibuja o transforma el motivo sobre el lienzo transparente.</li><li>Cambia a <b>Dibujo de prueba</b> y pinta para comprobar cómo se repite el patrón.</li><li>Pulsa <b>Atrás → Regresar a Mi Galería</b>: el patrón se guarda como obra y se te pregunta si quieres registrar el pincel de prueba como pincel personalizado.</li></ol>';
    }
    pcState.leaveMenuOpen = false; pcState.helpOpen = true; pcSyncChrome();
  }
  async function savePatternWorkToGallery() {
    const cv = pcCanvasEl(); if (!cv || !pcHasInk(cv)) return null;
    const tpl = pcTpl(pcState.template);
    const blob = await new Promise((res) => { try { cv.toBlob(res, 'image/png'); } catch (e) { res(null); } });
    if (!blob) return null;
    const tc = document.createElement('canvas'); tc.width = tc.height = 192;
    try { const tctx = tc.getContext('2d'); tctx.imageSmoothingEnabled = true; tctx.drawImage(cv, 0, 0, 192, 192); } catch (e) {}
    const thumb = await new Promise((res) => { try { tc.toBlob(res, 'image/png'); } catch (e) { res(blob); } });
    const now = Date.now();
    const layer = { id: K.uid(), name: 'Patrón de pincel', visible: true, opacity: 1, blend: 'source-over', blob };
    let count = 0;
    try { const all = await K.dbGetAll(); count = (all || []).filter((r) => r && r.patternBrush).length; } catch (e) {}
    const record = {
      id: K.uid(), name: `Patrón de pincel ${count + 1} · ${tpl.name}`, width: cv.width, height: cv.height,
      background: null, dpi: 96, folder: null, activeLayerId: layer.id, updatedAt: now,
      layers: [layer], thumb: thumb || blob, anim: null, patternBrush: true
    };
    try { await K.dbPut(record); } catch (e) { console.warn('No se pudo guardar el patrón en la galería', e); return null; }
    return record;
  }

  function buildCustomBrushFromPattern() {
    const cv = pcCanvasEl(); if (!cv) return null;
    const tpl = pcTpl(pcState.template);
    const dataUrl = pcHasInk(cv) ? cv.toDataURL('image/png') : '';
    if (!dataUrl) return null;
    const baseName = tpl.id === 'blank' ? 'Pincel de patrón' : tpl.name;
    const dnow = new Date(); const pad2 = (n) => String(n).padStart(2, '0');
    const stamp = `${dnow.getFullYear()}/${pad2(dnow.getMonth() + 1)}/${pad2(dnow.getDate())} ${pad2(dnow.getHours())}:${pad2(dnow.getMinutes())}`;
    let name = `${baseName} ${stamp}`;
    let k = 1; while (customBrushes.some((b) => b.name === name)) { k++; name = `${baseName} ${stamp} (${k})`; }
    const base = pcState.type === 'color' ? (pcState.baseColor || pcState.color || '#ffffff') : '#ffffff';
    const snap = Object.assign({}, DYN_DEFAULTS, {
      name, category: 'Patrón', size: clamp(Math.round(tpl.size || 34), 1, 220), opacity: 1,
      hardness: tpl.hardness == null ? 1 : tpl.hardness, stabilizer: 30, pressure: true,
      shape: tpl.shape || 'round', type: 'pluma', brushType: 'mono', texture: 'custom',
      fadeInPct: 0, fadeOutPct: 0, fadeShape: 'linear', fadeForce: true, stabMode: 'realtime',
      patternData: dataUrl, patternMode: ['mono', 'color', 'texture', 'blur'].includes(pcState.type) ? pcState.type : 'mono', patternBase: base,
      patternSize: cv.width, patternTemplate: pcState.template, patternScale: pcState.scale, patternAngle: pcState.angle,
      patternRotate: false, followRotation: false, patternName: 'original_brush_' + pcTemplateShort(tpl), patternSource: 'created',
      builtin: false, minSize: 0.3, maxSize: 220, blend: 'source-over'
    });
    snap.id = K.uid();
    return snap;
  }
  function pcRequestRegister() {
    const cv = pcCanvasEl();
    if (!cv || !pcHasInk(cv)) { toast('Dibuja algo en el patrón antes de volver'); return; }
    const dlg = $('pcRegisterDialog');
    if (dlg && !dlg.open) { try { dlg.showModal(); } catch (e) { pcRegisterPattern(); } }
    else if (!dlg) pcRegisterPattern();
  }
  function pcRegisterPattern() {
    const snap = patMode.pendingRegistration || pcState.pendingRegistration || buildCustomBrushFromPattern();
    if (!snap) { toast('Dibuja algo en el patrón antes de registrarlo'); try { $('pcRegisterDialog')?.close(); } catch (e) {} return; }
    customBrushes.push(snap); persistCustomBrushes();
    brushUI.selectedCustom = snap.id; brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false;
    // Sincronizar el editor de pincel con el patrón recién creado (por si se abre después)
    const setv = (id, v) => { const el = $(id); if (el) el.value = v; };
    setv('bePatternData', snap.patternData); setv('bePatternMode', snap.patternMode); setv('bePatternBase', snap.patternBase);
    setv('bePatternSize', String(snap.patternSize)); setv('bePatternTemplate', snap.patternTemplate);
    setv('bePatternScale', String(snap.patternScale)); setv('bePatternAngle', String(snap.patternAngle));
    setv('bePatternSource', snap.patternSource); setv('bePatternName', snap.patternName);
    const tex = $('beTexture'); if (tex) tex.value = 'custom';
    pcState.pendingRegistration = null; patMode.pendingRegistration = null;
    try { applyLibraryBrush('custom', snap.id); } catch (e) {}
    try { $('pcRegisterDialog')?.close(); } catch (e) {}
    try { $('patternCreatorDialog')?.close(); } catch (e) {}
    try { $('brushEditorDialog')?.close(); } catch (e) {}
    renderBrushLibrary();
    try { if (K.el.galleryDialog && K.el.galleryDialog.open) K.renderGallery(); } catch (e) {}
    toast(`Pincel personalizado registrado: ${snap.name}`);
  }
  function pcBaseSyncFromPop() {
    const h = $('pcBaseHue'), s = $('pcBaseSat'), l = $('pcBaseLum');
    if (!h || !s || !l) return;
    const hex = pcHslToHex(+h.value, +s.value, +l.value);
    pcState.baseColor = hex;
    if ($('pcBasePreviewSwatch')) $('pcBasePreviewSwatch').style.background = hex;
    if ($('pcBaseHexOut')) $('pcBaseHexOut').textContent = hex.toUpperCase();
    if ($('pcBaseHueVal')) $('pcBaseHueVal').textContent = Math.round(+h.value) + '°';
    if ($('pcBaseSatVal')) $('pcBaseSatVal').textContent = Math.round(+s.value) + '%';
    if ($('pcBaseLumVal')) $('pcBaseLumVal').textContent = Math.round(+l.value) + '%';
    if ($('pcBaseColorSwatch')) $('pcBaseColorSwatch').style.background = hex;
    pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest();
  }
  function pcSyncBasePopFromState() {
    const hsl = pcHexToHsl(pcState.baseColor || '#ffffff');
    const h = $('pcBaseHue'), s = $('pcBaseSat'), l = $('pcBaseLum');
    if (h) h.value = String(hsl.h); if (s) s.value = String(hsl.s); if (l) l.value = String(hsl.l);
    if ($('pcBaseHueVal')) $('pcBaseHueVal').textContent = hsl.h + '°';
    if ($('pcBaseSatVal')) $('pcBaseSatVal').textContent = hsl.s + '%';
    if ($('pcBaseLumVal')) $('pcBaseLumVal').textContent = hsl.l + '%';
    if ($('pcBaseHexOut')) $('pcBaseHexOut').textContent = (pcState.baseColor || '#ffffff').toUpperCase();
    if ($('pcBasePreviewSwatch')) $('pcBasePreviewSwatch').style.background = pcState.baseColor || '#ffffff';
  }
  function bindPatternCreator() {
    const dlg = $('patternCreatorDialog'); if (!dlg || pcState.bound) return;
    pcState.bound = true;
    // --- Selector de plantilla (Select Brush) ---
    $('pcTemplateBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      pcState.pickerOpen = !pcState.pickerOpen;
      pcSyncPicker();
      if (pcState.pickerOpen) setTimeout(() => $('pcTemplateSearch')?.focus(), 30);
    });
    $('pcTemplateSearch')?.addEventListener('input', (e) => { pcState.pickerQuery = e.target.value || ''; pcRenderTemplateList(); });
    $('pcTemplatePickerClose')?.addEventListener('click', () => { pcState.pickerOpen = false; pcSyncPicker(); });
    $('pcTemplate')?.addEventListener('change', () => { pcState.template = pcTpl($('pcTemplate').value).id; pcSyncTemplateButton(); });
    $('pcTemplateList')?.addEventListener('pointerdown', (e) => e.stopPropagation());
    dlg.addEventListener('pointerdown', (e) => {
      if (pcState.pickerOpen && !e.target.closest('#pcTemplatePicker, #pcTemplateBtn')) { pcState.pickerOpen = false; pcSyncPicker(); }
      if (pcState.basePopOpen && !e.target.closest('#pcBaseColorPop, #pcBaseColorBtn')) { pcState.basePopOpen = false; pcSyncChrome(); }
      if (pcState.leaveMenuOpen && !e.target.closest('#pcLeaveMenu, #pcBackBtn, #pcBottomBackBtn')) { pcState.leaveMenuOpen = false; pcSyncChrome(); }
      if (!e.target.closest('#pcMoreMenu, #pcMoreBtn')) { $('pcMoreMenu')?.classList.add('hidden'); $('pcMoreBtn')?.setAttribute('aria-expanded', 'false'); }
    }, true);
    const closePcMenu = () => { $('pcMoreMenu')?.classList.add('hidden'); $('pcMoreBtn')?.setAttribute('aria-expanded', 'false'); };
    $('pcMoreBtn')?.addEventListener('click', (e) => {
      e.stopPropagation(); const m = $('pcMoreMenu'); if (!m) return;
      const open = m.classList.toggle('hidden') === false;
      $('pcMoreBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    $('pcMoreMenu')?.addEventListener('click', (e) => { if (e.target.closest('.pc-menu-item')) closePcMenu(); });
    // --- Atrás / salir ---
    const openLeaveMenu = () => {
      if (pcState.pickerOpen) { pcState.pickerOpen = false; pcSyncPicker(); return; }
      pcState.leaveMenuOpen = !pcState.leaveMenuOpen; pcState.basePopOpen = false; pcState.helpOpen = false; pcSyncChrome();
    };
    $('pcBackBtn')?.addEventListener('click', () => {
      if (pcState.step === 'editor') { openLeaveMenu(); return; }
      if (pcState.pickerOpen) { pcState.pickerOpen = false; pcSyncPicker(); return; }
      dlg.close();
    });
    $('pcBottomBackBtn')?.addEventListener('click', openLeaveMenu);
    $('pcCloseBtn')?.addEventListener('click', () => dlg.close());
    $('pcCancelBtn')?.addEventListener('click', () => dlg.close());
    $('pcLeaveHelpCreate')?.addEventListener('click', () => pcShowHelp('create'));
    $('pcLeaveAbout')?.addEventListener('click', () => pcShowHelp('about'));
    $('pcLeaveHelp')?.addEventListener('click', () => {
      pcState.leaveMenuOpen = false; pcSyncChrome();
      try { U.closePopups && U.closePopups(); } catch (e) {}
      const h = $('helpDialog'); if (h && !h.open) { try { h.showModal(); } catch (e) {} }
    });
    $('pcLeaveSettings')?.addEventListener('click', () => {
      pcState.leaveMenuOpen = false; pcSyncChrome();
      try { U.closePopups && U.closePopups(); } catch (e) {}
      try { window.KreaIO && window.KreaIO.openSettings && window.KreaIO.openSettings(); } catch (e) {}
    });
    $('pcHelpClose')?.addEventListener('click', () => { pcState.helpOpen = false; pcSyncChrome(); });
    $('pcLeaveSave')?.addEventListener('click', () => { pcState.leaveMenuOpen = false; pcSyncChrome(); pcDownloadPattern(); });
    $('pcLeaveGallery')?.addEventListener('click', async () => {
      pcState.leaveMenuOpen = false; pcSyncChrome();
      const cv = pcCanvasEl(); if (!cv || !pcHasInk(cv)) { toast('Dibuja algo en el patrón antes de regresar'); return; }
      pcState.pendingRegistration = buildCustomBrushFromPattern();
      const dlgP = $('patternCreatorDialog');
      try { await savePatternWorkToGallery(); } catch (e) { console.warn(e); }
      try { $('pcRegisterDialog')?.close(); } catch (e) {}
      try { dlgP?.close(); } catch (e) {}
      try { $('brushEditorDialog')?.close(); } catch (e) {}
      try { K.showHome(); } catch (e) {}
      try { await K.openGallery(); } catch (e) {}
      setTimeout(() => { const rg = $('pcRegisterDialog'); if (rg && !rg.open) { try { rg.showModal(); } catch (e) {} } }, 180);
    });
    $('pcRegisterCancel')?.addEventListener('click', () => { pcState.pendingRegistration = null; patMode.pendingRegistration = null; try { $('pcRegisterDialog')?.close(); } catch (e) {} });
    $('pcRegisterOk')?.addEventListener('click', () => { pcRegisterPattern(); });
    $('pcApplyToBrushBtn')?.addEventListener('click', () => pcApplyToBrushEditor());
    $('pcOkBtn')?.addEventListener('click', () => {
      if (pcState.step === 'setup') {
        pcReadSetup();
        const ink = K.state.color || '#1b1f24';
        const sessionOpts = {
          template: pcState.template, type: pcState.type, size: pcState.size,
          baseColor: pcState.type === 'color' ? ink : '#1b1f24', inkColor: ink,
          from: pcState.from || 'new'
        };
        pcState.pendingRegistration = null;
        patStartSession(sessionOpts);
      } else pcApplyToBrushEditor();
    });
    // --- Edición del patrón ---
    const posIn = (cv, e) => { const r = cv.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / Math.max(1, r.width) * cv.width, 0, cv.width), y: clamp((e.clientY - r.top) / Math.max(1, r.height) * cv.height, 0, cv.height) }; };
    const paintDab = (cv, a, b) => {
      const ctx = cv.getContext('2d'); const scale = cv.width / 256; const radius = Math.max(1, (pcState.sizeVal * scale) / 2);
      const alpha = clamp(pcState.opacity / 100, 0.05, 1);
      ctx.save(); ctx.globalCompositeOperation = pcState.tool === 'erase' ? 'destination-out' : 'source-over';
      ctx.globalAlpha = pcState.tool === 'erase' ? 1 : alpha; ctx.strokeStyle = pcState.color; ctx.fillStyle = pcState.color;
      ctx.lineWidth = radius * 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (b && (a.x !== b.x || a.y !== b.y)) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(a.x, a.y, radius, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    };
    const cv = pcCanvasEl();
    if (cv) {
      cv.addEventListener('pointerdown', (e) => {
        if (pcState.mode !== 'edit' || (e.button != null && e.button !== 0)) return;
        e.preventDefault(); pcPushEditUndo(); const p = posIn(cv, e); pcState.drawing = { id: e.pointerId, lx: p.x, ly: p.y };
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        paintDab(cv, p, null);
      });
      cv.addEventListener('pointermove', (e) => {
        if (!pcState.drawing || pcState.drawing.id !== e.pointerId) return;
        e.preventDefault(); const p = posIn(cv, e);
        paintDab(cv, { x: pcState.drawing.lx, y: pcState.drawing.ly }, p);
        pcState.drawing.lx = p.x; pcState.drawing.ly = p.y;
      });
      const endEdit = (e) => {
        if (!pcState.drawing || pcState.drawing.id !== e.pointerId) return;
        pcState.drawing = null; try { cv.releasePointerCapture(e.pointerId); } catch (err) {}
        pcUpdatePreviews();
      };
      cv.addEventListener('pointerup', endEdit); cv.addEventListener('pointercancel', endEdit);
    }
    const tcv = pcTestCanvasEl();
    if (tcv) {
      const scheduleTest = () => { if (pcState.testFrame) return; pcState.testFrame = requestAnimationFrame(() => { pcState.testFrame = 0; pcRenderTest(); }); };
      let tdraw = null;
      tcv.addEventListener('pointerdown', (e) => {
        if (pcState.mode !== 'test' || (e.button != null && e.button !== 0)) return;
        e.preventDefault(); pcPushTestUndo(); const p = posIn(tcv, e); tdraw = { id: e.pointerId, pts: [p] };
        pcState.strokes.push(tdraw.pts); try { tcv.setPointerCapture(e.pointerId); } catch (err) {}
        scheduleTest();
      });
      tcv.addEventListener('pointermove', (e) => {
        if (!tdraw || tdraw.id !== e.pointerId) return;
        e.preventDefault(); const p = posIn(tcv, e); const last = tdraw.pts[tdraw.pts.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) >= 1) { tdraw.pts.push(p); scheduleTest(); }
      });
      const endTest = (e) => {
        if (!tdraw || tdraw.id !== e.pointerId) return;
        tdraw = null; try { tcv.releasePointerCapture(e.pointerId); } catch (err) {}
        scheduleTest();
      };
      tcv.addEventListener('pointerup', endTest); tcv.addEventListener('pointercancel', endTest);
    }
    $('pcDrawBtn')?.addEventListener('click', () => { pcState.tool = 'draw'; pcSyncChrome(); });
    $('pcEraseBtn')?.addEventListener('click', () => { pcState.tool = 'erase'; pcSyncChrome(); });
    $('pcUndoBtn')?.addEventListener('click', pcUndo);
    $('pcRedoBtn')?.addEventListener('click', pcRedo);
    $('pcModeEdit')?.addEventListener('click', () => { pcState.mobileTab = 'pattern'; pcSetMode('edit'); });
    $('pcModeTest')?.addEventListener('click', () => { pcState.mobileTab = 'test'; pcSetMode('test'); });
    dlg.querySelectorAll('#pcMobileTabs [data-pc-tab]').forEach((tab) => tab.addEventListener('click', () => {
      const t = tab.dataset.pcTab || 'pattern';
      pcState.mobileTab = t;
      if (t === 'test') pcSetMode('test'); else if (t === 'pattern') pcSetMode('edit'); else { pcState.mode = 'edit'; pcSyncChrome(); pcUpdatePreviews(); }
    }));
    // --- Color base ---
    $('pcBaseColorBtn')?.addEventListener('click', (e) => {
      e.stopPropagation(); pcState.basePopOpen = !pcState.basePopOpen; pcState.leaveMenuOpen = false;
      pcSyncBasePopFromState(); pcSyncChrome();
    });
    $('pcBasePopClose')?.addEventListener('click', () => { pcState.basePopOpen = false; pcSyncChrome(); });
    ['pcBaseHue', 'pcBaseSat', 'pcBaseLum'].forEach((id) => $(id)?.addEventListener('input', pcBaseSyncFromPop));
    // --- Sliders y herramientas ---
    const setPcParam = (id, val, suffix) => { const el = $(id); if (el && document.activeElement !== el) el.value = String(val); const out = $(id + 'Val'); if (out) out.textContent = val + suffix; };
    $('pcPatternScale')?.addEventListener('input', (e) => {
      pcState.scale = clamp(Math.round(+e.target.value || 100), 25, 400);
      e.target.style.setProperty('--pc-fill', clamp((pcState.scale - 25) / 375 * 100, 0, 100) + '%');
      setPcParam('pcPatternScale', pcState.scale, '%'); pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest();
    });
    $('pcPatternAngle')?.addEventListener('input', (e) => {
      pcState.angle = clamp(Math.round(+e.target.value || 0), -180, 180);
      e.target.style.setProperty('--pc-fill', clamp((pcState.angle + 180) / 360 * 100, 0, 100) + '%');
      setPcParam('pcPatternAngle', pcState.angle, '°'); pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest();
    });
    $('pcQuickForm')?.addEventListener('change', (e) => {
      const kind = e.target.value; if (!kind) return;
      pcDrawPreset(kind); e.target.value = ''; toast('Forma aplicada al patrón');
    });
    $('pcColor')?.addEventListener('input', (e) => { pcState.color = e.target.value; pcSyncChrome(); pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest(); });
    $('pcBrushSize')?.addEventListener('input', (e) => {
      pcState.sizeVal = clamp(Math.round(+e.target.value || 36), 1, 140);
      e.target.style.setProperty('--fill', clamp((pcState.sizeVal - 1) / 139 * 100, 0, 100) + '%');
      pcSyncChrome(); if (pcState.mode === 'test') pcRenderTest();
    });
    $('pcBrushOpacity')?.addEventListener('input', (e) => {
      pcState.opacity = clamp(Math.round(+e.target.value || 100), 5, 100);
      e.target.style.setProperty('--fill', clamp(pcState.opacity, 0, 100) + '%');
      pcSyncChrome(); if (pcState.mode === 'test') pcRenderTest();
    });
    dlg.querySelectorAll('[data-pcstep]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.pcstep === 'size') { pcState.sizeVal = clamp(pcState.sizeVal + (+b.dataset.delta || 0), 1, 140); }
      else { pcState.opacity = clamp(pcState.opacity + (+b.dataset.delta || 0), 5, 100); }
      pcSyncChrome(); if (pcState.mode === 'test') pcRenderTest();
    }));
    $('pcUseCanvasBtn')?.addEventListener('click', pcUseCurrentCanvas);
    $('pcImportBtn')?.addEventListener('click', () => $('pcFile')?.click());
    $('pcFile')?.addEventListener('change', () => {
      const f = $('pcFile')?.files && $('pcFile').files[0]; if (!f) return;
      const url = URL.createObjectURL(f); const img = new Image();
      img.onload = () => { pcApplyImage(img); URL.revokeObjectURL(url); toast('Imagen importada como patrón'); };
      img.onerror = () => { URL.revokeObjectURL(url); toast('No se pudo importar la imagen'); };
      img.src = url; $('pcFile').value = '';
    });
    $('pcInvertBtn')?.addEventListener('click', () => {
      const cv2 = pcCanvasEl(); if (!cv2) return;
      pcPushEditUndo();
      const img = cv2.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv2.width, cv2.height); const d = img.data;
      for (let i = 0; i < d.length; i += 4) d[i + 3] = 255 - d[i + 3];
      cv2.getContext('2d').putImageData(img, 0, 0); pcUpdatePreviews(); if (pcState.mode === 'test') pcRenderTest();
    });
    $('pcClearTestBtn')?.addEventListener('click', () => {
      if (pcState.mode === 'test') { pcPushTestUndo(); pcState.strokes = []; pcRenderTest(); } else toast('Prueba de trazo limpia');
    });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close(); } });
    dlg.addEventListener('close', () => {
      pcState.drawing = null; pcState.pickerOpen = false; pcState.basePopOpen = false; pcState.leaveMenuOpen = false; pcState.helpOpen = false;
      try { if ($('pcRegisterDialog')?.open) $('pcRegisterDialog').close(); } catch (e) {}
    });
  }
  function openPatternCreator(mode, opts) {
    injectPatternCreator(); bindPatternCreator();
    opts = opts || {};
    pcState.pendingRegistration = null;
    pcState.from = opts.from || 'new';
    const data = $('bePatternData')?.value || '';
    const type = $('bePatternMode')?.value || 'mono';
    const size = +($('bePatternSize')?.value || 256);
    const template = $('bePatternTemplate')?.value || 'dip-hard';
    const base = $('bePatternBase')?.value || '#1b1f24';
    if (mode === 'edit' && data) {
      patStartSession({ template, type, size, data, baseColor: base, inkColor: '#1b1f24', from: opts.from || 'brush' });
      return;
    }
    if (mode === 'new') pcOpenSetup({ template: 'dip-hard', type: 'mono', size: 256 });
    else pcOpenSetup({ template, type, size: data ? size : 256 });
    const dlg = $('patternCreatorDialog'); if (dlg && !dlg.open) dlg.showModal();
  }

  // =====================================================================
  // Patrón de pincel dentro de la interfaz real de dibujo (modo ibisPaint)
  // - Se crea un proyecto temporal/real de 256×256 con fondo de cuadrícula.
  // - Editar patrón usa el editor Krea normal (pinceles, capas, color, etc.).
  // - Dibujo de prueba abre un lienzo temporal blanco con el pincel resultante.
  // - Al volver a Mi galería se guarda la obra y se confirma el registro del pincel.
  // =====================================================================
  const patMode = {
    active: false, phase: 'edit', from: 'new', template: 'light-diamond', type: 'mono', size: 256,
    baseColor: '#1b1f24', patternId: null, prevBrush: null, prevTool: 'brush', prevCanvasData: '',
    testSnap: null, pendingRegistration: null, bound: false
  };

  function patEnsureUI() {
    if (!patMode.bound) {
      patMode.bound = true;
      const ws = K.el.workspace;
      if (ws && !$('patternModeBar')) {
        ws.insertAdjacentHTML('beforeend', `
          <div id="patternModeBar" class="pattern-mode-bar hidden" role="group" aria-label="Patrón de pincel">
            <div class="pm-seg" role="group" aria-label="Modo de patrón">
              <button type="button" id="pmModeEdit" class="active">Editar patrón</button>
              <button type="button" id="pmModeTest">Dibujo de prueba</button>
            </div>
            <button type="button" id="pmBaseColorBtn" class="pm-base hidden" title="Color base del patrón" aria-haspopup="dialog" aria-expanded="false">
              <span class="pm-base-swatch" id="pmBaseSwatch"></span><span>Color base</span>
            </button>
            <button type="button" id="pmMenuBtn" class="pm-round" title="Más acciones del patrón" aria-label="Más acciones del patrón" aria-haspopup="menu" aria-expanded="false"><svg><use href="#i-more-v"></use></svg></button>
            <div id="pmMenu" class="pm-menu hidden" role="menu">
              <div class="pm-menu-title">Formas rápidas</div>
              <div class="pm-forms" id="pmForms">
                <button type="button" data-pmform="dots">Lunares</button>
                <button type="button" data-pmform="grid">Cuadrícula</button>
                <button type="button" data-pmform="stripes">Rayas</button>
                <button type="button" data-pmform="checker">Tablero</button>
                <button type="button" data-pmform="stars">Estrellas</button>
                <button type="button" data-pmform="hearts">Corazones</button>
                <button type="button" data-pmform="waves">Ondas</button>
                <button type="button" data-pmform="rings">Aros</button>
                <button type="button" data-pmform="noise">Ruido</button>
              </div>
              <div class="pm-menu-sep"></div>
              <button type="button" class="pm-menu-item" data-pmact="canvas" role="menuitem"><svg><use href="#i-image"></use></svg><span>Usar lienzo anterior</span></button>
              <button type="button" class="pm-menu-item" data-pmact="import" role="menuitem"><svg><use href="#i-download"></use></svg><span>Importar imagen…</span></button>
              <button type="button" class="pm-menu-item" data-pmact="invert" role="menuitem"><svg><use href="#i-invert"></use></svg><span>Invertir patrón</span></button>
              <button type="button" class="pm-menu-item" data-pmact="cleartest" role="menuitem"><svg><use href="#i-trash"></use></svg><span>Limpiar prueba</span></button>
            </div>
            <input type="file" id="pmFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
          </div>
          <div id="pmBasePop" class="pm-base-pop hidden" role="dialog" aria-label="Configuración del color base">
            <div class="pm-base-head"><strong>Color base</strong><button type="button" id="pmBaseClose" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
            <div class="pm-base-preview"><span id="pmBasePreview"></span><output id="pmBaseHex">#1B1F24</output></div>
            <label class="pm-mini-field"><span>Tono</span><input id="pmBaseHue" type="range" min="0" max="360" step="1" value="0"><output id="pmBaseHueVal">0°</output></label>
            <label class="pm-mini-field"><span>Saturación</span><input id="pmBaseSat" type="range" min="0" max="100" step="1" value="0"><output id="pmBaseSatVal">0%</output></label>
            <label class="pm-mini-field"><span>Luminosidad</span><input id="pmBaseLum" type="range" min="0" max="100" step="1" value="0"><output id="pmBaseLumVal">0%</output></label>
          </div>`);
      }
      if (!$('patternInfoDialog')) {
        document.body.insertAdjacentHTML('beforeend', `
          <dialog id="patternInfoDialog" class="dialog pc-light-dialog" aria-label="Información del patrón de pincel">
            <div class="pc-light-body">
              <h3 id="patInfoTitle">Cómo crear un patrón de pincel</h3>
              <div id="patInfoBody" class="pc-light-text"></div>
              <div class="pc-light-foot"><button type="button" id="patInfoOk">Aceptar</button></div>
            </div>
          </dialog>`);
        $('patInfoOk')?.addEventListener('click', () => { try { $('patternInfoDialog')?.close(); } catch (e) {} });
      }
      // Eventos de la barra de modo patrón
      $('pmModeEdit')?.addEventListener('click', () => { patEnterEdit(); });
      $('pmModeTest')?.addEventListener('click', () => { patEnterTest(); });
      $('pmMenuBtn')?.addEventListener('click', (e) => {
        e.stopPropagation(); const m = $('pmMenu'); if (!m) return;
        const open = m.classList.toggle('hidden') === false;
        $('pmMenuBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      $('pmMenu')?.addEventListener('click', (e) => {
        const form = e.target.closest('[data-pmform]');
        if (form) { patDrawPresetToLayer(form.dataset.pmform); patCloseMenus(); return; }
        const act = e.target.closest('[data-pmact]');
        if (!act) return;
        const kind = act.dataset.pmact;
        if (kind === 'canvas') patUsePrevCanvas();
        else if (kind === 'import') $('pmFile')?.click();
        else if (kind === 'invert') patInvertPattern();
        else if (kind === 'cleartest') patClearTest();
        patCloseMenus();
      });
      $('pmFile')?.addEventListener('change', () => {
        const f = $('pmFile')?.files && $('pmFile').files[0]; if (!f) return;
        const url = URL.createObjectURL(f); const img = new Image();
        img.onload = () => { try { patReplaceWithImage(img, patMode.type); toast('Imagen importada como patrón'); } finally { URL.revokeObjectURL(url); } };
        img.onerror = () => { URL.revokeObjectURL(url); toast('No se pudo importar la imagen'); };
        img.src = url; $('pmFile').value = '';
      });
      $('pmBaseColorBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const pop = $('pmBasePop'); if (!pop) return;
        const open = pop.classList.toggle('hidden') === false;
        $('pmBaseColorBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) patSyncBasePop();
      });
      $('pmBaseClose')?.addEventListener('click', () => { $('pmBasePop')?.classList.add('hidden'); $('pmBaseColorBtn')?.setAttribute('aria-expanded', 'false'); });
      ['pmBaseHue', 'pmBaseSat', 'pmBaseLum'].forEach((id) => $(id)?.addEventListener('input', patApplyBaseFromPop));
      document.addEventListener('pointerdown', (e) => {
        if (!patMode.active) return;
        if (!e.target.closest('#pmMenu, #pmMenuBtn')) patCloseMenus();
        if (!e.target.closest('#pmBasePop, #pmBaseColorBtn')) { $('pmBasePop')?.classList.add('hidden'); $('pmBaseColorBtn')?.setAttribute('aria-expanded', 'false'); }
      }, true);
      // Menú Atrás: opciones exclusivas del modo patrón
      $('bmPatternHow')?.addEventListener('click', () => { U.closePopups(); patShowInfo('create'); });
      $('bmPatternAbout')?.addEventListener('click', () => { U.closePopups(); patShowInfo('about'); });
      // Guardar imagen en modo patrón: exporta el patrón transparente
      document.addEventListener('click', (e) => {
        if (!patMode.active) return;
        const b = e.target.closest && e.target.closest('#bmExportDialog');
        if (!b) return;
        e.preventDefault(); e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        U.closePopups(); patDownloadPattern();
      }, true);
    }
  }

  function patCloseMenus() {
    $('pmMenu')?.classList.add('hidden');
    $('pmMenuBtn')?.setAttribute('aria-expanded', 'false');
  }
  function patShowInfo(kind) {
    const title = $('patInfoTitle'), body = $('patInfoBody'); if (!title || !body) return;
    if (kind === 'about') {
      title.textContent = 'Acerca de las obras de patrón de pincel';
      body.innerHTML = '<p>Las obras de patrón de pincel se guardan como proyectos en <b>Mi galería</b>, dentro de este dispositivo. Krea es 100 % local: no se suben a Internet, no se comparten con otros usuarios y no incluyen datos personales.</p><p>En la galería, las obras de patrón de pincel muestran un indicador de pincel; las animaciones muestran un indicador de animación y los dibujos clásicos no llevan indicador.</p>';
    } else {
      title.textContent = 'Cómo crear un patrón de pincel';
      body.innerHTML = '<ol><li>En <b>Nuevo</b> elige <b>Pincel → Patrón de pincel</b> o, desde el editor de pincel, pulsa <b>Crear patrón de pincel…</b>.</li><li>Elige una <b>Plantilla</b>, el <b>Tipo</b> y el <b>Tamaño</b>, y pulsa <b>Aceptar</b>.</li><li>En <b>Editar patrón</b> dibuja o edita el motivo con la interfaz normal de dibujo (pinceles, borrador, capas, color, deshacer…).</li><li>Pulsa <b>Dibujo de prueba</b> para pintar en un lienzo de prueba con el pincel resultante. En patrones a color, elige el <b>Color base</b>.</li><li>Pulsa <b>Atrás → Regresar a Mi Galería</b>: el patrón se guarda como obra y se te pregunta si quieres registrar el pincel de prueba como pincel personalizado.</li></ol>';
    }
    const dlg = $('patternInfoDialog'); if (dlg && !dlg.open) { try { dlg.showModal(); } catch (e) {} }
  }
  function patUpdateUI() {
    const ws = K.el.workspace, bar = $('patternModeBar');
    if (ws) {
      ws.classList.toggle('pattern-mode', !!patMode.active);
      ws.classList.toggle('pattern-edit', !!patMode.active && patMode.phase === 'edit');
      ws.classList.toggle('pattern-test', !!patMode.active && patMode.phase === 'test');
    }
    document.body.classList.toggle('pattern-mode', !!patMode.active);
    if (bar) bar.classList.toggle('hidden', !patMode.active);
    $('pmModeEdit')?.classList.toggle('active', patMode.phase === 'edit');
    $('pmModeTest')?.classList.toggle('active', patMode.phase === 'test');
    const bb = $('pmBaseColorBtn'); if (bb) bb.classList.toggle('hidden', !(patMode.active && patMode.type === 'color'));
    if ($('pmBaseSwatch')) $('pmBaseSwatch').style.background = patMode.baseColor || '#ffffff';
    if ($('pmBasePreview')) $('pmBasePreview').style.background = patMode.baseColor || '#ffffff';
    if ($('pmBaseHex')) $('pmBaseHex').textContent = (patMode.baseColor || '#ffffff').toUpperCase();
    if (!patMode.active) { $('pmBasePop')?.classList.add('hidden'); patCloseMenus(); }
  }
  function patSyncBasePop() {
    const hsl = pcHexToHsl(patMode.baseColor || '#ffffff');
    const h = $('pmBaseHue'), s = $('pmBaseSat'), l = $('pmBaseLum');
    if (h) h.value = String(hsl.h); if (s) s.value = String(hsl.s); if (l) l.value = String(hsl.l);
    if ($('pmBaseHueVal')) $('pmBaseHueVal').textContent = hsl.h + '°';
    if ($('pmBaseSatVal')) $('pmBaseSatVal').textContent = hsl.s + '%';
    if ($('pmBaseLumVal')) $('pmBaseLumVal').textContent = hsl.l + '%';
    if ($('pmBasePreview')) $('pmBasePreview').style.background = patMode.baseColor || '#ffffff';
    if ($('pmBaseHex')) $('pmBaseHex').textContent = (patMode.baseColor || '#ffffff').toUpperCase();
  }
  function patApplyBaseFromPop() {
    const h = $('pmBaseHue'), s = $('pmBaseSat'), l = $('pmBaseLum'); if (!h || !s || !l) return;
    patMode.baseColor = pcHslToHex(+h.value, +s.value, +l.value);
    if ($('pmBaseHueVal')) $('pmBaseHueVal').textContent = Math.round(+h.value) + '°';
    if ($('pmBaseSatVal')) $('pmBaseSatVal').textContent = Math.round(+s.value) + '%';
    if ($('pmBaseLumVal')) $('pmBaseLumVal').textContent = Math.round(+l.value) + '%';
    if ($('pmBasePreview')) $('pmBasePreview').style.background = patMode.baseColor;
    if ($('pmBaseSwatch')) $('pmBaseSwatch').style.background = patMode.baseColor;
    if ($('pmBaseHex')) $('pmBaseHex').textContent = patMode.baseColor.toUpperCase();
    if (patMode.phase === 'test') patRefreshTestBrush();
  }
  function patPatternCanvas() {
    return K.composeDocumentCanvas(patMode.size, patMode.size, { includeBackground: false });
  }
  function patPatternDataUrl() {
    if (patMode.phase === 'test' && patMode.prevPatternDataUrl) return patMode.prevPatternDataUrl;
    try { return patPatternCanvas().toDataURL('image/png'); } catch (e) { return patMode.prevPatternDataUrl || ''; }
  }
  function patBrushSnapshot(customName) {
    const tpl = pcTpl(patMode.template);
    const baseName = tpl.id === 'blank' ? 'Pincel de patrón' : tpl.name;
    const dnow = new Date(); const pad2 = (n) => String(n).padStart(2, '0');
    const stamp = `${dnow.getFullYear()}/${pad2(dnow.getMonth() + 1)}/${pad2(dnow.getDate())} ${pad2(dnow.getHours())}:${pad2(dnow.getMinutes())}`;
    let name = customName || `${baseName} ${stamp}`;
    if (!customName) { let k = 1; while (customBrushes.some((b) => b.name === name)) { k++; name = `${baseName} ${stamp} (${k})`; } }
    const base = patMode.type === 'color' ? (patMode.baseColor || '#ffffff') : '#ffffff';
    return Object.assign({}, DYN_DEFAULTS, {
      id: K.uid(), name, category: 'Patrón', size: clamp(Math.round(tpl.size || 34), 1, 220), opacity: 1,
      hardness: tpl.hardness == null ? 1 : tpl.hardness, stabilizer: 30, pressure: true,
      shape: tpl.shape || 'round', type: 'pluma', brushType: 'mono', texture: 'custom',
      fadeInPct: 0, fadeOutPct: 0, fadeShape: 'linear', fadeForce: true, stabMode: 'realtime',
      patternData: patPatternDataUrl(), patternMode: patMode.type, patternBase: base,
      patternSize: patMode.size, patternTemplate: tpl.id, patternScale: 100, patternAngle: 0, patternRotate: false,
      followRotation: false, patternName: 'original_brush_' + pcTemplateShort(tpl), patternSource: 'created',
      builtin: false, minSize: 0.3, maxSize: 220, blend: 'source-over'
    });
  }
  function patApplySnapshotOpts(snap) {
    try { applyBrushOptions(snap); return true; } catch (e) { return false; }
  }
  function patRefreshTestBrush() {
    if (patMode.phase !== 'test') return;
    const snap = patBrushSnapshot('Patrón de prueba'); patMode.testSnap = snap;
    patApplySnapshotOpts(snap);
  }
  function patDrawPresetToLayer(kind) {
    if (!patMode.active) return;
    if (patMode.phase === 'test') { toast('Cambia a Editar patrón para modificar el patrón'); return; }
    const layer = K.activeLayer(); if (!layer || !layer.ctx) return;
    const cv = layer.canvas; const N = Math.min(cv.width, cv.height), u = N / 512;
    const ctx = layer.ctx; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    const color = K.state.color || '#1b1f24';
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const star = (cx, cy, R, r) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 === 0 ? R : r; const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath(); ctx.fill();
    };
    const heart = (cx, cy, s) => {
      ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
      ctx.beginPath(); ctx.moveTo(0, 8.6); ctx.bezierCurveTo(-14.5, -2.2, -11, -11.2, -5, -10.4); ctx.bezierCurveTo(-2.2, -10.1, 0, -7.7, 0, -5.6); ctx.bezierCurveTo(0, -7.7, 2.2, -10.1, 5, -10.4); ctx.bezierCurveTo(11, -11.2, 14.5, -2.2, 0, 8.6);
      ctx.fill(); ctx.restore();
    };
    if (kind === 'dots') {
      for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) { const cx = N * (0.125 + gx * 0.25) + (gy % 2 ? 0 : N * 0.125), cy = N * (0.125 + gy * 0.25); ctx.beginPath(); ctx.arc(cx, cy, N * 0.042, 0, Math.PI * 2); ctx.fill(); }
    } else if (kind === 'grid') {
      ctx.lineWidth = 6 * u; for (let i = 0; i <= N; i += N / 4) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(N, i); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, N); ctx.stroke(); }
    } else if (kind === 'stripes') {
      ctx.lineWidth = 7 * u; for (let i = -N; i < N * 2; i += 26 * u) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + N, N); ctx.stroke(); }
    } else if (kind === 'checker') {
      const cell = N / 4; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * cell, y * cell, cell, cell);
    } else if (kind === 'stars') {
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) star(N * (0.27 + gx * 0.46), N * (0.27 + gy * 0.46), N * 0.11, N * 0.046);
    } else if (kind === 'hearts') {
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) heart(N * (0.27 + gx * 0.46), N * (0.27 + gy * 0.46), (N / 512) * 12);
    } else if (kind === 'waves') {
      ctx.lineWidth = 6 * u; for (let y = 0; y < N; y += N / 8) { ctx.beginPath(); for (let x = 0; x <= N; x += 4 * u) { const yy = y + Math.sin((x / N) * Math.PI * 2 * 2) * N * 0.035; if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); } ctx.stroke(); }
    } else if (kind === 'rings') {
      ctx.lineWidth = 6 * u; for (let k = 1; k <= 5; k++) { ctx.beginPath(); ctx.arc(N / 2, N / 2, (N * 0.085) * k, 0, Math.PI * 2); ctx.stroke(); }
    } else if (kind === 'noise') {
      let seed = 20260318; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const cell = Math.max(2, Math.round(4 * u));
      for (let y = 0; y < N; y += cell) for (let x = 0; x < N; x += cell) if (rnd() < 0.56) ctx.fillRect(x, y, cell, cell);
    }
    ctx.restore();
    K.renderComposite(); K.updateLayerThumbnails(); K.markDirty(); try { K.saveProject(true); } catch (e) {}
  }
  function patReplaceWithImage(img, mode) {
    if (!patMode.active) return;
    if (patMode.phase === 'test') { toast('Cambia a Editar patrón para modificar el patrón'); return; }
    const layer = K.activeLayer(); if (!layer || !layer.ctx) return;
    const out = pcImageToCanvas(img, patMode.size, mode);
    if (!out) { toast('No se pudo leer la imagen'); return; }
    const ctx = layer.ctx; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height); ctx.drawImage(out, 0, 0); ctx.restore();
    K.renderComposite(); K.updateLayerThumbnails(); K.markDirty(); try { K.saveProject(true); } catch (e) {}
  }
  function patUsePrevCanvas() {
    if (!patMode.active) return;
    if (patMode.phase === 'test') { toast('Cambia a Editar patrón para modificar el patrón'); return; }
    if (!patMode.prevCanvasData) { toast('No hay un lienzo anterior disponible'); return; }
    const img = new Image();
    img.onload = () => { patReplaceWithImage(img, 'color'); toast('Lienzo anterior convertido en patrón'); };
    img.onerror = () => toast('No se pudo leer el lienzo anterior');
    img.src = patMode.prevCanvasData;
  }
  function patInvertPattern() {
    if (!patMode.active || patMode.phase === 'test') { toast('Cambia a Editar patrón para invertir el patrón'); return; }
    const layer = K.activeLayer(); if (!layer || !layer.ctx) return;
    const cv = layer.canvas; const img = layer.ctx.getImageData(0, 0, cv.width, cv.height); const d = img.data;
    for (let i = 0; i < d.length; i += 4) d[i + 3] = 255 - d[i + 3];
    layer.ctx.putImageData(img, 0, 0);
    K.renderComposite(); K.updateLayerThumbnails(); K.markDirty(); try { K.saveProject(true); } catch (e) {}
    toast('Patrón invertido');
  }
  function patClearTest() {
    if (!patMode.active) return;
    if (patMode.phase !== 'test') { toast('La prueba se limpia desde Dibujo de prueba'); return; }
    const layer = K.activeLayer(); if (!layer || !layer.ctx) return;
    layer.ctx.save(); layer.ctx.setTransform(1, 0, 0, 1, 0, 0); layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height); layer.ctx.restore();
    K.renderComposite(); K.updateLayerThumbnails(); K.markDirty();
    toast('Prueba de dibujo limpia');
  }
  function patDownloadPattern() {
    if (!patMode.active) return;
    let c;
    if (patMode.phase === 'test') { c = document.createElement('canvas'); c.width = c.height = patMode.size; const img = new Image(); img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); downloadBlobFromCanvas(c); }; img.src = patMode.prevPatternDataUrl || ''; if (!patMode.prevPatternDataUrl) { toast('Vuelve a Editar patrón para guardar el patrón'); } return; }
    c = patPatternCanvas();
    downloadBlobFromCanvas(c);
  }
  function downloadBlobFromCanvas(c) {
    try {
      c.toBlob((blob) => {
        if (!blob) { toast('No se pudo guardar la imagen'); return; }
        U.downloadBlob(blob, 'original_brush_' + pcTemplateShort(pcTpl(patMode.template)) + '.png');
        toast('Imagen del patrón guardada');
      }, 'image/png');
    } catch (e) { toast('No se pudo guardar la imagen'); }
  }
  async function patStartSession(opts) {
    opts = opts || {};
    patEnsureUI();
    const tpl = pcTpl(opts.template || 'dip-hard');
    const type = ['mono', 'color', 'texture', 'blur'].includes(opts.type) ? opts.type : 'mono';
    const size = [256, 512, 1024].includes(+opts.size) ? +opts.size : 256;
    try { $('patternCreatorDialog')?.close(); } catch (e) {}
    try { $('brushEditorDialog')?.close(); } catch (e) {}
    try { $('patternNoticeDialog')?.close(); } catch (e) {}
    try { $('newDialog')?.close(); } catch (e) {}
    try { U.closePopups && U.closePopups(); } catch (e) {}
    try { K.closePanel(); K.closeToolPalette(); } catch (e) {}
    try { if (window.KreaIO && window.KreaIO.toggleAnimBar) window.KreaIO.toggleAnimBar(false); } catch (e) {}
    patMode.prevCanvasData = '';
    try {
      if (K.state.doc) {
        const c = K.composeDocumentCanvas(K.state.doc.width, K.state.doc.height, { includeBackground: false });
        patMode.prevCanvasData = c.toDataURL('image/png');
      }
    } catch (e) {}
    patMode.prevBrush = snapshotOpts(K.currentBrushOptions());
    patMode.prevTool = K.state.tool || 'brush';
    try { if (K.state.doc && !K.state.doc._transient && K.state.dirty) await K.saveProject(true); } catch (e) {}
    patMode.active = true; patMode.phase = 'edit'; patMode.from = opts.from || 'new';
    patMode.template = tpl.id; patMode.type = type; patMode.size = size;
    const ink = /^#[0-9a-f]{6}$/i.test(opts.inkColor || '') ? opts.inkColor : (K.state.color || '#1b1f24');
    patMode.baseColor = /^#[0-9a-f]{6}$/i.test(opts.baseColor || '') ? opts.baseColor : (type === 'color' ? ink : '#1b1f24');
    patMode.pendingRegistration = null; patMode.testSnap = null;
    let count = 0;
    try { const all = await K.dbGetAll(); count = (all || []).filter((r) => r && r.patternBrush && !r.deletedAt).length; } catch (e) {}
    const name = `Patrón de pincel ${count + 1} · ${tpl.name}`;
    await K.newDocument({ name, width: size, height: size, background: 'checker', dpi: 96 });
    const doc = K.state.doc; if (doc) doc.patternBrush = true;
    const layer = K.activeLayer();
    if (layer && layer.canvas) {
      if (opts.data) await new Promise((res) => pcLoadInto(layer.canvas, opts.data, res));
      else pcPaintTemplate(tpl.id, layer.canvas, ink);
    }
    K.renderComposite(); K.updateLayerThumbnails(); K.updateHistoryButtons();
    await K.saveProject(true);
    patMode.patternId = doc ? doc.id : null;
    try { K.setTool('brush'); } catch (e) {}
    try { K.openEditorScreen(); } catch (e) {}
    patUpdateUI();
    setTimeout(() => { try { K.fitCanvas(); K.renderComposite(); } catch (e) {} }, 60);
    toast('Editar patrón: usa la interfaz de dibujo para crear el motivo');
  }
  async function patEnterTest() {
    if (!patMode.active || patMode.phase === 'test') return;
    try { await K.saveProject(true); } catch (e) {}
    patMode.prevPatternDataUrl = patPatternCanvas().toDataURL('image/png');
    patMode.testSnap = patBrushSnapshot('Patrón de prueba');
    try { K.closePanel(); } catch (e) {}
    patApplySnapshotOpts(patMode.testSnap);
    await K.newTransientDocument({ name: 'Prueba de patrón', width: 1024, height: 1024, background: '#ffffff', dpi: 96 });
    patMode.phase = 'test';
    try { K.setTool('brush'); } catch (e) {}
    patUpdateUI();
    setTimeout(() => { try { K.fitCanvas(); K.renderComposite(); } catch (e) {} }, 40);
    toast('Dibujo de prueba: pinta para ver cómo queda el pincel con el patrón');
  }
  async function patEnterEdit() {
    if (!patMode.active || patMode.phase === 'edit') return;
    try { K.closePanel(); } catch (e) {}
    const rec = patMode.patternId ? await K.dbGet(patMode.patternId) : null;
    if (rec) { try { await K.loadProjectRecord(rec); } catch (e) {} }
    if (patMode.prevBrush) patApplySnapshotOpts(patMode.prevBrush);
    try { K.setTool(patMode.prevTool || 'brush'); } catch (e) {}
    patMode.phase = 'edit';
    patUpdateUI();
    setTimeout(() => { try { K.fitCanvas(); K.renderComposite(); } catch (e) {} }, 40);
    toast('Editar patrón');
  }
  async function patFinishToGallery() {
    if (!patMode.active) return;
    if (patMode.phase === 'test') await patEnterEdit();
    let c;
    try { c = patPatternCanvas(); } catch (e) { c = null; }
    if (!c || !pcHasInk(c)) { toast('Dibuja algo en el patrón antes de regresar'); return; }
    try { if (K.state.doc) { K.state.doc.patternBrush = true; await K.saveProject(true); } } catch (e) {}
    patMode.pendingRegistration = patBrushSnapshot(null);
    patMode.active = false; patMode.phase = 'edit';
    patUpdateUI();
    try { K.closePanel(); } catch (e) {}
    try { U.closePopups && U.closePopups(); } catch (e) {}
    try { if (patMode.prevBrush) patApplySnapshotOpts(patMode.prevBrush); } catch (e) {}
    try { K.showHome(); } catch (e) {}
    try { await K.openGallery(); } catch (e) {}
    setTimeout(() => { const rg = $('pcRegisterDialog'); if (rg && !rg.open) { try { rg.showModal(); } catch (e) {} } }, 180);
  }

  // ---------------------------------------------------------------------
  // Pestaña Patrón del editor de pincel (previsualización + acceso al creador)
  // ---------------------------------------------------------------------
  const bePatImgCache = new Map();
  let bePatternListTab = 'basic';
  function beDrawThumb(cv, data) {
    if (!cv) return;
    const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    if (!data) return;
    let img = bePatImgCache.get(data);
    const paint = () => { try { if (img && img.complete && img.naturalWidth > 0) ctx.drawImage(img, 0, 0, cv.width, cv.height); } catch (e) {} };
    if (img && img.complete && img.naturalWidth > 0) { paint(); return; }
    if (!img) {
      img = new Image();
      bePatImgCache.set(data, img);
      img.onload = () => {
        paint();
        if (($('bePatternData')?.value || '') === data) { try { beRefreshPatternTab(); } catch (e) {} }
      };
      img.onerror = () => {};
      img.src = data;
    }
  }
  function beDrawPatternPreviewData(data) { beDrawThumb($('bePatternPreview'), data); }
  function beRenderPatternListTabs() {
    document.querySelectorAll('#bePatternBlock [data-be-pattern-tab]').forEach((b) => {
      const on = b.dataset.bePatternTab === bePatternListTab;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  function beApplyPatternSelection(src) {
    if (!src || !src.data) return;
    const setv = (id, v) => { const el = $(id); if (el) el.value = v; };
    setv('bePatternData', src.data); setv('bePatternMode', src.mode || 'mono'); setv('bePatternBase', src.base || '#ffffff');
    setv('bePatternSize', String(src.size || 256)); setv('bePatternTemplate', src.template || 'blank');
    setv('bePatternScale', String(src.scale == null ? 100 : src.scale)); setv('bePatternAngle', String(src.angle || 0));
    setv('bePatternSource', src.source || 'original'); setv('bePatternName', src.name || '');
    const tex = $('beTexture'); if (tex) tex.value = 'custom';
    try { refreshBeOutputs(); } catch (e) {}
    beRefreshPatternTab(); drawBePreview(false);
    $('bePatternPicker')?.classList.add('hidden');
    $('bePatternCurrentBtn')?.setAttribute('aria-expanded', 'false');
    toast('Patrón aplicado: ' + (src.label || src.name || 'patrón'));
  }
  function beRenderPatternList() {
    const list = $('bePatternList'); if (!list) return;
    list.innerHTML = '';
    const tab = bePatternListTab;
    beRenderPatternListTabs();
    const setv = (id, v) => { const el = $(id); if (el) el.value = v; };
    if (tab === 'basic') {
      PC_BASIC_PATTERN_IDS.forEach((id) => {
        const t = pcTpl(id);
        const b = document.createElement('button'); b.type = 'button'; b.className = 'be-pattern-item';
        b.setAttribute('role', 'option');
        const cv = document.createElement('canvas'); cv.width = cv.height = 34; cv.className = 'be-pattern-item-prev';
        pcPaintTemplate(t.id, cv, '#1c2029');
        const nm = document.createElement('span'); nm.className = 'be-pattern-item-name'; nm.textContent = t.name;
        b.append(cv, nm);
        b.addEventListener('click', () => beApplyPatternSelection({
          data: pcTemplateDataURL(t.id, 256, '#1b1f24'), mode: 'mono', base: '#ffffff', size: 256, template: t.id,
          scale: 100, angle: 0, source: 'basic', name: '', label: t.name
        }));
        list.appendChild(b);
      });
      return;
    }
    const srcs = [];
    const seen = new Set();
    customBrushes.forEach((b) => {
      if (!b || !b.patternData) return;
      const source = b.patternSource || 'original';
      const isImp = source === 'imported';
      if ((tab === 'imported') !== isImp) return;
      const key = (b.patternName || b.id || b.name || '') + '|' + b.patternData.length;
      if (seen.has(key)) return; seen.add(key);
      srcs.push({
        data: b.patternData, mode: b.patternMode || 'mono', base: b.patternBase || '#ffffff', size: b.patternSize || 256,
        template: b.patternTemplate || 'blank', scale: b.patternScale == null ? 100 : b.patternScale, angle: b.patternAngle || 0,
        source, name: b.patternName || b.name || 'Patrón', label: b.patternName || b.name || 'Patrón'
      });
    });
    // Incluye el patrón actual si aún no se ha guardado como pincel personalizado
    const curData = $('bePatternData')?.value || '';
    const curSource = $('bePatternSource')?.value || '';
    const curIsImp = curSource === 'imported';
    if (curData && ((tab === 'imported') === curIsImp)) {
      const key = ($('bePatternName')?.value || 'actual') + '|' + curData.length;
      if (!seen.has(key)) srcs.unshift({
        data: curData, mode: $('bePatternMode')?.value || 'mono', base: $('bePatternBase')?.value || '#ffffff',
        size: +($('bePatternSize')?.value || 256), template: $('bePatternTemplate')?.value || 'blank',
        scale: +($('bePatternScale')?.value || 100), angle: +($('bePatternAngle')?.value || 0),
        source: curSource || 'original', name: $('bePatternName')?.value || 'Patrón actual', label: $('bePatternName')?.value || 'Patrón actual'
      });
    }
    if (!srcs.length) {
      const d = document.createElement('div'); d.className = 'be-pattern-empty-list';
      d.textContent = tab === 'original'
        ? 'Aún no hay patrones originales. Crea uno con «Crear patrón de pincel…».'
        : 'Aún no hay patrones importados. Usa «Importar…» o «Usar lienzo».';
      list.appendChild(d); return;
    }
    srcs.forEach((src) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'be-pattern-item';
      b.setAttribute('role', 'option');
      const cv = document.createElement('canvas'); cv.width = cv.height = 34; cv.className = 'be-pattern-item-prev';
      const img = new Image();
      img.onload = () => { try { const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(img, 0, 0, cv.width, cv.height); } catch (e) {} };
      img.src = src.data;
      const nm = document.createElement('span'); nm.className = 'be-pattern-item-name'; nm.textContent = src.name;
      b.append(cv, nm);
      b.addEventListener('click', () => beApplyPatternSelection(src));
      list.appendChild(b);
    });
  }
  function beRefreshPatternTab() {
    const data = $('bePatternData')?.value || '';
    const mode = $('bePatternMode')?.value || 'mono';
    const size = +($('bePatternSize')?.value || 256);
    const template = $('bePatternTemplate')?.value || 'light-diamond';
    const has = !!data;
    const tpl = pcTpl(template);
    const pname = $('bePatternName')?.value || '';
    $('bePatternEmpty')?.classList.toggle('hidden', has);
    const curName = $('bePatternCurrentName');
    if (curName) curName.textContent = has ? (pname || tpl.name) : 'Ninguno';
    beDrawThumb($('bePatternCurrentPrev'), data);
    const meta = $('bePatternMeta');
    if (meta) meta.textContent = has
      ? `${pcTypeName(mode)} · ${tpl.name} · ${size} x ${size} px. Usa «Editar» para modificarlo o probar el trazo.`
      : 'Crea un patrón propio con el editor estilo ibisPaint: plantilla, tipo, tamaño, dibujo y prueba de trazo.';
    const ed = $('bePatternEditBtn'); if (ed) ed.disabled = !has;
    beDrawPatternPreviewData(data);
    beRenderPatternList();
  }
  function bePatternResetCanvas() {
    const setv = (id, v) => { const el = $(id); if (el) el.value = v; };
    setv('bePatternData', ''); setv('bePatternMode', 'mono'); setv('bePatternBase', '#ffffff'); setv('bePatternSize', '256'); setv('bePatternTemplate', 'light-diamond');
    setv('bePatternSource', 'basic'); setv('bePatternName', '');
    const tex = $('beTexture'); if (tex && tex.value === 'custom') tex.value = 'none';
    beRefreshPatternTab();
  }
  function beLoadPatternData(data) {
    if ($('bePatternData')) $('bePatternData').value = data || '';
    beRefreshPatternTab();
  }
  function beSetPatternFromCanvas(cv, mode, source, name) {
    if (!cv) return false;
    const has = pcHasInk(cv);
    if (!has) { toast('El patrón está vacío'); return false; }
    const setv = (id, v) => { const el = $(id); if (el) el.value = v; };
    setv('bePatternData', cv.toDataURL('image/png'));
    setv('bePatternMode', mode === 'color' ? 'color' : 'mono');
    setv('bePatternBase', mode === 'color' ? (K.state.color || '#1b1f24') : '#ffffff');
    setv('bePatternSize', String(cv.width));
    setv('bePatternTemplate', 'blank');
    setv('bePatternSource', source || 'imported');
    setv('bePatternName', name || (source === 'canvas' ? 'Lienzo actual' : 'Patrón importado'));
    setv('bePatternScale', '100'); setv('bePatternAngle', '0');
    const tex = $('beTexture'); if (tex) tex.value = 'custom';
    beRefreshPatternTab(); drawBePreview(false);
    return true;
  }
  function bindPatternTab(dlg) {
    if (!dlg || dlg.dataset.patTabBound === '1') return;
    dlg.dataset.patTabBound = '1';
    $('bePatternCreateBtn')?.addEventListener('click', () => openPatternCreator('new', { from: 'brush' }));
    $('bePatternEditBtn')?.addEventListener('click', () => openPatternCreator('edit', { from: 'brush' }));
    $('bePatternImportBtn')?.addEventListener('click', () => $('bePatternFile')?.click());
    $('bePatternCurrentBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const picker = $('bePatternPicker'); if (!picker) return;
      const open = picker.classList.toggle('hidden') === false;
      $('bePatternCurrentBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) beRenderPatternList();
    });
    dlg.querySelectorAll('#bePatternBlock [data-be-pattern-tab]').forEach((tab) => tab.addEventListener('click', (e) => {
      e.stopPropagation(); bePatternListTab = tab.dataset.bePatternTab || 'basic'; beRenderPatternList();
    }));
    $('bePatternPicker')?.addEventListener('click', (e) => e.stopPropagation());
    dlg.addEventListener('click', (e) => {
      if (!e.target.closest('#bePatternPicker, #bePatternCurrentBtn')) {
        $('bePatternPicker')?.classList.add('hidden');
        $('bePatternCurrentBtn')?.setAttribute('aria-expanded', 'false');
      }
    });
    $('bePatternFile')?.addEventListener('change', () => {
      const f = $('bePatternFile')?.files && $('bePatternFile').files[0]; if (!f) return;
      const fname = (f.name || 'Patrón importado').replace(/\.[^.]+$/, '').slice(0, 32) || 'Patrón importado';
      const url = URL.createObjectURL(f); const img = new Image();
      img.onload = () => {
        try {
          const mode = ($('bePatternMode')?.value === 'color') ? 'color' : 'mono';
          const cv = pcImageToCanvas(img, 512, mode);
          if (cv && beSetPatternFromCanvas(cv, mode, 'imported', fname)) toast('Imagen importada como patrón');
        } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast('No se pudo importar la imagen'); };
      img.src = url; $('bePatternFile').value = '';
    });
    $('bePatternFromCanvas')?.addEventListener('click', () => {
      const doc = K.state.doc; if (!doc) { toast('No hay lienzo abierto'); return; }
      let src = null;
      try { src = K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: true }); } catch (e) {}
      if (!src) { const l = K.activeLayer(); src = l && l.canvas ? l.canvas : null; }
      if (!src) { toast('No se pudo leer el lienzo'); return; }
      const mode = ($('bePatternMode')?.value === 'color') ? 'color' : 'mono';
      const cv = pcImageToCanvas(src, 512, mode);
      if (cv && beSetPatternFromCanvas(cv, mode, 'canvas', 'Lienzo actual')) toast('Lienzo actual convertido en patrón');
    });
    $('bePatternClear')?.addEventListener('click', () => { bePatternResetCanvas(); drawBePreview(false); toast('Patrón quitado'); });
  }

  function ensureBrushEditorInited() {
    if (brushEditorInited && $('brushEditorDialog')) return;
    brushEditorInited = true;
    try { initBrushEditor(); } catch (e) {}
  }
  let bePopulateRaf = 0, bePopulateTimer = 0;
  function openBrushEditor(id, builtinId) {
    ensureBrushEditorInited();
    injectBrushEditor();
    const backLbl = document.querySelector('#beBackBtn span');
    if (backLbl) backLbl.textContent = `Pincel (${K.BRUSH_PRESETS.length + customBrushes.length})`;
    brushUI.editing = id || null; brushUI.editingBuiltin = id ? null : (builtinId || null);
    let src;
    if (id) {
      const c = customBrushes.find((x) => x.id === id);
      src = c ? Object.assign({}, DYN_DEFAULTS, c) : snapshotOpts(K.currentBrushOptions());
    } else if (builtinId) {
      const p = K.BRUSH_PRESETS.find((x) => x.id === builtinId);
      src = p ? Object.assign(presetToSnap(p), { name: p.name + ' personalizado' }) : snapshotOpts(K.currentBrushOptions());
    } else {
      src = Object.assign({}, snapshotOpts(K.currentBrushOptions()), { name: 'Pincel personalizado', category: 'Personalizado' });
      if (src.name === 'Pincel personalizado') src.name = 'Pincel ' + (customBrushes.length + 1);
    }
    const full = Object.assign({}, DYN_DEFAULTS, { opacity: 1, hardness: 0.8, size: 24, stabilizer: 30, category: 'Personalizado', fadeInPct: 0, fadeOutPct: 0, fadeShape: 'linear', fadeForce: true, stabMode: 'realtime' }, src);
    const dlg = $('brushEditorDialog');
    if (bePopulateRaf) { try { cancelAnimationFrame(bePopulateRaf); } catch (e) {} bePopulateRaf = 0; }
    if (bePopulateTimer) { clearTimeout(bePopulateTimer); bePopulateTimer = 0; }
    // Mostrar el editor al instante; los campos y la vista previa se rellenan tras el primer pintado.
    $('beHeading').textContent = id ? 'Editar pincel' : 'Nuevo pincel';
    $('beSub').textContent = id ? 'Pincel personalizado' : (builtinId ? 'A partir de un pincel básico' : 'Pincel personalizado');
    $('beMoreMenu')?.classList.add('hidden');
    document.querySelectorAll('#brushEditorDialog [data-be-tab]').forEach((b) => b.classList.toggle('active', b.dataset.beTab === 'basic'));
    document.querySelectorAll('#brushEditorDialog [data-be-pane]').forEach((p) => p.classList.toggle('active', p.dataset.bePane === 'basic'));
    if (dlg && !dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    const populate = () => {
      try {
        if (!dlg || !dlg.open) return;
      beSet('beMinSize', clamp(full.minSize == null ? 0.3 : +full.minSize, 0.3, 220));
      beSet('beMaxSize', clamp(full.maxSize == null ? 220 : +full.maxSize, full.minSize == null ? 0.3 : +full.minSize, 220));
      if (full.blend && $('beBlend')) $('beBlend').value = full.blend;
      beSet('beName', id ? full.name : (builtinId ? full.name : (full.name || 'Pincel personalizado')));
      if (id) $('beName').value = full.name;
      ['beSize', 'beOpacity', 'beHardness', 'beStab', 'beSizeStart', 'beSizeEnd', 'beOpacityStart', 'beOpacityEnd', 'beStartDuration', 'beJitterPosition', 'beJitterSize', 'beJitterOpacity', 'beScatter', 'bePressureMin', 'beOpacitySpeed', 'beThicknessSpeed', 'beFadeInPct', 'beFadeOutPct'].forEach((f) => {
        const key = f.slice(2); const k = key.charAt(0).toLowerCase() + key.slice(1);
        let val = full[k];
        if (f === 'beOpacity' || f === 'beHardness') val = Math.round((val == null ? (f === 'beOpacity' ? 1 : 0.8) : val) * 100);
        if (f === 'beSizeStart' || f === 'beSizeEnd' || f === 'beOpacityStart' || f === 'beOpacityEnd' || f === 'beStartDuration') val = full[k] == null ? 100 : full[k];
        if (f === 'beStartDuration') val = full[k] == null ? 0 : full[k];
        beSet(f, val);
      });
      // Campos cuyo id no coincide con el nombre interno (corrige estabilizador y velocidad en 0 en lugar del valor por defecto 50)
      beSet('beStab', full.stabilizer == null ? 30 : full.stabilizer);
      beSet('beOpacitySpeed', full.opacityToSpeed == null ? 0 : full.opacityToSpeed);
      beSet('beThicknessSpeed', full.thicknessToSpeed == null ? 0 : full.thicknessToSpeed);
      beSet('beAngle', full.angle == null ? 0 : full.angle);
      beSet('beRoundness', full.roundness == null ? 70 : full.roundness);
      beSet('beFlow', full.flow == null ? 100 : full.flow);
      beSet('beSpacing', full.spacing == null ? 10 : full.spacing);
      beSet('bePressureOpacity', full.pressureOpacityMin == null ? 100 : full.pressureOpacityMin);
      beSet('beShape', full.shape || 'round'); beSet('beTexture', full.texture || 'none'); beSet('beType', full.type || 'pluma');
      beSet('beFadeShape', full.fadeShape || 'linear'); beSet('beFadeForce', full.fadeForce !== false); beSet('bePressure', full.pressure !== false);
      beSet('beStabMode', full.stabMode || 'realtime'); beSet('beCategory', full.category || 'Personalizado');
      // Opciones ampliadas (desenfoque, forma, temblor, tipo ibisPaint, dinámicas y ajustes)
      beSet('beBrushType', full.brushType || 'mono');
      beSet('beColorMix', full.colorMix == null ? 30 : full.colorMix); beSet('beWetness', full.wetness == null ? 30 : full.wetness); beSet('beDragging', full.dragging == null ? 0 : full.dragging);
      beSet('beShadowSize', full.shadowSize == null ? 40 : full.shadowSize); beSet('beShadowAngle', full.shadowAngle == null ? 45 : full.shadowAngle); beSet('beShadowDistance', full.shadowDistance == null ? 20 : full.shadowDistance);
      beSet('beBlurShape', full.blurShape || 'off'); beSet('beBlurDegree', full.blurDegree || 0); beSet('beBlurStart', full.blurStart || 0); beSet('beBlurMiddle', full.blurMiddle || 0); beSet('beBlurEnd', full.blurEnd || 0); beSet('beJitterBlur', full.jitterBlur || 0);
      beSet('bePatternOpacity', full.patternOpacity == null ? 100 : full.patternOpacity); beSet('beFollowRotation', full.followRotation === true); beSet('beAntialias', full.antialias !== false);
      beSet('beJitterSpacing', full.jitterSpacing || 0); beSet('beJitterAngle', full.jitterAngle || 0);
      beSet('beParticleSize', full.particleSize || 0); beSet('beParticleDensity', full.particleDensity == null ? 100 : full.particleDensity); beSet('beParticleDeviation', full.particleDeviation || 0);
      beSet('beSpeedBlur', full.speedBlur || 0); beSet('bePressureBlur', full.pressureBlur || 0); beSet('beBlend', full.blend || 'source-over');
      beSet('beTilt', full.tilt !== false); beSet('beTiltStrength', full.tiltStrength == null ? 60 : full.tiltStrength);
      beSet('bePatternScale', full.patternScale == null ? 100 : full.patternScale); beSet('bePatternAngle', full.patternAngle || 0); beSet('bePatternRotate', !!full.patternRotate);
      // Nuevos campos de las guías (Forma avanzada, Temblor, Tipo/Textura)
      beSet('beOpacitySaturation', full.opacitySaturation !== false); beSet('beDecreaseOpacity', !!full.decreaseOpacity);
      beSet('beDot', full.dot == null ? 0 : full.dot); beSet('beAddOpacity', !!full.addOpacity); beSet('beConstantOpacity', !!full.constantOpacity);
      beSet('beSpacingLess3', !!full.spacingLess3); beSet('beMsaa', full.msaa !== false);
      beSet('beBindCenter', !!full.bindCenterElliptical); beSet('beBillboardArray', !!full.billboardArray);
      beSet('beFixedThickness', !!full.fixedThickness); beSet('beArrayPerspective', !!full.arrayPerspective); beSet('beMaxSpacing30', !!full.maxSpacing30);
      beSet('beJitterColorMode', full.jitterColorMode || 'pattern'); beSet('beJitterHue', full.jitterHue || 0); beSet('beJitterBrightness', full.jitterBrightness || 0);
      beSet('beJitterColorPerParticle', !!full.jitterColorPerParticle);
      beSet('beScatterOn', (full.scatter || 0) > 0); beSet('beScatter', Math.max(1, full.scatter || 40));
      if ($('beScatter')) $('beScatter').disabled = !($('beScatterOn')?.checked);
      beSet('beParticleAbs', !!full.particleAbs); beSet('beAngleCenter', !!full.angleCenter);
      beSet('beSeparateStroke', !!full.separateStroke); beSet('beSelectShadowColor', !!full.selectShadowColor);
      beSet('beBodyColor', /^#[0-9a-f]{6}$/i.test(full.bodyColor || '') ? full.bodyColor : '#1f2937');
      beSet('beShadowColor', /^#[0-9a-f]{6}$/i.test(full.shadowColor || '') ? full.shadowColor : '#0b0b0b');
      beSet('beAbsoluteShadowSize', !!full.absoluteShadowSize); beSet('beApplyTextureShadow', !!full.applyTextureShadow);
      beSet('beTextureOpacity', full.textureOpacity == null ? 100 : full.textureOpacity); beSet('beTextureLowerLimit', full.textureLowerLimit || 0);
      beSet('beAbsoluteTextureSize', !!full.absoluteTextureSize); beSet('beTextureScale', full.textureScale == null ? 100 : full.textureScale);
      beSet('beTextureAngle', full.textureAngle || 0); beSet('beTextureMoving', full.textureMoving || 0);
      beSet('beTextureAA', full.textureAA !== false); beSet('beTextureInvert', !!full.textureInvert);
      // Pestaña Tipo/Textura según herramienta (los borradores muestran «Textura», guía 118-02)
      const isEraserEditor = K.state.tool === 'eraser';
      $('brushEditorDialog')?.classList.toggle('be-eraser-mode', isEraserEditor);
      const typeTabLabel = document.querySelector('#brushEditorDialog [data-be-tab="type"] span');
      if (typeTabLabel) typeTabLabel.textContent = isEraserEditor ? 'Textura' : 'Tipo';
      syncBeTypeUI();
      const patData = full.patternData || '';
      const setPatVal = (pid, v) => { const el = $(pid); if (el) el.value = v; };
      setPatVal('bePatternData', patData);
      setPatVal('bePatternMode', ['mono', 'color', 'texture', 'blur'].includes(full.patternMode) ? full.patternMode : 'mono');
      setPatVal('bePatternBase', full.patternBase || '#ffffff');
      setPatVal('bePatternSize', String(full.patternSize || 256));
      setPatVal('bePatternTemplate', full.patternTemplate || 'light-diamond');
      setPatVal('bePatternSource', full.patternSource || (patData ? 'created' : 'basic'));
      setPatVal('bePatternName', full.patternName || '');
      if ($('beTexture') && full.texture === 'custom' && !patData) $('beTexture').value = 'none';
      else if ($('beTexture')) $('beTexture').value = full.texture || 'none';
      beRefreshPatternTab();
      beSet('beLockPreview', false);
      $('beHeading').textContent = id ? 'Editar pincel' : 'Nuevo pincel';
      $('beSub').textContent = id ? 'Pincel personalizado' : (builtinId ? 'A partir de un pincel básico' : 'Pincel personalizado');
      $('beMoreMenu').classList.add('hidden');
      document.querySelectorAll('#brushEditorDialog [data-be-tab]').forEach((b) => b.classList.toggle('active', b.dataset.beTab === 'basic'));
      document.querySelectorAll('#brushEditorDialog [data-be-pane]').forEach((p) => p.classList.toggle('active', p.dataset.bePane === 'basic'));
      refreshBeOutputs(); drawBePreview(true);
      } catch (e) {}
    };
    bePopulateRaf = requestAnimationFrame(() => {
      bePopulateRaf = 0;
      bePopulateTimer = setTimeout(() => { bePopulateTimer = 0; populate(); }, 0);
    });
  }

  // Iconos en las pestañas del editor completo (misma estética que el panel inline)
  function injectBeTabIcons() {
    const dlg = $('brushEditorDialog'); if (!dlg) return;
    const icons = { basic: 'i-brush', fade: 'i-blur', shape: 'i-shape', jitter: 'i-spark', type: 'i-cat-tinta', dynamic: 'i-sliders', settings: 'i-settings' };
    dlg.querySelectorAll('[data-be-tab]').forEach((b) => {
      if (b.querySelector('svg')) return;
      const ico = icons[b.dataset.beTab] || 'i-sliders';
      b.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true"><use href="#${ico}"></use></svg>`);
    });
  }

  function initBrushEditor() {
    injectBrushEditor();
    try { injectBeTabIcons(); } catch (e) {}
    injectPatternCreator();
    const dlg = $('brushEditorDialog');
    bindPatternCreator();
    bindPatternTab(dlg);
    // Acciones de archivo JSON dentro de Ajustes del pincel (la esquina ⋮ queda solo para QR)
    const beSettingsPane = dlg.querySelector('.be-pane[data-be-pane="settings"]');
    if (beSettingsPane && !$('beFileActions')) {
      const box = document.createElement('div'); box.id = 'beFileActions'; box.className = 'be-file-actions';
      box.innerHTML = '<button type="button" class="btn small" id="brushImportBtn">Importar pinceles (.json)</button><button type="button" class="btn small" id="brushExportBtn">Exportar personalizados (.json)</button>';
      beSettingsPane.appendChild(box);
      $('brushImportBtn').addEventListener('click', () => { $('brushImportFile')?.click(); });
      $('brushExportBtn').addEventListener('click', () => {
        if (!customBrushes.length) { toast('No hay pinceles personalizados para exportar'); return; }
        const blob = new Blob([JSON.stringify({ kreaBrushes: 1, brushes: customBrushes }, null, 2)], { type: 'application/json' });
        U.downloadBlob(blob, 'krea-pinceles-personalizados.json'); toast('Pinceles exportados');
      });
    }
    // Barra fija Grosor / Opacidad en el pie del editor (como la referencia)
    const beFoot = dlg.querySelector('.dialog-foot');
    if (beFoot && !$('beFootSize')) {
      beFoot.innerHTML = `
        <div class="be-quickbar">
          <div class="be-qb-field"><span>Grosor</span><button type="button" data-befoot="size" data-delta="-1" aria-label="Reducir grosor">−</button><input id="beFootSize" type="range" min="0.3" max="220" step="0.1" value="24"><button type="button" data-befoot="size" data-delta="1" aria-label="Aumentar grosor">+</button><output id="beFootSizeVal">24px</output></div>
          <div class="be-qb-field"><span>Opacidad</span><button type="button" data-befoot="opacity" data-delta="-5" aria-label="Reducir opacidad">−</button><input id="beFootOpacity" type="range" min="1" max="100" value="100"><button type="button" data-befoot="opacity" data-delta="5" aria-label="Aumentar opacidad">+</button><output id="beFootOpacityVal">100%</output></div>
        </div>
        <div class="be-foot-actions"><button type="button" class="btn ghost" id="beCancelBtn">Cancelar</button><button type="button" id="beSaveBtn" class="btn primary">Guardar pincel</button></div>`;
      $('beCancelBtn').addEventListener('click', () => dlg.close());
      $('beFootSize').addEventListener('input', (e) => { $('beSize').value = e.target.value; refreshBeOutputs(); drawBePreview(false); });
      $('beFootOpacity').addEventListener('input', (e) => { $('beOpacity').value = e.target.value; refreshBeOutputs(); drawBePreview(false); });
      beFoot.querySelector('.be-quickbar').addEventListener('click', (e) => {
        const b = e.target.closest('[data-befoot]'); if (!b) return;
        const inp = $(b.dataset.befoot === 'size' ? 'beFootSize' : 'beFootOpacity');
        inp.value = clamp(+inp.value + +b.dataset.delta, +inp.min, +inp.max); inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    // Disposición de referencia: pestañas negras con icono+etiqueta y nombre editable dentro de la vista previa
    const tabIcons = { basic: 'i-brush', fade: 'i-blur', shape: 'i-shape', jitter: 'i-spark', type: 'i-text', dynamic: 'i-sliders', settings: 'i-settings' };
    dlg.querySelectorAll('[data-be-tab]').forEach((b) => {
      if (!b.querySelector('svg')) b.insertAdjacentHTML('afterbegin', `<svg><use href="#${tabIcons[b.dataset.beTab] || 'i-sliders'}"></use></svg>`);
    });
    // Filas de deslizador estilo ibisPaint: − slider + y relleno azul
    const syncBeRowFill = (inp) => {
      if (!inp || inp.type !== 'range') return;
      const mn = +inp.min || 0, mx = +inp.max || 100, v = +inp.value || 0;
      const pct = mx > mn ? clamp((v - mn) / (mx - mn) * 100, 0, 100) : 0;
      inp.style.setProperty('--fill', pct.toFixed(1) + '%');
    };
    dlg.querySelectorAll('.be-pane .be-row').forEach((row) => {
      const inp = row.querySelector('input[type="range"]'); if (!inp || row.dataset.stepper === '1') return;
      row.dataset.stepper = '1';
      const mk = (cls, delta, txt) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'be-step ' + cls; b.dataset.delta = String(delta); b.setAttribute('aria-label', delta < 0 ? 'Reducir' : 'Aumentar'); b.textContent = txt; return b; };
      row.insertBefore(mk('minus', -1, '−'), inp);
      row.appendChild(mk('plus', 1, '+'));
      syncBeRowFill(inp);
    });
    dlg.addEventListener('click', (e) => {
      const st = e.target.closest('.be-step'); if (!st) return;
      e.preventDefault(); e.stopPropagation();
      const row = st.closest('.be-row'); const inp = row && row.querySelector('input[type="range"]'); if (!inp) return;
      const step = Math.abs(+inp.step || 1) || 1;
      inp.value = String(clamp((+inp.value || 0) + (+st.dataset.delta || 0) * step, +inp.min, +inp.max));
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    });
    dlg.addEventListener('input', (e) => { if (e.target && e.target.matches && e.target.matches('.be-body input[type="range"]')) syncBeRowFill(e.target); });
    dlg.addEventListener('change', (e) => { if (e.target && e.target.matches && e.target.matches('.be-body input[type="range"]')) syncBeRowFill(e.target); });
    const nameInp = $('beName'), prevWrap = dlg.querySelector('.be-preview-wrap');
    if (nameInp && prevWrap) {
      nameInp.classList.add('be-name-overlay');
      prevWrap.appendChild(nameInp);
      dlg.querySelector('.be-name')?.remove();
    }
    dlg.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-be-tab]'); if (!tab) return;
      document.querySelectorAll('#brushEditorDialog [data-be-tab]').forEach((b) => b.classList.toggle('active', b === tab));
      document.querySelectorAll('#brushEditorDialog [data-be-pane]').forEach((p) => p.classList.toggle('active', p.dataset.bePane === tab.dataset.beTab));
    });
    dlg.addEventListener('click', (e) => {
      const bt = e.target.closest('#beBrushTypeSeg [data-betype]'); if (!bt) return;
      const inp = $('beBrushType'); if (inp) inp.value = bt.dataset.betype;
      syncBeTypeUI(); refreshBeOutputs(); drawBePreview(false);
    });
    $('beScatterOn')?.addEventListener('change', (e) => {
      const sc = $('beScatter'); if (sc) { if (e.target.checked && (+sc.value || 0) < 1) sc.value = '40'; sc.disabled = !e.target.checked; }
      refreshBeOutputs(); drawBePreview(false);
    });
    $('beRenameBtn')?.addEventListener('click', async () => {
      const cur = ($('beName')?.value || 'Pincel').trim();
      const next = U.askText
        ? await U.askText({ title: 'Renombrar pincel', message: 'Nombre del pincel:', value: cur, okText: 'Renombrar', maxLength: 48 })
        : prompt('Renombrar pincel:', cur);
      if (next == null) return;
      const clean = next.trim().slice(0, 48); if (!clean) return;
      if ($('beName')) $('beName').value = clean;
      toast('Nombre del pincel actualizado');
    });
    $('beResetCustomBtn')?.addEventListener('click', () => {
      if (brushUI.editing) { openBrushEditor(brushUI.editing); toast('Valores del pincel personalizado restablecidos'); return; }
      if (brushUI.editingBuiltin) { openBrushEditor(null, brushUI.editingBuiltin); toast('Valores del pincel básico restablecidos'); return; }
      $('beResetBtn')?.click();
    });
    dlg.addEventListener('input', (e) => {
      if (e.target.id === 'beName') return;
      if (e.target.id === 'beMinSize') { const mn = clamp(+e.target.value || 0.3, 0.3, 220); if ($('beMaxSize') && +$('beMaxSize').value < mn) $('beMaxSize').value = String(mn); }
      if (e.target.id === 'beMaxSize') { const mx = clamp(+e.target.value || 220, 0.3, 220); if ($('beMinSize') && +$('beMinSize').value > mx) $('beMinSize').value = String(mx); }
      refreshBeOutputs(); drawBePreview(false);
    });
    dlg.addEventListener('change', (e) => { refreshBeOutputs(); drawBePreview(false); });
    $('beName').addEventListener('input', () => { /* el nombre no cambia la vista previa */ });
    $('beBackBtn').addEventListener('click', () => dlg.close());
    $('beSaveBtn').addEventListener('click', () => {
      const data = readEditorBrush();
      let id = brushUI.editing;
      if (id) {
        const i = customBrushes.findIndex((b) => b.id === id);
        if (i >= 0) customBrushes[i] = Object.assign({}, customBrushes[i], data); else { data.id = id; customBrushes.push(data); }
      } else {
        id = K.uid(); data.id = id; data.builtin = false; customBrushes.push(data);
      }
      persistCustomBrushes();
      // el pincel guardado pasa a ser el activo: se quita cualquier copia suya en el historial de anteriores
      brushHistory = brushHistory.filter((h) => !(h.kind === 'custom' && h.id === id)); persistBrushHistory();
      brushUI.selectedCustom = id; brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false;
      applyLibraryBrush('custom', id);
      dlg.close(); renderBrushLibrary(); toast(`Pincel guardado: ${data.name}`);
    });
    $('beLockBtn').addEventListener('click', () => { const c = $('beLockPreview'); c.checked = !c.checked; refreshBeOutputs(); if (!c.checked) drawBePreview(true); });
    $('bePreview').addEventListener('click', () => { $('beLockBtn').click(); });
    $('beResetBtn').addEventListener('click', () => {
      const base = Object.assign({}, DYN_DEFAULTS, { opacity: 1, hardness: 0.8, size: 24, stabilizer: 30, category: 'Personalizado', fadeInPct: 0, fadeOutPct: 0, fadeShape: 'linear', fadeForce: true, stabMode: 'realtime' });
      ['beSize', 'beOpacity', 'beHardness', 'beStab'].forEach((f, i) => beSet(f, [24, 100, 80, 30][i]));
      beSet('beSizeStart', 100); beSet('beSizeEnd', 100); beSet('beOpacityStart', 100); beSet('beOpacityEnd', 100); beSet('beStartDuration', 0);
      beSet('beJitterPosition', 0); beSet('beJitterSize', 0); beSet('beJitterOpacity', 0); beSet('beScatter', 0);
      beSet('beFadeInPct', 0); beSet('beFadeOutPct', 0); beSet('beFadeShape', 'linear'); beSet('beFadeForce', true);
      beSet('bePressure', true); beSet('bePressureMin', 20); beSet('bePressureOpacity', 100); beSet('beOpacitySpeed', 0); beSet('beThicknessSpeed', 0);
      beSet('beAngle', 0); beSet('beRoundness', 70); beSet('beFlow', 100); beSet('beSpacing', 10);
      beSet('beShape', 'round'); beSet('beTexture', 'none'); beSet('beType', 'pluma'); beSet('beStabMode', 'realtime');
      beSet('beMinSize', 0.3); beSet('beMaxSize', 220); beSet('beBlend', 'source-over'); beSet('beSize', 24);
      beSet('beBrushType', 'mono'); beSet('beColorMix', 30); beSet('beWetness', 30); beSet('beDragging', 0);
      beSet('beShadowSize', 40); beSet('beShadowAngle', 45); beSet('beShadowDistance', 20);
      beSet('beBlurShape', 'off'); beSet('beBlurDegree', 0); beSet('beBlurStart', 0); beSet('beBlurMiddle', 0); beSet('beBlurEnd', 0); beSet('beJitterBlur', 0);
      beSet('bePatternOpacity', 100); beSet('beFollowRotation', false); beSet('beAntialias', true);
      beSet('beJitterSpacing', 0); beSet('beJitterAngle', 0); beSet('beParticleSize', 0); beSet('beParticleDensity', 100); beSet('beParticleDeviation', 0);
      beSet('beSpeedBlur', 0); beSet('bePressureBlur', 0);
      beSet('beTilt', true); beSet('beTiltStrength', 60);
      beSet('bePatternScale', 100); beSet('bePatternAngle', 0); beSet('bePatternRotate', false);
      beSet('beOpacitySaturation', true); beSet('beDecreaseOpacity', false); beSet('beDot', 0); beSet('beAddOpacity', false);
      beSet('beConstantOpacity', false); beSet('beSpacingLess3', false); beSet('beMsaa', true); beSet('beBindCenter', false);
      beSet('beBillboardArray', false); beSet('beFixedThickness', false); beSet('beArrayPerspective', false); beSet('beMaxSpacing30', false);
      beSet('beJitterColorMode', 'pattern'); beSet('beJitterHue', 0); beSet('beJitterBrightness', 0); beSet('beJitterColorPerParticle', false);
      beSet('beScatterOn', false); beSet('beScatter', 40); if ($('beScatter')) $('beScatter').disabled = true; beSet('beParticleAbs', false); beSet('beAngleCenter', false);
      beSet('beSeparateStroke', false); beSet('beSelectShadowColor', false); beSet('beBodyColor', '#1f2937'); beSet('beShadowColor', '#0b0b0b');
      beSet('beAbsoluteShadowSize', false); beSet('beApplyTextureShadow', false);
      beSet('beTextureOpacity', 100); beSet('beTextureLowerLimit', 0); beSet('beAbsoluteTextureSize', false); beSet('beTextureScale', 100);
      beSet('beTextureAngle', 0); beSet('beTextureMoving', 0); beSet('beTextureAA', true); beSet('beTextureInvert', false);
      syncBeTypeUI();
      bePatternResetCanvas(); if ($('beTexture')) $('beTexture').value = 'none';
      beSet('beLockPreview', false);
      refreshBeOutputs(); drawBePreview(true); toast('Valores del pincel restablecidos');
    });
    $('beMoreBtn').addEventListener('click', (e) => { e.stopPropagation(); $('beMoreMenu').classList.toggle('hidden'); });
    document.addEventListener('click', (e) => { if (e.target.closest('#beMoreMenu,#beMoreBtn')) return; const m = $('beMoreMenu'); if (m && !m.classList.contains('hidden')) m.classList.add('hidden'); });
    $('beMoreMenu').addEventListener('click', (e) => {
      const b = e.target.closest('[data-beact]'); if (!b) return;
      const act = b.dataset.beact; $('beMoreMenu').classList.add('hidden');
      if (act === 'delete') { if (brushUI.editing) deleteCustomBrush(brushUI.editing); else toast('Guarda el pincel como personalizado para poder eliminarlo'); return; }
      if (act === 'export') {
        const data = Object.assign({ id: brushUI.editing || 'nuevo', name: ($('beName').value || 'Pincel').trim() }, readEditorBrush());
        U.downloadBlob(new Blob([JSON.stringify({ kreaBrushes: 1, brushes: [data] }, null, 2)], { type: 'application/json' }), `${U.safeName(data.name, 'pincel')}.json`);
        toast('Pincel exportado'); return;
      }
      if (act === 'duplicate') {
        brushUI.editing = null; brushUI.editingBuiltin = null;
        $('beName').value = (($('beName').value || 'Pincel') + ' copia').slice(0, 48);
        $('beHeading').textContent = 'Duplicar pincel';
        toast('Copia lista: pulsa Guardar pincel'); return;
      }
      if (act === 'reset') { $('beResetBtn').click(); }
    });
    // Cerrar con backdrop
    dlg.addEventListener('click', (e) => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close(); } });
  }

  function initBrushes() {
    injectBrushLibrary();
    initBrushLongPress();
    restoreBrushState();
    // Guardar el estado del pincel cuando se tocan sus controles (tira rápida, panel, estabilizador…)
    const BRUSH_INPUTS = ['optSize', 'optOpacity', 'optHardness', 'optStabilizer', 'optPressure', 'qSize', 'qOpacity', 'brushBarSize', 'brushBarOpacity', 'stabFadeInPct', 'stabFadeOutPct', 'stabFadeShape', 'stabFadeForce', 'fadeApplyBtn'];
    ['input', 'change'].forEach((evt) => document.addEventListener(evt, (e) => {
      const t = e.target; if (t && t.id && BRUSH_INPUTS.includes(t.id)) persistBrushStateSoon();
    }, true));
    document.addEventListener('krea:tool', (e) => { const tl = e.detail && e.detail.tool; if (tl === 'brush' || tl === 'eraser') persistBrushStateSoon(); });
  }

  // ---------------------------------------------------------------------
  // Bloque 4 (color) — Rueda + pestañas Paleta / RVA / HSB y opacidad
  // ---------------------------------------------------------------------
  function applyBrushOpacityPct(pct) {
    if (K.state.tool !== 'brush' && K.state.tool !== 'eraser') { toast('Cambia a Pincel o Borrador para ajustar la opacidad'); return; }
    K.currentBrushOptions().opacity = clamp(pct / 100, 0.01, 1);
    K.syncToolSliders(); if (typeof syncBrushBar === 'function') syncBrushBar();
  }
  function syncColorExtras() {
    const hex = K.state.color || '#1f2937';
    const [r, g, b] = K.hexToRgb(hex);
    const [h, s, v] = U.hexToHsv(hex);
    const set = (id, val, txt) => { const el = $(id); if (!el) return; el.value = val; const out = $(id + 'Val'); if (out) out.textContent = txt; };
    if (!document.querySelector('#colorExtra [data-rva]')) return;
    set('rvaR', Math.round(r * 255), String(Math.round(r * 255))); set('rvaG', Math.round(g * 255), String(Math.round(g * 255))); set('rvaB', Math.round(b * 255), String(Math.round(b * 255)));
    const opts = K.currentBrushOptions();
    set('rvaA', Math.round((opts.opacity == null ? 1 : opts.opacity) * 100), Math.round((opts.opacity == null ? 1 : opts.opacity) * 100) + '%');
    set('hsbH', Math.round(h * 360), Math.round(h * 360) + '°'); set('hsbS', Math.round(s * 100), Math.round(s * 100) + '%'); set('hsbB', Math.round(v * 100), Math.round(v * 100) + '%');
    const sw = $('colorExtraSwatch'); if (sw) sw.style.background = hex;
    const hexLabel = $('colorExtraHex'); if (hexLabel) hexLabel.textContent = hex.toUpperCase();
  }
  function initColorExtras() {
    const panel = document.querySelector('#panelColor .panel.color-panel') || document.querySelector('#panelColor .color-panel'); if (!panel || $('colorExtra')) return;
    panel.insertAdjacentHTML('beforeend', `
      <div class="color-mode-tabs sheet-tabs" role="tablist">
        <button type="button" class="sheet-tab active" data-color-tab="palette">Paleta</button>
        <button type="button" class="sheet-tab" data-color-tab="rva">RVA</button>
        <button type="button" class="sheet-tab" data-color-tab="hsb">HSB</button>
      </div>
      <div id="colorExtra" class="color-extra">
        <div class="color-extra-head"><span class="color-extra-swatch" id="colorExtraSwatch"></span><strong id="colorExtraHex">#1F2937</strong><span class="hint">Color actual</span></div>
        <div class="color-extra-pane" data-color-pane="palette"><p class="hint">Elige un color de la paleta inferior o toca la rueda cromática. El rombo central marca la saturación y el valor actuales.</p></div>
        <div class="color-extra-pane hidden" data-color-pane="rva">
          <div class="rva-grid">
            <label class="rva-slider"><span>R</span><button type="button" data-rva-step="rvaR" data-delta="-1">−</button><input id="rvaR" type="range" min="0" max="255" value="31"><button type="button" data-rva-step="rvaR" data-delta="1">+</button><output id="rvaRVal">31</output></label>
            <label class="rva-slider"><span>G</span><button type="button" data-rva-step="rvaG" data-delta="-1">−</button><input id="rvaG" type="range" min="0" max="255" value="41"><button type="button" data-rva-step="rvaG" data-delta="1">+</button><output id="rvaGVal">41</output></label>
            <label class="rva-slider"><span>B</span><button type="button" data-rva-step="rvaB" data-delta="-1">−</button><input id="rvaB" type="range" min="0" max="255" value="55"><button type="button" data-rva-step="rvaB" data-delta="1">+</button><output id="rvaBVal">55</output></label>
            <label class="rva-slider"><span>Opacidad</span><button type="button" data-rva-step="rvaA" data-delta="-1">−</button><input id="rvaA" type="range" min="1" max="100" value="100"><button type="button" data-rva-step="rvaA" data-delta="1">+</button><output id="rvaAVal">100%</output></label>
          </div>
        </div>
        <div class="color-extra-pane hidden" data-color-pane="hsb">
          <div class="rva-grid">
            <label class="rva-slider"><span>H</span><button type="button" data-hsb-step="hsbH" data-delta="-1">−</button><input id="hsbH" type="range" min="0" max="360" value="220"><button type="button" data-hsb-step="hsbH" data-delta="1">+</button><output id="hsbHVal">220°</output></label>
            <label class="rva-slider"><span>S</span><button type="button" data-hsb-step="hsbS" data-delta="-1">−</button><input id="hsbS" type="range" min="0" max="100" value="40"><button type="button" data-hsb-step="hsbS" data-delta="1">+</button><output id="hsbSVal">40%</output></label>
            <label class="rva-slider"><span>B</span><button type="button" data-hsb-step="hsbB" data-delta="-1">−</button><input id="hsbB" type="range" min="0" max="100" value="22"><button type="button" data-hsb-step="hsbB" data-delta="1">+</button><output id="hsbBVal">22%</output></label>
          </div>
        </div>
      </div>`);
    const tabs = panel.querySelector('.color-mode-tabs');
    tabs.addEventListener('click', (e) => {
      const t = e.target.closest('[data-color-tab]'); if (!t) return;
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === t));
      panel.querySelectorAll('[data-color-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.colorPane !== t.dataset.colorTab));
      syncColorExtras();
    });
    const applyRva = () => {
      const r = +$('rvaR').value, g = +$('rvaG').value, b = +$('rvaB').value;
      K.setColor(K.rgbToHex(r, g, b)); applyBrushOpacityPct(+$('rvaA').value); syncColorExtras();
    };
    ['rvaR', 'rvaG', 'rvaB', 'rvaA'].forEach((id) => $(id).addEventListener('input', applyRva));
    const applyHsb = () => {
      const h = +$('hsbH').value / 360, s = +$('hsbS').value / 100, v = +$('hsbB').value / 100;
      K.setColor(U.hsvToHex(h, s, v)); syncColorExtras();
    };
    ['hsbH', 'hsbS', 'hsbB'].forEach((id) => $(id).addEventListener('input', applyHsb));
    panel.addEventListener('click', (e) => {
      const rs = e.target.closest('[data-rva-step]'); const hs = e.target.closest('[data-hsb-step]');
      if (rs) { const inp = $(rs.dataset.rvaStep); inp.value = clamp(+inp.value + +rs.dataset.delta, +inp.min, +inp.max); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      if (hs) { const inp = $(hs.dataset.hsbStep); inp.value = clamp(+inp.value + +hs.dataset.delta, +inp.min, +inp.max); inp.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    // El rombo central de la rueda: ya lo dibuja KreaUI; forzamos un redibujado nítido al abrir Color
    document.querySelectorAll('.sheet-tab[data-panel-tab="color"]').forEach((b) => b.addEventListener('click', () => setTimeout(() => { try { U.syncColorControls(); syncColorExtras(); } catch (e) {} }, 70)));
    $('railColorBtn')?.addEventListener('click', () => setTimeout(syncColorExtras, 80));
    document.addEventListener('krea:color', syncColorExtras);
    ['optOpacity', 'qOpacity', 'brushBarOpacity'].forEach((id) => $(id)?.addEventListener('input', syncColorExtras));
    panel.querySelector('.color-well')?.addEventListener('click', () => setTimeout(syncColorExtras, 0));
    syncColorExtras();
  }

  // ---------------------------------------------------------------------
  // Bloque 5 — Modal Guardar imagen (PNG / JPEG / PSD)
  // ---------------------------------------------------------------------
  const SAVE_PREFS_KEY = 'krea:saveImagePrefs';
  let savePrefs = Object.assign({ format: 'png', transparent: false, colorSpace: 'rgb', profile: true, intent: 'relcol', bpc: true, quality: 92 }, LS.get(SAVE_PREFS_KEY, {}));

  // CRC32 para insertar el chunk sRGB real en archivos PNG
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  async function addSrgbChunkToPng(blob, intent) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    // Firma PNG (8) + IHDR (25) => insertar después
    if (buf.length < 33 || buf[0] !== 0x89 || buf[1] !== 0x50) return blob;
    const ihdrLen = (buf[8] << 24) | (buf[9] << 16) | (buf[10] << 8) | buf[11];
    const pos = 8 + 4 + 4 + ihdrLen + 4;
    const type = [0x73, 0x52, 0x47, 0x42]; // sRGB
    const data = [intent & 255];
    const crcInput = new Uint8Array([...type, ...data]);
    const crc = crc32(crcInput);
    const chunk = new Uint8Array(4 + 4 + 1 + 4);
    chunk[0] = 0; chunk[1] = 0; chunk[2] = 0; chunk[3] = 1; chunk[4] = 0x73; chunk[5] = 0x52; chunk[6] = 0x47; chunk[7] = 0x42; chunk[8] = intent & 255;
    chunk[9] = (crc >>> 24) & 255; chunk[10] = (crc >>> 16) & 255; chunk[11] = (crc >>> 8) & 255; chunk[12] = crc & 255;
    const out = new Uint8Array(buf.length + chunk.length);
    out.set(buf.subarray(0, pos), 0); out.set(chunk, pos); out.set(buf.subarray(pos), pos + chunk.length);
    return new Blob([out], { type: 'image/png' });
  }
  const INTENT_CODES = { perceptual: 0, relcol: 1, saturation: 2, abscol: 3 };

  function buildSaveDialog() {
    const dlg = $('exportDialog'); if (!dlg) return;
    const body = dlg.querySelector('.dialog-body');
    if (!body || body.dataset.reskin === '1') return;
    body.dataset.reskin = '1';
    dlg.querySelector('.dialog-head h2').textContent = 'Guardar imagen';
    body.innerHTML = `
      <div class="save-grid">
        <div class="save-section-title">Básico</div>
        <div class="save-card">
          <div class="save-row save-row-stack"><span>Tipo de archivo</span>
            <div class="save-format-row" id="saveFormatRow">
              <button type="button" class="save-format active" data-format="png"><strong>PNG</strong></button>
              <button type="button" class="save-format" data-format="jpeg"><strong>JPEG</strong></button>
              <button type="button" class="save-format" data-format="psd"><strong>PSD</strong></button>
            </div>
          </div>
          <label class="save-toggle"><span>Transparente</span><input id="exportTransparent" type="checkbox"></label>
          <select id="exportFormat" class="hidden" aria-hidden="true"><option value="png">PNG</option><option value="jpeg">JPEG</option><option value="psd">PSD</option></select>
        </div>
        <label class="save-row save-filename"><span>Nombre del archivo</span><input id="exportName" type="text" maxlength="80" value="krea" spellcheck="false"></label>
        <div class="save-section-title">Color</div>
        <div class="save-card">
          <label class="save-row"><span>Espacio de color</span><select id="exportColorSpace"><option value="rgb">RGB</option></select></label>
          <label class="save-row"><span>Perfil de color</span><select id="exportProfileSel"><option value="srgb">sRGB</option><option value="none">Sin perfil</option></select></label>
          <label class="save-row"><span>Intención de renderizado</span><select id="exportIntent"><option value="relcol">Colorimétrico relativo</option><option value="perceptual">Perceptual</option><option value="saturation">Saturación</option><option value="abscol">Colorimétrico absoluto</option></select></label>
          <label class="save-row"><span>Compensación de punto negro</span><select id="exportBpc"><option value="on">Activada</option><option value="off">Desactivada</option></select></label>
        </div>
        <label class="save-row save-quality" id="saveQualityRow"><span>Calidad JPEG</span><input id="exportQuality" type="range" min="40" max="100" value="92"><output id="exportQualityVal">92%</output></label>
        <p id="exportInfo" class="hint">Se guardará en tu dispositivo a resolución completa.</p>
      </div>`;
    // Quitar listeners antiguos clonando el botón de exportar
    const oldBtn = $('doExportBtn');
    const btn = oldBtn.cloneNode(true); oldBtn.parentNode.replaceChild(btn, oldBtn);
    btn.innerHTML = '<span>Aceptar</span>';
    btn.addEventListener('click', doReskinExport);
    dlg.addEventListener('click', (e) => {
      const f = e.target.closest('[data-format]'); if (!f) return;
      savePrefs.format = f.dataset.format; writeSavePrefsToUI(); persistSavePrefs();
    });
    $('exportQuality').addEventListener('input', (e) => { $('exportQualityVal').textContent = e.target.value + '%'; savePrefs.quality = +e.target.value; persistSavePrefs(); });
    ['exportTransparent', 'exportColorSpace', 'exportProfileSel', 'exportIntent', 'exportBpc'].forEach((id) => $(id).addEventListener('change', () => { readSavePrefsFromUI(); persistSavePrefs(); }));
    $('exportName').addEventListener('input', () => { if (K.state.doc) savePrefs.name = $('exportName').value; });
  }
  function persistSavePrefs() { LS.set(SAVE_PREFS_KEY, savePrefs); }
  function writeSavePrefsToUI() {
    const f = savePrefs.format || 'png';
    document.querySelectorAll('#saveFormatRow [data-format]').forEach((b) => b.classList.toggle('active', b.dataset.format === f));
    if ($('exportFormat')) $('exportFormat').value = f;
    if ($('exportTransparent')) $('exportTransparent').checked = !!savePrefs.transparent;
    if ($('exportProfileSel')) $('exportProfileSel').value = savePrefs.profile === false ? 'none' : 'srgb';
    if ($('exportIntent')) $('exportIntent').value = savePrefs.intent || 'relcol';
    if ($('exportBpc')) $('exportBpc').value = savePrefs.bpc === false ? 'off' : 'on';
    if ($('exportQuality')) { $('exportQuality').value = savePrefs.quality || 92; $('exportQualityVal').textContent = (savePrefs.quality || 92) + '%'; }
    if ($('saveQualityRow')) $('saveQualityRow').style.display = f === 'jpeg' ? '' : 'none';
    const doc = K.state.doc;
    const fmtLabel = f === 'png' ? 'PNG' : (f === 'jpeg' ? 'JPEG' : 'PSD con capas');
    if ($('exportInfo')) $('exportInfo').textContent = doc ? `${fmtLabel} · ${doc.width} × ${doc.height} px · ${doc.dpi || 96} ppp · RGB${savePrefs.profile === false ? '' : ' · sRGB'}${savePrefs.bpc === false ? '' : ' · compensación de punto negro'}. Se guarda solo en tu dispositivo.` : '';
  }
  function readSavePrefsFromUI() {
    savePrefs.transparent = !!$('exportTransparent')?.checked;
    savePrefs.colorSpace = $('exportColorSpace')?.value || 'rgb';
    savePrefs.profile = $('exportProfileSel')?.value !== 'none';
    savePrefs.intent = $('exportIntent')?.value || 'relcol';
    savePrefs.bpc = $('exportBpc')?.value !== 'off';
    savePrefs.quality = +($('exportQuality')?.value || 92);
    if ($('exportName')?.value) savePrefs.name = $('exportName').value;
  }
  async function doReskinExport() {
    if (!K.state.doc) return;
    readSavePrefsFromUI(); persistSavePrefs();
    const doc = K.state.doc, fmt = savePrefs.format || 'png';
    const base = U.safeName(($('exportName')?.value || doc.name || 'krea'), 'krea');
    try {
      if (fmt === 'psd') {
        const bytes = IO.buildPsdBytes(doc, 'rgb');
        const saved = await U.downloadBlob(new Blob([bytes], { type: 'image/vnd.adobe.photoshop' }), `${base}.psd`);
        if (saved === false) return;
        $('exportDialog').close(); toast(`Guardado como ${base}.psd (capas RGB)`);
        return;
      }
      let transparent = !!savePrefs.transparent && fmt === 'png';
      const cv = K.composeDocumentCanvas(doc.width, doc.height, transparent ? { includeBackground: false, overrideBg: null } : { includeBackground: true, overrideBg: doc.background || '#ffffff' });
      let blob;
      if (fmt === 'jpeg') {
        // JPEG no tiene canal alfa: garantizamos fondo blanco
        const flat = K.createCanvas(doc.width, doc.height); const fx = flat.getContext('2d');
        fx.fillStyle = '#ffffff'; fx.fillRect(0, 0, doc.width, doc.height);
        if (doc.background === null) fx.drawImage(cv, 0, 0); else fx.drawImage(cv, 0, 0);
        blob = await U.canvasToBlob(flat, 'image/jpeg', clamp(savePrefs.quality || 92, 40, 100) / 100);
        const saved = await U.downloadBlob(blob, `${base}.jpg`);
        if (saved === false) return;
        $('exportDialog').close(); toast(`Guardado como ${base}.jpg · RGB · sRGB`);
        return;
      }
      blob = await U.canvasToBlob(cv, 'image/png');
      if (savePrefs.profile !== false) blob = await addSrgbChunkToPng(blob, INTENT_CODES[savePrefs.intent] == null ? 1 : INTENT_CODES[savePrefs.intent]);
      const saved = await U.downloadBlob(blob, `${base}.png`);
      if (saved === false) return;
      $('exportDialog').close();
      toast(`Guardado como ${base}.png${savePrefs.profile === false ? '' : ' con perfil sRGB'}`);
    } catch (e) {
      console.error(e); toast('No se pudo guardar la imagen');
    }
  }
  function initSaveDialog() {
    buildSaveDialog();
    K.openExportDialog = function () {
      if (!K.state.doc) return;
      buildSaveDialog();
      $('exportName').value = savePrefs.name && savePrefs.name !== 'krea' ? savePrefs.name : K.slugify(K.state.doc.name);
      writeSavePrefsToUI();
      const d = $('exportDialog'); if (!d.open) d.showModal();
    };
    // El botón del menú ← (bmExportDialog) conserva su listener original que llama a K.openExportDialog, ya sobrescrito.
  }

  // ---------------------------------------------------------------------
  // Bloque 6 — Ajustes locales completos
  // ---------------------------------------------------------------------
  const chk = (id, label) => `<label class="check-row"><input id="${id}" type="checkbox"><span>${label}</span></label>`;
  const num = (id, label, min, max, step) => `<label class="field-row"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" step="${step || 1}"></label>`;
  const sel = (id, label, opts) => `<label class="field-row"><span>${label}</span><select id="${id}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  const rng = (id, label, min, max, step) => `<label class="slider-row"><span>${label}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step || 1}"><output id="${id}Val"></output></label>`;
  const radioRow = (name, opts) => `<div class="segmented" data-seg="${name}">${opts.map(([v, t]) => `<button type="button" data-value="${v}">${t}</button>`).join('')}</div>`;

  function buildSettingsDialog() {
    const dlg = $('settingsDialog'); if (!dlg || dlg.dataset.reskin === '1') return;
    dlg.dataset.reskin = '1';
    dlg.classList.add('settings-full');
    dlg.querySelector('.dialog-head h2').textContent = 'Ajustes';
    const body = dlg.querySelector('.dialog-body');
    const foot = dlg.querySelector('.dialog-foot');
    body.innerHTML = `
      <div class="settings-layout">
        <div class="settings-panes settings-panes-stacked">
          <section class="settings-pane" data-span="gesture">
            <h3>Gesto</h3>
            ${chk('s2GestureUndo2', 'Deshacer con gesto de 2 dedos')}
            ${chk('s2GestureRedo3', 'Rehacer con gesto de 3 dedos')}
            ${num('s2QuickPickTime', 'Cuentagotas rápido: tiempo de pulsación (segundos)', 0.1, 2, 0.05)}
            ${chk('s2ShowRotation', 'Ver indicador de rotación del lienzo')}
            <p class="hint">Los gestos de 2 y 3 dedos funcionan en pantallas táctiles. El cuentagotas rápido mantiene pulsado para tomar color sin cambiar de herramienta.</p>
          </section>
          <section class="settings-pane" data-span="interface">
            <h3>Interfaz</h3>
            <div class="settings-left-bar-toggle">
              ${chk('s2LeftToolbar', 'Barra lateral fija de herramientas (tableta/PC)')}
              <p class="hint">Muestra a la izquierda la barra vertical desplazable con las herramientas; la herramienta activa se marca en azul. En Android teléfono se usa el selector emergente.</p>
            </div>
            ${chk('s2RefWindow', 'Mostrar ventana de referencia')}
            <p class="hint">La interfaz usa el tema normal de ibisPaint. La única personalización visual es el <b>color externo del lienzo</b> (abajo).</p>
            ${sel('s2ZoomInterp', 'Interpolación al hacer zoom', [['smooth', 'Suave'], ['crisp', 'Pixelado']])}
            ${chk('s2PixelSmall', 'Pixelado para lienzos pequeños')}
            ${chk('s2SuggestAfterImport', 'Sugerir procesamiento después de importar')}
            ${sel('s2ToolPaletteCols', 'Columnas del selector emergente de herramientas', [['1', '1 columna'], ['2', '2 columnas'], ['3', '3 columnas']])}
            ${chk('s2ToolLabels', 'Mostrar etiqueta en el selector emergente de herramientas')}
            ${chk('s2UndoMsg', 'Mostrar mensaje al deshacer')}
            ${chk('s2Sound', 'Sonido de interfaz')}
            ${num('s2LayerRowNormal', 'Altura de fila de capa normal (px)', 40, 120, 1)}
            ${num('s2LayerRowFloating', 'Altura de fila de capa flotante (px)', 36, 100, 1)}
            ${chk('s2DragLeftReorder', 'Arrastrar desde el lado izquierdo para reordenar capas')}
            ${sel('s2ThumbMode', 'Miniatura de capa', [['all', 'Todo el lienzo'], ['solo', 'Solo contenidos']])}
            <div class="field-row"><span>Color externo del lienzo</span><input id="s2BgColor" type="color" value="#9a9da0"><button type="button" class="btn small" id="s2BgResetBtn">Restablecer</button></div>
            <p class="hint">Solo afecta al fondo del área de trabajo fuera del lienzo; no cambia el canvas ni la exportación.</p>
            <label class="slider-row compact"><span>Intensidad de textura del lienzo</span><input id="s2TexStrength" type="range" min="0" max="100" step="1" value="100"><output id="s2TexStrengthVal">100%</output></label>
            <p class="hint">Se aplica a la textura de fondo del lienzo actual y a las que elijas después.</p>
            ${chk('s2VideoWatermark', 'Marca de agua en vídeos exportados')}
            ${chk('s2ShowShortcuts', 'Mostrar atajos de teclado en las ayudas')}
            <button type="button" class="btn small" id="s2ShowKeymapBtn">Mostrar atajos de teclado</button>
            ${chk('s2PickerNoLayerSelect', 'Deshabilitar la selección de capa con el cuentagotas')}
          </section>
          <section class="settings-pane" data-span="pressure">
            <div class="pressure-card">
              <div class="pressure-head">Sensibilidad a la presión</div>
              <div class="pressure-content">
                <label class="pressure-toggle-row">
                  <span>Usar sensibilidad a la presión</span>
                  <span class="vm-switch pressure-switch"><input id="s2PressureOn" type="checkbox" aria-label="Usar sensibilidad a la presión"><i></i></span>
                </label>
                <div class="pressure-adjust-label">Ajuste de presión</div>
                <p class="pen-lock-note" id="s2PressureLockNote">Conecta una tableta gráfica (lápiz) para editar la curva de presión.</p>
                <div id="s2PressureControls" class="pressure-lock-group">
                  <div class="pressure-editor">
                    <canvas id="pressureCanvas" width="460" height="390" aria-label="Curva de salida frente a presión del lápiz"></canvas>
                  </div>
                  <div class="pressure-actions">
                    <button type="button" class="pressure-action-btn" id="s2PressureWeakBtn">Sensibilidad débil</button>
                    <button type="button" class="pressure-action-btn" id="s2PressureResetBtn">Restablecer</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="pressure-card touch-offset-card">
              <div class="pressure-head">Desplazamiento táctil</div>
              <div class="pressure-content">
                <p class="hint">Corrige la posición donde aparece el trazo respecto al dedo o lápiz. El valor se suma a las coordenadas del puntero.</p>
                <div class="touch-offset-editor">
                  <div class="dpad" role="group" aria-label="Cruceta de desplazamiento táctil">
                    <button type="button" data-dpad="up" aria-label="Subir">▲</button>
                    <button type="button" data-dpad="left" aria-label="Izquierda">◀</button>
                    <button type="button" data-dpad="reset" class="dpad-center" aria-label="Centrar">●</button>
                    <button type="button" data-dpad="right" aria-label="Derecha">▶</button>
                    <button type="button" data-dpad="down" aria-label="Bajar">▼</button>
                  </div>
                  <div class="touch-readout"><strong id="s2TouchReadout">(0.0, 0.0)</strong><button type="button" class="btn small" id="s2TouchResetBtn">Restablecer</button></div>
                </div>
              </div>
            </div>
          </section>
          <section class="settings-pane" data-span="cursor">
            <h3>Cursor</h3>
            ${sel('s2CursorBrush', 'Herramienta pincel', [['circle', 'Círculo del tamaño del pincel'], ['crosshair', 'Cruz fina'], ['dot', 'Punto'], ['default', 'Cursor del sistema']])}
            ${sel('s2CursorOther', 'Demás herramientas', [['crosshair', 'Cruz'], ['cell', 'Celda'], ['default', 'Cursor del sistema'], ['pointer', 'Puntero']])}
            ${chk('s2CursorCross', 'Mostrar marca de cruz en el centro del cursor')}
            ${sel('s2CursorMouse', 'Cursor del ratón en el lienzo', [['default', 'Normal'], ['none', 'Ocultar (solo círculo del pincel)'], ['crosshair', 'Cruz']])}
            ${chk('s2CursorContext', 'Cambiar la forma del cursor según la situación (pincel, borrador, selector)')}
          </section>
          <section class="settings-pane" data-span="pen">
            <h3>Lápiz</h3>
            <p class="pen-lock-note" id="s2PenLockNote">Conecta una tableta gráfica externa (lápiz) y toca el lienzo con ella para desbloquear la presión, el rechazo de palma y los botones del lápiz.</p>
            <div class="pen-compat"><button type="button" class="btn small" id="s2PenCompatBtn">Ver lápices compatibles</button><button type="button" class="btn small" id="s2PenTestBtn">Probar lápiz</button><span id="s2PenStatus" class="hint">Detección: PointerEvent (lápiz, táctil y ratón).</span></div>
            <div id="s2PenCompatInfo" class="settings-note hidden"></div>
            <div id="s2PenControls">
              ${chk('s2PenPressure', 'Usar presión del lápiz')}
              ${chk('s2PalmRejection', 'Rechazo de palma (ignorar tacto mientras se usa el lápiz)')}
            </div>
            <div class="settings-card pen-buttons-card" id="s2PenButtonsCard">
              <div class="km-head"><strong>Botones del lápiz y tableta</strong><button type="button" class="km-reset" data-penmap-reset>Restablecer botones</button></div>
              <p class="penmap-status" data-penmap-status></p>
              <div class="penmap-grid" id="s2PenMapGrid">
                <label class="penmap-row"><span>Botón 1 del lápiz</span><select data-penmap-slot="b1" aria-label="Acción del Botón 1 del lápiz"></select></label>
                <button type="button" class="btn small penmap-key-btn" data-penmap-key="b1">Asignar tecla…</button>
                <label class="penmap-row"><span>Botón 2 del lápiz</span><select data-penmap-slot="b2" aria-label="Acción del Botón 2 del lápiz"></select></label>
                <button type="button" class="btn small penmap-key-btn" data-penmap-key="b2">Asignar tecla…</button>
                <label class="penmap-row"><span>Goma del lápiz</span><select data-penmap-slot="eraser" aria-label="Acción de la goma del lápiz"></select></label>
                <button type="button" class="btn small penmap-key-btn" data-penmap-key="eraser">Asignar tecla…</button>
              </div>
              <p class="settings-note">Elige una acción para cada botón del lápiz o pulsa «Asignar tecla…» para abrir la lista de teclas, signos y comandos (Ctrl+Z, Ctrl+Y, E, [ ], etc.) o detectar una tecla física. En Android/tableta no necesitas teclado: toca la lista. Se guarda en este dispositivo.</p>
            </div>
            <div class="settings-card tablet-buttons-card" id="s2TabletButtonsCard">
              <div class="km-head"><strong>Botones de la tableta (ExpressKeys)</strong><button type="button" class="km-reset" data-tablet-reset>Restablecer botones</button></div>
              <p class="penmap-status" data-tablet-status></p>
              <div class="penmap-grid" data-tablet-buttons id="s2TabletButtons"></div>
              <p class="settings-note">Configura hasta 8 botones físicos de tu tableta: elige su comando y asígnale la tecla que emite el botón (detectándola o desde la lista de teclas/signos/comandos). En Android/tableta puedes usar la lista sin teclado físico; en PC normalmente no hace falta si ya usas los atajos de teclado.</p>
            </div>
          </section>
          <section class="settings-pane" data-span="perms">
            <h3>Permisos de cámara, micrófono y archivos</h3>
            <p class="hint">Krea es 100 % local: la cámara (escáner QR), el micrófono (grabar audio) y los archivos (abrir/guardar imágenes y proyectos) solo se usan cuando tú los eliges. Acepta o revisa cada acceso aquí.</p>
            <div class="perm-list">
              <div class="perm-row" data-perm="camera"><span class="perm-ico"><svg><use href="#i-camera"></use></svg></span><div><span class="perm-name">Cámara</span><span class="perm-state" id="permStateCamera">Comprobando…</span></div><button type="button" class="btn small primary" id="permBtnCamera">Permitir cámara</button></div>
              <div class="perm-row" data-perm="microphone"><span class="perm-ico"><svg><use href="#i-music"></use></svg></span><div><span class="perm-name">Micrófono</span><span class="perm-state" id="permStateMicrophone">Comprobando…</span></div><button type="button" class="btn small primary" id="permBtnMicrophone">Permitir micrófono</button></div>
              <div class="perm-row" data-perm="files"><span class="perm-ico"><svg><use href="#i-folder"></use></svg></span><div><span class="perm-name">Archivos</span><span class="perm-state" id="permStateFiles">Se concede al elegir archivos con el selector del sistema (no requiere permisos peligrosos).</span></div><button type="button" class="btn small" id="permBtnFiles">Elegir archivo…</button></div>
            </div>
            <p class="hint" id="permNativeNote">En el APK de Android, los permisos de cámara y micrófono se piden con el diálogo del sistema; los archivos se abren con el selector seguro de Android sin acceso libre a tu almacenamiento.</p>
          </section>
          <section class="settings-pane" data-span="pro">
            <h3>Para profesionales</h3>
            ${chk('s2ProSaveFill', 'Guardar ajustes de Relleno')}
            ${chk('s2ProSaveStab', 'Guardar ajustes de Estabilizador')}
            ${chk('s2ProSaveShape', 'Guardar ajustes de Herramienta de forma')}
            ${chk('s2ProSaveSelect', 'Guardar ajustes de Selección')}
            ${chk('s2ProSaveFilter', 'Guardar ajustes de Filtro')}
            ${chk('s2ProSaveAdjust', 'Guardar ajustes de Capa de ajuste')}
            ${chk('s2ProLayerActive', 'Capa agregada como actual (si se desactiva, se añade arriba sin cambiar la activa)')}
            ${chk('s2ProSizeCanvas', 'El grosor del pincel depende del tamaño del lienzo al redimensionar')}
            ${chk('s2ProAutoMem', 'Ajuste automático de memoria de textura')}
            ${chk('s2ProPredict', 'Predicción de pincelada')}
            ${chk('s2ProTouchHistory', 'Completado del historial táctil')}
          </section>
          <section class="settings-pane" data-span="reset">
            <h3>Restablecer y otro</h3>
            <div class="reset-grid">
              <button type="button" class="btn small" data-reset="tutorials">Ver tutoriales de nuevo</button>
              <button type="button" class="btn small" data-reset="brushesBasic">Restablecer pinceles básicos</button>
              <button type="button" class="btn small" data-reset="brushesCustom">Restablecer pinceles personalizados</button>
              <button type="button" class="btn small" data-reset="palettes">Restablecer paletas</button>
              <button type="button" class="btn small" data-reset="filters">Restablecer filtros</button>
              <button type="button" class="btn small" data-reset="adjust">Restablecer capas de ajuste</button>
              <button type="button" class="btn small" data-reset="pen">Restablecer lápiz</button>
              <button type="button" class="btn small" data-reset="fonts">Desinstalar fuentes importadas</button>
              <button type="button" class="btn small k-danger-btn" data-reset="refs">Eliminar referencias</button>
              <button type="button" class="btn small k-danger-btn" data-reset="patterns">Eliminar imágenes patrón de pincel</button>
              <button type="button" class="btn small k-danger-btn" data-reset="backups">Eliminar copias de seguridad</button>
              <button type="button" class="btn small k-danger-btn" data-reset="ip">Eliminar derechos de propiedad intelectual</button>
            </div>
            <p class="hint">Estas acciones afectan solo a los datos locales de Krea en este navegador. Los recursos propios de la app no se descargan ni se comparten.</p>
          </section>
        </div>
      </div>`;
    foot.innerHTML = `<button type="button" class="btn ghost" id="settingsResetBtn">Restablecer todo</button><button type="button" class="btn primary" id="settingsSaveBtn">Guardar ajustes</button>`;
    // Curva de presión interactiva (diseño tipo ibisPaint: salida vs presión, línea roja de referencia)
    const PRESSURE_WEAK_CURVE = [[0, 0.35], [0.5, 0.68], [1, 1]];
    let curvePts = settings.pressurePoints.map((p) => [p[0], p[1]]);
    const pcv = $('pressureCanvas'); const pctx = pcv.getContext('2d');
    const pLayout = { left: 74, right: 24, top: 22, bottom: 58 };
    const plot = { x: pLayout.left, y: pLayout.top, w: pcv.width - pLayout.left - pLayout.right, h: pcv.height - pLayout.top - pLayout.bottom };
    const sameCurve = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) < 0.005 && Math.abs(p[1] - b[i][1]) < 0.005);
    const updatePressureButtons = () => {
      const weak = $('s2PressureWeakBtn'), reset = $('s2PressureResetBtn');
      const sorted = curvePts.slice().sort((a, b) => a[0] - b[0]);
      if (weak) weak.classList.toggle('active', sameCurve(sorted, PRESSURE_WEAK_CURVE));
      if (reset) reset.classList.toggle('active', sameCurve(sorted, SETTINGS_DEFAULTS.pressurePoints));
    };
    const drawPressure = () => {
      pctx.clearRect(0, 0, pcv.width, pcv.height);
      const css = getComputedStyle(document.documentElement);
      const muted = '#c9cdd2';
      // Fondo del gráfico con marco claro, como la referencia
      pctx.fillStyle = '#30343a';
      pctx.fillRect(plot.x, plot.y, plot.w, plot.h);
      pctx.strokeStyle = 'rgba(255,255,255,.09)'; pctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const gx = plot.x + plot.w * i / 4, gy = plot.y + plot.h * i / 4;
        pctx.beginPath(); pctx.moveTo(gx, plot.y); pctx.lineTo(gx, plot.y + plot.h); pctx.stroke();
        pctx.beginPath(); pctx.moveTo(plot.x, gy); pctx.lineTo(plot.x + plot.w, gy); pctx.stroke();
      }
      // Curva suavizada (monótona) en blanco
      const toXY = (p) => [plot.x + p[0] * plot.w, plot.y + (1 - p[1]) * plot.h];
      const pts = curvePts.slice().sort((a, b) => a[0] - b[0]);
      pctx.strokeStyle = '#f4f5f6'; pctx.lineWidth = 2.6; pctx.lineJoin = 'round'; pctx.lineCap = 'round'; pctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const t = i / 140; const v = monotoneEval(pts, t);
        const x = plot.x + t * plot.w, y = plot.y + (1 - v) * plot.h;
        if (i === 0) pctx.moveTo(x, y); else pctx.lineTo(x, y);
      }
      pctx.stroke();
      // Línea roja de referencia (respuesta lineal 1:1)
      pctx.strokeStyle = '#e5382f'; pctx.lineWidth = 1.8; pctx.beginPath();
      pctx.moveTo(plot.x, plot.y + plot.h); pctx.lineTo(plot.x + plot.w, plot.y); pctx.stroke();
      // Puntos de control negros
      pts.forEach((p) => {
        const [x, y] = toXY(p);
        pctx.beginPath(); pctx.arc(x, y, 7, 0, Math.PI * 2);
        pctx.fillStyle = '#0b0c0e'; pctx.fill();
        pctx.strokeStyle = 'rgba(255,255,255,.28)'; pctx.lineWidth = 1.2; pctx.stroke();
      });
      // Marco del gráfico
      pctx.strokeStyle = 'rgba(245,246,247,.9)'; pctx.lineWidth = 1.5;
      pctx.strokeRect(plot.x, plot.y, plot.w, plot.h);
      // Etiquetas de ejes (como ibisPaint)
      pctx.fillStyle = muted; pctx.font = '600 13px system-ui, -apple-system, "Segoe UI", sans-serif';
      pctx.textAlign = 'center'; pctx.textBaseline = 'middle';
      pctx.fillText('Presión del lápiz', plot.x + plot.w / 2, plot.y + plot.h + 28);
      pctx.save();
      pctx.translate(22, plot.y + plot.h / 2);
      pctx.rotate(-Math.PI / 2);
      pctx.fillText('Presión de salida', 0, 0);
      pctx.restore();
      updatePressureButtons();
    };
    let dragIdx = -1;
    const pFromEvent = (e) => {
      const r = pcv.getBoundingClientRect();
      const x = ((e.clientX - r.left) / Math.max(1, r.width)) * pcv.width;
      const y = ((e.clientY - r.top) / Math.max(1, r.height)) * pcv.height;
      return [clamp((x - plot.x) / plot.w, 0, 1), clamp(1 - (y - plot.y) / plot.h, 0, 1)];
    };
    pcv.addEventListener('pointerdown', (e) => {
      const [ux, uy] = pFromEvent(e); const pts = curvePts.slice().sort((a, b) => a[0] - b[0]);
      let best = -1, bd = 1e9; pts.forEach((p, i) => { const d = Math.hypot((p[0] - ux) * plot.w, (p[1] - uy) * plot.h); if (d < bd) { bd = d; best = i; } });
      if (bd > 24) {
        if (pts.length >= 8) return;
        pts.push([ux, uy]); pts.sort((a, b) => a[0] - b[0]); best = pts.findIndex((p) => p[0] === ux && p[1] === uy); curvePts = pts;
      }
      dragIdx = best; try { pcv.setPointerCapture(e.pointerId); } catch (err) {} drawPressure(); e.preventDefault();
    });
    pcv.addEventListener('pointermove', (e) => {
      if (dragIdx < 0) return;
      const pts = curvePts.slice().sort((a, b) => a[0] - b[0]); const [ux, uy] = pFromEvent(e);
      // Todos los puntos (incluidas las esquinas) se mueven libremente en X e Y
      // dentro del margen del gráfico, conservando el orden horizontal de la curva.
      const GAP = 0.02;
      if (dragIdx === 0) {
        const hi = Math.max(0, pts[1][0] - GAP);
        pts[0] = [clamp(ux, 0, hi), clamp(uy, 0, 1)];
      } else if (dragIdx === pts.length - 1) {
        const lo = Math.min(1, pts[pts.length - 2][0] + GAP);
        pts[pts.length - 1] = [clamp(ux, lo, 1), clamp(uy, 0, 1)];
      } else {
        const lo = pts[dragIdx - 1][0] + GAP;
        const hi = Math.max(lo, pts[dragIdx + 1][0] - GAP);
        pts[dragIdx] = [clamp(ux, lo, hi), clamp(uy, 0, 1)];
      }
      curvePts = pts; drawPressure();
    });
    const endCurve = () => { dragIdx = -1; };
    pcv.addEventListener('pointerup', endCurve); pcv.addEventListener('pointercancel', endCurve);
    pcv.addEventListener('dblclick', () => { curvePts = SETTINGS_DEFAULTS.pressurePoints.map((p) => p.slice()); settings.pressurePoints = curvePts.map((p) => p.slice()); drawPressure(); applySettingsToState(); toast('Curva de presión restablecida'); });
    $('s2PressureWeakBtn')?.addEventListener('click', () => {
      curvePts = PRESSURE_WEAK_CURVE.map((p) => p.slice());
      settings.pressurePoints = curvePts.map((p) => p.slice());
      drawPressure(); applySettingsToState();
      toast('Sensibilidad débil aplicada');
    });
    // Cruceta de desplazamiento
    const updateTouchReadout = () => { $('s2TouchReadout').textContent = `(${settings.touchDX.toFixed(1)}, ${settings.touchDY.toFixed(1)})`; applySettingsToState(); };
    body.querySelector('.dpad').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dpad]'); if (!b) return;
      const d = b.dataset.dpad, step = 2;
      if (d === 'reset') { settings.touchDX = 0; settings.touchDY = 0; }
      else if (d === 'up') settings.touchDY = clamp(settings.touchDY - step, -100, 100);
      else if (d === 'down') settings.touchDY = clamp(settings.touchDY + step, -100, 100);
      else if (d === 'left') settings.touchDX = clamp(settings.touchDX - step, -100, 100);
      else if (d === 'right') settings.touchDX = clamp(settings.touchDX + step, -100, 100);
      updateTouchReadout();
    });
    $('s2TouchResetBtn').addEventListener('click', () => { settings.touchDX = 0; settings.touchDY = 0; updateTouchReadout(); });
    // Botones de restablecer y otros
    body.querySelector('.reset-grid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-reset]'); if (!b) return;
      runResetAction(b.dataset.reset);
    });
    // Lápiz: compatibilidad y prueba
    $('s2PenCompatBtn').addEventListener('click', () => {
      const info = $('s2PenCompatInfo'); info.classList.toggle('hidden');
      info.innerHTML = `<strong>Lápices y dispositivos compatibles</strong><ul><li>Lápices activos y pasivos compatibles con PointerEvent (Apple Pencil, S Pen, Wacom, Surface Pen, lápices genéricos).</li><li>Entrada táctil multitáctil (2 dedos deshacer, 3 dedos rehacer).</li><li>Presión, inclinación y botones del lápiz según lo exponga el navegador y el sistema operativo.</li><li>Estado actual: ${K.state.penDetected ? 'lápiz detectado en esta sesión' : 'aún no se ha detectado lápiz en esta sesión'}.</li></ul>`;
    });
    $('s2PenTestBtn').addEventListener('click', () => {
      $('s2PenStatus').textContent = 'Acerca el lápiz al lienzo y toca para probar…';
      const onPen = (e) => { if (e.pointerType !== 'pen') return; window.removeEventListener('pointerdown', onPen, true); $('s2PenStatus').textContent = `Lápiz detectado: presión ${(e.pressure || 0).toFixed(2)}, botones ${e.buttons || 0}.`; toast('Lápiz detectado correctamente'); };
      window.addEventListener('pointerdown', onPen, true);
      setTimeout(() => { window.removeEventListener('pointerdown', onPen, true); if ($('s2PenStatus').textContent.startsWith('Acerca')) $('s2PenStatus').textContent = 'No se detectó lápiz; seguirá funcionando con táctil y ratón.'; }, 6000);
    });
    // Guardar / restablecer todo
    $('settingsSaveBtn').addEventListener('click', () => { collectSettingsFromUI(); saveAndApplySettings(); $('settingsDialog').close(); toast('Ajustes guardados'); });
    $('settingsResetBtn').addEventListener('click', () => {
      Object.assign(settings, JSON.parse(JSON.stringify(SETTINGS_DEFAULTS)));
      saveSettings2(); applyTheme(); applySettingsToState(); fillSettingsUI(); toast('Ajustes restablecidos');
    });
    // Mantener referencias para sincronizar la curva al abrir
    window.__kreaRedrawPressure = drawPressure;
    window.__kreaGetCurve = () => curvePts;
    window.__kreaSetCurve = (pts) => { curvePts = pts.map((p) => p.slice()); drawPressure(); };
  }

  function fillSettingsUI() {
    const set = (id, val, prop) => { const el = $(id); if (!el) return; if (el.type === 'checkbox') el.checked = !!val; else el[prop || 'value'] = val; };
    set('s2GestureUndo2', settings.gestureUndo2); set('s2GestureRedo3', settings.gestureRedo3); set('s2QuickPickTime', settings.quickPickTime); set('s2ShowRotation', settings.showRotation);
    set('s2RefWindow', settings.refWindow); set('s2ZoomInterp', settings.zoomInterp); set('s2PixelSmall', settings.pixelSmall);
    set('s2SuggestAfterImport', settings.suggestAfterImport); set('s2LeftToolbar', settings.leftToolbar !== false); set('s2ToolPaletteCols', String(settings.toolPaletteCols)); set('s2ToolLabels', settings.toolLabels);
    set('s2UndoMsg', settings.undoMsg); set('s2Sound', settings.sound); set('s2LayerRowNormal', settings.layerRowNormal); set('s2LayerRowFloating', settings.layerRowFloating);
    set('s2DragLeftReorder', settings.dragLeftReorder); set('s2ThumbMode', settings.thumbMode); set('s2BgColor', settings.bgColor || '#9a9da0'); set('s2TexStrength', settings.bgTextureStrength == null ? 100 : settings.bgTextureStrength); if ($('s2TexStrengthVal')) $('s2TexStrengthVal').textContent = (settings.bgTextureStrength == null ? 100 : settings.bgTextureStrength) + '%'; set('s2VideoWatermark', settings.videoWatermark);
    set('s2ShowShortcuts', settings.showShortcuts); set('s2PickerNoLayerSelect', settings.pickerNoLayerSelect);
    set('s2PressureOn', settings.pressureOn); set('s2CursorBrush', settings.cursorBrush); set('s2CursorOther', settings.cursorOther); set('s2CursorCross', settings.cursorCross); set('s2CursorMouse', settings.cursorMouse); set('s2CursorContext', settings.cursorContext);
    set('s2PenPressure', settings.penPressure); set('s2PalmRejection', settings.palmRejection);
    set('s2ProSaveFill', settings.proSaveFill); set('s2ProSaveStab', settings.proSaveStab); set('s2ProSaveShape', settings.proSaveShape); set('s2ProSaveSelect', settings.proSaveSelect);
    set('s2ProSaveFilter', settings.proSaveFilter); set('s2ProSaveAdjust', settings.proSaveAdjust); set('s2ProLayerActive', settings.proLayerActive); set('s2ProSizeCanvas', settings.proSizeCanvas);
    set('s2ProAutoMem', settings.proAutoMem); set('s2ProPredict', settings.proPredict); set('s2ProTouchHistory', settings.proTouchHistory);
    if ($('s2TouchReadout')) $('s2TouchReadout').textContent = `(${(settings.touchDX || 0).toFixed(1)}, ${(settings.touchDY || 0).toFixed(1)})`;
    if ($('s2PenStatus')) $('s2PenStatus').textContent = `Detección: PointerEvent${K.state.penDetected ? ' · lápiz detectado' : ''}.`;
    syncPenSettingsLock();
    try { if (window.KreaTools && KreaTools.ensurePenUI) KreaTools.ensurePenUI(); } catch (e) {}
    try { refreshPermissionsUI(); } catch (e) {}
    if (window.__kreaRedrawPressure) window.__kreaRedrawPressure();
  }
  // Bloquea las opciones exclusivas de tableta gráfica / lápiz hasta detectar uno
  function penIsConnected() { try { return !!(K.state.penDetected || LS.get('krea:penSeen', null)); } catch (e) { return !!K.state.penDetected; } }
  function syncPenSettingsLock() {
    const ok = penIsConnected();
    const wrap = $('s2PenControls'), note = $('s2PenLockNote');
    if (wrap) {
      wrap.classList.toggle('pen-locked', !ok);
      wrap.querySelectorAll('input,select,button').forEach((el) => { el.disabled = !ok; });
    }
    if (note) {
      note.classList.toggle('unlocked', ok);
      note.textContent = ok ? 'Tableta gráfica / lápiz detectado: puede ajustar presión, rechazo de palma y botones del lápiz.'
        : 'Bloqueado: conecta una tableta gráfica externa (lápiz) y toca el lienzo con ella para desbloquear la presión, el rechazo de palma y los botones del lápiz.';
    }
    // Curva de presión: siempre editable; se aplica cuando dibujes con un lápiz/tableta
    const pc = $('s2PressureControls'), pnote = $('s2PressureLockNote'), pcv2 = $('pressureCanvas'), prst = $('s2PressureResetBtn');
    if (pc) pc.classList.remove('pen-locked');
    if (pcv2) { pcv2.setAttribute('aria-disabled', 'false'); pcv2.style.pointerEvents = ''; }
    if (prst) prst.disabled = false;
    if (pnote) {
      pnote.classList.add('unlocked');
      pnote.textContent = 'Arrastra los puntos para editar la curva de presión. Se aplicará al dibujar con un lápiz o tableta compatible.';
    }
    try { if (window.__kreaRedrawPressure) window.__kreaRedrawPressure(); } catch (e) {}
  }
  // Al conectar/desconectar lápiz o tableta HID se actualiza el bloqueo de presión y lápiz
  document.addEventListener('krea:pen-state', (e) => {
    try {
      const d = e.detail || {};
      if (d.penDetected || (d.hid && d.hid > 0)) { K.state.penDetected = true; try { LS.set('krea:penSeen', Date.now()); } catch (err) {} }
      syncPenSettingsLock();
    } catch (err) {}
  });
  document.addEventListener('krea:pen', () => { try { syncPenSettingsLock(); } catch (err) {} });

  function collectSettingsFromUI() {
    const g = (id) => $(id);
    const b = (id) => !!g(id)?.checked, v = (id) => g(id)?.value, n = (id) => +g(id)?.value;
    if (g('s2GestureUndo2')) {
      settings.gestureUndo2 = b('s2GestureUndo2'); settings.gestureRedo3 = b('s2GestureRedo3'); settings.quickPickTime = clamp(n('s2QuickPickTime') || 0.5, 0.1, 2); settings.showRotation = b('s2ShowRotation');
      settings.refWindow = b('s2RefWindow'); settings.themeColor = 'normal'; settings.zoomInterp = v('s2ZoomInterp'); settings.pixelSmall = b('s2PixelSmall');
      settings.suggestAfterImport = b('s2SuggestAfterImport');
      if ($('s2LeftToolbar')) settings.leftToolbar = b('s2LeftToolbar');
      settings.toolPaletteMode = settings.leftToolbar !== false ? 'side' : 'popup';
      settings.toolPaletteCols = clamp(n('s2ToolPaletteCols') || 2, 1, 3); settings.toolLabels = b('s2ToolLabels');
      settings.undoMsg = b('s2UndoMsg'); settings.sound = b('s2Sound'); settings.layerRowNormal = clamp(n('s2LayerRowNormal') || 75, 40, 120); settings.layerRowFloating = clamp(n('s2LayerRowFloating') || 51, 36, 100);
      settings.dragLeftReorder = b('s2DragLeftReorder'); settings.thumbMode = v('s2ThumbMode'); settings.bgColor = v('s2BgColor'); settings.bgTextureStrength = clamp(Math.round(n('s2TexStrength')), 0, 100); settings.videoWatermark = b('s2VideoWatermark');
      settings.showShortcuts = b('s2ShowShortcuts'); settings.pickerNoLayerSelect = b('s2PickerNoLayerSelect');
      settings.pressureOn = b('s2PressureOn'); settings.cursorBrush = v('s2CursorBrush'); settings.cursorOther = v('s2CursorOther'); settings.cursorCross = b('s2CursorCross'); settings.cursorMouse = v('s2CursorMouse'); settings.cursorContext = b('s2CursorContext');
      settings.penPressure = b('s2PenPressure'); settings.palmRejection = b('s2PalmRejection');
      settings.proSaveFill = b('s2ProSaveFill'); settings.proSaveStab = b('s2ProSaveStab'); settings.proSaveShape = b('s2ProSaveShape'); settings.proSaveSelect = b('s2ProSaveSelect');
      settings.proSaveFilter = b('s2ProSaveFilter'); settings.proSaveAdjust = b('s2ProSaveAdjust'); settings.proLayerActive = b('s2ProLayerActive'); settings.proSizeCanvas = b('s2ProSizeCanvas');
      settings.proAutoMem = b('s2ProAutoMem'); settings.proPredict = b('s2ProPredict'); settings.proTouchHistory = b('s2ProTouchHistory');
    }
    if (window.__kreaGetCurve) settings.pressurePoints = window.__kreaGetCurve().map((p) => [p[0], p[1]]);
  }

  function buildPressureLUT(points) {
    const pts = (points && points.length >= 2 ? points : SETTINGS_DEFAULTS.pressurePoints).slice().sort((a, b) => a[0] - b[0]);
    const lut = new Float32Array(257);
    for (let i = 0; i <= 256; i++) { const t = i / 256; lut[i] = monotoneEval(pts, t); }
    return (p) => { const x = clamp(p, 0, 1) * 256; const i = Math.floor(x), f = x - i; return lut[i] + (lut[Math.min(256, i + 1)] - lut[i]) * f; };
  }

  function applySettingsToState() {
    if (!K.state) return;
    const st = K.state, ws = K.el.workspace;
    st.gestureUndo2 = settings.gestureUndo2; st.gestureRedo3 = settings.gestureRedo3; st.showUndoMsg = settings.undoMsg;
    st.gestures = settings.gestureUndo2 || settings.gestureRedo3;
    st.touchOffset = { x: settings.touchDX || 0, y: settings.touchDY || 0 };
    st.palmRejection = !!settings.palmRejection; st.penButton1 = settings.penButton1; st.penButton2 = settings.penButton2;
    st.pressureCurve = 1;
    st.pressureLUT = settings.pressureOn ? buildPressureLUT(settings.pressurePoints) : null;
    const press = settings.pressureOn && settings.penPressure;
    [st.brush, st.eraser].forEach((b) => { if (b) b.pressure = press; });
    st._proPredict = !!settings.proPredict; st._proAutoMem = !!settings.proAutoMem; st._proTouchHistory = !!settings.proTouchHistory; st._quickPickTime = settings.quickPickTime; st._showRotation = settings.showRotation;
    U.viewState.zoomSmooth = settings.zoomInterp !== 'crisp';
    if (K.el.view) { K.el.view.style.imageRendering = (settings.pixelSmall && st.doc && Math.max(st.doc.width, st.doc.height) <= 512) ? 'pixelated' : (settings.zoomInterp === 'crisp' ? 'pixelated' : 'auto'); }
    if (ws) {
      ws.classList.toggle('hide-palette-labels', !settings.toolLabels);
      const leftBarOn = settings.leftToolbar !== false;
      settings.toolPaletteMode = leftBarOn ? 'side' : 'popup';
      ws.classList.toggle('tool-palette-side', leftBarOn);
      ws.classList.toggle('thumb-mode-solo', settings.thumbMode === 'solo');
      ws.dataset.cursorBrush = settings.cursorBrush; ws.dataset.cursorOther = settings.cursorOther; ws.dataset.cursorCross = settings.cursorCross ? '1' : '0'; ws.dataset.cursorMouse = settings.cursorMouse; ws.dataset.cursorContext = settings.cursorContext ? '1' : '0';
      ws.style.setProperty('--layer-row-h', settings.layerRowNormal + 'px');
      ws.style.setProperty('--layer-row-h-float', settings.layerRowFloating + 'px');
      const palette = $('toolPalette'); if (palette) { palette.classList.remove('cols-1', 'cols-2', 'cols-3'); palette.classList.add('cols-' + settings.toolPaletteCols); }
      if (settings.bgColor && settings.bgColor.toLowerCase() !== '#9a9da0') { ws.style.setProperty('background', settings.bgColor, 'important'); ws.style.setProperty('background-image', 'none', 'important'); } else { ws.style.removeProperty('background'); ws.style.removeProperty('background-image'); }
    }
    if (K.el.editorScreen) K.el.editorScreen.classList.toggle('show-rotation', !!settings.showRotation);
    const op = $('optPressure'); if (op) op.checked = press;
    syncBrushBar?.();
    // Restaurar snapshots profesionales
    const snap = LS.get('krea:proSnapshot', null);
    if (snap) {
      if (settings.proSaveFill && snap.fill) Object.assign(st.bucket, snap.fill);
      if (settings.proSaveStab && snap.stab) { if (K.currentBrushOptions) { /* aplicado abajo */ } }
      if (settings.proSaveShape && snap.shape) Object.assign(st.shape, snap.shape);
      if (settings.proSaveSelect && snap.select) { Object.assign(st.wand, snap.select.wand || {}); Object.assign(st.lasso, snap.select.lasso || {}); Object.assign(st.rect, snap.select.rect || {}); }
    }
  }

  function saveAndApplySettings() {
    // Guardar snapshots de opciones profesionales si están activados
    const st = K.state;
    const snap = LS.get('krea:proSnapshot', {}) || {};
    if (settings.proSaveFill) snap.fill = JSON.parse(JSON.stringify(st.bucket));
    if (settings.proSaveStab) snap.stab = { brushStab: st.brush.stabilizer, eraserStab: st.eraser.stabilizer, mode: st.stabMode };
    if (settings.proSaveShape) snap.shape = JSON.parse(JSON.stringify(st.shape));
    if (settings.proSaveSelect) snap.select = { wand: { tolerance: st.wand.tolerance, contiguous: st.wand.contiguous, mode: st.wand.mode }, lasso: { mode: st.lasso.mode }, rect: { mode: st.rect.mode } };
    LS.set('krea:proSnapshot', snap);
    applyTheme();
    applySettingsToState();
    if (settings.proSaveStab && snap.stab) { st.brush.stabilizer = snap.stab.brushStab; st.eraser.stabilizer = snap.stab.eraserStab; st.stabMode = snap.stab.mode || st.stabMode; K.syncToolSliders(); }
    if (U.applyViewSettings) U.applyViewSettings();
    saveSettings2();
    refreshLayerRowHeights();
  }
  function refreshLayerRowHeights() { const list = $('layerList'); if (list) list.style.minHeight = '0'; }
  function refreshLayerThumbs() {
    // Miniatura «Solo contenidos»: recorta cada miniatura al contenido real de la capa
    if (settings.thumbMode !== 'solo' || !K.state.doc) return;
    document.querySelectorAll('#layerList .layer-item[data-id]').forEach((row) => {
      const layer = K.getLayer(row.dataset.id); const cv = row.querySelector('.layer-thumb'); if (!layer || !cv || layer.type === 'folder' || !cv.getContext) return;
      try {
        const w = layer.canvas.width, h = layer.canvas.height, d = layer.ctx.getImageData(0, 0, w, h).data;
        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { if (d[(y * w + x) * 4 + 3] > 8) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } }
        const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
        if (maxX < 0) return;
        const bw = maxX - minX + 1, bh = maxY - minY + 1; const s = Math.min(cv.width / bw, cv.height / bh); const dw = bw * s, dh = bh * s;
        c.drawImage(layer.canvas, minX, minY, bw, bh, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
      } catch (e) {}
    });
  }

  async function runResetAction(kind) {
    const done = (msg) => { saveSettings2(); fillSettingsUI(); toast(msg); };
    const sure = async (message, title) => U.askConfirm ? await U.askConfirm(message, { title: title || 'Restablecer', okText: 'Restablecer', danger: true }) : confirm(message);
    if (kind === 'tutorials') { settings.tutorialsSeen = false; saveSettings2(); $('settingsDialog').close(); try { $('helpDialog').showModal(); } catch (e) {} toast('Tutoriales disponibles de nuevo en Cómo utilizar'); }
    else if (kind === 'brushesBasic') {
      const b = { size: 24, opacity: 1, hardness: 0.8, stabilizer: 30, pressure: true, shape: 'round', texture: 'none', sizeStart: 100, sizeEnd: 100, opacityStart: 100, opacityEnd: 100, startDuration: 0, jitterPosition: 0, jitterSize: 0, jitterOpacity: 0, scatter: 0, pressureMin: 20, opacityToSpeed: 0, thicknessToSpeed: 0, type: 'pluma' };
      const e = Object.assign({}, b, { size: 36, hardness: 0.85, stabilizer: 20, type: 'borrador' });
      K.state.brush = Object.assign(K.state.brush, b); K.state.eraser = Object.assign(K.state.eraser, e);
      K.state.fadeIn = 0; K.state.fadeOut = 0; K.state.fadeInPct = 0; K.state.fadeOutPct = 0; K.state.fadeShape = 'linear'; K.syncToolSliders(); renderBrushLibrary(); done('Pinceles básicos restablecidos');
    }
    else if (kind === 'brushesCustom') { if (!(await sure('¿Eliminar todos los pinceles personalizados?', 'Pinceles personalizados'))) return; customBrushes = []; persistCustomBrushes(); brushUI.selectedCustom = null; renderBrushLibrary(); done('Pinceles personalizados restablecidos'); }
    else if (kind === 'palettes') { if (!(await sure('¿Restablecer las paletas a la paleta básica?', 'Paletas'))) return; localStorage.removeItem('krea:palettes'); done('Paletas restablecidas. Vuelve a abrir Color para verlas.'); }
    else if (kind === 'filters') { Object.keys(localStorage).filter((k) => k.startsWith('krea:filter')).forEach((k) => localStorage.removeItem(k)); done('Ajustes de filtros restablecidos'); }
    else if (kind === 'adjust') { localStorage.removeItem('krea:adjustLayers'); done('Capas de ajuste restablecidas'); }
    else if (kind === 'pen') { settings.palmRejection = true; settings.penButton1 = 'undo'; settings.penButton2 = 'toggle'; settings.penPressure = true; applySettingsToState(); done('Ajustes del lápiz restablecidos'); }
    else if (kind === 'fonts') { const fonts = LS.get('krea:fonts', []); LS.set('krea:fonts', []); done(fonts && fonts.length ? `${fonts.length} fuente(s) importada(s) eliminadas` : 'No hay fuentes importadas; las fuentes del sistema no se modifican'); }
    else if (kind === 'refs') { if (!(await sure('¿Eliminar todas las imágenes de referencia guardadas?', 'Referencias'))) return; refList = []; try { refDbClear().catch(() => {}); } catch (e) {} try { localStorage.removeItem('krea:refs'); } catch (e) {} showRefAt(0); done('Referencias eliminadas'); }
    else if (kind === 'patterns') { LS.set('krea:brushPatterns', []); done('Imágenes patrón de pincel eliminadas'); }
    else if (kind === 'backups') { Object.keys(localStorage).filter((k) => k.startsWith('krea:backup')).forEach((k) => localStorage.removeItem(k)); done('Copias de seguridad locales eliminadas'); }
    else if (kind === 'ip') { if (!(await sure('¿Eliminar el registro local de derechos de propiedad intelectual?', 'Propiedad intelectual'))) return; LS.set('krea:ipRights', null); done('Registro local de derechos de propiedad intelectual eliminado'); }
  }

  function openShortcutsDialog() {
    let dlg = $('shortcutsDialog');
    if (!dlg) {
      const km = K.state.keymap || {};
      const rows = Object.entries(K.TOOL_INFO || {}).map(([key, info]) => `<tr><td>${esc(info.label)}</td><td><kbd>${esc((km[key] || info.shortcut || '').toUpperCase())}</kbd></td><td class="hint">${esc(info.hint || '')}</td></tr>`).join('');
      const fixed = [['Deshacer', 'Ctrl/Cmd + Z'], ['Rehacer', 'Ctrl/Cmd + Shift + Z'], ['Guardar en galería local', 'Ctrl/Cmd + S'], ['Reducir / aumentar pincel', '[  /  ]'], ['Quitar selección', 'Ctrl/Cmd + D  ·  Supr'], ['Cancelar herramienta o cerrar', 'Esc'], ['Confirmar polilínea / curva', 'Intro']].map(([a, k]) => `<tr><td>${a}</td><td><kbd>${k}</kbd></td><td></td></tr>`).join('');
      document.body.insertAdjacentHTML('beforeend', `<dialog id="shortcutsDialog" class="dialog shortcuts-dialog"><div class="dialog-head"><h2>Atajos de teclado</h2><button class="icon-btn dialog-close" type="button" data-close="shortcutsDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div><div class="dialog-body"><div class="shortcuts-table"><table><thead><tr><th>Acción</th><th>Tecla</th><th>Uso</th></tr></thead><tbody>${fixed}${rows}</tbody></table></div><p class="hint">Los atajos de herramientas se pueden personalizar en el editor de ajustes; se guardan solo en este dispositivo.</p></div><div class="dialog-foot"><button type="button" class="btn primary" data-close="shortcutsDialog">Cerrar</button></div></dialog>`);
      dlg = $('shortcutsDialog');
      dlg.addEventListener('click', (e) => { const c = e.target.closest('[data-close]'); if (c) dlg.close(); });
    }
    if (!dlg.open) dlg.showModal();
  }

  // ---------------------------------------------------------------------
  // Menú de Permisos (cámara, micrófono y archivos)
  // ---------------------------------------------------------------------
  function nativePermStatus() {
    try { if (window.KreaAndroid && typeof window.KreaAndroid.getPermissionStatus === 'function') return JSON.parse(window.KreaAndroid.getPermissionStatus() || '{}'); } catch (e) {}
    return null;
  }
  async function permissionStateOf(kind) {
    if (kind === 'files') return 'granted';
    const native = nativePermStatus();
    if (native && native[kind]) return native[kind];
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const st = await navigator.permissions.query({ name: kind === 'camera' ? 'camera' : 'microphone' });
        return st.state || 'prompt';
      }
    } catch (e) {}
    return 'prompt';
  }
  async function refreshPermissionsUI() {
    const labels = { granted: ['Permitido', 'ok'], denied: ['Denegado · pulsa para volver a solicitar', 'denied'], prompt: ['Sin solicitar todavía', ''] };
    for (const kind of ['camera', 'microphone', 'files']) {
      const st = await permissionStateOf(kind);
      const stateEl = $('permState' + kind.charAt(0).toUpperCase() + kind.slice(1));
      const btn = $('permBtn' + kind.charAt(0).toUpperCase() + kind.slice(1));
      if (kind === 'files') {
        if (stateEl) { stateEl.textContent = 'Se concede al elegir archivos con el selector del sistema (sin permisos peligrosos).'; stateEl.className = 'perm-state ok'; }
        if (btn) { btn.disabled = false; btn.textContent = 'Elegir archivo…'; }
        continue;
      }
      const lab = labels[st] || labels.prompt;
      if (stateEl) { stateEl.textContent = lab[0]; stateEl.className = 'perm-state ' + lab[1]; }
      if (btn) {
        btn.disabled = st === 'granted';
        btn.textContent = st === 'granted' ? 'Concedido' : (kind === 'camera' ? 'Permitir cámara' : 'Permitir micrófono');
      }
    }
  }
  async function requestAppPermissionFromUI(kind) {
    if (kind === 'files') {
      let inp = $('permFileInput');
      if (!inp) {
        inp = document.createElement('input'); inp.type = 'file'; inp.id = 'permFileInput'; inp.className = 'ref-file-input';
        inp.setAttribute('aria-hidden', 'true'); inp.tabIndex = -1; document.body.appendChild(inp);
        inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.value = ''; toast(f ? ('Acceso a archivos correcto: ' + f.name) : 'No se eligió ningún archivo'); refreshPermissionsUI(); });
      }
      try { inp.click(); } catch (e) { toast('No se pudo abrir el selector de archivos'); }
      return;
    }
    if (window.KreaAndroid && typeof window.KreaAndroid.requestPermission === 'function') {
      try { window.KreaAndroid.requestPermission(kind); toast(kind === 'camera' ? 'Acepta el acceso a la cámara en el diálogo de Android' : 'Acepta el acceso al micrófono en el diálogo de Android'); return; } catch (e) {}
    }
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('sin mediaDevices');
      const stream = await navigator.mediaDevices.getUserMedia(kind === 'camera' ? { video: true } : { audio: true });
      stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      toast(kind === 'camera' ? 'Acceso a cámara concedido' : 'Acceso a micrófono concedido');
      refreshPermissionsUI();
    } catch (e) { toast('No se concedió el permiso; puedes intentarlo de nuevo'); refreshPermissionsUI(); }
  }
  function onNativePermission(kind, granted) {
    toast(granted ? (kind === 'camera' ? 'Acceso a cámara concedido' : 'Acceso a micrófono concedido') : 'Permiso denegado');
    refreshPermissionsUI();
  }
  function showSettingsTab(tab) {
    const dlg = $('settingsDialog'); if (!dlg) return;
    const pane = dlg.querySelector(`.settings-pane[data-span="${tab}"]`); if (!pane) return;
    try { pane.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { pane.scrollIntoView(); }
  }

  function initSettings() {
    buildSettingsDialog();
    // Permisos: botones y estado en vivo
    $('permBtnCamera')?.addEventListener('click', () => requestAppPermissionFromUI('camera'));
    $('permBtnMicrophone')?.addEventListener('click', () => requestAppPermissionFromUI('microphone'));
    $('permBtnFiles')?.addEventListener('click', () => requestAppPermissionFromUI('files'));
    $('settingsDialog')?.addEventListener('click', (e) => { if (e.target.closest('[data-stab="perms"]')) setTimeout(refreshPermissionsUI, 20); });
    // Abrir Ajustes: interceptar el botón del menú ← y también cualquier llamada directa
    $('bmSettings')?.addEventListener('click', () => { U.closePopups(); const d = $('settingsDialog'); if (!d) return; if (!d.open) d.showModal(); requestAnimationFrame(() => setTimeout(fillSettingsUI, 0)); }, true);
    $('bmPermissions')?.addEventListener('click', () => { U.closePopups(); const d = $('settingsDialog'); if (!d) return; if (!d.open) d.showModal(); requestAnimationFrame(() => setTimeout(() => { fillSettingsUI(); try { showSettingsTab('perms'); refreshPermissionsUI(); } catch (e) {} }, 0)); }, true);
    $('s2ShowKeymapBtn')?.addEventListener('click', openShortcutsDialog);
    $('settingsDialog')?.addEventListener('click', (e) => { if (e.target === $('settingsDialog')) { const r = $('settingsDialog').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('settingsDialog').close(); } });
    $('s2BgResetBtn')?.addEventListener('click', () => { settings.bgColor = '#9a9da0'; if ($('s2BgColor')) $('s2BgColor').value = '#9a9da0'; applySettingsToState(); LS.set('krea:settings2', settings); toast('Color externo del lienzo restablecido'); });
    $('s2PressureResetBtn')?.addEventListener('click', () => { settings.pressurePoints = SETTINGS_DEFAULTS.pressurePoints.map((p) => p.slice()); window.__kreaSetCurve && window.__kreaSetCurve(settings.pressurePoints); applySettingsToState(); toast('Curva de presión restablecida'); });
    $('s2PressureOn')?.addEventListener('change', (e) => { settings.pressureOn = e.target.checked; applySettingsToState(); });
    $('s2BgColor')?.addEventListener('input', (e) => { settings.bgColor = e.target.value; applySettingsToState(); });
    $('s2TexStrength')?.addEventListener('input', (e) => {
      settings.bgTextureStrength = clamp(Math.round(+e.target.value || 0), 0, 100);
      if ($('s2TexStrengthVal')) $('s2TexStrengthVal').textContent = settings.bgTextureStrength + '%';
      LS.set('krea:settings2', settings);
      const tex = K.state.doc && K.state.doc.bgTexture;
      if (tex && tex.id) { try { K.setCanvasTexture({ id: tex.id, strength: settings.bgTextureStrength }); } catch (err) {} }
    });
    // Selector de herramienta lateral / etiquetas en vivo
    $('s2ToolPaletteCols')?.addEventListener('change', (e) => { const p = $('toolPalette'); if (p) { p.classList.remove('cols-1', 'cols-2', 'cols-3'); p.classList.add('cols-' + e.target.value); } });
    $('s2ToolLabels')?.addEventListener('change', (e) => K.el.workspace?.classList.toggle('hide-palette-labels', !e.target.checked));
    // Capa agregada como actual: interceptar el botón + cuando esté desactivado
    $('addLayerBtn')?.addEventListener('click', (e) => {
      if (document.querySelector('#panelLayers .layers-panel[data-v3]')) return;
      if (settings.proLayerActive !== false) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (!K.state.doc) return;
      const before = K.captureLayerState();
      const layer = K.makeLayer('Capa ' + (K.state.doc.layers.length + 1));
      K.state.doc.layers.push(layer);
      K.pushStructuralHistory(before);
      K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
      toast('Capa agregada arriba sin cambiar la capa activa');
    }, true);
    // Tamaño de pincel dependiente del lienzo al redimensionar
    let lastDocKey = '', lastDocId = '', lastMin = 0;
    K.hooks.afterRender = ((orig) => function () {
      if (typeof orig === 'function') orig.apply(this, arguments);
      if (!K.state.doc) return;
      const doc = K.state.doc, key = doc.width + 'x' + doc.height, min = Math.min(doc.width, doc.height);
      if (doc.id === lastDocId && lastDocKey && key !== lastDocKey && settings.proSizeCanvas && lastMin > 0) {
        const ratio = clamp(min / lastMin, 0.25, 4);
        K.state.brush.size = K.clampBrushSize ? K.clampBrushSize(K.state.brush, Math.round(K.state.brush.size * ratio * 10) / 10) : clamp(Math.round(K.state.brush.size * ratio * 10) / 10, 0.3, 220);
        K.state.eraser.size = K.clampBrushSize ? K.clampBrushSize(K.state.eraser, Math.round(K.state.eraser.size * ratio * 10) / 10) : clamp(Math.round(K.state.eraser.size * ratio * 10) / 10, 0.3, 220);
        K.syncToolSliders(); setTimeout(syncBrushBar, 0);
      }
      if (doc.id !== lastDocId) { lastDocId = doc.id; lastMin = min; }
      lastDocKey = key;
      if (settings.thumbMode === 'solo' && $('layerList')) clearTimeout(window.__kreaThumbTimer), window.__kreaThumbTimer = setTimeout(refreshLayerThumbs, 140);
    })(K.hooks.afterRender);
    // Observar aperturas de Ajustes desde otras rutas (KreaIO.openSettings):
    // el relleno pesado se hace después de pintar el diálogo.
    const dlg = $('settingsDialog');
    let settingsFillPending = 0;
    new MutationObserver(() => {
      if (!dlg.open || settingsFillPending) return;
      settingsFillPending = requestAnimationFrame(() => {
        settingsFillPending = 0;
        setTimeout(() => { try { if (dlg.open) fillSettingsUI(); } catch (e) {} }, 0);
      });
    }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
    // Aplicar el modo de miniatura a cambios de la lista de capas
    const ll = $('layerList');
    if (ll) new MutationObserver(() => { if (settings.thumbMode === 'solo') setTimeout(refreshLayerThumbs, 60); }).observe(ll, { childList: true });
    // Al detectar un lápiz/tableta gráfica se desbloquean sus ajustes (y se recuerda en este dispositivo)
    document.addEventListener('krea:pen', () => {
      try { LS.set('krea:penSeen', Date.now()); } catch (e) {}
      syncPenSettingsLock();
      try { if (window.KreaTools && KreaTools.renderShortcutsPane) KreaTools.renderShortcutsPane(); } catch (e) {}
    });
  }

  // ---------------------------------------------------------------------
  // Ayuda, notas varias e inicialización
  // ---------------------------------------------------------------------
  function enhanceHelp() {
    const help = $('helpDialog')?.querySelector('.help-body');
    if (!help || help.dataset.reskin === '1') return;
    help.dataset.reskin = '1';
    help.innerHTML = `
      <section><h3>Inicio y Mi galería</h3><p>Desde la pantalla de inicio abre <b>Mi galería</b>, continúa tu último proyecto o crea un <b>Nuevo lienzo</b>. La galería guarda todo en IndexedDB (este navegador): cuadrícula con miniaturas, indicadores de animación o Speedpaint, carpetas, papelera recuperable, barra inferior con nuevo, información, reproducir animación, compartir, más opciones y Editar. El menú ⋮ incluye Obras eliminadas recientemente, cambiar la carpeta de almacenamiento interno y mostrar la ruta de importación.</p></section>
      <section><h3>Nuevo lienzo</h3><p>Elige carpeta, importa una foto local o usa los presets exactos: Personalizado 32×32 editable, HD (Calidad) 1080×2408, 1:1 (2K) 2048×2048, 3:4 (2K) 1536×2048, 9:16 (2K) 1080×1920, Encabezado X 1500×500, Sello Chat 370×320, Vertical 690×4096; para imprimir: Manuscrito de manga, Postal (JP) 300 ppp 1181×1748 y A4 150 ppp 1240×1754. Fondo blanco, transparente o cuadrícula.</p></section>
      <section><h3>Barra superior y ventanas</h3><p>A la derecha: <b>Vista</b> (referencia, cuadrícula y su configuración, manuscrito de manga, zoom suave/pixelado), <b>Área de selección</b>, <b>Estabilizador</b>, <b>Herramienta de forma</b>, <b>Regla y simetría</b> y <b>Materiales</b>. La ventana de <b>Referencia</b> flotante se mueve arrastrando su cabecera y tiene navegación ‹ ›, cámara para capturar el lienzo, ⋮ y X.</p></section>
      <section><h3>Lienzo y gestos</h3><p>Los trazos usan PointerEvent con presión y velocidad de lápiz o táctil. En pantallas táctiles: 2 dedos = deshacer, 3 dedos = rehacer. El cuentagotas, el estabilizador y las reglas de simetría funcionan en tiempo real.</p></section>
      <section><h3>Capas</h3><p>Capa de selección, capas numeradas, fondo blanco/transparente/cuadrícula, recorte, bloqueo alfa, bloqueo de capa, Modo Solo, carpetas plegables, mover, combinar hacia abajo, dividir, importar/exportar PNG, eliminar, FX y selector de <b>Modo de combinación</b> y <b>Trama de semitonos</b> con pestañas.</p></section>
      <section><h3>Pinceles y color</h3><p>El selector de pinceles tiene pestañas Básico y Personalizado, buscador, categorías laterales, barra fija de grosor y opacidad, historia, importar/exportar y editor de pincel con 7 pestañas. El color usa rueda cromática, HEX, RVA con opacidad, HSB, paletas con nombre y QR local sin servidores.</p></section>
      <section><h3>Guardar y ajustes</h3><p><b>Guardar imagen</b> ofrece PNG, JPEG o PSD, fondo transparente, espacio RGB, perfil sRGB incrustado, intención de renderizado y compensación de punto negro. Los <b>Ajustes</b> completos (gesto, interfaz, presión editable, desplazamiento táctil, cursor, lápiz, profesionales y restablecer) se guardan solo en este dispositivo.</p></section>`;
  }


  function injectMangaConfigDialog() {
    if ($('mangaConfigDialog')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="mangaConfigDialog" class="dialog">
        <div class="dialog-head"><h2>Configuración del manuscrito de manga</h2><button class="icon-btn dialog-close" type="button" data-close="mangaConfigDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body">
          <p class="hint">Guías de manuscrito: marco de página, zona segura, líneas centrales y cuadrícula opcional. Se dibujan sobre el lienzo sin afectar a la exportación.</p>
          <label class="slider-row"><span>Margen del marco</span><input id="mangaMargin" type="range" min="0" max="20" step="0.5" value="6"><output id="mangaMarginVal">6%</output></label>
          <label class="slider-row"><span>Zona segura</span><input id="mangaSafe" type="range" min="0" max="240" step="4" value="80"><output id="mangaSafeVal">80 px</output></label>
          <label class="slider-row"><span>Sangrado de impresión</span><input id="mangaBleed" type="range" min="0" max="40" step="1" value="12"><output id="mangaBleedVal">12 px</output></label>
          <label class="check-row"><input id="mangaShowSafe" type="checkbox" checked><span>Mostrar zona segura</span></label>
          <label class="check-row"><input id="mangaShowGrid" type="checkbox"><span>Mostrar cuadrícula de viñetas</span></label>
          <label class="check-row"><input id="mangaEnable" type="checkbox"><span>Activar manuscrito de manga</span></label>
          <button type="button" class="btn small" id="mangaApplyTemplateBtn">Insertar plantilla de viñetas 2×2 como capa</button>
        </div>
        <div class="dialog-foot"><button type="button" class="btn ghost" data-close="mangaConfigDialog">Cancelar</button><button type="button" class="btn primary" id="mangaSaveBtn">Aplicar configuración</button></div>
      </dialog>`);
    const sync = () => {
      const c = Object.assign({ margin: 6, safe: 80, bleed: 12, showSafe: true, showGrid: false }, K.state.mangaSettings || {});
      $('mangaMargin').value = c.margin; $('mangaMarginVal').textContent = c.margin + '%';
      $('mangaSafe').value = c.safe; $('mangaSafeVal').textContent = c.safe + ' px';
      $('mangaBleed').value = c.bleed; $('mangaBleedVal').textContent = c.bleed + ' px';
      $('mangaShowSafe').checked = c.showSafe !== false; $('mangaShowGrid').checked = !!c.showGrid; $('mangaEnable').checked = !!K.state.mangaEnabled;
    };
    $('mangaMargin').addEventListener('input', (e) => { $('mangaMarginVal').textContent = e.target.value + '%'; });
    $('mangaSafe').addEventListener('input', (e) => { $('mangaSafeVal').textContent = e.target.value + ' px'; });
    $('mangaBleed').addEventListener('input', (e) => { $('mangaBleedVal').textContent = e.target.value + ' px'; });
    $('mangaSaveBtn').addEventListener('click', () => {
      K.state.mangaSettings = { margin: +$('mangaMargin').value, safe: +$('mangaSafe').value, bleed: +$('mangaBleed').value, showSafe: $('mangaShowSafe').checked, showGrid: $('mangaShowGrid').checked };
      K.state.mangaEnabled = $('mangaEnable').checked;
      if (U.viewState) { U.viewState.manga = K.state.mangaEnabled; U.saveView && U.saveView(); }
      if ($('vmManga')) $('vmManga').checked = K.state.mangaEnabled;
      U.applyViewSettings(); U.drawAux(); $('mangaConfigDialog').close(); toast(K.state.mangaEnabled ? 'Manuscrito de manga activado' : 'Manuscrito de manga desactivado');
    });
    $('mangaApplyTemplateBtn').addEventListener('click', () => {
      const tpl = U.MANGA_TEMPLATES && U.MANGA_TEMPLATES.find((t) => t.id === 'm2x2');
      if (tpl && U.addGeneratedLayer) { U.addGeneratedLayer('Manga: Viñetas 2×2', tpl.fn); $('mangaConfigDialog').close(); }
      else toast('No hay plantilla de viñetas disponible');
    });
    $('mangaConfigDialog').addEventListener('click', (e) => { if (e.target === $('mangaConfigDialog')) { const r = $('mangaConfigDialog').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('mangaConfigDialog').close(); } });
    window.__kreaSyncManga = sync;
  }
  function openMangaConfig() {
    injectMangaConfigDialog();
    if (window.__kreaSyncManga) window.__kreaSyncManga();
    const d = $('mangaConfigDialog'); if (d && !d.open) d.showModal();
  }

  let audioCtx = null;
  function playUiTick() {
    if (!settings.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 660; g.gain.value = 0.025; o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + 0.04);
    } catch (e) {}
  }
  function initSelectionBar() {
    const ws = K.el.workspace || document.getElementById('workspace');
    if (!ws || document.getElementById('selectionBar')) return;
    ws.insertAdjacentHTML('beforeend', `
      <div id="selectionBar" class="selection-bar hidden" role="toolbar" aria-label="Herramientas de selección">
        <div class="selection-modes" role="group" aria-label="Modo de selección">
          <button type="button" data-selmode="rect" class="active" title="Marco rectangular" aria-label="Marco rectangular"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="currentColor"/></svg></button>
          <button type="button" data-selmode="lasso" title="Lazo" aria-label="Lazo"><svg viewBox="0 0 24 24"><rect x="3" y="9" width="11" height="11" fill="currentColor"/><rect x="10" y="4" width="11" height="11" fill="currentColor"/></svg></button>
          <button type="button" data-selmode="wand" title="Varita mágica" aria-label="Varita mágica"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><rect x="9" y="9" width="6" height="6" fill="currentColor"/></svg></button>
        </div>
        <span class="selection-sep"></span>
        <button type="button" id="selMoveBtn" class="selection-act" title="Mover con Transformar" aria-label="Mover con Transformar"><svg><use href="#i-transform"></use></svg></button>
        <button type="button" id="selInvertBtn" class="selection-act" title="Invertir selección" aria-label="Invertir selección"><svg><use href="#i-invert"></use></svg></button>
        <button type="button" id="selClearBtn" class="selection-act" title="Quitar selección" aria-label="Quitar selección"><svg><use href="#i-selection-clear"></use></svg></button>
      </div>`);
    const bar = $('selectionBar');
    const SEL_TOOLS = ['rect', 'lasso', 'wand'];
    const sync = (tool) => {
      const t = tool || K.state.tool;
      const show = SEL_TOOLS.includes(t) && !!K.state.doc;
      bar.classList.toggle('hidden', !show);
      ws.classList.toggle('selection-mode', show);
      bar.querySelectorAll('[data-selmode]').forEach((b) => b.classList.toggle('active', b.dataset.selmode === t));
    };
    bar.addEventListener('click', (e) => {
      const mode = e.target.closest('[data-selmode]');
      if (mode) { try { K.setTool(mode.dataset.selmode); } catch (err) {} sync(mode.dataset.selmode); return; }
      if (e.target.closest('#selMoveBtn')) { try { K.setTool('transform'); } catch (err) {} sync('transform'); K.showToast('Transformar: mueve o escala la capa'); return; }
      if (e.target.closest('#selInvertBtn')) { try { K.invertSelection(); } catch (err) {} return; }
      if (e.target.closest('#selClearBtn')) { try { K.clearSelection(); } catch (err) {} sync(); return; }
    });
    document.addEventListener('krea:tool', (e) => { sync(e.detail && e.detail.tool); syncPaletteToolState(); });
    sync(); syncPaletteToolState();
  }

  function initMisc() {
    enhanceHelp();
    // Cierre delegado para todos los diálogos (incluidos los creados después del arranque)
    document.addEventListener('click', (e) => {
      const c = e.target.closest && e.target.closest('[data-close]');
      if (!c) return;
      const d = document.getElementById(c.dataset.close);
      if (d && d.open) { try { d.close(); } catch (err) {} }
    });
    // Botones del selector de herramientas que faltaban por conectar
    $('paletteCanvasBtn')?.addEventListener('click', () => {
      try { K.closeToolPalette && K.closeToolPalette(); } catch (e) {}
      try { IO.openCanvasDialog(); } catch (e) { toast('No se pudo abrir Configuración de lienzo'); }
    });
    $('paletteMangaBtn')?.addEventListener('click', () => {
      try { K.closeToolPalette && K.closeToolPalette(); } catch (e) {}
      try { openMangaConfig(); } catch (e) { toast('No se pudo abrir la configuración de manga'); }
    });
    $('paletteBlurBtn')?.addEventListener('click', () => {
      try { K.closeToolPalette && K.closeToolPalette(); } catch (e) {}
      setTimeout(() => {
        try {
          IO.openFilters();
          setTimeout(() => document.querySelector('#filterList .filter-btn[data-filter="gaussian"]')?.click(), 120);
        } catch (e) { toast('No se pudieron abrir los filtros'); }
      }, 40);
    });
    $('paletteVectorBtn')?.addEventListener('click', () => {
      try { K.closeToolPalette && K.closeToolPalette(); } catch (e) {}
      try {
        // Herramienta Vector: capa vectorial + Curva Bézier (Pluma vectorial)
        const doc = K.state.doc, active = K.activeLayer();
        if (doc && (!active || active.type !== 'vector')) {
          const before = K.captureLayerState();
          const layer = K.makeLayer('Vector ' + (doc.layers.length + 1)); layer.type = 'vector';
          const idx = doc.layers.indexOf(active);
          doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, layer);
          doc.activeLayerId = layer.id;
          K.pushStructuralHistory(before); K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty();
        }
        K.state.shape.type = 'bezier';
        K.setTool('shape');
        syncPaletteToolState();
        try { window.__kreaSyncVectorBar && window.__kreaSyncVectorBar(); } catch (err) {}
        toast('Vector · Curva Bézier activa en capa vectorial');
      } catch (e) { toast('No se pudo activar la pluma vectorial'); }
    });
    // Elegir «Pincel» en la paleta sale del modo Pluma vectorial para que la herramienta seleccionada sea inequívoca
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('#toolPalette [data-tool]');
      if (!b) return;
      if (b.dataset.tool === 'brush' && K.state.activeBrushPreset === 'vector') {
        K.state.activeBrushPreset = null;
        currentBrushRef = null;
        try { renderBrushLibrary(); } catch (err) {}
        persistBrushState();
      }
      setTimeout(syncPaletteToolState, 0);
    });
    // Sonido opcional de interfaz en clics de botones (muy suave, sintetizado localmente)
    document.addEventListener('click', (e) => { if (settings.sound && e.target.closest && e.target.closest('button')) playUiTick(); }, true);
    // Nota de privacidad local en el menú de inicio
    const foot = document.querySelector('.home-foot');
    if (foot) foot.textContent = 'Krea · 100 % local';
    injectMangaConfigDialog();
    // Exponer API del reskin para pruebas y extensiones
    window.KreaReskin = {
      settings, customBrushes, applyTheme, applySettingsToState, saveAndApplySettings, resetColorWindow, applyColorWindowSize, fitColorWheel,
      openMangaConfig, openBrushEditor, createCustomBrushFromCurrent, openPatternCreator, applyHalftone, mergeDownLayer, splitLayer, addReference, showRefAt, receiveNativeReference, receiveNativeLayerImage, convertLayerToSketch, askSketchConversion, onNativePermission, refreshPermissionsUI, applyFadeToCurrentBrush, syncStabPanel, pickReferenceColor, resetRefView,
      // Utilidades para la importación/exportación de pinceles por QR (parity-brush-qr.js)
      addImportedBrush(brush) {
        // Base neutra fija (NO el pincel actual): así un pincel importado no hereda
        // textura, patrón, tipo de agua ni dinámicas del pincel que estuviera activo.
        const base = Object.assign({}, DYN_DEFAULTS, { category: 'Personalizado' });
        const src = (brush && typeof brush === 'object') ? brush : {};
        const clean = Object.assign(base, src);
        clean.id = K.uid();
        clean.name = String(src.name || 'Pincel importado').slice(0, 40);
        clean.builtin = false;
        clean.category = 'Personalizado';
        customBrushes.push(clean); persistCustomBrushes();
        brushUI.tab = 'custom'; brushUI.category = 'Todos'; brushUI.history = false; brushUI.selectedCustom = clean.id;
        // Como en ibisPaint, el pincel importado queda seleccionado y listo para usar
        try { applyOptsSnapshot(clean, 'custom', clean.id, clean.name); } catch (e) {}
        renderBrushLibrary();
        return clean;
      },
      getCurrentBrushSnapshot() {
        const preset = K.BRUSH_PRESETS.find((p) => p.id === K.state.activeBrushPreset);
        return Object.assign({}, snapshotOpts(K.currentBrushOptions()), { name: preset ? preset.name : 'Pincel', category: 'Personalizado', builtin: false });
      },
      getCurrentCustomBrush() {
        const id = currentBrushRef && currentBrushRef.kind === 'custom' ? currentBrushRef.id : brushUI.selectedCustom;
        return customBrushes.find((b) => b.id === id) || null;
      },
      markTutorialsSeen() { settings.tutorialsSeen = true; saveSettings2(); },
      resetTutorialsSeen() { settings.tutorialsSeen = false; saveSettings2(); },
      persistBrushState, restoreBrushState, syncPaletteToolState
    };
  }

  // =====================================================================
  // DISPOSICIÓN DE REFERENCIA (capturas de ibis Paint)
  // Barra superior de 8 círculos, lienzo limpio, sliders de 2 filas,
  // barra inferior de 7 controles, paneles casi a pantalla completa.
  // =====================================================================
  function initQuickStripV2() {
    const rows = document.querySelectorAll('.quick-slider-row');
    if (!rows.length) return;
    if (!document.getElementById('qsSizeVal')) {
      rows[0].insertAdjacentHTML('afterbegin', '<output class="qs-value" id="qsSizeVal">24.0</output>');
      if (rows[1]) rows[1].insertAdjacentHTML('afterbegin', '<output class="qs-value" id="qsOpacityVal">100</output>');
    }
    if (rows[0]) rows[0].classList.add('qs-size-row');
    if (rows[1]) rows[1].classList.add('qs-opacity-row');
    const sync = () => {
      try {
        const opts = K.currentBrushOptions();
        const szTxt = (Math.round(opts.size * 10) / 10).toFixed(1), opTxt = String(Math.round(opts.opacity * 100));
        const setTxt = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
        setTxt($('qsSizeVal'), szTxt);
        setTxt($('qsOpacityVal'), opTxt);
        setTxt($('sizeCircleVal'), szTxt);
        const sIn = $('qSize'), oIn = $('qOpacity');
        const sb = K.brushSizeBounds ? K.brushSizeBounds(opts) : { mn: 0.3, mx: 220 };
        const sf = clamp((opts.size - sb.mn) / Math.max(1, sb.mx - sb.mn) * 100, 0, 100).toFixed(1) + '%';
        const of = clamp(opTxt, 0, 100) + '%';
        if (sIn && sIn.style.getPropertyValue('--fill') !== sf) sIn.style.setProperty('--fill', sf);
        if (oIn && oIn.style.getPropertyValue('--fill') !== of) oIn.style.setProperty('--fill', of);
      } catch (e) {}
    };
    ['qSize', 'qOpacity', 'optSize', 'optOpacity', 'brushBarSize', 'brushBarOpacity'].forEach((id) => {
      $(id)?.addEventListener('input', sync); $(id)?.addEventListener('change', sync);
    });
    ['quickSwapBtn', 'railBrushBtn', 'sizeCircleBtn'].forEach((id) => $(id)?.addEventListener('click', () => setTimeout(sync, 20)));
    document.addEventListener('krea:render', sync);
    setInterval(() => { if (!$('editorScreen').classList.contains('hidden')) sync(); }, 350);
    window.__kreaSyncQuick = sync;
    sync();
  }

  function initPopupAnchorsV2() {
    const map = { viewMenu: 'viewMenuBtn', selectionMenu: 'selectionMenuBtn', stabilizerPanel: 'stabilizerBtn', shapeMenu: 'shapeToolBtn', rulerMenu: 'rulerBtn' };
    const ws = K.el.workspace;
    const position = (id) => {
      const p = $(id), btn = $(map[id]); if (!p || !btn || !ws) return;
      const wr = ws.getBoundingClientRect(), br = btn.getBoundingClientRect();
      const w = p.offsetWidth || 320;
      let left = br.left - wr.left + br.width / 2 - w / 2;
      left = Math.max(8, Math.min(wr.width - w - 8, left));
      p.style.left = left + 'px'; p.style.right = 'auto'; p.style.top = '58px';
      const arrow = br.left - wr.left + br.width / 2 - left;
      p.style.setProperty('--arrow-x', Math.max(22, Math.min(w - 22, arrow)) + 'px');
    };
    Object.keys(map).forEach((id) => {
      const p = $(id); if (!p) return;
      new MutationObserver(() => { if (p.classList.contains('open')) requestAnimationFrame(() => position(id)); }).observe(p, { attributes: true, attributeFilter: ['class'] });
    });
    window.addEventListener('resize', () => { Object.keys(map).forEach((id) => { if ($(id)?.classList.contains('open')) position(id); }); });
    window.__kreaPositionPopup = position;
  }

  function initColorLayoutV2() {
    const panel = document.querySelector('#panelColor .panel.color-panel'); if (!panel || panel.dataset.v2) return;
    panel.dataset.v2 = '1';
    const wheelWrap = panel.querySelector('.color-wheel-wrap');
    const extra = $('colorExtra');
    const paletteMgr = panel.querySelector('.palette-manager');
    const tabs = panel.querySelector('.color-mode-tabs');
    const scroll = document.createElement('div'); scroll.className = 'color-scroll';
    panel.insertBefore(scroll, wheelWrap || panel.firstChild);
    if (tabs) panel.appendChild(tabs);
    if (wheelWrap) scroll.appendChild(wheelWrap);
    if (paletteMgr) scroll.appendChild(paletteMgr);
    if (extra) scroll.appendChild(extra);
    // Cabecera: título + muestras actual/anterior + selector de estilo del selector de color
    const head = panel.querySelector('.panel-head');
    if (head && !head.querySelector('.color-head-swatches')) {
      head.insertAdjacentHTML('beforeend', `
        <div class="color-head-right" id="colorHeadRight">
          <div class="color-head-swatches" title="Color actual y color anterior"><span id="colorHeadPrev"></span><span id="colorHeadCur"></span></div>
          <button type="button" id="colorStyleBtn" class="color-style-btn" title="Estilo del selector de color" aria-haspopup="menu" aria-expanded="false">
            <span class="color-style-ico" aria-hidden="true"></span><span id="colorStyleLabel">Rombo</span><svg><use href="#i-chevron-down"></use></svg>
          </button>
          <div id="colorStyleMenu" class="color-style-menu hidden" role="menu" aria-label="Estilo del selector de color">
            <div class="color-style-title">Estilo del selector de color</div>
            <button type="button" class="color-style-item" data-color-style="rombo" role="menuitem">
              <span class="cs-ico ring rombo" aria-hidden="true"></span>
              <span class="cs-txt"><strong>Rombo</strong><small>Predeterminado</small></span>
              <svg class="cs-check"><use href="#i-check"></use></svg>
            </button>
            <button type="button" class="color-style-item" data-color-style="cuadrado" role="menuitem">
              <span class="cs-ico ring cuadrado" aria-hidden="true"></span>
              <span class="cs-txt"><strong>Cuadrado</strong><small>Rueda + cuadrado</small></span>
              <svg class="cs-check"><use href="#i-check"></use></svg>
            </button>
            <button type="button" class="color-style-item" data-color-style="triangulo" role="menuitem">
              <span class="cs-ico ring triangulo" aria-hidden="true"></span>
              <span class="cs-txt"><strong>Triángulo</strong><small>Rueda + triángulo</small></span>
              <svg class="cs-check"><use href="#i-check"></use></svg>
            </button>
            <button type="button" class="color-style-item" data-color-style="disco" role="menuitem">
              <span class="cs-ico disco" aria-hidden="true"></span>
              <span class="cs-txt"><strong>Disco HSV</strong><small>Círculo HSV</small></span>
              <svg class="cs-check"><use href="#i-check"></use></svg>
            </button>
            <button type="button" class="color-style-item" data-color-style="barra-cuadrado" role="menuitem">
              <span class="cs-ico barra" aria-hidden="true"></span>
              <span class="cs-txt"><strong>Barra + cuadrado</strong><small>Barra + campo SV</small></span>
              <svg class="cs-check"><use href="#i-check"></use></svg>
            </button>
          </div>
        </div>`);
      const styleBtn = $('colorStyleBtn'), styleMenu = $('colorStyleMenu'), styleLabel = $('colorStyleLabel'), styleIco = head.querySelector('.color-style-ico');
      // El menú vive fuera del panel para desplegarse a su derecha sin tapar el selector de color
      if (styleMenu && styleMenu.parentElement !== document.body) document.body.appendChild(styleMenu);
      const currentStyle = () => (window.KreaUI && typeof window.KreaUI.getColorWheelStyle === 'function' ? window.KreaUI.getColorWheelStyle() : 'rombo');
      const STYLE_NAMES = { rombo: 'Rombo', cuadrado: 'Cuadrado', triangulo: 'Triángulo', disco: 'Disco HSV', 'barra-cuadrado': 'Barra + cuad.' };
      const syncStyleUI = () => {
        const cur = currentStyle();
        if (styleLabel) styleLabel.textContent = STYLE_NAMES[cur] || 'Rombo';
        if (styleIco) styleIco.className = 'color-style-ico';
        styleMenu?.querySelectorAll('[data-color-style]').forEach((b) => b.classList.toggle('active', b.dataset.colorStyle === cur));
      };
      const placeStyleMenu = () => {
        if (!styleMenu || !styleBtn) return;
        const panelEl = document.querySelector('#panelColor .color-panel'); if (!panelEl) return;
        const pr = panelEl.getBoundingClientRect(), br = styleBtn.getBoundingClientRect();
        const mw = styleMenu.offsetWidth || 204, mh = styleMenu.offsetHeight || 200, gap = 8;
        const spaceRight = window.innerWidth - pr.right - gap;
        let left, top;
        if (spaceRight >= mw) {
          // A la derecha del panel, sin cubrir la rueda ni el campo de color
          left = pr.right + gap;
          top = Math.max(8, Math.min(br.top - 4, window.innerHeight - mh - 8));
          styleMenu.classList.add('side-right');
        } else {
          // Sin espacio a la derecha (móvil o panel pegado al borde): debajo del botón, alineado a la derecha
          left = Math.min(window.innerWidth - mw - 8, Math.max(8, br.right - mw));
          top = Math.min(window.innerHeight - mh - 8, br.bottom + 6);
          styleMenu.classList.remove('side-right');
        }
        styleMenu.style.left = Math.round(left) + 'px';
        styleMenu.style.top = Math.round(Math.max(8, top)) + 'px';
        styleMenu.style.right = 'auto';
      };
      const closeStyleMenu = () => { if (styleMenu && !styleMenu.classList.contains('hidden')) styleMenu.classList.add('hidden'); if (styleBtn && styleBtn.getAttribute('aria-expanded') !== 'false') styleBtn.setAttribute('aria-expanded', 'false'); };
      styleBtn?.addEventListener('click', (e) => {
        e.stopPropagation(); if (!styleMenu) return;
        if (styleMenu.classList.contains('hidden')) {
          styleMenu.classList.remove('hidden'); syncStyleUI(); placeStyleMenu();
          styleBtn.setAttribute('aria-expanded', 'true');
        } else closeStyleMenu();
      });
      styleMenu?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-color-style]'); if (!b) return;
        e.stopPropagation();
        try { window.KreaUI?.setColorWheelStyle?.(b.dataset.colorStyle); } catch (err) {}
        syncStyleUI(); closeStyleMenu();
      });
      document.addEventListener('click', (e) => {
        if (!styleMenu || styleMenu.classList.contains('hidden')) return;
        if (e.target.closest && e.target.closest('#colorStyleMenu, #colorStyleBtn')) return;
        closeStyleMenu();
      });
      window.addEventListener('resize', () => { if (styleMenu && !styleMenu.classList.contains('hidden')) placeStyleMenu(); });
      document.addEventListener('krea:color-style', syncStyleUI);
      syncStyleUI();
    }
    if ($('colorHexLabel')) $('colorHexLabel').style.display = 'none';
    // Iconos de las pestañas inferiores
    if (tabs) {
      const ico = { palette: 'i-gallery', rva: 'i-sliders', hsb: 'i-view' };
      tabs.querySelectorAll('[data-color-tab]').forEach((b) => { const i = ico[b.dataset.colorTab]; b.innerHTML = `<svg><use href="#${i}"></use></svg><span>${b.textContent}</span>`; });
    }
    // Rejilla de paleta (sustituye la rueda en la pestaña Paleta)
    const palettePane = panel.querySelector('[data-color-pane="palette"]');
    if (palettePane && !$('paletteGrid')) {
      palettePane.innerHTML = `<div id="paletteGrid" class="palette-grid" role="listbox" aria-label="Colores de la paleta"></div>
        <p class="palette-tip">Toca un color para usarlo. Toca un recuadro vacío para añadir el color actual. La rueda cromática está en RVA y HSB.</p>`;
    }
    // Cabecera de paleta: selector de paleta + menú ⋮ (oculta los botones antiguos)
    if (paletteMgr && !$('paletteMenuBtn')) {
      const row = paletteMgr.querySelector('.field-row');
      const sp = row ? row.querySelector('span') : null; if (sp) sp.remove();
      const acts = paletteMgr.querySelector('.palette-actions'); if (acts) acts.style.display = 'none';
      if (row) row.insertAdjacentHTML('beforeend', '<button type="button" id="paletteMenuBtn" class="palette-menu-btn" title="Opciones de paleta" aria-label="Opciones de paleta"><svg><use href="#i-more-v"></use></svg></button>');
      panel.insertAdjacentHTML('beforeend', `
        <div id="paletteMenu" class="palette-menu hidden" role="menu" aria-label="Opciones de paleta">
          <button type="button" class="palette-menu-item" data-palette-action="new" role="menuitem"><svg><use href="#i-plus"></use></svg><span>Crear nueva paleta<em class="pm-dot"></em></span></button>
          <button type="button" class="palette-menu-item" data-palette-action="duplicate" role="menuitem"><svg><use href="#i-copy"></use></svg><span>Duplicar paleta<em class="pm-dot"></em></span></button>
          <button type="button" class="palette-menu-item" data-palette-action="combine-up" role="menuitem"><svg><use href="#i-up"></use></svg><span>Combinar con la paleta superior</span></button>
          <button type="button" class="palette-menu-item" data-palette-action="combine-down" role="menuitem"><svg><use href="#i-down"></use></svg><span>Combinar con la paleta inferior</span></button>
          <button type="button" class="palette-menu-item" data-palette-action="rename" role="menuitem"><svg><use href="#i-text"></use></svg><span>Renombrar paleta</span></button>
          <button type="button" class="palette-menu-item" data-palette-action="import" role="menuitem"><svg><use href="#i-qr"></use></svg><span>Importar código QR</span></button>
          <button type="button" class="palette-menu-item" data-palette-action="export" role="menuitem"><svg><use href="#i-qr"></use></svg><span>Exportar código QR</span></button>
          <button type="button" class="palette-menu-item" data-palette-action="clean" role="menuitem"><svg><use href="#i-selection-clear"></use></svg><span>Eliminar todos los espacios vacíos</span></button>
          <button type="button" class="palette-menu-item" data-palette-action="delete" role="menuitem"><svg><use href="#i-trash"></use></svg><span>Eliminar paleta</span></button>
        </div>`);
    }
    const api = () => window.KreaUI || {};
    const palettesOf = () => (api().getPalettes ? api().getPalettes() : []);
    const activeIdx = () => (api().getActivePaletteIndex ? api().getActivePaletteIndex() : 0);
    const commit = () => { if (api().commitPalettes) api().commitPalettes(); };
    const renderPaletteGrid = () => {
      const grid = $('paletteGrid'); if (!grid) return;
      const pals = palettesOf(); const idx = activeIdx(); const p = pals[idx] || { colors: [] };
      const cur = (K.state.color || '').toLowerCase();
      const total = Math.max(48, Math.ceil(p.colors.length / 8) * 8 + 8);
      grid.innerHTML = '';
      for (let i = 0; i < total; i++) {
        const c = p.colors[i];
        const b = document.createElement('button'); b.type = 'button';
        b.className = 'palette-cell' + (c ? '' : ' empty') + (c && c.toLowerCase() === cur ? ' active' : '');
        if (c) {
          b.style.background = c; b.title = c; b.dataset.color = c;
          b.addEventListener('click', () => K.setColor(c));
        } else {
          b.title = 'Añadir color actual';
          b.addEventListener('click', () => {
            const arr = palettesOf()[idx]; if (!arr) return;
            if (arr.colors.length >= 64) { toast('Paleta llena (64 colores)'); return; }
            arr.colors.push(K.state.color); commit(); toast('Color añadido a la paleta');
          });
        }
        grid.appendChild(b);
      }
      updateMenuState();
    };
    const updateMenuState = () => {
      const menu = $('paletteMenu'); if (!menu) return;
      const pals = palettesOf(); const idx = activeIdx();
      const setDis = (act, dis) => { const b = menu.querySelector(`[data-palette-action="${act}"]`); if (b) b.disabled = !!dis; };
      setDis('combine-up', idx <= 0);
      setDis('combine-down', idx >= pals.length - 1);
      setDis('delete', pals.length <= 1);
    };
    $('paletteMenuBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const m = $('paletteMenu'); if (!m) return;
      updateMenuState();
      m.classList.toggle('hidden');
    });
    $('paletteMenu')?.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-palette-action]'); if (!b || b.disabled) return;
      const act = b.dataset.paletteAction;
      const pals = palettesOf(); const idx = activeIdx(); const p = pals[idx]; if (!p) return;
      const close = () => $('paletteMenu')?.classList.add('hidden');
      if (act === 'new') {
        const name = U.askText ? await U.askText({ title: 'Nueva paleta', message: 'Nombre de la nueva paleta:', value: 'Nueva paleta', okText: 'Crear', maxLength: 32 }) : prompt('Nombre de la nueva paleta:', 'Nueva paleta'); if (name === null) return;
        const clean = name.trim().slice(0, 32) || 'Nueva paleta';
        pals.push({ name: clean, colors: [] }); api().setActivePaletteIndex(pals.length - 1); commit(); close(); toast('Paleta creada');
      } else if (act === 'duplicate') {
        const copy = { name: (p.name + ' copia').slice(0, 36), colors: p.colors.slice() };
        pals.splice(idx + 1, 0, copy); api().setActivePaletteIndex(idx + 1); commit(); close(); toast('Paleta duplicada');
      } else if (act === 'combine-up' || act === 'combine-down') {
        const other = pals[act === 'combine-up' ? idx - 1 : idx + 1]; if (!other) return;
        const merged = p.colors.slice();
        other.colors.forEach((c) => { if (/^#[0-9a-f]{6}$/i.test(c) && !merged.includes(c)) merged.push(c); });
        p.colors = merged.slice(0, 64); commit(); close(); toast('Paletas combinadas');
      } else if (act === 'rename') {
        const name = U.askText ? await U.askText({ title: 'Renombrar paleta', message: 'Nuevo nombre de la paleta:', value: p.name, okText: 'Renombrar', maxLength: 32 }) : prompt('Nuevo nombre de la paleta:', p.name); if (name === null) return;
        const clean = name.trim().slice(0, 32); if (!clean) return;
        p.name = clean; commit(); close(); toast('Paleta renombrada');
      } else if (act === 'export') {
        close(); try { api().openPaletteQR && api().openPaletteQR(); } catch (err) {}
      } else if (act === 'import') {
        close(); try { api().openPaletteQR && api().openPaletteQR(); } catch (err) {}
        setTimeout(() => { const ta = $('paletteCode'); if (ta) { ta.focus(); ta.select(); } }, 120);
      } else if (act === 'clean') {
        p.colors = p.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).filter((c, i, a) => a.indexOf(c) === i);
        commit(); close(); toast('Espacios vacíos eliminados');
      } else if (act === 'delete') {
        if (pals.length <= 1) { toast('Debe quedar al menos una paleta'); return; }
        const okDel = U.askConfirm ? await U.askConfirm(`¿Eliminar la paleta "${p.name}"?`, { title: 'Eliminar paleta', okText: 'Eliminar', danger: true }) : confirm(`¿Eliminar la paleta "${p.name}"?`);
        if (!okDel) return;
        pals.splice(idx, 1); api().setActivePaletteIndex(Math.max(0, idx - 1)); commit(); close(); toast('Paleta eliminada');
      }
    });
    document.addEventListener('click', (e) => {
      const m = $('paletteMenu'); if (!m || m.classList.contains('hidden')) return;
      if (e.target.closest('#paletteMenu') || e.target.closest('#paletteMenuBtn')) return;
      m.classList.add('hidden');
    });
    const updatePaletteActive = () => {
      const grid = $('paletteGrid'); if (!grid) return;
      const cur = (K.state.color || '').toLowerCase();
      grid.querySelectorAll('.palette-cell').forEach((b) => {
        const c = (b.dataset.color || '').toLowerCase();
        b.classList.toggle('active', !!c && c === cur);
      });
    };
    document.addEventListener('krea:palettes', renderPaletteGrid);
    document.addEventListener('krea:color', updatePaletteActive);
    $('paletteSelect')?.addEventListener('change', () => setTimeout(() => { renderPaletteGrid(); }, 0));
    // Paleta visible solo en la pestaña Paleta; rueda solo en RVA/HSB
    const syncPaletteVis = () => {
      const tab = tabs?.querySelector('.sheet-tab.active')?.dataset.colorTab || 'palette';
      const isPalette = tab === 'palette';
      panel.classList.toggle('palette-mode', isPalette);
      if (paletteMgr) paletteMgr.classList.toggle('hidden', !isPalette);
      if (!isPalette) $('paletteMenu')?.classList.add('hidden');
      if (isPalette) renderPaletteGrid();
    };
    tabs?.addEventListener('click', () => setTimeout(syncPaletteVis, 0));
    // Dos cuadros de color como ibisPaint: el primero (base) queda fijo con el color
    // seleccionado mientras se desliza; el segundo muestra el color nuevo en vivo.
    let swatchBase = K.state.color || '#000000';
    let swatchInteracting = false;
    const paintSwatches = () => {
      const cur = K.state.color || '#000000';
      if ($('colorHeadCur')) $('colorHeadCur').style.background = cur;
      if ($('colorHeadPrev')) $('colorHeadPrev').style.background = swatchBase;
    };
    const commitSwatches = () => { swatchBase = K.state.color || '#000000'; paintSwatches(); };
    const isLiveColorControl = (t) => !!(t && t.closest && t.closest('#panelColor #colorWheel, #panelColor input[type="range"]'));
    document.addEventListener('pointerdown', (e) => {
      if (!isLiveColorControl(e.target)) return;
      swatchInteracting = true; swatchBase = K.state.color || '#000000'; paintSwatches();
    }, true);
    document.addEventListener('keydown', (e) => {
      if (!isLiveColorControl(e.target)) return;
      if (!swatchInteracting) { swatchInteracting = true; swatchBase = K.state.color || '#000000'; paintSwatches(); }
    }, true);
    const endSwatchInteraction = () => {
      if (!swatchInteracting) return;
      swatchInteracting = false; commitSwatches();
    };
    document.addEventListener('pointerup', () => { if (swatchInteracting) endSwatchInteraction(); }, true);
    document.addEventListener('pointercancel', () => { if (swatchInteracting) endSwatchInteraction(); }, true);
    document.addEventListener('keyup', (e) => { if (swatchInteracting && isLiveColorControl(e.target)) endSwatchInteraction(); }, true);
    document.addEventListener('krea:color', () => {
      const cur = K.state.color || '#000000';
      if (!swatchInteracting) swatchBase = cur;
      paintSwatches();
    });
    const swatchTitle = document.querySelector('.color-head-swatches');
    if (swatchTitle) swatchTitle.title = 'Color base (fijo) y color nuevo (vista previa)';
    paintSwatches(); syncPaletteVis();
  }

  function initLayersLayoutV2() {
    const panel = document.querySelector('#panelLayers .layers-panel'); if (!panel || panel.dataset.v2 || panel.dataset.v3) return;
    panel.dataset.v2 = '1';
    const head = panel.querySelector('.panel-head');
    if (head) {
      const h = head.querySelector('h2'); if (h) h.textContent = 'Capa';
      if (!head.querySelector('#animLayerBadge')) head.insertAdjacentHTML('beforeend', '<span id="animLayerBadge" class="anim-layer-badge hidden" title="Capas sincronizadas entre todos los cuadros del clip (estilo FlipaClip)">Capas sincronizadas</span>');
    }
    const toolbar = panel.querySelector('.layer-toolbar');
    const list = $('layerList');
    const bgRow = panel.querySelector('.bg-row');
    const flags = $('layerFlags');
    const props = panel.querySelector('.layer-props');
    const moreMenu = $('layerMoreMenu');
    // Contenedor principal en 3 columnas: acciones+muestra | lista+ fondo | barra vertical
    const grid = document.createElement('div'); grid.className = 'layers-grid';
    const left = document.createElement('div'); left.className = 'layers-left';
    const prev = document.createElement('canvas'); prev.id = 'layerPanelPreview'; prev.width = 180; prev.height = 180; prev.title = 'Vista previa de la capa activa';
    left.append(prev);
    if (toolbar) left.appendChild(toolbar);
    const center = document.createElement('div'); center.className = 'layers-center';
    if (list) center.appendChild(list);
    if (bgRow) center.appendChild(bgRow);
    const rail = document.createElement('div'); rail.className = 'layers-rail';
    rail.innerHTML = `
      <button type="button" class="rail-btn" id="railBlendBtn" title="Modo de combinación" aria-label="Modo de combinación"><svg><use href="#i-filter"></use></svg></button>
      <button type="button" class="rail-btn" id="railSoloBtn" title="Modo Solo" aria-label="Modo Solo"><svg><use href="#i-eye"></use></svg></button>
      <button type="button" class="rail-btn" id="railClipBtn" title="Máscara de recorte" aria-label="Recorte"><svg><use href="#i-crop"></use></svg></button>
      <button type="button" class="rail-btn" id="railAlphaBtn" title="Bloqueo alfa" aria-label="Bloqueo alfa"><svg><use href="#i-lock"></use></svg></button>
      <button type="button" class="rail-btn" id="railFolderBtn" title="Carpeta de capa" aria-label="Carpeta"><svg><use href="#i-folder"></use></svg></button>
      <button type="button" class="rail-btn" id="railMergeBtn" title="Combinar hacia abajo" aria-label="Combinar hacia abajo"><svg><use href="#i-layers"></use></svg></button>
      <button type="button" class="rail-btn" id="railSplitBtn" title="Dividir capa" aria-label="Dividir capa"><svg><use href="#i-copy"></use></svg></button>
      <button type="button" class="rail-btn" id="railDeleteBtn" title="Eliminar capa" aria-label="Eliminar capa"><svg><use href="#i-trash"></use></svg></button>
      <button type="button" class="rail-btn" id="railFxBtn" title="Filtros (FX) de la capa" aria-label="FX"><svg><use href="#i-spark"></use></svg></button>
      <button type="button" class="rail-btn" id="railMoreBtn" title="Más acciones de capa" aria-label="Más acciones"><svg><use href="#i-more"></use></svg></button>`;
    if (moreMenu) rail.appendChild(moreMenu);
    grid.append(left, center, rail);
    if (head && head.nextSibling) panel.insertBefore(grid, head.nextSibling); else panel.appendChild(grid);
    // Fila inferior: controles (recorte, alfa, bloqueo, solo, carpeta, FX, ⋮) + selector de modo + opacidad
    const bottom = document.createElement('div'); bottom.className = 'layer-bottom';
    if (flags) bottom.appendChild(flags);
    if (props) {
      const opRow = $('layerOpacity')?.closest('.slider-row');
      if (opRow) props.appendChild(opRow);
      bottom.appendChild(props);
    }
    panel.appendChild(bottom);
    // Títulos visibles en los botones de fondo (se muestran como muestras cuadradas)
    if (bgRow) bgRow.querySelectorAll('.bg-btn').forEach((b) => { b.title = b.textContent; b.setAttribute('aria-label', b.textContent); });
    // Botones − / + en la opacidad de capa (como en la captura de Capa)
    const opInput = $('layerOpacity');
    if (opInput && !$('layerOpMinus')) {
      const row = opInput.closest('.slider-row');
      const mk = (id, txt, delta) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'layer-step'; b.textContent = txt; b.setAttribute('aria-label', delta < 0 ? 'Reducir opacidad de capa' : 'Aumentar opacidad de capa'); b.addEventListener('click', () => { const cur = +opInput.value || 100; opInput.dispatchEvent(new Event('pointerdown', { bubbles: true })); opInput.value = clamp(cur + delta, 0, 100); opInput.dispatchEvent(new Event('input', { bubbles: true })); opInput.dispatchEvent(new Event('change', { bubbles: true })); }); return b; };
      if (row) { row.insertBefore(mk('layerOpMinus', '−', -5), opInput); row.insertBefore(mk('layerOpPlus', '+', 5), opInput.nextSibling); }
    }
    // Eventos de la barra vertical
    const openBlend = () => $('layerBlendBtn')?.click();
    $('railBlendBtn').addEventListener('click', openBlend);
    $('railSoloBtn').addEventListener('click', () => K.toggleLayerFlag('solo'));
    $('railClipBtn').addEventListener('click', () => K.toggleLayerFlag('clipped'));
    $('railAlphaBtn').addEventListener('click', () => K.toggleLayerFlag('alphaLock'));
    $('railFolderBtn').addEventListener('click', assignFolder);
    $('railMergeBtn').addEventListener('click', mergeDownLayer);
    $('railSplitBtn').addEventListener('click', splitLayer);
    $('railDeleteBtn').addEventListener('click', () => { const l = K.activeLayer(); if (l) K.deleteLayer(); });
    $('railFxBtn').addEventListener('click', () => { try { IO.openFilters(); } catch (e) { toast('No se pudieron abrir los filtros'); } });
    $('railMoreBtn').addEventListener('click', (e) => { e.stopPropagation(); $('layerMoreMenu')?.classList.toggle('hidden'); if ($('layerMoreMenu')) $('layerMoreMenu').style.display = $('layerMoreMenu').classList.contains('hidden') ? '' : 'flex'; });
    // Sincronizar estados activos y vista previa
    const refresh = () => {
      const l = K.activeLayer(); if (!l) return;
      [['railSoloBtn', 'solo'], ['railClipBtn', 'clipped'], ['railAlphaBtn', 'alphaLock']].forEach(([id, flag]) => $(id)?.classList.toggle('active', !!l[flag]));
      const cv = $('layerPanelPreview'); if (!cv || !K.state.doc) return;
      const ctx = cv.getContext('2d'); const s = cv.width;
      ctx.clearRect(0, 0, s, s);
      const doc = K.state.doc;
      const sc = Math.min(s / doc.width, s / doc.height);
      const dw = doc.width * sc, dh = doc.height * sc, ox = (s - dw) / 2, oy = (s - dh) / 2;
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = clamp(l.opacity, 0, 1);
      ctx.drawImage(l.canvas, ox, oy, dw, dh); ctx.restore();
    };
    document.addEventListener('krea:layerprops', refresh);
    document.addEventListener('krea:render', () => { if ($('sidebarPanel')?.classList.contains('open')) refresh(); });
    if (list) new MutationObserver(() => { if ($('sidebarPanel')?.classList.contains('open')) setTimeout(refresh, 40); }).observe(list, { childList: true });
    $('railLayersBtn')?.addEventListener('click', () => setTimeout(refresh, 260));
    refresh();
  }

  function initSettingsLayoutV2() {
    const dlg = $('settingsDialog'); if (!dlg) return;
    dlg.querySelectorAll('.settings-pane').forEach((pane) => {
      if (pane.querySelector(':scope > .settings-card')) return;
      const card = document.createElement('div'); card.className = 'settings-card';
      Array.from(pane.children).forEach((ch) => { if (!ch.classList.contains('h3') && ch.tagName !== 'H3') card.appendChild(ch); });
      pane.appendChild(card);
    });
    // Sección adicional para las herramientas locales que no aparecen en el menú ← de ibis
    const panes = dlg.querySelector('.settings-panes');
    if (panes && !$('s2Advanced')) {
      const items = [
        ['bmCanvasCfg', 'Configuración de lienzo'], ['bmSaveProject', 'Guardar proyecto'],
        ['bmPng', 'Guardar PNG con fondo'], ['bmPngAlpha', 'Guardar PNG transparente'], ['bmJpg', 'Guardar JPG'],
        ['bmPsd', 'Guardar PSD con capas'], ['bmCmyk', 'Guardar PSD CMYK'], ['bmSpeedpaint', 'Speedpaint (vídeo local)'],
        ['bmAnimSettings', 'Configuración de animación'], ['bmBackup', 'Respaldo .ipv'], ['bmStabilizer', 'Estabilizador'], ['bmFilters', 'Filtros locales'], ['bmHelp', 'Cómo utilizar']
      ];
      panes.insertAdjacentHTML('beforeend', `<section class="settings-pane" data-span="advanced"><h3>Avanzado y local</h3><div class="settings-card"><div class="advanced-grid" id="s2Advanced">${items.map(([id, label]) => `<button type="button" class="btn small" data-adv="${id}">${label}</button>`).join('')}</div><p class="settings-note">Krea · 100 % local · sin cuentas, red, publicidad ni IA externa. Todo se guarda en este navegador.</p></div></section>`);
      $('s2Advanced').addEventListener('click', (e) => {
        const b = e.target.closest('[data-adv]'); if (!b) return;
        dlg.close();
        if (b.dataset.adv === 'bmAnimSettings') { setTimeout(() => { try { window.KreaIO.openAnimation({ tab: 'settings' }); } catch (err) {} }, 40); return; }
        const target = $(b.dataset.adv); if (!target) return;
        setTimeout(() => target.click(), 40);
      });
    }
  }

  // =====================================================================
  // MENÚ PRINCIPAL (INICIO) · K arcoíris + tres acciones + proyectos recientes
  // =====================================================================
  // Dibujos subidos por el usuario (assets/ranking/rank-1..8.jpg): ranking local del inicio
  const HOME_RANKING = [
    { name: 'Dibujo 1', tag: 'Ilustración local', img: 'assets/ranking/rank-1.jpg' },
    { name: 'Dibujo 2', tag: 'Ilustración local', img: 'assets/ranking/rank-2.jpg' },
    { name: 'Dibujo 3', tag: 'Ilustración local', img: 'assets/ranking/rank-3.jpg' },
    { name: 'Dibujo 4', tag: 'Ilustración local', img: 'assets/ranking/rank-4.jpg' },
    { name: 'Dibujo 5', tag: 'Ilustración local', img: 'assets/ranking/rank-5.jpg' },
    { name: 'Dibujo 6', tag: 'Ilustración local', img: 'assets/ranking/rank-6.jpg' },
    { name: 'Dibujo 7', tag: 'Ilustración local', img: 'assets/ranking/rank-7.jpg' },
    { name: 'Dibujo 8', tag: 'Ilustración local', img: 'assets/ranking/rank-8.jpg' }
  ];
  const rankingImg = (o, alt) => `<img class="rank-illu" src="${o.img}" alt="${esc(alt == null ? o.name : alt)}" loading="lazy" decoding="async">`;

  function initHomeV2() {
    const home = $('homeScreen'); if (!home || home.dataset.v2) return;
    home.dataset.v2 = '1';
    // 1) Wordmark grande: K arcoíris + anillo + rea; versión en letras pequeñas
    const hero = home.querySelector('.home-hero');
    const titleEl = hero?.querySelector('.home-title');
    const logo = hero?.querySelector('.home-logo');
    const sub = hero?.querySelector('.home-sub');
    if (logo) logo.style.display = 'none';
    if (titleEl) {
      // Wordmark principal: K segmentada arcoíris + «rea» gruesa redondeada con contorno azul marino
      const barBands = ['#ff2b2b', '#ff9a1f', '#ffd21e', '#a6e62a', '#1fc451', '#1bb8c8', '#2c74d8', '#23407e'];
      const armUBands = ['#7c22d6', '#dc1fb2', '#ff3b8d', '#9be32a'];
      const armLBands = ['#22b8dc', '#2c74d8', '#4b32d4', '#7a1fd6'];
      const barRects = barBands.map((c, i) => `<rect x="14" y="${(12 + i * 45.75).toFixed(2)}" width="90" height="46.5" fill="${c}"/>`).join('') +
        barBands.slice(1).map((_, i) => `<line x1="14" y1="${(12 + (i + 1) * 45.75).toFixed(2)}" x2="104" y2="${(12 + (i + 1) * 45.75).toFixed(2)}" stroke="#ffffff" stroke-width="6"/>`).join('');
      const armURects = armUBands.map((c, i) => `<rect x="155" y="${6 + i * 59}" width="90" height="60" fill="${c}"/>`).join('') +
        armUBands.slice(1).map((_, i) => `<line x1="155" y1="${6 + i * 59}" x2="245" y2="${6 + i * 59}" stroke="#ffffff" stroke-width="6"/>`).join('');
      const armLRects = armLBands.map((c, i) => `<rect x="157" y="${162 + i * 50}" width="90" height="51" fill="${c}"/>`).join('') +
        armLBands.slice(1).map((_, i) => `<line x1="157" y1="${(162 + i * 50).toFixed(2)}" x2="247" y2="${(162 + i * 50).toFixed(2)}" stroke="#ffffff" stroke-width="6"/>`).join('');
      /* Logo clásico: K arcoíris normal + «rea» */
      titleEl.innerHTML = `<span class="hw-part hw-k">K</span><span class="hw-part">rea</span>`;
      titleEl.classList.add('home-wordmark-text');
      titleEl.setAttribute('aria-label', 'Krea');
    }
    if (sub) { sub.className = 'home-version'; sub.textContent = '100% local'; }

    // 2) Menú principal con las tres acciones: Mi galería · Continuar · Nuevo lienzo
    const galBtn = $('galleryBtn'), contBtn = $('homeContinueBtn'), newBtn = $('newProjectBtn');
    if (galBtn) { galBtn.style.display = ''; galBtn.querySelector('.home-circle-ico').innerHTML = '<svg><use href="#i-gallery"></use></svg>'; galBtn.lastElementChild.textContent = 'Mi galería'; }
    if (contBtn) { contBtn.style.display = ''; contBtn.querySelector('.home-circle-ico').innerHTML = '<svg><use href="#i-brush"></use></svg>'; contBtn.lastElementChild.textContent = 'Continuar'; }
    if (newBtn) { newBtn.style.display = ''; newBtn.querySelector('.home-circle-ico').innerHTML = '<svg><use href="#i-plus"></use></svg>'; newBtn.lastElementChild.textContent = 'Nuevo lienzo'; }
    const newRow = home.querySelector('.home-new-row'); if (newRow) newRow.style.display = 'none';

    // 3) Panel inferior: Ranking · Mis dibujos (los 8 dibujos subidos por el usuario, en assets/ranking)
    const head = home.querySelector('.home-recent-head');
    const recent = $('homeRecent');
    const link = $('homeGalleryLink');
    if (recent) { recent.style.setProperty('display', 'none', 'important'); recent.setAttribute('aria-hidden', 'true'); }
    if (head && !home.querySelector('.home-bottom-sheet')) {
      const sheet = document.createElement('section'); sheet.className = 'home-bottom-sheet'; sheet.id = 'homeBottomSheet';
      const header = document.createElement('div'); header.className = 'home-sheet-head';
      const titleWrap = document.createElement('div'); titleWrap.className = 'home-sheet-title-wrap';
      const h2 = head.querySelector('h2') || document.createElement('h2'); h2.textContent = 'Ranking · Mis dibujos'; titleWrap.appendChild(h2);
      header.appendChild(titleWrap);
      if (link) { link.classList.add('home-sheet-link'); link.textContent = 'Ver todos'; header.appendChild(link); }
      const collapse = document.createElement('button'); collapse.type = 'button'; collapse.id = 'homeSheetToggle'; collapse.className = 'home-sheet-toggle'; collapse.setAttribute('aria-label', 'Mostrar u ocultar ranking'); collapse.innerHTML = '<svg><use href="#i-up"></use></svg>';
      header.appendChild(collapse);
      const row = document.createElement('div'); row.className = 'home-sheet-row';
      const news = document.createElement('div'); news.className = 'home-news-tile'; news.setAttribute('aria-hidden', 'true');
      news.innerHTML = `<span class="home-news-head"><span class="home-news-bell"><svg><use href="#i-bell"></use></svg></span><span>Noticias</span></span><span class="home-news-card"><span class="home-news-art">${rankingImg(HOME_RANKING[0], '')}</span></span>`;
      const ranking = document.createElement('div'); ranking.className = 'home-ranking-row'; ranking.id = 'homeRankingRow'; ranking.setAttribute('role', 'list'); ranking.setAttribute('aria-label', 'Ranking de dibujos subidos');
      HOME_RANKING.forEach((o, i) => {
        const card = document.createElement('div'); card.className = 'home-rank-card'; card.setAttribute('role', 'listitem');
        card.innerHTML = `<span class="home-rank-badge"><svg><use href="#i-crown"></use></svg><b>${i + 1}</b></span><span class="rank-illu-wrap">${rankingImg(o)}</span><span class="rank-title">${esc(o.name)}</span><small class="rank-tag">${esc(o.tag)}</small>`;
        ranking.appendChild(card);
      });
      row.append(news, ranking); sheet.append(header, row);
      head.replaceWith(sheet);
      collapse.addEventListener('click', () => {
        const col = sheet.classList.toggle('collapsed');
        collapse.innerHTML = col ? '<svg><use href="#i-down"></use></svg>' : '<svg><use href="#i-up"></use></svg>';
      });
    }
  }

  function initEditorLayoutV2() {
    // 1) El título del proyecto sale de la barra superior (8 botones como la referencia) y pasa al menú ←.
    const bm = $('backMenu'), titleBlock = document.querySelector('.editor-title');
    if (bm && titleBlock && !bm.contains(titleBlock)) {
      titleBlock.classList.add('in-backmenu');
      const firstSep = bm.querySelector('.back-sep');
      try { bm.insertBefore(titleBlock, firstSep || bm.children[1] || null); } catch (e) { console.warn('No se pudo mover el título al menú:', e); }
      if (!titleBlock.querySelector('.bm-title-label')) titleBlock.insertAdjacentHTML('afterbegin', '<span class="bm-title-label">Proyecto</span>');
    }
    // 2) Barra inferior: 9 controles (swap, herramienta, grosor, color, toggle central,
    //    deshacer, rehacer, capas y atrás), como la barra de ibisPaint.
    const nav = document.querySelector('.bottombar');
    if (nav) {
      // No mover los botones si ya están en el orden final (mover nodos durante el arranque
      // provocaba que WebView no repintara algunos controles en Android).
      const order = ['quickSwapBtn', 'railBrushBtn', 'sizeCircleBtn', 'railColorBtn', 'fullScreenBtn', 'undoBtn', 'redoBtn', 'railLayersBtn', 'backMenuBtn'];
      const inOrder = order.every((id, i) => nav.children[i] && nav.children[i].id === id);
      if (!inOrder) order.forEach((id) => { const b = $(id); if (b) nav.appendChild(b); });
    }
    // 3) El botón del pincel (junto a intercambiar herramienta) abre el menú desplegable de herramientas
    //    (Transformar, Varita mágica, Lazo, Filtro, Pincel, Borrador, etc.). El panel de pincel se abre
    //    desde el botón circular de grosor, como en la disposición de referencia.
    const tpEl = $('toolPalette'), rbEl = $('railBrushBtn');
    const placeTpArrow = () => {
      if (!tpEl || !rbEl) return;
      const pr = tpEl.getBoundingClientRect(), br = rbEl.getBoundingClientRect();
      if (!pr.width) return;
      const x = Math.max(20, Math.min(pr.width - 20, br.left + br.width / 2 - pr.left));
      tpEl.style.setProperty('--tp-arrow', x + 'px');
    };
    new MutationObserver(() => { if (tpEl?.classList.contains('open')) requestAnimationFrame(placeTpArrow); }).observe(tpEl || document.body, { attributes: true, attributeFilter: ['class'] });
    // Los botones de la barra inferior nunca dejan menús emergentes superpuestos entre sí
    document.querySelectorAll('.bottombar button').forEach((btn) => {
      btn.addEventListener('click', () => {
        try { U.closePopups && U.closePopups(); } catch (e) {}
        if (btn.id !== 'railBrushBtn') { try { K.closeToolPalette && K.closeToolPalette(); } catch (e) {} }
      }, true);
    });
    initQuickStripV2();
    initPopupAnchorsV2();
    // 4) Iconos en el menú de selección (cuadrícula 3x3 con icono + etiqueta como la referencia)
    const selIcons = { deselect: 'i-close', invert: 'i-invert', clear: 'i-trash', opacity: 'i-layers', color: 'i-filter', expand: 'i-plus', contract: 'i-minus', cut: 'i-crop', copy: 'i-copy', paste: 'i-copy' };
    document.querySelectorAll('#selectionMenu [data-sel]').forEach((b) => {
      if (b.querySelector('svg')) return;
      const key = b.dataset.sel; const ico = selIcons[key] || 'i-rect';
      b.innerHTML = `<svg><use href="#${ico}"></use></svg><span>${b.dataset.sel === 'expand' ? 'Ampliar' : (b.dataset.sel === 'contract' ? 'Contraer' : b.textContent)}</span>`;
    });
    // 5) Configuración de cuadrícula como botón real del menú Vista (además del selector existente)
    const vmColorRow = $('vmGridColor')?.closest('.popup-row');
    const vmSizeRow = $('vmGridSize')?.closest('.popup-row');
    if (vmColorRow && vmSizeRow && !$('vmGridCfgBtn')) {
      const btn = document.createElement('button'); btn.type = 'button'; btn.id = 'vmGridCfgBtn'; btn.className = 'menu-btn wide'; btn.textContent = 'Configuración de cuadrícula';
      const box = document.createElement('div'); box.id = 'vmGridCfgBox'; box.className = 'vm-grid-cfg hidden';
      const parent = vmSizeRow.parentNode;
      const anchor = $('vmManga')?.closest('.popup-check') || null;
      box.append(vmSizeRow, vmColorRow);
      parent.insertBefore(btn, anchor);
      parent.insertBefore(box, anchor);
      btn.addEventListener('click', () => { box.classList.toggle('hidden'); btn.classList.toggle('active', !box.classList.contains('hidden')); });
    }
    // 5b) Zoom como control segmentado Suave | Pixelado y separador para Paneles
    const vmZoom = $('vmZoom');
    if (vmZoom && !$('vmZoomSeg')) {
      const row = vmZoom.closest('.popup-row');
      if (row) {
        const seg = document.createElement('div'); seg.id = 'vmZoomSeg'; seg.className = 'segmented vm-zoom-seg';
        seg.innerHTML = '<button type="button" data-value="smooth">Suave</button><button type="button" data-value="crisp">Pixelado</button>';
        vmZoom.style.display = 'none'; vmZoom.setAttribute('aria-hidden', 'true'); row.appendChild(seg);
        const syncZoom = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.value === vmZoom.value));
        seg.addEventListener('click', (e) => { const b = e.target.closest('button[data-value]'); if (!b) return; vmZoom.value = b.dataset.value; vmZoom.dispatchEvent(new Event('change', { bubbles: true })); syncZoom(); });
        $('viewMenuBtn')?.addEventListener('click', () => setTimeout(syncZoom, 0));
        syncZoom();
      }
    }
    const floatRow = $('vmFloat')?.closest('.popup-check');
    if (floatRow && !floatRow.previousElementSibling?.classList.contains('vm-sep')) {
      const sep = document.createElement('div'); sep.className = 'back-sep vm-sep'; sep.textContent = 'Escritorio';
      floatRow.parentNode.insertBefore(sep, floatRow);
    }
    // 5c) Área de selección: celda única «Ampliar / Contraer» (cuadrícula 3x3 como ibis)
    const selMenu = $('selectionMenu'), selGrid = selMenu?.querySelector('.menu-grid');
    if (selGrid && !$('selResizePop')) {
      const expBtn = selGrid.querySelector('[data-sel="expand"]'), conBtn = selGrid.querySelector('[data-sel="contract"]');
      if (expBtn && conBtn) {
        expBtn.dataset.sel = 'resize';
        expBtn.innerHTML = '<svg><use href="#i-select-box"></use></svg><span>Ampliar / Contraer</span>';
        conBtn.style.display = 'none';
        const pop = document.createElement('div'); pop.id = 'selResizePop'; pop.className = 'sel-resize-pop hidden';
        pop.innerHTML = '<button type="button" class="menu-btn" data-sel="expand">Ampliar +4 px</button><button type="button" class="menu-btn" data-sel="contract">Contraer −4 px</button>';
        selGrid.insertAdjacentElement('afterend', pop);
        selMenu.addEventListener('click', (e) => { if (e.target.closest('[data-sel="resize"]')) { e.stopImmediatePropagation(); e.preventDefault(); pop.classList.toggle('hidden'); } }, true);
        $('selectionMenuBtn')?.addEventListener('click', () => pop.classList.add('hidden'));
      }
    }
    // 6) Renombrar elementos con la nomenclatura de la referencia
    const layerTitle = document.querySelector('#panelLayers .panel-head h2'); if (layerTitle) layerTitle.textContent = 'Capa';
    const colorLabel = document.querySelector('#panelColor .panel-head h2'); if (colorLabel) colorLabel.textContent = 'Color';
  }

  // Selector de color movible en PC como la ventana de referencia
  const COLOR_SIZE_KEY = 'krea:colorWindowSize';
  function readColorWindowSize() {
    try { const v = JSON.parse(localStorage.getItem(COLOR_SIZE_KEY) || 'null'); if (v && +v.w > 0 && +v.h > 0) return { w: +v.w, h: +v.h }; } catch (e) {}
    return null;
  }
  function saveColorWindowSize(size) {
    try { localStorage.setItem(COLOR_SIZE_KEY, JSON.stringify(size)); } catch (e) {}
  }
  const COLOR_POS_KEY = 'krea:colorWindowPos';
  function readColorWindowPos() {
    try { const v = JSON.parse(localStorage.getItem(COLOR_POS_KEY) || 'null'); if (v && Number.isFinite(+v.x) && Number.isFinite(+v.y)) return { x: +v.x, y: +v.y }; } catch (e) {}
    return null;
  }
  function saveColorWindowPos(sb) {
    if (!sb || !sb.classList.contains('color-window-moved')) return;
    try { const r = sb.getBoundingClientRect(); localStorage.setItem(COLOR_POS_KEY, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); } catch (e) {}
  }
  const COLOR_MIN_SIDE = 260;
  const COLOR_BOTTOM_GAP = 12;
  function colorBottomLimit() {
    let top = window.innerHeight;
    const bar = document.querySelector('.bottombar');
    if (bar) { const r = bar.getBoundingClientRect(); if (r.height > 0) top = Math.min(top, r.top); }
    const pm = document.getElementById('patternModeBar');
    if (pm && !pm.classList.contains('hidden')) { const r = pm.getBoundingClientRect(); if (r.height > 0) top = Math.min(top, r.top); }
    return Math.max(100, top - COLOR_BOTTOM_GAP);
  }
  function setColorWindowSize(sb, w, h) {
    // width/height inline con !important: layout.css fuerza height !important en .sidebar.
    // El panel Color es redimensionable de forma libre (ancho y alto independientes).
    sb.style.setProperty('width', Math.max(COLOR_MIN_SIDE, Math.round(w)) + 'px', 'important');
    sb.style.setProperty('height', Math.max(COLOR_MIN_SIDE, Math.round(h)) + 'px', 'important');
    sb.style.maxHeight = 'none';
  }
  function clampColorWindowPosition(sb) {
    if (!sb || !sb.classList.contains('color-window-moved')) return;
    const r = sb.getBoundingClientRect();
    const w = Math.max(COLOR_MIN_SIDE, r.width), h = Math.max(COLOR_MIN_SIDE, r.height);
    const maxLeft = Math.max(8, window.innerWidth - 8 - w);
    const maxTop = Math.max(6, colorBottomLimit() - h);
    sb.style.left = Math.round(clamp(r.left, 8, maxLeft)) + 'px';
    sb.style.top = Math.round(clamp(r.top, 6, maxTop)) + 'px';
  }
  function colorWindowEl() { return document.getElementById('colorFloatWindow') || document.getElementById('sidebarPanel'); }
  function applyColorWindowSize() {
    const sb = colorWindowEl(); if (!sb) return;
    const colorActive = !!document.querySelector('#panelColor.active');
    const desktop = window.matchMedia('(min-width: 760px) and (min-height: 600px)').matches;
    if (!colorActive || !desktop || !sb.classList.contains('open')) return;
    if (!sb.classList.contains('color-window-moved')) {
      const pos = readColorWindowPos();
      if (pos) {
        sb.classList.add('color-window-moved');
        sb.style.left = pos.x + 'px'; sb.style.top = pos.y + 'px'; sb.style.right = 'auto'; sb.style.bottom = 'auto'; sb.style.transform = 'none';
      }
    }
    const moved = sb.classList.contains('color-window-moved');
    const base = sb.getBoundingClientRect();
    const saved = readColorWindowSize();
    const cssTop = parseFloat(window.getComputedStyle(sb).top);
    const top = moved ? Math.max(6, base.top) : Math.max(8, Number.isFinite(cssTop) ? cssTop : base.top);
    const bottom = colorBottomLimit();
    const maxW = Math.max(COLOR_MIN_SIDE, Math.min(900, window.innerWidth - 24));
    const maxH = Math.max(COLOR_MIN_SIDE, Math.floor(bottom - top));
    const defaultW = Math.min(600, window.innerWidth - 48);
    if (saved) {
      const w = clamp(Math.round(saved.w), COLOR_MIN_SIDE, maxW);
      const h = clamp(Math.round(saved.h), COLOR_MIN_SIDE, maxH);
      setColorWindowSize(sb, w, h);
      sb.classList.add('color-window-resized');
      sb.classList.remove('color-window-default-square');
    } else {
      const w = clamp(Math.round(Math.min(defaultW, 600, maxW)), COLOR_MIN_SIDE, 600);
      const h = clamp(Math.round(Math.min(w, maxH)), COLOR_MIN_SIDE, 600);
      setColorWindowSize(sb, w, h);
      sb.classList.add('color-window-default-square');
      sb.classList.remove('color-window-resized');
    }
    sb.classList.remove('color-window-square');
    if (moved) clampColorWindowPosition(sb);
    requestAnimationFrame(() => { try { fitColorWheel(); } catch (e) {} });
  }
  function fitColorWheel() {
    const sb = colorWindowEl();
    const scroll = document.querySelector('#panelColor .color-scroll');
    const wheel = document.getElementById('colorWheel');
    if (!sb || !scroll || !wheel) return;
    if (!document.getElementById('panelColor')?.classList.contains('active')) return;
    const availW = scroll.clientWidth - 10;
    const availH = scroll.clientHeight - 10;
    if (availW < 48 || availH < 48) return;
    const squared = sb.classList.contains('color-window-square') || sb.classList.contains('color-window-resized');
    const maxSize = squared ? 460 : 310;
    const size = Math.max(72, Math.round(Math.min(availW, availH, maxSize)));
    if (wheel.style.width !== size + 'px' || wheel.style.height !== size + 'px') {
      wheel.style.width = size + 'px';
      wheel.style.height = size + 'px';
    }
  }

  function resetColorWindow() {
    const sb = colorWindowEl(); if (!sb) return;
    sb.classList.remove('color-window-moved', 'color-window-resized', 'color-window-square', 'color-window-default-square');
    ['left', 'top', 'right', 'bottom', 'transform', 'width', 'height', 'max-height'].forEach((k) => sb.style.removeProperty(k));
  }
  function initColorWindowDrag() {
    const head = document.querySelector('#panelColor .panel.color-panel .panel-head');
    const sb = colorWindowEl();
    if (!head || !sb || head.dataset.colorDragBound) return;
    head.dataset.colorDragBound = '1';
    // Asa para redimensionar el selector de color (tableta/PC)
    const colorPanel = document.querySelector('#panelColor .panel.color-panel');
    if (colorPanel && !colorPanel.querySelector('.color-resize-handle')) {
      const resetSize = () => {
        try { localStorage.removeItem(COLOR_SIZE_KEY); } catch (e) {}
        resetColorWindow();
        setTimeout(() => { try { applyColorWindowSize(); fitColorWheel(); } catch (e) {} }, 40);
      };
      const canResize = () => window.matchMedia('(min-width: 760px) and (min-height: 600px)').matches
        && !!document.getElementById('panelColor') && document.getElementById('panelColor').classList.contains('active')
        && sb.classList.contains('open');
      // 8 asas invisibles/discretas (4 esquinas + 4 lados). El panel Color se
      // redimensiona de forma LIBRE (ancho y alto independientes) en todas direcciones.
      const bindResizeHandle = (handle, dir) => {
        let rz = null;
        handle.addEventListener('dblclick', resetSize);
        handle.addEventListener('pointerdown', (e) => {
          if (!canResize()) return;
          if (e.button != null && e.button !== 0) return;
          e.preventDefault(); e.stopPropagation();
          const r = sb.getBoundingClientRect();
          const bottom = colorBottomLimit();
          const w = Math.max(COLOR_MIN_SIDE, Math.round(r.width)), h = Math.max(COLOR_MIN_SIDE, Math.round(r.height));
          const left = clamp(r.left, 8, Math.max(8, window.innerWidth - 8 - w));
          const top = clamp(r.top, 6, Math.max(6, bottom - h));
          sb.classList.add('color-window-moved');
          sb.style.transform = 'none'; sb.style.right = 'auto'; sb.style.bottom = 'auto';
          sb.style.left = Math.round(left) + 'px'; sb.style.top = Math.round(top) + 'px';
          setColorWindowSize(sb, w, h);
          sb.classList.add('color-window-resized');
          sb.classList.remove('color-window-default-square', 'color-window-square');
          rz = { id: e.pointerId, dir, sx: e.clientX, sy: e.clientY, left, top, w, h, right: left + w, bottom: top + h };
          try { handle.setPointerCapture(e.pointerId); } catch (err) {}
          try { fitColorWheel(); } catch (err) {}
        });
        handle.addEventListener('pointermove', (e) => {
          if (!rz || e.pointerId !== rz.id) return;
          e.preventDefault();
          const dx = e.clientX - rz.sx, dy = e.clientY - rz.sy;
          const bottomLimit = colorBottomLimit();
          const leftBound = 8, rightBound = window.innerWidth - 8, topBound = 6;
          let left = rz.left, top = rz.top, w = rz.w, h = rz.h;
          if (dir.indexOf('e') >= 0) {
            w = clamp(rz.w + dx, COLOR_MIN_SIDE, Math.max(COLOR_MIN_SIDE, rightBound - rz.left));
          } else if (dir.indexOf('w') >= 0) {
            w = clamp(rz.w - dx, COLOR_MIN_SIDE, Math.max(COLOR_MIN_SIDE, rz.right - leftBound));
            left = rz.right - w;
          }
          if (dir.indexOf('s') >= 0) {
            h = clamp(rz.h + dy, COLOR_MIN_SIDE, Math.max(COLOR_MIN_SIDE, bottomLimit - rz.top));
          } else if (dir.indexOf('n') >= 0) {
            h = clamp(rz.h - dy, COLOR_MIN_SIDE, Math.max(COLOR_MIN_SIDE, rz.bottom - topBound));
            top = rz.bottom - h;
          }
          left = clamp(left, leftBound, Math.max(leftBound, rightBound - w));
          top = clamp(top, topBound, Math.max(topBound, bottomLimit - h));
          sb.style.left = Math.round(left) + 'px';
          sb.style.top = Math.round(top) + 'px';
          setColorWindowSize(sb, w, h);
          try { fitColorWheel(); } catch (err) {}
        });
        const endRz = (e) => {
          if (!rz || e.pointerId !== rz.id) return;
          const r = sb.getBoundingClientRect();
          saveColorWindowSize({ w: Math.round(r.width), h: Math.round(r.height) });
          rz = null; try { handle.releasePointerCapture(e.pointerId); } catch (err) {}
        };
        handle.addEventListener('pointerup', endRz); handle.addEventListener('pointercancel', endRz);
      };
      const handles = [
        ['nw', 'colorResizeHandleNW'], ['n', 'colorResizeHandleN'], ['ne', 'colorResizeHandleNE'], ['e', 'colorResizeHandleE'],
        ['se', 'colorResizeHandle'], ['s', 'colorResizeHandleS'], ['sw', 'colorResizeHandleLeft'], ['w', 'colorResizeHandleW']
      ];
      handles.forEach(([dir, id]) => {
        const h = document.createElement('div');
        h.id = id; h.className = 'color-resize-handle color-resize-' + dir; h.dataset.dir = dir;
        h.title = 'Redimensionar selector de color (arrastra; doble clic para restablecer)';
        h.setAttribute('aria-label', 'Redimensionar selector de color');
        colorPanel.appendChild(h);
        bindResizeHandle(h, dir);
      });
    }
    const applySoon = () => setTimeout(() => { applyColorWindowSize(); fitColorWheel(); }, 40);
    try {
      const colorScroll = document.querySelector('#panelColor .color-scroll');
      if (colorScroll && window.ResizeObserver) new ResizeObserver(() => { try { fitColorWheel(); } catch (e) {} }).observe(colorScroll);
    } catch (e) {}
    document.addEventListener('click', (e) => {
      if (!e.target.closest) return;
      if (e.target.closest('#railColorBtn, #colorFloatWindow [data-panel-tab="color"], #sidebarPanel [data-panel-tab="color"]')) { applySoon(); return; }
      if (e.target.closest('#panelColor')) setTimeout(() => { try { fitColorWheel(); } catch (err) {} }, 30);
      // Cambiar a Capas/Pincel ya no reinicia ni oculta la ventana de Color: son ventanas independientes.
    }, true);
    window.addEventListener('resize', () => {
      try { applyColorWindowSize(); fitColorWheel(); } catch (e) {}
      try { clampColorWindowPosition(sb); } catch (e) {}
    });
    try {
      if (window.MutationObserver) {
        let lastOpen = sb.classList.contains('open');
        new MutationObserver(() => {
          const isOpen = sb.classList.contains('open');
          if (isOpen && !lastOpen) applySoon();
          lastOpen = isOpen;
        }).observe(sb, { attributes: true, attributeFilter: ['class'] });
      }
    } catch (e) {}
    let cd = null;
    const canDrag = () => {
      if (!sb.classList.contains('open') || sb.classList.contains('docked')) return false;
      if (!window.matchMedia('(min-width: 760px) and (min-height: 600px)').matches) return false;
      const pane = document.getElementById('panelColor'); return !!(pane && pane.classList.contains('active'));
    };
    head.addEventListener('pointerdown', (e) => {
      if (!canDrag()) return;
      if (e.target.closest && e.target.closest('#colorStyleBtn, #colorStyleMenu, .color-head-swatches, button, input, select')) return;
      if (e.button != null && e.button !== 0) return;
      const r = sb.getBoundingClientRect();
      cd = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      sb.classList.add('color-window-moved');
      sb.style.left = r.left + 'px'; sb.style.top = r.top + 'px'; sb.style.right = 'auto'; sb.style.bottom = 'auto'; sb.style.transform = 'none';
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    head.addEventListener('pointermove', (e) => {
      if (!cd || e.pointerId !== cd.id) return;
      const w = sb.offsetWidth, h = sb.offsetHeight;
      const x = clamp(e.clientX - cd.dx, 8, Math.max(8, window.innerWidth - 8 - w));
      const y = clamp(e.clientY - cd.dy, 6, Math.max(6, colorBottomLimit() - h));
      sb.style.left = x + 'px'; sb.style.top = y + 'px';
    });
    const end = (e) => { if (!cd || e.pointerId !== cd.id) return; cd = null; try { head.releasePointerCapture(e.pointerId); } catch (err) {} try { clampColorWindowPosition(sb); saveColorWindowPos(sb); } catch (err) {} };
    head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
    window.addEventListener('resize', () => {
      if (!sb.classList.contains('color-window-moved')) return;
      clampColorWindowPosition(sb); saveColorWindowPos(sb);
    });
  }


  // =====================================================================
  // Fondo del lienzo: selector de color estilo ibisPaint (Paleta / Rueda /
  // Deslizadores) y hoja de Textura del lienzo con lista de vistas previas
  // =====================================================================
  const BG_TEXTURES = [
    { id: 'none', name: 'Apagado' },
    { id: 'canvas', name: 'Lienzo' },
    { id: 'cloth', name: 'Paño' },
    { id: 'fabric', name: 'Tela', dot: true },
    { id: 'gauze', name: 'Gasa' },
    { id: 'steel', name: 'Placa de acero', dot: true },
    { id: 'glass', name: 'Vidrio', dot: true },
    { id: 'carpet', name: 'Alfombra', dot: true },
    { id: 'washi', name: 'Papel japonés', dot: true },
    { id: 'watercolor', name: 'Papel de acuarela' },
    { id: 'drawing', name: 'Papel de dibujo' },
    { id: 'wood', name: 'Madera' },
    { id: 'marble', name: 'Mármol' },
    { id: 'leather', name: 'Cuero' },
    { id: 'stone', name: 'Piedra' },
    { id: 'cork', name: 'Corcho' },
    { id: 'halftone', name: 'Semitono' },
    { id: 'kraft', name: 'Papel kraft' }
  ];
  const BG_TEX_BASE = { none: '#ffffff', canvas: '#e4e4e4', cloth: '#e7e7e7', fabric: '#e2e2e2', gauze: '#efefef', steel: '#dfe2e5', glass: '#e2edf4', carpet: '#e2ded9', washi: '#efede7', watercolor: '#e8ecef', drawing: '#ececec', wood: '#e9e5dd', marble: '#ebecee', leather: '#e4ddd4', stone: '#e4e4e4', cork: '#ddd3c2', halftone: '#e3e3e3', kraft: '#e0d2b8' };
  let bgTexSel = 'none', bgTexBuilt = false;
  function isAnimUiActive() {
    const ws = document.getElementById('workspace');
    const bar = document.getElementById('animBar');
    return !!(ws && ws.classList.contains('anim-mode')) || !!(bar && !bar.hidden);
  }
  // Coloca una ventana emergente junto al botón que la abrió, con puntero triangular
  // apuntando al botón (misma idea que los menús contextuales de ibisPaint).
  function positionPopupNearButton(dlg, anchor, opts = {}) {
    if (!dlg) return;
    const vw = window.innerWidth, vh = window.innerHeight, margin = 8;
    const gap = opts.gap == null ? 10 : opts.gap;
    const ar = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    const hasAr = !!(ar && (ar.width > 0 || ar.height > 0));
    const anchorCx = hasAr ? ar.left + ar.width / 2 : vw / 2;
    const anchorTop = hasAr ? ar.top : Math.round(vh * 0.55);
    const anchorBottom = hasAr ? ar.bottom : anchorTop;
    let w = opts.width ? opts.width(vw, vh, ar) : 320;
    w = Math.max(220, Math.min(Math.round(w), vw - margin * 2));
    dlg.style.width = w + 'px';
    dlg.style.left = margin + 'px'; dlg.style.top = margin + 'px';
    let h;
    if (opts.measure) h = opts.measure(dlg, vw, vh, ar, w);
    else if (opts.height) h = opts.height(vw, vh, ar, w);
    else h = dlg.offsetHeight || 360;
    h = Math.max(150, Math.min(Math.round(h), vh - margin * 2));
    dlg.style.height = opts.autoHeight ? 'auto' : (h + 'px');
    let left = Math.round(anchorCx - w / 2);
    left = Math.max(margin, Math.min(vw - margin - w, left));
    let top = Math.round(anchorTop - gap - h);
    let below = false;
    if (top < margin && hasAr) {
      const alt = Math.round(anchorBottom + gap);
      if (alt + h <= vh - margin) { top = alt; below = true; }
      else top = margin;
    }
    top = Math.max(margin, Math.min(vh - margin - h, top));
    dlg.style.left = left + 'px'; dlg.style.top = top + 'px';
    const px = Math.max(18, Math.min(w - 18, Math.round(anchorCx - left)));
    dlg.style.setProperty('--arrow-x', px + 'px');
    dlg.classList.toggle('popup-below', below);
  }
  function positionTextureDialog() {
    const dlg = $('canvasTextureDialog'); if (!dlg || !dlg.open) return;
    positionPopupNearButton(dlg, $('bgTextureBtn'), {
      gap: 12,
      // Ventanas estrechas y compactas: Android ~62 % del ancho; tableta 300 px; PC 290 px
      width: (vw) => vw <= 759 ? Math.min(268, Math.max(220, Math.round(vw * 0.62))) : (vw <= 1199 ? 300 : 290),
      height: (vw, vh, ar) => {
        const ratio = vw <= 759 ? 0.55 : 0.58;
        const cap = vw <= 759 ? 460 : (vw <= 1199 ? 520 : 540);
        const target = Math.round(vh * ratio);
        const above = ar && ar.top ? ar.top - 12 - 6 : vh - 80;
        return Math.min(Math.max(250, target), Math.max(220, above), cap);
      }
    });
  }

  function syncTexSel() {
    document.querySelectorAll('#bgTextureGrid .bg-tex-row').forEach((b) => {
      const on = b.dataset.tex === bgTexSel;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  function openTextureDialog() {
    const dlg = $('canvasTextureDialog'); if (!dlg) return;
    const grid = $('bgTextureGrid'); if (!grid) return;
    const cur = K.state.doc && K.state.doc.bgTexture;
    bgTexSel = cur && cur.id ? cur.id : 'none';
    if (!bgTexBuilt) {
      grid.innerHTML = '';
      BG_TEXTURES.forEach((t) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'bg-tex-row'; b.dataset.tex = t.id; b.setAttribute('role', 'option');
        b.innerHTML = '<svg class="bg-tex-check" aria-hidden="true"><use href="#i-check"></use></svg>';
        const cv = document.createElement('canvas'); cv.width = 120; cv.height = 120; cv.className = 'bg-tex-prev';
        const c = cv.getContext('2d');
        c.fillStyle = BG_TEX_BASE[t.id] || '#f0f0f0'; c.fillRect(0, 0, 120, 120);
        if (t.id !== 'none' && typeof K.getBgTextureTile === 'function') {
          const tile = K.getBgTextureTile(t.id);
          if (tile) {
            // Doble pasada para que la vista previa tenga el contraste de la referencia
            c.globalAlpha = 1; c.drawImage(tile, 0, 0, 128, 128, 0, 0, 120, 120);
            c.drawImage(tile, 0, 0, 128, 128, 0, 0, 120, 120);
            c.globalAlpha = 1;
          }
          // Contraste de la vista previa calculado en píxeles (sin filtros CSS)
          try {
            const im = c.getImageData(0, 0, 120, 120), dd = im.data, k = 1.5;
            for (let i = 0; i < dd.length; i += 4) for (let ch = 0; ch < 3; ch++) dd[i + ch] = K.clamp(Math.round((dd[i + ch] - 128) * k + 128 * 0.93), 0, 255);
            c.putImageData(im, 0, 0);
          } catch (err) {}
        } else if (t.id === 'none') {
          c.strokeStyle = 'rgba(0,0,0,.42)'; c.lineWidth = 3; c.beginPath(); c.moveTo(28, 92); c.lineTo(92, 28); c.stroke();
        }
        const prevWrap = document.createElement('span'); prevWrap.className = 'bg-tex-prev-wrap'; prevWrap.appendChild(cv);
        if (t.dot) { const dot = document.createElement('i'); dot.className = 'bg-tex-dot'; prevWrap.appendChild(dot); }
        const nm = document.createElement('span'); nm.className = 'bg-tex-name'; nm.textContent = t.name;
        b.append(prevWrap, nm);
        b.addEventListener('click', () => {
          bgTexSel = t.id; syncTexSel();
          try { K.setCanvasTexture({ id: t.id === 'none' ? 'none' : t.id, strength: t.id === 'none' ? 45 : (settings.bgTextureStrength == null ? 100 : settings.bgTextureStrength) }); } catch (e) {}
          const d = $('canvasTextureDialog'); if (d && d.open) d.close();
          toast(t.id === 'none' ? 'Textura del lienzo desactivada' : `Textura del lienzo: ${t.name}`);
        });
        grid.appendChild(b);
      });
      bgTexBuilt = true;
      grid.addEventListener('click', (e) => { if (e.target === grid) { const d = $('canvasTextureDialog'); if (d && d.open) d.close(); } });
    }
    syncTexSel();
    const dlgEl = dlg;
    if (!dlgEl._bgTexBound) {
      dlgEl._bgTexBound = true;
      dlgEl.addEventListener('click', (e) => { if (e.target === dlgEl) dlgEl.close(); });
    }
    try { if (!dlg.open) dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    positionTextureDialog();
    requestAnimationFrame(positionTextureDialog);
  }

  // ---------------------------------------------------------------------
  // Selector de color del fondo del lienzo (réplica funcional de la
  // disposición de ibisPaint: Paleta | Rueda | Deslizadores)
  // ---------------------------------------------------------------------
  const BGCP_PALETTE = [
    '#000000', '#ffffff', '#ff1a1a', '#ff7a00', '#ffb400', '#ffee00', '#7dff00', '#00ff2a',
    '#00e65c', '#00d98a', '#2df5c8', '#00e5ff', '#18a8ff', '#0057ff', '#2b2bff', '#6a00ff',
    '#a020ff', '#e01aff', '#ff00c8', '#ff1f6b', '#fff1d6', '#ffe9b0', '#ffd2a1', '#ffbe8f',
    '#8a4b2a', '#c9a27a', '#d9d9d9', '#bfbfbf', '#9a9a9a', '#767676', '#4d4d4d', '#2b2b2b'
  ];
  const BGCP_SLIDERS = [
    { k: 'h', min: 0, max: 360 }, { k: 's', min: 0, max: 100 }, { k: 'v', min: 0, max: 100 },
    { k: 'r', min: 0, max: 255 }, { k: 'g', min: 0, max: 255 }, { k: 'b', min: 0, max: 255 }
  ];
  const BGCP_RECENT_KEY = 'krea:bgColorRecent';
  const bgcp = { hue: 0, sat: 0, val: 1, color: '#ffffff', base: '#ffffff', tab: 'palette', palBuilt: false, slidersBuilt: false, drag: null, anchor: null };
  function bgcpRecent() {
    try { const a = JSON.parse(localStorage.getItem(BGCP_RECENT_KEY) || '[]'); return Array.isArray(a) ? a.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8) : []; } catch (e) { return []; }
  }
  function bgcpPushRecent(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
    try { const a = [hex.toLowerCase(), ...bgcpRecent().filter((c) => c.toLowerCase() !== hex.toLowerCase())].slice(0, 8); localStorage.setItem(BGCP_RECENT_KEY, JSON.stringify(a)); } catch (e) {}
  }
  function bgcpRenderRecent() {
    const box = $('bgcpRecent'); if (!box) return;
    box.innerHTML = '';
    const list = bgcpRecent();
    if (!list.length) { const sp = document.createElement('span'); sp.className = 'bgcp-recent-empty'; sp.textContent = 'Los colores que elijas aparecerán aquí'; box.appendChild(sp); return; }
    list.forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'bgcp-swatch'; b.style.background = c; b.title = c.toUpperCase(); b.setAttribute('aria-label', 'Color reciente ' + c);
      b.addEventListener('click', () => bgcpApplyColor(c));
      box.appendChild(b);
    });
  }
  function bgcpBuildPalette() {
    const grid = $('bgcpPalGrid'); if (!grid || bgcp.palBuilt) return;
    grid.innerHTML = '';
    BGCP_PALETTE.forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'bgcp-swatch'; b.dataset.color = c; b.style.background = c; b.title = c.toUpperCase(); b.setAttribute('aria-label', 'Color ' + c);
      b.addEventListener('click', () => bgcpApplyColor(c));
      grid.appendChild(b);
    });
    bgcp.palBuilt = true;
  }
  function bgcpBuildSliders() {
    const box = $('bgcpSliders'); if (!box || bgcp.slidersBuilt) return;
    box.innerHTML = '';
    BGCP_SLIDERS.forEach((s) => {
      const row = document.createElement('div'); row.className = 'bgcp-slider-row';
      const out = document.createElement('output'); out.className = 'bgcp-slider-val'; out.id = 'bgcpOut-' + s.k;
      const minus = document.createElement('button'); minus.type = 'button'; minus.className = 'bgcp-step'; minus.dataset.bgcpStep = s.k; minus.dataset.delta = '-1'; minus.textContent = '−'; minus.setAttribute('aria-label', 'Reducir ' + s.k.toUpperCase());
      const rng = document.createElement('input'); rng.type = 'range'; rng.className = 'bgcp-range bgcp-range-' + s.k; rng.id = 'bgcpRng-' + s.k; rng.min = String(s.min); rng.max = String(s.max); rng.step = '1'; rng.setAttribute('aria-label', 'Deslizador ' + s.k.toUpperCase());
      const plus = document.createElement('button'); plus.type = 'button'; plus.className = 'bgcp-step'; plus.dataset.bgcpStep = s.k; plus.dataset.delta = '1'; plus.textContent = '+'; plus.setAttribute('aria-label', 'Aumentar ' + s.k.toUpperCase());
      row.append(out, minus, rng, plus); box.appendChild(row);
      rng.addEventListener('input', () => bgcpSliderInput(s.k, +rng.value));
    });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bgcp-step]'); if (!b) return;
      const k = b.dataset.bgcpStep, rng = $('bgcpRng-' + k); if (!rng) return;
      const v = Math.max(+rng.min, Math.min(+rng.max, (+rng.value || 0) + (+b.dataset.delta || 0)));
      bgcpSliderInput(k, v);
    });
    bgcp.slidersBuilt = true;
  }
  function bgcpSliderInput(k, v) {
    v = Math.max(0, Math.min(k === 'h' ? 360 : (k === 'r' || k === 'g' || k === 'b' ? 255 : 100), Math.round(v || 0)));
    if (k === 'h') { bgcp.hue = (v % 360) / 360; if (bgcp.sat < 0.01 && bgcp.val < 0.01) bgcp.val = 1; bgcpApplyColor(U.hsvToHex(bgcp.hue, bgcp.sat, bgcp.val), { fromHsv: true }); }
    else if (k === 's') { bgcp.sat = v / 100; bgcpApplyColor(U.hsvToHex(bgcp.hue, bgcp.sat, bgcp.val), { fromHsv: true }); }
    else if (k === 'v') { bgcp.val = v / 100; bgcpApplyColor(U.hsvToHex(bgcp.hue, bgcp.sat, bgcp.val), { fromHsv: true }); }
    else { const [r, g, b] = K.hexToRgb(bgcp.color); const nx = k === 'r' ? v : r, ng = k === 'g' ? v : g, nb = k === 'b' ? v : b; bgcpApplyColor(K.rgbToHex(nx, ng, nb)); }
  }
  function bgcpSyncSliders() {
    if (!bgcp.slidersBuilt) return;
    const [r, g, b] = K.hexToRgb(bgcp.color);
    const vals = { h: Math.round(bgcp.hue * 360) % 360, s: Math.round(bgcp.sat * 100), v: Math.round(bgcp.val * 100), r, g, b };
    const texts = { h: vals.h + '°', s: vals.s + '%', v: vals.v + '%', r: String(r), g: String(g), b: String(b) };
    ['h', 's', 'v', 'r', 'g', 'b'].forEach((k) => {
      const rng = $('bgcpRng-' + k), out = $('bgcpOut-' + k);
      if (rng && document.activeElement !== rng) rng.value = String(vals[k]);
      if (out) out.textContent = texts[k];
    });
    const hdeg = (bgcp.hue * 360).toFixed(1) + 'deg';
    const hueHex = U.hsvToHex(bgcp.hue, 1, 1);
    const setBg = (id, css) => { const el = $(id); if (el) el.style.background = css; };
    setBg('bgcpRng-h', 'linear-gradient(90deg,#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000)');
    setBg('bgcpRng-s', `linear-gradient(90deg,hsl(${hdeg} 0% 82%),hsl(${hdeg} 100% 50%))`);
    setBg('bgcpRng-v', `linear-gradient(90deg,#000000,${hueHex})`);
    setBg('bgcpRng-r', 'linear-gradient(90deg,#000000,#ff0000)');
    setBg('bgcpRng-g', 'linear-gradient(90deg,#000000,#00ff00)');
    setBg('bgcpRng-b', 'linear-gradient(90deg,#000000,#0000ff)');
  }
  function bgcpApplyColor(hex, opts) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
    hex = hex.toLowerCase();
    bgcp.color = hex;
    if (!opts || !opts.fromHsv) {
      const [h, sv, vv] = U.hexToHsv(hex);
      if (sv > 0.004) bgcp.hue = h;
      bgcp.sat = sv; bgcp.val = vv;
    }
    try { if (K.state.doc) K.setBackground(hex); } catch (e) {}
    bgcpRender();
  }
  function bgcpMarker(ctx, x, y, mr, S) {
    ctx.beginPath(); ctx.arc(x, y, mr, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2.4, S * 0.018); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.stroke();
    ctx.lineWidth = Math.max(1.8, S * 0.013); ctx.strokeStyle = '#ffffff'; ctx.stroke();
  }
  function bgcpDrawWheel() {
    const cv = $('bgcpWheel'); if (!cv) return;
    const S = cv.width, ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S), d = img.data;
    const cx = S / 2, cy = S / 2, R = S / 2 - 3, innerR = R * 0.68, dd = innerR * 0.94;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dist = Math.hypot(dx, dy), p = (y * S + x) * 4;
      if (dist <= R && dist >= innerR) {
        const h = ((-Math.atan2(dy, dx)) / (Math.PI * 2) + 1) % 1;
        const rgb = U.hsvToRgb(h, 0.96, 1);
        d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = 255;
      } else if (Math.abs(dx / dd) + Math.abs(dy / dd) <= 1.004) {
        const a = dx / dd, b = dy / dd;
        const U1 = Math.max(0, Math.min(1, (a + b + 1) / 2));
        const V1 = Math.max(0, Math.min(1, (b - a + 1) / 2));
        const rgb = U.hsvToRgb(bgcp.hue, U1, 1 - V1);
        d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = 255;
      } else d[p + 3] = 0;
    }
    ctx.putImageData(img, 0, 0);
    ctx.save();
    const mr = Math.max(5, S * 0.03);
    const ang = -bgcp.hue * Math.PI * 2, rr = (R + innerR) / 2;
    bgcpMarker(ctx, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, mr, S);
    const a = bgcp.sat + bgcp.val - 1, b = bgcp.sat - bgcp.val;
    bgcpMarker(ctx, cx + a * dd, cy + b * dd, mr, S);
    ctx.restore();
  }
  function bgcpPickAt(clientX, clientY, mode) {
    const cv = $('bgcpWheel'); if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * cv.width, y = ((clientY - rect.top) / Math.max(1, rect.height)) * cv.height;
    const S = cv.width, cx = S / 2, cy = S / 2, R = S / 2 - 3, innerR = R * 0.68, dd = innerR * 0.94;
    const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy);
    if (mode === 'ring') {
      bgcp.hue = ((-Math.atan2(dy, dx)) / (Math.PI * 2) + 1) % 1;
      if (bgcp.sat < 0.03 && bgcp.val > 0.97) bgcp.sat = 1;
      if (bgcp.val < 0.03) bgcp.val = 1;
    } else if (mode === 'field') {
      const a = Math.max(-1, Math.min(1, dx / dd)), b = Math.max(-1, Math.min(1, dy / dd));
      const U1 = (a + b + 1) / 2, V1 = (b - a + 1) / 2;
      bgcp.sat = Math.max(0, Math.min(1, U1)); bgcp.val = Math.max(0, Math.min(1, 1 - V1));
    } else return;
    bgcpApplyColor(U.hsvToHex(bgcp.hue, bgcp.sat, bgcp.val), { fromHsv: true });
  }
  function positionBgColorPicker() {
    const dlg = $('bgColorPickerDialog'); if (!dlg || !dlg.open) return;
    const anchor = bgcp.anchor || $('bgColorBtn');
    positionPopupNearButton(dlg, anchor, {
      gap: 12, autoHeight: true,
      // Ventanas estrechas que dejan ver la interfaz: Android hasta 320 px (≈75 %); tableta hasta 380 px; PC 360 px
      width: (vw) => vw <= 759 ? Math.min(vw - 96, 320) : (vw <= 1199 ? Math.min(380, Math.max(320, Math.round(vw * 0.42))) : 360),
      measure: (d) => {
        const inner = d.querySelector('.bgcp-inner'); if (!inner) return 430;
        inner.style.height = 'auto';
        const h = Math.ceil(inner.getBoundingClientRect().height) || 430;
        inner.style.height = '';
        return h;
      }
    });
  }
  function bgcpSetTab(tab) {
    if (!['palette', 'wheel', 'sliders'].includes(tab)) tab = 'palette';
    bgcp.tab = tab;
    document.querySelectorAll('#bgColorPickerDialog [data-bgcp-tab]').forEach((b) => b.classList.toggle('active', b.dataset.bgcpTab === tab));
    document.querySelectorAll('#bgColorPickerDialog [data-bgcp-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.bgcpPane !== tab));
    if (tab === 'wheel') bgcpDrawWheel();
    if (tab === 'sliders') bgcpSyncSliders();
    if (tab === 'palette') bgcpRenderRecent();
    const dlg = $('bgColorPickerDialog'); if (dlg && dlg.open) positionBgColorPicker();
  }
  function bgcpRender() {
    if ($('bgcpSwPrev')) $('bgcpSwPrev').style.background = bgcp.base;
    if ($('bgcpSwCur')) $('bgcpSwCur').style.background = bgcp.color;
    if ($('bgcpHex')) $('bgcpHex').textContent = bgcp.color.toUpperCase();
    document.querySelectorAll('#bgcpPalGrid .bgcp-swatch').forEach((b) => b.classList.toggle('active', (b.dataset.color || '').toLowerCase() === bgcp.color));
    document.querySelectorAll('#bgcpRecent .bgcp-swatch').forEach((b) => b.classList.toggle('active', (b.style.background || '').toLowerCase() === bgcp.color || (b.title || '').toLowerCase() === bgcp.color));
    if (bgcp.tab === 'wheel') bgcpDrawWheel();
    if (bgcp.tab === 'sliders') bgcpSyncSliders();
  }
  function openBgColorPicker() {
    const dlg = $('bgColorPickerDialog'); if (!dlg || !K.state.doc) return;
    if (K.state.doc._bgLocked) { toast('Fondo fijado: desactiva «Fijar BG» en el modo clip para cambiarlo'); return; }
    const bg = K.state.doc.background;
    let hex = (typeof bg === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(bg)) ? bg.toLowerCase() : '#ffffff';
    if (hex.length === 4) hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    bgcp.base = hex; bgcp.color = hex;
    const [h, sv, vv] = U.hexToHsv(hex); bgcp.hue = h; bgcp.sat = sv; bgcp.val = vv;
    bgcp.anchor = $('bgColorBtn');
    bgcpBuildPalette(); bgcpBuildSliders(); bgcpRenderRecent();
    bgcpSetTab('palette'); bgcpRender();
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    positionBgColorPicker();
    requestAnimationFrame(positionBgColorPicker);
  }
  function initBgColorPicker() {
    const dlg = $('bgColorPickerDialog'); if (!dlg) return;
    dlg.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-bgcp-tab]');
      if (tab) { bgcpSetTab(tab.dataset.bgcpTab); return; }
      // Tocar fuera de la ventana (fondo transparente) cierra el selector: sin botón de confirmar
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener('close', () => {
      const bg = K.state.doc && K.state.doc.background;
      if (typeof bg === 'string' && /^#[0-9a-f]{6}$/i.test(bg)) { bgcpPushRecent(bg.toLowerCase()); bgcpRenderRecent(); }
    });
    const cv = $('bgcpWheel');
    cv?.addEventListener('pointerdown', (e) => {
      const rect = cv.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * cv.width, y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * cv.height;
      const S = cv.width, cx = S / 2, cy = S / 2, R = S / 2 - 3, innerR = R * 0.68, dd = innerR * 0.94;
      const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy);
      let mode = null;
      if (dist >= innerR - 2 && dist <= R + 4) mode = 'ring';
      else if (Math.abs(dx / dd) + Math.abs(dy / dd) <= 1.02) mode = 'field';
      if (!mode) return;
      bgcp.drag = { id: e.pointerId, mode };
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
      bgcpPickAt(e.clientX, e.clientY, mode);
    });
    cv?.addEventListener('pointermove', (e) => { if (bgcp.drag && bgcp.drag.id === e.pointerId) bgcpPickAt(e.clientX, e.clientY, bgcp.drag.mode); });
    const endDrag = (e) => { if (bgcp.drag && bgcp.drag.id === e.pointerId) { bgcp.drag = null; try { cv.releasePointerCapture(e.pointerId); } catch (err) {} } };
    cv?.addEventListener('pointerup', endDrag);
    cv?.addEventListener('pointercancel', endDrag);
    const reposition = () => {
      const bp = $('bgColorPickerDialog'); if (bp && bp.open) positionBgColorPicker();
      const tx = $('canvasTextureDialog'); if (tx && tx.open) positionTextureDialog();
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    document.addEventListener('krea:layerpanel', reposition);
  }

  function initBgAndTextureUI() {
    window.__kreaImportAnimPhotos = () => { const inp = $('animPhotoInput'); if (inp) { inp.value = ''; inp.click(); } };
    // El cuadro de color del fondo abre directamente el selector de color (Paleta / Rueda / Deslizadores)
    $('bgColorBtn')?.addEventListener('click', openBgColorPicker);
    $('bgTextureBtn')?.addEventListener('click', openTextureDialog);
    $('animPhotoInput')?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []); e.target.value = '';
      if (!files.length) return;
      try {
        if (!isAnimUiActive()) { try { IO.toggleAnimBar && IO.toggleAnimBar(true); } catch (err) {} }
        await IO.importPhotosAsFrames(files);
      } catch (err) { toast('No se pudieron importar las fotos'); }
    });
    initBgColorPicker();
  }

  // =====================================================================
  // Barra vectorial / Curva Bézier estilo ibisPaint (modo, mangos, llenar,
  // deshacer punto, borrar borrador, borrador vectorial y confirmar)
  // =====================================================================
  function initVectorBar() {
    if ($('vectorBar')) return;
    const ws = document.getElementById('workspace'); if (!ws) return;
    ws.insertAdjacentHTML('beforeend', `
      <div id="vectorBar" class="vector-bar hidden" role="toolbar" aria-label="Herramienta vectorial">
        <div class="vb-strip">
          <button type="button" id="vecModeBtn" class="vb-ico" title="Modo: Línea completa" aria-label="Cambiar modo de línea"><svg><use id="vecModeIcon" href="#i-bezier-full"></use></svg></button>
          <button type="button" id="vecHandleBtn" class="vb-ico" title="Mangos: Suave" aria-label="Cambiar modo de mangos"><svg><use id="vecHandleIcon" href="#i-handle-smooth"></use></svg></button>
          <span class="vb-div" aria-hidden="true"></span>
          <button type="button" id="vecFillBtn" class="vb-ico" title="Llenar con el color actual" aria-label="Llenar"><svg><use href="#i-fill-shape"></use></svg></button>
          <button type="button" id="vecUndoBtn" class="vb-ico" title="Quitar último punto" aria-label="Quitar último punto"><svg><use href="#i-undo"></use></svg></button>
          <button type="button" id="vecClearBtn" class="vb-ico" title="Borrar borrador" aria-label="Borrar borrador"><svg><use href="#i-trash"></use></svg></button>
          <button type="button" id="vecEraseBtn" class="vb-ico" title="Borrador de vectores" aria-label="Borrador de vectores"><svg><use href="#i-vector-eraser"></use></svg></button>
          <button type="button" id="vecNodesBtn" class="vb-ico" title="Editar nodos de la capa vectorial" aria-label="Editar nodos"><svg><use href="#i-bezier-full"></use></svg></button>
          <button type="button" id="vecDoneBtn" class="vb-ico vb-ok" title="Aplicar curva" aria-label="Aplicar curva"><svg><use href="#i-check"></use></svg></button>
        </div>
      </div>`);
    ws.insertAdjacentHTML('beforeend', `
      <div id="vectorNodeBar" class="vector-node-bar hidden" role="toolbar" aria-label="Editor de nodos vectoriales">
        <span class="vnb-title"><svg><use href="#i-bezier-full"></use></svg>Nodos</span>
        <button type="button" class="vnb-btn" data-vn-act="add" title="Añadir un nodo en el segmento"><svg><use href="#i-plus"></use></svg><span>Añadir nodo</span></button>
        <button type="button" class="vnb-btn" data-vn-act="del" title="Eliminar el nodo seleccionado"><svg><use href="#i-trash"></use></svg><span>Eliminar nodo</span></button>
        <button type="button" class="vnb-btn" data-vn-act="sym" title="Mantener manejadores simétricos"><svg><use href="#i-handle-smooth"></use></svg><span>Simetría</span></button>
        <button type="button" class="vnb-btn" data-vn-act="close" title="Cerrar o abrir el trazo"><svg><use href="#i-repeat"></use></svg><span>Cerrar trazo</span></button>
        <button type="button" class="vnb-btn" data-vn-act="rasterize" title="Rasterizar la capa vectorial"><svg><use href="#i-layers"></use></svg><span>Rasterizar</span></button>
        <button type="button" class="vnb-btn vnb-ok" data-vn-act="done" title="Terminar edición de nodos"><svg><use href="#i-check"></use></svg><span>Listo</span></button>
      </div>`);
    const nodeBar = $('vectorNodeBar');
    nodeBar?.addEventListener('click', (e) => { const b = e.target.closest('[data-vn-act]'); if (!b) return; e.preventDefault(); e.stopPropagation(); document.dispatchEvent(new CustomEvent('krea:vector-node-action', { detail: { action: b.dataset.vnAct } })); });
    document.addEventListener('krea:vector-nodes-state', (e) => {
      const d = e.detail || {}; if (!nodeBar) return;
      nodeBar.classList.toggle('hidden', !d.on);
      nodeBar.querySelector('[data-vn-act="sym"]')?.classList.toggle('active', !!d.sym);
      nodeBar.querySelector('[data-vn-act="rasterize"]')?.classList.toggle('hidden', !d.hasLayer);
      $('vecNodesBtn')?.classList.toggle('active', !!d.on);
    });
    const bar = $('vectorBar'); if (!bar) return;
    const sync = () => {
      const st = K.state || {}, sh = st.shape || {};
      const active = K.activeLayer && K.activeLayer();
      const isVec = st.tool === 'shape' && (['bezier', 'vectorbezier', 'curve'].includes(sh.type) || (active && active.type === 'vector'));
      bar.classList.toggle('hidden', !isVec);
      if (!isVec) return;
      const vm = sh.vectorMode || 'full', hm = sh.handleMode || 'smooth';
      const mi = $('vecModeIcon'), hi = $('vecHandleIcon');
      if (mi) mi.setAttribute('href', vm === 'section' ? '#i-bezier-section' : '#i-bezier-full');
      if (hi) hi.setAttribute('href', '#i-handle-' + hm);
      const mb = $('vecModeBtn'), hb = $('vecHandleBtn');
      if (mb) { mb.title = 'Modo: ' + (vm === 'section' ? 'Sección transversal' : 'Línea completa'); mb.classList.toggle('active', vm === 'section'); }
      if (hb) { hb.title = 'Mangos: ' + (hm === 'smooth' ? 'Suave' : hm === 'normal' ? 'Normal' : 'Angular'); hb.classList.toggle('active', hm !== 'smooth'); }
      $('vecFillBtn')?.classList.toggle('active', !!sh.fill);
    };
    bar.addEventListener('click', (e) => {
      const st = K.state, sh = st.shape || (st.shape = { type: 'bezier' });
      if (e.target.closest('#vecModeBtn')) {
        sh.vectorMode = (sh.vectorMode || 'full') === 'section' ? 'full' : 'section';
        try { K.renderOverlay(); } catch (err) {} sync();
        toast(sh.vectorMode === 'section' ? 'Sección transversal: une inicio y fin' : 'Línea completa: curva por todos los puntos');
        return;
      }
      if (e.target.closest('#vecHandleBtn')) {
        const order = ['smooth', 'normal', 'angular'];
        sh.handleMode = order[(order.indexOf(sh.handleMode || 'smooth') + 1) % order.length];
        if (K.shapeDraft && K.shapeDraft.multi) K.shapeDraft.handleMode = sh.handleMode;
        try { K.renderOverlay(); } catch (err) {} sync();
        toast('Mangos: ' + (sh.handleMode === 'smooth' ? 'Suave' : sh.handleMode === 'normal' ? 'Normal' : 'Angular'));
        return;
      }
      if (e.target.closest('#vecFillBtn')) { sh.fill = !sh.fill; try { K.renderOverlay(); } catch (err) {} sync(); return; }
      if (e.target.closest('#vecUndoBtn')) { try { K.undoShapeDraftPoint(); } catch (err) {} sync(); return; }
      if (e.target.closest('#vecClearBtn')) { try { K.clearShapeDraft(); } catch (err) {} sync(); return; }
      if (e.target.closest('#vecEraseBtn')) { try { K.setTool('eraser'); } catch (err) {} toast('Borrador de vectores: borra trazos sobre la capa vectorial'); sync(); return; }
      if (e.target.closest('#vecNodesBtn')) { document.dispatchEvent(new CustomEvent('krea:vector-nodes-toggle')); return; }
      if (e.target.closest('#vecDoneBtn')) { try { K.finishMultiShape(); } catch (err) {} sync(); return; }
    });
    document.addEventListener('krea:tool', sync);
    document.addEventListener('krea:vectorstate', sync);
    window.addEventListener('resize', sync);
    window.__kreaSyncVectorBar = sync;
    setTimeout(sync, 60);
  }

  function init() {
    installIbisUI();
    // Lo esencial para pintar e iniciar se inicializa primero; los paneles pesados
    // (pinceles, color, ajustes, exportar, fondo) se reparten en trozos después del
    // primer frame para que los menús respondan antes al abrir la app en Android.
    initTheme();
    initGallery();
    initAnimSizeDialog();
    initNewDialog();
    initReferenceWindow();
    initStabilizerPanel();
    initShapePanel();
    initRulerPanel();
    initMenusAndBars();
    initVectorBar();
    initLayers();
    initLayersLayoutV2();
    initMisc();
    initHomeV2();
    K.hooks.onLayerImported = (layer) => { try { askSketchConversion(layer); } catch (e) {} };
    const deferred = [
      () => initBrushes(),
      () => { initSettings(); initSettingsLayoutV2(); },
      () => { initColorExtras(); initColorLayoutV2(); initColorWindowDrag(); try { if (window.KreaReskin) window.KreaReskin.resetColorWindow = resetColorWindow; } catch (e) {} },
      () => { initSaveDialog(); initBgAndTextureUI(); initSelectionBar(); initEditorLayoutV2(); }
    ];
    const runDeferred = () => {
      if (!deferred.length) return;
      const fn = deferred.shift();
      try { fn(); } catch (e) { console.warn('Krea init diferido:', e); }
      if (deferred.length) setTimeout(runDeferred, 26);
    };
    try { requestAnimationFrame(() => setTimeout(runDeferred, 16)); } catch (e) { setTimeout(runDeferred, 30); }
    // Aplicar ajustes guardados una vez que el lienzo inicial esté listo
    const apply = () => {
      try {
        applySettingsToState();
        document.querySelectorAll('#settingsDialog .settings-nav-btn').forEach((b, i) => b.classList.toggle('active', i === 0));
        if (U.viewState && settings.refWindow && !U.viewState.reference) { U.viewState.reference = true; U.applyViewSettings(); }
      } catch (e) { console.warn('Ajustes de Krea:', e); }
    };
    setTimeout(apply, 80);
    setTimeout(apply, 700);
    // Sincronizar la curva cuando se abre Ajustes desde KreaIO.openSettings
    document.addEventListener('click', (e) => { if (e.target.closest('#bmSettings')) setTimeout(() => { window.__kreaRedrawPressure && window.__kreaRedrawPressure(); }, 30); }, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})();
