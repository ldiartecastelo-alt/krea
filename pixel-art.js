(() => {
  'use strict';
  // =========================================================================
  // Modo Pixel Art (original, inspirado en flujos de ibisPaint y editores de
  // sprites): muestreo nearest-neighbor, sin antialias, cuadrícula rígida,
  // paleta indexada, intercambio primario/secundario y exportación limpia.
  // =========================================================================
  const K = window.Krea, U = window.KreaUI;
  if (!K || !U) return;
  const $ = U.$;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const PIXEL_INIT = {
    mode: 'pixel_static', hasTimeline: false, typography: 'pixel_ibis',
    placement: 'new_canvas_modal_near_custom_brush_pattern', sampling: 'nearest-neighbor',
    antialiasing: false, pixelPerfect: true, grid: { enabled: true, snap: 'pixel' },
    palette: { indexed: true, swapPrimarySecondary: true },
    exportPresets: ['png_scaled', 'gif', 'spritesheet_clean']
  };
  // Paletas originales de 16 colores (sin copiar assets de terceros)
  const PALETTES = {
    'Básica': ['#0b0d10','#ffffff','#7b8089','#c3c8d0','#e5484d','#ff8a3d','#ffd23f','#6bd968','#1fa971','#3aa0ff','#3157c9','#8e5cf7','#d65cd6','#f59ac1','#8b5e3c','#f2d2a9'],
    'Pastel': ['#2b2d42','#fff6e5','#ffd6e0','#ffb3c6','#ff8fab','#cdeac0','#a8dadc','#90e0ef','#b8c0ff','#cdb4db','#e0c3fc','#fef9c3','#fde2e4','#d8f3dc','#caf0f8','#e9d8a6'],
    'Cálida': ['#1a0f0a','#fff3e0','#ffcc80','#ffb74d','#ff9800','#f57c00','#e65100','#bf360c','#ffd54f','#ffe082','#ffab91','#ff7043','#d84315','#8d6e63','#5d4037','#f8bbd0'],
    'Fría': ['#08131f','#f0fbff','#caf0f8','#90e0ef','#48cae4','#00b4d8','#0096c7','#0077b6','#023e8a','#1d3557','#457b9d','#a8dadc','#bde0fe','#a2d2ff','#cdb4db','#e0e1dd'],
    'Monocromo': ['#000000','#141414','#282828','#3d3d3d','#525252','#666666','#7a7a7a','#8f8f8f','#a3a3a3','#b8b8b8','#cccccc','#d9d9d9','#e6e6e6','#f0f0f0','#fafafa','#ffffff']
  };
  let active = false, mode = null, gridOn = true, pixelPerfect = true, paletteName = 'Básica', palette = PALETTES['Básica'].slice();
  let secondaryColor = '#ffffff', savedBrush = null, beforePixelState = null;

  function stateJSON() {
    const s = JSON.parse(JSON.stringify(PIXEL_INIT));
    s.mode = mode || 'pixel_static';
    s.hasTimeline = s.mode === 'pixel_anim';
    s.grid = { enabled: gridOn, snap: 'pixel' };
    s.palette = { indexed: true, name: paletteName, colors: palette.slice(), swapPrimarySecondary: true };
    s.antialiasing = false; s.pixelPerfect = !!pixelPerfect; s.active = !!active;
    return s;
  }
  function primaryColor() { return (K.state && K.state.color) || '#0b0d10'; }
  function setPrimary(hex) { if (hex) K.setColor(hex); syncDock(); }
  function setSecondary(hex) { secondaryColor = hex || '#ffffff'; syncDock(); }
  function swapColors() { const p = primaryColor(); K.setColor(secondaryColor); secondaryColor = p; syncDock(); }
  function savePalette() { LS.set('krea:pixelPalette', { name: paletteName, colors: palette, secondary: secondaryColor }); }
  function loadPalette() {
    const saved = LS.get('krea:pixelPalette', null);
    if (saved && Array.isArray(saved.colors) && saved.colors.length >= 4 && saved.colors.every((c) => /^#[0-9a-f]{6}$/i.test(c))) {
      palette = saved.colors.slice(0, 32); paletteName = saved.name || 'Personalizada';
      if (/^#[0-9a-f]{6}$/i.test(saved.secondary || '')) secondaryColor = saved.secondary;
    }
  }

  // Iconos pixel-art propios (SVG de bloques, sin assets externos)
  // Iconos pixel-art originales (mapas 16x16 -> SVG de bloques nítidos)
  const PX_MAPS = {
    pencil: ['................','...........###..','..........#####.','.........####...','........####....','.......####.....','......####......','.....####.......','....####........','...####.........','..####..........','.####...........','..##............','.#..............','................','................'],
    eraser: ['................','................','.......#####....','......#######...','.....#########..','....###########.','...####....####.','..####......###.','.####........##.','..####......###.','...####....####.','....##########..','....########....','................','................','................'],
    eyedropper: ['................','...........###..','..........#####.','.........#######','........#####...','.......####.....','......####......','.....####.......','....####........','...####.........','..####..........','.####...........','.###............','..#.............','................','................'],
    bucket: ['................','.....#####......','....#######.....','...#########....','..###########...','..###########...','..###########...','...#########....','....#######.....','....#######.....','...#########....','..####...####...','..###.....###...','................','................','................'],
    line: ['................','................','.............##.','............###.','...........###..','..........###...','.........###....','........###.....','.......###......','......###.......','.....###........','....###.........','...###..........','..##............','................','................'],
    rect: ['................','................','..############..','..############..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..############..','..############..','................','................'],
    ellipse: ['................','................','.....######.....','...##########...','..############..','..###......###..','.###........###.','.###........###.','.###........###.','.###........###.','..###......###..','..############..','...##########...','.....######.....','................','................'],
    select: ['................','..###..##..###..','..###..##..###..','..##........##..','..##........##..','..##........##..','..#..........#..','..##........##..','..#..........#..','..##........##..','..##........##..','..##........##..','..###..##..###..','..###..##..###..','................','................'],
    move: ['.......##.......','......####......','.....######.....','....########....','.......##.......','.......##.......','..##...##...##..','.####..##..####.','######.##.######','..##...##...##..','.......##.......','.......##.......','....########....','.....######.....','......####......','.......##.......'],
    grid: ['................','..############..','..##..##..##.#..','..##..##..##.#..','..############..','..##..##..##.#..','..##..##..##.#..','..############..','..##..##..##.#..','..##..##..##.#..','..############..','..##..##..##.#..','..##..##..##.#..','..############..','................','................'],
    swap: ['................','...##.....###...','..####...#####..','.######.######..','..####..#####...','...##....###....','....#.....#.....','................','.....###....##..','....#####..####.','...######.######','....####..####..','.....###...##...','................','................','................'],
    plus: ['................','.......##.......','.......##.......','.......##.......','.......##.......','.......##.......','...##########...','...##########...','...##########...','.......##.......','.......##.......','.......##.......','.......##.......','.......##.......','................','................'],
    minus: ['................','................','................','................','................','................','...##########...','...##########...','...##########...','................','................','................','................','................','................','................'],
    close: ['................','................','..##........##..','..###......###..','...###....###...','....###..###....','.....######.....','......####......','......####......','.....######.....','....###..###....','...###....###...','..###......###..','..##........##..','................','................'],
    undo: ['................','................','.....###........','....#####.......','...#######......','..####.###......','..........###...','..........###...','..........###...','..###########...','..###########...','...#########....','....#######.....','.....#####......','................','................'],
    redo: ['................','................','........###.....','.......#####....','......#######...','......###.####..','...###..........','...###..........','...###..........','...###########..','...###########..','....#########...','.....#######....','......#####.....','................','................'],
    layers: ['................','.......##.......','......####......','.....######.....','....########....','...##########...','..############..','...##########...','....########....','.....######.....','......####......','.......##.......','................','................','................','................'],
    size: ['................','..############..','..############..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..##........##..','..############..','..############..','................','................'],
    onion: ['................','......####......','....########....','...##########...','..###..##..###..','..##...##...##..','..##...##...##..','..###..##..###..','...##########...','....########....','......####......','................','...##......##...','...##......##...','................','................'],
    save: ['................','..############..','..##........##..','..##..####..##..','..##..####..##..','..##........##..','..############..','..############..','..##........##..','..##..##....##..','..##..##....##..','..##..##....##..','..############..','..############..','................','................'],
  };
  const PX_ICON = {};
  Object.keys(PX_MAPS).forEach((k) => { PX_ICON[k] = PX_MAPS[k].map((row, y) => row.split('').map((c, x) => c === '#' ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : '').join('')).join(''); });
  function pxSvg(name, cls) { return `<svg class="px-ico${cls ? ' ' + cls : ''}" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" shape-rendering="crispEdges">${PX_ICON[name] || PX_ICON.pencil}</svg>`; }
  function hexToRgb(hex) { const h = String(hex || '#000000').replace('#', ''); const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6); return [parseInt(n.slice(0, 2), 16) || 0, parseInt(n.slice(2, 4), 16) || 0, parseInt(n.slice(4, 6), 16) || 0]; }
  function rgbToHex(r, g, b) { return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
  function rgbToHsv(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h /= 6; if (h < 0) h += 1; } return [h, mx ? d / mx : 0, mx]; }
  function hsvToRgb(h, s, v) { const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s); let r = 0, g = 0, b = 0; switch (i % 6) { case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break; case 2: r = p; g = v; b = t; break; case 3: r = p; g = q; b = v; break; case 4: r = t; g = p; b = v; break; default: r = v; g = p; b = q; } return [r * 255, g * 255, b * 255]; }
  let pickerHue = 0, pickerDragging = false;
  let pxPickerSig = '';
  function drawPixelColorPicker() {
    const sv = $('pxSv'), hueCv = $('pxHue'); if (!sv || !hueCv) return;
    const sig = primaryColor() + '|' + pickerHue + '|' + (pickerDragging ? '1' : '0') + '|' + sv.width + 'x' + sv.height;
    if (sig === pxPickerSig && sv.dataset.drawn === '1') return; pxPickerSig = sig; sv.dataset.drawn = '1';
    const p = primaryColor(); const [pr, pg, pb] = hexToRgb(p); const [ph, ps, pv] = rgbToHsv(pr, pg, pb);
    if (!pickerDragging) pickerHue = ph;
    const sctx = sv.getContext('2d'), w = sv.width, h = sv.height;
    const base = hsvToRgb(pickerHue, 1, 1); const rgb = (a) => `rgb(${a.map((v) => Math.round(v)).join(',')})`;
    const gH = sctx.createLinearGradient(0, 0, w, 0); gH.addColorStop(0, '#ffffff'); gH.addColorStop(1, rgb(base)); sctx.fillStyle = gH; sctx.fillRect(0, 0, w, h);
    const gV = sctx.createLinearGradient(0, 0, 0, h); gV.addColorStop(0, 'rgba(0,0,0,0)'); gV.addColorStop(1, '#000000'); sctx.fillStyle = gV; sctx.fillRect(0, 0, w, h);
    const mx = Math.round(ps * (w - 1)), my = Math.round((1 - pv) * (h - 1));
    sctx.strokeStyle = '#ffffff'; sctx.lineWidth = 2; sctx.strokeRect(mx - 3, my - 3, 6, 6); sctx.strokeStyle = '#111315'; sctx.lineWidth = 1; sctx.strokeRect(mx - 4, my - 4, 8, 8);
    const hctx = hueCv.getContext('2d'), hw = hueCv.width, hh = hueCv.height;
    const gh = hctx.createLinearGradient(0, 0, hw, 0); for (let i = 0; i <= 6; i++) gh.addColorStop(i / 6, rgb(hsvToRgb((i / 6) % 1, 1, 1))); hctx.fillStyle = gh; hctx.fillRect(0, 0, hw, hh);
    const hx = Math.round(pickerHue * (hw - 1)); hctx.fillStyle = '#ffffff'; hctx.fillRect(hx - 1, 0, 3, hh); hctx.fillStyle = '#111315'; hctx.fillRect(hx, 1, 1, hh - 2);
    const rr = $('pxR'), gg = $('pxG'), bb = $('pxB');
    if (rr) rr.value = pr; if (gg) gg.value = pg; if (bb) bb.value = pb;
    if ($('pxRVal')) $('pxRVal').textContent = pr; if ($('pxGVal')) $('pxGVal').textContent = pg; if ($('pxBVal')) $('pxBVal').textContent = pb;
  }
  function bindPixelColorPicker() {
    const sv = $('pxSv'), hueCv = $('pxHue'); if (!sv || sv.dataset.bound) return; sv.dataset.bound = '1';
    const applySV = (e) => { const r = sv.getBoundingClientRect(); const s = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1), v = 1 - clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1); const rgb = hsvToRgb(pickerHue, s, v); K.setColor(rgbToHex(rgb[0], rgb[1], rgb[2])); drawPixelColorPicker(); };
    sv.addEventListener('pointerdown', (e) => { pickerDragging = true; try { sv.setPointerCapture(e.pointerId); } catch (err) {} applySV(e); });
    sv.addEventListener('pointermove', (e) => { if (pickerDragging) applySV(e); });
    const end = () => { pickerDragging = false; }; sv.addEventListener('pointerup', end); sv.addEventListener('pointercancel', end);
    const applyHue = (e) => { const r = hueCv.getBoundingClientRect(); pickerHue = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1); const p = primaryColor(); const [pr, pg, pb] = hexToRgb(p); const [, s, v] = rgbToHsv(pr, pg, pb); const rgb = hsvToRgb(pickerHue, s, v); K.setColor(rgbToHex(rgb[0], rgb[1], rgb[2])); drawPixelColorPicker(); };
    let hdrag = false; hueCv.addEventListener('pointerdown', (e) => { hdrag = true; try { hueCv.setPointerCapture(e.pointerId); } catch (err) {} applyHue(e); }); hueCv.addEventListener('pointermove', (e) => { if (hdrag) applyHue(e); }); const hend = () => { hdrag = false; }; hueCv.addEventListener('pointerup', hend); hueCv.addEventListener('pointercancel', hend);
    ['pxR', 'pxG', 'pxB'].forEach((id) => $(id)?.addEventListener('input', () => {
      const r = +($('pxR')?.value || 0), g = +($('pxG')?.value || 0), b = +($('pxB')?.value || 0);
      K.setColor(rgbToHex(r, g, b)); drawPixelColorPicker();
    }));
  }

  // Un solo tipo de pincel en Pixel Art: lápiz duro cuadrado sin antialias.
  function ensurePixelBrushUI() {
    if ($('pixelBrushOnly')) return;
    const panel = document.querySelector('#panelSettings .brush-window');
    if (!panel) return;
    panel.insertAdjacentHTML('afterbegin', `
      <div id="pixelBrushOnly" class="pixel-brush-only" aria-label="Pincel Pixel">
        <div class="pbo-card">
          <div class="pbo-preview"><canvas id="pboPreview" width="300" height="86"></canvas></div>
          <div class="pbo-name"><strong>Pincel Pixel</strong><small>Único pincel del modo Pixel Art</small></div>
          <div class="pbo-row"><span>Tamaño</span><output id="pboSizeVal">1 px</output></div>
          <div class="pbo-ctl">
            <button type="button" id="pboMinus" aria-label="Reducir tamaño">−</button>
            <input type="range" id="pboSize" min="1" max="32" step="1" value="1" aria-label="Tamaño del pincel pixel">
            <button type="button" id="pboPlus" aria-label="Aumentar tamaño">+</button>
          </div>
          <label class="pbo-check"><input type="checkbox" id="pboPerfect" checked><span>Pixel-perfect (sin antialias ni suavizado)</span></label>
          <p class="pbo-note">Lápiz duro cuadrado · coordenadas a píxel · sin presión, temblor ni patrón</p>
        </div>
      </div>`);
    const setSize = (v) => {
      const n = clamp(Math.round(+v || 1), 1, 32);
      const o = K.currentBrushOptions ? K.currentBrushOptions() : null;
      if (o) { o.size = n; o.hardness = 1; o.shape = 'square'; o.antialias = false; o.spacing = 1; o.pressure = false; o.fixedThickness = true; }
      const sl = $('pboSize'), out = $('pboSizeVal');
      if (sl) { sl.value = String(n); sl.style.setProperty('--fill', ((n - 1) / 31 * 100) + '%'); }
      if (out) out.textContent = n + ' px';
      try { K.syncToolSliders(); } catch (e) {}
      drawPixelBrushPreview();
    };
    $('pboSize')?.addEventListener('input', (e) => setSize(e.target.value));
    $('pboMinus')?.addEventListener('click', () => setSize(+(($('pboSize') || {}).value || 1) - 1));
    $('pboPlus')?.addEventListener('click', () => setSize(+(($('pboSize') || {}).value || 1) + 1));
    $('pboPerfect')?.addEventListener('change', (e) => { pixelPerfect = !!e.target.checked; K.state.pixelPerfect = pixelPerfect; if (K.state.doc) K.state.doc.pixelArt = stateJSON(); syncDock(); saveState(); });
    window.addEventListener('krea:pixel-sync', () => syncPixelBrushUI());
  }
  function drawPixelBrushPreview() {
    const cv = $('pboPreview'); if (!cv) return;
    const ctx = cv.getContext('2d'); const w = cv.width, h = cv.height;
    const o = K.currentBrushOptions ? K.currentBrushOptions() : { size: 1 };
    const sz = clamp(Math.round(o.size || 1), 1, 32);
    const cell = Math.max(2, Math.floor(h / 28));
    ctx.clearRect(0, 0, w, h);
    // Damero pixelado
    for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) { ctx.fillStyle = ((x / cell + y / cell) % 2 === 0) ? '#f4f5f6' : '#dfe2e5'; ctx.fillRect(x, y, cell, cell); }
    // Trazo escalonado pixel art
    ctx.fillStyle = primaryColor();
    const steps = 12, pad = 12, span = w - pad * 2;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1); const x = Math.round((pad + span * t) / cell) * cell;
      const y = Math.round((h / 2 + Math.sin(t * Math.PI * 2.1) * h * 0.22) / cell) * cell;
      const half = Math.floor(sz / 2); const s = sz * cell;
      ctx.fillRect(Math.round(x / cell) * cell - (sz % 2 ? 0 : half * cell), y - (sz % 2 ? 0 : half * cell), Math.max(cell, s), Math.max(cell, s));
    }
  }
  function syncPixelBrushUI() {
    const box = $('pixelBrushOnly'); if (!box) return;
    document.documentElement.classList.toggle('pixel-mode', !!active);
    if (!active) { box.classList.remove('on'); return; }
    ensurePixelBrushUI();
    const o = K.currentBrushOptions ? K.currentBrushOptions() : { size: 1 };
    const n = clamp(Math.round(o.size || 1), 1, 32);
    const sl = $('pboSize'), out = $('pboSizeVal');
    if (sl) { sl.value = String(n); sl.style.setProperty('--fill', ((n - 1) / 31 * 100) + '%'); }
    if (out) out.textContent = n + ' px';
    const cb = $('pboPerfect'); if (cb) cb.checked = !!pixelPerfect;
    drawPixelBrushPreview();
  }
  let pixelFitTimer = 0;
  function fitPixelCanvas() {
    if (!active || !K.state.doc) return;
    const wrap = document.querySelector('.stage-wrap'); const stage = K.el && K.el.stage;
    if (!wrap || !stage) return;
    const cs = getComputedStyle(wrap);
    const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0, padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
    const availW = Math.max(32, wrap.clientWidth - padL - padR), availH = Math.max(32, wrap.clientHeight - padT - padB);
    const d = K.state.doc;
    let scale = Math.min(availW / Math.max(1, d.width), availH / Math.max(1, d.height));
    scale = clamp(scale, 0.1, 64);
    if (scale >= 1) scale = Math.max(1, Math.floor(scale)); else scale = Math.round(scale * 100) / 100;
    stage.style.width = Math.max(1, Math.round(d.width * scale)) + 'px';
    stage.style.height = Math.max(1, Math.round(d.height * scale)) + 'px';
    try { K.setViewFromNative(1, 0, 0, 0); } catch (e) { try { K.resetViewTransform(); } catch (e2) {} }
    syncDock();
  }
  function schedulePixelFit(delay) {
    if (pixelFitTimer) clearTimeout(pixelFitTimer);
    pixelFitTimer = setTimeout(() => { pixelFitTimer = 0; fitPixelCanvas(); }, delay == null ? 40 : delay);
  }
  function pixelZoomBy(factor) {
    if (!active) return;
    const z = clamp((K.viewZoom || 1) * factor, 0.1, 64);
    try { K.setViewFromNative(z, K.viewPanX || 0, K.viewPanY || 0, K.viewRot || 0); } catch (e) {}
    syncDock();
  }

  function clearPixelAnimBar() {
    const bar = document.getElementById('animBar'); if (!bar) return;
    ['left','right','bottom','top','width','max-width','height','max-height','transform','position','display','flex-direction','z-index','border-radius'].forEach((k) => bar.style.removeProperty(k));
  }
  function layoutPixelAnimBar() {
    const bar = document.getElementById('animBar'); if (!bar) return;
    if (!active || mode !== 'pixel_anim') return;
    const w = window.innerWidth, h = window.innerHeight;
    const set = (k, v) => bar.style.setProperty(k, v, 'important');
    if (w <= 759 && h >= w) {
      set('left', '0'); set('right', '0'); set('bottom', 'calc(22px + 34px + 36dvh)'); set('height', '86px'); set('max-height', '86px');
    } else if (w <= 950 && w > h && h <= 540) {
      set('left', '158px'); set('right', '36px'); set('bottom', '18px'); set('height', '74px'); set('max-height', '74px');
    } else if (w < 1200) {
      const dockW = (w <= 759) ? 0 : (h >= w ? 184 : 192);
      set('left', dockW + 'px'); set('right', '42px'); set('bottom', '22px'); set('height', '94px'); set('max-height', '94px');
    } else {
      set('left', '230px'); set('right', '42px'); set('bottom', '22px'); set('height', '96px'); set('max-height', '96px');
    }
    set('top', 'auto'); set('width', 'auto'); set('max-width', 'none'); set('transform', 'none'); set('position', 'fixed'); set('display', 'flex');
    set('flex-direction', 'column'); set('z-index', '4400'); set('border-radius', '0');
  }

  function ensureDock() {
    if ($('pixelDock')) return;
    const railTools = [
      ['brush', '', 'pencil', 'Lápiz (B)'], ['eraser', '', 'eraser', 'Borrador (E)'], ['eyedropper', '', 'eyedropper', 'Cuentagotas (I)'],
      ['bucket', '', 'bucket', 'Relleno (G)'], ['shape', 'line', 'line', 'Línea'], ['shape', 'rect', 'rect', 'Rectángulo'],
      ['shape', 'ellipse', 'ellipse', 'Elipse'], ['rect', '', 'select', 'Selección rectangular'], ['transform', '', 'move', 'Mover capa']
    ];
    document.body.insertAdjacentHTML('beforeend', `
      <aside id="pixelDock" class="pixel-dock pixel-font" aria-label="Paleta y capas Pixel Art">
        <div class="px-head">
          <span class="px-badge" id="pxModeBadge">PIXEL ART</span>
          <span class="px-head-title" id="pxDockTitle">Herramientas</span>
        </div>
        <div class="px-body">
          <div class="px-sec-head"><span>Paleta indexada</span><button type="button" id="pxPaletteToggle" class="px-mini-btn" title="Mostrar u ocultar paleta">▾</button></div>
          <div class="px-pal-bar">
            <select id="pxPaletteSel" aria-label="Paleta indexada"></select>
            <button type="button" id="pxAddColor" title="Añadir color primario">${pxSvg('plus')}</button>
          </div>
          <div class="px-palette" id="pxPalette" role="listbox" aria-label="Paleta indexada"></div>
          <div class="px-colors" aria-label="Color primario y secundario">
            <button type="button" id="pxPrimary" class="px-swatch px-main" title="Color primario"></button>
            <button type="button" id="pxSwap" class="px-swap" title="Intercambiar primario y secundario (X)">${pxSvg('swap')}</button>
            <button type="button" id="pxSecondary" class="px-swatch px-main" title="Color secundario"></button>
            <button type="button" id="pxColorToggle" class="px-color-toggle" title="Mostrar u ocultar selector de color" aria-expanded="false">Color</button>
          </div>
          <div class="px-picker">
            <canvas id="pxSv" width="176" height="92" aria-label="Selector de saturación y valor"></canvas>
            <canvas id="pxHue" width="176" height="14" aria-label="Tono"></canvas>
          </div>
          <div class="px-rgb">
            <label><span>R</span><input type="range" id="pxR" min="0" max="255" step="1"><output id="pxRVal">0</output></label>
            <label><span>G</span><input type="range" id="pxG" min="0" max="255" step="1"><output id="pxGVal">0</output></label>
            <label><span>B</span><input type="range" id="pxB" min="0" max="255" step="1"><output id="pxBVal">0</output></label>
          </div>
          <div class="px-sec-head"><span>Capas</span><span class="px-layer-actions"><button type="button" id="pxLayerAdd" title="Añadir capa">${pxSvg('plus')}</button><button type="button" id="pxLayerDup" title="Duplicar capa">${pxSvg('layers')}</button><button type="button" id="pxLayerDel" title="Eliminar capa">${pxSvg('minus')}</button></span></div>
          <div id="pxLayerList" class="px-layers"></div>
        </div>
      </aside>
      <aside id="pxToolRail" class="px-tool-rail hidden" role="toolbar" aria-label="Herramientas Pixel Art">
        ${railTools.map(([tool, shape, ico, label]) => `<button type="button" data-px-tool="${tool}"${shape ? ` data-px-shape="${shape}"` : ''} title="${label}" aria-label="${label}">${pxSvg(ico)}</button>`).join('')}
      </aside>
      <header id="pixelTopBar" class="pixel-topbar pixel-font hidden" role="menubar" aria-label="Menú Pixel Art">
        <span class="px-window-title" id="pxWindowTitle">Sprite_0001.ase</span>
        <nav class="px-menus" aria-label="Menús">
          <div class="px-menu-wrap"><button type="button" data-px-menu="file" role="menuitem">Archivo</button><div class="px-menu" data-px-menu-panel="file">
            <button type="button" data-px-act="new">Nuevo lienzo</button>
            <button type="button" data-px-export="png1">Exportar PNG 1×</button>
            <button type="button" data-px-export="png2">Exportar PNG 2×</button>
            <button type="button" data-px-export="png4">Exportar PNG 4×</button>
            <button type="button" data-px-export="png8">Exportar PNG 8×</button>
            <button type="button" data-px-export="gif">Exportar GIF animado</button>
            <button type="button" data-px-export="sheet" class="px-sheet-opt">Hoja de sprites PNG</button>
            <button type="button" data-px-act="exit">Salir del modo Pixel Art</button>
          </div></div>
          <div class="px-menu-wrap"><button type="button" data-px-menu="edit" role="menuitem">Editar</button><div class="px-menu" data-px-menu-panel="edit">
            <button type="button" data-px-act="pixel-res">Cambiar resolución de píxeles…</button>
            <button type="button" data-px-act="undo">Deshacer</button>
            <button type="button" data-px-act="redo">Rehacer</button>
          </div></div>
          <div class="px-menu-wrap"><button type="button" data-px-menu="sprite" role="menuitem">Sprite</button><div class="px-menu" data-px-menu-panel="sprite">
            <button type="button" data-px-act="canvas-size">Tamaño del lienzo…</button>
            <button type="button" data-px-act="grid">Cuadrícula de píxeles</button>
            <button type="button" data-px-act="perfect">Pixel-perfect</button>
          </div></div>
          <div class="px-menu-wrap"><button type="button" data-px-menu="layer" role="menuitem">Capa</button><div class="px-menu" data-px-menu-panel="layer">
            <button type="button" data-px-act="layer-add">Añadir capa</button>
            <button type="button" data-px-act="layer-dup">Duplicar capa</button>
            <button type="button" data-px-act="layer-del">Eliminar capa</button>
          </div></div>
          <div class="px-menu-wrap"><button type="button" data-px-menu="frame" role="menuitem">Fotograma</button><div class="px-menu" data-px-menu-panel="frame">
            <button type="button" data-px-act="anim">Abrir animación / Papel cebolla</button>
          </div></div>
          <div class="px-menu-wrap"><button type="button" data-px-menu="view" role="menuitem">Ver</button><div class="px-menu" data-px-menu-panel="view">
            <button type="button" data-px-act="symmetry">Simetría espejo</button>
            <button type="button" data-px-act="reset-view">Restablecer vista</button>
          </div></div>
          <div class="px-menu-wrap"><button type="button" data-px-menu="help" role="menuitem">Ayuda</button><div class="px-menu" data-px-menu-panel="help">
            <button type="button" data-px-act="help">Atajos y ayuda</button>
          </div></div>
        </nav>
        <span id="pxContextInfo" class="px-context-info" aria-live="polite"></span>
        <span class="px-top-actions"><button type="button" id="pxTopUndo" title="Deshacer">${pxSvg('undo')}</button><button type="button" id="pxTopRedo" title="Rehacer">${pxSvg('redo')}</button><button type="button" id="pxTopExit" class="px-top-exit" title="Salir del modo Pixel Art">SALIR</button></span>
      </header>`);
    const dock = $('pixelDock');
    if (!$('pixelStatusBar')) document.body.insertAdjacentHTML('beforeend', '<div id="pixelStatusBar" class="pixel-statusbar pixel-font"><span id="pxStatusText">Sprite-001 · 64 × 64 · 100%</span><span class="px-zoom-ctl"><button type="button" id="pxZoomOut" title="Alejar">−</button><button type="button" id="pxZoomFit" title="Ajustar a pantalla">FIT</button><button type="button" id="pxZoomIn" title="Acercar">+</button></span></div>');
    bindPixelColorPicker();
    $('pxZoomIn')?.addEventListener('click', () => pixelZoomBy(2));
    $('pxZoomOut')?.addEventListener('click', () => pixelZoomBy(0.5));
    $('pxZoomFit')?.addEventListener('click', () => fitPixelCanvas());
    window.addEventListener('resize', () => { if (active) { schedulePixelFit(60); layoutPixelAnimBar(); } });
    $('pxToolRail')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-px-tool]'); if (!b) return;
      try {
        if (b.dataset.pxShape) { K.setTool('shape'); if (K.state.shape) K.state.shape.type = b.dataset.pxShape; }
        else K.setTool(b.dataset.pxTool);
      } catch (err) {}
      syncDock();
    });
    // Barra superior estilo Aseprite: menús funcionales (sin stubs)
    const closePxMenus = () => { document.querySelectorAll('#pixelTopBar .px-menu-wrap.open').forEach((w) => w.classList.remove('open')); };
    $('pixelTopBar')?.addEventListener('click', (e) => {
      const mb = e.target.closest('[data-px-menu]');
      if (mb) { e.stopPropagation(); const wrap = mb.closest('.px-menu-wrap'); const was = wrap.classList.contains('open'); closePxMenus(); if (!was) wrap.classList.add('open'); return; }
      const ex = e.target.closest('[data-px-export]');
      if (ex) { e.stopPropagation(); closePxMenus(); const kind = ex.dataset.pxExport; if (kind.startsWith('png')) exportPngScaled(+kind.slice(3) || 1); else if (kind === 'gif') { if (window.KreaIO && KreaIO.openAnimExportDialog) KreaIO.openAnimExportDialog('gif'); } else if (kind === 'sheet') { if (window.KreaIO && KreaIO.openAnimExportDialog) KreaIO.openAnimExportDialog('sprites-png'); } return; }
      const act = e.target.closest('[data-px-act]');
      if (act) {
        e.stopPropagation(); closePxMenus();
        const a = act.dataset.pxAct;
        try {
          if (a === 'new') { exit(); K.openNewDialog && K.openNewDialog(); }
          else if (a === 'exit') exit();
          else if (a === 'pixel-res') { if (window.KreaCanvas && KreaCanvas.openResizeImage) KreaCanvas.openResizeImage(); else if (window.KreaIO && KreaIO.openCanvasDialog) KreaIO.openCanvasDialog(); }
          else if (a === 'undo') K.undo && K.undo();
          else if (a === 'redo') K.redo && K.redo();
          else if (a === 'canvas-size') { if (window.KreaIO && KreaIO.openCanvasDialog) KreaIO.openCanvasDialog(); }
          else if (a === 'grid') { gridOn = !gridOn; applyGrid(); syncDock(); }
          else if (a === 'perfect') { pixelPerfect = !pixelPerfect; K.state.pixelPerfect = pixelPerfect; if (K.state.doc) K.state.doc.pixelArt = stateJSON(); syncDock(); saveState(); }
          else if (a === 'layer-add') { K.addLayer && K.addLayer(); renderPixelLayers(); }
          else if (a === 'layer-dup') { K.duplicateLayer && K.duplicateLayer(); renderPixelLayers(); }
          else if (a === 'layer-del') { K.deleteLayer && K.deleteLayer(); renderPixelLayers(); }
          else if (a === 'anim') { if (window.KreaIO && KreaIO.openAnimation) KreaIO.openAnimation(); else if (window.KreaIO && KreaIO.startAnimationProject) KreaIO.startAnimationProject(12); }
          else if (a === 'symmetry') { const r = K.state.ruler || (K.state.ruler = {}); r.mode = r.mode === 'mirror-x' ? 'none' : 'mirror-x'; try { U.applyViewSettings(); } catch (err) {} syncDock(); }
          else if (a === 'reset-view') { K.resetViewTransform && K.resetViewTransform(); syncDock(); }
          else if (a === 'help') { const hd = document.getElementById('helpDialog'); if (hd) { try { hd.showModal(); } catch (err) {} } else { try { U.showToast('Atajos pixel: B lápiz · E borrador · G relleno · I cuentagotas · X intercambiar colores · [ ] tamaño'); } catch (err) {} } }
        } catch (err) { try { U.showToast('Acción no disponible'); } catch (e2) {} }
        return;
      }
      if (e.target.closest('#pxTopUndo')) { K.undo && K.undo(); return; }
      if (e.target.closest('#pxTopRedo')) { K.redo && K.redo(); return; }
      if (e.target.closest('#pxTopExit')) { exit(); return; }
    });
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#pixelTopBar')) closePxMenus(); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePxMenus(); }, true);
    $('pxLayerAdd')?.addEventListener('click', () => { try { K.addLayer(); } catch (e) {} pxLayersSig=''; renderPixelLayers(); });
    $('pxLayerDup')?.addEventListener('click', () => { try { K.duplicateLayer(); } catch (e) {} renderPixelLayers(); });
    $('pxLayerDel')?.addEventListener('click', () => { try { K.deleteLayer(); } catch (e) {} renderPixelLayers(); });
    $('pxCanvasSizeBtn')?.addEventListener('click', () => { try { if (window.KreaIO && KreaIO.openCanvasDialog) KreaIO.openCanvasDialog(); else if (K.openCanvasDialog) K.openCanvasDialog(); } catch (e) {} });
    document.addEventListener('krea:layers', () => { if (active) renderPixelLayers(); });
    document.addEventListener('krea:tool', () => { if (active) syncDock(); });
    $('pxExitBtn')?.addEventListener('click', () => exit());
    $('pxCollapseBtn')?.addEventListener('click', () => { dock.classList.toggle('collapsed'); $('pxCollapseBtn').textContent = dock.classList.contains('collapsed') ? '▸' : '▾'; });
    $('pxSwap')?.addEventListener('click', swapColors);
    $('pxPrimary')?.addEventListener('click', () => { try { K.setTool && 0; U.openColorWindow ? U.openColorWindow() : null; } catch (e) {} });
    $('pxSecondary')?.addEventListener('click', () => { setSecondary(primaryColor()); });
    $('pxColorToggle')?.addEventListener('click', () => {
      const d = $('pixelDock'); if (!d) return;
      const on = d.classList.toggle('show-color');
      $('pxColorToggle')?.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (on) { try { drawPixelColorPicker(); } catch (e) {} }
      setTimeout(() => { if (active) schedulePixelFit(30); }, 20);
    });
    $('pxPaletteSel')?.addEventListener('change', (e) => {
      const v = e.target.value;
      if (v === '__custom__') { paletteName = 'Personalizada'; }
      else if (PALETTES[v]) { paletteName = v; palette = PALETTES[v].slice(); }
      renderPalette(); savePalette(); syncDock();
    });
    $('pxAddColor')?.addEventListener('click', () => {
      const c = primaryColor().toLowerCase();
      if (!palette.includes(c) && palette.length < 32) { palette.push(c); paletteName = 'Personalizada'; renderPalette(); savePalette(); syncDock(); }
    });
    $('pxPaletteToggle')?.addEventListener('click', () => { $('pxPalette')?.classList.toggle('open'); });
    $('pxGridBtn')?.addEventListener('click', () => { gridOn = !gridOn; applyGrid(); syncDock(); });
    $('pxPerfectBtn')?.addEventListener('click', () => { pixelPerfect = !pixelPerfect; K.state.pixelPerfect = pixelPerfect; if (K.state.doc) K.state.doc.pixelArt = stateJSON(); syncDock(); saveState(); });
    $('pxSymBtn')?.addEventListener('click', () => {
      const r = K.state.ruler || (K.state.ruler = {});
      r.mode = r.mode === 'mirror-x' ? 'none' : 'mirror-x';
      try { U.applyViewSettings(); } catch (e) {}
      syncDock();
    });
    $('pxExportBtn')?.addEventListener('click', (e) => { e.stopPropagation(); $('pxExportMenu')?.classList.toggle('hidden'); });
    $('pxExportMenu')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-px-export]'); if (!b) return;
      $('pxExportMenu')?.classList.add('hidden');
      const kind = b.dataset.pxExport;
      if (kind.startsWith('png')) exportPngScaled(+kind.slice(3) || 1);
      else if (kind === 'gif') { if (window.KreaIO && KreaIO.openAnimExportDialog) KreaIO.openAnimExportDialog('gif'); }
      else if (kind === 'sheet') { if (window.KreaIO && KreaIO.openAnimExportDialog) KreaIO.openAnimExportDialog('sprites-png'); }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('#pxExportMenu,#pxExportBtn')) $('pxExportMenu')?.classList.add('hidden'); });
    document.addEventListener('keydown', (e) => {
      if (!active || !K.state || K.state.tool !== 'brush') return;
      const t = e.target; if (t && /^(input|textarea|select)$/i.test(t.tagName || '') || t && t.isContentEditable) return;
      if (e.key === 'x' || e.key === 'X') { e.preventDefault(); swapColors(); }
    });
    $('pxPalette')?.addEventListener('click', (e) => {
      const sw = e.target.closest('.px-pal-swatch'); if (!sw) return;
      if (e.shiftKey || e.ctrlKey || e.metaKey || e.button === 2) setSecondary(sw.dataset.color);
      else setPrimary(sw.dataset.color);
    });
    $('pxPalette')?.addEventListener('contextmenu', (e) => { e.preventDefault(); const sw = e.target.closest('.px-pal-swatch'); if (sw) setSecondary(sw.dataset.color); });
  }
  let pxLayersSig = '';
  function renderPixelLayers() {
    const box = $('pxLayerList'); if (!box || !active) return;
    const d = K.state.doc; if (!d) { box.innerHTML = ''; pxLayersSig = ''; return; }
    const sig = (d.layers || []).map((l) => l ? [l.id, l.name, l.visible === false ? 0 : 1, Math.round((l.opacity == null ? 1 : l.opacity) * 100)].join(':') : '').join('|') + '#' + d.activeLayerId;
    if (sig === pxLayersSig && box.children.length) return; pxLayersSig = sig;
    const layers = (d.layers || []).slice().reverse();
    box.innerHTML = '';
    layers.forEach((l) => {
      if (!l) return;
      const row = document.createElement('div'); row.className = 'px-layer-row' + (l.id === d.activeLayerId ? ' active' : '');
      const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'px-layer-eye'; eye.title = l.visible === false ? 'Mostrar capa' : 'Ocultar capa'; eye.textContent = l.visible === false ? '○' : '●';
      eye.addEventListener('click', (e) => { e.stopPropagation(); l.visible = l.visible === false; try { K.renderComposite && K.renderComposite(); K.updateLayerThumbnails && K.updateLayerThumbnails(); } catch (err) {} renderPixelLayers(); });
      const nm = document.createElement('button'); nm.type = 'button'; nm.className = 'px-layer-name'; nm.textContent = l.name || 'Capa'; nm.title = l.name || 'Capa';
      nm.addEventListener('click', () => { d.activeLayerId = l.id; try { K.rebuildLayerList && K.rebuildLayerList(); K.updateLayerProperties && K.updateLayerProperties(); K.renderComposite && K.renderComposite(); } catch (err) {} renderPixelLayers(); });
      const meta = document.createElement('span'); meta.className = 'px-layer-op'; meta.textContent = Math.round((l.opacity == null ? 1 : l.opacity) * 100) + '%';
      row.append(eye, nm, meta); box.appendChild(row);
    });
  }
  function renderPalette() {
    const box = $('pxPalette'); if (!box) return;
    box.innerHTML = palette.map((c, i) => `<button type="button" class="px-pal-swatch" role="option" data-color="${c}" data-index="${i}" style="background:${c}" title="${i}: ${c} (clic = primario · Mayús/clic derecho = secundario)" aria-label="Color ${i + 1} ${c}"></button>`).join('');
    const sel = $('pxPaletteSel');
    if (sel) {
      const names = Object.keys(PALETTES);
      sel.innerHTML = names.map((n) => `<option value="${n}">${n}</option>`).join('') + '<option value="__custom__">Personalizada</option>';
      sel.value = PALETTES[paletteName] ? paletteName : '__custom__';
    }
  }
  let pxStatusRaf = 0;
  function updatePixelStatus() {
    const sb = $('pixelStatusBar'); if (!sb) return;
    const d = (K.state && K.state.doc) || { name: 'Sprite-001', width: 0, height: 0 };
    const stEl = K.el && K.el.stage; const baseScale = stEl && d.width ? (parseFloat(stEl.style.width) || d.width) / d.width : 1;
    const zoom = Math.round(baseScale * (K.viewZoom || 1) * 100);
    const pp = pixelPerfect ? 'PP:ON' : 'PP:OFF';
    const gridTxt = gridOn ? 'GRID:1px' : 'GRID:OFF';
    const txt = $('pxStatusText');
    if (txt) txt.textContent = `${String(d.name || 'Sprite-001').slice(0, 22)} · ${d.width} × ${d.height} · ${zoom}% · ${pp} · ${gridTxt}${mode === 'pixel_anim' ? ' · SPRITE ANIM' : ''}`;
    sb.classList.toggle('hidden', !active);
  }
  function schedulePixelStatus() {
    if (pxStatusRaf) return;
    pxStatusRaf = requestAnimationFrame(() => { pxStatusRaf = 0; if (active) updatePixelStatus(); });
  }
  function syncDock() {
    const dock = $('pixelDock'); if (!dock) return;
    dock.classList.toggle('hidden', !active);
    const rail = $('pxToolRail'); if (rail) rail.classList.toggle('hidden', !active);
    const topbar = $('pixelTopBar'); if (topbar) topbar.classList.toggle('hidden', !active);
    if (!active) { const sb0 = $('pixelStatusBar'); if (sb0) sb0.classList.add('hidden'); return; }
    ensurePixelBrushUI();
    const p = primaryColor();
    if ($('pxPrimary')) { $('pxPrimary').style.background = p; $('pxPrimary').title = 'Color primario ' + p; }
    if ($('pxSecondary')) { $('pxSecondary').style.background = secondaryColor; $('pxSecondary').title = 'Color secundario ' + secondaryColor; }
    if ($('pxModeBadge')) $('pxModeBadge').textContent = mode === 'pixel_anim' ? 'PIXEL · SPRITES' : 'PIXEL ART';
    if ($('pxWindowTitle') && K.state.doc) $('pxWindowTitle').textContent = `${String(K.state.doc.name || 'Sprite_0001').replace(/\s+/g, '_')}.ase · ${K.state.doc.width}×${K.state.doc.height}`;
    if ($('pxDockTitle')) $('pxDockTitle').textContent = mode === 'pixel_anim' ? 'Sprites' : 'Herramientas';
    const ci = $('pxContextInfo');
    if (ci) {
      const toolNames = { brush: 'Lápiz', eraser: 'Borrador', bucket: 'Relleno', shape: 'Forma', rect: 'Marco', transform: 'Mover', eyedropper: 'Cuentagotas' };
      const o = K.currentBrushOptions ? K.currentBrushOptions() : { size: 1 };
      let tname = toolNames[K.state.tool] || K.state.tool || 'Lápiz';
      if (K.state.tool === 'shape') tname += ' · ' + (((K.state.shape && K.state.shape.type) || 'line') === 'rect' ? 'Rectángulo' : ((K.state.shape && K.state.shape.type) === 'ellipse' ? 'Elipse' : 'Línea'));
      ci.textContent = `${tname} · ${Math.max(1, Math.round(o.size || 1))} px · ${pixelPerfect ? 'PP:ON' : 'PP:OFF'} · ${gridOn ? 'GRID:1px' : 'GRID:OFF'}`;
    }
    try { drawPixelColorPicker(); } catch (e) {}
    try { renderPixelLayers(); } catch (e) {}
    $('pxGridBtn')?.classList.toggle('active', gridOn);
    $('pxPerfectBtn')?.classList.toggle('active', pixelPerfect);
    $('pxSymBtn')?.classList.toggle('active', (K.state.ruler && K.state.ruler.mode) === 'mirror-x');
    const curTool = K.state.tool || 'brush', curShape = (K.state.shape && K.state.shape.type) || 'line';
    document.querySelectorAll('#pxToolRail [data-px-tool]').forEach((b) => {
      const on = b.dataset.pxShape ? (curTool === 'shape' && b.dataset.pxTool === 'shape' && b.dataset.pxShape === curShape) : (b.dataset.pxTool === curTool && !(curTool === 'shape' && b.dataset.pxTool === 'shape'));
      b.classList.toggle('active', on);
    });
    updatePixelStatus();
    document.querySelectorAll('.px-pal-swatch').forEach((sw) => {
      sw.classList.toggle('active', sw.dataset.color.toLowerCase() === String(p).toLowerCase());
      sw.classList.toggle('secondary', sw.dataset.color.toLowerCase() === String(secondaryColor).toLowerCase());
    });
  }
  function applyGrid() {
    try {
      const vs = U.viewState;
      if (vs) {
        vs.grid = !!gridOn; vs.gridSize = 1; vs.gridSub = 1; vs.gridColor = '#1f2328'; vs.gridColor2 = '#1f2328';
        U.applyViewSettings();
      }
    } catch (e) {}
  }
  function applyEnginePreset() {
    const o = K.currentBrushOptions ? K.currentBrushOptions() : (K.state.brush || (K.state.brush = {}));
    if (!o) return;
    if (!savedBrush) savedBrush = JSON.parse(JSON.stringify({ size: o.size, opacity: o.opacity, hardness: o.hardness, spacing: o.spacing, shape: o.shape, type: o.type, stabilizer: o.stabilizer, pressure: o.pressure, fixedThickness: o.fixedThickness, antialias: o.antialias, jitterPosition: o.jitterPosition, scatter: o.scatter, roundness: o.roundness }));
    o.size = 1;
    o.opacity = 1; o.flow = 100; o.hardness = 1; o.spacing = 1; o.shape = 'square'; o.roundness = 100;
    o.pressure = false; o.fixedThickness = true; o.antialias = false; o.stabilizer = 0;
    o.jitterPosition = 0; o.jitterSize = 0; o.jitterOpacity = 0; o.scatter = 0; o.blurShape = 'off'; o.blurDegree = 0;
    try { K.setTool('brush'); K.syncToolSliders(); } catch (e) {}
  }
  function restoreEnginePreset() {
    if (!savedBrush) return;
    try {
      const o = K.currentBrushOptions ? K.currentBrushOptions() : null;
      if (o) Object.assign(o, savedBrush);
      K.syncToolSliders();
    } catch (e) {}
    savedBrush = null;
  }
  function applyModeClasses() {
    const html = document.documentElement;
    html.classList.toggle('pixel-mode', !!active);
    if (active) html.dataset.pixelMode = mode || 'pixel_static'; else delete html.dataset.pixelMode;
    const animOn = !!active && mode === 'pixel_anim';
    html.classList.toggle('pixel-anim-mode', animOn);
    document.body.classList.toggle('pixel-anim-mode', animOn);
  }
  function saveState() {
    if (!K.state.doc) return;
    K.state.doc.pixelArt = stateJSON();
    LS.set('krea:pixelState', stateJSON());
  }
  function enter(modeName) {
    ensureDock();
    mode = modeName === 'pixel_anim' ? 'pixel_anim' : 'pixel_static';
    if (!active) beforePixelState = { grid: U.viewState ? U.viewState.grid : false, gridSize: U.viewState ? U.viewState.gridSize : 16, ruler: K.state.ruler ? K.state.ruler.mode : 'none' };
    active = true;
    K.state.pixelArt = true; K.state.pixelMode = mode; K.state.pixelPerfect = pixelPerfect; K.state.pixelSnap = true;
    const tp = document.getElementById('toolPalette');
    if (tp) { if (!tp.dataset.pxOldDisplay) tp.dataset.pxOldDisplay = tp.style.getPropertyValue('display') || 'none'; tp.style.setProperty('display', 'none', 'important'); }
    const sbEl = document.getElementById('sidebarPanel'); if (sbEl) sbEl.classList.remove('open');
    applyModeClasses(); applyEnginePreset(); applyGrid();
    const dockEl = $('pixelDock');
    if (dockEl) {
      const phonePortrait = window.innerWidth <= 759 && window.innerHeight >= window.innerWidth;
      dockEl.classList.toggle('show-color', phonePortrait);
      $('pxColorToggle')?.setAttribute('aria-expanded', phonePortrait ? 'true' : 'false');
    }
    loadPalette(); renderPalette(); syncDock(); ensurePixelBrushUI(); syncPixelBrushUI();
    if (mode === 'pixel_anim') {
      try { if (window.KreaIO && KreaIO.startAnimationProject) KreaIO.startAnimationProject(12); } catch (e) {}
      setTimeout(layoutPixelAnimBar, 60); setTimeout(layoutPixelAnimBar, 260);
      try { U.viewState && (U.viewState.animBar = true); } catch (e) {}
    } else {
      clearPixelAnimBar();
      try { if (window.KreaIO && KreaIO.toggleAnimBar) KreaIO.toggleAnimBar(false); } catch (e) {}
    }
    saveState();
    schedulePixelFit(30); schedulePixelFit(180);
    try { K.renderOverlay && K.renderOverlay(); } catch (e) {}
    try { U.showToast && U.showToast(mode === 'pixel_anim' ? 'Modo Animación de Sprites activado' : 'Modo Pixel Art activado'); } catch (e) {}
  }
  function exit() {
    if (!active) return;
    const wasAnim = mode === 'pixel_anim';
    active = false; mode = null; clearPixelAnimBar();
    K.state.pixelArt = false; delete K.state.pixelMode;
    if (K.state.doc) delete K.state.doc.pixelArt;
    const tp2 = document.getElementById('toolPalette');
    if (tp2) { tp2.style.removeProperty('display'); delete tp2.dataset.pxOldDisplay; }
    applyModeClasses(); restoreEnginePreset();
    try {
      if (U.viewState && beforePixelState) {
        U.viewState.grid = !!beforePixelState.grid; U.viewState.gridSize = beforePixelState.gridSize || 16;
        U.applyViewSettings();
      }
      const r = K.state.ruler || (K.state.ruler = {});
      if (beforePixelState) r.mode = beforePixelState.ruler || 'none';
    } catch (e) {}
    if (wasAnim) {
      // Al salir de Animación de Sprites la barra de animación y sus fotogramas deben
      // desactivarse para que Deshacer/Rehacer vuelvan al historial normal del documento.
      try { if (window.KreaIO && typeof KreaIO.toggleAnimBar === 'function') KreaIO.toggleAnimBar(false); } catch (e) {}
      try { if (window.KreaIO && typeof KreaIO.resetAnimation === 'function') KreaIO.resetAnimation(); } catch (e) {}
    }
    if (K.state.doc) saveStateKeepInactive();
    syncDock(); syncPixelBrushUI(); LS.set('krea:pixelState', Object.assign(stateJSON(), { active: false }));
    try { U.showToast && U.showToast('Modo Pixel Art desactivado'); } catch (e) {}
  }
  function saveStateKeepInactive() { try { K.state.doc.pixelArt = Object.assign(stateJSON(), { active: false }); } catch (e) {} }

  function exportPngScaled(scale) {
    try {
      if (!K.state.doc) return;
      const w = K.state.doc.width, h = K.state.doc.height, sc = [1, 2, 4, 8].includes(scale) ? scale : 1;
      const base = K.composeDocumentCanvas(w, h, { includeBackground: true });
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * sc)); c.height = Math.max(1, Math.round(h * sc));
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.mozImageSmoothingEnabled = false; ctx.webkitImageSmoothingEnabled = false;
      ctx.drawImage(base, 0, 0, c.width, c.height);
      const name = U.safeName ? U.safeName(K.state.doc.name || 'pixel', 'pixel') : 'pixel';
      const fname = `${name}@${sc}x.png`;
      c.toBlob((blob) => {
        if (!blob) return;
        if (U.downloadBlob) U.downloadBlob(blob, fname);
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
        try { U.showToast && U.showToast('PNG exportado sin desenfoque: ' + fname); } catch (e) {}
      }, 'image/png');
    } catch (err) { try { U.showToast && U.showToast('No se pudo exportar PNG'); } catch (e) {} }
  }

  function applyFromDoc(doc) {
    if (doc && doc.pixelArt && doc.pixelArt.active !== false) {
      if (!active) enter(doc.pixelArt.mode || 'pixel_static');
      schedulePixelFit(60);
    } else if (active) {
      active = false; mode = null; K.state.pixelArt = false; applyModeClasses(); syncDock(); restoreEnginePreset();
    }
  }

  function init() {
    ensureDock(); ensurePixelBrushUI(); loadPalette(); renderPalette(); syncDock();
    // Paleta/ color cambian desde fuera: mantener el dock sincronizado
    document.addEventListener('krea:color', () => { syncDock(); try { drawPixelBrushPreview(); } catch (e) {} });
    document.addEventListener('krea:render', () => { if (active) schedulePixelStatus(); });
    window.addEventListener('resize', () => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0));
  else setTimeout(init, 0);

  window.KreaPixelArt = {
    INIT: PIXEL_INIT, PALETTES, enter, exit, applyFromDoc, isActive: () => active, getMode: () => mode,
    stateJSON, setMode: (m) => enter(m), exportPngScaled, swapColors, syncDock, fit: fitPixelCanvas
  };
})();
