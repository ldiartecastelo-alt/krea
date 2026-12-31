(() => {
  'use strict';
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) return;
  const $ = U.$;
  const clamp = K.clamp;

  // -------------------------------------------------------------------------
  // Catálogo propio de plumas especiales (sin recursos de ibis)
  // -------------------------------------------------------------------------
  const PENS = [
    { id: 'liquify', name: 'Licuar pluma', desc: 'Empuja, pellizca, expande, gira o restaura los píxeles de la capa activa.', defaults: { strength: 100, size: 365, mode: 'push' } },
    { id: 'lasso-fill', name: 'Relleno de lazo', desc: 'Rellena con el color actual el interior del lazo dibujado a mano alzada.', defaults: { strength: 100, size: 48, mode: 'push' } },
    { id: 'lasso-erase', name: 'Borrador de lazo', desc: 'Borra el interior del lazo dibujado a mano alzada.', defaults: { strength: 100, size: 48, mode: 'push' } },
    { id: 'clone-rel', name: 'Copiar lápiz (relativo)', desc: 'Clona desde una zona desplazada que acompaña al puntero.', defaults: { strength: 50, size: 80, mode: 'push' } },
    { id: 'clone-fixed', name: 'Copiar lápiz (fijo)', desc: 'Clona siempre desde el mismo punto de origen fijado al empezar.', defaults: { strength: 50, size: 80, mode: 'push' } },
    { id: 'clone-move', name: 'Copiar lápiz (mover)', desc: 'Desplaza el origen de copia con el trazo.', defaults: { strength: 50, size: 80, mode: 'push' } },
    { id: 'grad-parallel', name: 'Lápiz de gradación paralela', desc: 'Trazo con degradado del color actual a transparente a lo largo del recorrido.', defaults: { strength: 80, size: 64, mode: 'push' } },
    { id: 'grad-concentric', name: 'Lápiz de gradación concéntrica', desc: 'Trazo con degradado radial desde el punto inicial.', defaults: { strength: 80, size: 64, mode: 'push' } }
  ];
  const MODES = [
    ['push', 'Empujar'], ['pinch', 'Pellizcar'], ['bloat', 'Expandir'], ['swirl', 'Remolino'], ['restore', 'Restaurar']
  ];
  const SVG = {
    push: '<svg viewBox="0 0 24 24"><path d="M9 4a8 8 0 1 0 7 13.5A7 7 0 0 1 9 4Z" fill="currentColor"/></svg>',
    pinch: '<svg viewBox="0 0 24 24"><path d="M7 4h10l-5 8 5 8H7l5-8Z" fill="currentColor"/></svg>',
    bloat: '<svg viewBox="0 0 24 24"><path d="M12 3c2.6 2.6 2.6 4.6 0 6.6 2-2.6 4-2.6 6.6 0-2.6 2.6-4.6 2.6-6.6 0 2.6 2 2.6 4 0 6.6-2.6-2.6-2.6-4.6 0-6.6-2 2.6-4 2.6-6.6 0 2.6-2.6 4.6-2.6 6.6 0-2.6-2-2.6-4 0-6.6Z" fill="currentColor"/></svg>',
    swirl: '<svg viewBox="0 0 24 24"><path d="M4 9c3-3 6 3 9 0s6 3 7 1M4 14c3-3 6 3 9 0s6 3 7 1M5 19c2.5-2.5 5 2.3 7.5 0s4.8 2.3 6.5.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>',
    restore: '<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5 13 8l4.5 4.5-8.5 8.5H5.5Z" fill="currentColor" fill-opacity=".18"/><path d="m9.5 12 4.5 4.5M17.5 4v4M15.5 6h4"/></g></svg>'
  };

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('krea:special') || '{}') || {}; } catch (e) { saved = {}; }
  const params = {};
  PENS.forEach((p) => {
    const s = saved.params && saved.params[p.id] ? saved.params[p.id] : {};
    params[p.id] = {
      strength: clamp(Math.round(+s.strength || p.defaults.strength), 1, 100),
      size: clamp(Math.round(+s.size || p.defaults.size), 1, 600),
      mode: MODES.some(([m]) => m === s.mode) ? s.mode : p.defaults.mode
    };
  });
  const state = {
    active: false,
    penId: PENS.some((p) => p.id === saved.penId) ? saved.penId : 'liquify',
    sheetOpen: false
  };
  let op = null;
  let railOriginal = null;
  const dbg = { finish: null, up: null, down: null };

  const pen = () => PENS.find((p) => p.id === state.penId) || PENS[0];
  const cur = () => params[state.penId];
  const saveSpecial = () => { try { localStorage.setItem('krea:special', JSON.stringify({ penId: state.penId, params })); } catch (e) {} };

  // -------------------------------------------------------------------------
  // Interfaz: hoja de lista/detalle + barra compacta
  // -------------------------------------------------------------------------
  function buildUI() {
    const ws = K.el.workspace || document.getElementById('workspace');
    if (!ws || document.getElementById('specialSheet')) return;
    const typeButtons = MODES.map(([m, label]) => `<button type="button" data-liquify-mode="${m}" title="${label}" aria-label="${label}">${SVG[m]}</button>`).join('');
    const html = `
      <div id="specialSheet" class="special-sheet hidden" role="dialog" aria-label="Pluma especial">
        <div class="special-sheet-head">
          <button id="specialSheetBack" class="special-back-btn" type="button" title="Volver" aria-label="Volver"><svg><use href="#i-chevron-left"></use></svg><span>Pluma especial(8)</span></button>
          <button id="specialSheetClose" class="special-round-btn" type="button" title="Cerrar" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button>
        </div>
        <div class="special-sheet-body">
          <div class="special-preview-card">
            <canvas id="specialPreview" width="640" height="160"></canvas>
            <span id="specialPreviewName">Licuar pluma</span>
          </div>
          <div class="special-detail">
            <div class="special-field-head"><span>Fortaleza</span><output class="special-strength-val">100%</output></div>
            <div class="special-step-row">
              <button type="button" class="special-step" data-special-step="strength" data-delta="-5" aria-label="Reducir fortaleza">−</button>
              <input class="special-strength-range" type="range" min="1" max="100" step="1" value="100" aria-label="Fortaleza">
              <button type="button" class="special-step" data-special-step="strength" data-delta="5" aria-label="Aumentar fortaleza">+</button>
            </div>
            <button type="button" id="specialResetBtn" class="special-reset-btn">Restablecer</button>
            <div class="special-sub-block" id="specialTypeBlock">
              <div class="special-sub-label">Licuar tipo</div>
              <div class="special-type-seg large" role="group" aria-label="Licuar tipo">${typeButtons}</div>
            </div>
            <div class="special-sub-block" id="specialSizeBlock">
              <div class="special-field-head"><span>Grosor</span><output class="special-size-val">365.0px</output></div>
              <div class="special-step-row">
                <button type="button" class="special-step" data-special-step="size" data-delta="-8" aria-label="Reducir grosor">−</button>
                <input class="special-size-range" type="range" min="1" max="600" step="1" value="365" aria-label="Grosor">
                <button type="button" class="special-step" data-special-step="size" data-delta="8" aria-label="Aumentar grosor">+</button>
              </div>
            </div>
            <p class="special-desc" id="specialDesc"></p>
          </div>
          <div class="special-list" id="specialList"></div>
        </div>
      </div>
      <div id="specialBar" class="special-bar" hidden>
        <div class="special-bar-head">
          <span id="specialBarTitle">Licuar pluma</span>
          <button id="specialGearBtn" class="special-round-btn" type="button" title="Fortaleza" aria-label="Fortaleza"><svg><use href="#i-settings"></use></svg></button>
        </div>
        <div class="special-bar-row" id="specialTypeRow">
          <div class="special-type-seg" role="group" aria-label="Licuar tipo">${typeButtons}</div>
          <button id="specialOpenSheetBtn" class="special-round-btn" type="button" title="Abrir pluma especial" aria-label="Abrir pluma especial"><svg><use href="#i-sliders"></use></svg></button>
        </div>
        <div class="special-lasso-tabs hidden" id="specialLassoRow" role="tablist" aria-label="Lazo">
          <button type="button" data-lasso-pen="lasso-fill" role="tab"><svg><use href="#i-fill-shape"></use></svg><span>Relleno de lazo</span></button>
          <button type="button" data-lasso-pen="lasso-erase" role="tab"><svg><use href="#i-vector-eraser"></use></svg><span>Borrador de lazo</span></button>
        </div>
        <div class="special-size-block" id="specialSizeCompact">
          <div class="special-field-head"><span>Grosor</span><output class="special-size-val">365.0px</output></div>
          <div class="special-step-row">
            <button type="button" class="special-step" data-special-step="size" data-delta="-8" aria-label="Reducir grosor">−</button>
            <input class="special-size-range" type="range" min="1" max="600" step="1" value="365" aria-label="Grosor">
            <button type="button" class="special-step" data-special-step="size" data-delta="8" aria-label="Aumentar grosor">+</button>
          </div>
        </div>
        <div id="specialFortalezaPop" class="special-pop hidden">
          <div class="special-field-head"><span>Fortaleza</span><output class="special-strength-val">100%</output></div>
          <div class="special-step-row">
            <button type="button" class="special-step" data-special-step="strength" data-delta="-5" aria-label="Reducir fortaleza">−</button>
            <input class="special-strength-range" type="range" min="1" max="100" step="1" value="100" aria-label="Fortaleza">
            <button type="button" class="special-step" data-special-step="strength" data-delta="5" aria-label="Aumentar fortaleza">+</button>
          </div>
        </div>
      </div>`;
    ws.insertAdjacentHTML('beforeend', html);

    // Lista de 8 plumas
    const list = $('specialList');
    PENS.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'special-row';
      row.dataset.pen = p.id;
      row.innerHTML = `<button type="button" class="special-row-main"><canvas class="special-row-prev" width="132" height="46"></canvas><span class="special-row-name">${p.name}</span><span class="special-row-val"></span></button><button type="button" class="special-row-go" title="Usar ${p.name}" aria-label="Usar ${p.name}"><svg><use href="#i-chevron-right"></use></svg></button>`;
      list.appendChild(row);
      row.querySelector('.special-row-main').addEventListener('click', () => { selectPen(p.id); syncUI(); });
      row.querySelector('.special-row-go').addEventListener('click', () => { selectPen(p.id); syncUI(); activate(); closeSheet(); K.showToast('Pluma especial: ' + p.name); });
      drawPenPreview(row.querySelector('.special-row-prev'), p.id, 132, 46);
    });

    // Eventos de la hoja
    $('specialSheetBack')?.addEventListener('click', closeSheet);
    $('specialSheetClose')?.addEventListener('click', closeSheet);
    $('specialOpenSheetBtn')?.addEventListener('click', openSheet);
    $('specialGearBtn')?.addEventListener('click', (e) => { e.stopPropagation(); $('specialFortalezaPop')?.classList.toggle('hidden'); });
    $('specialResetBtn')?.addEventListener('click', () => {
      const p = pen();
      params[p.id] = { ...p.defaults };
      saveSpecial(); syncUI(); K.showToast('Ajustes restablecidos');
    });
    document.addEventListener('click', (e) => {
      const pop = $('specialFortalezaPop'); if (!pop || pop.classList.contains('hidden')) return;
      if (!e.target.closest('#specialFortalezaPop') && !e.target.closest('#specialGearBtn')) pop.classList.add('hidden');
    });
    // Controles duplicados (hoja y barra compacta)
    ws.addEventListener('input', (e) => {
      const t = e.target;
      if (t.classList.contains('special-strength-range')) { cur().strength = clamp(Math.round(+t.value || 50), 1, 100); saveSpecial(); syncUI(); }
      else if (t.classList.contains('special-size-range')) { cur().size = clamp(Math.round(+t.value || 48), 1, 600); saveSpecial(); syncUI(); }
    });
    ws.addEventListener('click', (e) => {
      const lassoBtn = e.target.closest('[data-lasso-pen]');
      if (lassoBtn) { selectPen(lassoBtn.dataset.lassoPen); syncUI(); K.showToast('Pluma especial: ' + pen().name); return; }
      const modeBtn = e.target.closest('[data-liquify-mode]');
      if (modeBtn) { cur().mode = modeBtn.dataset.liquifyMode; saveSpecial(); syncUI(); return; }
      const step = e.target.closest('[data-special-step]');
      if (step) {
        const kind = step.dataset.specialStep, delta = +step.dataset.delta || 0;
        if (kind === 'strength') cur().strength = clamp(cur().strength + delta, 1, 100);
        else if (kind === 'size') cur().size = clamp(cur().size + delta, 1, 600);
        saveSpecial(); syncUI();
      }
    });
    // Cambio de herramienta
    document.addEventListener('krea:tool', (e) => {
      const tool = e.detail && e.detail.tool;
      if (tool === 'special') activate();
      else if (state.active) deactivate();
    });
    // Botón Pluma especial del selector de herramientas
    $('paletteSpecialBtn')?.addEventListener('click', () => {
      try { K.closeToolPalette && K.closeToolPalette(); } catch (e) {}
      openSheet(true);
    });
    // Palo por si el usuario elige otra herramienta desde la barra/paleta
    document.querySelectorAll('#toolPalette [data-tool]').forEach((b) => b.addEventListener('click', () => { if (state.active) { /* krea:tool lo gestiona */ } }));
  }

  function selectPen(id) {
    if (!PENS.some((p) => p.id === id)) return;
    state.penId = id; saveSpecial();
  }

  function activate() {
    if (!state.active) {
      state.active = true;
      const ws = K.el.workspace || document.getElementById('workspace');
      if (ws) ws.classList.add('special-mode');
      const bar = $('specialBar'); if (bar) bar.hidden = false;
      const rail = $('railBrushBtn');
      if (rail && !railOriginal) {
        railOriginal = rail.innerHTML;
        rail.innerHTML = '<svg><use href="#i-spark"></use></svg>';
        rail.title = 'Pluma especial';
      }
    }
    syncUI();
    try { K.renderOverlay(); U.drawAux(); } catch (e) {}
  }

  function deactivate() {
    if (!state.active) return;
    state.active = false;
    closeSheet();
    const ws = K.el.workspace || document.getElementById('workspace');
    if (ws) ws.classList.remove('special-mode', 'special-sheet-open');
    const bar = $('specialBar'); if (bar) bar.hidden = true;
    const pop = $('specialFortalezaPop'); if (pop) pop.classList.add('hidden');
    const rail = $('railBrushBtn');
    if (rail && railOriginal) { rail.innerHTML = railOriginal; rail.title = 'Pincel'; railOriginal = null; }
    cancelOp();
    try { K.renderOverlay(); U.drawAux(); } catch (e) {}
  }

  function openSheet(fromPalette) {
    if (fromPalette && K.state.tool !== 'special') {
      try { K.setTool('special'); } catch (e) { activate(); }
    }
    activate();
    state.sheetOpen = true;
    const sheet = $('specialSheet'); if (sheet) sheet.classList.remove('hidden');
    const ws = K.el.workspace || document.getElementById('workspace');
    if (ws) ws.classList.add('special-sheet-open');
    const bar = $('specialBar'); if (bar) bar.hidden = true;
    syncUI();
  }

  function closeSheet() {
    state.sheetOpen = false;
    const sheet = $('specialSheet'); if (sheet) sheet.classList.add('hidden');
    const ws = K.el.workspace || document.getElementById('workspace');
    if (ws) ws.classList.remove('special-sheet-open');
    if (state.active) { const bar = $('specialBar'); if (bar) bar.hidden = false; }
    syncUI();
  }

  function syncUI() {
    const p = pen(), c = cur();
    const sheet = $('specialSheet');
    if (sheet) {
      const nm = $('specialPreviewName'); if (nm) nm.textContent = p.name;
      const desc = $('specialDesc'); if (desc) desc.textContent = p.desc;
      drawPenPreview($('specialPreview'), p.id, 640, 160);
      const tb = $('specialTypeBlock'); if (tb) tb.style.display = p.id === 'liquify' ? '' : 'none';
      const sb = $('specialSizeBlock'); if (sb) sb.style.display = (p.id === 'lasso-fill' || p.id === 'lasso-erase') ? 'none' : '';
      const rb = $('specialResetBtn'); if (rb) rb.style.display = p.id === 'liquify' ? '' : 'none';
    }
    const title = $('specialBarTitle'); if (title) title.textContent = p.name;
    const typeRow = $('specialTypeRow'); if (typeRow) typeRow.style.display = p.id === 'liquify' ? '' : 'none';
    const lassoRow = $('specialLassoRow'); const isLasso = p.id === 'lasso-fill' || p.id === 'lasso-erase';
    if (lassoRow) { lassoRow.classList.toggle('hidden', !isLasso); lassoRow.querySelectorAll('[data-lasso-pen]').forEach((b) => { const on = b.dataset.lassoPen === p.id; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }); }
    const bar = $('specialBar'); if (bar) bar.classList.toggle('lasso-mode', isLasso);
    const sizeCompact = $('specialSizeCompact'); if (sizeCompact) sizeCompact.style.display = (p.id === 'lasso-fill' || p.id === 'lasso-erase') ? 'none' : '';
    document.querySelectorAll('.special-strength-range').forEach((el) => { if (document.activeElement !== el) el.value = String(c.strength); });
    document.querySelectorAll('.special-size-range').forEach((el) => { if (document.activeElement !== el) el.value = String(c.size); });
    document.querySelectorAll('.special-strength-val').forEach((el) => { el.textContent = c.strength + '%'; });
    document.querySelectorAll('.special-size-val').forEach((el) => { el.textContent = c.size.toFixed(1) + 'px'; });
    document.querySelectorAll('[data-liquify-mode]').forEach((b) => b.classList.toggle('active', b.dataset.liquifyMode === c.mode));
    document.querySelectorAll('.special-row').forEach((row) => {
      const id = row.dataset.pen; const pp = params[id];
      row.classList.toggle('active', id === state.penId);
      const val = row.querySelector('.special-row-val');
      if (val) {
        const base = PENS.find((x) => x.id === id);
        if (id === 'liquify') val.textContent = String(pp.size);
        else if (id === 'lasso-fill' || id === 'lasso-erase') val.textContent = pp.strength + '%';
        else if (id.startsWith('clone')) val.textContent = String(pp.strength);
        else val.textContent = pp.strength + '%';
      }
    });
  }

  // -------------------------------------------------------------------------
  // Vistas previas propias (Canvas 2D)
  // -------------------------------------------------------------------------
  function drawPenPreview(cv, id, w, h) {
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fbfbfa'; ctx.fillRect(0, 0, w, h);
    const cy = h / 2;
    if (id === 'liquify') {
      const u = Math.max(1, w / 320);
      ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 1.1 * u; ctx.globalAlpha = 0.85;
      const cols = 16, rows = Math.max(3, Math.round(h / (24 * u)));
      for (let i = 0; i <= cols; i++) {
        const bx = (i / cols) * w;
        ctx.beginPath();
        for (let y = 0; y <= h; y += Math.max(2, 4 * u)) {
          const wave = Math.sin((y / h) * Math.PI * 2 + i * 0.55) * (h * 0.08) + Math.sin((y / h) * Math.PI + i * 0.2) * (h * 0.05);
          const x = bx + wave; if (y === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      for (let j = 0; j <= rows; j++) {
        const by = (j / rows) * h;
        ctx.beginPath();
        for (let x = 0; x <= w; x += Math.max(3, 6 * u)) {
          const wob = Math.sin((x / w) * Math.PI * 2.2 + j * 0.8) * (h * 0.08);
          const y = by + wob; if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (id === 'lasso-fill') {
      ctx.fillStyle = '#f4b3b3';
      ctx.beginPath(); ctx.moveTo(0, cy - h * 0.13);
      ctx.bezierCurveTo(w * 0.25, cy - h * 0.34, w * 0.42, cy + h * 0.28, w * 0.62, cy + h * 0.12);
      ctx.bezierCurveTo(w * 0.78, cy - h * 0.02, w * 0.9, cy - h * 0.12, w, cy - h * 0.02);
      ctx.lineTo(w, cy + h * 0.06); ctx.bezierCurveTo(w * 0.82, cy - h * 0.02, w * 0.72, cy + h * 0.12, w * 0.58, cy + h * 0.28);
      ctx.bezierCurveTo(w * 0.38, cy + h * 0.42, w * 0.22, cy - h * 0.14, 0, cy + h * 0.06); ctx.closePath(); ctx.fill();
    } else if (id === 'lasso-erase') {
      ctx.fillStyle = '#ef5b5b'; ctx.fillRect(0, Math.max(2, h * 0.12), w, h * 0.76);
      ctx.fillStyle = '#f8c7c7';
      ctx.beginPath(); ctx.moveTo(0, cy - h * 0.06);
      ctx.bezierCurveTo(w * 0.25, cy - h * 0.3, w * 0.42, cy + h * 0.24, w * 0.64, cy + h * 0.06);
      ctx.bezierCurveTo(w * 0.82, cy - h * 0.1, w * 0.92, cy - h * 0.14, w, cy - h * 0.04);
      ctx.lineTo(w, cy + h * 0.14); ctx.bezierCurveTo(w * 0.8, cy + h * 0.04, w * 0.7, cy + h * 0.22, w * 0.56, cy + h * 0.34);
      ctx.bezierCurveTo(w * 0.34, cy + h * 0.46, w * 0.2, cy - h * 0.12, 0, cy + h * 0.18); ctx.closePath(); ctx.fill();
      // estrella propia
      ctx.save(); ctx.translate(w * 0.9, cy); ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const r = (i % 2 ? 0.07 : 0.17) * h; const a = -Math.PI / 2 + i * Math.PI / 5; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    } else if (id.startsWith('clone')) {
      ctx.strokeStyle = '#ef5b5b'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let pass = 0; pass < 3; pass++) {
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = Math.max(2, h * 0.13) * (1 - pass * 0.18);
        ctx.beginPath();
        ctx.moveTo(w * 0.06, cy + h * 0.05);
        ctx.bezierCurveTo(w * 0.26, cy - h * 0.22, w * 0.44, cy + h * 0.24, w * 0.64, cy - h * 0.02);
        ctx.bezierCurveTo(w * 0.76, cy - h * 0.16, w * 0.86, cy + h * 0.04, w * 0.95, cy - h * 0.04);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (id === 'grad-parallel') {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(239,68,68,.95)'); g.addColorStop(0.55, 'rgba(244,114,130,.45)'); g.addColorStop(1, 'rgba(244,114,130,.05)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, Math.max(2, h * 0.14)); ctx.lineTo(w, Math.max(2, h * 0.14)); ctx.lineTo(w, h * 0.86); ctx.lineTo(0, h * 0.86); ctx.closePath(); ctx.fill();
    } else if (id === 'grad-concentric') {
      const cx = w * 0.42, base = h * 0.78;
      for (let i = 0; i < 6; i++) {
        const g = ctx.createRadialGradient(cx, base, 0, cx, base, w * 0.26);
        const a = 0.9 * (1 - i / 6);
        g.addColorStop(0, `rgba(239,68,68,${a.toFixed(2)})`); g.addColorStop(0.55, `rgba(248,160,160,${(a * 0.45).toFixed(2)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Motor de puntero
  // -------------------------------------------------------------------------
  const view = () => document.getElementById('viewCanvas');
  function ptFromEvent(e) {
    const doc = K.state.doc, cv = view(); if (!doc || !cv) return { x: 0, y: 0 };
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * doc.width, y: ((e.clientY - r.top) / Math.max(1, r.height)) * doc.height };
  }
  function activeLayerOk() {
    const layer = K.activeLayer && K.activeLayer();
    if (!layer) return null;
    if (!layer.visible) { K.showToast('La capa activa está oculta.'); return null; }
    if (layer.locked) { K.showToast('La capa está bloqueada.'); return null; }
    return layer;
  }
  function active() { return state.active && K.state.tool === 'special' && !!K.state.doc; }

  function onDown(e) {
    if (!active()) return false;
    if (e.pointerType === 'mouse' && e.button !== 0) return false;
    const layer = activeLayerOk(); if (!layer) return false;
    const doc = K.state.doc; const pt = ptFromEvent(e); const c = cur(); const p = pen();
    const before = K.copyCanvas(layer.canvas);
    if (p.id === 'liquify') {
      op = { type: 'liquify', pointerId: e.pointerId, layer, before, last: pt, dir: { x: 0, y: 0 }, queue: null, raf: 0, changed: false };
      applyLiquify(op, pt, { x: 0, y: 0 }, false);
    } else if (p.id === 'lasso-fill' || p.id === 'lasso-erase') {
      op = { type: 'lasso', mode: p.id === 'lasso-erase' ? 'erase' : 'fill', pointerId: e.pointerId, layer, before, points: [pt], previewRaf: 0, changed: false };
      try { K.renderOverlay(); U.drawAux(); } catch (err) {}
    } else if (p.id.startsWith('clone')) {
      const r = Math.max(4, c.size / 2);
      op = { type: 'clone', kind: p.id, pointerId: e.pointerId, layer, before, snap: before, anchor: pt, last: pt, offset: { dx: r * 1.5, dy: -r * 1.5 }, changed: false };
      cloneStamp(op, pt);
      try { K.renderComposite(); } catch (err) {}
    } else if (p.id.startsWith('grad')) {
      const temp = K.createCanvas(doc.width, doc.height);
      const tc = temp.getContext('2d');
      op = { type: 'grad', kind: p.id, pointerId: e.pointerId, layer, before, temp, tc, start: pt, last: pt, color: K.state.color || '#000000', changed: false };
      gradStamp(op, pt);
      try { K.renderComposite(); } catch (err) {}
    }
    return !!op;
  }

  function onMove(e) {
    if (!op || e.pointerId !== op.pointerId) return false;
    const pt = ptFromEvent(e);
    if (op.type === 'liquify') {
      const dx = pt.x - op.last.x, dy = pt.y - op.last.y;
      const dist = Math.hypot(dx, dy);
      const rad = Math.max(3, cur().size / 2);
      if (dist >= Math.max(1.5, rad * 0.1)) {
        op.last = pt; op.queue = { pt, dir: { x: dx, y: dy } };
        if (!op.raf) {
          op.raf = requestAnimationFrame(() => {
            if (!op || op.type !== 'liquify') return;
            op.raf = 0; const q = op.queue; op.queue = null;
            if (q) { applyLiquify(op, q.pt, q.dir, true); try { K.renderComposite(); } catch (err) {} }
          });
        }
      }
    } else if (op.type === 'lasso') {
      const last = op.points[op.points.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.6) {
        op.points.push(pt);
        scheduleLassoPreview(op);
        try { K.renderOverlay(); U.drawAux(); } catch (err) {}
      }
    } else if (op.type === 'clone') {
      const r = Math.max(4, cur().size / 2);
      const d = Math.hypot(pt.x - op.last.x, pt.y - op.last.y);
      const step = Math.max(1.5, r * 0.35);
      const n = Math.max(1, Math.ceil(d / step));
      const from = op.last;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        cloneStamp(op, { x: from.x + (pt.x - from.x) * t, y: from.y + (pt.y - from.y) * t });
      }
      op.last = pt;
      try { K.renderComposite(); } catch (err) {}
    } else if (op.type === 'grad') {
      const r = Math.max(3, cur().size / 2);
      const d = Math.hypot(pt.x - op.last.x, pt.y - op.last.y);
      const step = Math.max(1.5, r * 0.3);
      const n = Math.max(1, Math.ceil(d / step));
      const from = op.last;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        gradStamp(op, { x: from.x + (pt.x - from.x) * t, y: from.y + (pt.y - from.y) * t });
      }
      op.last = pt;
      try { K.renderComposite(); } catch (err) {}
    }
    return true;
  }

  function onUp(e) {
    if (!op || e.pointerId !== op.pointerId) return false;
    const o = op;
    dbg.up = { type: o.type, pid: e.pointerId };
    if (o.type === 'liquify') {
      if (o.raf) { cancelAnimationFrame(o.raf); o.raf = 0; }
      if (o.queue) { const q = o.queue; o.queue = null; applyLiquify(o, q.pt, q.dir, true); }
      if (o.changed) commitLayer(o);
      else { try { K.renderComposite(); } catch (err) {} }
    } else if (o.type === 'lasso') {
      finishLasso(o);
    } else if (o.type === 'clone') {
      if (o.changed) commitLayer(o); else { try { K.renderComposite(); } catch (err) {} }
    } else if (o.type === 'grad') {
      finishGrad(o);
    }
    op = null;
    try { view()?.releasePointerCapture(e.pointerId); } catch (err) {}
    return true;
  }

  function onCancel(e) {
    if (!op || e.pointerId !== op.pointerId) return false;
    const o = op;
    dbg.up = { type: o.type, pid: e.pointerId };
    if (o.type === 'liquify') { if (o.raf) cancelAnimationFrame(o.raf); }
    if (o.type === 'lasso') {
      if (o.previewRaf) { cancelAnimationFrame(o.previewRaf); o.previewRaf = 0; }
      op = null;
      try { restoreOpLayer(o); K.renderComposite(); } catch (err) {}
      try { view()?.releasePointerCapture(e.pointerId); } catch (err) {}
      try { K.renderOverlay(); U.drawAux(); } catch (err) {}
      return true;
    }
    op = null;
    if (o.changed) commitLayer(o);
    else { try { K.renderComposite(); } catch (err) {} }
    try { view()?.releasePointerCapture(e.pointerId); } catch (err) {}
    try { K.renderOverlay(); U.drawAux(); } catch (err) {}
    return true;
  }

  function cancelOp() {
    if (!op) return;
    if (op.raf) cancelAnimationFrame(op.raf);
    if (op.previewRaf) cancelAnimationFrame(op.previewRaf);
    const o = op; op = null;
    if (o.changed && o.before) {
      const l = o.layer; l.ctx.save(); l.ctx.setTransform(1, 0, 0, 1, 0, 0); l.ctx.globalCompositeOperation = 'source-over'; l.ctx.globalAlpha = 1; l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height); l.ctx.drawImage(o.before, 0, 0); l.ctx.restore();
      try { K.renderComposite(); } catch (err) {}
    }
    try { K.renderOverlay(); U.drawAux(); } catch (err) {}
  }

  function commitLayer(o) {
    const doc = K.state.doc; if (!doc || !o.layer || !o.before) return;
    try { K.pushPixelHistory(o.layer, o.before, 0, 0, doc.width, doc.height); } catch (e) {}
    try { K.updateLayerThumbnails && K.updateLayerThumbnails(); } catch (e) {}
    try { K.renderComposite(); } catch (e) {}
    try { K.markDirty && K.markDirty(); } catch (e) {}
    try { K.renderOverlay(); U.drawAux(); } catch (e) {}
  }

  // -------------------------------------------------------------------------
  // Licuar pluma: desplazamiento local de píxeles con muestreo bilineal
  // -------------------------------------------------------------------------
  function applyLiquify(o, pt, dir, commitPreview) {
    const doc = K.state.doc; if (!doc) return;
    const c = cur();
    const strength = clamp(c.strength, 1, 100) / 100;
    const r = Math.max(3, c.size / 2);
    const w = o.layer.canvas.width, h = o.layer.canvas.height;
    const cx = pt.x, cy = pt.y;
    const x0 = Math.max(0, Math.floor(cx - r)), y0 = Math.max(0, Math.floor(cy - r));
    const x1 = Math.min(w, Math.ceil(cx + r)), y1 = Math.min(h, Math.ceil(cy + r));
    const bw = x1 - x0, bh = y1 - y0;
    if (bw <= 1 || bh <= 1) return;
    const ctx = o.layer.ctx;
    const region = ctx.getImageData(x0, y0, bw, bh);
    const src = new Uint8ClampedArray(region.data);
    const out = ctx.createImageData(bw, bh);
    const dst = out.data;
    dst.set(src);
    const mode = c.mode || 'push';
    let beforeData = null;
    if (mode === 'restore') {
      if (!o.beforeData) {
        try { o.beforeData = o.before.getContext('2d').getImageData(0, 0, w, h); } catch (e) { o.beforeData = null; }
      }
      beforeData = o.beforeData;
    }
    const sample = (arr, W, H, sx, sy, outArr, oi) => {
      if (sx < 0) sx = 0; else if (sx > W - 1) sx = W - 1;
      if (sy < 0) sy = 0; else if (sy > H - 1) sy = H - 1;
      const ix = Math.floor(sx), iy = Math.floor(sy);
      const fx = sx - ix, fy = sy - iy;
      const ix1 = Math.min(W - 1, ix + 1), iy1 = Math.min(H - 1, iy + 1);
      const i00 = (iy * W + ix) * 4, i10 = (iy * W + ix1) * 4, i01 = (iy1 * W + ix) * 4, i11 = (iy1 * W + ix1) * 4;
      for (let k = 0; k < 4; k++) {
        const a = arr[i00 + k] + (arr[i10 + k] - arr[i00 + k]) * fx;
        const b = arr[i01 + k] + (arr[i11 + k] - arr[i01 + k]) * fx;
        outArr[oi + k] = a + (b - a) * fy;
      }
    };
    const ang = mode === 'swirl' ? 0.5 * strength : 0;
    const baseK = mode === 'pinch' ? 0.5 * strength : mode === 'bloat' ? 0.38 * strength : 0;
    const pushScale = 0.7 * strength;
    for (let y = 0; y < bh; y++) {
      const gy = y0 + y;
      for (let x = 0; x < bw; x++) {
        const gx = x0 + x;
        const dx = gx + 0.5 - cx, dy = gy + 0.5 - cy;
        const d = Math.hypot(dx, dy);
        if (d > r) continue;
        const t = 1 - d / r;
        const fall = t * t * (3 - 2 * t);
        if (fall <= 0.001) continue;
        const oi = (y * bw + x) * 4;
        if (mode === 'restore') {
          if (!beforeData) continue;
          const bi = (gy * w + gx) * 4;
          dst[oi] = src[oi] + (beforeData.data[bi] - src[oi]) * fall;
          dst[oi + 1] = src[oi + 1] + (beforeData.data[bi + 1] - src[oi + 1]) * fall;
          dst[oi + 2] = src[oi + 2] + (beforeData.data[bi + 2] - src[oi + 2]) * fall;
          dst[oi + 3] = src[oi + 3] + (beforeData.data[bi + 3] - src[oi + 3]) * fall;
          continue;
        }
        let sx = x, sy = y;
        if (mode === 'push') {
          sx = x - dir.x * fall * pushScale; sy = y - dir.y * fall * pushScale;
          if (Math.abs(dir.x) + Math.abs(dir.y) < 0.01) continue;
        } else if (mode === 'pinch' || mode === 'bloat') {
          const factor = mode === 'pinch' ? 1 + fall * baseK : 1 - fall * baseK;
          sx = x + dx * (factor - 1); sy = y + dy * (factor - 1);
        } else if (mode === 'swirl') {
          const a = fall * ang * (dx * dir.x + dy * dir.y >= 0 ? 1 : 0.45);
          const ca = Math.cos(a), sa = Math.sin(a);
          const rx = dx * ca - dy * sa, ry = dx * sa + dy * ca;
          sx = rx + cx - 0.5 - x0; sy = ry + cy - 0.5 - y0;
        }
        sample(src, bw, bh, sx, sy, dst, oi);
      }
    }
    ctx.putImageData(out, x0, y0);
    o.changed = true;
    if (commitPreview !== false) o.commitPreview = true;
  }

  // -------------------------------------------------------------------------
  // Lazo: relleno / borrador
  // -------------------------------------------------------------------------
  function restoreOpLayer(o) {
    if (!o || !o.layer || !o.before) return;
    const ctx = o.layer.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, o.layer.canvas.width, o.layer.canvas.height);
    ctx.drawImage(o.before, 0, 0);
    ctx.restore();
  }
  let lassoTempPath = null;
  function paintLassoPolygon(o) {
    if (!o || !o.layer) return false;
    const pts = o.points;
    if (!pts || pts.length < 3) return false;
    const ctx = o.layer.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (o.mode === 'erase') { ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1; ctx.fillStyle = '#000000'; }
    else { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = clamp(cur().strength / 100, 0.05, 1); ctx.fillStyle = K.state.color || '#000000'; }
    ctx.fill();
    ctx.restore();
    return true;
  }
  // Relleno / borrador de lazo EN TIEMPO REAL: mientras se arrastra, se reconstruye
  // el polígono sobre la capa (desde la instantánea previa) una vez por frame.
  function scheduleLassoPreview(o) {
    if (!o || o.type !== 'lasso' || o.previewRaf) return;
    o.previewRaf = requestAnimationFrame(() => {
      o.previewRaf = 0;
      if (op !== o || !o.layer) return;
      try {
        restoreOpLayer(o);
        o.changed = paintLassoPolygon(o);
        K.renderComposite();
      } catch (e) {}
    });
  }
  function finishLasso(o) {
    const doc = K.state.doc, layer = o.layer; if (!layer) { op = null; return; }
    if (o.previewRaf) { cancelAnimationFrame(o.previewRaf); o.previewRaf = 0; }
    const pts = o.points;
    dbg.finish = { type: o.mode, pts: pts.length, color: K.state.color, strength: cur().strength };
    try { restoreOpLayer(o); } catch (e) {}
    if (pts.length >= 3) {
      try { paintLassoPolygon(o); o.changed = true; } catch (e) {}
    } else o.changed = false;
    try { K.renderOverlay(); U.drawAux(); } catch (e) {}
    if (o.changed) commitLayer(o); else { try { K.renderComposite(); } catch (e) {} }
  }

  // -------------------------------------------------------------------------
  // Copiar lápiz (clonado)
  // -------------------------------------------------------------------------
  function cloneStamp(o, pt) {
    const c = cur();
    const r = Math.max(3, c.size / 2);
    const snapshot = o.snap, layer = o.layer, ctx = layer.ctx;
    if (!snapshot) return;
    let sx, sy;
    if (o.kind === 'clone-fixed') { sx = o.anchor.x + o.offset.dx; sy = o.anchor.y + o.offset.dy; }
    else if (o.kind === 'clone-move') {
      sx = o.anchor.x + o.offset.dx + (pt.x - o.anchor.x) * 0.55;
      sy = o.anchor.y + o.offset.dy + (pt.y - o.anchor.y) * 0.55;
    } else { sx = pt.x + o.offset.dx; sy = pt.y + o.offset.dy; }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = Math.max(0.08, Math.min(1, c.strength / 100));
    ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(snapshot, sx - r, sy - r, r * 2, r * 2, pt.x - r, pt.y - r, r * 2, r * 2);
    ctx.restore();
    o.changed = true;
  }

  // -------------------------------------------------------------------------
  // Lápiz de gradación paralela / concéntrica
  // -------------------------------------------------------------------------
  function gradStamp(o, pt) {
    const c = cur();
    const r = Math.max(3, c.size / 2);
    const stamp = (ctx) => {
      ctx.save();
      ctx.fillStyle = o.color; ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(pt.x, pt.y, r * 0.65, pt.x, pt.y, r);
      g.addColorStop(0, o.color); g.addColorStop(1, 'rgba(0,0,0,0)');
      // Círculo nítido con borde suave para que el degradado final no muestre escalones
      ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 0.82, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    stamp(o.tc);
    stamp(o.layer.ctx);
    o.changed = true;
  }

  function finishGrad(o) {
    const doc = K.state.doc; if (!doc || !o.layer) { op = null; return; }
    const layer = o.layer; const ctx = layer.ctx;
    const c = cur();
    const strength = clamp(c.strength, 1, 100) / 100;
    const r = Math.max(3, c.size / 2);
    const tc = o.tc;
    tc.save();
    tc.globalCompositeOperation = 'destination-in';
    tc.fillStyle = 'rgba(0,0,0,1)';
    if (o.kind === 'grad-concentric') {
      let maxD = Math.hypot(o.last.x - o.start.x, o.last.y - o.start.y) + r;
      maxD = Math.max(maxD, r * 2.2);
      const g = tc.createRadialGradient(o.start.x, o.start.y, 0, o.start.x, o.start.y, maxD);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      tc.fillStyle = g; tc.fillRect(0, 0, doc.width, doc.height);
    } else {
      const g = tc.createLinearGradient(o.start.x, o.start.y, o.last.x, o.last.y);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      tc.fillStyle = g; tc.fillRect(0, 0, doc.width, doc.height);
    }
    tc.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, doc.width, doc.height);
    ctx.drawImage(o.before, 0, 0);
    ctx.globalAlpha = Math.max(0.1, strength);
    ctx.drawImage(o.temp, 0, 0);
    ctx.restore();
    o.changed = true;
    commitLayer(o);
  }

  // Superposición del lazo en edición
  function draw() {
    if (!op || op.type !== 'lasso') return;
    const overlay = K.el.overlay; if (!overlay) return;
    const ctx = overlay.getContext('2d');
    const pts = op.points; if (pts.length < 2) return;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    const lw = Math.max(1.5, (K.state.doc ? K.state.doc.width : 1000) / 480);
    // El relleno/borrado real ya se ve en vivo sobre la capa; aquí solo el contorno guía.
    ctx.lineWidth = lw; ctx.setLineDash([lw * 4, lw * 3]);
    ctx.strokeStyle = op.mode === 'erase' ? '#f87171' : 'rgba(255,255,255,.95)';
    ctx.stroke();
    ctx.restore();
  }

  function hexToRgba(hex, a) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return `rgba(0,0,0,${a})`;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  function init() {
    buildUI();
    syncUI();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

  window.KreaSpecial = { active, onDown, onMove, onUp, onCancel, draw, openSheet, closeSheet, activate, deactivate, get penId() { return state.penId; }, get params() { return cur(); }, _setParamsForTest: (id, p) => { if (params[id]) { Object.assign(params[id], p); syncUI(); } }, _debug: () => ({ hasOp: !!op, type: op && op.type, pid: op && op.pointerId, active: state.active, tool: K.state.tool, pen: state.penId, points: op && op.points ? op.points.length : 0, dbg }) };
})();
