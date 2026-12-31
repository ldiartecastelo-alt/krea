(() => {
  'use strict';
  // =========================================================================
  // Herramientas de paridad ibisPaint: Configuración de cuadrícula y de
  // manuscrito de manga (hojas con ✓), panel Estabilizador, barras de
  // Relleno / Varita mágica con hojas de ajustes, y Atajos de tableta y PC.
  // =========================================================================
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) return;
  const $ = U.$;
  const clamp = K.clamp;
  const LS = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const toast = (m) => K.showToast(m);
  const ws = () => K.el.workspace || document.getElementById('workspace');

  // =========================================================================
  // 1) Configuración de cuadrícula
  // =========================================================================
  function ensureGridDialog() {
    if ($('gridConfigDialog')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="gridConfigDialog" class="dialog parity-sheet gc-dialog">
        <div class="ps-head"><h2>Configuración de cuadrícula</h2><button class="ps-ok" type="button" data-close="gridConfigDialog" aria-label="Listo"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body">
          <div class="ps-card">
            <div class="ps-row"><span>Mostrar cuadrícula</span><label class="ps-toggle"><input id="gcShow" type="checkbox"><i></i></label></div>
            <div class="lp-slider-head"><span>Intervalo de cuadrícula 1</span><output id="gcInt1Val">16px</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-gc-step="gcInt1" data-delta="-1">−</button><input id="gcInt1" type="range" min="4" max="256" step="1" value="16" aria-label="Intervalo de cuadrícula 1"><button type="button" class="lp-step" data-gc-step="gcInt1" data-delta="1">+</button></div>
            <div class="lp-slider-head"><span>Intervalo de cuadrícula 2</span><output id="gcInt2Val">2</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-gc-step="gcInt2" data-delta="-1">−</button><input id="gcInt2" type="range" min="1" max="10" step="1" value="2" aria-label="Intervalo de cuadrícula 2"><button type="button" class="lp-step" data-gc-step="gcInt2" data-delta="1">+</button></div>
            <div class="ps-row"><span>Color de cuadrícula 1</span><label class="ps-swatch" id="gcColor1Sw"><input id="gcColor1" type="color" value="#1f2328" aria-label="Color de cuadrícula 1"></label></div>
            <div class="ps-row"><span>Color de cuadrícula 2</span><label class="ps-swatch" id="gcColor2Sw"><input id="gcColor2" type="color" value="#1f2328" aria-label="Color de cuadrícula 2"></label></div>
            <div class="lp-slider-head"><span>Posición X</span><output id="gcPosXVal">0px</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-gc-step="gcPosX" data-delta="-4">−</button><input id="gcPosX" type="range" min="-256" max="256" step="1" value="0" aria-label="Posición X"><button type="button" class="lp-step" data-gc-step="gcPosX" data-delta="4">+</button></div>
            <div class="lp-slider-head"><span>Posición Y</span><output id="gcPosYVal">0px</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-gc-step="gcPosY" data-delta="-4">−</button><input id="gcPosY" type="range" min="-256" max="256" step="1" value="0" aria-label="Posición Y"><button type="button" class="lp-step" data-gc-step="gcPosY" data-delta="4">+</button></div>
          </div>
          <button type="button" class="ps-pill" id="gcReset">Restablecer</button>
        </div>
      </dialog>`);
    const vs = () => U.viewState;
    const apply = () => { try { U.applyViewSettings(); U.saveView && U.saveView(); } catch (e) {} };
    const sync = () => {
      const v = vs(); if (!v) return;
      $('gcShow').checked = !!v.grid;
      const set = (id, val, txt) => { const el = $(id); if (el && document.activeElement !== el) el.value = String(val); };
      set('gcInt1', clamp(+v.gridSize || 16, 4, 256)); $('gcInt1Val').textContent = clamp(+v.gridSize || 16, 4, 256) + 'px';
      set('gcInt2', clamp(+v.gridSub || 2, 1, 10)); $('gcInt2Val').textContent = String(clamp(+v.gridSub || 2, 1, 10));
      set('gcPosX', +v.gridPosX || 0); $('gcPosXVal').textContent = (+v.gridPosX || 0) + 'px';
      set('gcPosY', +v.gridPosY || 0); $('gcPosYVal').textContent = (+v.gridPosY || 0) + 'px';
      const c1 = v.gridColor || '#1f2328', c2 = v.gridColor2 || c1;
      $('gcColor1').value = /^#[0-9a-f]{6}$/i.test(c1) ? c1 : '#1f2328'; $('gcColor1Sw').style.background = c1;
      $('gcColor2').value = /^#[0-9a-f]{6}$/i.test(c2) ? c2 : '#1f2328'; $('gcColor2Sw').style.background = c2;
    };
    $('gridConfigDialog').addEventListener('click', (e) => {
      const st = e.target.closest('[data-gc-step]'); if (!st) return;
      const inp = $(st.dataset.gcStep); if (!inp) return;
      inp.value = String(clamp((+inp.value || 0) + (+st.dataset.delta || 0), +inp.min, +inp.max));
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    $('gridConfigDialog').addEventListener('input', (e) => {
      const t = e.target; const v = vs(); if (!v) return; const id = t.id;
      if (id === 'gcInt1') { v.gridSize = clamp(+t.value || 16, 4, 256); $('gcInt1Val').textContent = v.gridSize + 'px'; }
      else if (id === 'gcInt2') { v.gridSub = clamp(+t.value || 2, 1, 10); $('gcInt2Val').textContent = String(v.gridSub); }
      else if (id === 'gcPosX') { v.gridPosX = clamp(+t.value || 0, -256, 256); $('gcPosXVal').textContent = v.gridPosX + 'px'; }
      else if (id === 'gcPosY') { v.gridPosY = clamp(+t.value || 0, -256, 256); $('gcPosYVal').textContent = v.gridPosY + 'px'; }
      else if (id === 'gcColor1') { v.gridColor = t.value; $('gcColor1Sw').style.background = t.value; }
      else if (id === 'gcColor2') { v.gridColor2 = t.value; $('gcColor2Sw').style.background = t.value; }
      else if (id === 'gcShow') { v.grid = t.checked; if (t.checked) v.grid = true; }
      apply();
    });
    $('gcShow').addEventListener('change', (e) => { const v = vs(); if (!v) return; v.grid = e.target.checked; apply(); });
    $('gcReset').addEventListener('click', () => {
      const v = vs(); if (!v) return;
      Object.assign(v, { gridSize: 16, gridSub: 2, gridPosX: 0, gridPosY: 0, gridColor: '#1f2328', gridColor2: '#1f2328' });
      sync(); apply();
    });
    window.__kreaSyncGrid = sync;
  }
  function openGridConfig() {
    ensureGridDialog(); window.__kreaSyncGrid && window.__kreaSyncGrid();
    const d = $('gridConfigDialog'); if (d && !d.open) d.showModal();
  }

  // =========================================================================
  // 2) Configuración del manuscrito de manga
  // =========================================================================
  const MANGA_DEFAULTS = { colorMode: 'color', custom: false, unit: 'mm', width: 46.45, height: 46.45, bleed: 3, innerW: 32.35, innerH: 32.35, innerX: 0, innerY: 0, dpi: 350, frameColor: '#3b2fc9' };
  function mangaCfg() {
    const cur = K.state.mangaSettings || {};
    const cfg = Object.assign({}, MANGA_DEFAULTS, cur);
    if (cfg.colorMode == null) cfg.colorMode = 'color';
    return cfg;
  }
  function ensureMangaDialog() {
    if ($('mangaConfigDialog')) { const old = $('mangaConfigDialog'); if (old.dataset.v2 === '1') return; old.remove(); }
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="mangaConfigDialog" class="dialog parity-sheet manga-dialog" data-v2="1">
        <div class="ps-head"><h2>Configuración del manuscrito de manga</h2><button class="ps-x" id="mangaCancelBtn" type="button" aria-label="Cancelar"><svg><use href="#i-close"></use></svg></button><button class="ps-ok" id="mangaOkBtn" type="button" aria-label="Aplicar"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body manga-body">
          <div class="manga-row"><span>Modo de color</span><select id="mangaColorMode" aria-label="Modo de color"><option value="color">Color</option><option value="gray">Escala de grises</option><option value="bw">Blanco y negro</option></select></div>
          <div class="manga-row"><span>Manuscrito de manga</span><label class="ps-toggle"><input id="mangaEnable" type="checkbox"><i></i></label></div>
          <div class="manga-preview-wrap"><canvas id="mangaPreview" width="520" height="320"></canvas></div>
          <div class="ps-card manga-card">
            <div class="manga-row"><span>Personalizado</span><label class="ps-toggle"><input id="mangaCustom" type="checkbox"><i></i></label></div>
            <div class="manga-row manga-unit-row"><span>Unidad</span><div class="ps-seg" id="mangaUnitSeg" role="group" aria-label="Unidad"><button type="button" data-unit="mm">mm</button><button type="button" data-unit="inch">inch</button></div></div>
            <div class="manga-numfield" data-mf="width"><div class="manga-num-head"><span id="mangaWidthLabel">Anchura final (mm)</span><input id="mangaWidth" type="number" step="0.01" min="5" max="2000" value="46.45" aria-label="Anchura final"></div><div class="lp-step-row"><button type="button" class="lp-step" data-manga-step="mangaWidth" data-delta="-1">−</button><input id="mangaWidthR" type="range" min="5" max="400" step="0.05" value="46.45" aria-label="Anchura final"><button type="button" class="lp-step" data-manga-step="mangaWidth" data-delta="1">+</button></div></div>
            <div class="manga-numfield" data-mf="height"><div class="manga-num-head"><span id="mangaHeightLabel">Altura final (mm)</span><input id="mangaHeight" type="number" step="0.01" min="5" max="2000" value="46.45" aria-label="Altura final"></div><div class="lp-step-row"><button type="button" class="lp-step" data-manga-step="mangaHeight" data-delta="-1">−</button><input id="mangaHeightR" type="range" min="5" max="400" step="0.05" value="46.45" aria-label="Altura final"><button type="button" class="lp-step" data-manga-step="mangaHeight" data-delta="1">+</button></div></div>
            <div class="manga-numfield" data-mf="bleed"><div class="manga-num-head"><span id="mangaBleedLabel">Anchura de sangrado (mm)</span><input id="mangaBleed" type="number" step="0.01" min="0" max="60" value="3" aria-label="Anchura de sangrado"></div><div class="lp-step-row"><button type="button" class="lp-step" data-manga-step="mangaBleed" data-delta="-1">−</button><input id="mangaBleedR" type="range" min="0" max="30" step="0.1" value="3" aria-label="Anchura de sangrado"><button type="button" class="lp-step" data-manga-step="mangaBleed" data-delta="1">+</button></div></div>
            <div class="manga-numfield" data-mf="innerW"><div class="manga-num-head"><span id="mangaInnerWLabel">Anchura del marco interior (mm)</span><input id="mangaInnerW" type="number" step="0.01" min="0" max="2000" value="32.35" aria-label="Anchura del marco interior"></div><div class="lp-step-row"><button type="button" class="lp-step" data-manga-step="mangaInnerW" data-delta="-1">−</button><input id="mangaInnerWR" type="range" min="0" max="400" step="0.05" value="32.35" aria-label="Anchura del marco interior"><button type="button" class="lp-step" data-manga-step="mangaInnerW" data-delta="1">+</button></div></div>
            <div class="manga-numfield" data-mf="innerH"><div class="manga-num-head"><span id="mangaInnerHLabel">Altura del marco interior (mm)</span><input id="mangaInnerH" type="number" step="0.01" min="0" max="2000" value="32.35" aria-label="Altura del marco interior"></div><div class="lp-step-row"><button type="button" class="lp-step" data-manga-step="mangaInnerH" data-delta="-1">−</button><input id="mangaInnerHR" type="range" min="0" max="400" step="0.05" value="32.35" aria-label="Altura del marco interior"><button type="button" class="lp-step" data-manga-step="mangaInnerH" data-delta="1">+</button></div></div>
            <div class="manga-numfield manga-dim" data-mf="innerX"><div class="manga-num-head"><span id="mangaOffXLabel">Desplazamiento del marco interior X (mm)</span><input id="mangaOffX" type="number" step="0.01" min="-500" max="500" value="0" aria-label="Desplazamiento X"></div><div class="lp-step-row"><button type="button" class="lp-step" data-manga-step="mangaOffX" data-delta="-1">−</button><input id="mangaOffXR" type="range" min="-100" max="100" step="0.05" value="0" aria-label="Desplazamiento X"><button type="button" class="lp-step" data-manga-step="mangaOffX" data-delta="1">+</button></div></div>
            <div class="manga-numfield manga-dim" data-mf="innerY"><div class="manga-num-head"><span id="mangaOffYLabel">Desplazamiento del marco interior Y (mm)</span><input id="mangaOffY" type="number" step="0.01" min="-500" max="500" value="0" aria-label="Desplazamiento Y"></div><div class="lp-step-row"><button type="button" class="lp-step" data-manga-step="mangaOffY" data-delta="-1">−</button><input id="mangaOffYR" type="range" min="-100" max="100" step="0.05" value="0" aria-label="Desplazamiento Y"><button type="button" class="lp-step" data-manga-step="mangaOffY" data-delta="1">+</button></div></div>
            <div class="manga-info-row"><span>Resolución</span><b id="mangaDpiInfo">350dpi</b></div>
            <div class="manga-info-row"><span>Tamaño del manuscrito</span><b id="mangaSizeInfo">46.45 x 46.45 (mm)</b></div>
            <div class="manga-row"><span>Color</span><label class="ps-swatch manga-color-sw" id="mangaColorSw"><input id="mangaFrameColor" type="color" value="#3b2fc9" aria-label="Color del manuscrito"></label></div>
          </div>
        </div>
      </dialog>`);
    const dlg = $('mangaConfigDialog');
    let draft = null;
    const unitFactor = () => (draft.unit === 'inch' ? 1 / 25.4 : 1);
    const fmt = (v) => (draft.unit === 'inch' ? (v / 25.4).toFixed(2) : (+v).toFixed(2));
    const fields = ['width', 'height', 'bleed', 'innerW', 'innerH', 'innerX', 'innerY'];
    const ids = { width: 'mangaWidth', height: 'mangaHeight', bleed: 'mangaBleed', innerW: 'mangaInnerW', innerH: 'mangaInnerH', innerX: 'mangaOffX', innerY: 'mangaOffY' };
    const labelsEs = { width: 'Anchura final', height: 'Altura final', bleed: 'Anchura de sangrado', innerW: 'Anchura del marco interior', innerH: 'Altura del marco interior', innerX: 'Desplazamiento del marco interior X', innerY: 'Desplazamiento del marco interior Y' };
    const drawPreview = () => {
      const cv = $('mangaPreview'); if (!cv) return; const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#f1f2f4'; ctx.fillRect(0, 0, W, H);
      const padv = 22;
      const maxW = W - padv * 2, maxH = H - padv * 2;
      const sc = Math.min(maxW / Math.max(1, draft.width), maxH / Math.max(1, draft.height));
      const pw = draft.width * sc, ph = draft.height * sc; const px = (W - pw) / 2, py = (H - ph) / 2;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = draft.colorMode === 'color' ? (draft.frameColor || '#3b2fc9') : '#2a2d31'; ctx.lineWidth = 1.4;
      // marco exterior (sangrado) y página
      const b = Math.min(draft.bleed, Math.min(draft.width, draft.height) / 2);
      ctx.strokeRect(px + b * sc, py + b * sc, Math.max(1, pw - 2 * b * sc), Math.max(1, ph - 2 * b * sc));
      // marco interior
      const iw = Math.min(draft.innerW, Math.max(0, draft.width - 2 * b)) * sc, ih = Math.min(draft.innerH, Math.max(0, draft.height - 2 * b)) * sc;
      const ix = px + (pw - iw) / 2 + draft.innerX * sc, iy = py + (ph - ih) / 2 + draft.innerY * sc;
      ctx.strokeStyle = '#8f9399'; ctx.lineWidth = 1;
      ctx.strokeRect(ix, iy, Math.max(1, iw), Math.max(1, ih));
      ctx.strokeStyle = 'rgba(60,64,70,.35)';
      ctx.strokeRect(px, py, pw, ph);
    };
    const sync = () => {
      draft = mangaCfg();
      draft.custom = !!draft.custom; draft.colorMode = draft.colorMode || 'color';
      $('mangaColorMode').value = draft.colorMode;
      $('mangaEnable').checked = !!K.state.mangaEnabled;
      $('mangaCustom').checked = !!draft.custom;
      dlg.querySelectorAll('#mangaUnitSeg [data-unit]').forEach((b) => b.classList.toggle('active', b.dataset.unit === draft.unit));
      fields.forEach((k) => {
        const inp = $(ids[k]), rng = $(ids[k] + 'R');
        const v = clamp(+draft[k] || 0, k === 'bleed' || k === 'innerW' || k === 'innerH' ? 0 : -1e5, 1e5);
        if (inp && document.activeElement !== inp) inp.value = fmt(v);
        if (rng) {
          if (draft.unit === 'inch') { rng.min = (k === 'innerX' || k === 'innerY') ? -100 : 0; rng.max = k === 'bleed' ? 30 : 100; }
          else { rng.min = (k === 'innerX' || k === 'innerY') ? -100 : (k === 'bleed' ? 0 : 5); rng.max = (k === 'innerX' || k === 'innerY') ? 100 : (k === 'bleed' ? 30 : 400); }
          rng.value = String(draft.unit === 'inch' ? (v / 25.4) : v);
        }
        const lab = $(ids[k] + 'Label'); if (lab) lab.textContent = labelsEs[k] + ' (' + draft.unit + ')';
      });
      dlg.querySelectorAll('.manga-dim').forEach((el) => el.classList.toggle('manga-disabled', !draft.custom));
      $('mangaDpiInfo').textContent = Math.round(draft.dpi) + 'dpi';
      $('mangaSizeInfo').textContent = `${fmt(draft.width)} x ${fmt(draft.height)} (${draft.unit})`;
      $('mangaFrameColor').value = /^#[0-9a-f]{6}$/i.test(draft.frameColor || '') ? draft.frameColor : '#3b2fc9';
      $('mangaColorSw').style.background = draft.frameColor || '#3b2fc9';
      drawPreview();
    };
    dlg.addEventListener('click', (e) => {
      const st = e.target.closest('[data-manga-step]'); if (!st) return;
      const key = st.dataset.mangaStep.replace('manga', ''); const f = unitFactor(); const mapKey = { OffX: 'innerX', OffY: 'innerY', InnerW: 'innerW', InnerH: 'innerH', Width: 'width', Height: 'height', Bleed: 'bleed' }[key] || key;
      const stepMm = key === 'Bleed' ? 0.5 : (draft.unit === 'inch' ? 2.54 : 1);
      draft[mapKey] = clamp((+draft[mapKey] || 0) + stepMm * (+st.dataset.delta || 0) * (key === 'Bleed' ? 2 : 1), mapKey === 'innerX' || mapKey === 'innerY' ? -500 : 0, 2000);
      void f; sync();
    });
    dlg.addEventListener('input', (e) => {
      const t = e.target; if (!draft) return; const id = t.id;
      if (id === 'mangaFrameColor') { draft.frameColor = t.value; $('mangaColorSw').style.background = t.value; drawPreview(); return; }
      const map = { mangaWidth: 'width', mangaHeight: 'height', mangaBleed: 'bleed', mangaInnerW: 'innerW', mangaInnerH: 'innerH', mangaOffX: 'innerX', mangaOffY: 'innerY' };
      const base = id.replace(/R$/, '');
      if (map[base]) {
        const key = map[base]; let v = +t.value || 0; if (t.type === 'number' || true) { if (draft.unit === 'inch' && t.tagName === 'INPUT' && t.type !== 'range') v = v * 25.4; }
        if (t.type === 'range' && draft.unit === 'inch') v = v * 25.4;
        const min = (key === 'innerX' || key === 'innerY') ? -500 : 0; const max = key === 'bleed' ? 60 : 2000;
        draft[key] = clamp(v, min, max);
        const num = $(base === id ? id : ids[key]); const rng = $(ids[key] + 'R');
        if (num && document.activeElement !== num) num.value = fmt(draft[key]);
        if (rng && document.activeElement !== rng) rng.value = String(draft.unit === 'inch' ? draft[key] / 25.4 : draft[key]);
        $('mangaSizeInfo').textContent = `${fmt(draft.width)} x ${fmt(draft.height)} (${draft.unit})`;
        drawPreview();
      }
    });
    $('mangaColorMode').addEventListener('change', (e) => { draft.colorMode = e.target.value; drawPreview(); });
    $('mangaCustom').addEventListener('change', (e) => { draft.custom = e.target.checked; sync(); });
    $('mangaEnable').addEventListener('change', (e) => { draft.enabled = e.target.checked; });
    dlg.querySelector('#mangaUnitSeg')?.addEventListener('click', (e) => { const b = e.target.closest('[data-unit]'); if (!b) return; draft.unit = b.dataset.unit; sync(); });
    $('mangaCancelBtn').addEventListener('click', () => dlg.close());
    $('mangaOkBtn').addEventListener('click', () => {
      const cfg = Object.assign({}, mangaCfg(), draft, { enabled: $('mangaEnable').checked });
      K.state.mangaSettings = cfg;
      K.state.mangaEnabled = cfg.enabled;
      if (cfg.colorMode) K.state.colorMode = cfg.colorMode;
      if (U.viewState) { U.viewState.manga = cfg.enabled; try { U.saveView(); } catch (e) {} }
      const vm = $('vmManga'); if (vm) vm.checked = cfg.enabled;
      // ajustar dpi del lienzo si el manuscrito está activo
      if (cfg.enabled && cfg.dpi && K.state.doc) { K.state.doc.dpi = Math.round(cfg.dpi); try { K.updateHeader && K.updateHeader(); K.markDirty && K.markDirty(); } catch (e) {} }
      try { U.applyViewSettings(); U.drawAux(); } catch (e) {}
      dlg.close();
      toast(cfg.enabled ? 'Manuscrito de manga activado' : 'Manuscrito de manga desactivado');
    });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    window.__kreaSyncManga = sync;
  }
  function openMangaConfig() {
    ensureMangaDialog(); window.__kreaSyncManga && window.__kreaSyncManga();
    const d = $('mangaConfigDialog'); if (d && !d.open) d.showModal();
  }

  // =========================================================================
  // 3) Estabilizador: estados visuales y controles del popover
  // =========================================================================
  function fadeBasePx() { const doc = K.state.doc; return doc ? Math.min(doc.width, doc.height) : 1000; }
  function writeStabFadeState() {
    const st = K.state;
    const force = st.fadeForce !== false;
    const inPct = clamp(+($('stabFadeInPct')?.value || 0), 0, 100);
    const outPct = clamp(+($('stabFadeOutPct')?.value || 0), 0, 100);
    const shape = $('stabFadeShape')?.value || 'linear';
    st.fadeInPct = inPct; st.fadeOutPct = outPct; st.fadeShape = shape; st.fadeForce = force;
    const base = fadeBasePx();
    // Si «Forzar atenuación» está desactivado, el trazo no se atenúa aunque las longitudes estén guardadas.
    st.fadeIn = force ? Math.round(base * inPct / 100) : 0;
    st.fadeOut = force ? Math.round(base * outPct / 100) : 0;
    if (st.fadeApplyToBrush) { try { window.KreaReskin?.applyFadeToCurrentBrush?.(); } catch (e) {} }
  }
  function syncStabFade() {
    const st = K.state; const panel = $('stabilizerPanel'); if (!panel) return;
    const forceOn = st.fadeForce !== false;
    const forceChk = $('stabFadeForce'); if (forceChk) forceChk.checked = forceOn;
    const applyChk = $('fadeApplyBtn'); if (applyChk) applyChk.checked = st.fadeApplyToBrush === true;
    // Forzar atenuación es el interruptor maestro: habilita/atenúa las longitudes y la forma.
    panel.querySelectorAll('.stab-fade-dim').forEach((el) => {
      el.classList.toggle('stab-dim', !forceOn);
      el.querySelectorAll('input, button, select').forEach((c) => { try { c.disabled = !forceOn; } catch (e) {} });
    });
    const inEl = $('stabFadeInPct'), outEl = $('stabFadeOutPct');
    const inPct = clamp(+st.fadeInPct || 0, 0, 100), outPct = clamp(+st.fadeOutPct || 0, 0, 100);
    if (inEl) { if (document.activeElement !== inEl) inEl.value = String(inPct); if ($('stabFadeInPctVal')) $('stabFadeInPctVal').textContent = inPct + '%'; }
    if (outEl) { if (document.activeElement !== outEl) outEl.value = String(outPct); if ($('stabFadeOutPctVal')) $('stabFadeOutPctVal').textContent = outPct + '%'; }
    const shape = st.fadeShape || 'linear';
    panel.querySelectorAll('#stabFadeShapeSeg [data-fadeshape]').forEach((b) => {
      b.classList.toggle('active', b.dataset.fadeshape === shape);
      try { b.disabled = !forceOn; } catch (e) {}
    });
    const sel = $('stabFadeShape'); if (sel && sel.value !== shape) sel.value = shape;
    const modeSeg = $('stabModeSeg'); if (modeSeg) modeSeg.querySelectorAll('button[data-value]').forEach((b) => b.classList.toggle('active', b.dataset.value === (st.stabMode || 'realtime')));
    const useOld = $('stabUseOld'); if (useOld) useOld.checked = st.usePrevStab === true;
    const ap = $('stabApplyBtn'); if (ap) ap.checked = false;
  }
  function positionStabPop() {
    const panel = $('stabilizerPanel'), btn = $('stabilizerBtn'); if (!panel || !btn) return;
    if (!panel.classList.contains('open')) return;
    const r = btn.getBoundingClientRect(); const vw = window.innerWidth;
    const w = Math.min(470, vw - 12);
    panel.style.position = 'fixed'; panel.style.right = 'auto'; panel.style.width = w + 'px';
    panel.style.left = Math.round(clamp(r.left + r.width / 2, w / 2 + 6, vw - w / 2 - 6)) + 'px';
    panel.style.top = Math.round(r.bottom + 12) + 'px';
    panel.style.transform = 'translateX(-50%)';
  }
  function bindStabilizerV2() {
    const panel = $('stabilizerPanel'); if (!panel || panel.dataset.v2) return; panel.dataset.v2 = '1';
    if (K.state.fadeForce === undefined) K.state.fadeForce = true;
    window.addEventListener('resize', positionStabPop);
    new MutationObserver(() => { if (panel.classList.contains('open')) requestAnimationFrame(positionStabPop); }).observe(panel, { attributes: true, attributeFilter: ['class', 'style'] });
    panel.addEventListener('click', (e) => {
      const step = e.target.closest('[data-stab-fade]');
      if (step) {
        if (K.state.fadeForce === false) return;
        const inp = $(step.dataset.stabFade);
        if (inp) { inp.value = String(clamp(+inp.value + (+step.dataset.delta || 0), 0, 100)); inp.dispatchEvent(new Event('input', { bubbles: true })); }
        return;
      }
      const sh = e.target.closest('[data-fadeshape]');
      if (sh) {
        if (K.state.fadeForce === false) return;
        const sel = $('stabFadeShape'); if (sel) sel.value = sh.dataset.fadeshape;
        writeStabFadeState(); syncStabFade(); return;
      }
    });
    panel.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'stabFadeInPct' || t.id === 'stabFadeOutPct') {
        // Actualiza labels y aplica longitudes solo si Forzar atenuación está activo
        if (t.id === 'stabFadeInPct' && $('stabFadeInPctVal')) $('stabFadeInPctVal').textContent = t.value + '%';
        if (t.id === 'stabFadeOutPct' && $('stabFadeOutPctVal')) $('stabFadeOutPctVal').textContent = t.value + '%';
        writeStabFadeState();
      }
    });
    panel.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'stabFadeForce') {
        K.state.fadeForce = !!t.checked;
        writeStabFadeState(); syncStabFade();
        try { K.showToast && K.showToast(t.checked ? 'Forzar atenuación activado' : 'Forzar atenuación desactivado'); } catch (err) {}
      } else if (t.id === 'fadeApplyBtn') {
        K.state.fadeApplyToBrush = !!t.checked;
        if (t.checked) { try { window.KreaReskin?.applyFadeToCurrentBrush?.(); } catch (err) {} }
        try { K.showToast && K.showToast(t.checked ? 'Desvanecido aplicado solo al pincel actual' : 'Desvanecido compartido para todos los pinceles'); } catch (err) {}
        syncStabFade();
      } else if (t.id === 'stabFadeShape') {
        writeStabFadeState(); syncStabFade();
      } else if (t.id === 'stabUseOld') {
        K.state.usePrevStab = !!t.checked;
        if (t.checked) { const s = $('stabStrength'); s.value = K.state.stabPrevious != null ? K.state.stabPrevious : 30; s.dispatchEvent(new Event('input', { bubbles: true })); }
      }
    });
    const mo = new MutationObserver(() => { if (panel.classList.contains('open')) setTimeout(() => { syncStabFade(); positionStabPop(); }, 0); });
    mo.observe(panel, { attributes: true, attributeFilter: ['class'] });
    $('stabilizerBtn')?.addEventListener('click', () => setTimeout(() => { syncStabFade(); positionStabPop(); }, 0));
    syncStabFade();
  }

  // =========================================================================
  // 4) Relleno / Varita mágica: barra contextual y hojas de ajustes
  // =========================================================================
  const BUCKET_MODES = [['fill', 'Relleno', 'i-fill-shape'], ['erase', 'Relleno borrador', 'i-vector-eraser'], ['gradient', 'Relleno con degradado', 'i-circle-dashed'], ['pattern', 'Relleno con patrón', 'i-checker-circle'], ['smart', 'Relleno inteligente (cierra huecos)', 'i-spark']];
  function bucketDefaults() { return { mode: 'fill', limit: 'color', intensity: 28, excludeUnpainted: false, dilation: 0.5, gapRecognition: false, gapSize: 6, continuousFill: false, belowBorder: false, refLayer: 'composite', refLayerId: null, contiguous: true, sample: 'composite', tolerance: 28 }; }
  function wandDefaults() { return { limit: 'color', intensity: 28, excludeUnpainted: false, dilation: 0.5, gapRecognition: true, gapSize: 6, continuousFill: false, belowBorder: false, refLayer: 'composite', refLayerId: null, mode: 'new', contiguous: true, tolerance: 28 }; }
  function smartDefaults() { return { limit: 'color', intensity: 28, excludeUnpainted: false, dilation: 0.5, gapRecognition: true, gapSize: 6, continuousFill: false, belowBorder: false, refLayer: 'composite', refLayerId: null, mode: 'new', contiguous: true, tolerance: 28, sample: 'composite' }; }
  function ensureToolState() {
    if (!K.state.bucket) K.state.bucket = {};
    if (!K.state.wand) K.state.wand = {};
    if (!K.state.smart) K.state.smart = {};
    const bd = bucketDefaults(), wd = wandDefaults(), sd = smartDefaults();
    Object.keys(bd).forEach((k) => { if (K.state.bucket[k] === undefined) K.state.bucket[k] = bd[k]; });
    Object.keys(wd).forEach((k) => { if (K.state.wand[k] === undefined) K.state.wand[k] = wd[k]; });
    Object.keys(sd).forEach((k) => { if (K.state.smart[k] === undefined) K.state.smart[k] = sd[k]; });
  }
  function ensureFillBar() {
    const w = ws(); if (!w || $('fillBar')) return;
    w.insertAdjacentHTML('beforeend', `
      <div id="fillBar" class="fill-bar hidden" role="toolbar" aria-label="Herramienta de relleno">
        <div class="fill-modes" id="fillModes" role="group" aria-label="Tipo de relleno">
          ${BUCKET_MODES.map(([id, label, icon], i) => `<button type="button" data-fillmode="${id}" class="${i === 0 ? 'active' : ''}" title="${label}" aria-label="${label}"><svg><use href="#${icon}"></use></svg>${i >= 2 ? '<i class="fill-dot"></i>' : ''}</button>`).join('')}
        </div>
        <div class="fill-modes hidden" id="wandModes" role="group" aria-label="Modo de la varita mágica">
          <button type="button" data-wandmode="new" class="active" title="Nueva selección">Nueva</button>
          <button type="button" data-wandmode="add" title="Añadir a la selección">Añadir</button>
          <button type="button" data-wandmode="subtract" title="Restar de la selección">Restar</button>
        </div>
        <div class="fill-bottom">
          <span class="fill-gap-label">Reconocimiento de huecos</span>
          <label class="ps-toggle"><input id="fillGapChk" type="checkbox"><i></i></label>
          <button type="button" id="fillGearBtn" class="fill-gear" title="Configurar" aria-label="Configurar"><svg><use href="#i-settings"></use></svg></button>
        </div>
      </div>
      <dialog id="fillSettingsDialog" class="dialog parity-sheet fs-dialog">
        <div class="ps-head"><h2 id="fsTitle">Relleno</h2><button class="ps-ok" type="button" data-close="fillSettingsDialog" aria-label="Listo"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body">
          <div class="ps-card">
            <div class="fs-limit-row"><span class="fs-label">Límite</span><div class="ps-seg fs-seg-2" id="fsLimit" role="group" aria-label="Límite"><button type="button" data-value="opacity">Opacidad</button><button type="button" data-value="color">Color</button></div></div>
            <div class="lp-slider-head"><span>Intensidad</span><output id="fsIntensityVal">28%</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-fs-step="fsIntensity" data-delta="-1">−</button><input id="fsIntensity" type="range" min="1" max="100" step="1" value="28" aria-label="Intensidad"><button type="button" class="lp-step" data-fs-step="fsIntensity" data-delta="1">+</button></div>
            <div class="ps-row"><span>Reconocimiento de zonas sin pintar</span><label class="ps-toggle"><input id="fsExclude" type="checkbox"><i></i></label></div>
            <div class="lp-slider-head"><span>Dilatación</span><output id="fsDilateVal">0.5</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-fs-step="fsDilate" data-delta="-0.5">−</button><input id="fsDilate" type="range" min="0" max="6" step="0.5" value="0.5" aria-label="Dilatación"><button type="button" class="lp-step" data-fs-step="fsDilate" data-delta="0.5">+</button></div>
            <div class="ps-row"><span>Reconocimiento de huecos</span><label class="ps-toggle"><input id="fsGap" type="checkbox"><i></i></label></div>
            <div class="fs-smart-only hidden">
              <div class="lp-slider-head"><span>Tamaño de hueco que se cierra</span><output id="fsGapSizeVal">6</output></div>
              <div class="lp-step-row"><button type="button" class="lp-step" data-fs-step="fsGapSize" data-delta="-1">−</button><input id="fsGapSize" type="range" min="0" max="12" step="1" value="6" aria-label="Tamaño de hueco"><button type="button" class="lp-step" data-fs-step="fsGapSize" data-delta="1">+</button></div>
              <p class="hint">Cierra huecos del contorno de hasta el doble de este valor (px) antes de inundar y rellena los huecos internos sin pintar sobre el trazo.</p>
            </div>
            <div class="ps-row"><span>Llenado continuo</span><label class="ps-toggle"><input id="fsCont" type="checkbox"><i></i></label></div>
            <div class="ps-row"><span>Debajo de la línea de borde</span><label class="ps-toggle"><input id="fsBorder" type="checkbox"><i></i></label></div>
          </div>
          <div class="fs-sec-title">Capa de referencia</div>
          <div class="ps-card">
            <div class="ps-seg fs-seg-3" id="fsRefSeg" role="group" aria-label="Capa de referencia"><button type="button" data-value="layer">Capa actual</button><button type="button" data-value="specific">Capa específica</button><button type="button" data-value="composite">Lienzo</button></div>
            <div id="fsRefPicker" class="fs-ref-picker hidden"><select id="fsRefLayer" aria-label="Capa específica"></select></div>
          </div>
          <button type="button" class="ps-pill" id="fsReset">Restablecer</button>
        </div>
      </dialog>`);
    bindFillBar();
  }
  function fillBarTool() { const t = K.state.tool; return (t === 'bucket' || t === 'wand' || t === 'smart') ? t : null; }
  function syncFillBar() {
    const bar = $('fillBar'); if (!bar) return;
    const tool = fillBarTool(); const show = !!tool && K.el.editorScreen && !K.el.editorScreen.classList.contains('hidden') && !K.el.editorScreen.classList.contains('ui-transparent');
    bar.classList.toggle('hidden', !show);
    const w = ws(); if (w) w.classList.toggle('fill-mode', show);
    if (!show) return;
    ensureToolState();
    const b = K.state.bucket, wd = K.state.wand, sm = K.state.smart;
    $('fillModes').classList.toggle('hidden', tool !== 'bucket');
    $('wandModes').classList.toggle('hidden', tool !== 'wand' && tool !== 'smart');
    if (tool === 'bucket') bar.querySelectorAll('#fillModes [data-fillmode]').forEach((btn) => btn.classList.toggle('active', btn.dataset.fillmode === (b.mode || 'fill')));
    else if (tool === 'smart') bar.querySelectorAll('#wandModes [data-wandmode]').forEach((btn) => btn.classList.toggle('active', btn.dataset.wandmode === (sm.mode || 'new')));
    else bar.querySelectorAll('#wandModes [data-wandmode]').forEach((btn) => btn.classList.toggle('active', btn.dataset.wandmode === (wd.mode || 'new')));
    const gap = tool === 'bucket' ? b.gapRecognition : (tool === 'smart' ? sm.gapRecognition : wd.gapRecognition); const chk = $('fillGapChk'); if (chk) chk.checked = gap !== false;
    const rail = $('railBrushBtn');
    if (show && rail) {
      if (!rail.dataset.fillPrev) rail.dataset.fillPrev = rail.innerHTML;
      rail.innerHTML = `<svg><use href="#i-${tool === 'bucket' ? 'bucket' : 'wand'}"></use></svg>`;
    } else if (rail && rail.dataset.fillPrev) { rail.innerHTML = rail.dataset.fillPrev; delete rail.dataset.fillPrev; }
  }
  function activeFillOpts() { ensureToolState(); return K.state.tool === 'smart' ? K.state.smart : (K.state.tool === 'wand' ? K.state.wand : K.state.bucket); }
  function fsTitleFor() {
    if (K.state.tool === 'smart') return 'Selección inteligente';
    if (K.state.tool === 'wand') return 'Varita mágica';
    const mode = K.state.bucket.mode || 'fill';
    return ({ fill: 'Relleno', erase: 'Relleno borrador', gradient: 'Relleno con degradado', pattern: 'Relleno con patrón', smart: 'Relleno inteligente' })[mode] || 'Relleno';
  }
  function syncFillSettings() {
    const dlg = $('fillSettingsDialog'); if (!dlg || !dlg.open) return;
    ensureToolState(); const o = activeFillOpts(); const isWand = K.state.tool === 'wand' || K.state.tool === 'smart';
    $('fsTitle').textContent = fsTitleFor();
    const smartMode = K.state.tool === 'smart' || (K.state.tool === 'bucket' && (K.state.bucket.mode || 'fill') === 'smart');
    dlg.querySelectorAll('.fs-smart-only').forEach((el) => el.classList.toggle('hidden', !smartMode));
    if ($('fsGapSize')) $('fsGapSize').value = String(clamp(o.gapSize == null ? 6 : o.gapSize, 0, 12));
    if ($('fsGapSizeVal')) $('fsGapSizeVal').textContent = String(clamp(o.gapSize == null ? 6 : o.gapSize, 0, 12));
    dlg.querySelectorAll('#fsLimit [data-value]').forEach((b) => b.classList.toggle('active', b.dataset.value === (o.limit || 'color')));
    const inten = clamp(o.intensity != null ? o.intensity : 28, 1, 100);
    $('fsIntensity').value = String(Math.round(inten)); $('fsIntensityVal').textContent = Math.round(inten) + '%';
    $('fsExclude').checked = !!o.excludeUnpainted;
    $('fsDilate').value = String(clamp(Number(o.dilation) || 0, 0, 6)); $('fsDilateVal').textContent = Number(o.dilation || 0).toFixed(1);
    $('fsGap').checked = !!o.gapRecognition; $('fsCont').checked = !!o.continuousFill; $('fsBorder').checked = !!o.belowBorder;
    dlg.querySelectorAll('#fsRefSeg [data-value]').forEach((b) => b.classList.toggle('active', b.dataset.value === (o.refLayer || 'composite')));
    const picker = $('fsRefPicker'); if (picker) {
      picker.classList.toggle('hidden', (o.refLayer || 'composite') !== 'specific' || isWand);
      const sel = $('fsRefLayer'); if (sel) {
        const layers = K.state.doc ? K.state.doc.layers : [];
        const curId = o.refLayerId || (K.activeLayer() ? K.activeLayer().id : '');
        sel.innerHTML = layers.map((l, i) => `<option value="${l.id}" ${l.id === curId ? 'selected' : ''}>${i + 1}: ${(l.name || 'Capa').replace(/[<>&]/g, '')}</option>`).join('');
      }
    }
  }
  function openFillSettings() { ensureFillBar(); ensureToolState(); const dlg = $('fillSettingsDialog'); if (!dlg) return; if (!dlg.open) dlg.showModal(); syncFillSettings(); }
  function bindFillBar() {
    const bar = $('fillBar'); if (!bar || bar.dataset.bound) return; bar.dataset.bound = '1';
    bar.addEventListener('click', (e) => {
      ensureToolState();
      const fm = e.target.closest('[data-fillmode]'); if (fm) { K.state.bucket.mode = fm.dataset.fillmode; syncFillBar(); return; }
      const wm = e.target.closest('[data-wandmode]'); if (wm) { if (K.state.tool === 'smart') K.state.smart.mode = wm.dataset.wandmode; else K.state.wand.mode = wm.dataset.wandmode; syncFillBar(); return; }
      if (e.target.closest('#fillGearBtn')) { openFillSettings(); }
    });
    $('fillGapChk')?.addEventListener('change', (e) => { ensureToolState(); if (K.state.tool === 'smart') K.state.smart.gapRecognition = e.target.checked; else if (K.state.tool === 'wand') K.state.wand.gapRecognition = e.target.checked; else K.state.bucket.gapRecognition = e.target.checked; syncFillBar(); });
    const dlg = $('fillSettingsDialog');
    dlg.addEventListener('click', (e) => {
      const o = activeFillOpts(); if (!o) return;
      const lim = e.target.closest('#fsLimit [data-value]'); if (lim) { o.limit = lim.dataset.value; syncFillSettings(); return; }
      const ref = e.target.closest('#fsRefSeg [data-value]'); if (ref) { o.refLayer = ref.dataset.value; if (ref.dataset.value === 'composite') { o.sample = 'composite'; } else if (ref.dataset.value === 'layer') { o.sample = 'layer'; } syncFillSettings(); return; }
      const step = e.target.closest('[data-fs-step]'); if (step) { const inp = $(step.dataset.fsStep); if (!inp) return; inp.value = String(clamp((+inp.value || 0) + (+step.dataset.delta || 0), +inp.min, +inp.max)); inp.dispatchEvent(new Event('input', { bubbles: true })); return; }
      if (e.target.closest('#fsReset')) { const defs = K.state.tool === 'smart' ? smartDefaults() : (K.state.tool === 'wand' ? wandDefaults() : bucketDefaults()); Object.assign(o, defs); syncFillSettings(); syncFillBar(); toast('Ajustes restablecidos'); }
    });
    dlg.addEventListener('input', (e) => {
      const o = activeFillOpts(); if (!o) return; const t = e.target; const id = t.id;
      if (id === 'fsIntensity') { o.intensity = clamp(+t.value || 1, 1, 100); o.tolerance = o.intensity; $('fsIntensityVal').textContent = Math.round(o.intensity) + '%'; }
      else if (id === 'fsDilate') { o.dilation = clamp(+t.value || 0, 0, 6); $('fsDilateVal').textContent = o.dilation.toFixed(1); }
      else if (id === 'fsExclude') o.excludeUnpainted = t.checked;
      else if (id === 'fsGap') { o.gapRecognition = t.checked; syncFillBar(); }
      else if (id === 'fsGapSize') { o.gapSize = clamp(Math.round(+t.value || 0), 0, 12); if ($('fsGapSizeVal')) $('fsGapSizeVal').textContent = String(o.gapSize); }
      else if (id === 'fsCont') o.continuousFill = t.checked;
      else if (id === 'fsBorder') o.belowBorder = t.checked;
      else if (id === 'fsRefLayer') o.refLayerId = t.value;
    });
    dlg.addEventListener('change', (e) => { if (e.target.id === 'fsExclude' || e.target.id === 'fsGap' || e.target.id === 'fsCont' || e.target.id === 'fsBorder') { const o = activeFillOpts(); if (!o) return; const map = { fsExclude: 'excludeUnpainted', fsGap: 'gapRecognition', fsCont: 'continuousFill', fsBorder: 'belowBorder' }; o[map[e.target.id]] = e.target.checked; syncFillBar(); } });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }

  // =========================================================================
  // 5) Atajos de teclado (PC) y tableta gráfica
  // =========================================================================
  const KEY_ACTIONS = [
    ['tool:brush', 'Pincel', 'B', 'Herramienta'], ['swapTool', 'Intercambiar pincel / borrador', 'E', 'Herramienta'], ['tool:eraser', 'Borrador', '', 'Herramienta'], ['tool:bucket', 'Relleno', 'G', 'Herramienta'],
    ['tool:wand', 'Varita mágica', 'W', 'Herramienta'], ['tool:lasso', 'Lazo', 'L', 'Herramienta'], ['tool:rect', 'Marco', 'M', 'Herramienta'],
    ['tool:shape', 'Forma', 'S', 'Herramienta'], ['tool:text', 'Texto', 'T', 'Herramienta'], ['tool:blur', 'Difuminar', 'U', 'Herramienta'],
    ['tool:eyedropper', 'Cuentagotas', 'I', 'Herramienta'], ['tool:transform', 'Transformar', 'V', 'Herramienta'],
    ['undo', 'Deshacer', 'ctrl+z', 'Edición'], ['redo', 'Rehacer', 'ctrl+shift+z', 'Edición'], ['save', 'Guardar en la galería', 'ctrl+s', 'Edición'],
    ['deselect', 'Quitar selección', 'ctrl+d', 'Edición'], ['sizeDown', 'Reducir grosor', '[', 'Pincel'], ['sizeUp', 'Aumentar grosor', ']', 'Pincel'],
    ['fullscreen', 'Pantalla completa / transparentar interfaz', 'f', 'Interfaz'],
    ['animPlay', 'Reproducir / pausar animación', 'shift+space', 'Animación'], ['animPrev', 'Clip anterior', ',', 'Animación'], ['animNext', 'Clip siguiente', '.', 'Animación'], ['animNew', 'Añadir clip en blanco', 'alt+n', 'Animación']
  ];
  const KEY_DEFAULTS = Object.fromEntries(KEY_ACTIONS.map(([id, , key]) => [id, key]));
  function loadKeymap() {
    const m = Object.assign({}, KEY_DEFAULTS, LS.get('krea:keymap', {}));
    // Migración: E pasa a intercambiar pincel/borrador y Espacio queda para mover el lienzo
    if (!m.swapTool && m['tool:eraser'] === 'e') { m.swapTool = 'e'; m['tool:eraser'] = ''; }
    if (m.animPlay === 'space') m.animPlay = 'shift+space';
    return m;
  }
  let keymap = loadKeymap();
  function saveKeymap() { LS.set('krea:keymap', keymap); }
  function keySpec(e) {
    const k = (e.key || '').toLowerCase();
    if (['control', 'shift', 'alt', 'meta'].includes(k)) return '';
    let key = k === ' ' ? 'space' : k;
    if (key === '+') key = 'plus'; // '+' es el separador interno del atajo
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('ctrl');
    if (e.altKey) parts.push('alt');
    if (e.shiftKey && !key.startsWith('shift+')) parts.push('shift');
    parts.push(key);
    return parts.join('+');
  }
  const KEY_LABELS = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Meta', space: 'Espacio', plus: '+', minus: '−', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', enter: 'Intro', escape: 'Esc', tab: 'Tab', backspace: 'Retroceso', delete: 'Supr', home: 'Inicio', end: 'Fin', pageup: 'RePág', pagedown: 'AvPág' };
  function specLabel(spec) { return String(spec || '').split('+').map((p) => KEY_LABELS[p] || (p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join(' + '); }
  const PEN_DEFAULTS = { b1: 'undo', b2: 'swap', eraser: 'tool:eraser', b1Key: 'ctrl+z', b2Key: '', eraserKey: '' };
  const PEN_ACTIONS = [
    ['undo', 'Deshacer'], ['redo', 'Rehacer'], ['swap', 'Cambiar pincel / borrador'], ['pick', 'Cuentagotas'],
    ['sizeDown', 'Reducir grosor'], ['sizeUp', 'Aumentar grosor'],
    ['tool:brush', 'Pincel'], ['tool:eraser', 'Borrador'], ['tool:bucket', 'Relleno'], ['tool:wand', 'Varita mágica'],
    ['tool:lasso', 'Lazo'], ['tool:rect', 'Marco'], ['tool:shape', 'Forma'], ['tool:text', 'Texto'],
    ['tool:blur', 'Difuminar'], ['tool:transform', 'Transformar'],
    ['save', 'Guardar en la galería'], ['deselect', 'Quitar selección'], ['fullscreen', 'Pantalla completa'],
    ['animPrev', 'Clip anterior'], ['animNext', 'Clip siguiente'], ['animPlay', 'Reproducir / pausar animación'],
    ['custom', 'Atajo personalizado (tecla)…'], ['none', 'Ninguno']
  ];
  const TABLET_ACTIONS = PEN_ACTIONS.filter(([v]) => v !== 'custom');
  const PEN_SLOT_LABEL = { b1: 'Botón 1 del lápiz', b2: 'Botón 2 del lápiz', eraser: 'Goma del lápiz' };
  const TABLET_SLOTS = 8;
  const PK_QUICK = [
    ['Deshacer', 'ctrl+z'], ['Rehacer', 'ctrl+y'], ['Rehacer (Mayús+Z)', 'ctrl+shift+z'],
    ['Guardar', 'ctrl+s'], ['Copiar', 'ctrl+c'], ['Cortar', 'ctrl+x'], ['Pegar', 'ctrl+v'], ['Quitar selección', 'ctrl+d'],
    ['Pincel', 'b'], ['Borrador', 'e'], ['Relleno', 'g'], ['Varita mágica', 'w'], ['Lazo', 'l'], ['Marco', 'm'],
    ['Forma', 's'], ['Texto', 't'], ['Difuminar', 'u'], ['Cuentagotas', 'i'], ['Transformar', 'v'],
    ['Reducir grosor', '['], ['Aumentar grosor', ']'], ['Pantalla completa', 'f'],
    ['Clip anterior', ','], ['Clip siguiente', '.'], ['Reproducir animación', 'shift+space'],
    ['Zoom acercar', 'plus'], ['Zoom alejar', 'minus']
  ];
  const PK_KEYS = [
    ...'abcdefghijklmnopqrstuvwxyz'.split('').map((k) => [k, k.toUpperCase()]),
    ...'0123456789'.split('').map((k) => [k, k]),
    ['plus', '+'], ['minus', '-'], ['=', '='], ['_', '_'], ['[', '['], [']', ']'], ['{', '{'], ['}', '}'],
    ['(', '('], [')', ')'], ['/', '/'], ['\\', '\\'], ['.', '.'], [',', ','], [';', ';'], [':', ':'],
    ["'", "'"], ['"', '"'], ['<', '<'], ['>', '>'], ['?', '?'], ['!', '!'], ['@', '@'], ['#', '#'],
    ['$', '$'], ['%', '%'], ['&', '&'], ['*', '*'], ['^', '^'], ['~', '~'], ['|', '|'], ['`', '`'],
    ['space', 'Espacio'], ['enter', 'Intro'], ['escape', 'Esc'], ['tab', 'Tab'], ['backspace', 'Retroceso'],
    ['delete', 'Supr'], ['home', 'Inicio'], ['end', 'Fin'], ['pageup', 'RePág'], ['pagedown', 'AvPág'],
    ['arrowleft', '←'], ['arrowup', '↑'], ['arrowdown', '↓'], ['arrowright', '→'],
    ...Array.from({ length: 12 }, (_, i) => ['f' + (i + 1), 'F' + (i + 1)])
  ];
  let penmap = Object.assign({}, PEN_DEFAULTS, LS.get('krea:penmap', {}));
  function savePenmap() { LS.set('krea:penmap', penmap); }
  let tabletmap = (() => {
    try {
      const a = JSON.parse(LS.get('krea:tabletmap') || '[]');
      return Array.from({ length: TABLET_SLOTS }, (_, i) => ({ action: (a[i] && a[i].action) || 'none', key: (a[i] && a[i].key) || '' }));
    } catch (e) { return Array.from({ length: TABLET_SLOTS }, () => ({ action: 'none', key: '' })); }
  })();
  function saveTabletmap() { LS.set('krea:tabletmap', tabletmap); }
  function ensurePenOptions() {
    document.querySelectorAll('select[data-penmap-slot]').forEach((sel) => {
      if (!sel.options.length) sel.innerHTML = PEN_ACTIONS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    });
    document.querySelectorAll('select[data-tablet-action]').forEach((sel) => {
      if (!sel.options.length) sel.innerHTML = TABLET_ACTIONS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    });
  }
  function isTouchLikeDevice() {
    try {
      if (window.KreaAndroid) return true;
      if (/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent || '')) return true;
      if (document.documentElement.classList.contains('platform-android') || document.documentElement.classList.contains('platform-android-app')) return true;
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
      return (navigator.maxTouchPoints || 0) > 0 && !(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
    } catch (e) { return false; }
  }
  function ensureTabletUI() {
    document.querySelectorAll('[data-tablet-buttons]').forEach((box) => {
      if (box.dataset.ready === '1') return;
      box.dataset.ready = '1';
      box.innerHTML = Array.from({ length: TABLET_SLOTS }, (_, i) => `
        <label class="penmap-row"><span>Botón tableta ${i + 1}</span><select data-tablet-action="${i}" aria-label="Acción del botón tableta ${i + 1}"></select></label>
        <button type="button" class="btn small penmap-key-btn" data-tablet-key="${i}">Sin tecla…</button>`).join('');
    });
  }
  function renderPenMapControls() {
    ensureTabletUI();
    ensurePenOptions();
    const seen = penSeen();
    document.querySelectorAll('select[data-penmap-slot]').forEach((sel) => {
      const k = sel.dataset.penmapSlot; if (!(k in PEN_SLOT_LABEL)) return;
      sel.value = penmap[k] || 'none';
    });
    document.querySelectorAll('[data-penmap-key]').forEach((btn) => {
      const k = btn.dataset.penmapKey; if (!(k in PEN_SLOT_LABEL)) return;
      const capturing = capturingPenKey === k;
      const spec = penmap[k + 'Key'] || '';
      const isCustom = (penmap[k] || 'none') === 'custom';
      btn.textContent = capturing ? 'Pulsa tecla…' : (isCustom ? (spec ? 'Tecla: ' + specLabel(spec) : 'Definir tecla…') : 'Asignar tecla…');
      btn.classList.toggle('capturing', capturing);
      btn.title = 'Abre la lista de teclas/atajos o captura una tecla para ' + PEN_SLOT_LABEL[k].toLowerCase();
    });
    document.querySelectorAll('select[data-tablet-action]').forEach((sel) => {
      const i = +sel.dataset.tabletAction;
      if (!(i >= 0 && i < TABLET_SLOTS)) return;
      sel.value = tabletmap[i].action || 'none';
    });
    document.querySelectorAll('[data-tablet-key]').forEach((btn) => {
      const i = +btn.dataset.tabletKey;
      if (!(i >= 0 && i < TABLET_SLOTS)) return;
      const capturing = capturingTabletIdx === i;
      const spec = tabletmap[i].key || '';
      const act = tabletmap[i].action && tabletmap[i].action !== 'none';
      btn.textContent = capturing ? 'Pulsa botón/tecla…' : (spec ? 'Tecla: ' + specLabel(spec) : 'Sin tecla…');
      btn.classList.toggle('capturing', capturing);
      btn.title = 'Asigna la tecla que emite el botón físico de tu tableta o elige una de la lista';
    });
    document.querySelectorAll('[data-penmap-status]').forEach((el) => {
      if (capturingPenKey) el.textContent = `Pulsa una tecla o combinación para ${PEN_SLOT_LABEL[capturingPenKey]} (Esc para cancelar)…`;
      else if (isTouchLikeDevice()) el.textContent = 'Toca «Asignar tecla…» y elige una tecla, signo o comando de la lista (no necesitas teclado físico).';
      else el.textContent = (seen ? 'Lápiz / tableta detectada. ' : 'Puedes personalizar los botones aunque aún no conectes el lápiz. ') + 'Elige una acción o asigna una tecla/atajo a cada botón del lápiz.';
      el.classList.toggle('capturing', !!capturingPenKey);
    });
    document.querySelectorAll('[data-tablet-status]').forEach((el) => {
      if (capturingTabletIdx >= 0) el.textContent = `Pulsa el botón físico de la tableta (o una tecla) para Botón tableta ${capturingTabletIdx + 1} (Esc cancela)…`;
      else if (isTouchLikeDevice()) el.textContent = 'Configura hasta 8 botones de tu tableta: elige un comando y luego su tecla desde la lista o detectándola.';
      else el.textContent = 'Configura los botones físicos de tu tableta (ExpressKeys): elige un comando y pulsa «Sin tecla…» para detectar la tecla que emite el botón o elegirla de la lista. En PC normal puedes dejarlo sin usar.';
      el.classList.toggle('capturing', capturingTabletIdx >= 0);
    });
  }
  function parseKeySpec(spec) {
    const parts = String(spec || '').toLowerCase().split('+').filter(Boolean);
    const out = { key: '', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };
    parts.forEach((p) => {
      if (p === 'ctrl') out.ctrlKey = true;
      else if (p === 'alt') out.altKey = true;
      else if (p === 'shift') out.shiftKey = true;
      else if (p === 'meta') out.metaKey = true;
      else if (p === 'space') out.key = ' ';
      else if (p === 'plus') out.key = '+';
      else if (p === 'arrowleft') out.key = 'ArrowLeft';
      else if (p === 'arrowright') out.key = 'ArrowRight';
      else if (p === 'arrowup') out.key = 'ArrowUp';
      else if (p === 'arrowdown') out.key = 'ArrowDown';
      else out.key = p;
    });
    return out;
  }
  function runShortcutSpec(spec) {
    if (!spec) return false;
    const found = Object.keys(keymap).find((id) => keymap[id] === spec);
    if (found && runKeyAction(found)) return true;
    const p = parseKeySpec(spec); if (!p.key) return false;
    try { document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, p))); return true; } catch (e) { return false; }
  }
  function runKeyAction(action) {
    if (!action) return false;
    if (action === 'swapTool' || action === 'swap' || action === 'toggle' || action === 'alternar') { try { if (K.swapTool) K.swapTool(); else K.setTool(K.state.tool === 'eraser' ? 'brush' : 'eraser'); } catch (e) {} return true; }
    if (action === 'pick' || action === 'eyedropper') { try { K.closeToolPalette && K.closeToolPalette(); K.setTool('eyedropper'); } catch (e) {} return true; }
    if (action === 'custom') return false;
    if (action.startsWith('tool:')) { const tool = action.slice(5); try { K.closeToolPalette && K.closeToolPalette(); K.setTool(tool); } catch (e) {} return true; }
    if (action === 'undo') { try { K.undo(); } catch (e) {} return true; }
    if (action === 'redo') { try { K.redo(); } catch (e) {} return true; }
    if (action === 'save') { try { K.saveProject(); } catch (e) {} return true; }
    if (action === 'deselect') { try { K.clearSelection(); } catch (e) {} return true; }
    if (action === 'sizeDown') { $('qSizeMinus')?.click(); return true; }
    if (action === 'sizeUp') { $('qSizePlus')?.click(); return true; }
    if (action === 'fullscreen') { try { U.toggleUiTransparent(); } catch (e) {} return true; }
    if (action === 'animPlay') { $('animBarPlay')?.click(); return true; }
    if (action === 'animPrev' || action === 'animNext' || action === 'animNew') {
      const key = action === 'animPrev' ? ',' : action === 'animNext' ? '.' : 'n';
      window.__kreaSkipKeys = true;
      try { document.dispatchEvent(new KeyboardEvent('keydown', { key, altKey: action === 'animNew', bubbles: true })); } finally { window.__kreaSkipKeys = false; }
      return true;
    }
    return false;
  }
  // Repetición rápida propia para atajos mantenidos (tamaño, deshacer/rehacer):
  // el primer cambio es inmediato y el repeat llega en ~40 ms (antes de la demora del SO).
  let repeatTimer = 0, repeatSpec = '', repeatCode = '';
  function stopKeyRepeat() {
    if (repeatTimer) { clearTimeout(repeatTimer); repeatTimer = 0; }
    repeatSpec = ''; repeatCode = '';
  }
  function startKeyRepeat(action, spec, code) {
    stopKeyRepeat();
    // Solo tamaño de pincel se repite manteniendo pulsado; Deshacer/Rehacer ejecutan
    // exactamente una acción por pulsación (evita que Ctrl+Z se «aloque»).
    if (!['sizeDown', 'sizeUp'].includes(action)) return;
    repeatSpec = spec || ''; repeatCode = code || '';
    const tick = () => {
      if (!repeatSpec) return;
      if (K.isTypingTarget && K.isTypingTarget(document.activeElement)) { stopKeyRepeat(); return; }
      runKeyAction(action);
      repeatTimer = setTimeout(tick, 42);
    };
    repeatTimer = setTimeout(tick, 170);
  }
  let capturingAction = null, capturingPenKey = null, capturingPenPrev = null, capturingTabletIdx = -1;
  let pickerEl = null, pickerTarget = null, pickerMods = { ctrl: false, alt: false, shift: false, meta: false }, pickerBase = '';
  function buildPickerSpecFromState() {
    const parts = [];
    if (pickerMods.ctrl) parts.push('ctrl');
    if (pickerMods.alt) parts.push('alt');
    if (pickerMods.shift) parts.push('shift');
    if (pickerMods.meta) parts.push('meta');
    if (pickerBase) parts.push(pickerBase);
    return parts.join('+');
  }
  function loadPickerFromSpec(spec) {
    pickerMods = { ctrl: false, alt: false, shift: false, meta: false }; pickerBase = '';
    String(spec || '').toLowerCase().split('+').filter(Boolean).forEach((part) => {
      if (part in pickerMods) pickerMods[part] = true; else pickerBase = part;
    });
  }
  function targetLabel(t) {
    if (!t) return '';
    if (t.type === 'pen') return PEN_SLOT_LABEL[t.slot] || 'Botón del lápiz';
    if (t.type === 'tablet') return 'Botón tableta ' + (t.index + 1);
    return '';
  }
  function targetSpec(t) {
    if (!t) return '';
    if (t.type === 'pen') return penmap[t.slot + 'Key'] || '';
    if (t.type === 'tablet') return (tabletmap[t.index] && tabletmap[t.index].key) || '';
    return '';
  }
  function updatePickerPreview() {
    if (!pickerEl) return;
    const spec = buildPickerSpecFromState();
    const prev = pickerEl.querySelector('#pkPreview'); if (prev) prev.textContent = spec ? specLabel(spec) : '—';
    pickerEl.querySelectorAll('[data-pk-mod]').forEach((b) => b.classList.toggle('active', !!pickerMods[b.dataset.pkMod]));
    pickerEl.querySelectorAll('[data-pk-key]').forEach((b) => b.classList.toggle('active', pickerBase === b.dataset.pkKey));
    pickerEl.querySelectorAll('[data-pk-quick]').forEach((b) => b.classList.toggle('active', b.dataset.pkQuick === spec));
    const cap = pickerEl.querySelector('#pkCaptureBtn');
    const capturing = capturingPenKey !== null || capturingTabletIdx >= 0;
    if (cap) { cap.classList.toggle('capturing', capturing); cap.textContent = capturing ? 'Pulsa una tecla…' : 'Detectar tecla física…'; }
  }
  function cancelPickerCapture() {
    if (capturingPenKey !== null && capturingPenPrev && penmap[capturingPenKey] === 'custom' && !penmap[capturingPenKey + 'Key']) {
      penmap[capturingPenKey] = capturingPenPrev; savePenmap();
    }
    capturingPenKey = null; capturingTabletIdx = -1; capturingPenPrev = null;
  }
  function closeKeyPicker() {
    cancelPickerCapture();
    if (pickerEl && pickerEl.open) { try { pickerEl.close(); } catch (e) {} }
    pickerTarget = null;
    try { renderShortcutsPane(); } catch (e) {}
  }
  function armPickerCapture() {
    if (!pickerTarget) return;
    capturingAction = null; capturingPenPrev = null;
    capturingPenKey = null; capturingTabletIdx = -1;
    if (pickerTarget.type === 'pen') capturingPenKey = pickerTarget.slot;
    else if (pickerTarget.type === 'tablet') capturingTabletIdx = pickerTarget.index;
    if (pickerEl) {
      const hint = pickerEl.querySelector('#pkCaptureHint');
      if (hint) hint.textContent = 'Presiona ahora una tecla del teclado o el botón físico de la tableta (Esc para cancelar la captura).';
    }
    renderPenMapControls();
    updatePickerPreview();
  }
  function applyPickedSpec(spec) {
    if (!pickerTarget || !spec) return;
    const label = targetLabel(pickerTarget);
    if (pickerTarget.type === 'pen') {
      penmap[pickerTarget.slot] = 'custom'; penmap[pickerTarget.slot + 'Key'] = spec; savePenmap();
      toast(`Tecla de ${label}: ${specLabel(spec)}`);
    } else if (pickerTarget.type === 'tablet') {
      tabletmap[pickerTarget.index].key = spec; saveTabletmap();
      const act = tabletmap[pickerTarget.index].action;
      toast('Botón tableta ' + (pickerTarget.index + 1) + ': tecla ' + specLabel(spec) + (act && act !== 'none' ? '' : ' (elige también su comando)'));
    }
    closeKeyPicker();
  }
  function bindPickerDialog() {
    if (pickerEl && pickerEl.isConnected) return pickerEl;
    pickerEl = document.createElement('dialog');
    pickerEl.id = 'penKeyPickerDialog'; pickerEl.className = 'pk-dialog';
    pickerEl.innerHTML = `
      <div class="pk-card">
        <div class="pk-head"><h2 id="pkTitle">Asignar tecla</h2><button type="button" class="icon-btn" data-pk-close aria-label="Cerrar">×</button></div>
        <p class="pk-target" id="pkTarget"></p>
        <div class="pk-capture-row">
          <button type="button" class="btn small primary" id="pkCaptureBtn">Detectar tecla física…</button>
          <span class="hint" id="pkCaptureHint">En Android/tableta usa la lista inferior; también puedes detectar una tecla si tienes teclado.</span>
        </div>
        <div class="pk-preview">Atajo elegido: <strong id="pkPreview">—</strong></div>
        <details class="pk-list-details" id="pkListDetails" open>
          <summary>Lista de teclas, signos y comandos</summary>
          <div class="pk-mods" role="group" aria-label="Modificadores">
            <button type="button" data-pk-mod="ctrl">Ctrl</button>
            <button type="button" data-pk-mod="alt">Alt</button>
            <button type="button" data-pk-mod="shift">Shift</button>
            <button type="button" data-pk-mod="meta">Meta</button>
          </div>
          <div class="pk-sub">Signos y teclas</div>
          <div class="pk-grid" id="pkKeyGrid">${PK_KEYS.map(([k, l]) => `<button type="button" data-pk-key="${k}">${l}</button>`).join('')}</div>
          <div class="pk-sub">Comandos y atajos frecuentes (Ctrl, letras, símbolos)</div>
          <div class="pk-quick" id="pkQuickList">${PK_QUICK.map(([l, sp]) => `<button type="button" data-pk-quick="${sp}"><span>${l}</span><kbd>${specLabel(sp)}</kbd></button>`).join('')}</div>
        </details>
        <div class="pk-foot"><button type="button" class="btn ghost" id="pkCancel">Cancelar</button><button type="button" class="btn primary" id="pkApply">Aplicar</button></div>
      </div>`;
    document.body.appendChild(pickerEl);
    pickerEl.addEventListener('click', (e) => {
      if (!e.target || !e.target.closest) return;
      if (e.target === pickerEl || e.target.closest('[data-pk-close]') || e.target.closest('#pkCancel')) { closeKeyPicker(); return; }
      const mod = e.target.closest('[data-pk-mod]');
      if (mod) { pickerMods[mod.dataset.pkMod] = !pickerMods[mod.dataset.pkMod]; updatePickerPreview(); return; }
      const key = e.target.closest('[data-pk-key]');
      if (key) { pickerBase = (pickerBase === key.dataset.pkKey) ? '' : key.dataset.pkKey; updatePickerPreview(); return; }
      const quick = e.target.closest('[data-pk-quick]');
      if (quick) { loadPickerFromSpec(quick.dataset.pkQuick); updatePickerPreview(); return; }
      if (e.target.closest('#pkCaptureBtn')) { armPickerCapture(); return; }
      if (e.target.closest('#pkApply')) {
        const spec = buildPickerSpecFromState();
        if (!spec) { toast('Elige una tecla o un comando de la lista'); return; }
        applyPickedSpec(spec); return;
      }
    });
    pickerEl.addEventListener('cancel', (e) => { e.preventDefault(); closeKeyPicker(); });
    return pickerEl;
  }
  function openKeyPicker(target) {
    if (!target) return;
    cancelPickerCapture();
    const dlg = bindPickerDialog();
    pickerTarget = target;
    capturingAction = null; capturingPenPrev = null;
    loadPickerFromSpec(targetSpec(target));
    const touch = isTouchLikeDevice();
    const title = dlg.querySelector('#pkTitle'), tgt = dlg.querySelector('#pkTarget');
    if (title) title.textContent = 'Asignar tecla o comando';
    if (tgt) tgt.textContent = targetLabel(target) + ' · pulsa una tecla física o elige de la lista';
    const hint = dlg.querySelector('#pkCaptureHint');
    if (hint) hint.textContent = touch ? 'Sin teclado físico: elige abajo un signo, letra o comando (Ctrl+Z, E, [ ], etc.).' : 'Presiona una tecla/atajo del teclado o botón de tableta; o elige de la lista inferior.';
    const det = dlg.querySelector('#pkListDetails'); if (det) det.open = true;
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    updatePickerPreview();
    // En PC con teclado, la captura física queda lista de inmediato (como antes).
    // En Android/tableta se muestra la lista para no depender de un teclado.
    if (!touch) armPickerCapture();
  }
  function bindKeymap() {
    window.addEventListener('keydown', (e) => {
      if (capturingPenKey || capturingTabletIdx >= 0) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.key === 'Escape') {
          cancelPickerCapture();
          if (pickerEl && pickerEl.open) { updatePickerPreview(); renderPenMapControls(); }
          else renderShortcutsPane();
          return;
        }
        const spec = keySpec(e); if (!spec) return;
        if (pickerTarget) { applyPickedSpec(spec); return; }
        if (capturingPenKey) { penmap[capturingPenKey] = 'custom'; penmap[capturingPenKey + 'Key'] = spec; savePenmap(); }
        else if (capturingTabletIdx >= 0) { tabletmap[capturingTabletIdx].key = spec; saveTabletmap(); }
        capturingPenKey = null; capturingTabletIdx = -1; capturingPenPrev = null; renderShortcutsPane(); return;
      }
      if (capturingAction) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.key === 'Escape') { capturingAction = null; renderShortcutsPane(); return; }
        const spec = keySpec(e); if (!spec) return;
        // quitar la tecla de cualquier otra acción para evitar duplicados
        Object.keys(keymap).forEach((id) => { if (keymap[id] === spec && id !== capturingAction) keymap[id] = ''; });
        keymap[capturingAction] = spec; capturingAction = null; saveKeymap(); renderShortcutsPane();
        toast('Atajo actualizado: ' + specLabel(spec));
        return;
      }
      if (window.__kreaSkipKeys) return;
      const t = e.target;
      if (K.isTypingTarget ? K.isTypingTarget(t) : (() => {
        const tag = t && t.tagName ? t.tagName.toLowerCase() : '';
        if (tag === 'textarea' || (t && t.isContentEditable)) return true;
        if (tag === 'input') { const ty = String(t.type || 'text').toLowerCase(); return !['range', 'checkbox', 'radio', 'color', 'button', 'submit', 'reset', 'file', 'image'].includes(ty); }
        return tag === 'select';
      })()) return;
      if (document.querySelector('dialog[open]')) return;
      const spec = keySpec(e); if (!spec) return;
      // Botones físicos de la tableta (ExpressKeys): su tecla configurada ejecuta el comando elegido.
      const tbIdx = tabletmap.findIndex((t) => t && t.key === spec && t.action && t.action !== 'none');
      if (tbIdx >= 0) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat) return;
        if (runKeyAction(tabletmap[tbIdx].action)) startKeyRepeat(tabletmap[tbIdx].action, spec, e.code || e.key || '');
        return;
      }
      let action = Object.keys(keymap).find((id) => keymap[id] === spec);
      // Ctrl+Y es alias universal de Rehacer (además de Ctrl+Mayús+Z)
      if (!action && spec === 'ctrl+y') action = 'redo';
      if (!action) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return; // una sola acción por pulsación en Deshacer/Rehacer
      if (runKeyAction(action)) startKeyRepeat(action, spec, e.code || e.key || '');
    }, true);
    // Cualquier keyup detiene la repetición (aunque se suelte Ctrl antes que la letra)
    window.addEventListener('keyup', () => { if (repeatSpec) stopKeyRepeat(); }, true);
    window.addEventListener('blur', stopKeyRepeat, true);
    // Tableta gráfica: botones del lápiz (PointerEvent)
    const seen = LS.get('krea:penSeen', null);
    document.addEventListener('krea:pen', () => { try { LS.set('krea:penSeen', Date.now()); } catch (err) {} updatePenStatus(); });
    // Antirrebote estricto por tiempo: algunos drivers de tableta emiten varios
    // pointerdown (con pointermove intermedio) por una sola pulsación física.
    let penActionAt = 0;
    window.addEventListener('contextmenu', (e) => { if (e.pointerType === 'pen' || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents === false)) e.preventDefault(); }, true);
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'pen') return;
      try {
        if (K.state) K.state.penDetected = true;
        document.dispatchEvent(new CustomEvent('krea:pen', { detail: { detected: true } }));
      } catch (err) {}
      const now = Date.now();
      if (!seen || now - (window.__kreaPenLastSeen || 0) > 1000) {
        window.__kreaPenLastSeen = now; LS.set('krea:penSeen', now); updatePenStatus(e.pressure);
      }
      let action = null, slot = '';
      const b = e.button, bs = Number(e.buttons) || 0;
      if (b === 5 || (bs & 32)) { action = penmap.eraser; slot = 'eraser'; }
      else if (b === 2 || (bs & 2)) { action = penmap.b1; slot = 'b1'; }
      else if (b === 1 || (bs & 4)) { action = penmap.b2; slot = 'b2'; }
      if (action && action !== 'none') {
        const tnow = Date.now();
        e.preventDefault(); e.stopImmediatePropagation();
        // Una sola acción por pulsación física del botón del lápiz (incluso si el
        // driver repite pointerdown/pointermove antes de 500 ms).
        if (tnow - penActionAt < 500) return;
        penActionAt = tnow;
        const ok = action === 'custom' ? !!runShortcutSpec(penmap[slot + 'Key']) : runKeyAction(action);
        if (!ok) e.stopPropagation();
      }
    }, true);
  }
  function penSeen() { try { return !!(K.state.penDetected || LS.get('krea:penSeen', null)); } catch (e) { return !!K.state.penDetected; } }
  function syncPenShortcutLock() {
    // La personalización de los botones del lápiz (acción o tecla personalizada)
    // siempre está disponible; se aplica en cuanto se use la tableta.
    renderPenMapControls();
  }
  function updatePenStatus(pressure) {
    const el = $('tabPenStatus');
    const seen = penSeen();
    if (el) {
      if (!seen) el.textContent = 'Lápiz / tableta gráfica: no detectada todavía. Toca el lienzo con el lápiz para detectarla.';
      else el.textContent = 'Lápiz / tableta gráfica detectada' + (typeof pressure === 'number' ? ` (presión ${pressure.toFixed(2)})` : '') + '. Los botones del lápiz se mapean abajo.';
    }
    renderPenMapControls();
  }
  function renderShortcutsPane() {
    const pane = document.querySelector('#settingsDialog .settings-pane[data-span="shortcuts"]');
    if (pane) {
      const list = $('keymapList');
      if (list) {
        const groups = {};
        KEY_ACTIONS.forEach(([id, label, , group]) => { (groups[group] = groups[group] || []).push([id, label]); });
        list.innerHTML = Object.entries(groups).map(([group, items]) => `<div class="km-group-title">${group}</div>${items.map(([id, label]) => `<div class="km-row"><span class="km-label">${label}</span><kbd class="km-key${capturingAction === id ? ' capturing' : ''}" data-km-key="${id}">${capturingAction === id ? 'Pulsa una tecla…' : specLabel(keymap[id])}</kbd><button type="button" class="km-edit" data-km-action="${id}">Cambiar</button></div>`).join('')}`).join('');
      }
    }
    renderPenMapControls();
    updatePenStatus();
  }
  function buildShortcutsPane() {
    const dlg = $('settingsDialog'), panes = dlg && dlg.querySelector('.settings-panes');
    if (!panes) return false;
    if (dlg.querySelector('.settings-pane[data-span="shortcuts"]')) return true;
    panes.insertAdjacentHTML('beforeend', `
      <section class="settings-pane" data-span="shortcuts">
        <h3>Atajos de tableta gráfica y PC</h3>
        <div class="settings-card">
          <p class="tab-pen-status" id="tabPenStatus">Lápiz / tableta gráfica: no detectada todavía.</p>
          <p class="penmap-status" data-penmap-status></p>
          <div class="penmap-grid" id="penmapGrid">
            <label class="penmap-row"><span>Botón 1 del lápiz</span><select data-penmap-slot="b1"></select></label>
            <button type="button" class="btn small penmap-key-btn" data-penmap-key="b1">Asignar tecla…</button>
            <label class="penmap-row"><span>Botón 2 del lápiz</span><select data-penmap-slot="b2"></select></label>
            <button type="button" class="btn small penmap-key-btn" data-penmap-key="b2">Asignar tecla…</button>
            <label class="penmap-row"><span>Goma del lápiz</span><select data-penmap-slot="eraser"></select></label>
            <button type="button" class="btn small penmap-key-btn" data-penmap-key="eraser">Asignar tecla…</button>
          </div>
          <button type="button" class="btn small" data-penmap-reset>Restablecer botones del lápiz</button>
          <p class="settings-note">Puedes elegir una acción para cada botón del lápiz o pulsar «Asignar tecla…» para elegir una tecla/signo/comando de la lista o detectar una tecla física. Se guarda solo en este dispositivo.</p>
        </div>
        <div class="settings-card tablet-buttons-card">
          <div class="km-head"><strong>Botones de la tableta (ExpressKeys)</strong><button type="button" class="km-reset" data-tablet-reset>Restablecer</button></div>
          <p class="penmap-status" data-tablet-status></p>
          <div class="penmap-grid" data-tablet-buttons></div>
          <p class="settings-note">Configura hasta 8 botones físicos de tu tableta: elige su comando y asígnale la tecla que emite el botón (detectándola o desde la lista). En Android/tableta puedes usar la lista sin teclado; en PC normalmente no es necesario si ya usas los atajos de teclado.</p>
        </div>
        <div class="settings-card">
          <div class="km-head"><strong>Atajos de teclado (PC)</strong><button type="button" class="km-reset" id="keymapReset">Restablecer atajos</button></div>
          <div id="keymapList" class="keymap-list"></div>
        </div>
      </section>`);
    $('keymapList')?.addEventListener('click', (e) => { const b = e.target.closest('[data-km-action]'); if (!b) return; capturingAction = b.dataset.kmAction; capturingPenKey = null; renderShortcutsPane(); });
    $('keymapReset')?.addEventListener('click', () => { keymap = Object.assign({}, KEY_DEFAULTS); saveKeymap(); capturingAction = null; renderShortcutsPane(); toast('Atajos restablecidos'); });
    renderShortcutsPane();
    return true;
  }
  let penUiRetries = 0;
  function ensurePenUI() {
    const built = buildShortcutsPane();
    renderShortcutsPane();
    return built;
  }

  // =========================================================================
  // Init
  // =========================================================================
  function init() {
    ensureToolState(); ensureFillBar(); bindStabilizerV2(); bindKeymap(); ensurePenUI();
    // La ventana de Ajustes se construye de forma diferida: reintentar hasta insertar la sección de atajos.
    const retryPenUI = () => { if (ensurePenUI()) return; if (++penUiRetries < 40) setTimeout(retryPenUI, 50); };
    setTimeout(retryPenUI, 60);
    // Delegación para todos los controles de botones del lápiz/tableta (Lápiz y Atajos)
    document.addEventListener('change', (e) => {
      if (!e.target || !e.target.closest) return;
      const tsel = e.target.closest('select[data-tablet-action]');
      if (tsel) {
        const i = +tsel.dataset.tabletAction;
        if (!(i >= 0 && i < TABLET_SLOTS)) return;
        tabletmap[i].action = tsel.value; saveTabletmap(); renderShortcutsPane();
        toast('Botón tableta ' + (i + 1) + ': ' + (TABLET_ACTIONS.find(([v]) => v === tsel.value) || ['', tsel.value])[1]);
        return;
      }
      const sel = e.target.closest('select[data-penmap-slot]');
      if (!sel) return;
      const k = sel.dataset.penmapSlot; if (!(k in PEN_SLOT_LABEL)) return;
      penmap[k] = sel.value; savePenmap();
      capturingPenPrev = null;
      if (penmap[k] === 'custom') { openKeyPicker({ type: 'pen', slot: k }); return; }
      renderShortcutsPane();
      toast(PEN_SLOT_LABEL[k] + ': ' + (PEN_ACTIONS.find(([v]) => v === penmap[k]) || ['', penmap[k]])[1]);
    });
    document.addEventListener('click', (e) => {
      if (!e.target || !e.target.closest) return;
      const tKeyBtn = e.target.closest('[data-tablet-key]');
      if (tKeyBtn) {
        const i = +tKeyBtn.dataset.tabletKey;
        if (i >= 0 && i < TABLET_SLOTS) openKeyPicker({ type: 'tablet', index: i });
        return;
      }
      if (e.target.closest('[data-tablet-reset]')) {
        tabletmap = Array.from({ length: TABLET_SLOTS }, () => ({ action: 'none', key: '' })); saveTabletmap();
        capturingTabletIdx = -1; renderShortcutsPane(); toast('Botones de la tableta restablecidos');
        return;
      }
      const keyBtn = e.target.closest('[data-penmap-key]');
      if (keyBtn) {
        const k = keyBtn.dataset.penmapKey; if (!(k in PEN_SLOT_LABEL)) return;
        openKeyPicker({ type: 'pen', slot: k });
        return;
      }
      if (e.target.closest('[data-penmap-reset]')) {
        penmap = Object.assign({}, PEN_DEFAULTS); savePenmap(); capturingPenKey = null;
        renderShortcutsPane();
        toast('Botones del lápiz restablecidos');
      }
    });
    // Barra de Relleno / Varita según la herramienta activa
    document.addEventListener('krea:tool', () => setTimeout(syncFillBar, 20));
    document.addEventListener('krea:render', () => { if (fillBarTool()) syncFillBar(); });
    $('railLayersBtn')?.addEventListener('click', () => setTimeout(() => $('fillBar')?.classList.add('hidden'), 0));
    // El panel de capas tapa la barra contextual: ocultarla mientras el panel está abierto
    const sb = $('sidebarPanel'); if (sb) new MutationObserver(() => syncFillBar()).observe(sb, { attributes: true, attributeFilter: ['class'] });
    document.querySelectorAll('.bottombar button').forEach((b) => b.addEventListener('click', () => setTimeout(syncFillBar, 30)));
    document.addEventListener('krea:editor', () => setTimeout(syncFillBar, 50));
    // Sustituir la apertura del manuscrito de manga por la hoja v2
    const hookReskin = () => { if (window.KreaReskin) window.KreaReskin.openMangaConfig = openMangaConfig; };
    hookReskin(); setTimeout(hookReskin, 100); setTimeout(hookReskin, 800);
    // Si el diálogo viejo se inyectó antes, se reemplaza al abrir
    const mo = new MutationObserver(() => { const old = $('mangaConfigDialog'); if (old && old.dataset.v2 !== '1') ensureMangaDialog(); });
    mo.observe(document.body, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

  window.KreaTools = { openGridConfig, openMangaConfig, syncFillBar, openFillSettings, syncStabFade, renderShortcutsPane, ensurePenUI, getKeymap: () => Object.assign({}, keymap), getPenmap: () => Object.assign({}, penmap) };
})();
