(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Krea — estudio de dibujo local. Todo el estado vive en este navegador.
  // ---------------------------------------------------------------------------

  const MAX_DIM = 4096;
  const UNDO_LIMIT = 120;
  const DB_NAME = 'krea-local';
  const STORE = 'projects';
  const PALETTE = ['#111827', '#ffffff', '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e',
    '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#ec4899', '#f43f5e',
    '#92400e', '#d6d3d1', '#64748b', '#0f172a'];

  const BLEND_NAMES = {
    'source-over': 'Normal', multiply: 'Multiplicar', screen: 'Trama', overlay: 'Superponer',
    darken: 'Oscurecer', lighten: 'Aclarar', 'color-dodge': 'Sobreexponer color', 'color-burn': 'Subexponer color',
    'hard-light': 'Luz fuerte', 'soft-light': 'Luz suave', difference: 'Diferencia', exclusion: 'Exclusión',
    hue: 'Tono', saturation: 'Saturación', color: 'Color', luminosity: 'Luminosidad', lighter: 'Añadir',
    'linear-burn': 'Subexposición lineal', 'linear-dodge': 'Sobreexposición lineal',
    'darker-color': 'Color más oscuro', 'lighter-color': 'Color más claro', contrast: 'Contraste'
  };
  const BLEND_ALIASES = {
    'linear-burn': 'color-burn', 'linear-dodge': 'color-dodge',
    'darker-color': 'darken', 'lighter-color': 'lighten', contrast: 'overlay'
  };
  function resolveBlend(blend) { return BLEND_ALIASES[blend] || (blend in BLEND_NAMES ? blend : 'source-over'); }

  // ---------------------------------------------------------------------------
  // Perfil de rendimiento (GPU real vía WebGL): PowerVR / Imagination y equipos
  // Android con poca memoria activan automáticamente el modo de bajo consumo:
  // vista previa de filtros reducida, presupuesto de historial y sin desenfoque
  // de fondo CSS (backdrop-filter), que castiga mucho a los drivers tile-based.
  // ---------------------------------------------------------------------------
  const perf = (() => {
    const info = {
      renderer: '', vendor: '', powervr: false, android: false, app: false, low: false,
      previewMax: 768, undoMB: 384
    };
    try {
      info.app = !!window.KreaAndroid;
      info.android = info.app || /Android/i.test(navigator.userAgent || '');
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (gl) {
        try {
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          info.renderer = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
          info.vendor = String((ext && gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) || gl.getParameter(gl.VENDOR) || '');
        } catch (e) {}
        try { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } catch (e) {}
      }
      const gpu = (info.renderer + ' ' + info.vendor).toLowerCase();
      info.powervr = /powervr|imagination/.test(gpu);
      const mem = Number(navigator.deviceMemory || 0);
      const cores = Number(navigator.hardwareConcurrency || 0);
      let heapMB = 0, nativeRamMB = 0;
      try { heapMB = (performance.memory && performance.memory.jsHeapSizeLimit) ? Math.round(performance.memory.jsHeapSizeLimit / 1048576) : 0; } catch (e) {}
      try { if (window.KreaAndroid && typeof window.KreaAndroid.totalRamMb === 'function') nativeRamMB = Number(window.KreaAndroid.totalRamMb()) || 0; } catch (e) {}
      info.ramMB = nativeRamMB || (mem ? mem * 1024 : 0) || heapMB;
      const lowRam = (nativeRamMB > 0 && nativeRamMB <= 3200) || (mem > 0 && mem <= 3) || (heapMB > 0 && heapMB <= 512);
      info.low = info.powervr || lowRam || (info.android && (mem > 0 && mem <= 2)) || (cores > 0 && cores <= 2) || (mem > 0 && mem <= 1);
      info.previewMax = info.low ? 320 : (info.android ? 512 : 768);
      info.undoMB = info.low ? 96 : (info.android ? 224 : 384);
      const cl = document.documentElement.classList;
      if (info.low) cl.add('perf-low');
      if (info.powervr) cl.add('gpu-powervr');
      if (info.android) cl.add('platform-android');
      if (info.app) cl.add('platform-android-app');
    } catch (e) {}
    return info;
  })();

  const TOOL_INFO = {
    brush: { label: 'Pincel', shortcut: 'B', hint: 'Pincel: mantén pulsado y arrastra. Las teclas [ y ] cambian el tamaño.' },
    eraser: { label: 'Borrador', shortcut: 'E', hint: 'Borrador: arrastra para borrar de la capa activa.' },
    bucket: { label: 'Bote de pintura', shortcut: 'G', hint: 'Bote: haz clic para rellenar un área con el color actual.' },
    wand: { label: 'Varita mágica', shortcut: 'W', hint: 'Varita: haz clic para seleccionar áreas de color similar.' },
    smart: { label: 'Selección inteligente', shortcut: '', hint: 'Selección inteligente: toca una zona; cierra huecos del contorno y rellena el área correctamente.' },
    lasso: { label: 'Lazo', shortcut: 'L', hint: 'Lazo: arrastra para rodear un área; se cierra al soltar.' },
    rect: { label: 'Marco rectangular', shortcut: 'M', hint: 'Marco: arrastra para seleccionar un rectángulo.' },
    shape: { label: 'Forma', shortcut: 'S', hint: 'Forma: arrastra para dibujar la figura seleccionada.' },
    transform: { label: 'Transformar', shortcut: 'V', hint: 'Transformar: arrastra para mover el contenido de la capa activa.' },
    text: { label: 'Texto', shortcut: 'T', hint: 'Texto: toca el lienzo para añadir texto con fuentes locales.' },
    blur: { label: 'Difuminar', shortcut: 'U', hint: 'Difuminar: arrastra para suavizar la zona de la capa activa.' },
    eyedropper: { label: 'Cuentagotas', shortcut: 'I', hint: 'Cuentagotas: haz clic sobre el lienzo para tomar su color.' },
    special: { label: 'Pluma especial', shortcut: '', hint: 'Pluma especial: arrastra sobre el lienzo para aplicar el efecto.' }
  };

  const SELECTION_TOOLS = ['rect', 'lasso', 'wand', 'smart'];

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const el = {
    homeScreen: $('homeScreen'), editorScreen: $('editorScreen'), homeRecent: $('homeRecent'),
    homeContinueBtn: $('homeContinueBtn'), homeGalleryLink: $('homeGalleryLink'), homeNewTopBtn: $('homeNewTopBtn'), homeGalleryTopBtn: $('homeGalleryTopBtn'),
    view: $('viewCanvas'), overlay: $('overlayCanvas'), stage: $('canvasStage'), stageWrap: document.querySelector('.stage-wrap'),
    workspace: $('workspace'), sidebar: $('sidebarPanel'), colorWindow: $('colorFloatWindow'), closePanelBtn: $('closePanelBtn'),
    railBrushBtn: $('railBrushBtn'), railLayersBtn: $('railLayersBtn'), railColorBtn: $('railColorBtn'), railColorDot: $('railColorDot'),
    layerBadge: $('layerBadge'), toolPalette: $('toolPalette'), toolPaletteBtn: $('toolPaletteBtn'), paletteLayersBtn: $('paletteLayersBtn'),
    topImportBtn: $('topImportBtn'), backToHomeBtn: $('backToHomeBtn'),
    quickStrip: $('quickStrip'), qSize: $('qSize'), qOpacity: $('qOpacity'), qSizeMinus: $('qSizeMinus'), qSizePlus: $('qSizePlus'),
    qOpacityMinus: $('qOpacityMinus'), qOpacityPlus: $('qOpacityPlus'), qZoom: $('qZoom'), qZoomMinus: $('qZoomMinus'), qZoomPlus: $('qZoomPlus'),
    sizeCircleReadout: $('sizeCircleReadout'),
    sizeCircleBtn: $('sizeCircleBtn'), sizeCircleVal: $('sizeCircleVal'), qSettingsBtn: $('qSettingsBtn'),
    brushPresetList: $('brushPresetList'), bgButtons: Array.from(document.querySelectorAll('[data-bg]')),
    sheetTabs: Array.from(document.querySelectorAll('.sheet-tab')), sheetPanes: Array.from(document.querySelectorAll('.sheet-pane')),
    projectName: $('projectName'), docInfo: $('docInfo'), saveState: $('saveState'),
    newProjectBtn: $('newProjectBtn'), galleryBtn: $('galleryBtn'), saveBtn: $('saveBtn'), exportBtn: $('exportBtn'),
    toolButtons: Array.from(document.querySelectorAll('[data-tool]')),
    undoBtn: $('undoBtn'), redoBtn: $('redoBtn'),
    colorInput: $('colorInput'), colorHexLabel: $('colorHexLabel'), palette: $('palette'), colorWell: document.querySelector('.color-well'),
    toolPanelTitle: $('toolPanelTitle'), toolShortcut: $('toolShortcut'), toolOptions: Array.from(document.querySelectorAll('.tool-options')),
    optSize: $('optSize'), optSizeVal: $('optSizeVal'), optOpacity: $('optOpacity'), optOpacityVal: $('optOpacityVal'),
    optHardness: $('optHardness'), optHardnessVal: $('optHardnessVal'), optStabilizer: $('optStabilizer'), optStabilizerVal: $('optStabilizerVal'),
    optPressure: $('optPressure'),
    optBucketTol: $('optBucketTol'), optBucketTolVal: $('optBucketTolVal'), optBucketContig: $('optBucketContig'), optBucketSample: $('optBucketSample'),
    optWandTol: $('optWandTol'), optWandTolVal: $('optWandTolVal'), optWandContig: $('optWandContig'),
    selectionActions: $('selectionActions'), invertSelectionBtn: $('invertSelectionBtn'), clearSelectionBtn: $('clearSelectionBtn'),
    layerCount: $('layerCount'), layerList: $('layerList'), addLayerBtn: $('addLayerBtn'), duplicateLayerBtn: $('duplicateLayerBtn'),
    moveLayerUpBtn: $('moveLayerUpBtn'), moveLayerDownBtn: $('moveLayerDownBtn'), deleteLayerBtn: $('deleteLayerBtn'), importLayerBtn: $('importLayerBtn'),
    layerOpacity: $('layerOpacity'), layerOpacityVal: $('layerOpacityVal'), layerBlend: $('layerBlend'),
    statusHint: $('statusHint'), selectionStatus: $('selectionStatus'),
    newDialog: $('newDialog'), newName: $('newName'), newWidth: $('newWidth'), newHeight: $('newHeight'), newDpi: $('newDpi'), presetGrid: $('presetGrid'), createProjectBtn: $('createProjectBtn'),
    undoBtnBottom: $('undoBtnBottom'), redoBtnBottom: $('redoBtnBottom'), quickSwapBtn: $('quickSwapBtn'), quickSwapIcon: $('quickSwapIcon'),
    fullscreenBtn: $('fullscreenBtn'), exitZenBtn: $('exitZenBtn'), backMenuBtn: $('backMenuBtn'), paletteFilterBtn: $('paletteFilterBtn'),
    viewMenuBtn: $('viewMenuBtn'), selectionMenuBtn: $('selectionMenuBtn'), stabilizerBtn: $('stabilizerBtn'), shapeToolBtn: $('shapeToolBtn'), rulerBtn: $('rulerBtn'), materialsBtn: $('materialsBtn'),
    gridCanvas: $('gridCanvas'),
    galleryDialog: $('galleryDialog'), galleryGrid: $('galleryGrid'), galleryEmpty: $('galleryEmpty'), galleryCount: $('galleryCount'), galleryNewBtn: $('galleryNewBtn'),
    exportDialog: $('exportDialog'), exportName: $('exportName'), exportFormat: $('exportFormat'), exportInfo: $('exportInfo'), doExportBtn: $('doExportBtn'),
    importFile: $('importFile'), toast: $('toast')
  };

  let viewCtx, overlayCtx;
  let activePointerId = null;
  let stroke = null;
  let wasmStroke = null;
  let wasmBufCache = null;
  const wasmTilePool = new Map();
  function wasmAcquireTile(tw, th) {
    const k = tw + 'x' + th; const arr = wasmTilePool.get(k);
    if (arr && arr.length) return arr.pop();
    return new ImageData(new Uint8ClampedArray(tw * th * 4), tw, th);
  }
  function wasmReleaseTiles(s) {
    try {
      if (!s || !s.beforeTiles) return;
      s.beforeTiles.forEach((t) => {
        const k = t.tw + 'x' + t.th; let arr = wasmTilePool.get(k);
        if (!arr) { arr = []; wasmTilePool.set(k, arr); }
        if (arr.length < 192) arr.push(t.data);
      });
      s.beforeTiles.clear();
    } catch (e) {}
  }
  let fastStroke = null, fastOverlay = null, fastOverlayCtx = null, fastOverlayRaf = 0;
  let lasso = null;
  let hoverPoint = null;
  let toastTimer = null;
  let autosaveTimer = null;
  let savePromise = null;
  let dbPromise = null;
  let saveChain = Promise.resolve();
  let lastThumbAt = 0;
  let layerPointerDragAt = 0;
  let armedPropUndo = null;
  let galleryObjectUrls = [];
  let homeObjectUrls = [];
  let currentPanelTab = 'settings';
  let rectSelect = null;
  let shapeDraft = null;
  let transformStroke = null;
  let touchGesture = null;
  let pendingTouch = null, lastTouchGestureAt = 0, lastPenAt = 0, penBtnLatch = false;
  let viewZoom = 1, viewPanX = 0, viewPanY = 0, viewRot = 0, lastFitDocId = null;
  let spaceHeld = false, panDrag = null;
  const collapsedFolders = new Set();
  const touchPoints = new Map();
  const BRUSH_MIN_SIZE = 0.3; // grosor mínimo tipo ibisPaint (0.3 px)

  // ---------------------------------------------------------------------------
  // Respuesta háptica (vibración corta) para trazos y acciones táctiles.
  // En el APK usa el puente nativo (Vibrator) y en navegador navigator.vibrate.
  // ---------------------------------------------------------------------------
  // Vibración desactivada por completo (feedback: quitar gestos hápticos).
  function hapticTick() { /* sin vibración */ }

  const state = {
    doc: null,
    currentProjectId: null,
    tool: 'brush',
    prevTool: 'eraser',
    hapticsOff: false,
    pendingTouchStroke: false,
    color: '#1f2937',
    brush: { size: 24, opacity: 1, hardness: 0.8, stabilizer: 30, pressure: true, shape: 'round', texture: 'none', sizeStart: 100, sizeEnd: 100, opacityStart: 100, opacityEnd: 100, startDuration: 0, jitterPosition: 0, jitterSize: 0, jitterOpacity: 0, scatter: 0, pressureMin: 20, opacityToSpeed: 0, thicknessToSpeed: 0, spacing: 10, angle: 0, roundness: 70, flow: 100, pressureOpacityMin: 100, type: 'pluma', brushType: 'mono', colorMix: 30, wetness: 30, dragging: 0, shadowSize: 40, shadowAngle: 45, shadowDistance: 20, blurShape: 'off', blurDegree: 0, blurStart: 0, blurMiddle: 0, blurEnd: 0, jitterBlur: 0, patternOpacity: 100, patternData: '', patternMode: 'mono', patternBase: '#ffffff', patternSize: 256, patternTemplate: 'dip-hard', patternScale: 100, patternAngle: 0, patternRotate: false, followRotation: false, antialias: true, jitterSpacing: 0, jitterAngle: 0, particleSize: 0, particleDensity: 100, particleDeviation: 0, speedBlur: 0, pressureBlur: 0, tilt: true, tiltStrength: 60, minSize: 0.3, maxSize: 220, blend: 'source-over' },
    eraser: { size: 36, opacity: 1, hardness: 0.85, stabilizer: 20, pressure: true, shape: 'round', texture: 'none', sizeStart: 100, sizeEnd: 100, opacityStart: 100, opacityEnd: 100, startDuration: 0, jitterPosition: 0, jitterSize: 0, jitterOpacity: 0, scatter: 0, pressureMin: 20, opacityToSpeed: 0, thicknessToSpeed: 0, spacing: 10, angle: 0, roundness: 70, flow: 100, pressureOpacityMin: 100, type: 'borrador', brushType: 'mono', colorMix: 30, wetness: 30, dragging: 0, shadowSize: 40, shadowAngle: 45, shadowDistance: 20, blurShape: 'off', blurDegree: 0, blurStart: 0, blurMiddle: 0, blurEnd: 0, jitterBlur: 0, patternOpacity: 100, patternData: '', patternMode: 'mono', patternBase: '#ffffff', patternSize: 256, patternTemplate: 'dip-hard', patternScale: 100, patternAngle: 0, patternRotate: false, followRotation: false, antialias: true, jitterSpacing: 0, jitterAngle: 0, particleSize: 0, particleDensity: 100, particleDeviation: 0, speedBlur: 0, pressureBlur: 0, tilt: true, tiltStrength: 60, minSize: 0.3, maxSize: 220, blend: 'source-over' },
    bucket: { tolerance: 28, contiguous: true, sample: 'layer' },
    wand: { tolerance: 28, contiguous: true, mode: 'new' },
    smart: { mode: 'new', limit: 'color', intensity: 28, gapSize: 6, gapRecognition: true, excludeUnpainted: false, dilation: 0.5, continuousFill: false, belowBorder: false, refLayer: 'composite', refLayerId: null, contiguous: true, sample: 'composite', tolerance: 28 },
    lasso: { mode: 'new' },
    rect: { mode: 'new' },
    shape: { type: 'off', sides: 6, vectorMode: 'full', handleMode: 'smooth', fill: false },
    ruler: { mode: 'none', angle: 0, segments: 6, count: 2, offsetX: 0, offsetY: 0, color: '#ef4444', symColor: '#3b82f6' },
    stabMode: 'realtime',
    stabPrevious: 30,
    usePrevStab: false,
    stabConstant: 10,
    stabFast: 30,
    fadeIn: 0,
    fadeOut: 0,
    fadeShape: 'linear',
    fadeForce: true,
    fadeApplyToBrush: false,
    freeCanvasOn: false,
    smartShape: false,
    smartShapeSettings: { tolerance: 0.035, shapeMode: 'auto' },
    pressureCurve: 1,
    gestures: true,
    gestureUndo2: true,
    gestureRedo3: true,
    touchOffset: { x: 0, y: 0 },
    palmRejection: true,
    penDetected: false,
    penButton1: 'undo',
    penButton2: 'toggle',
    showUndoMsg: true,
    soundEnabled: false,
    keymap: { brush: 'b', eraser: 'e', bucket: 'g', wand: 'w', lasso: 'l', rect: 'm', shape: 's', text: 't', blur: 'u', eyedropper: 'i', transform: 'v' },
    clipboard: null,
    activeBrushPreset: null,
    selection: null,
    selectionOverlay: null,
    undoStack: [],
    redoStack: [],
    dirty: false,
    rev: 0
  };
  const hooks = { afterRender: null, openTextDialog: null, layerProps: null };

  const BRUSH_PRESETS = [];

  // ---------------------------------------------------------------------------
  // Biblioteca de pinceles: 410 pinceles base en el orden y con nombres
  // inspirados en la lista de ibisPaint (recreación propia, sin recursos externos)
  // ---------------------------------------------------------------------------
  (function buildDefaultBrushLibrary() {
    const CATEGORY_ORDER = ['Simple', 'Bosquejo', 'Cómic', 'Tinta', 'Vector', 'Aerógrafo', 'Acuarela (plana)', 'Acuarela', 'Óleo', 'Pastel', 'Pincel seco', 'Textura', 'Patrón', 'Efectos', 'Caligrafía', 'Cera', 'Lápiz de color'];
    const TARGETS = { 'Simple': 20, 'Bosquejo': 28, 'Cómic': 20, 'Tinta': 36, 'Vector': 14, 'Aerógrafo': 26, 'Acuarela (plana)': 22, 'Acuarela': 30, 'Óleo': 28, 'Pastel': 24, 'Pincel seco': 22, 'Textura': 29, 'Patrón': 24, 'Efectos': 27, 'Caligrafía': 22, 'Cera': 18, 'Lápiz de color': 20 };
    const IDS = { 'Simple': 'simple', 'Bosquejo': 'bosquejo', 'Cómic': 'comic', 'Tinta': 'tinta', 'Vector': 'vector', 'Aerógrafo': 'aero', 'Acuarela (plana)': 'acuarela-plana', 'Acuarela': 'acuarela', 'Óleo': 'oleo', 'Pastel': 'pastel', 'Pincel seco': 'seco', 'Textura': 'textura', 'Patrón': 'patron', 'Efectos': 'efectos', 'Caligrafía': 'caligrafia', 'Cera': 'cera', 'Lápiz de color': 'lapiz' };
    const SEEDS = {
      'Simple': ['Pincel redondo', 'Pluma (Suave)', 'Pluma (Fuerte)', 'Pluma (Difuminado)', 'Rotulador (Suave)', 'Rotulador (Fuerte)', 'Rotulador (Plano)', 'Lápiz (Difuminado)', 'Pincel de impasto - Plano', 'Pincel de impasto - Redondo', 'Pluma digital', 'Pluma de gel', 'Bolígrafo', 'Rotulador punta fina', 'Rotulador punta pincel', 'Pincel plano', 'Pincel fino', 'Pincel grueso', 'Pincel firme', 'Pincel suave'],
      'Bosquejo': ['Lápiz de grafito', 'Lápiz HB', 'Lápiz 2B', 'Lápiz 4B', 'Lápiz 6B', 'Lápiz 8B', 'Carboncillo', 'Grafito blando', 'Boceto rápido', 'Lápiz de contorno', 'Pincel de boceto', 'Crayón de boceto', 'Lápiz de carbón', 'Lápiz graso', 'Lápiz duro', 'Lápiz suave'],
      'Cómic': ['Plumilla de cómic', 'Rotulador de tinta', 'G-Pen', 'Marcador de viñeta', 'Pluma de contorno', 'Rotulador fino', 'Marcador ancho', 'Pluma de trama', 'Plumilla G', 'Plumilla maru', 'Plumilla saji', 'Rotulador de línea'],
      'Tinta': ['Plumín', 'Pluma de tinta', 'Pincel de tinta', 'Rotulador técnico', 'Pluma de línea', 'Tinta china', 'Plumilla flexible', 'Pincel entintador', 'Pluma de detalle', 'Pluma caligráfica', 'Pluma de vidrio', 'Pluma de sangrado', 'Pluma escolar', 'Pluma dura', 'Pluma fina', 'Pluma de contorno'],
      'Vector': ['Pluma vectorial', 'Borrador de vectores', 'Pluma vectorial fina', 'Trazo vectorial', 'Lápiz vectorial', 'Pluma geométrica', 'Contorno vectorial', 'Pluma de precisión', 'Pluma vectorial media', 'Trazo vectorial fino', 'Trazo vectorial ancho'],
      'Aerógrafo': ['Aerógrafo', 'Aerógrafo fino', 'Aerógrafo suave', 'Aerógrafo ancho', 'Aerógrafo de detalle', 'Aerógrafo tipo lápiz', 'Aerógrafo difuso', 'Aerógrafo de textura', 'Aerógrafo redondo', 'Aerógrafo plano', 'Aerógrafo intenso', 'Aerógrafo ligero', 'Aerógrafo pastel', 'Aerógrafo de luz'],
      'Acuarela (plana)': ['Acuarela plana', 'Acuarela húmeda', 'Difuminado suave', 'Pincel de agua plano', 'Acuarela ligera', 'Acuarela densa', 'Acuarela degradada', 'Acuarela de contorno', 'Acuarela translúcida', 'Pincel húmedo', 'Mancha de acuarela', 'Acuarela de fondo'],
      'Acuarela': ['Acuarela', 'Acuarela suave', 'Acuarela intensa', 'Acuarela húmeda', 'Pincel de agua', 'Acuarela seca', 'Acuarela granular', 'Acuarela de paisaje', 'Acuarela de retrato', 'Acuarela difuminada', 'Acuarela transparente', 'Pincel acuarelable', 'Acuarela lavada', 'Acuarela de detalle'],
      'Óleo': ['Óleo espeso', 'Óleo suave', 'Pincel de óleo', 'Espátula de óleo', 'Óleo de empaste', 'Óleo seco', 'Brocha de óleo', 'Pincel de retrato', 'Óleo de paisaje', 'Óleo cremoso', 'Óleo brillante', 'Pincel de cerda', 'Óleo de detalle', 'Brocha de óleo ancha'],
      'Pastel': ['Pastel suave', 'Pastel seco', 'Tiza pastel', 'Pastel de retrato', 'Pastel de paisaje', 'Pastel difuminado', 'Pastel intenso', 'Pastel cremoso', 'Pastel granular', 'Pastel de contorno', 'Pastel blando', 'Pastel duro'],
      'Pincel seco': ['Pincel seco', 'Brocha seca', 'Pincel de cerda', 'Brocha de abanico', 'Pincel seco de detalle', 'Pincel de textura seca', 'Brocha de pelo', 'Pincel seco ancho', 'Pincel de arrastre', 'Brocha áspera', 'Pincel seco suave', 'Brocha seca fina'],
      'Textura': ['Textura de papel', 'Grano fino', 'Grano grueso', 'Textura de lienzo', 'Tiza', 'Ruido', 'Textura de pared', 'Textura de madera', 'Textura orgánica', 'Textura de piedra', 'Textura punteada', 'Textura rayada', 'Textura de arena', 'Textura metálica'],
      'Patrón': ['Patrón de puntos', 'Trama cruzada', 'Trama de líneas', 'Semitono', 'Cuadrícula', 'Rayas', 'Damero', 'Estrellas', 'Corazones', 'Flores', 'Destellos', 'Círculos'],
      'Efectos': ['Chispas', 'Bruma brillante', 'Neón', 'Aura', 'Humo', 'Fuego', 'Lluvia', 'Nieve', 'Estrellas fugaces', 'Destellos mágicos', 'Pincel eléctrico', 'Pincel de luz', 'Pincel de arcoíris', 'Partículas'],
      'Caligrafía': ['Caligrafía plana', 'Pluma cónica', 'Plumilla inglesa', 'Pincel de letras', 'Caligrafía fina', 'Caligrafía gruesa', 'Pluma gótica', 'Pincel de manuscrito', 'Rotulador caligráfico', 'Pluma de brush lettering', 'Pluma de pluma', 'Caligrafía artística'],
      'Cera': ['Cera suave', 'Cera pastosa', 'Crayón', 'Cera de color', 'Cera texturizada', 'Cera de contorno', 'Pintura de cera', 'Cera grasa', 'Cera seca', 'Crayón pastel'],
      'Lápiz de color': ['Lápiz de color', 'Lápiz 2B', 'Lápiz rojo', 'Lápiz azul', 'Lápiz verde', 'Lápiz sepia', 'Lápiz pastel', 'Lápiz acuarelable', 'Lápiz difuminado', 'Lápiz marrón', 'Lápiz violeta', 'Lápiz naranja']
    };
    const STYLE = {
      'Simple': { shapes: ['round', 'flat', 'square'], tex: ['none', 'grain'], hard: [.72, .98], op: [.82, 1], size: [10, 16, 22, 30, 40, 52], flow: [85, 100], spacing: [6, 14], stab: [10, 35], type: ['pluma', 'marcador'], angle: [-35, 35], round: [45, 95] },
      'Bosquejo': { shapes: ['round', 'flat', 'square'], tex: ['grain', 'paper', 'chalk'], hard: [.22, .58], op: [.6, .92], size: [8, 12, 16, 22, 30, 44], flow: [65, 95], spacing: [6, 16], stab: [10, 28], type: ['pincel', 'pluma'], pmin: [8, 35], jSize: [4, 22], jPos: [0, 10], angle: [-35, 35], round: [40, 90] },
      'Cómic': { shapes: ['round', 'flat', 'square'], tex: ['none', 'grain'], hard: [.86, 1], op: [.95, 1], size: [8, 12, 18, 24, 34, 46], flow: [90, 100], spacing: [4, 12], stab: [8, 25], type: ['marcador', 'pluma'], pmin: [20, 60], angle: [-30, 30], round: [35, 90] },
      'Tinta': { shapes: ['round', 'flat', 'square'], tex: ['none', 'grain'], hard: [.9, 1], op: [.96, 1], size: [5, 8, 12, 16, 22, 30, 42], flow: [90, 100], spacing: [3, 10], stab: [18, 55], type: ['pluma', 'marcador'], pmin: [15, 55], angle: [-45, 45], round: [30, 95], tspeed: [0, 22] },
      'Vector': { shapes: ['round'], tex: ['none'], hard: [.95, 1], op: [.96, 1], size: [6, 10, 14, 18, 24, 32], flow: [100, 100], spacing: [4, 9], stab: [30, 60], type: ['vector'], pmin: [55, 100], round: [80, 100] },
      'Aerógrafo': { shapes: ['air'], tex: ['none', 'grain', 'dots'], hard: [.03, .22], op: [.28, .7], size: [34, 48, 64, 84, 110, 140], flow: [18, 65], spacing: [8, 22], stab: [8, 22], type: ['aerografo'], pmin: [10, 45], scatter: [0, 22], round: [70, 100] },
      'Acuarela (plana)': { shapes: ['air', 'round'], tex: ['paper', 'dots', 'canvas'], hard: [.06, .28], op: [.25, .58], size: [28, 42, 58, 74, 96, 120], flow: [35, 85], spacing: [10, 24], stab: [15, 32], type: ['agua'], pmin: [10, 40], scatter: [0, 14], round: [75, 100] },
      'Acuarela': { shapes: ['air', 'round'], tex: ['paper', 'grain', 'canvas', 'dots'], hard: [.05, .24], op: [.28, .62], size: [24, 36, 50, 66, 88, 112], flow: [30, 80], spacing: [10, 26], stab: [18, 38], type: ['agua'], pmin: [10, 40], scatter: [0, 18], angle: [0, 0], round: [75, 100] },
      'Óleo': { shapes: ['flat', 'square', 'round'], tex: ['paper', 'grain', 'canvas'], hard: [.55, .9], op: [.82, 1], size: [18, 26, 36, 48, 64, 82], flow: [70, 100], spacing: [6, 18], stab: [14, 30], type: ['pincel', 'marcador'], pmin: [20, 55], tspeed: [-10, 22], angle: [-40, 40], round: [35, 85] },
      'Pastel': { shapes: ['round', 'flat', 'square'], tex: ['grain', 'paper', 'chalk'], hard: [.18, .5], op: [.62, .92], size: [12, 18, 26, 34, 46, 60], flow: [55, 92], spacing: [6, 16], stab: [14, 28], type: ['pincel'], pmin: [10, 45], jSize: [0, 18], angle: [-35, 35], round: [40, 90] },
      'Pincel seco': { shapes: ['flat', 'round', 'square'], tex: ['paper', 'grain', 'chalk'], hard: [.32, .66], op: [.5, .82], size: [16, 24, 32, 44, 58, 74], flow: [45, 85], spacing: [8, 22], stab: [12, 28], type: ['pincel'], pmin: [15, 45], tspeed: [0, 25], angle: [-40, 40], round: [35, 90] },
      'Textura': { shapes: ['square', 'round', 'air', 'flat'], tex: ['grain', 'paper', 'dots', 'canvas', 'noise', 'chalk', 'stripes'], hard: [.4, .85], op: [.65, 1], size: [14, 22, 32, 44, 58, 76], flow: [60, 100], spacing: [6, 18], stab: [10, 28], type: ['pincel', 'marcador'], pmin: [20, 65], scatter: [0, 25], angle: [-45, 45], round: [45, 95] },
      'Patrón': { shapes: ['square', 'round'], tex: ['dots', 'stripes', 'grid', 'halftone'], hard: [.85, 1], op: [.78, 1], size: [16, 22, 30, 40, 52, 66], flow: [80, 100], spacing: [12, 28], stab: [10, 24], type: ['marcador', 'pluma'], pmin: [40, 90], angle: [-45, 45], round: [40, 95] },
      'Efectos': { shapes: ['air', 'round', 'square'], tex: ['none', 'dots', 'grain', 'noise'], hard: [.05, .6], op: [.35, .95], size: [18, 28, 40, 56, 76, 100], flow: [25, 95], spacing: [8, 24], stab: [8, 22], type: ['aerografo', 'pincel', 'pluma'], pmin: [10, 60], scatter: [10, 75], jSize: [10, 60], jPos: [0, 35], jOp: [0, 35], angle: [-45, 45], round: [55, 100] },
      'Caligrafía': { shapes: ['flat', 'round'], tex: ['none', 'paper'], hard: [.86, 1], op: [.92, 1], size: [10, 14, 20, 26, 34, 44], flow: [85, 100], spacing: [4, 10], stab: [32, 65], type: ['pluma', 'marcador'], pmin: [25, 70], angle: [-55, 55], round: [20, 65] },
      'Cera': { shapes: ['round', 'flat', 'square'], tex: ['grain', 'paper', 'chalk'], hard: [.42, .72], op: [.76, .96], size: [14, 20, 28, 36, 48, 60], flow: [60, 92], spacing: [6, 16], stab: [12, 26], type: ['pincel', 'marcador'], pmin: [15, 45], jSize: [0, 18], angle: [-35, 35], round: [40, 90] },
      'Lápiz de color': { shapes: ['round', 'flat'], tex: ['grain', 'paper', 'chalk'], hard: [.4, .72], op: [.68, .92], size: [6, 9, 12, 16, 22, 30], flow: [55, 90], spacing: [5, 13], stab: [14, 30], type: ['pincel', 'pluma'], pmin: [10, 40], angle: [-35, 35], round: [45, 95] }
    };
    const MODS = ['', ' suave', ' fino', ' grueso', ' seco', ' intenso', ' ligero', ' denso', ' clásico', ' expresivo', ' nítido', ' artístico', ' rápido', ' profesional', ' delicado', ' amplio', ' de detalle', ' texturizado', ' brillante', ' natural'];
    const usedGlobal = new Set();
    CATEGORY_ORDER.forEach((cat) => {
      const style = STYLE[cat] || STYLE['Simple'];
      const need = Math.max(0, (TARGETS[cat] || 0));
      const used = usedGlobal;
      let made = 0, idx = 0;
      for (const mod of MODS) {
        for (const base of SEEDS[cat] || [cat]) {
          if (made >= need) break;
          const name = base + mod;
          if (used.has(name)) continue;
          used.add(name);
          const r = (k) => { const v = Math.sin((idx + 1) * 12.9898 + k * 78.233 + cat.length * 3.17 + (IDS[cat] || '').length) * 43758.5453; return v - Math.floor(v); };
          const pick = (arr, k) => arr[Math.min(arr.length - 1, Math.floor(r(k) * arr.length))];
          const num = (range, k) => Math.round((range[0] + (range[1] - range[0]) * r(k)) * 100) / 100;
          const shape = pick(style.shapes, 1), texture = pick(style.tex, 2), type = pick(style.type || ['pluma'], 3);
          const size = Math.round(pick(style.size, 4));
          const opacity = Math.round(num(style.op, 5) * 100) / 100, hardness = Math.round(num(style.hard, 6) * 100) / 100;
          const flat = shape === 'flat' || shape === 'square';
          let presetId = 'lib-' + (IDS[cat] || 'p') + '-' + (idx + 1);
          if (cat === 'Simple' && base === 'Pincel redondo' && mod === '') presetId = 'round';
          if (cat === 'Vector' && base === 'Pluma vectorial' && mod === '') presetId = 'vector';
          const preset = {
            id: presetId, name, category: cat, builtin: true,
            size, opacity, hardness, stabilizer: Math.round(num(style.stab || [10, 30], 7)),
            shape, texture, type, pressure: true,
            pressureMin: Math.round(num(style.pmin || [10, 40], 8)), pressureOpacityMin: Math.round(num(style.pomin || [55, 100], 9)),
            flow: Math.round(num(style.flow || [80, 100], 10)), spacing: Math.round(num(style.spacing || [6, 16], 11)),
            angle: flat && style.angle ? Math.round(num(style.angle, 12)) : 0, roundness: Math.round(num(style.round || [45, 90], 13)),
            scatter: style.scatter ? Math.round(num(style.scatter, 14)) : 0,
            jitterPosition: style.jPos ? Math.round(num(style.jPos, 15)) : 0, jitterSize: style.jSize ? Math.round(num(style.jSize, 16)) : 0, jitterOpacity: style.jOp ? Math.round(num(style.jOp, 17)) : 0,
            thicknessToSpeed: style.tspeed ? Math.round(num(style.tspeed, 18)) : 0, opacityToSpeed: 0,
            sizeStart: 100, sizeEnd: 100, opacityStart: 100, opacityEnd: 100, startDuration: 0
          };
          BRUSH_PRESETS.push(preset); made++; idx++;
        }
        if (made >= need) break;
      }
    });
    // Relleno de seguridad si alguna categoría necesitara más variantes hasta 410
    let safety = 0;
    while (BRUSH_PRESETS.length < 410 && safety < 200) {
      const cat = CATEGORY_ORDER[safety % CATEGORY_ORDER.length]; const style = STYLE[cat];
      const name = (SEEDS[cat][safety % SEEDS[cat].length] || cat) + ' extra ' + (safety + 1);
      if (usedGlobal.has(name)) { safety++; continue; }
      usedGlobal.add(name);
      BRUSH_PRESETS.push({ id: 'lib-extra-' + safety, name, category: cat, builtin: true, size: 24, opacity: .9, hardness: .7, stabilizer: 20, shape: style.shapes[0], texture: style.tex[0], type: (style.type || ['pluma'])[0], pressure: true, pressureMin: 20, pressureOpacityMin: 80, flow: 90, spacing: 10, angle: 0, roundness: 70, scatter: 0, jitterPosition: 0, jitterSize: 0, jitterOpacity: 0, thicknessToSpeed: 0, opacityToSpeed: 0, sizeStart: 100, sizeEnd: 100, opacityStart: 100, opacityEnd: 100, startDuration: 0 });
      safety++;
    }
    // Orden final: categorías en el orden de ibisPaint y, dentro de cada una, por nombre
    const catRank = new Map(CATEGORY_ORDER.map((c, i) => [c, i]));
    BRUSH_PRESETS.sort((a, b) => {
      const ra = catRank.has(a.category) ? catRank.get(a.category) : 99;
      const rb = catRank.has(b.category) ? catRank.get(b.category) : 99;
      if (ra !== rb) return ra - rb;
      return String(a.name).localeCompare(String(b.name), 'es', { sensitivity: 'base', numeric: true });
    });
  })();

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const uid = () => 'k_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);

  function createCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function copyCanvas(src) {
    const c = createCanvas(src.width, src.height);
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }
  function copyCanvasRegion(src, x, y, w, h) {
    x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y));
    w = Math.max(1, Math.min(src.width - x, Math.ceil(w)));
    h = Math.max(1, Math.min(src.height - y, Math.ceil(h)));
    const c = createCanvas(w, h);
    c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
    return c;
  }
  // Lienzos auxiliares reutilizables: evitan crear y liberar canvas completos en cada frame
  const _scratchPool = [];
  function scratchCanvas(slot, w, h) {
    let c = _scratchPool[slot];
    if (!c) { c = createCanvas(w, h); _scratchPool[slot] = c; }
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const cx = c.getContext('2d');
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    cx.clearRect(0, 0, w, h);
    return { c, cx };
  }

  // Búfer reutilizable del trazo: evita crear y liberar un lienzo del tamaño del
  // documento en cada trazo (en 4K son ~64 MB por asignación en PowerVR).
  let _strokeBuffer = null;
  function getStrokeBuffer(w, h) {
    if (!_strokeBuffer) _strokeBuffer = createCanvas(w, h);
    const c = _strokeBuffer;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const cx = c.getContext('2d');
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.filter = 'none';
    cx.clearRect(0, 0, w, h);
    return c;
  }
  // Copia previa al trazo reutilizable para el historial (solo un trazo a la vez).
  let _snapshotBuffer = null;
  function snapshotCanvas(src) {
    const w = src.width, h = src.height;
    if (!_snapshotBuffer) _snapshotBuffer = createCanvas(w, h);
    const c = _snapshotBuffer;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const cx = c.getContext('2d');
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.filter = 'none';
    cx.clearRect(0, 0, w, h);
    cx.drawImage(src, 0, 0);
    return c;
  }

  function hexToRgb(hex) {
    let h = String(hex || '#000000').replace('#', '');
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  // Un control deslizante, casilla o botón con foco no debe bloquear los atajos del lienzo
  function isTypingTarget(target) {
    const t = target;
    if (!t) return false;
    const tag = (t.tagName || '').toLowerCase();
    if (tag === 'textarea' || t.isContentEditable) return true;
    if (tag === 'input') {
      const ty = String(t.type || 'text').toLowerCase();
      return !['range', 'checkbox', 'radio', 'color', 'button', 'submit', 'reset', 'file', 'image'].includes(ty);
    }
    return tag === 'select';
  }
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function formatDate(ts) {
    try {
      return new Intl.DateTimeFormat('es', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
    } catch (e) {
      return new Date(ts).toLocaleString();
    }
  }

  function slugify(name) {
    return String(name || 'krea').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'krea';
  }

  function showToast(msg) {
    clearTimeout(toastTimer);
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2600);
  }

  function canvasToBlob(canvas, type = 'image/png', quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('No se pudo crear la imagen')), type, quality);
    });
  }

  function loadBlobImage(blob) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo decodificar la imagen')); };
      img.src = url;
    });
  }

  // ---------------------------------------------------------------------------
  // IndexedDB
  // ---------------------------------------------------------------------------
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB no disponible')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB error'));
    });
    return dbPromise;
  }

  async function dbGetAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbGet(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('No se pudo guardar'));
      tx.onabort = () => reject(tx.error || new Error('No se pudo guardar'));
    });
  }

  async function dbDelete(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------------------------------------------------------------------------
  // Documento y capas
  // ---------------------------------------------------------------------------
  function activeLayer() {
    if (!state.doc) return null;
    return state.doc.layers.find((l) => l.id === state.doc.activeLayerId) || state.doc.layers[state.doc.layers.length - 1] || null;
  }

  function getLayer(id) {
    return state.doc ? state.doc.layers.find((l) => l.id === id) : null;
  }

  function makeLayer(name, canvas) {
    const c = canvas || createCanvas(state.doc.width, state.doc.height);
    return {
      id: uid(), name: name || 'Capa', canvas: c, ctx: c.getContext('2d'),
      visible: true, opacity: 1, blend: 'source-over'
    };
  }

  function setupCanvasBacking() {
    const w = state.doc.width, h = state.doc.height;
    el.view.width = w; el.view.height = h;
    el.overlay.width = w; el.overlay.height = h;
    if (el.gridCanvas) { el.gridCanvas.width = w; el.gridCanvas.height = h; }
    viewCtx = el.view.getContext('2d');
    overlayCtx = el.overlay.getContext('2d');
    el.stage.style.aspectRatio = '';
    try { if (typeof hooks.onCanvasBacking === 'function') hooks.onCanvasBacking(); } catch (e) {}
  }

  // Cámara desacoplada: refs de vista + transformación GPU/CSS coalescida por frame.
  // En Android nativo, durante gestos se oculta el overlay web y se deja que la vista
  // nativa (hardware) dibuje el zoom/rotación; el CSS se aplica una sola vez al soltar.
  let viewApplyRaf = 0, nativeGestureTimer = 0, nativeGestureActive = false;
  let gestureInProgress = false, cachedStageCssW = 0, cachedStageCssH = 0;
  let lastStageTransform = null, lastStageZoomCls = null, lastStagePixelCls = null;
  const VIEW_MIN_ZOOM = 0.2;
  const VIEW_MAX_PIXEL = 64; // px CSS que ocupa un píxel del documento al máximo
  function nativeEngineActive() { try { return !!(window.KreaNativeEngine && KreaNativeEngine.isActive && KreaNativeEngine.isActive()); } catch (e) { return false; } }
  function stageScale() { const w = cachedStageCssW || (el.stage ? (el.stage.offsetWidth || el.view.getBoundingClientRect().width) : 0); return w && state.doc ? w / state.doc.width : 1; }
  // Zoom máximo dinámico: al llegar al tope cada píxel del documento mide VIEW_MAX_PIXEL px CSS.
  function viewMaxZoom() {
    const sc = stageScale() || 1;
    return Math.max(64, Math.min(4096, VIEW_MAX_PIXEL / Math.max(0.005, sc)));
  }
  // Centro base (sin transformar) del área de lienzo; cacheado para no forzar
  // getBoundingClientRect/getComputedStyle en cada pointermove/wheel (jank en Android).
  let viewGeomCache = null, viewGeomAt = 0, viewGeomDirty = true;
  let pointGeomCache = null, pointGeomKey = '';
  function invalidateViewGeometry() { viewGeomDirty = true; viewGeomCache = null; pointGeomCache = null; pointGeomKey = ''; }
  function getViewGeom() {
    const now = performance.now();
    if (!viewGeomDirty && viewGeomCache && now - viewGeomAt < 400) return viewGeomCache;
    const wrap = el.stageWrap, r = wrap.getBoundingClientRect(), cs = getComputedStyle(wrap);
    const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    const pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    viewGeomCache = {
      wrap: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
      base: { x: r.left + pl + Math.max(1, r.width - pl - pr) / 2, y: r.top + pt + Math.max(1, r.height - pt - pb) / 2 }
    };
    viewGeomAt = now; viewGeomDirty = false;
    return viewGeomCache;
  }
  function stageBaseCenter() { return getViewGeom().base; }
  window.addEventListener('resize', invalidateViewGeometry, { passive: true });
  function hideCanvasChromeDuringGesture() {
    try {
      if (el.overlay && el.overlay.style.visibility !== 'hidden') el.overlay.style.visibility = 'hidden';
      if (el.gridCanvas && el.gridCanvas.style.visibility !== 'hidden') el.gridCanvas.style.visibility = 'hidden';
      if (el.freeCanvas && el.freeCanvas.style.visibility !== 'hidden') el.freeCanvas.style.visibility = 'hidden';
    } catch (e) {}
  }
  function showCanvasChromeAfterGesture() {
    try { if (el.overlay) el.overlay.style.visibility = ''; if (el.gridCanvas) el.gridCanvas.style.visibility = ''; if (el.freeCanvas) el.freeCanvas.style.visibility = ''; } catch (e) {}
  }
  function scheduleNativeGestureEnd() {
    hideCanvasChromeDuringGesture(); nativeGestureActive = true; gestureInProgress = true;
    if (nativeGestureTimer) clearTimeout(nativeGestureTimer);
    nativeGestureTimer = setTimeout(() => {
      nativeGestureTimer = 0; nativeGestureActive = false; gestureInProgress = false;
      applyViewTransform(); showCanvasChromeAfterGesture();
    }, 110);
  }
  function applyGestureView() {
    if (!el.stage.classList.contains('gesturing')) { try { el.stage.classList.add('gesturing'); } catch (e) {} }
    gestureInProgress = true;
    hideCanvasChromeDuringGesture();
    const adaptive = !!(window.KreaAdaptive && KreaAdaptive.isPresenting && KreaAdaptive.isPresenting());
    if (nativeEngineActive()) {
      scheduleNativeGestureEnd();
      try { window.KreaNativeEngine && typeof window.KreaNativeEngine.onViewChanged === 'function' && window.KreaNativeEngine.onViewChanged(); } catch (err) {}
    } else if (adaptive) {
      // Cámara GPU: el motor adaptativo dibuja el documento con la cámara en refs;
      // se oculta el overlay web durante el gesto para no repintar la capa software.
      nativeGestureActive = true;
      if (nativeGestureTimer) clearTimeout(nativeGestureTimer);
      nativeGestureTimer = setTimeout(() => {
        nativeGestureTimer = 0; nativeGestureActive = false; gestureInProgress = false;
        applyViewTransform(); showCanvasChromeAfterGesture();
      }, 110);
      try { window.KreaAdaptive.setCamera({ zoom: viewZoom, panX: viewPanX, panY: viewPanY, rot: viewRot }); window.KreaAdaptive.requestRender(); } catch (err) {}
    } else {
      // Web/Android por CSS GPU: transform directo en el mismo evento para que el
      // lienzo siga al dedo sin el retardo extra de un requestAnimationFrame.
      if (viewApplyRaf) { cancelAnimationFrame(viewApplyRaf); viewApplyRaf = 0; }
      applyViewTransform(true);
    }
  }
  function finishGestureView() {
    try { el.stage.classList.remove('gesturing'); } catch (e) {}
    gestureInProgress = false;
    if (nativeGestureTimer) { clearTimeout(nativeGestureTimer); nativeGestureTimer = 0; }
    nativeGestureActive = false;
    if (viewApplyRaf) { cancelAnimationFrame(viewApplyRaf); viewApplyRaf = 0; }
    applyViewTransform();
    showCanvasChromeAfterGesture();
  }
  function scheduleApplyViewTransform() {
    if (viewApplyRaf) return;
    viewApplyRaf = requestAnimationFrame(() => { viewApplyRaf = 0; applyViewTransform(); });
  }
  function flushScheduledViewTransform() {
    if (viewApplyRaf) { cancelAnimationFrame(viewApplyRaf); viewApplyRaf = 0; }
    applyViewTransform();
  }
  // Mantiene el lienzo siempre dentro de límites visibles al mover/panoramizar.
  function clampViewPan() {
    try {
      if (!el.stage || !el.stageWrap) return;
      const geom = getViewGeom(), wrap = geom.wrap;
      if (wrap.width < 10 || wrap.height < 10) return;
      const base = geom.base;
      const sw = (cachedStageCssW || el.stage.offsetWidth || 1) * viewZoom;
      const sh = (cachedStageCssH || el.stage.offsetHeight || 1) * viewZoom;
      const keepX = sw <= wrap.width ? sw / 2 : Math.min(84, sw * 0.25);
      const keepY = sh <= wrap.height ? sh / 2 : Math.min(84, sh * 0.25);
      const minCx = sw <= wrap.width ? wrap.left + sw / 2 : wrap.left + keepX - sw / 2;
      const maxCx = sw <= wrap.width ? wrap.right - sw / 2 : wrap.right - keepX + sw / 2;
      const minCy = sh <= wrap.height ? wrap.top + sh / 2 : wrap.top + keepY - sh / 2;
      const maxCy = sh <= wrap.height ? wrap.bottom - sh / 2 : wrap.bottom - keepY + sh / 2;
      viewPanX = clamp(viewPanX, minCx - base.x, Math.max(minCx - base.x, maxCx - base.x));
      viewPanY = clamp(viewPanY, minCy - base.y, Math.max(minCy - base.y, maxCy - base.y));
    } catch (e) {}
  }
  function applyViewTransform(skipClamp) {
    if (!el.stage) return;
    if (!skipClamp) clampViewPan();
    if (el.stage.style.transformOrigin !== 'center center') el.stage.style.transformOrigin = 'center center';
    const rot = ((viewRot % 360) + 360) % 360;
    const parts = [`translate3d(${viewPanX.toFixed(2)}px, ${viewPanY.toFixed(2)}px, 0)`];
    if (Math.abs(rot) > 0.01 && Math.abs(rot - 360) > 0.01) parts.push(`rotate(${rot.toFixed(2)}deg)`);
    if (Math.abs(viewZoom - 1) > 0.0005) parts.push(`scale(${viewZoom.toFixed(4)})`);
    const tf = parts.join(' ');
    if (tf !== lastStageTransform) {
      el.stage.style.transform = tf; lastStageTransform = tf;
      try { document.dispatchEvent(new CustomEvent('krea:viewchange', { detail: { zoom: viewZoom, panX: viewPanX, panY: viewPanY, rot: viewRot } })); } catch (err) {}
    }
    const zoomed = viewZoom > 1.02;
    if (zoomed !== lastStageZoomCls) { el.stage.classList.toggle('zoomed', zoomed); lastStageZoomCls = zoomed; }
    // A partir de ~6 px CSS por píxel del documento, pixelado nítido para poder ver píxeles individuales.
    if (!state.doc) return;
    const sc = (cachedStageCssW > 0 ? cachedStageCssW : (el.stage.offsetWidth || 0)) / state.doc.width || 1;
    const pixelZoom = viewZoom * sc >= 6;
    if (pixelZoom !== lastStagePixelCls) { el.stage.classList.toggle('pixel-zoom', pixelZoom); lastStagePixelCls = pixelZoom; }
    if (!gestureInProgress) {
      try { if (window.KreaAdaptive && typeof window.KreaAdaptive.setCamera === 'function') window.KreaAdaptive.setCamera({ zoom: viewZoom, panX: viewPanX, panY: viewPanY, rot: viewRot }); } catch (err) {}
      try { if (window.KreaNativeEngine && typeof window.KreaNativeEngine.onViewChanged === 'function') window.KreaNativeEngine.onViewChanged(); } catch (err) {}
    }
  }
  // Cambia el zoom del lienzo manteniendo fijo el centro del área de trabajo.
  function setViewZoom(newZoom, defer) {
    if (!state.doc) return;
    const target = clamp(+newZoom || 1, VIEW_MIN_ZOOM, viewMaxZoom());
    if (Math.abs(target - viewZoom) < 0.0005) return;
    if (nativeEngineActive()) { setViewFromNative(target, viewPanX, viewPanY, viewRot); return; }
    if (window.KreaAdaptive && KreaAdaptive.isPresenting && KreaAdaptive.isPresenting()) { setViewFromNative(target, viewPanX, viewPanY, viewRot); return; }
    const r = el.stageWrap.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const base = stageBaseCenter();
    const ratio = target / viewZoom;
    viewPanX = cx - base.x - ratio * (cx - base.x - viewPanX);
    viewPanY = cy - base.y - ratio * (cy - base.y - viewPanY);
    viewZoom = target;
    if (defer) scheduleApplyViewTransform(); else applyViewTransform();
  }
  function zoomCanvasStep(dir) {
    if (!state.doc) return;
    setViewZoom(viewZoom * (dir > 0 ? 1.25 : 0.8));
  }
  // Mini slider de zoom (tableta/PC): escala logarítmica de 20 % a 3200 %.
  const ZOOM_SLIDER_MIN = 0.2, ZOOM_SLIDER_MAX = 32;
  function zoomToSliderValue(z) {
    const t = Math.log(clamp(z, ZOOM_SLIDER_MIN, ZOOM_SLIDER_MAX) / ZOOM_SLIDER_MIN) / Math.log(ZOOM_SLIDER_MAX / ZOOM_SLIDER_MIN);
    return Math.round(clamp(t, 0, 1) * 1000);
  }
  function sliderValueToZoom(v) {
    const t = clamp((+v || 0) / 1000, 0, 1);
    return ZOOM_SLIDER_MIN * Math.pow(ZOOM_SLIDER_MAX / ZOOM_SLIDER_MIN, t);
  }
  function syncZoomQuickUI() {
    const inp = el.qZoom; if (!inp) return;
    const z = clamp(viewZoom || 1, ZOOM_SLIDER_MIN, ZOOM_SLIDER_MAX);
    const pos = zoomToSliderValue(z);
    if (String(pos) !== inp.value) inp.value = String(pos);
    const pct = Math.round((viewZoom || 1) * 100);
    const txt = pct + '%';
    const out = document.getElementById('qsZoomVal');
    if (out && out.textContent !== txt) out.textContent = txt;
    const fill = (pos / 10).toFixed(1) + '%';
    inp.style.setProperty('--fill', fill);
    try { const wrap = inp.closest('.csp-zoom-slider'); if (wrap) wrap.style.setProperty('--fill', fill); } catch (e) {}
    inp.setAttribute('aria-valuetext', txt);
  }
  window.__kreaSyncZoom = syncZoomQuickUI;

  function resetViewTransform() {
    viewZoom = 1; viewPanX = 0; viewPanY = 0; viewRot = 0; nativeGestureActive = false; gestureInProgress = false;
    if (nativeGestureTimer) { clearTimeout(nativeGestureTimer); nativeGestureTimer = 0; }
    if (viewApplyRaf) { cancelAnimationFrame(viewApplyRaf); viewApplyRaf = 0; }
    try { el.stage.classList.remove('gesturing'); } catch (e) {}
    showCanvasChromeAfterGesture(); applyViewTransform();
  }
  // El pellizco nativo (Opción 2) actualiza la vista del lienzo a través de esta función
  function setViewFromNative(zoomN, panXN, panYN, rotN) {
    viewZoom = clamp(+zoomN || 1, VIEW_MIN_ZOOM, viewMaxZoom());
    viewPanX = +panXN || 0; viewPanY = +panYN || 0; viewRot = +rotN || 0;
    if (nativeEngineActive()) scheduleNativeGestureEnd();
    else applyViewTransform();
  }
  // Rotación libre de la vista alrededor de un punto de pantalla (rueda Mayús, trackpad o menú).
  function rotateAtPoint(newRotDeg, cx, cy, defer) {
    newRotDeg = +newRotDeg || 0;
    let d = (newRotDeg - viewRot) * Math.PI / 180;
    if (Math.abs(d) < 1e-6) return;
    const base = stageBaseCenter();
    const vx = cx - base.x - viewPanX, vy = cy - base.y - viewPanY;
    const cos = Math.cos(d), sin = Math.sin(d);
    viewPanX = cx - base.x - (vx * cos - vy * sin);
    viewPanY = cy - base.y - (vx * sin + vy * cos);
    viewRot = newRotDeg;
    if (defer) scheduleApplyViewTransform(); else applyViewTransform();
  }
  function rotateViewBy(deltaDeg, cx, cy) {
    const base = stageBaseCenter();
    rotateAtPoint(viewRot + (+deltaDeg || 0), (typeof cx === 'number' ? cx : base.x), (typeof cy === 'number' ? cy : base.y), true);
  }
  function setViewRotation(deg) { viewRot = +deg || 0; applyViewTransform(); }
  function viewRotationDeg() { return ((viewRot % 360) + 360) % 360; }

  function fitCanvas() {
    if (!state.doc) return;
    if (lastFitDocId !== state.doc.id) { lastFitDocId = state.doc.id; viewZoom = 1; viewPanX = 0; viewPanY = 0; viewRot = 0; }
    const cs = getComputedStyle(el.stageWrap);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const padT = parseFloat(cs.paddingTop) || 0;
    const padB = parseFloat(cs.paddingBottom) || 0;
    const availW = Math.max(100, el.stageWrap.clientWidth - padL - padR);
    const availH = Math.max(100, el.stageWrap.clientHeight - padT - padB);
    let scale = Math.max(0.05, Math.min(availW / state.doc.width, availH / state.doc.height, 1.6));
    if (state.freeCanvasOn) scale *= 0.72; // deja margen visible para dibujar fuera del lienzo
    el.stage.style.width = Math.max(80, Math.round(state.doc.width * scale)) + 'px';
    el.stage.style.height = Math.max(80, Math.round(state.doc.height * scale)) + 'px';
    cachedStageCssW = Math.max(80, Math.round(state.doc.width * scale));
    cachedStageCssH = Math.max(80, Math.round(state.doc.height * scale));
    invalidateViewGeometry();
    applyViewTransform();
    try { syncZoomQuickUI(); } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // Panel flotante (ventana de pincel/color y capas)
  // ---------------------------------------------------------------------------
  function isPanelOpen() {
    return el.sidebar.classList.contains('open');
  }
  function colorWindowEl() { return document.getElementById('colorFloatWindow'); }
  function isColorWindowOpen() {
    const cw = colorWindowEl(); return !!(cw && cw.classList.contains('open'));
  }
  const COLOR_OPEN_KEY = 'krea:colorWindowOpen';
  function syncPanelOpenClass() {
    if (!el.workspace) return;
    const sideOpen = isPanelOpen();
    el.workspace.classList.toggle('panel-open', sideOpen || isColorWindowOpen());
    el.workspace.classList.toggle('sidebar-open', sideOpen);
    el.workspace.classList.toggle('panel-settings-active', sideOpen && currentPanelTab === 'settings' && !!el.sidebar && el.sidebar.classList.contains('open'));
  }

  function updateRailState() {
    const open = isPanelOpen();
    const colorOpen = isColorWindowOpen();
    if (el.railLayersBtn) {
      el.railLayersBtn.classList.toggle('active', open && currentPanelTab === 'layers');
      el.railLayersBtn.setAttribute('aria-expanded', String(open && currentPanelTab === 'layers'));
    }
    if (el.railColorBtn) {
      el.railColorBtn.classList.toggle('active', colorOpen);
      el.railColorBtn.setAttribute('aria-expanded', String(colorOpen));
    }
    if (el.sizeCircleBtn) {
      el.sizeCircleBtn.classList.toggle('active', open && currentPanelTab === 'settings');
    }
  }

  function setPanelTab(tab) {
    if (tab === 'color') { openColorWindow(); return; }
    if (!['settings', 'layers'].includes(tab)) tab = 'settings';
    if (state.bgColorPick && tab !== 'color') stopBgColorPick(true);
    currentPanelTab = tab;
    if (el.sidebar) el.sidebar.classList.toggle('panel-settings-active', currentPanelTab === 'settings');
    if (el.workspace) el.workspace.classList.toggle('panel-settings-active', currentPanelTab === 'settings' && el.sidebar && el.sidebar.classList.contains('open'));
    el.sheetTabs.forEach((b) => b.classList.toggle('active', b.dataset.panelTab === currentPanelTab));
    const paneMap = { settings: 'panelSettings', layers: 'panelLayers' };
    el.sheetPanes.forEach((p) => { if (p.id === 'panelColor') return; p.classList.toggle('active', p.id === paneMap[currentPanelTab]); });
    updateRailState();
  }

  // Ventana de Color independiente y estática en PC/tableta: no se reemplaza ni se
  // cierra al abrir Capas, Pincel, menús u otras ventanas; solo la oculta su botón/toggle.
  function openColorWindow() {
    const cw = colorWindowEl(); if (!cw) return;
    const pane = document.getElementById('panelColor'); if (pane) pane.classList.add('active');
    cw.classList.add('open'); cw.classList.add('panel-color-active');
    el.sheetTabs.forEach((b) => b.classList.toggle('active', b.dataset.panelTab === 'color'));
    try { localStorage.setItem(COLOR_OPEN_KEY, '1'); } catch (e) {}
    updateRailState(); syncPanelOpenClass();
    try { document.dispatchEvent(new CustomEvent('krea:panelclose')); } catch (e) {}
    try {
      if (window.KreaReskin && typeof window.KreaReskin.applyColorWindowSize === 'function') {
        requestAnimationFrame(() => { try { window.KreaReskin.applyColorWindowSize(); } catch (e) {} });
      }
    } catch (e) {}
    setTimeout(() => { try { if (window.KreaReskin && window.KreaReskin.fitColorWheel) window.KreaReskin.fitColorWheel(); } catch (e) {} }, 70);
    try { document.dispatchEvent(new CustomEvent('krea:panelopen', { detail: { tab: 'color' } })); } catch (e) {}
  }

  function closeColorWindow() {
    const cw = colorWindowEl(); if (!cw || !cw.classList.contains('open')) return;
    if (state.bgColorPick) stopBgColorPick(true);
    try { if (window.KreaReskin && window.KreaReskin.resetColorWindow) window.KreaReskin.resetColorWindow(); } catch (e) {}
    cw.classList.remove('open'); cw.classList.remove('panel-color-active');
    const pane = document.getElementById('panelColor'); if (pane) pane.classList.remove('active');
    el.sheetTabs.forEach((b) => b.classList.toggle('active', b.dataset.panelTab === currentPanelTab && currentPanelTab !== 'color'));
    try { localStorage.setItem(COLOR_OPEN_KEY, '0'); } catch (e) {}
    updateRailState(); syncPanelOpenClass();
    try { document.dispatchEvent(new CustomEvent('krea:panelclose')); } catch (e) {}
  }

  function openPanel(tab = 'settings') {
    if (tab === 'color') { openColorWindow(); return; }
    try { document.dispatchEvent(new CustomEvent('krea:panelclose')); } catch (e) {}
    if (state.bgColorPick) stopBgColorPick(true);
    if (el.toolPalette && el.toolPalette.classList.contains('open')) { el.toolPalette.classList.remove('open'); if (el.railBrushBtn) { el.railBrushBtn.classList.remove('active'); el.railBrushBtn.setAttribute('aria-expanded', 'false'); } }
    setPanelTab(tab);
    el.sidebar.classList.add('open');
    el.sidebar.classList.toggle('panel-settings-active', currentPanelTab === 'settings');
    syncPanelOpenClass();
    updateRailState();
    // El ajuste del lienzo al espacio disponible lo hace el ResizeObserver del stageWrap
    // solo si el área realmente cambia (en móvil el panel flota y no redimensiona el lienzo).
    // Al abrir el panel de capas, actualizar sus miniaturas (se omiten mientras está cerrado)
    if (tab === 'layers') { setTimeout(() => { try { updateLayerThumbnails(); } catch (e) {} }, 40); }
    // El panel ya está visible: el contenido pesado (lista de pinceles, etc.) se
    // rellena después del primer pintado para que la apertura responda al instante.
    const firePanelOpen = () => { try { document.dispatchEvent(new CustomEvent('krea:panelopen', { detail: { tab } })); } catch (e) {} };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(firePanelOpen, 0));
    else firePanelOpen();
  }

  // Ventana de Color estática: mientras esté abierta no se cierra sola al dibujar,
  // trazar, tocar el lienzo ni abrir menús/paneles; solo se oculta si el usuario
  // pulsa su botón/toggle de Color (o Atrás en Android).
  function isColorPanelFloating() {
    try { return isColorWindowOpen(); } catch (e) { return false; }
  }

  function closePanel() {
    if (state.bgColorPick) stopBgColorPick(true);
    if (!isPanelOpen()) return;
    el.sidebar.classList.remove('open');
    syncPanelOpenClass();
    updateRailState();
    try { document.dispatchEvent(new CustomEvent('krea:panelclose')); } catch (e) {}
  }

  function togglePanel(tab) {
    if (tab === 'color') { if (isColorWindowOpen()) closeColorWindow(); else openColorWindow(); return; }
    if (isPanelOpen() && currentPanelTab === tab) closePanel();
    else openPanel(tab);
  }

  // ---------------------------------------------------------------------------
  // Paleta flotante de herramientas
  // ---------------------------------------------------------------------------
  function setToolPaletteOpen(open) {
    if (!el.toolPalette) return;
    el.toolPalette.classList.toggle('open', open);
    if (el.workspace) el.workspace.classList.toggle('tool-palette-open', !!open);
    if (el.toolPaletteBtn) el.toolPaletteBtn.classList.toggle('active', open);
    if (el.railBrushBtn) { el.railBrushBtn.classList.toggle('active', open); el.railBrushBtn.setAttribute('aria-expanded', String(open)); }
  }

  function closeToolPalette() { setToolPaletteOpen(false); }

  // ---------------------------------------------------------------------------
  // Pantallas: inicio y editor
  // ---------------------------------------------------------------------------
  // Sesión persistente: recuerda si el usuario estaba dentro del editor, con qué
  // proyecto, herramienta y color. Así al volver a la app (o si Android recrea la
  // actividad) se retoma el lienzo en vez de "salir" a la pantalla de inicio.
  const SESSION_KEY = 'krea:session';
  function readSession() { try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } }
  function writeSession(patch) { const cur = readSession() || {}; const next = Object.assign(cur, patch || {}); try { localStorage.setItem(SESSION_KEY, JSON.stringify(next)); } catch (e) {} return next; }
  function persistSession() {
    if (!state.doc) return;
    const safeTool = SELECTION_TOOLS.includes(state.tool) ? (SELECTION_TOOLS.includes(state.prevTool) ? 'brush' : (state.prevTool || 'brush')) : state.tool;
    const safePrev = SELECTION_TOOLS.includes(state.prevTool) ? 'brush' : state.prevTool;
    writeSession({
      editorOpen: !el.editorScreen.classList.contains('hidden'),
      projectId: state.currentProjectId || state.doc.id,
      tool: safeTool, prevTool: safePrev, color: state.color,
      smartShape: !!state.smartShape, updatedAt: Date.now()
    });
  }
  let lastExitFlushAt = 0;
  function flushOnExit() {
    const now = performance.now();
    if (now - lastExitFlushAt < 1500) return;
    lastExitFlushAt = now;
    if (state.dirty && state.doc) { try { saveProject(true); } catch (e) {} }
    // El respaldo en Google Drive se guarda SOLO al salir (no en cada edición).
    try { if (window.KreaDrive && typeof KreaDrive.flushAutoBackup === 'function') KreaDrive.flushAutoBackup(); } catch (e) {}
  }
  function onAppPause() {
    try { cancelPendingTouch(); } catch (e) {}
    if (fastStroke) { try { finishFastStroke(); } catch (e) { cancelFastStroke(); } }
    if (stroke) { try { finishStroke(); } catch (e) { stroke = null; } }
    persistSession();
    flushOnExit();
  }
  let appResumeRaf = 0;
  function onAppResume() {
    try { cancelPendingTouch(); } catch (e) {}
    lastExitFlushAt = 0;
    // Al volver a la app basta un repintado; el tamaño lo vigila el ResizeObserver.
    if (appResumeRaf) { try { cancelAnimationFrame(appResumeRaf); } catch (e) {} }
    appResumeRaf = requestAnimationFrame(() => {
      appResumeRaf = 0;
      try { renderComposite(); renderOverlay(); } catch (e) {}
      try { scheduleWasmPrewarm(450); } catch (e) {}
    });
  }
  // Botón Atrás de Android / navegador: cierra diálogos, paneles y menús; nunca sale de la app
  function handleBack() {
    try {
      if (fastStroke) { try { finishFastStroke(); } catch (e) { cancelFastStroke(); } return true; }
      if (window.KreaUI && typeof window.KreaUI.closeIbisSelect === 'function' && window.KreaUI.closeIbisSelect()) return true;
      const dialogs = Array.from(document.querySelectorAll('dialog[open]'));
      // El tutorial de bienvenida no debe cerrarse por accidente con Atrás: solo avanza/cierra si es otro diálogo
      const d = dialogs.length ? dialogs[dialogs.length - 1] : null;
      if (d) {
        if (d.id === 'welcomeDialog') { const skip = document.getElementById('wlSkipBtn'); if (skip) skip.click(); return true; }
        try { d.close(); } catch (e) { d.removeAttribute('open'); }
        return true;
      }
      if (window.KreaDrive && typeof KreaDrive.isOpen === 'function' && KreaDrive.isOpen()) { try { KreaDrive.close(); } catch (e) {} return true; }
      if (window.Krea3D && typeof Krea3D.active === 'function' && Krea3D.active()) { try { if (Krea3D.setEditMode) Krea3D.setEditMode(false); else if (Krea3D.exitEdit) Krea3D.exitEdit(); } catch (e) {} return true; }
      if (isPanelOpen()) { closePanel(); return true; }
      if (isColorWindowOpen()) { closeColorWindow(); return true; }
      if (el.toolPalette && el.toolPalette.classList.contains('open')) { closeToolPalette(); return true; }
      // Solo las ventanas realmente abiertas (.open / :not(.hidden)); nunca añadir
      // .hidden a los popup-panel cerrados, porque dejarían de abrirse para siempre.
      const pops = Array.from(document.querySelectorAll('.popup-panel.open, .lp-pop:not(.hidden), .color-style-menu:not(.hidden), .ref-menu:not(.hidden), .anim-bar-menu:not(.hidden)'));
      if (pops.length) {
        try { window.KreaUI && window.KreaUI.closePopups && window.KreaUI.closePopups(); } catch (e) {}
        pops.forEach((p) => {
          if (p.classList.contains('popup-panel')) p.classList.remove('open');
          else p.classList.add('hidden');
        });
        return true;
      }
      if (window.KreaUI && typeof window.KreaUI.isZen === 'function' && window.KreaUI.isZen()) { try { window.KreaUI.toggleUiTransparent(false); } catch (e) {} return true; }
      if (el.editorScreen && !el.editorScreen.classList.contains('hidden')) {
        // Dentro de un proyecto (lienzo / modo dibujar) el botón Atrás del móvil
        // nunca sale del proyecto ni de la app: solo cierra paneles/diálogos/menús.
        if (state.dirty && state.doc) { try { saveProject(true); } catch (e) {} }
        return true;
      }
    } catch (e) {}
    return true; // siempre manejado: el botón Atrás nunca cierra la app
  }

  function showHome() {
    // Menú principal (estilo ibisPaint): al abrir la app no se entra solo al último
    // proyecto; se muestra el inicio para crear un lienzo nuevo o continuar/abrir uno guardado.
    if (state.bgColorPick) stopBgColorPick(true);
    closePanel();
    closeToolPalette();
    try { window.KreaUI && window.KreaUI.closePopups && window.KreaUI.closePopups(); } catch (e) {}
    // El botón Continuar solo se muestra si hay un proyecto restaurado/actual guardado.
    try {
      const hasProject = !!(state.doc && state.currentProjectId && localStorage.getItem('krea:lastProject'));
      if (el.homeContinueBtn) el.homeContinueBtn.style.display = hasProject ? '' : 'none';
    } catch (e) {}
    el.editorScreen.classList.add('hidden');
    el.homeScreen.classList.remove('hidden');
    document.documentElement.classList.add('krea-ready');
    document.title = 'Krea';
    writeSession({ editorOpen: false, updatedAt: Date.now() });
    renderHomeRecent();
    setTimeout(() => { try { renderHomeRecent(); } catch (e) {} }, 140);
  }

  function openEditorScreen() {
    closePanel();
    closeToolPalette();
    el.homeScreen.classList.add('hidden');
    el.editorScreen.classList.remove('hidden');
    // Revelar la interfaz solo cuando el CSS ya está aplicado y el editor está listo.
    document.documentElement.classList.add('krea-ready');
    // La ventana de Color abierta se conserva como ventana estática también al volver al editor.
    try {
      if (localStorage.getItem(COLOR_OPEN_KEY) === '1' && !isColorWindowOpen()) setTimeout(() => { try { openColorWindow(); } catch (e) {} }, 35);
    } catch (e) {}
    persistSession();
    requestAnimationFrame(() => { fitCanvas(); renderComposite(); });
    setTimeout(() => { fitCanvas(); renderComposite(); }, 90);
    try { scheduleWasmPrewarm(450); } catch (e) {}
  }

  async function renderHomeRecent() {
    if (!el.homeRecent) return;
    // El inicio usa el ranking de dibujos subidos (assets/ranking); no hace falta leer IndexedDB.
    if (el.homeRecent.style.display === 'none' || el.homeRecent.offsetParent === null) return;
    homeObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    homeObjectUrls = [];
    el.homeRecent.innerHTML = '';
    let records = [];
    try { records = await dbGetAll(); } catch (e) { records = []; }
    records = records.filter((r) => !r.deletedAt);
    records.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    records = records.slice(0, 8);
    if (!records.length) {
      const empty = document.createElement('div');
      empty.className = 'home-recent-empty';
      empty.textContent = 'Aún no hay proyectos guardados. Toca «Nuevo lienzo» para empezar a dibujar.';
      el.homeRecent.appendChild(empty);
      return;
    }
    let rankIdx = 0;
    for (const record of records) {
      rankIdx++;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'home-recent-card';
      const img = document.createElement('img');
      img.className = 'home-recent-thumb';
      img.alt = record.name || 'Proyecto';
      if (record.thumb) {
        const url = URL.createObjectURL(record.thumb);
        homeObjectUrls.push(url);
        img.src = url;
      }
      const name = document.createElement('span');
      name.className = 'home-recent-name';
      name.textContent = record.name || 'Sin título';
      const meta = document.createElement('span');
      meta.className = 'home-recent-meta';
      meta.textContent = `${record.width} × ${record.height}`;
      const rank = document.createElement('span'); rank.className = 'home-recent-rank'; rank.textContent = String(rankIdx);
      card.append(rank, img, name, meta);
      card.addEventListener('click', () => openProjectRecord(record));
      el.homeRecent.appendChild(card);
    }
  }

  async function newDocument({ name, width, height, background, dpi, persist = true }) {
    state.doc = {
      id: uid(), name: name || 'Sin título', width, height, background, bgTexture: null, dpi: dpi || 96,
      layers: [], activeLayerId: null
    };
    state.currentProjectId = state.doc.id;
    const base = makeLayer('Capa 1');
    state.doc.layers.push(base);
    state.doc.activeLayerId = base.id;
    state.selection = null; state.selectionOverlay = null;
    state.undoStack.length = 0; state.redoStack.length = 0;
    try { if (window.KreaIO && typeof window.KreaIO.resetAnimation === 'function') window.KreaIO.resetAnimation(); } catch (e) {}
    setupCanvasBacking();
    fitCanvas();
    updateSelectionState();
    rebuildLayerList();
    updateLayerProperties();
    updateHistoryButtons();
    updateHeader();
    renderComposite();
    if (persist) {
      setSaveStatus('saving', 'Guardando…');
      await saveProject(true);
    } else {
      setSaveStatus('clean', 'Sin guardar');
    }
    try { scheduleWasmPrewarm(450); } catch (e) {}
  }

  // Documento temporal (no se guarda en la galería): se usa para el lienzo de prueba
  // del patrón de pincel y para otras vistas previas que no deben persistir.
  async function newTransientDocument({ name, width, height, background, dpi }) {
    state.doc = {
      id: uid(), name: name || 'Prueba de patrón', width, height, background: background === undefined ? '#ffffff' : background, bgTexture: null, dpi: dpi || 96,
      layers: [], activeLayerId: null, _transient: true
    };
    state.currentProjectId = null;
    const base = makeLayer('Capa 1');
    state.doc.layers.push(base);
    state.doc.activeLayerId = base.id;
    state.selection = null; state.selectionOverlay = null;
    state.undoStack.length = 0; state.redoStack.length = 0;
    try { if (window.KreaIO && typeof window.KreaIO.resetAnimation === 'function') window.KreaIO.resetAnimation(); } catch (e) {}
    setupCanvasBacking();
    fitCanvas();
    updateSelectionState();
    rebuildLayerList();
    updateLayerProperties();
    updateHistoryButtons();
    updateHeader();
    renderComposite();
    markClean();
  }

  function updateHeader() {
    if (!state.doc) return;
    el.projectName.value = state.doc.name;
    el.docInfo.textContent = `${state.doc.width} × ${state.doc.height} · ${state.doc.dpi || 96} dpi`;
    document.title = `${state.doc.name} — Krea`;
    syncBackgroundButtons();
  }

  function syncBackgroundButtons() {
    const bg = state.doc ? state.doc.background : null;
    const isColor = typeof bg === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(bg);
    const colorBtn = document.getElementById('bgColorBtn');
    if (colorBtn) {
      colorBtn.style.background = isColor ? bg : '#ffffff';
      colorBtn.classList.toggle('active', isColor);
      colorBtn.classList.toggle('is-light', !isColor || isLightColor(bg));
    }
    if (el.bgButtons) el.bgButtons.forEach((btn) => {
      const v = btn.dataset.bg; if (!v) return;
      const active = v === 'transparent' ? !bg : (v === 'checker' || v === 'checker-dark' ? bg === v : bg === v);
      btn.classList.toggle('active', active);
    });
    const tex = state.doc && state.doc.bgTexture && state.doc.bgTexture.id && state.doc.bgTexture.id !== 'none' ? state.doc.bgTexture : null;
    const texBtn = document.getElementById('bgTextureBtn');
    if (texBtn) { texBtn.classList.toggle('active', !!tex); texBtn.title = tex ? `Textura del lienzo: ${tex.id}` : 'Textura del lienzo'; }
  }
  function isLightColor(hex) {
    try { const [r, g, b] = hexToRgb(hex); return (r * 0.299 + g * 0.587 + b * 0.114) > 150; } catch (e) { return true; }
  }
  // Color del lienzo con el selector de color real de Krea: al elegir un color en
  // la rueda/paleta/sliders se aplica al fondo; al terminar se restaura el color del pincel.
  let bgColorPickPrev = null, bgColorPickPrevBg = null;
  function syncBgPickBanner() {
    const on = !!state.bgColorPick;
    document.body.classList.toggle('bg-color-pick', on);
    const b = document.getElementById('bgPickBanner'); if (b) b.classList.toggle('hidden', !on);
    const col = document.getElementById('panelColor');
    if (col) col.classList.toggle('picking-bg', on);
  }
  function startBgColorPick() {
    if (!state.doc) return;
    if (bgColorPickPrev !== null) { syncBgPickBanner(); return; }
    bgColorPickPrev = state.color;
    bgColorPickPrevBg = state.doc.background;
    state.bgColorPick = true;
    const curBg = typeof state.doc.background === 'string' && /^#[0-9a-f]{3,6}$/i.test(state.doc.background) ? state.doc.background : '#ffffff';
    syncBgPickBanner();
    // Muestra el color actual del fondo en el selector sin modificar el fondo todavía
    const wasPick = state.bgColorPick; state.bgColorPick = false;
    setColor(curBg);
    state.bgColorPick = wasPick;
    openPanel('color');
    const t = Array.from(document.querySelectorAll('#panelColor .sheet-tab')).find((b) => /RVA|Rueda/i.test(b.textContent || ''));
    if (t) t.click();
    showToast('Elige el color del lienzo en el selector');
  }
  function stopBgColorPick(keep) {
    if (bgColorPickPrev === null) return;
    const prevColor = bgColorPickPrev, prevBg = bgColorPickPrevBg;
    bgColorPickPrev = null; bgColorPickPrevBg = null;
    state.bgColorPick = false;
    syncBgPickBanner();
    if (keep === false) { if (state.doc) setBackground(prevBg === undefined ? '#ffffff' : prevBg); }
    setColor(prevColor);
  }
  function setBackground(value) {
    if (!state.doc) return;
    if (state.doc._bgLocked) { showToast('Fondo fijado: desactiva «Fijar BG» en el modo clip para cambiarlo'); return; }
    state.doc.background = (value === 'transparent' || value == null) ? null : value;
    syncBackgroundButtons();
    renderComposite();
    updateLayerThumbnails();
    markDirty();
    try { document.dispatchEvent(new CustomEvent('krea:bg')); } catch (e) {}
  }
  function setCanvasTexture(tex) {
    if (!state.doc) return;
    if (state.doc._bgLocked) { showToast('Fondo fijado: desactiva «Fijar BG» en el modo clip para cambiarlo'); return; }
    const id = tex && tex.id ? String(tex.id) : 'none';
    if (!id || id === 'none') state.doc.bgTexture = null;
    else state.doc.bgTexture = { id, strength: clamp(tex.strength == null ? 100 : +tex.strength, 0, 100) };
    syncBackgroundButtons();
    renderComposite();
    updateLayerThumbnails();
    markDirty();
    try { document.dispatchEvent(new CustomEvent('krea:bg')); } catch (e) {}
  }
  // Texturas procedurales del lienzo (recreación propia, sin imágenes externas)
  const bgTextureCache = new Map();
  function getBgTextureTile(id) {
    if (bgTextureCache.has(id)) return bgTextureCache.get(id);
    const S = 128; const c = createCanvas(S, S), ctx = c.getContext('2d');
    const rnd = (k) => { const v = Math.sin(k * 12.9898 + id.length * 78.233) * 43758.5453; return v - Math.floor(v); };
    ctx.clearRect(0, 0, S, S);
    if (id === 'paper') {
      for (let i = 0; i < 900; i++) { const x = rnd(i * 3 + 1) * S, y = rnd(i * 3 + 2) * S, a = 0.025 + rnd(i * 3 + 3) * 0.07; ctx.fillStyle = rnd(i + 7) > .5 ? `rgba(60,50,35,${a})` : `rgba(255,255,255,${a * 1.5})`; ctx.fillRect(x, y, 1 + rnd(i + 9) * 2.2, 1 + rnd(i + 11) * 1.6); }
      for (let i = 0; i < 26; i++) { ctx.strokeStyle = `rgba(80,70,50,${0.035 + rnd(i + 50) * 0.04})`; ctx.lineWidth = 0.7; ctx.beginPath(); const x = rnd(i + 21) * S, y = rnd(i + 22) * S; ctx.moveTo(x, y); ctx.lineTo(x + 8 + rnd(i + 23) * 26, y + (rnd(i + 24) - .5) * 8); ctx.stroke(); }
    } else if (id === 'watercolor') {
      for (let i = 0; i < 34; i++) { const x = rnd(i * 5 + 1) * S, y = rnd(i * 5 + 2) * S, r = 16 + rnd(i * 5 + 3) * 44; const g = ctx.createRadialGradient(x, y, 0, x, y, r); const dark = rnd(i + 60) > .45; g.addColorStop(0, dark ? 'rgba(40,55,70,0.08)' : 'rgba(255,255,255,0.12)'); g.addColorStop(0.7, dark ? 'rgba(40,55,70,0.035)' : 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    } else if (id === 'canvas') {
      for (let y = 0; y < S; y += 4) { ctx.fillStyle = `rgba(30,28,25,${0.05 + (y % 8 ? 0.025 : 0)})`; ctx.fillRect(0, y, S, 1.3); }
      for (let x = 0; x < S; x += 4) { ctx.fillStyle = `rgba(255,255,255,${0.1 + (x % 8 ? 0.03 : 0)})`; ctx.fillRect(x, 0, 1.4, S); ctx.fillStyle = 'rgba(20,20,20,0.045)'; ctx.fillRect(x + 2, 0, 0.9, S); }
    } else if (id === 'grain') {
      for (let i = 0; i < 2600; i++) { const x = rnd(i * 2 + 1) * S, y = rnd(i * 2 + 2) * S, dark = rnd(i + 500) > .48; ctx.fillStyle = dark ? `rgba(20,20,20,${0.05 + rnd(i + 700) * 0.12})` : `rgba(255,255,255,${0.08 + rnd(i + 900) * 0.14})`; ctx.fillRect(x, y, 1.3, 1.3); }
    } else if (id === 'wood') {
      for (let i = 0; i < 46; i++) { const y0 = (i / 46) * S + (rnd(i + 1) - .5) * 3; ctx.strokeStyle = i % 3 === 0 ? `rgba(70,45,20,${0.10 + rnd(i + 4) * 0.08})` : `rgba(255,240,210,${0.10 + rnd(i + 5) * 0.08})`; ctx.lineWidth = 0.8 + rnd(i + 6) * 1.6; ctx.beginPath(); for (let x = 0; x <= S; x += 8) { const y = y0 + Math.sin((x + i * 13) * 0.06) * 2.6 + Math.sin(x * 0.17 + i) * 0.9; if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
      for (let i = 0; i < 5; i++) { const x = rnd(i + 80) * S, y = rnd(i + 81) * S; for (let k = 0; k < 3; k++) { ctx.strokeStyle = `rgba(60,38,16,${0.14 - k * 0.03})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, 9 - k * 2.6, 4 - k * 1.1, 0.2, 0, Math.PI * 2); ctx.stroke(); } }
    } else if (id === 'marble') {
      for (let i = 0; i < 9; i++) { ctx.strokeStyle = `rgba(45,50,60,${0.11 + rnd(i + 30) * 0.12})`; ctx.lineWidth = 0.7 + rnd(i + 31) * 1.4; ctx.beginPath(); let y = rnd(i + 32) * S; for (let x = 0; x <= S; x += 6) { y += (rnd(i * 50 + x) - .5) * 9; ctx.lineTo(x, y); } ctx.stroke(); }
      for (let i = 0; i < 16; i++) { const x = rnd(i + 100) * S, y = rnd(i + 101) * S, r = 8 + rnd(i + 102) * 20; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    } else if (id === 'leather') {
      for (let gy = 0; gy < S; gy += 10) for (let gx = 0; gx < S; gx += 10) { const ox = ((gy / 10) % 2) * 5; const x = gx + ox + (rnd(gx * 7 + gy) - .5) * 3, y = gy + (rnd(gx + gy * 7) - .5) * 3; ctx.strokeStyle = `rgba(35,25,20,${0.10 + rnd(gx + gy + 3) * 0.09})`; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.ellipse(x + 5, y + 5, 4.4, 3.7, rnd(gx + gy + 5) * Math.PI, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.ellipse(x + 4.4, y + 4.4, 2.8, 2.2, 0, 0, Math.PI * 2); ctx.fill(); }
    } else if (id === 'halftone') {
      for (let gy = 0; gy < S; gy += 8) for (let gx = 0; gx < S; gx += 8) { const ox = ((gy / 8) % 2) * 4; ctx.fillStyle = `rgba(20,24,30,${0.10 + (gy / S) * 0.12})`; ctx.beginPath(); ctx.arc(gx + ox + 4, gy + 4, 1.7 + (gx / S) * 1.3, 0, Math.PI * 2); ctx.fill(); }
    } else if (id === 'kraft') {
      for (let i = 0; i < 1400; i++) { const x = rnd(i * 2 + 1) * S, y = rnd(i * 2 + 2) * S, a = 0.04 + rnd(i + 400) * 0.10; ctx.fillStyle = rnd(i + 600) > .4 ? `rgba(70,45,20,${a})` : `rgba(255,245,220,${a})`; ctx.fillRect(x, y, 1 + rnd(i + 800) * 3, 1 + rnd(i + 1000) * 1.2); }
      for (let i = 0; i < 30; i++) { ctx.strokeStyle = `rgba(90,60,30,${0.05 + rnd(i + 40) * 0.06})`; ctx.lineWidth = 0.6; ctx.beginPath(); const x = rnd(i + 20) * S, y = rnd(i + 21) * S; ctx.moveTo(x, y); ctx.lineTo(x + (rnd(i + 22) - .5) * 22, y + (rnd(i + 23) - .5) * 12); ctx.stroke(); }
    } else if (id === 'cloth') {
      for (let y = 0; y < S; y += 3) for (let x = 0; x < S; x += 3) { const k = ((x / 3 + y / 3) % 2); ctx.fillStyle = k ? `rgba(40,40,45,${0.09 + rnd(x * 3 + y) * 0.05})` : `rgba(255,255,255,${0.12 + rnd(x + y * 3) * 0.08})`; ctx.fillRect(x, y, 2, 2); }
      for (let i = 0; i < 14; i++) { ctx.strokeStyle = `rgba(30,30,35,${0.05 + rnd(i + 5) * 0.05})`; ctx.lineWidth = 0.8; ctx.beginPath(); const x = rnd(i + 40) * S, y = rnd(i + 41) * S; ctx.moveTo(x, y); ctx.lineTo(x + 14 + rnd(i + 42) * 20, y + (rnd(i + 43) - .5) * 6); ctx.stroke(); }
    } else if (id === 'fabric') {
      for (let i = -S; i < S * 2; i += 6) { ctx.strokeStyle = i % 12 === 0 ? 'rgba(25,25,30,0.08)' : 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + S, S); ctx.stroke(); }
      for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(20,20,25,${0.03 + rnd(i + 300) * 0.06})`; ctx.fillRect(rnd(i * 2 + 1) * S, rnd(i * 2 + 2) * S, 1.2, 1.2); }
    } else if (id === 'gauze') {
      for (let x = 0; x < S; x += 8) { ctx.fillStyle = 'rgba(35,40,48,0.12)'; ctx.fillRect(x, 0, 1.4, S); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x + 2, 0, 1, S); }
      for (let y = 0; y < S; y += 8) { ctx.fillStyle = 'rgba(35,40,48,0.11)'; ctx.fillRect(0, y, S, 1.4); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(0, y + 2, S, 1); }
    } else if (id === 'steel') {
      const g = ctx.createLinearGradient(0, 0, S, 0); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.35, 'rgba(40,45,52,0.12)'); g.addColorStop(0.65, 'rgba(255,255,255,0.26)'); g.addColorStop(1, 'rgba(30,34,40,0.14)'); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 240; i++) { const y = rnd(i * 2 + 1) * S, x = rnd(i * 2 + 2) * S, len = 12 + rnd(i + 300) * 44; ctx.strokeStyle = rnd(i + 600) > .5 ? `rgba(255,255,255,${0.08 + rnd(i + 900) * 0.14})` : `rgba(25,28,34,${0.05 + rnd(i + 1200) * 0.1})`; ctx.lineWidth = 0.6 + rnd(i + 1500) * 0.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + (rnd(i + 1800) - .5) * 1.2); ctx.stroke(); }
    } else if (id === 'glass') {
      ctx.fillStyle = 'rgba(170,205,225,0.18)'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 12; i++) { const x0 = rnd(i + 1) * S, w = 8 + rnd(i + 20) * 26, g = ctx.createLinearGradient(x0, 0, x0 + w, S); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, `rgba(255,255,255,${0.18 + rnd(i + 30) * 0.2})`); g.addColorStop(0.55, 'rgba(255,255,255,0.04)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(0.55 + rnd(i + 40) * 0.4); ctx.translate(-S / 2, -S / 2); ctx.fillRect(x0 - S * 0.4, -S * 0.3, w, S * 1.6); ctx.restore(); }
      for (let i = 0; i < 7; i++) { ctx.strokeStyle = `rgba(255,255,255,${0.12 + rnd(i + 90) * 0.14})`; ctx.lineWidth = 1.1; ctx.beginPath(); let x = rnd(i + 100) * S, y = 0; ctx.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (rnd(i * 20 + k) - .5) * 14; y += S / 8; ctx.lineTo(x, y); } ctx.stroke(); }
    } else if (id === 'carpet') {
      for (let i = 0; i < 1700; i++) { const x = rnd(i * 3 + 1) * S, y = rnd(i * 3 + 2) * S, a = rnd(i * 3 + 3) * Math.PI; const dark = rnd(i + 500) > .48; ctx.strokeStyle = dark ? `rgba(25,22,20,${0.09 + rnd(i + 700) * 0.09})` : `rgba(255,252,245,${0.12 + rnd(i + 900) * 0.12})`; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(x, y, 3.2 + rnd(i + 1100) * 1.6, a, a + 2.1); ctx.stroke(); }
    } else if (id === 'washi') {
      for (let i = 0; i < 1500; i++) { ctx.fillStyle = `rgba(85,72,55,${0.025 + rnd(i + 10) * 0.05})`; ctx.fillRect(rnd(i * 2 + 1) * S, rnd(i * 2 + 2) * S, 1 + rnd(i + 100) * 1.8, 1 + rnd(i + 200) * 1.4); }
      for (let i = 0; i < 120; i++) { const x = rnd(i * 4 + 1) * S, y = rnd(i * 4 + 2) * S, len = 8 + rnd(i * 4 + 3) * 30, ang = rnd(i * 4 + 4) * Math.PI; ctx.strokeStyle = rnd(i + 900) > .4 ? `rgba(105,88,64,${0.08 + rnd(i + 400) * 0.1})` : `rgba(255,250,238,${0.16 + rnd(i + 500) * 0.12})`; ctx.lineWidth = 0.6 + rnd(i + 600) * 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (rnd(i + 700) - .5) * 6, y + Math.sin(ang) * len * 0.5 + (rnd(i + 800) - .5) * 6, x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke(); }
    } else if (id === 'drawing') {
      for (let i = 0; i < 2400; i++) { const x = rnd(i * 2 + 1) * S, y = rnd(i * 2 + 2) * S; ctx.fillStyle = rnd(i + 500) > .5 ? `rgba(40,38,34,${0.04 + rnd(i + 700) * 0.06})` : `rgba(255,255,255,${0.1 + rnd(i + 900) * 0.1})`; ctx.fillRect(x, y, 1.6, 1.3); }
      for (let i = 0; i < 40; i++) { ctx.strokeStyle = `rgba(60,55,48,${0.035 + rnd(i + 40) * 0.035})`; ctx.lineWidth = 0.6; ctx.beginPath(); const x = rnd(i + 20) * S, y = rnd(i + 21) * S; ctx.moveTo(x, y); ctx.lineTo(x + 6 + rnd(i + 22) * 10, y + (rnd(i + 23) - .5) * 4); ctx.stroke(); }
    } else if (id === 'stone') {
      for (let i = 0; i < 26; i++) { const x = rnd(i * 5 + 1) * S, y = rnd(i * 5 + 2) * S, r = 10 + rnd(i * 5 + 3) * 28; const g = ctx.createRadialGradient(x, y, 0, x, y, r); const dark = rnd(i + 60) > .45; g.addColorStop(0, dark ? 'rgba(45,45,48,0.16)' : 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      for (let i = 0; i < 1600; i++) { ctx.fillStyle = `rgba(25,25,28,${0.04 + rnd(i + 800) * 0.08})`; ctx.beginPath(); ctx.arc(rnd(i * 2 + 1) * S, rnd(i * 2 + 2) * S, 0.7 + rnd(i + 400) * 1.3, 0, Math.PI * 2); ctx.fill(); }
      for (let i = 0; i < 8; i++) { ctx.strokeStyle = `rgba(30,30,34,${0.07 + rnd(i + 30) * 0.05})`; ctx.lineWidth = 0.8; ctx.beginPath(); let x = rnd(i + 20) * S, y = rnd(i + 21) * S; ctx.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd(i * 10 + k) - .5) * 22; y += (rnd(i * 10 + k + 50) - .5) * 18; ctx.lineTo(x, y); } ctx.stroke(); }
    } else if (id === 'cork') {
      ctx.fillStyle = 'rgba(150,110,70,0.2)'; ctx.fillRect(0, 0, S, S);
      for (let gy = 0; gy < S; gy += 11) for (let gx = 0; gx < S; gx += 11) { const ox = ((gy / 11) % 2) * 5.5; const x = gx + ox + (rnd(gx * 5 + gy) - .5) * 4, y = gy + (rnd(gx + gy * 5) - .5) * 4; const r = 3.6 + rnd(gx + gy + 9) * 2.6; ctx.fillStyle = rnd(gx + gy + 2) > .5 ? 'rgba(95,62,32,0.22)' : 'rgba(210,170,115,0.26)'; ctx.beginPath(); ctx.ellipse(x + 5, y + 4, r, r * (0.65 + rnd(gx + gy + 7) * 0.3), rnd(gx + gy + 5) * 3, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(60,38,18,0.2)'; ctx.lineWidth = 0.9; ctx.stroke(); }
    } else {
      for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(0,0,0,${0.03 + rnd(i + 3) * 0.05})`; ctx.fillRect(rnd(i * 2 + 1) * S, rnd(i * 2 + 2) * S, 1.2, 1.2); }
    }
    bgTextureCache.set(id, c);
    return c;
  }
  function applyCanvasTexture(ctx, targetW, targetH, tex) {
    const id = tex && tex.id; if (!id || id === 'none') return;
    const tile = getBgTextureTile(id);
    const pat = ctx.createPattern(tile, 'repeat');
    if (!pat) return;
    const scale = Math.max(0.6, Math.min(2.2, Math.min(targetW, targetH) / 900));
    try { if (pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0])); } catch (e) {}
    ctx.save();
    ctx.globalAlpha = clamp((tex.strength == null ? 45 : +tex.strength) / 100, 0, 1);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Render y overlay
  // ---------------------------------------------------------------------------
  // Editor de nodos de capas vectoriales
  let vectorEdit = { on: false, pathIndex: -1, nodeIndex: -1, dragging: false, dragKind: null, sym: true, before: null, layer: null };
  function vectorHasHandles(p) { return !!(p && p.points && p.points.some((q) => q && (Number.isFinite(q.hinX) || Number.isFinite(q.houtX)))); }
  function vectorLayerActive() { const l = activeLayer && activeLayer(); return (l && l.type === 'vector' && Array.isArray(l.vectorPaths) && l.vectorPaths.length) ? l : null; }
  function drawVectorPathsOnLayer(layer) {
    if (!layer || !layer.ctx) return;
    const ctx = layer.ctx; const w = state.doc.width, h = state.doc.height;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h); ctx.restore();
    for (const p of (layer.vectorPaths || [])) {
      try {
        ctx.save(); ctx.strokeStyle = p.color || '#111827'; ctx.fillStyle = p.color || '#111827'; ctx.lineWidth = Math.max(0.5, +p.width || 4); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const pts = p.points || [];
        if (!pts.length) { ctx.restore(); continue; }
        if (pts.length === 1) { ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, Math.max(0.5, ctx.lineWidth / 2), 0, Math.PI * 2); ctx.fill(); ctx.restore(); continue; }
        if (vectorHasHandles(p)) {
          ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
          const n = pts.length; const segs = (p.closed ? n : n - 1);
          for (let i = 0; i < segs; i++) {
            const a = pts[i], b = pts[(i + 1) % n];
            const c1x = Number.isFinite(a.houtX) ? a.houtX : a.x, c1y = Number.isFinite(a.houtY) ? a.houtY : a.y;
            const c2x = Number.isFinite(b.hinX) ? b.hinX : b.x, c2y = Number.isFinite(b.hinY) ? b.hinY : b.y;
            ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.x, b.y);
          }
          if (p.closed || p.fill) { ctx.closePath(); if (p.fill) ctx.fill(); }
          ctx.stroke();
        } else if (/bezier|curve/.test(p.type || '')) {
          drawBezierRibbon(ctx, { points: pts, closed: !!p.closed, vectorMode: p.vectorMode || 'full' }, { width: ctx.lineWidth });
        } else {
          ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2; ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my); }
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
          if (p.closed || p.fill) { ctx.closePath(); if (p.fill) ctx.fill(); }
          ctx.stroke();
        }
        ctx.restore();
      } catch (e) {}
    }
  }
  function drawVectorNodesOverlay() {
    if (!vectorEdit.on || !overlayCtx) return;
    const layer = vectorLayerActive(); if (!layer) return;
    const scale = stageScale() || 1;
    const paths = layer.vectorPaths;
    if (vectorEdit.pathIndex < 0 || vectorEdit.pathIndex >= paths.length) vectorEdit.pathIndex = paths.length - 1;
    paths.forEach((p, pi) => {
      const sel = pi === vectorEdit.pathIndex;
      const pts = p.points || [];
      try {
        overlayCtx.save(); overlayCtx.lineWidth = Math.max(1, 1.2 / scale); overlayCtx.strokeStyle = sel ? '#38bdf8' : 'rgba(56,189,248,.45)'; overlayCtx.setLineDash([5 / scale, 4 / scale]);
        overlayCtx.beginPath(); pts.forEach((q, i) => { if (i === 0) overlayCtx.moveTo(q.x, q.y); else overlayCtx.lineTo(q.x, q.y); }); if (p.closed) overlayCtx.closePath(); overlayCtx.stroke(); overlayCtx.restore();
      } catch (e) {}
      pts.forEach((q, ni) => {
        const r = (ni === vectorEdit.nodeIndex && sel ? 5.5 : 3.5) / scale;
        try {
          const isSel = ni === vectorEdit.nodeIndex && sel;
          if (isSel && (Number.isFinite(q.hinX) || Number.isFinite(q.houtX))) {
            overlayCtx.save(); overlayCtx.lineWidth = Math.max(1, 1 / scale); overlayCtx.strokeStyle = '#38bdf8';
            if (Number.isFinite(q.hinX)) { overlayCtx.beginPath(); overlayCtx.moveTo(q.x, q.y); overlayCtx.lineTo(q.hinX, q.hinY); overlayCtx.stroke(); }
            if (Number.isFinite(q.houtX)) { overlayCtx.beginPath(); overlayCtx.moveTo(q.x, q.y); overlayCtx.lineTo(q.houtX, q.houtY); overlayCtx.stroke(); }
            overlayCtx.restore();
            [[q.hinX, q.hinY], [q.houtX, q.houtY]].forEach(([hx, hy]) => { if (!Number.isFinite(hx)) return; overlayCtx.beginPath(); overlayCtx.arc(hx, hy, 4 / scale, 0, Math.PI * 2); overlayCtx.fillStyle = '#f59e0b'; overlayCtx.fill(); overlayCtx.lineWidth = Math.max(1, 1.2 / scale); overlayCtx.strokeStyle = '#0f172a'; overlayCtx.stroke(); });
          }
          overlayCtx.beginPath(); overlayCtx.arc(q.x, q.y, r, 0, Math.PI * 2);
          overlayCtx.fillStyle = isSel ? '#38bdf8' : '#ffffff'; overlayCtx.fill();
          overlayCtx.lineWidth = Math.max(1, 1.4 / scale); overlayCtx.strokeStyle = '#0f172a'; overlayCtx.stroke();
        } catch (e) {}
      });
    });
  }
  function emitVectorNodeState() {
    try { document.dispatchEvent(new CustomEvent('krea:vector-nodes-state', { detail: { on: vectorEdit.on, hasLayer: !!vectorLayerActive(), nodeIndex: vectorEdit.nodeIndex, sym: vectorEdit.sym, pathIndex: vectorEdit.pathIndex } })); } catch (e) {}
  }
  document.addEventListener('krea:vector-node-action', (e) => {
    const act = e.detail && e.detail.action; const vl = vectorLayerActive(); if (!vl) { showToast('Selecciona una capa vectorial con trazos'); return; }
    const paths = vl.vectorPaths; const pi = vectorEdit.pathIndex >= 0 && vectorEdit.pathIndex < paths.length ? vectorEdit.pathIndex : paths.length - 1; const path = paths[pi]; if (!path || !path.points) return;
    const before = snapshotCanvas(vl.canvas);
    if (act === 'add') {
      const i = vectorEdit.nodeIndex >= 0 ? vectorEdit.nodeIndex : path.points.length - 1; const a = path.points[i], b = path.points[(i + 1) % path.points.length];
      if (!a || !b) return; const np = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, hinX: (a.x + np.x * 2) / 3, hinY: (a.y + np.y * 2) / 3, houtX: (b.x + np.x * 2) / 3, houtY: (b.y + np.y * 2) / 3 };
      if (i + 1 < path.points.length) path.points.splice(i + 1, 0, np); else path.points.push(np);
      vectorEdit.nodeIndex = i + 1;
    } else if (act === 'del') {
      if (path.points.length <= 2) { showToast('Un trazo vectorial necesita al menos 2 nodos'); return; }
      const i = Math.max(0, vectorEdit.nodeIndex); path.points.splice(i, 1); vectorEdit.nodeIndex = Math.max(0, Math.min(i, path.points.length - 1));
    } else if (act === 'sym') { vectorEdit.sym = !vectorEdit.sym; emitVectorNodeState(); return; }
    else if (act === 'close') { path.closed = !path.closed; }
    else if (act === 'rasterize') { if (window.KreaLayers && KreaLayers.requestRasterize) KreaLayers.requestRasterize(); return; }
    else if (act === 'done') { vectorEdit.on = false; vectorEdit.dragging = false; renderOverlay(); emitVectorNodeState(); return; }
    vectorEdit.layer = vl; vectorEdit.pathIndex = pi;
    drawVectorPathsOnLayer(vl); pushPixelHistory(vl, before, 0, 0, state.doc.width, state.doc.height); updateLayerThumbnails(); renderComposite(); renderOverlay(); markDirty(); emitVectorNodeState();
  });
  document.addEventListener('krea:vector-nodes-toggle', () => {
    const layer = vectorLayerActive();
    if (!layer) { if (state.tool !== 'shape') { showToast('Crea o selecciona una capa vectorial con trazos'); return; } }
    vectorEdit.on = !vectorEdit.on;
    if (vectorEdit.on) { vectorEdit.pathIndex = (layer && layer.vectorPaths.length) ? layer.vectorPaths.length - 1 : -1; vectorEdit.nodeIndex = -1; if (layer) { state.doc.activeLayerId = layer.id; rebuildLayerList(); updateLayerProperties(); } }
    showToast(vectorEdit.on ? 'Editor de nodos vectoriales activado: arrastra los nodos' : 'Editor de nodos vectoriales desactivado');
    renderOverlay(); emitVectorNodeState();
  });
  function renderOverlay() {
    if (!overlayCtx || !state.doc) return;
    const w = state.doc.width, h = state.doc.height;
    overlayCtx.clearRect(0, 0, w, h);
    if (state.selectionOverlay) overlayCtx.drawImage(state.selectionOverlay, 0, 0);
    if (lasso && lasso.points.length > 1) {
      const pts = lasso.points;
      const scale = stageScale() || 1;
      overlayCtx.save();
      overlayCtx.beginPath();
      overlayCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) overlayCtx.lineTo(pts[i].x, pts[i].y);
      overlayCtx.closePath();
      overlayCtx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      overlayCtx.fill();
      overlayCtx.lineWidth = Math.max(1.2, 1.6 / scale);
      overlayCtx.setLineDash([6 / scale, 4 / scale]);
      overlayCtx.strokeStyle = '#38bdf8';
      overlayCtx.stroke();
      overlayCtx.restore();
    }
    if (rectSelect) {
      const sx = Math.min(rectSelect.start.x, rectSelect.current.x);
      const sy = Math.min(rectSelect.start.y, rectSelect.current.y);
      const ex = Math.max(rectSelect.start.x, rectSelect.current.x);
      const ey = Math.max(rectSelect.start.y, rectSelect.current.y);
      const scale = stageScale() || 1;
      overlayCtx.save();
      overlayCtx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      overlayCtx.fillRect(sx, sy, ex - sx, ey - sy);
      overlayCtx.lineWidth = Math.max(1.2, 1.6 / scale);
      overlayCtx.setLineDash([6 / scale, 4 / scale]);
      overlayCtx.strokeStyle = '#38bdf8';
      overlayCtx.strokeRect(sx, sy, ex - sx, ey - sy);
      overlayCtx.restore();
    }
    if (shapeDraft) {
      const scale = stageScale() || 1;
      const isBz = isBezierDraft(shapeDraft);
      overlayCtx.save();
      overlayCtx.strokeStyle = state.color;
      overlayCtx.lineWidth = Math.max(1, shapeLineWidth());
      overlayCtx.lineCap = 'round';
      overlayCtx.lineJoin = 'round';
      overlayCtx.globalAlpha = 0.82;
      if (isBz) {
        if (state.shape && state.shape.fill) {
          overlayCtx.save(); drawShapePath(overlayCtx, shapeDraft); overlayCtx.globalAlpha = 0.22; overlayCtx.fillStyle = state.color; overlayCtx.fill(); overlayCtx.restore();
        }
        overlayCtx.fillStyle = state.color;
        drawBezierRibbon(overlayCtx, shapeDraft, { width: shapeLineWidth() });
      } else {
        drawShapePath(overlayCtx, shapeDraft);
        overlayCtx.stroke();
      }
      overlayCtx.restore();
      drawVectorDraftOverlay(overlayCtx, shapeDraft, scale);
    }
    /* El cursor ficticio (cruz + círculo fino) se dibuja en #kreaFakeCursor */
    if (typeof hooks.afterRender === 'function') {
      try { hooks.afterRender(); } catch (e) { console.warn(e); }
    }
  }

  // Capas de ajuste locales (no destructivas): se aplican al resultado acumulado inferior
  function applyAdjustFilter(canvas, adj, w, h) {
    // Capas de filtro en vivo: cualquier filtro local (65) se aplica como ajuste no destructivo.
    try { if (window.KreaIO && typeof window.KreaIO.applyLiveAdjust === 'function' && window.KreaIO.applyLiveAdjust(canvas, adj)) return; } catch (e) {}
    const kind = (adj && adj.kind) || 'brightness';
    const v = Number(adj.value == null ? 0 : adj.value);
    const ctx = canvas.getContext('2d');
    if (kind === 'blur') { const copy = copyCanvas(canvas); ctx.clearRect(0, 0, w, h); ctx.save(); ctx.filter = `blur(${Math.max(0, v)}px)`; ctx.drawImage(copy, 0, 0); ctx.restore(); return; }
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    if (kind === 'brightness') { const a = v * 2.55; for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] + a, 0, 255); d[i + 1] = clamp(d[i + 1] + a, 0, 255); d[i + 2] = clamp(d[i + 2] + a, 0, 255); } }
    else if (kind === 'contrast') { const f = (259 * (v + 255)) / (255 * (259 - v)); for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = clamp(f * (d[i + j] - 128) + 128, 0, 255); }
    else if (kind === 'saturation') { const f = 1 + v / 100; for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; d[i] = clamp(g + (d[i] - g) * f, 0, 255); d[i + 1] = clamp(g + (d[i + 1] - g) * f, 0, 255); d[i + 2] = clamp(g + (d[i + 2] - g) * f, 0, 255); } }
    else if (kind === 'hue') { const a = v * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; d[i] = clamp((0.213 + c * 0.787 - s * 0.213) * r + (0.715 - c * 0.715 - s * 0.715) * g + (0.072 - c * 0.072 + s * 0.928) * b, 0, 255); d[i + 1] = clamp((0.213 - c * 0.213 + s * 0.143) * r + (0.715 + c * 0.285 + s * 0.140) * g + (0.072 - c * 0.072 - s * 0.283) * b, 0, 255); d[i + 2] = clamp((0.213 - c * 0.213 - s * 0.787) * r + (0.715 - c * 0.715 + s * 0.715) * g + (0.072 + c * 0.928 + s * 0.072) * b, 0, 255); } }
    else if (kind === 'grayscale') { for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; d[i] = d[i + 1] = d[i + 2] = g; } }
    else if (kind === 'invert') { for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } }
    else if (kind === 'sepia') { for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; d[i] = clamp(r * 0.393 + g * 0.769 + b * 0.189, 0, 255); d[i + 1] = clamp(r * 0.349 + g * 0.686 + b * 0.168, 0, 255); d[i + 2] = clamp(r * 0.272 + g * 0.534 + b * 0.131, 0, 255); } }
    else if (kind === 'posterize') { const n = Math.max(2, Math.round(v || 5)); const step = 255 / (n - 1); for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = Math.round(d[i + j] / step) * step; }
    ctx.putImageData(img, 0, 0);
    try { drawVectorNodesOverlay(); } catch (e) {}
  }

  function paintDocument(ctx, targetW, targetH, opts = {}) {
    const { includeBackground = true, overrideBg, onlyVisible = true, alpha = 1 } = opts || {};
    const doc = state.doc;
    if (!doc) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // Repintado incremental: si se indica dirtyRect (coordenadas del documento),
    // solo se limpia y redibuja esa zona. Reduce mucho el coste por frame al dibujar.
    let dirtyClipped = false;
    const dr = opts && opts.dirtyRect;
    if (dr && targetW === doc.width && targetH === doc.height) {
      const rx = Math.max(0, Math.floor(dr.x)), ry = Math.max(0, Math.floor(dr.y));
      const rw = Math.min(targetW - rx, Math.ceil(dr.x + dr.w) - rx);
      const rh = Math.min(targetH - ry, Math.ceil(dr.y + dr.h) - ry);
      if (rw > 0 && rh > 0) {
        ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
        ctx.clearRect(rx, ry, rw, rh);
        dirtyClipped = true;
      }
    }
    if (!dirtyClipped) ctx.clearRect(0, 0, targetW, targetH);
    const bg = overrideBg !== undefined ? overrideBg : (includeBackground ? doc.background : null);
    if (bg === 'checker' || bg === 'checker-dark') {
      const tile = Math.max(8, Math.round(Math.min(targetW, targetH) / 40));
      const cA = bg === 'checker-dark' ? '#2f3237' : '#ffffff';
      const cB = bg === 'checker-dark' ? '#6f7379' : '#d7dde2';
      for (let y = 0; y < targetH; y += tile) for (let x = 0; x < targetW; x += tile) {
        ctx.fillStyle = ((Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0) ? cA : cB;
        ctx.fillRect(x, y, Math.min(tile, targetW - x), Math.min(tile, targetH - y));
      }
    } else if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, targetW, targetH);
    }
    if (bg && includeBackground && doc.bgTexture && doc.bgTexture.id && doc.bgTexture.id !== 'none') {
      applyCanvasTexture(ctx, targetW, targetH, doc.bgTexture);
    }
    // Fondo multimedia del Modo clip (imagen/vídeo) dibujado detrás de las capas
    try { if (includeBackground && typeof hooks.paintBackground === 'function') hooks.paintBackground(ctx, doc, targetW, targetH); } catch (e) {}
    // Carpetas: una capa de tipo 'folder' agrupa a las capas con layer.folder === su clave.
    // Su visibilidad, opacidad, Modo Solo y recorte se aplican al conjunto de sus hijas.
    const folderMap = {};
    doc.layers.forEach((l) => { if (l.type === 'folder') folderMap[l.folder || l.name] = l; });
    const effOf = (l) => {
      const ownVis = l.visible !== false; const ownOp = l.opacity == null ? 1 : l.opacity;
      const f = (l.type !== 'folder' && l.folder && folderMap[l.folder]) ? folderMap[l.folder] : null;
      if (!f || f === l) return { visible: ownVis, opacity: ownOp, solo: !!l.solo, clipped: !!l.clipped, folder: null };
      return {
        visible: ownVis && f.visible !== false,
        opacity: ownOp * (f.opacity == null ? 1 : f.opacity),
        solo: !!l.solo || !!f.solo,
        clipped: !!l.clipped || !!f.clipped,
        folder: f
      };
    };
    const effs = doc.layers.map(effOf);
    const anySolo = doc.layers.some((l, i) => effs[i].solo && effs[i].visible && effs[i].opacity > 0);
    // Trazo en curso: se compone dentro de su propia capa (no encima de todo) y
    // respetando la opacidad, fusión y recorte de la capa. El borrador resta
    // de verdad sobre la capa activa mientras se arrastra.
    const live = opts && opts.live && stroke && stroke.tempCanvas ? stroke : null;
    const srcOf = (l) => {
      if (live && l === live.layer) {
        const s = live;
        const rev = s.rev || 0;
        if (s._liveCv && s._liveRev === rev && s._liveSel === (state.selection ? 1 : 0) && s._liveCv.width === targetW && s._liveCv.height === targetH) return s._liveCv;
        if (!s._liveCv) s._liveCv = createCanvas(targetW, targetH);
        const cv = s._liveCv;
        if (cv.width !== targetW) cv.width = targetW;
        if (cv.height !== targetH) cv.height = targetH;
        const c = cv.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, targetW, targetH);
        c.imageSmoothingEnabled = true;
        c.drawImage(l.canvas, 0, 0, targetW, targetH);
        let mask = s.tempCanvas;
        if (state.selection) {
          if (!s._liveMask || s._liveMaskRev !== rev || s._liveMask.width !== targetW || s._liveMask.height !== targetH) {
            if (!s._liveMask) s._liveMask = createCanvas(targetW, targetH);
            const m = s._liveMask;
            if (m.width !== targetW) m.width = targetW;
            if (m.height !== targetH) m.height = targetH;
            const mc = m.getContext('2d');
            mc.setTransform(1, 0, 0, 1, 0, 0); mc.globalCompositeOperation = 'source-over'; mc.globalAlpha = 1;
            mc.clearRect(0, 0, targetW, targetH);
            mc.drawImage(s.tempCanvas, 0, 0, targetW, targetH);
            mc.globalCompositeOperation = 'destination-in';
            mc.drawImage(state.selection, 0, 0, targetW, targetH);
            s._liveMaskRev = rev;
          }
          mask = s._liveMask;
        }
        const ca = clamp(s.compositeAlpha == null ? (s.opts && s.opts.opacity != null ? s.opts.opacity : 1) : s.compositeAlpha, 0.005, 1);
        c.save();
        c.globalAlpha = ca;
        c.globalCompositeOperation = s.isEraser ? 'destination-out' : (l.alphaLock ? 'source-atop' : (s.blend || 'source-over'));
        c.drawImage(mask, 0, 0, targetW, targetH);
        c.restore();
        s._liveRev = rev; s._liveSel = state.selection ? 1 : 0;
        return cv;
      }
      return l.canvas;
    };
    for (let i = 0; i < doc.layers.length; i++) {
      const layer = doc.layers[i];
      if (layer.type === 'folder') continue;
      const e = effs[i];
      if (onlyVisible && (!e.visible || e.opacity <= 0)) continue;
      if (anySolo && !e.solo) continue;
      if (layer.type === 'adjust') {
        try {
          const sc0 = scratchCanvas(0, targetW, targetH); const tmp = sc0.c, tctx = sc0.cx;
          tctx.setTransform(1, 0, 0, 1, 0, 0);
          tctx.globalAlpha = 1; tctx.globalCompositeOperation = 'source-over';
          tctx.clearRect(0, 0, targetW, targetH);
          tctx.drawImage(ctx.canvas, 0, 0);
          applyAdjustFilter(tmp, layer.adjust || {}, targetW, targetH);
          // La opacidad de la capa de ajuste mezcla el resultado filtrado con la imagen original.
          const aop = clamp(e.opacity, 0, 1);
          ctx.save(); ctx.globalCompositeOperation = 'source-over';
          if (aop >= 0.999) { ctx.globalAlpha = 1; ctx.clearRect(0, 0, targetW, targetH); ctx.drawImage(tmp, 0, 0); }
          else if (aop > 0) { ctx.globalAlpha = aop; ctx.drawImage(tmp, 0, 0); }
          ctx.restore();
        } catch (err) {}
        continue;
      }
      // Keyframes de animación: transformación y opacidad interpoladas para la capa
      let kf = null;
      try { if (typeof hooks.layerTransform === 'function') kf = hooks.layerTransform(layer.id); } catch (err) { kf = null; }
      const kfOp = kf ? clamp(kf.opacity == null ? 1 : kf.opacity, 0, 1) : 1;
      if (kf && kfOp <= 0) continue;
      ctx.save();
      if (kf) {
        const dsw = state.doc ? state.doc.width : targetW, dsh = state.doc ? state.doc.height : targetH;
        const kx = (+kf.x || 0) * (targetW / Math.max(1, dsw)), ky = (+kf.y || 0) * (targetH / Math.max(1, dsh));
        ctx.translate(targetW / 2 + kx, targetH / 2 + ky);
        if (kf.rotation) ctx.rotate((+kf.rotation || 0) * Math.PI / 180);
        if ((+kf.scaleX || 1) !== 1 || (+kf.scaleY || 1) !== 1) ctx.scale(+kf.scaleX || 1, +kf.scaleY || 1);
        ctx.translate(-targetW / 2, -targetH / 2);
      }
      if (e.clipped) {
        let base = null;
        for (let j = i - 1; j >= 0; j--) {
          const b = doc.layers[j]; if (b.type === 'folder') continue;
          if (e.folder && effs[j].folder === e.folder) continue; // el recorte se apoya en una capa fuera del grupo
          const be = effs[j];
          if (onlyVisible ? (be.visible && be.opacity > 0 && !be.clipped && (!anySolo || be.solo)) : (!be.clipped && (!anySolo || be.solo))) { base = b; break; }
        }
        if (!base) { ctx.restore(); continue; }
        const baseOpacity = base.opacity == null ? 1 : base.opacity;
        const sc0 = scratchCanvas(0, targetW, targetH); const tmp = sc0.c, tctx = sc0.cx;
        tctx.imageSmoothingEnabled = true;
        tctx.drawImage(srcOf(layer), 0, 0, targetW, targetH);
        tctx.globalCompositeOperation = 'destination-in';
        tctx.globalAlpha = baseOpacity;
        tctx.drawImage(srcOf(base), 0, 0, targetW, targetH);
        ctx.globalAlpha = alpha * e.opacity * kfOp;
        ctx.globalCompositeOperation = resolveBlend(layer.blend);
        ctx.drawImage(tmp, 0, 0);
      } else {
        const blend = resolveBlend(layer.blend);
        // Ruta rápida para el pincel normal en vivo: dibuja la capa y el trazo directamente
        // sobre la vista sin copiar toda la capa a un lienzo auxiliar.
        const fastLive = !kf && live && layer === live.layer && !live.isEraser && !state.selection && !layer.alphaLock &&
          targetW === layer.canvas.width && targetH === layer.canvas.height && blend === 'source-over' && (!live.blend || live.blend === 'source-over');
        if (fastLive) {
          const eop = alpha * e.opacity * kfOp;
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = eop;
          ctx.drawImage(layer.canvas, 0, 0, targetW, targetH);
          const ca = clamp(live.compositeAlpha == null ? (live.opts && live.opts.opacity != null ? live.opts.opacity : 1) : live.compositeAlpha, 0.005, 1);
          ctx.globalAlpha = eop * ca;
          ctx.drawImage(live.tempCanvas, 0, 0, targetW, targetH);
        } else {
          ctx.globalAlpha = alpha * e.opacity * kfOp;
          ctx.globalCompositeOperation = blend;
          ctx.drawImage(srcOf(layer), 0, 0, targetW, targetH);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function composeDocumentCanvas(targetW, targetH, opts = {}) {
    const c = createCanvas(targetW, targetH);
    paintDocument(c.getContext('2d'), targetW, targetH, opts);
    return c;
  }

  function drawLayersToContext(ctx, { includeBackground = true, alpha = 1, onlyVisible = true } = {}) {
    const doc = state.doc;
    if (!doc) return;
    const c = composeDocumentCanvas(ctx.canvas.width, ctx.canvas.height, { includeBackground, onlyVisible, alpha });
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(c, 0, 0);
    ctx.restore();
  }

  let renderRaf = 0;
  let strokePumpRaf = 0;
  let pendingAdaptiveRect = null;
  function rectFromBBox(b, pad) {
    if (!b || !isFinite(b.minX) || !isFinite(b.maxX) || !isFinite(b.minY) || !isFinite(b.maxY)) return null;
    const p = pad || 0;
    const x = Math.floor(b.minX - p), y = Math.floor(b.minY - p);
    return { x, y, w: Math.max(1, Math.ceil(b.maxX - b.minX + p * 2)), h: Math.max(1, Math.ceil(b.maxY - b.minY + p * 2)) };
  }
  function cancelStrokePump() {
    if (strokePumpRaf) { cancelAnimationFrame(strokePumpRaf); strokePumpRaf = 0; }
  }
  function flushStrokeQueue(s) {
    if (!s || !s.pending || !s.pending.length) return;
    const queue = s.pending; s.pending = [];
    for (let i = 0; i < queue.length; i++) {
      const q = queue[i];
      const lq = s.lastQueued;
      const qt = (typeof q.t === 'number' && isFinite(q.t)) ? q.t : performance.now();
      if (lq) {
        const dx = q.x - lq.x, dy = q.y - lq.y, dist = Math.hypot(dx, dy);
        const step = Math.max(4, (s.spacing || 1) * 2.2);
        if (dist > step) {
          const n = Math.min(4, Math.floor(dist / step));
          const lt = (typeof lq.t === 'number' && isFinite(lq.t)) ? lq.t : qt;
          for (let k = 1; k < n; k++) {
            const u = k / n;
            addStrokePoint({ x: lq.x + dx * u, y: lq.y + dy * u, tiltX: q.tiltX, tiltY: q.tiltY, twist: q.twist }, q.pressure, false, lt + (qt - lt) * u);
          }
        }
      }
      addStrokePoint({ x: q.x, y: q.y, tiltX: q.tiltX, tiltY: q.tiltY, twist: q.twist }, q.pressure, false, qt);
      s.lastQueued = { x: q.x, y: q.y, t: qt };
    }
  }
  function scheduleStrokePump() {
    if (strokePumpRaf) return;
    strokePumpRaf = requestAnimationFrame(() => {
      strokePumpRaf = 0;
      const s = stroke; if (!s || !s.pending || !s.pending.length) return;
      flushStrokeQueue(s);
      // Un solo repintado por frame tras consumir la entrada alineada al refresco
      renderComposite();
    });
  }
  function renderComposite() {
    if (renderRaf) { cancelAnimationFrame(renderRaf); renderRaf = 0; }
    if (!viewCtx || !state.doc) return;
    const doc = state.doc;
    // Rectángulo sucio real de este frame: solo lo nuevo del trazo (o el trazo al
    // soltar). Fuera de trazos se repinta todo el documento (deshacer, capas, filtros…).
    let adaptiveRect = null;
    if (stroke) {
      syncLiveStrokeReplay(stroke);
      if (stroke.adaptiveForceFull) {
        stroke.adaptiveForceFull = false;
        stroke.adaptiveDirty = null;
        adaptiveRect = rectFromBBox(stroke.bbox, 4);
      } else if (stroke.adaptiveDirty) {
        adaptiveRect = rectFromBBox(stroke.adaptiveDirty, 0);
        stroke.adaptiveDirty = null;
      }
    } else if (pendingAdaptiveRect) {
      adaptiveRect = pendingAdaptiveRect;
      pendingAdaptiveRect = null;
    }
    const paintOpts = { includeBackground: true, live: true };
    if (adaptiveRect) paintOpts.dirtyRect = adaptiveRect;
    paintDocument(viewCtx, doc.width, doc.height, paintOpts);
    const liveDrawing = !!(stroke || wasmStroke || fastStroke);
    // Motor adaptativo (solo fuera de Android, donde la vista usa CSS/Canvas GPU).
    // Durante un trazo solo se suben las teselas/zona tocada.
    if (!window.KreaAndroid) {
      try {
        if (window.KreaAdaptive && typeof window.KreaAdaptive.notifyDocumentChanged === 'function') {
          if (!liveDrawing) window.KreaAdaptive.notifyDocumentChanged(adaptiveRect);
          else if (adaptiveRect) window.KreaAdaptive.notifyDocumentChanged(adaptiveRect);
        }
      } catch (e) {}
    }
    // Durante un trazo el overlay no cambia (no hace falta limpiarlo/redibujarlo cada frame)
    if (!liveDrawing) renderOverlay();
    // No despachar eventos de UI (sincronizaciones DOM) en cada frame mientras se dibuja
    if (!liveDrawing) document.dispatchEvent(new CustomEvent('krea:render'));
  }
  // Render diferido a un frame: agrupa varios pointermove rápidos en un solo repintado.
  function scheduleRenderComposite() {
    if (renderRaf) return;
    renderRaf = requestAnimationFrame(() => { renderRaf = 0; renderComposite(); });
  }

  // ---------------------------------------------------------------------------
  // Historial
  // ---------------------------------------------------------------------------
  function pushHistory(entry) {
    if (!entry) return;
    // En modo animación cada fotograma tiene su propio historial de deshacer/rehacer
    let routed = false;
    try {
      if (window.KreaIO && typeof window.KreaIO.animHistoryPush === 'function') routed = !!window.KreaIO.animHistoryPush(entry);
    } catch (err) { routed = false; }
    if (!routed) {
      state.undoStack.push(entry);
      if (state.undoStack.length > (perf.low ? 48 : UNDO_LIMIT)) state.undoStack.shift();
      state.redoStack.length = 0;
      pruneHistoryMemory();
    }
    updateHistoryButtons();
    markDirty();
    document.dispatchEvent(new CustomEvent('krea:history'));
  }

  // Presupuesto de memoria del historial (los ImageData antes/después de cada
  // trazo pueden ocupar mucho en 4K; en PowerVR se limita para evitar OOM).
  function pruneHistoryMemory() {
    const budget = Math.max(24, perf.undoMB || 96) * 1024 * 1024;
    const sz = (e) => (e && e.bytes) ? e.bytes : 0;
    let total = 0;
    for (let i = 0; i < state.undoStack.length; i++) total += sz(state.undoStack[i]);
    for (let i = 0; i < state.redoStack.length; i++) total += sz(state.redoStack[i]);
    while (total > budget && state.undoStack.length > 1) {
      const e = state.undoStack.shift();
      total -= sz(e);
    }
    while (total > budget && state.redoStack.length > 1) {
      const e = state.redoStack.shift();
      total -= sz(e);
    }
  }

  function updateHistoryButtons() {
    let empty = state.undoStack.length === 0;
    let redoEmpty = state.redoStack.length === 0;
    let animInfo = null;
    try {
      if (window.KreaIO && typeof window.KreaIO.animHistoryState === 'function') animInfo = window.KreaIO.animHistoryState();
    } catch (err) { animInfo = null; }
    if (animInfo) { empty = !animInfo.undo; redoEmpty = !animInfo.redo; }
    if (el.undoBtn) {
      el.undoBtn.disabled = empty;
      const t = animInfo ? `Deshacer en F${animInfo.frame}${animInfo.undoCount ? ' (' + animInfo.undoCount + ')' : ''} (Ctrl+Z)` : 'Deshacer (Ctrl+Z)';
      el.undoBtn.title = t; el.undoBtn.setAttribute('aria-label', animInfo ? `Deshacer en F${animInfo.frame}` : 'Deshacer');
    }
    if (el.redoBtn) {
      el.redoBtn.disabled = redoEmpty;
      const t = animInfo ? `Rehacer en F${animInfo.frame}${animInfo.redoCount ? ' (' + animInfo.redoCount + ')' : ''} (Ctrl+Shift+Z)` : 'Rehacer (Ctrl+Shift+Z)';
      el.redoBtn.title = t; el.redoBtn.setAttribute('aria-label', animInfo ? `Rehacer en F${animInfo.frame}` : 'Rehacer');
    }
    if (el.undoBtnBottom) el.undoBtnBottom.disabled = empty;
    if (el.redoBtnBottom) el.redoBtnBottom.disabled = redoEmpty;
  }

  function captureLayerState() {
    return {
      activeId: state.doc.activeLayerId,
      layers: state.doc.layers.map((l) => ({
        ref: l, id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend,
        clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo, folder: l.folder || null
      }))
    };
  }

  function restoreLayerState(snap) {
    const restored = snap.layers.map((item) => {
      item.ref.name = item.name;
      item.ref.visible = item.visible;
      item.ref.opacity = item.opacity;
      item.ref.blend = item.blend;
      item.ref.clipped = !!item.clipped; item.ref.alphaLock = !!item.alphaLock; item.ref.locked = !!item.locked; item.ref.solo = !!item.solo;
      item.ref.folder = item.folder || null;
      return item.ref;
    });
    state.doc.layers = restored;
    state.doc.activeLayerId = snap.activeId;
    if (!getLayer(state.doc.activeLayerId) && restored.length) state.doc.activeLayerId = restored[restored.length - 1].id;
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    updateLayerCount();
    updateLayerThumbnails();
  }

  function pushStructuralHistory(beforeSnap) {
    const afterSnap = captureLayerState();
    pushHistory({
      undo: () => restoreLayerState(beforeSnap),
      redo: () => restoreLayerState(afterSnap)
    });
  }

  function pushPixelHistory(layer, beforeFull, x, y, w, h, beforeRegion, afterRegion) {
    x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y));
    w = Math.min(state.doc.width - x, Math.ceil(w)); h = Math.min(state.doc.height - y, Math.ceil(h));
    if (w <= 0 || h <= 0) return;
    const before = beforeRegion || beforeFull.getContext('2d').getImageData(x, y, w, h);
    const after = afterRegion || layer.ctx.getImageData(x, y, w, h);
    pushHistory({
      bytes: Math.max(0, w * h * 8),
      undo: () => { layer.ctx.putImageData(before, x, y); afterHistoryChange(layer.id); },
      redo: () => { layer.ctx.putImageData(after, x, y); afterHistoryChange(layer.id); }
    });
  }

  function afterHistoryChange() {
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    updateLayerCount();
    updateLayerThumbnails();
    markDirty();
  }

  function undo() {
    try {
      if (window.KreaIO && typeof window.KreaIO.animUndo === 'function' && window.KreaIO.animUndo()) return;
    } catch (err) { console.error('Deshacer animación:', err); return; }
    if (!state.undoStack.length) return;
    const entry = state.undoStack.pop();
    state.redoStack.push(entry);
    entry.undo();
    updateHistoryButtons();
    markDirty();
  }

  function redo() {
    try {
      if (window.KreaIO && typeof window.KreaIO.animRedo === 'function' && window.KreaIO.animRedo()) return;
    } catch (err) { console.error('Rehacer animación:', err); return; }
    if (!state.redoStack.length) return;
    const entry = state.redoStack.pop();
    state.undoStack.push(entry);
    entry.redo();
    updateHistoryButtons();
    markDirty();
  }

  // ---------------------------------------------------------------------------
  // Guardado / autosave
  // ---------------------------------------------------------------------------
  function setSaveStatus(kind, text) {
    el.saveState.textContent = text;
    el.saveState.classList.toggle('dirty', kind === 'dirty' || kind === 'saving');
  }

  function markDirty(schedule = true) {
    if (!state.doc) return;
    state.rev++;
    state.dirty = true;
    setSaveStatus('dirty', 'Cambios sin guardar');
    if (schedule) scheduleAutosave();
    if (schedule) { try { scheduleWasmPrewarm(700); } catch (e) {} }
  }

  function markClean() {
    state.dirty = false;
    setSaveStatus('saved', 'Guardado');
  }

  function scheduleAutosave(delay = 1700) {
    clearTimeout(autosaveTimer);
    const isAndroidApp = (() => { try { return document.documentElement.classList.contains('platform-android-app'); } catch (e) { return false; } })();
    // En Android el autoguardado se aplaza mientras hay menús/paneles abiertos y se
    // ejecuta en tiempo libre para que no provoque tirones al navegar por la interfaz.
    const effective = isAndroidApp ? Math.max(delay, 3600) : delay;
    const run = () => {
      if (!state.doc || !state.dirty || stroke || fastStroke || wasmStroke) return;
      if (performance.now() < (window.__kreaLastDrawAt || 0) + 1300) { scheduleAutosave(900); return; }
      if (window.KreaDrive && KreaDrive.isOpen && KreaDrive.isOpen()) { scheduleAutosave(1500); return; }
      if (isAndroidApp) {
        let uiBusy = false;
        try { uiBusy = !!(document.querySelector('dialog[open], .popup-panel.open, #sidebarPanel.open, #colorFloatWindow.open, #toolPalette.open')); } catch (e) {}
        if (uiBusy) { scheduleAutosave(1100); return; }
      }
      saveProject(true);
    };
    autosaveTimer = setTimeout(() => {
      if (isAndroidApp && typeof window.requestIdleCallback === 'function') {
        try { window.requestIdleCallback(() => run(), { timeout: 1800 }); return; } catch (e) {}
      }
      run();
    }, effective);
  }

  function renderThumbCanvas(canvas, alpha = 1) {
    const key = canvas.width + 'x' + canvas.height + ':' + alpha;
    if (!canvas._kreaThumb || canvas._kreaThumbKey !== key) {
      const t = createCanvas(360, 360 * (canvas.height / canvas.width));
      const ctx = t.getContext('2d');
      drawLayersToContext(ctx, { includeBackground: true, alpha: 1 });
      canvas._kreaThumb = t;
      canvas._kreaThumbKey = key;
    }
    return canvas._kreaThumb;
  }

  async function makeThumbBlob() {
    const doc = state.doc;
    const maxW = 480;
    const scale = Math.min(1, maxW / doc.width);
    const tw = Math.max(1, Math.round(doc.width * scale));
    const th = Math.max(1, Math.round(doc.height * scale));
    const t = composeDocumentCanvas(tw, th, { overrideBg: doc.background || '#0f172a' });
    return canvasToBlob(t, 'image/png');
  }

  async function saveProject(silent = false) {
    if (!state.doc) return;
    // Los documentos temporales (p. ej. lienzo de prueba de patrón) nunca se guardan en la galería
    if (state.doc._transient) { markClean(); return; }
    if (stroke || wasmStroke) { if (silent) scheduleAutosave(); return; }
    const previous = saveChain;
    saveChain = (async () => {
      await previous.catch(() => {});
      const doc = state.doc;
      if (!doc) return;
      const revAtStart = state.rev;
      const id = state.currentProjectId || doc.id;
      if (!silent) setSaveStatus('saving', 'Guardando…');
      try {
        const layers = [];
        for (const layer of doc.layers) {
          const blob = await canvasToBlob(layer.canvas, 'image/png');
          layers.push({
            id: layer.id, name: layer.name, visible: layer.visible, opacity: layer.opacity, blend: layer.blend,
            clipped: !!layer.clipped, alphaLock: !!layer.alphaLock, locked: !!layer.locked, solo: !!layer.solo,
            folder: layer.folder || null, type: layer.type || 'raster', model3d: layer.model3d || null,
            textData: layer.textData || null, adjust: layer.adjust || null, vectorPaths: layer.vectorPaths || null, blob
          });
        }
        const thumb = await makeThumbBlob();
        let existing = null;
        try { existing = await dbGet(id); } catch (e) {}
        // Animación: serializar todos los cuadros (se guardan dentro del proyecto)
        let animData = null;
        try { if (window.KreaIO && typeof window.KreaIO.serializeAnimation === 'function') animData = await window.KreaIO.serializeAnimation(); } catch (e) { animData = null; }
        const record = {
          id, name: doc.name, width: doc.width, height: doc.height, background: doc.background, bgTexture: doc.bgTexture || null,
          dpi: doc.dpi || 96, folder: existing && existing.folder ? existing.folder : null,
          activeLayerId: doc.activeLayerId, updatedAt: Date.now(), layers, thumb, anim: animData || null,
          freeCanvas: (() => { try { return window.KreaIO && KreaIO.getFreeCanvasDataURL ? KreaIO.getFreeCanvasDataURL() : null; } catch (e) { return null; } })(),
          freeCanvasOn: !!state.freeCanvasOn,
          patternBrush: !!doc.patternBrush, pixelArt: doc.pixelArt || null
        };
        await dbPut(record);
        state.currentProjectId = id;
        try { localStorage.setItem('krea:lastProject', id); } catch (e) {}
        if (state.rev === revAtStart) markClean(); else setSaveStatus('dirty', 'Cambios sin guardar');
        if (!silent) showToast('Proyecto guardado en la galería local');
        try { document.dispatchEvent(new CustomEvent('krea:project-saved', { detail: { id, name: doc.name, silent: !!silent, at: Date.now() } })); } catch (e) {}
      } catch (err) {
        console.error(err);
        setSaveStatus('dirty', 'Error al guardar');
        if (!silent) showToast('No se pudo guardar el proyecto');
      }
    })();
    return saveChain;
  }

  async function saveProjectNow() {
    clearTimeout(autosaveTimer);
    await saveProject(false);
  }

  // ---------------------------------------------------------------------------
  // Color y opciones de herramientas
  // ---------------------------------------------------------------------------
  // Muestra del color de la barra inferior: si la opacidad del pincel es < 100 %
  // se divide en diagonal (mitad color original + mitad transparente sobre tablero,
  // con la opacidad actual) para comparar como en ibisPaint.
  function syncColorDot() {
    const dot = el.railColorDot; if (!dot) return;
    const hex = state.color || '#1f2937';
    const opts = currentBrushOptions ? currentBrushOptions() : state.brush;
    const op = (state.tool === 'brush' || state.tool === 'eraser') ? clamp(opts && opts.opacity != null ? +opts.opacity : 1, 0, 1) : 1;
    const [r, g, b] = hexToRgb(hex);
    dot.style.setProperty('--dot-color', hex);
    dot.style.setProperty('--dot-alpha', `rgba(${r}, ${g}, ${b}, ${op.toFixed(3)})`);
    dot.classList.toggle('opacity-split', op < 0.995);
  }

  function setColor(hex) {
    let h = String(hex || '').trim();
    if (!h.startsWith('#')) h = '#' + h;
    if (!/^#[0-9a-fA-F]{6}$/.test(h)) return;
    state.color = h.toLowerCase();
    el.colorInput.value = state.color;
    el.colorHexLabel.textContent = state.color.toUpperCase();
    el.colorWell.style.setProperty('--color', state.color);
    el.colorWell.querySelector('span').style.background = state.color;
    syncColorDot();
    document.dispatchEvent(new CustomEvent('krea:color'));
    // Modo «elegir color del lienzo»: el selector de color de la app tiñe el fondo en vivo
    if (state.bgColorPick && state.doc) setBackground(state.color);
  }

  function currentBrushOptions() {
    return state.tool === 'eraser' ? state.eraser : state.brush;
  }

  // Límites de grosor del pincel (pestaña «Ajustes» del editor de pinceles)
  function brushSizeBounds(opts) {
    const rawMn = opts && opts.minSize != null ? +opts.minSize : BRUSH_MIN_SIZE;
    const rawMx = opts && opts.maxSize != null ? +opts.maxSize : 220;
    const mn = clamp(Number.isFinite(rawMn) ? rawMn : BRUSH_MIN_SIZE, BRUSH_MIN_SIZE, 220);
    const mx = clamp(Number.isFinite(rawMx) ? rawMx : 220, mn, 220);
    return { mn, mx };
  }
  function clampBrushSize(opts, v) {
    const b = brushSizeBounds(opts);
    const out = clamp(Number.isFinite(+v) ? +v : (opts.size || 24), b.mn, b.mx);
    return Math.round(out * 100) / 100;
  }
  // Paso adaptativo para −/+: 2.9 px con 24 px, 0.1 px cuando el pincel es muy fino (0.3 px).
  function brushSizeStep(sz) {
    const s0 = Math.max(BRUSH_MIN_SIZE, Number.isFinite(+sz) ? +sz : 24);
    return Math.max(0.1, Math.round(s0 * 0.12 * 10) / 10);
  }
  function syncSizeInputs(opts) {
    const b = brushSizeBounds(opts);
    opts.size = clamp(opts.size, b.mn, b.mx);
    if (el.qSize) { el.qSize.min = String(b.mn); el.qSize.max = String(b.mx); el.qSize.step = '0.1'; el.qSize.value = String(opts.size); }
    if (el.optSize) { el.optSize.min = String(b.mn); el.optSize.max = String(b.mx); el.optSize.step = '0.1'; el.optSize.value = String(opts.size); }
    return b;
  }

  function syncQuickControls() {
    const opts = currentBrushOptions();
    syncSizeInputs(opts);
    if (el.qOpacity) el.qOpacity.value = Math.round(opts.opacity * 100);
    const sizeTxt = (Math.round(opts.size * 10) / 10).toFixed(1);
    if (el.sizeCircleReadout) el.sizeCircleReadout.textContent = sizeTxt;
    if (el.sizeCircleVal && el.sizeCircleVal.textContent !== sizeTxt) el.sizeCircleVal.textContent = sizeTxt;
    syncColorDot();
  }

  function syncToolSliders() {
    const opts = currentBrushOptions();
    syncSizeInputs(opts);
    el.optOpacity.value = Math.round(opts.opacity * 100);
    el.optHardness.value = Math.round(opts.hardness * 100);
    el.optStabilizer.value = opts.stabilizer;
    el.optPressure.checked = !!opts.pressure;
    el.optSizeVal.textContent = opts.size + ' px';
    el.optOpacityVal.textContent = Math.round(opts.opacity * 100) + '%';
    el.optHardnessVal.textContent = Math.round(opts.hardness * 100) + '%';
    el.optStabilizerVal.textContent = String(opts.stabilizer);
    syncQuickControls();
  }

  function updatePresetHighlights() {
    if (!el.brushPresetList) return;
    el.brushPresetList.querySelectorAll('.brush-preset').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === state.activeBrushPreset);
    });
  }

  function clearActivePreset() {
    if (state.activeBrushPreset !== null) {
      state.activeBrushPreset = null;
      updatePresetHighlights();
    }
  }

  function renderBrushPresets() {
    if (!el.brushPresetList) return;
    el.brushPresetList.innerHTML = '';
    BRUSH_PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'brush-preset' + (state.activeBrushPreset === p.id ? ' active' : '');
      btn.dataset.preset = p.id;

      const cv = document.createElement('canvas');
      cv.width = 192; cv.height = 56;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#e2e8f0';
      const baseW = clamp(p.size / 5, 1.2, 11) * 2;
      const trace = () => {
        ctx.beginPath();
        ctx.moveTo(10, 36);
        ctx.bezierCurveTo(50, 4, 100, 52, 182, 20);
        ctx.stroke();
      };
      if (p.hardness < 0.55) {
        ctx.globalAlpha = 0.28 * p.opacity;
        ctx.lineWidth = baseW * 1.5;
        trace();
      }
      ctx.globalAlpha = p.opacity;
      ctx.lineWidth = baseW;
      trace();
      ctx.globalAlpha = 1;

      const info = document.createElement('span');
      info.className = 'bp-info';
      const name = document.createElement('span');
      name.className = 'bp-name';
      name.textContent = p.name;
      const meta = document.createElement('span');
      meta.className = 'bp-meta';
      meta.textContent = `Dureza ${Math.round(p.hardness * 100)}% · Estab. ${p.stabilizer}`;
      info.append(name, meta);

      const size = document.createElement('span');
      size.className = 'bp-size';
      size.textContent = `${p.size} px`;

      btn.append(cv, info, size);
      btn.addEventListener('click', () => applyBrushPreset(p.id));
      el.brushPresetList.appendChild(btn);
    });
  }

  function applyBrushPreset(id) {
    const p = BRUSH_PRESETS.find((x) => x.id === id);
    if (!p) return;
    if (state.tool !== 'brush' && state.tool !== 'eraser') { setTool('brush'); }
    const opts = currentBrushOptions();
    Object.assign(opts, { size: p.size, opacity: p.opacity, hardness: p.hardness, stabilizer: p.stabilizer, pressure: true, shape: p.shape || opts.shape || 'round', texture: p.texture || 'none' });
    state.activeBrushPreset = id;
    updatePresetHighlights();
    syncToolSliders();
    renderOverlay();
  }

  function adjustQuickSize(delta) {
    if (state.tool !== 'brush' && state.tool !== 'eraser') return;
    const opts = currentBrushOptions();
    opts.size = clampBrushSize(opts, opts.size + delta);
    clearActivePreset();
    syncToolSliders();
    renderOverlay();
  }

  function adjustQuickOpacity(delta) {
    if (state.tool !== 'brush' && state.tool !== 'eraser') return;
    const opts = currentBrushOptions();
    opts.opacity = clamp(opts.opacity + delta / 100, 0.01, 1);
    clearActivePreset();
    syncToolSliders();
  }

  function toolIconHref(tool) {
    if (tool === 'eraser') return '#i-eraser';
    if (tool === 'brush') return '#i-brush';
    const btn = document.querySelector(`#toolPalette .palette-item[data-tool="${tool}"] use`);
    return (btn && btn.getAttribute('href')) || '#i-brush';
  }
  function swapTargetTool() {
    // Intercambiar herramienta alterna SIEMPRE entre pincel y borrador.
    return state.tool === 'eraser' ? 'brush' : 'eraser';
  }
  function swapTool() {
    const target = swapTargetTool();
    if (target && target !== state.tool) { setTool(target); hapticTick(8); }
  }
  function setSmartShape(on, opts) {
    const val = !!on;
    state.smartShape = val;
    ['shapeSmartChk', 'stabSmartShape', 'smartEnable'].forEach((id) => { const c = document.getElementById(id); if (c && c.checked !== val) c.checked = val; });
    // La forma inteligente es un modo del pincel: no fuerza la herramienta Forma ni cambia el tipo de forma elegido
    if (val && state.tool !== 'brush' && state.tool !== 'eraser') {
      try { setTool('brush'); } catch (e) {}
    }
    if (!(opts && opts.silent)) showToast(val ? 'Forma inteligente activada: dibuja libremente y se reconocerá la forma.' : 'Forma inteligente desactivada');
    try { document.dispatchEvent(new CustomEvent('krea:smartshape', { detail: { on: val } })); } catch (e) {}
  }

  function setTool(tool) {
    if (!TOOL_INFO[tool]) return;
    if (stroke || lasso || rectSelect) return;
    if (shapeDraft) {
      if (shapeDraft.multi && shapeDraft.points && shapeDraft.points.length >= 2) finishMultiShape();
      else { shapeDraft = null; renderOverlay(); }
    }
    const oldTool = state.tool;
    // Las selecciones accidentales o pendientes nunca deben impedir seguir dibujando:
    // al salir de Marco/Lazo/Varita/Selección inteligente hacia una herramienta de
    // dibujo se elimina el área de selección automáticamente.
    if (SELECTION_TOOLS.includes(oldTool) && !SELECTION_TOOLS.includes(tool) && tool !== 'transform' && state.selection) {
      state.selection = null; state.selectionOverlay = null;
      try { updateSelectionState(); renderOverlay(); } catch (err) {}
    }
    if (tool !== oldTool && TOOL_INFO[oldTool]) state.prevTool = oldTool;
    state.tool = tool;
    try { document.dispatchEvent(new CustomEvent('krea:tool', { detail: { tool } })); } catch (err) {}
    el.toolButtons.forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
    // El botón de la barra inferior que parece una brocha muestra el icono de la
    // herramienta activa (pincel/borrador/relleno/…) para no confundir cuál se usa.
    if (el.railBrushBtn) {
      const curUse = el.railBrushBtn.querySelector('use');
      if (curUse) curUse.setAttribute('href', toolIconHref(tool));
      const cinfo = TOOL_INFO[tool] || { label: 'Herramienta' };
      el.railBrushBtn.title = `${cinfo.label} · cambiar de herramienta`;
      el.railBrushBtn.setAttribute('aria-label', `${cinfo.label} · cambiar de herramienta`);
      el.railBrushBtn.classList.toggle('tool-eraser-btn', tool === 'eraser');
      el.railBrushBtn.classList.toggle('tool-current', true);
    }
    if (el.editorScreen) el.editorScreen.classList.toggle('tool-eraser', tool === 'eraser');
    syncColorDot();
    if (el.quickSwapIcon) {
      const target = swapTargetTool();
      el.quickSwapIcon.setAttribute('href', toolIconHref(target));
      if (el.quickSwapBtn) {
        el.quickSwapBtn.classList.toggle('active', tool === 'eraser');
        const targetInfo = TOOL_INFO[target] || { label: 'Borrador' };
        const label = target === 'eraser' ? 'Cambiar a borrador' : ('Cambiar a ' + String(targetInfo.label || 'pincel').toLowerCase());
        el.quickSwapBtn.title = label;
        el.quickSwapBtn.setAttribute('aria-label', label);
      }
    }
    const info = TOOL_INFO[tool];
    el.toolPanelTitle.textContent = info.label;
    el.toolShortcut.textContent = info.shortcut;
    el.statusHint.textContent = info.hint;
    el.toolOptions.forEach((group) => {
      const names = (group.dataset.options || '').split(/\s+/);
      group.classList.toggle('hidden', !names.includes(tool));
    });
    const isPaint = tool === 'brush' || tool === 'eraser';
    if (el.quickStrip) el.quickStrip.classList.toggle('hidden', !isPaint);
    if (isPaint) syncToolSliders(); else syncQuickControls();
    hoverPoint = null;
    // Solo repintar el overlay si hay selección/trazo/forma/vector o herramientas con overlay propio.
    if (state.selection || state.selectionOverlay || lasso || rectSelect || shapeDraft || vectorEdit.on ||
        tool === 'text' || oldTool === 'text' || tool === 'transform' || oldTool === 'transform') {
      renderOverlay();
    }
  }

  function adjustBrushSize(delta) {
    if (state.tool !== 'brush' && state.tool !== 'eraser') return;
    const opts = currentBrushOptions();
    opts.size = clampBrushSize(opts, opts.size + delta);
    clearActivePreset();
    syncToolSliders();
  }

  function updateBrushOutputs() {
    const opts = currentBrushOptions();
    el.optSizeVal.textContent = opts.size + ' px';
    el.optOpacityVal.textContent = Math.round(opts.opacity * 100) + '%';
    el.optHardnessVal.textContent = Math.round(opts.hardness * 100) + '%';
    el.optStabilizerVal.textContent = String(opts.stabilizer);
    syncQuickControls();
  }

  // ---------------------------------------------------------------------------
  // Pincel / borrador
  // ---------------------------------------------------------------------------
  const stampCache = new Map();
  // Patrones personalizados para pinceles: imágenes en caché + hash estable para la clave de sello
  const brushPatternCache = new Map();
  const brushPatternHash = new Map();
  function patternDataHash(data) {
    if (!data) return '';
    let h = brushPatternHash.get(data);
    if (h) return h;
    let n = 5381; for (let i = 0; i < data.length; i += 3) n = ((n << 5) + n + data.charCodeAt(i)) | 0;
    h = String(Math.abs(n)) + ':' + data.length;
    if (brushPatternHash.size > 60) brushPatternHash.clear();
    brushPatternHash.set(data, h);
    return h;
  }
  function loadBrushPattern(data) {
    if (!data) return null;
    let e = brushPatternCache.get(data);
    if (e) return e.ready ? e.img : null;
    e = { ready: false, img: null };
    brushPatternCache.set(data, e);
    try {
      const img = new Image();
      img.onload = () => {
        e.img = img; e.ready = true; stampCache.clear();
        try { document.dispatchEvent(new CustomEvent('krea:brush-pattern-ready', { detail: { data } })); } catch (err) {}
      };
      img.onerror = () => { e.ready = false; };
      img.src = data;
    } catch (err) {}
    return null;
  }
  function getBrushPatternImage(data) {
    const e = brushPatternCache.get(data);
    if (e) return e.ready ? e.img : null;
    loadBrushPattern(data);
    return null;
  }

  // Convierte un color RGB a HSL (h, s, l en 0..1) y viceversa. Se usa para teñir
  // los patrones de pincel a color según el color base y el color seleccionado.
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    let h = 0, s = 0; const l = (mx + mn) / 2;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 1) + 1) % 1; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
    if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2 = (t) => {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [Math.round(hue2(h + 1 / 3) * 255), Math.round(hue2(h) * 255), Math.round(hue2(h - 1 / 3) * 255)];
  }
  // Tiñe los píxeles del patrón (pd) sobre la punta (d) según ibisPaint:
  // el tono gira desde el color base hasta el color seleccionado; la saturación y
  // la luminosidad se atenúan o aclaran de forma proporcional (nunca más vivas que
  // el patrón original). selectedColor puede ser hex o [r,g,b].
  function tintPatternPixels(pd, d, selectedColor, baseColor) {
    const sel = Array.isArray(selectedColor) ? selectedColor : hexToRgb(selectedColor || '#000000');
    const base = hexToRgb(baseColor || '#ffffff');
    const shsl = rgbToHsl(sel[0], sel[1], sel[2]);
    const bhsl = rgbToHsl(base[0], base[1], base[2]);
    const dh = shsl[0] - bhsl[0];
    const satK = shsl[1] <= 0.0001 ? 0 : (bhsl[1] <= 0.0001 ? shsl[1] : shsl[1] / bhsl[1]);
    const dl = shsl[2] - bhsl[2];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const pa = pd[i + 3] / 255;
      if (pa <= 0) { d[i + 3] = 0; continue; }
      const phsl = rgbToHsl(pd[i], pd[i + 1], pd[i + 2]);
      const rgb = hslToRgb(phsl[0] + dh, phsl[1] * satK, phsl[2] + dl);
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
      d[i + 3] = Math.round(d[i + 3] * pa);
    }
  }

  function getStamp(color, hardness, shape = 'round', texture = 'none', angle = 0, roundness = 70, pattern = null, texCfg = null, pxRadius = 12) {
    const hKey = Math.round(clamp(hardness, 0, 1) * 100);
    const aKey = Math.round((((Number(angle) || 0) % 360) + 360) % 360);
    const rKey = Math.round(clamp(roundness == null ? 70 : roundness, 15, 100));
    // Resolución adaptativa del sello: los trazos gruesos (p. ej. dinámica de velocidad
    // positiva) usan sellos de 128/256/512 px en vez de ampliar uno de 64 px, y se ven nítidos.
    const res = pxRadius >= 96 ? 512 : pxRadius >= 44 ? 256 : pxRadius >= 20 ? 128 : 64;
    const patKey = pattern && pattern.data ? [patternDataHash(pattern.data), Math.round(pattern.scale == null ? 100 : pattern.scale), Math.round(pattern.angle || 0), pattern.mode || 'mono', pattern.base || ''].join(':') : '';
    const isPatTex = texture === 'custom' || texture === 'pattern';
    const texUse = isPatTex ? (patKey ? 'custom' : 'none') : (texture || 'none');
    const texCfgOn = texCfg && texUse !== 'none' && texUse !== 'custom';
    const texKey = texCfgOn ? [texCfg.invert ? 1 : 0, Math.round(texCfg.scale == null ? 100 : texCfg.scale), Math.round(texCfg.angle || 0), Math.round(texCfg.opacity == null ? 100 : texCfg.opacity), Math.round(texCfg.lowerLimit || 0)].join(':') : '';
    const key = res + '|' + color + '|' + hKey + '|' + (shape || 'round') + '|' + texUse + '|' + aKey + '|' + rKey + '|' + patKey + '|' + texKey;
    if (stampCache.has(key)) return stampCache.get(key);
    const size = res;
    const c = createCanvas(size, size);
    const ctx = c.getContext('2d');
    const [r, g, b] = hexToRgb(color);
    const sh = shape || 'round';
    if (sh === 'square' || sh === 'flat') {
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.rotate((aKey * Math.PI) / 180);
      const rn = clamp(rKey / 100, 0.15, 1);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      if (hardness < 0.985) ctx.filter = `blur(${Math.max(0.6, (1 - clamp(hardness, 0, 1)) * 6) * (size / 64)}px)`;
      if (sh === 'flat') { const hgt = size * 0.66 * rn; ctx.fillRect(-size * 0.46, -hgt / 2, size * 0.92, hgt); }
      else { const side = size * 0.86; const hgt = side * rn; ctx.fillRect(-side / 2, -hgt / 2, side, hgt); }
      ctx.restore();
    } else if (sh === 'air') {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      const h = clamp(hardness * 0.55, 0.02, 0.9);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(h, `rgba(${r},${g},${b},0.65)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    } else if (hardness >= 0.985) {
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      const h = clamp(hardness, 0.02, 0.98);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(h * 0.82, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(Math.min(0.98, h * 0.96), `rgba(${r},${g},${b},0.62)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    if (texUse && texUse !== 'none') {
      if (texUse === 'custom' && patKey) {
        const pimg = getBrushPatternImage(pattern.data);
        if (pimg) {
          const tile = Math.max(4, size * clamp((pattern.scale == null ? 100 : pattern.scale) / 100, 0.15, 6));
          const tcv = createCanvas(size, size); const tctx = tcv.getContext('2d', { willReadFrequently: true });
          tctx.save(); tctx.translate(size / 2, size / 2); tctx.rotate(((Number(pattern.angle) || 0) * Math.PI) / 180);
          const nn = Math.ceil(size / tile) + 2;
          for (let gy = -nn; gy <= nn; gy++) for (let gx = -nn; gx <= nn; gx++) {
            tctx.drawImage(pimg, gx * tile - tile / 2, gy * tile - tile / 2, tile, tile);
          }
          tctx.restore();
          const pd = tctx.getImageData(0, 0, size, size).data;
          const img = ctx.getImageData(0, 0, size, size); const d = img.data;
          // El patrón ES la forma de la punta (como Brush Pattern de ibisPaint):
          // no se recorta con la forma base del pincel.
          if ((pattern.mode || 'mono') === 'color') {
            for (let i = 0; i < d.length; i += 4) d[i + 3] = 255;
            // El color seleccionado tiñe el patrón tomando como referencia el color base.
            tintPatternPixels(pd, d, [r, g, b], pattern.base || '#ffffff');
          } else {
            for (let i = 0; i < d.length; i += 4) {
              d[i] = r; d[i + 1] = g; d[i + 2] = b;
              d[i + 3] = pd[i + 3];
            }
          }
          ctx.putImageData(img, 0, 0);
        } else {
          // Si la imagen aún se está cargando, se usa el sello base y se reintenta al terminar
          loadBrushPattern(pattern.data);
        }
      } else {
        const img = ctx.getImageData(0, 0, size, size); const d = img.data;
        const tSc = texCfgOn ? Math.max(0.05, (texCfg.scale == null ? 100 : texCfg.scale) / 100) : 1;
        const tAng = texCfgOn ? ((Number(texCfg.angle) || 0) * Math.PI) / 180 : 0;
        const tCos = Math.cos(tAng), tSin = Math.sin(tAng);
        const tOp = texCfgOn ? clamp((texCfg.opacity == null ? 100 : texCfg.opacity) / 100, 0, 1) : 1;
        const tLo = texCfgOn ? clamp((texCfg.lowerLimit || 0) / 100, 0, 1) : 0;
        const tInv = !!(texCfgOn && texCfg.invert);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4; let f = 1;
          let tx = x, ty = y;
          if (texCfgOn) {
            const rx = ((x - 32) * tCos - (y - 32) * tSin) / tSc + 32;
            const ry = ((x - 32) * tSin + (y - 32) * tCos) / tSc + 32;
            tx = ((Math.floor(rx) % size) + size) % size; ty = ((Math.floor(ry) % size) + size) % size;
          }
          if (texUse === 'grain') f = 0.72 + 0.28 * Math.abs(Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453 % 1);
          else if (texUse === 'paper') f = 0.78 + 0.22 * ((tx * 7 + ty * 13) % 5) / 5;
          else if (texUse === 'dots') f = ((tx + ty) % 4 < 2) ? 1 : 0.72;
          else if (texUse === 'canvas') f = 0.74 + 0.26 * (((Math.floor(tx / 2) + Math.floor(ty / 2)) % 2 === 0) ? 1 : 0.72) * (0.8 + 0.2 * Math.abs(Math.sin(ty * 1.7)));
          else if (texUse === 'chalk') f = 0.55 + 0.45 * Math.abs(Math.sin(tx * 5.1 + ty * 2.3) * Math.cos(ty * 4.7 - tx * 1.9));
          else if (texUse === 'noise') f = 0.45 + 0.55 * Math.abs(Math.sin(tx * 12.9898 + ty * 78.233 + (tx * ty) % 7) * 43758.5453 % 1);
          else if (texUse === 'stripes') f = (tx % 7 < 3) ? 1 : 0.58;
          else if (texUse === 'grid') f = (tx % 5 < 1 || ty % 5 < 1) ? 0.52 : 1;
          else if (texUse === 'halftone') f = (((Math.floor(tx / 4) + Math.floor(ty / 4)) % 2) === 0) ? 1 : 0.6;
          if (texCfgOn) { f = 1 - (1 - f) * tOp; if (tInv) f = 1 - f; f = f * (1 - tLo) + tLo; }
          d[i + 3] = Math.round(d[i + 3] * clamp(f, 0, 1));
        }
        ctx.putImageData(img, 0, 0);
      }
    }
    if (stampCache.size > 72) stampCache.clear();
    stampCache.set(key, c);
    return c;
  }

  function eventTilt(e) {
    // PointerEvent.tiltX/tiltY: ángulo del lápiz en grados (-90..90). Se normaliza a -1..1.
    const tx = Number.isFinite(e.tiltX) ? e.tiltX : 0;
    const ty = Number.isFinite(e.tiltY) ? e.tiltY : 0;
    const tw = Number.isFinite(e.twist) ? e.twist : 0;
    return { x: clamp(tx / 90, -1, 1), y: clamp(ty / 90, -1, 1), twist: tw };
  }
  function pointFromEvent(e) {
    const doc = state.doc;
    // Geometría cacheada: evita getBoundingClientRect/offsetWidth (layout forzado)
    // en cada pointermove, que es la causa principal de tirones al dibujar.
    const key = doc.id + '|' + doc.width + 'x' + doc.height + '|' + viewZoom + '|' + viewPanX + '|' + viewPanY + '|' + viewRot + '|' + cachedStageCssW + 'x' + cachedStageCssH + '|' + window.innerWidth + 'x' + window.innerHeight;
    if (!pointGeomCache || pointGeomKey !== key) {
      const rect = el.stage.getBoundingClientRect();
      const lw = el.stage.offsetWidth || rect.width || doc.width;
      const lh = el.stage.offsetHeight || rect.height || doc.height;
      const rot = (viewRot * Math.PI) / 180;
      pointGeomCache = {
        cx: (rect.left + rect.right) / 2, cy: (rect.top + rect.bottom) / 2,
        lw, lh, cos: Math.cos(rot), sin: Math.sin(rot), zoom: viewZoom || 1
      };
      pointGeomKey = key;
    }
    const g = pointGeomCache;
    const dx = e.clientX - g.cx, dy = e.clientY - g.cy;
    const rx = dx * g.cos + dy * g.sin, ry = -dx * g.sin + dy * g.cos;
    const off = state.touchOffset || { x: 0, y: 0 };
    const lx = rx / g.zoom + g.lw / 2 + (off.x || 0) / g.zoom;
    const ly = ry / g.zoom + g.lh / 2 + (off.y || 0) / g.zoom;
    const x = (lx / g.lw) * doc.width, y = (ly / g.lh) * doc.height;
    const tilt = eventTilt(e);
    const free = !!state.freeCanvasOn && (state.tool === 'brush' || state.tool === 'eraser');
    let px = free ? x : clamp(x, 0, doc.width), py = free ? y : clamp(y, 0, doc.height);
    if (state.pixelArt && state.pixelSnap !== false) { px = Math.round(px); py = Math.round(py); }
    return { x: px, y: py, tiltX: tilt.x, tiltY: tilt.y, twist: tilt.twist };
  }

  function eventPressure(e, opts) {
    let p;
    if (!opts.pressure) p = 1;
    else if (e.pointerType === 'pen') {
      const raw = typeof e.pressure === 'number' ? e.pressure : 0.5;
      p = raw > 0 ? clamp(raw, 0.02, 1) : 0.5;
    } else {
      // Ratón (PC) y dedo táctil (Android/tableta sin lápiz): misma presión base
      // constante para que el trazo táctil se comporte y se vea igual que en PC.
      // Los lápices/stylus siguen usando su presión real (rama pointerType === 'pen').
      p = 0.78;
    }
    if (typeof state.pressureLUT === 'function') return clamp(state.pressureLUT(clamp(p, 0, 1)), 0.02, 1);
    const curve = clamp(Number(state.pressureCurve) || 1, 0.2, 3);
    return clamp(Math.pow(p, curve), 0.02, 1);
  }

  const SYMMETRY_MODES = ['mirror-x', 'mirror-y', 'mirror-xy', 'multiaxis', 'kaleidoscope', 'radial', 'array'];

  function rawStampOn(ctx, x, y, radius, stamp, opacity, rot = 0, sx = 1, sy = 1) {
    if (rot || sx !== 1 || sy !== 1) {
      ctx.save();
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      ctx.globalAlpha = opacity;
      ctx.drawImage(stamp, -radius * sx, -radius * sy, radius * 2 * sx, radius * 2 * sy);
      ctx.restore();
    } else {
      ctx.globalAlpha = opacity;
      ctx.drawImage(stamp, x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  function drawSymmetricStamp(ctx, x, y, radius, stamp, opacity, xform = null) {
    const doc = state.doc;
    const mode = state.ruler && state.ruler.mode ? state.ruler.mode : 'none';
    const rl = state.ruler || {};
    const w = doc.width, h = doc.height;
    const cx = w / 2 + ((Number(rl.offsetX) || 0) / 100) * (w / 2);
    const cy = h / 2 + ((Number(rl.offsetY) || 0) / 100) * (h / 2);
    const rot = xform ? (xform.rot || 0) : 0, sx = xform ? (xform.sx || 1) : 1, sy = xform ? (xform.sy || 1) : 1;
    const put = (px, py) => rawStampOn(ctx, px, py, radius, stamp, opacity, rot, sx, sy);
    put(x, y);
    const mx = 2 * cx - x, my = 2 * cy - y;
    if (mode === 'mirror-x') put(mx, y);
    else if (mode === 'mirror-y') put(x, my);
    else if (mode === 'mirror-xy') {
      put(mx, y);
      put(x, my);
      put(mx, my);
    } else if (mode === 'multiaxis') {
      const dx = x - cx, dy = y - cy;
      put(mx, y);
      put(x, my);
      put(mx, my);
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const rx = dx * Math.cos(a) - dy * Math.sin(a);
        const ry = dx * Math.sin(a) + dy * Math.cos(a);
        put(cx + rx, cy + ry);
        put(cx - rx, cy + ry);
        put(cx + rx, cy - ry);
        put(cx - rx, cy - ry);
      }
    } else if (mode === 'kaleidoscope' || mode === 'radial') {
      const n = clamp(Math.round((state.ruler && state.ruler.segments) || 6), 2, 24);
      const dx = x - cx, dy = y - cy;
      for (let i = 1; i < n; i++) {
        const a = (i * 2 * Math.PI) / n;
        const rx = dx * Math.cos(a) - dy * Math.sin(a);
        const ry = dx * Math.sin(a) + dy * Math.cos(a);
        put(cx + rx, cy + ry);
        if (mode === 'kaleidoscope') put(cx + rx, cy - ry);
      }
    } else if (mode === 'array') {
      const n = clamp(Math.round((state.ruler && state.ruler.count) || 2), 2, 6);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === 0 && j === 0) continue;
          put(x + (i * w) / n, y + (j * h) / n);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Trazo rápido de baja latencia (estilo ibisPaint): previsualización en una capa
  // superior al tamaño de la ventana y commit exacto al motor del pincel al soltar.
  // ---------------------------------------------------------------------------
  // Vista previa rápida (overlay) solo para pinceles simples: trazo uniforme duro, sin
  // dinámicas de presión/velocidad/inicio-fin, sin textura, sin estabilizador ni mezclas.
  // Cualquier dinámica se dibuja en tiempo real con el motor real (búfer de trazo),
  // evitando la «línea gorda» provisional que saltaba al soltar.
  function brushNeedsLivePreview(o, isEraser) {
    if (!o) return false;
    const n = (v, d) => { const x = Number(v); return isFinite(x) ? x : (d || 0); };
    // Presión (grosor u opacidad) y curvas personalizadas
    if (o.pressure && !o.fixedThickness) return true;
    if (o.pressure && !isEraser && n(o.pressureOpacityMin, 100) < 100) return true;
    if (o.pressureSizeCurve || o.pressureOpacityCurve || o.speedThicknessCurve || o.speedOpacityCurve || o.tiltCurve) return true;
    // Dinámicas de velocidad e inclinación
    if (n(o.opacityToSpeed) !== 0 || n(o.thicknessToSpeed) !== 0 || n(o.speedBlur) !== 0 || n(o.pressureBlur) !== 0) return true;
    if (o.tilt !== false && n(o.tiltStrength, 60) > 0 && o.tilt === true) return true;
    // Inicio / fin / duración (desvanecido de forma)
    if (n(o.sizeStart, 100) !== 100 || n(o.sizeEnd, 100) !== 100 || n(o.opacityStart, 100) !== 100 || n(o.opacityEnd, 100) !== 100 || n(o.startDuration) > 0) return true;
    // Temblor, dispersión, puntos, rotación y desenfoque
    if (n(o.jitterPosition) > 0 || n(o.jitterSize) > 0 || n(o.jitterOpacity) > 0 || n(o.scatter) > 0 || n(o.jitterSpacing) > 0 || n(o.jitterAngle) > 0 || n(o.jitterBlur) > 0 || n(o.jitterHue) > 0 || n(o.jitterBrightness) > 0) return true;
    if (n(o.dot) > 0 || o.followRotation === true || o.addOpacity === true) return true;
    if (o.blurShape && o.blurShape !== 'off' && n(o.blurDegree) > 0) return true;
    // Tipo de pincel, textura, patrón y dureza (el overlay pinta una línea sólida)
    if (o.brushType && o.brushType !== 'mono') return true;
    if (o.texture && o.texture !== 'none') return true;
    if (o.patternData) return true;
    if (n(o.hardness, 0.8) < 0.92) return true;
    if (o.shape === 'air') return true;
    // Estabilizador (el overlay usa puntos crudos y el motor los suaviza)
    let stabVal;
    if (state.usePrevStab === true) stabVal = n(o.stabilizer, 30);
    else stabVal = Math.max(n(state.stabConstant, 10), n(state.stabFast, 30));
    if (stabVal > 0) return true;
    return false;
  }

  function canFastStroke(e) {
    // Sin overlay rápido provisional: todos los trazos se dibujan en vivo con el motor
    // real (incremental) y se confirman al soltar sin reconstrucción ni retraso final.
    return false;
    try {
      const tool = state.tool;
      if (tool !== 'brush' && tool !== 'eraser') return false;
      if (!state.doc) return false;
      if (window.KreaNativeEngine && KreaNativeEngine.isActive && KreaNativeEngine.isActive()) return false;
      if (state.selection || state.smartShape || state.freeCanvasOn) return false;
      if (state.ruler && state.ruler.mode && state.ruler.mode !== 'none') return false;
      if (window.KreaSpecial && KreaSpecial.active && KreaSpecial.active()) return false;
      if (window.KreaTransform && KreaTransform.active && KreaTransform.active()) return false;
      if (window.Krea3D && Krea3D.active && Krea3D.active()) return false;
      const layer = activeLayer && activeLayer();
      if (!layer || (layer.type && layer.type !== 'raster') || layer.visible === false || layer.locked || layer.alphaLock || layer.clipped || layer.folder) return false;
      // Fuera de Pixel Art: si el pincel tiene dinámicas (velocidad, presión, inicio/fin,
      // textura, estabilizador, etc.) se usa el motor real en vivo para que el trazo se vea
      // exactamente igual mientras se dibuja y nunca aparezca antes una línea gorda provisional.
      if (!state.pixelArt) {
        const o = tool === 'eraser' ? state.eraser : state.brush;
        if (brushNeedsLivePreview(o, tool === 'eraser')) return false;
        const fadeForce = state.fadeForce !== false;
        if (fadeForce && (state.fadeIn > 0 || state.fadeOut > 0)) return false;
      }
      if (tool === 'eraser') {
        // La vista previa del borrador compone capas simples a resolución de ventana;
        // si hay carpetas, ajustes, 3D, recortes, fusiones especiales o fondo multimedia,
        // se usa el motor legacy para no alterar el resultado.
        if (state._animVideoBg) return false;
        if (state.doc.bgTexture && state.doc.bgTexture.id && state.doc.bgTexture.id !== 'none') return false;
        try { if (window.KreaIO && typeof KreaIO.hasActiveKeyframes === 'function' && KreaIO.hasActiveKeyframes()) return false; } catch (err) {}
        for (const l of state.doc.layers) {
          if (!l) continue;
          const tp = l.type || 'raster';
          if (tp === 'folder' || tp === 'adjust' || tp === '3d') return false;
          if (l.clipped || l.folder) return false;
          const bl = l.blend || 'source-over';
          if (bl !== 'source-over' && bl !== 'normal') return false;
        }
      }
      return true;
    } catch (err) { return false; }
  }

  const FAST_DPR = () => perf.low ? 1 : Math.min(1.5, Math.max(1, window.devicePixelRatio || 1));

  function ensureFastOverlay() {
    if (fastOverlay) return fastOverlay;
    let c = document.getElementById('fastStrokeOverlay');
    if (!c) {
      c = document.createElement('canvas');
      c.id = 'fastStrokeOverlay';
      c.className = 'fast-stroke-overlay';
      c.setAttribute('aria-hidden', 'true');
      document.body.appendChild(c);
    }
    fastOverlay = c;
    fastOverlayCtx = c.getContext('2d');
    return c;
  }

  function clearFastOverlay() {
    if (!fastOverlay) return;
    try {
      const ctx = fastOverlayCtx || fastOverlay.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, fastOverlay.width, fastOverlay.height);
      fastOverlay.classList.remove('active');
    } catch (err) {}
  }

  let fastPreviewPool = null;
  function ensureFastPreviewBuffers(w, h) {
    if (!fastPreviewPool) {
      const mk = () => {
        const cv = document.createElement('canvas');
        return { cv, ctx: cv.getContext('2d') };
      };
      fastPreviewPool = { below: mk(), active: mk(), above: mk(), work: mk() };
    }
    ['below', 'active', 'above', 'work'].forEach((k) => {
      const b = fastPreviewPool[k];
      if (b.cv.width !== w) b.cv.width = w;
      if (b.cv.height !== h) b.cv.height = h;
      b.ctx.setTransform(1, 0, 0, 1, 0, 0);
      b.ctx.globalAlpha = 1; b.ctx.globalCompositeOperation = 'source-over';
      b.ctx.clearRect(0, 0, w, h);
    });
    return fastPreviewPool;
  }

  function fastViewMatrix() {
    const doc = state.doc;
    const rect = el.stage.getBoundingClientRect();
    const lw = el.stage.offsetWidth || rect.width || doc.width;
    const lh = el.stage.offsetHeight || rect.height || doc.height;
    const off = state.touchOffset || { x: 0, y: 0 };
    const z = viewZoom || 1;
    return {
      cx: (rect.left + rect.right) / 2, cy: (rect.top + rect.bottom) / 2,
      ax: (lw / Math.max(1, doc.width)) * z, ay: (lh / Math.max(1, doc.height)) * z,
      rot: ((viewRot || 0) * Math.PI) / 180,
      offX: +(off.x || 0), offY: +(off.y || 0), docW: doc.width, docH: doc.height
    };
  }

  function applyFastViewTransform(ctx, v, dpr) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(v.cx, v.cy);
    ctx.rotate(v.rot);
    ctx.translate(-v.offX, -v.offY);
    ctx.scale(v.ax, v.ay);
    ctx.translate(-v.docW / 2, -v.docH / 2);
  }

  function buildFastEraserPreview(fs) {
    const c = fastOverlay, W = c.width, H = c.height, dpr = fs.dpr, v = fs.view;
    const pool = ensureFastPreviewBuffers(W, H);
    const doc = state.doc, active = fs.layer;
    const activeIdx = doc.layers.indexOf(active);
    const drawSnap = (ctx2, bg, from, to) => {
      ctx2.setTransform(1, 0, 0, 1, 0, 0);
      ctx2.globalAlpha = 1; ctx2.globalCompositeOperation = 'source-over';
      ctx2.clearRect(0, 0, W, H);
      applyFastViewTransform(ctx2, v, dpr);
      ctx2.save();
      ctx2.beginPath(); ctx2.rect(0, 0, v.docW, v.docH); ctx2.clip();
      if (bg) {
        const b = doc.background;
        if (b && b !== 'transparent' && b !== 'checker' && b !== 'checker-dark') { ctx2.fillStyle = b; ctx2.fillRect(0, 0, v.docW, v.docH); }
        else if (b === 'checker') { ctx2.fillStyle = '#ffffff'; ctx2.fillRect(0, 0, v.docW, v.docH); }
      }
      for (let i = from; i < to; i++) {
        const l = doc.layers[i];
        if (!l || l.type === 'folder') continue;
        if (l.visible === false) continue;
        const op = l.opacity == null ? 1 : l.opacity;
        if (op <= 0) continue;
        ctx2.globalAlpha = clamp(op, 0, 1);
        ctx2.drawImage(l.canvas, 0, 0, v.docW, v.docH);
      }
      ctx2.restore();
    };
    drawSnap(pool.below.ctx, true, 0, activeIdx);
    drawSnap(pool.active.ctx, false, activeIdx, activeIdx + 1);
    drawSnap(pool.above.ctx, false, activeIdx + 1, doc.layers.length);
    fs.preview = pool;
  }

  function startFastStroke(e) {
    if (!canFastStroke(e)) { startStroke(e); return; }
    const layer = activeLayer();
    const isEraser = state.tool === 'eraser';
    const opts = { ...(isEraser ? (state.eraser || {}) : (state.brush || {})) };
    const pt = pointFromEvent(e);
    const t0 = performance.now();
    const c = ensureFastOverlay();
    const dpr = FAST_DPR();
    const w = Math.max(1, Math.round(window.innerWidth * dpr)), h = Math.max(1, Math.round(window.innerHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    fastStroke = {
      pointerId: e.pointerId, pointerType: e.pointerType || 'mouse', startEvent: e,
      layer, opts, isEraser, color: state.color || opts.color || '#111827', dpr,
      points: [{ x: pt.x, y: pt.y, p: eventPressure(e, opts), t: t0, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0, twist: e.twist || 0 }],
      view: fastViewMatrix()
    };
    if (isEraser) buildFastEraserPreview(fastStroke);
    activePointerId = e.pointerId;
    try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
    c.classList.add('active');
    hapticTick(8);
    drawFastStrokeOverlay();
  }

  function pushFastStrokeEvent(ev) {
    const fs = fastStroke; if (!fs) return;
    const p = pointFromEvent(ev);
    const pts = fs.points;
    const last = pts[pts.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) { last.p = eventPressure(ev, fs.opts); return; }
    const ts = (typeof ev.timeStamp === 'number' && ev.timeStamp > 0 && Math.abs(ev.timeStamp - performance.now()) < 60000) ? ev.timeStamp : performance.now();
    pts.push({ x: p.x, y: p.y, p: eventPressure(ev, fs.opts), t: ts, tiltX: ev.tiltX || 0, tiltY: ev.tiltY || 0, twist: ev.twist || 0 });
    if (pts.length > 8192) pts.splice(0, 2048);
  }

  function strokePreviewStyle(o, pts) {
    let sumP = 0;
    for (let i = 0; i < pts.length; i++) sumP += clamp(pts[i].p == null ? 0.78 : pts[i].p, 0.02, 1);
    const avgP = pts.length ? sumP / pts.length : 0.78;
    const pMin = clamp((o.pressureMin == null ? 20 : o.pressureMin) / 100, 0.04, 1);
    const pOn = o.pressure !== false && !o.fixedThickness;
    const pFactor = pOn ? (pMin + (1 - pMin) * avgP) : 1;
    const width = Math.max(0.6, (Number(o.size) || 24) * pFactor);
    let alpha = clamp(o.opacity == null ? 1 : Number(o.opacity), 0.02, 1);
    if (o.pressure !== false) {
      const pMinOp = clamp((o.pressureOpacityMin == null ? 100 : o.pressureOpacityMin) / 100, 0.02, 1);
      alpha *= pMinOp + (1 - pMinOp) * avgP;
    }
    return { width, alpha: clamp(alpha, 0.02, 1), round: !(o.shape === 'square' || o.shape === 'flat') };
  }

  function drawFastBrushOverlay(fs) {
    const c = fastOverlay, ctx = fastOverlayCtx, v = fs.view, dpr = fs.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    applyFastViewTransform(ctx, v, dpr);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, v.docW, v.docH); ctx.clip();
    const pts = fs.points;
    const st = strokePreviewStyle(fs.opts, pts);
    ctx.globalAlpha = st.alpha;
    ctx.strokeStyle = fs.color; ctx.fillStyle = fs.color;
    ctx.lineCap = st.round ? 'round' : 'butt';
    ctx.lineJoin = 'round';
    ctx.lineWidth = st.width;
    if (pts.length === 1) {
      ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, Math.max(0.35, st.width / 2), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawFastEraserOverlay(fs) {
    const c = fastOverlay, ctx = fastOverlayCtx, v = fs.view, dpr = fs.dpr;
    const pool = fs.preview; if (!pool) return;
    const W = c.width, H = c.height;
    // Borrador: copia de la capa activa y recorte con destination-out
    const wctx = pool.work.ctx;
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.globalCompositeOperation = 'source-over'; wctx.globalAlpha = 1;
    wctx.clearRect(0, 0, W, H);
    wctx.drawImage(pool.active.cv, 0, 0);
    const pts = fs.points;
    const st = strokePreviewStyle(fs.opts, pts);
    const sc = (v.ax + v.ay) / 2;
    const cos = Math.cos(v.rot), sin = Math.sin(v.rot);
    const toClient = (x, y) => {
      const dx = (x - v.docW / 2) * v.ax - v.offX;
      const dy = (y - v.docH / 2) * v.ay - v.offY;
      return { x: v.cx + dx * cos - dy * sin, y: v.cy + dx * sin + dy * cos };
    };
    wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wctx.globalCompositeOperation = 'destination-out';
    wctx.globalAlpha = st.alpha;
    wctx.lineCap = st.round ? 'round' : 'butt';
    wctx.lineJoin = 'round';
    wctx.lineWidth = Math.max(0.6, st.width * sc);
    const p0 = toClient(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      wctx.beginPath(); wctx.arc(p0.x, p0.y, Math.max(0.3, wctx.lineWidth / 2), 0, Math.PI * 2); wctx.fillStyle = '#000'; wctx.fill();
    } else {
      wctx.beginPath(); wctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) { const p = toClient(pts[i].x, pts[i].y); wctx.lineTo(p.x, p.y); }
      wctx.strokeStyle = '#000'; wctx.stroke();
    }
    // Componer vista previa: capas inferiores + capa activa borrada + capas superiores
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(pool.below.cv, 0, 0);
    ctx.drawImage(pool.work.cv, 0, 0);
    ctx.drawImage(pool.above.cv, 0, 0);
  }

  function drawFastStrokeOverlay() {
    fastOverlayRaf = 0;
    const fs = fastStroke; if (!fs || !fastOverlay || !fastOverlayCtx) return;
    if (fs.isEraser) drawFastEraserOverlay(fs);
    else drawFastBrushOverlay(fs);
  }

  function scheduleFastStrokeOverlay() {
    if (fastOverlayRaf) return;
    fastOverlayRaf = requestAnimationFrame(() => { fastOverlayRaf = 0; if (fastStroke) drawFastStrokeOverlay(); });
  }

  function cancelFastStroke() {
    const fs = fastStroke;
    fastStroke = null;
    if (fastOverlayRaf) { cancelAnimationFrame(fastOverlayRaf); fastOverlayRaf = 0; }
    if (fs && activePointerId === fs.pointerId) activePointerId = null;
    clearFastOverlay();
  }

  function finishFastStroke(e) {
    const fs = fastStroke; if (!fs) return;
    if (e) pushFastStrokeEvent(e);
    fastStroke = null;
    if (fastOverlayRaf) { cancelAnimationFrame(fastOverlayRaf); fastOverlayRaf = 0; }
    try {
      // Commit exacto: el motor del pincel/borrador reconstruye el trazo completo una sola vez.
      startStroke(fs.startEvent, { lazyBefore: true });
      if (stroke) {
        for (let i = 1; i < fs.points.length; i++) {
          const q = fs.points[i];
          stroke.pending.push({ x: q.x, y: q.y, pressure: q.p, tiltX: q.tiltX, tiltY: q.tiltY, twist: q.twist, t: q.t });
        }
        cancelStrokePump();
        flushStrokeQueue(stroke);
        finishStroke();
      }
    } catch (err) { console.warn('[Krea] no se pudo confirmar el trazo rápido', err); }
    if (activePointerId === fs.pointerId) activePointerId = null;
    clearFastOverlay();
  }


  // ---------------------------------------------------------------------------
  // Motor Rust/WASM (zero-copy) para trazos simples en Android; JS es respaldo.
  // ---------------------------------------------------------------------------
  function wasmParityOk() {
    try {
      if (!window.KreaWasm || !window.KreaWasm.exports) return false;
      if (localStorage.getItem('krea:wasmStroke') === '0') return false;
      if (window.__kreaWasmParity == null) window.__kreaWasmParity = window.KreaWasm.parityCheck();
      return !!(window.__kreaWasmParity && window.__kreaWasmParity.ok);
    } catch (e) { return false; }
  }
  function canWasmStroke(e) {
    if (!document.documentElement.classList.contains('platform-android-app')) return false;
    if (!wasmParityOk() || !state.doc) return false;
    if (state.tool !== 'brush') return false;
    if (state.selection || state.smartShape || state.freeCanvasOn) return false;
    if (state.ruler && state.ruler.mode && state.ruler.mode !== 'none') return false;
    const layer = activeLayer && activeLayer();
    if (!layer || (layer.type && layer.type !== 'raster') || layer.visible === false || layer.locked || layer.alphaLock || layer.clipped || layer.folder) return false;
    if (state.doc.width * state.doc.height > 9000000) return false;
    const o = state.brush || {};
    if (o.texture && o.texture !== 'none') return false;
    if (o.patternData) return false;
    if (o.brushType && o.brushType !== 'mono') return false;
    if (o.blurShape && o.blurShape !== 'off') return false;
    return true;
  }
  let wasmPrewarmTimer = 0;
  function scheduleWasmPrewarm(delay = 700) {
    if (wasmPrewarmTimer) clearTimeout(wasmPrewarmTimer);
    wasmPrewarmTimer = setTimeout(() => {
      wasmPrewarmTimer = 0;
      const run = () => { try { prewarmWasmBuffer(); } catch (e) {} };
      if (typeof window.requestIdleCallback === 'function') { try { window.requestIdleCallback(run, { timeout: 1200 }); return; } catch (e) {} }
      run();
    }, Math.max(50, delay));
  }
  // Prepara el búfer WASM de la capa activa mientras la app está inactiva, para que
  // el primer trazo no tenga que leer el lienzo completo (tirón inicial).
  function prewarmWasmBuffer() {
    try {
      if (document.hidden || stroke || fastStroke || wasmStroke) return;
      if (!document.documentElement.classList.contains('platform-android-app')) return;
      if (!state.doc || state.doc.width * state.doc.height > 9000000) return;
      if (!window.KreaWasm || !window.KreaWasm.exports) return;
      if (localStorage.getItem('krea:wasmStroke') === '0') return;
      if (!wasmParityOk()) return;
      if (state.tool !== 'brush') return;
      if (state.selection || state.smartShape || state.freeCanvasOn) return;
      if (state.ruler && state.ruler.mode && state.ruler.mode !== 'none') return;
      const layer = activeLayer && activeLayer();
      if (!layer || (layer.type && layer.type !== 'raster') || layer.visible === false || layer.locked || layer.alphaLock || layer.clipped || layer.folder) return;
      const o = state.brush || {};
      if ((o.texture && o.texture !== 'none') || o.patternData || (o.brushType && o.brushType !== 'mono') || (o.blurShape && o.blurShape !== 'off')) return;
      if (performance.now() < (window.__kreaLastDrawAt || 0) + 650) { scheduleWasmPrewarm(750); return; }
      const cc = wasmBufCache;
      if (cc && cc.docId === state.doc.id && cc.layer === layer && cc.rev === state.rev &&
          cc.buf && cc.buf.ptr && cc.buf.canvas === layer.canvas &&
          cc.buf.width === state.doc.width && cc.buf.height === state.doc.height) return;
      if (cc && cc.buf) { try { window.KreaWasm.free(cc.buf); } catch (e) {} }
      wasmBufCache = null;
      const buf = window.KreaWasm.createBufferFromCanvas(layer.canvas);
      if (buf) wasmBufCache = { buf, docId: state.doc.id, layer, rev: state.rev, w: state.doc.width, h: state.doc.height };
    } catch (e) {}
  }
  function wasmDirtyBox(x0, y0, x1, y1) {
    try {
      const r = rectFromBBox({ minX: x0, minY: y0, maxX: x1, maxY: y1 }, 4);
      if (!r) return;
      if (pendingAdaptiveRect) {
        const a = pendingAdaptiveRect;
        const nx = Math.min(a.x, r.x), ny = Math.min(a.y, r.y);
        const mx = Math.max(a.x + a.w, r.x + r.w), my = Math.max(a.y + a.h, r.y + r.h);
        pendingAdaptiveRect = { x: nx, y: ny, w: mx - nx, h: my - ny };
      } else pendingAdaptiveRect = r;
    } catch (err) {}
  }
  function wasmMergeDirty(s, x0, y0, x1, y1) {
    if (!s.dirty) s.dirty = { minX: x0, minY: y0, maxX: x1, maxY: y1 };
    else {
      if (x0 < s.dirty.minX) s.dirty.minX = x0;
      if (y0 < s.dirty.minY) s.dirty.minY = y0;
      if (x1 > s.dirty.maxX) s.dirty.maxX = x1;
      if (y1 > s.dirty.maxY) s.dirty.maxY = y1;
    }
  }
  // Guarda los tiles previos al trazo copiándolos de la memoria WASM (CPU, sin
  // readback GPU de la capa). Solo se copia cada tile 64×64 una vez por trazo.
  function wasmRememberBeforeBuf(s, x0, y0, x1, y1) {
    try {
      const W = state.doc.width, H = state.doc.height;
      const ax = Math.max(0, Math.floor(x0)), ay = Math.max(0, Math.floor(y0));
      const bx = Math.min(W, Math.ceil(x1)), by = Math.min(H, Math.ceil(y1));
      if (bx <= ax || by <= ay) return;
      s.bbox.minX = Math.min(s.bbox.minX, ax); s.bbox.minY = Math.min(s.bbox.minY, ay);
      s.bbox.maxX = Math.max(s.bbox.maxX, bx); s.bbox.maxY = Math.max(s.bbox.maxY, by);
      const T = 64;
      for (let ty = Math.floor(ay / T) * T; ty < by; ty += T) {
        for (let tx = Math.floor(ax / T) * T; tx < bx; tx += T) {
          const tw = Math.min(T, W - tx), th = Math.min(T, H - ty);
          if (tw <= 0 || th <= 0) continue;
          const key = tx + ',' + ty;
          if (s.beforeTiles.has(key)) continue;
          const img = window.KreaWasm.copyRectToImageData(s.buf, tx, ty, tw, th, wasmAcquireTile(tw, th));
          if (img) s.beforeTiles.set(key, { tx, ty, tw, th, data: img });
        }
      }
    } catch (err) {}
  }
  function wasmStrokeSchedule(s) {
    if (s.raf) return;
    s.raf = requestAnimationFrame(() => {
      s.raf = 0;
      if (wasmStroke !== s) return;
      flushWasmStrokeFrame(s, true);
    });
  }
  // Procesa por frame todos los puntos pendientes: sella en Rust, copia los tiles
  // previos desde WASM, sube a la capa solo la unión sucia y repinta esa zona.
  function flushWasmStrokeFrame(s, render) {
    if (!s) return;
    const qx = s.qx, qy = s.qy, qp = s.qp;
    if (qx && qx.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const pad = s.radius + 3;
      let px = s.lastX, py = s.lastY;
      for (let i = 0; i < qx.length; i++) {
        const nx = qx[i], ny = qy[i];
        const x0 = Math.min(px, nx) - pad, y0 = Math.min(py, ny) - pad;
        const x1 = Math.max(px, nx) + pad, y1 = Math.max(py, ny) + pad;
        if (x0 < minX) minX = x0; if (y0 < minY) minY = y0;
        if (x1 > maxX) maxX = x1; if (y1 > maxY) maxY = y1;
        px = nx; py = ny;
      }
      wasmRememberBeforeBuf(s, minX, minY, maxX, maxY);
      for (let i = 0; i < qx.length; i++) {
        const nx = qx[i], ny = qy[i], np = qp[i];
        window.KreaWasm.stampSegment(s.buf, s.lastX, s.lastY, nx, ny, s.radius, s.color, s.alpha, s.hardness, s.spacing, s.lastP, np);
        s.lastX = nx; s.lastY = ny; s.lastP = np;
      }
      qx.length = 0; qy.length = 0; qp.length = 0;
      wasmMergeDirty(s, minX, minY, maxX, maxY);
    }
    if (s.dirty) {
      const d = s.dirty; s.dirty = null;
      const W = state.doc.width, H = state.doc.height;
      const x = Math.max(0, Math.floor(d.minX)), y = Math.max(0, Math.floor(d.minY));
      const bx = Math.min(W, Math.ceil(d.maxX)), by = Math.min(H, Math.ceil(d.maxY));
      if (bx > x && by > y) {
        window.KreaWasm.blitRect(s.buf, x, y, bx - x, by - y);
        wasmDirtyBox(x, y, bx, by);
      }
    }
    if (render) renderComposite();
  }
  function startWasmStroke(e) {
    const layer = activeLayer(), doc = state.doc, o = state.brush || {};
    // Reutiliza el búfer WASM de la misma capa si nada la modificó desde el último
    // trazo (evita getImageData de todo el lienzo y el tirón al empezar a dibujar).
    let buf = null;
    const cc = wasmBufCache;
    if (cc && cc.docId === doc.id && cc.layer === layer && cc.rev === state.rev &&
        cc.buf && cc.buf.ptr && cc.buf.canvas === layer.canvas &&
        cc.buf.width === doc.width && cc.buf.height === doc.height) {
      buf = cc.buf;
    } else {
      if (cc && cc.buf) { try { window.KreaWasm.free(cc.buf); } catch (err) {} }
      wasmBufCache = null;
      buf = window.KreaWasm.createBufferFromCanvas(layer.canvas);
    }
    if (!buf) { startStroke(e); return; }
    const pt = pointFromEvent(e);
    const rgb = hexToRgb(state.color || '#000000');
    const radius = Math.max(0.5, (+o.size || 10) / 2);
    const alpha = clamp(o.opacity == null ? 1 : +o.opacity, 0.01, 1);
    const hardness = clamp(o.hardness == null ? 0.85 : +o.hardness, 0, 1);
    const spacing = Math.max(0.25, (+o.size || 10) * clamp((o.spacing == null ? 10 : +o.spacing) / 100, 0.01, 1) / 2);
    const p = eventPressure(e, o);
    const color = window.KreaWasm.rgba(rgb[0], rgb[1], rgb[2], 255);
    const s = {
      id: e.pointerId, layer, buf, beforeTiles: new Map(),
      bbox: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
      lastX: pt.x, lastY: pt.y, lastP: p, radius, color, alpha, hardness, spacing, opts: o,
      qx: [], qy: [], qp: [], dirty: null, raf: 0
    };
    wasmStroke = s;
    activePointerId = e.pointerId;
    el.overlay.style.pointerEvents = 'none';
    const pad = radius + 3;
    wasmRememberBeforeBuf(s, pt.x - pad, pt.y - pad, pt.x + pad, pt.y + pad);
    window.KreaWasm.stampSegment(buf, pt.x, pt.y, pt.x, pt.y, radius, color, alpha, hardness, spacing, p, p);
    wasmMergeDirty(s, pt.x - pad, pt.y - pad, pt.x + pad, pt.y + pad);
    hapticTick(8);
    wasmStrokeSchedule(s);
    markDirty();
  }
  function queueWasmStrokeEvent(e) {
    window.__kreaLastDrawAt = performance.now();
    const s = wasmStroke; if (!s) return;
    const rawCo = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    const list = (rawCo && rawCo.length) ? rawCo : [e];
    const qx = s.qx, qy = s.qy, qp = s.qp;
    for (let i = 0; i < list.length; i++) {
      const ev = list[i];
      const pt = pointFromEvent(ev);
      const p = eventPressure(ev, s.opts);
      const lx = qx.length ? qx[qx.length - 1] : s.lastX;
      const ly = qy.length ? qy[qy.length - 1] : s.lastY;
      if (Math.hypot(pt.x - lx, pt.y - ly) < 0.35) continue;
      qx.push(pt.x); qy.push(pt.y); qp.push(p);
    }
    if (qx.length) wasmStrokeSchedule(s);
  }
  function finishWasmStroke(commit) {
    const s = wasmStroke; if (!s) return;
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    flushWasmStrokeFrame(s, false);
    wasmStroke = null; activePointerId = null;
    try { el.view.releasePointerCapture(s.id); } catch (err) {}
    if (commit) {
      try {
        const b = s.bbox;
        if (isFinite(b.minX) && isFinite(b.maxX) && b.maxX > b.minX && b.maxY > b.minY) {
          const rx = Math.max(0, Math.floor(b.minX)), ry = Math.max(0, Math.floor(b.minY));
          const rw = Math.min(state.doc.width, Math.ceil(b.maxX)) - rx, rh = Math.min(state.doc.height, Math.ceil(b.maxY)) - ry;
          if (rw > 0 && rh > 0) {
            const afterImg = window.KreaWasm.copyRectToImageData(s.buf, rx, ry, rw, rh);
            const beforeData = new Uint8ClampedArray(rw * rh * 4);
            if (afterImg) beforeData.set(afterImg.data);
            s.beforeTiles.forEach((t) => {
              const sx0 = Math.max(t.tx, rx), sy0 = Math.max(t.ty, ry);
              const sx1 = Math.min(t.tx + t.tw, rx + rw), sy1 = Math.min(t.ty + t.th, ry + rh);
              for (let y = sy0; y < sy1; y++) {
                const srcOff = ((y - t.ty) * t.tw + (sx0 - t.tx)) * 4;
                const dstOff = ((y - ry) * rw + (sx0 - rx)) * 4;
                const len = (sx1 - sx0) * 4;
                beforeData.set(t.data.data.subarray(srcOff, srcOff + len), dstOff);
              }
            });
            const beforeImg = new ImageData(beforeData, rw, rh);
            pushPixelHistory(s.layer, null, rx, ry, rw, rh, beforeImg, afterImg);
          }
        }
      } catch (err) { try { pushPixelHistory(s.layer, copyCanvas(s.layer.canvas), 0, 0, state.doc.width, state.doc.height); } catch (e2) {} }
      markDirty();
      // Conserva el búfer ya sincronizado con la capa para el siguiente trazo.
      wasmBufCache = { buf: s.buf, docId: state.doc.id, layer: s.layer, rev: state.rev, w: state.doc.width, h: state.doc.height };
    } else {
      try {
        s.beforeTiles.forEach((t) => { s.layer.ctx.putImageData(t.data, t.tx, t.ty); });
      } catch (err) {}
      if (wasmBufCache && wasmBufCache.buf === s.buf) wasmBufCache = null;
      try { window.KreaWasm.free(s.buf); } catch (err) {}
      const b = s.bbox;
      if (isFinite(b.minX) && isFinite(b.maxX) && b.maxX > b.minX && b.maxY > b.minY) {
        pendingAdaptiveRect = rectFromBBox(b, 4);
      }
    }
    wasmReleaseTiles(s);
    if (el.overlay) el.overlay.style.pointerEvents = '';
    try { updateLayerThumbsDebounced(true); } catch (err) {}
    renderComposite();
    try { document.dispatchEvent(new CustomEvent('krea:render')); } catch (err) {}
  }

  function startStroke(e, fastOpts) {
    const lazyBefore = !!(fastOpts && fastOpts.lazyBefore);
    const layer = activeLayer();
    if (!layer) return;
    if (layer.type === 'folder') { warnFolderPaint(); return; }
    if (!layer.visible) { showToast('La capa activa está oculta. Hazla visible para dibujar.'); return; }
    if (layer.locked) { showToast('La capa está bloqueada.'); return; }
    const isEraser = state.tool === 'eraser';
    if (isEraser && layer.alphaLock) { showToast('Bloqueo alfa activo: el borrador no está disponible en esta capa.'); return; }
    const baseOpts = isEraser ? state.eraser : state.brush;
    const opts = { ...baseOpts };
    if (state.pixelArt) {
      // Modo Pixel Art: trazo duro, sin antialias, tamaño entero y espaciado mínimo.
      opts.antialias = false; opts.hardness = 1; opts.spacing = 1; opts.pressure = false; opts.fixedThickness = true;
      opts.stabilizer = 0; opts.jitterPosition = 0; opts.jitterSize = 0; opts.jitterOpacity = 0; opts.scatter = 0;
      opts.blurShape = 'off'; opts.blurDegree = 0; opts.roundness = 100; opts.shape = opts.shape === 'flat' ? 'flat' : 'square';
      opts.size = Math.max(1, Math.round(Number(opts.size) || 1));
      if (state.pixelPerfect === false) opts.spacing = Math.max(1, Math.round(opts.spacing));
    }
    const pt = pointFromEvent(e);
    const useSelection = !!state.selection;
    const symmetry = SYMMETRY_MODES.includes(state.ruler.mode);
    const smart = !!state.smartShape;
    // Forzar atenuación es el interruptor maestro de Desvanecer (como ibisPaint):
    // si está desactivado, no se aplica ningún desvanecido aunque haya longitudes guardadas.
    const fadeForce = state.fadeForce !== false;
    const fadeOn = fadeForce && (state.fadeIn > 0 || state.fadeOut > 0);
    const fadeIn = fadeOn ? Math.max(0, +(state.fadeIn || 0)) : 0;
    const fadeOut = fadeOn ? Math.max(0, +(state.fadeOut || 0)) : 0;
    const dynCustom = !!(
      opts.sizeStart !== 100 || opts.sizeEnd !== 100 || opts.opacityStart !== 100 || opts.opacityEnd !== 100 || (opts.startDuration || 0) > 0 ||
      (opts.jitterPosition || 0) > 0 || (opts.jitterSize || 0) > 0 || (opts.jitterOpacity || 0) > 0 || (opts.scatter || 0) > 0 ||
      (opts.jitterSpacing || 0) > 0 || (opts.jitterAngle || 0) > 0 || (opts.jitterBlur || 0) > 0 ||
      (opts.opacityToSpeed || 0) !== 0 || (opts.thicknessToSpeed || 0) !== 0 || (opts.speedBlur || 0) !== 0 || (opts.pressureBlur || 0) !== 0 ||
      (opts.blurShape && opts.blurShape !== 'off' && (opts.blurDegree || 0) > 0) || opts.followRotation === true ||
      (opts.brushType && opts.brushType !== 'mono' && (opts.shadowDistance > 0 || opts.wetness > 0 || opts.colorMix > 0))
    );
    // Solo las dinámicas que dependen de la longitud total del trazo (inicio/fin,
    // desvanecido, duración inicial, rotación siguiendo el trazo o desenfoque por
    // tramos) necesitan reconstruir todo el búfer cada frame. Las dinámicas locales
    // (velocidad, presión, jitter, dispersión, mezcla) se dibujan incrementalmente en
    // tiempo real, sin repintar el trazo completo ni provocar saltos al soltar.
    const startEndDyn = (
      (opts.sizeStart == null ? 100 : Number(opts.sizeStart)) !== 100 ||
      (opts.sizeEnd == null ? 100 : Number(opts.sizeEnd)) !== 100 ||
      (opts.opacityStart == null ? 100 : Number(opts.opacityStart)) !== 100 ||
      (opts.opacityEnd == null ? 100 : Number(opts.opacityEnd)) !== 100 ||
      (Number(opts.startDuration) || 0) > 0 ||
      opts.followRotation === true ||
      (opts.blurShape && opts.blurShape !== 'off' && (Number(opts.blurDegree) || 0) > 0)
    );
    const fullReplayDyn = fadeIn > 0 || fadeOut > 0 || startEndDyn;
    // Todos los trazos se pintan en un lienzo temporal (búfer de trazo) y se componen
    // sobre la capa con la opacidad máxima del pincel, como ibisPaint: la opacidad
    // no se acumula por sellos superpuestos; el flujo controla la acumulación interna.
    const liveReplay = !smart && fullReplayDyn;
    const customBlend = (!isEraser && opts.blend && opts.blend !== 'source-over' && !layer.alphaLock) ? opts.blend : null;
    const tempCanvas = getStrokeBuffer(state.doc.width, state.doc.height);
    const drawCtx = tempCanvas.getContext('2d');
    void useSelection;
    drawCtx.save();
    drawCtx.globalCompositeOperation = 'source-over';
    drawCtx.globalAlpha = 1;
    drawCtx.imageSmoothingEnabled = opts.antialias !== false;
    drawCtx.imageSmoothingQuality = 'high';
    stroke = {
      pointerId: e.pointerId, layer, opts, isEraser, tempCanvas, drawCtx, tempCanvasCtx: drawCtx,
      color: isEraser ? '#000000' : state.color,
      beforeFull: lazyBefore ? null : snapshotCanvas(layer.canvas),
      lazyBefore,
      smooth: { x: pt.x, y: pt.y },
      lastDrawn: null, accum: 0,
      lastInput: { x: pt.x, y: pt.y, t: performance.now() },
      pending: [], lastQueued: { x: pt.x, y: pt.y, t: performance.now() },
      lastTilt: { x: pt.tiltX || 0, y: pt.tiltY || 0, twist: pt.twist || 0 },
      dotTilt: null, mixColor: pt ? (isEraser ? '#000000' : state.color) : '#000000',
      points: [],
      smartShape: smart, fadeIn, fadeOut, fadeShape: state.fadeShape || 'linear', customDyn: dynCustom, fullReplayDyn, liveReplay,
      seed: Math.random() * 10000, stampCount: 0, speed: 0, blend: customBlend, dotAngle: null, compositeAlpha: clamp(opts.opacity == null ? 1 : opts.opacity, 0.01, 1),
      rev: 0, sumP: 0, sumSp: 0, nPts: 0,
      fullBbox: symmetry || smart || fadeOn || dynCustom || !!state.freeCanvasOn,
      bbox: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
      spacing: Math.max(0.5, opts.size * clamp((opts.spacing == null ? 10 : opts.spacing) / 100, 0.01, 1)),
      lastPressure: eventPressure(e, opts), pressureSmooth: null
    };
    stroke.pressureSmooth = stroke.lastPressure;
    addStrokePoint(pt, stroke.lastPressure, true);
    stroke.compositeAlpha = strokeCompositeAlpha(stroke);
    activePointerId = e.pointerId;
    hapticTick(8);
    el.overlay.style.pointerEvents = 'none';
    if (!lazyBefore) renderComposite();
  }

  // Curvas de respuesta por pincel (5 puntos equiespaciados, salida 0..1).
  // Sin curva (null) el comportamiento es lineal como antes.
  function evalBrushCurve(pts, x) {
    const u = clamp(x, 0, 1);
    if (!Array.isArray(pts) || pts.length < 2) return u;
    const f = u * (pts.length - 1); const i = Math.floor(f); const t = f - i;
    const a = clamp(Number(pts[i]) || 0, 0, 1), b = clamp(Number(pts[Math.min(pts.length - 1, i + 1)]) || 0, 0, 1);
    return a + (b - a) * t;
  }

  function shadeHexColor(hex, factor) {
    const [r, g, b] = hexToRgb(hex || '#000000');
    const f = clamp(factor, 0, 1);
    return rgbToHex(Math.round(r * f), Math.round(g * f), Math.round(b * f));
  }

  // Velocidad normalizada en píxeles de pantalla por segundo (independiente de la
  // resolución del documento y del zoom, como en ibisPaint): un gesto rápido del dedo
  // o lápiz produce siempre la misma respuesta sensible de las dinámicas de velocidad.
  function speedViewScale() {
    try { return Math.max(0.02, (stageScale() || 1) * Math.max(0.05, viewZoom || 1)); } catch (e) { return 1; }
  }
  function speedNorm() { return 1400; }
  function speedNormK(spdDocPerSec) {
    const v = Number(spdDocPerSec) || 0;
    if (v <= 0) return 0;
    return clamp((v * speedViewScale()) / 1400, 0, 1);
  }

  // Opacidad efectiva del trazo completo (máximo del pincel, como ibisPaint):
  // opacidad base × factor de agua × opacidad media por presión × dinámica de velocidad.
  // El flujo y las variaciones locales (desvanecido, jitter) se acumulan dentro del búfer.
  function strokeCompositeAlpha(s) {
    if (!s) return 1;
    const o = s.opts || {};
    let a = clamp(o.opacity == null ? 1 : o.opacity, 0.01, 1);
    if (!s.isEraser && o.brushType === 'water') {
      const wet = clamp((o.wetness == null ? 30 : o.wetness) / 100, 0, 1), mix = clamp((o.colorMix == null ? 30 : o.colorMix) / 100, 0, 1);
      a *= (1 - wet * 0.35) * (1 - mix * 0.15);
    } else if (!s.isEraser && o.brushType === 'color') {
      const mix = clamp((o.colorMix == null ? 30 : o.colorMix) / 100, 0, 1);
      a *= (1 - mix * 0.12);
    }
    const avgP = s.nPts ? s.sumP / s.nPts : clamp(s.lastPressure == null ? 0.78 : s.lastPressure, 0, 1);
    if (o.pressure) {
      const pMinOp = clamp((o.pressureOpacityMin == null ? 100 : o.pressureOpacityMin) / 100, 0.02, 1);
      const pCurve = o.pressureOpacityCurve ? evalBrushCurve(o.pressureOpacityCurve, avgP) : avgP;
      a *= pMinOp + (1 - pMinOp) * pCurve;
    }
    const oSp = Number(o.opacityToSpeed) || 0;
    if (oSp !== 0) {
      const kAvg = s.nPts ? s.sumSp / s.nPts : speedNormK(s.speed || 0);
      const kCurve = o.speedOpacityCurve ? evalBrushCurve(o.speedOpacityCurve, kAvg) : kAvg;
      // −: se aclara al acelerar · +: se intensifica al acelerar (los trazos lentos quedan más suaves)
      a *= oSp > 0 ? (1 - (oSp / 100) * 0.75 * (1 - kCurve)) : (1 - ((-oSp) / 100) * 0.9 * kCurve);
    }
    return clamp(a, 0.005, 1);
  }

  function drawStrokeDot(x, y, pressure, fade = 1, sizeScale = 1, blurFade = 0) {
    const s = stroke;
    if (!s) return;
    const o = s.opts;
    const minP = clamp((o.pressureMin == null ? 20 : o.pressureMin) / 100, 0.04, 1);
    const pRaw = clamp(pressure, 0, 1);
    const pCurve = o.pressureSizeCurve ? evalBrushCurve(o.pressureSizeCurve, pRaw) : pRaw;
    const pFactor = (o.pressure && !o.fixedThickness) ? (minP + (1 - minP) * pCurve) : 1;
    let radius = Math.max(0.35, (o.size / 2) * pFactor * fade * sizeScale);
    const flow = clamp((o.flow == null ? 100 : o.flow) / 100, 0.02, 1);
    const patternOp = clamp((o.patternOpacity == null ? 100 : o.patternOpacity) / 100, 0.05, 1);
    // La opacidad base del pincel se aplica al componer el trazo (strokeCompositeAlpha);
    // aquí solo va el flujo interno, el patrón y las variaciones locales.
    let opacity = clamp(fade, 0.001, 1) * flow * patternOp;
    const spd = s.dotSpeed != null ? s.dotSpeed : (s.speed || 0);
    const kSp = speedNormK(spd);
    if (kSp > 0.001) {
      const tSp = Number(o.thicknessToSpeed) || 0;
      const kSpC = o.speedThicknessCurve ? evalBrushCurve(o.speedThicknessCurve, kSp) : kSp;
      if (tSp >= 0) { if (tSp !== 0) radius *= clamp(1 + (tSp / 100) * kSpC * 0.85, 0.15, 2.2); }
      else radius *= clamp(1 - ((-tSp) / 100) * kSpC * 0.85, 0.15, 1);
    }
    // Tipo de pincel (estilo) y tipo ibisPaint (mono / agua / doble / color)
    const style = o.type || 'pluma', btype = o.brushType || 'mono';
    let shape = o.shape || 'round', texture = o.texture || 'none';
    let hardness = clamp(o.hardness == null ? 0.8 : o.hardness, 0, 1);
    if (style === 'aerografo') shape = 'air';
    else if (style === 'marcador' && shape === 'round') shape = 'square';
    if (style === 'vector') hardness = 1;
    if (btype === 'water') {
      const wet = clamp((o.wetness == null ? 30 : o.wetness) / 100, 0, 1);
      hardness = clamp(hardness * (1 - wet * 0.45) - 0.05, 0.02, 1);
      radius *= 1 + clamp((o.dragging || 0) / 100, 0, 1) * 0.14;
    }
    // Mezcla húmeda / Pincel de color: recoge el color existente bajo el pincel y lo arrastra
    if ((btype === 'water' || btype === 'color') && !s.isEraser && (Number(o.colorMix) || 0) > 0 && s.layer && s.layer.ctx) {
      if (!s.mixColor) s.mixColor = s.color;
      const wetK = btype === 'water' ? clamp((o.wetness == null ? 30 : o.wetness) / 100, 0, 1) : 0.4;
      const every = Math.max(2, Math.round(6 - wetK * 3));
      if (s.stampCount % every === 0) {
        try {
          // En lugar de leer la capa GPU con getImageData en cada sello (sincroniza
          // GPU->CPU y congela PowerVR), se toma una sola instantánea reducida por
          // trazo y se muestrea desde memoria. La capa no cambia durante el trazo.
          if (!s.mixSample) {
            const lcv = s.layer.canvas, lw = lcv.width, lh = lcv.height;
            const maxS = perf.low ? 256 : 512;
            const k = Math.min(1, maxS / Math.max(lw, lh));
            const sw = Math.max(1, Math.round(lw * k)), sh = Math.max(1, Math.round(lh * k));
            const scv = createCanvas(sw, sh);
            const sctx = scv.getContext('2d', { willReadFrequently: true });
            sctx.imageSmoothingEnabled = true;
            sctx.drawImage(lcv, 0, 0, sw, sh);
            s.mixSample = { data: sctx.getImageData(0, 0, sw, sh).data, w: sw, h: sh, sx: sw / lw, sy: sh / lh };
          }
          const smp = s.mixSample;
          const ix = Math.max(0, Math.min(smp.w - 1, Math.floor(x * smp.sx)));
          const iy = Math.max(0, Math.min(smp.h - 1, Math.floor(y * smp.sy)));
          const sd = smp.data, so = (iy * smp.w + ix) * 4;
          const mix = clamp((Number(o.colorMix) || 30) / 100, 0, 1);
          const pull = mix * (0.26 + wetK * 0.3);
          if (sd[so + 3] > 14) {
            const [mr, mg, mb] = hexToRgb(s.mixColor);
            s.mixColor = rgbToHex(Math.round(mr + (sd[so] - mr) * pull), Math.round(mg + (sd[so + 1] - mg) * pull), Math.round(mb + (sd[so + 2] - mb) * pull));
          } else {
            const [mr, mg, mb] = hexToRgb(s.mixColor), [br, bg, bb] = hexToRgb(s.color);
            s.mixColor = rgbToHex(Math.round(mr + (br - mr) * 0.16), Math.round(mg + (bg - mg) * 0.16), Math.round(mb + (bb - mb) * 0.16));
          }
        } catch (err) {}
      }
    } else if (btype === 'double') hardness = Math.max(hardness, 0.82);
    // Desenfoque por desvanecido, velocidad, presión y temblor
    const kSpB = speedNormK(spd);
    const dynBlur = ((Number(o.speedBlur) || 0) / 100) * kSpB * 0.55 + ((Number(o.pressureBlur) || 0) / 100) * (1 - clamp(pressure, 0, 1)) * 0.55;
    const rnd = (k) => { const v = Math.sin(s.seed + s.stampCount * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    const jb = ((Number(o.jitterBlur) || 0) / 100) * (rnd(11) - 0.5) * 1.2;
    const totalBlur = clamp((blurFade || 0) + dynBlur + jb, 0, 1.6);
    const effHardness = clamp(hardness - totalBlur * 0.85, 0.02, 1);
    let px = x, py = y;
    s.stampCount++;
    if ((o.scatter || 0) > 0) {
      const density = clamp((o.particleDensity == null ? 100 : o.particleDensity) / 100, 0, 1);
      if (density >= 1 || rnd(7) <= density) {
        const ang = rnd(1) * Math.PI * 2; const dev = clamp((o.particleDeviation || 0) / 100, -1, 1);
        const dist = rnd(2) * (o.size * 0.5) * (o.scatter / 100) * (1 + dev * (rnd(8) - 0.5) * 1.2);
        px += Math.cos(ang) * dist; py += Math.sin(ang) * dist;
        if ((o.particleSize || 0) > 0) radius = Math.max(0.35, (o.particleSize / 2) * (0.6 + rnd(9) * 0.8));
      }
    }
    if ((o.jitterPosition || 0) > 0) {
      px += (rnd(3) - 0.5) * 2 * (o.jitterPosition / 100) * Math.max(2, o.size * 0.35);
      py += (rnd(4) - 0.5) * 2 * (o.jitterPosition / 100) * Math.max(2, o.size * 0.35);
    }
    if ((o.jitterSize || 0) > 0) radius *= 1 + (rnd(5) - 0.5) * 2 * (o.jitterSize / 100) * 0.65;
    if ((o.jitterOpacity || 0) > 0) opacity *= clamp(1 + (rnd(6) - 0.5) * 2 * (o.jitterOpacity / 100) * 0.75, 0.05, 1);
    // Puntos: posiciones discretas según el grosor (parámetro «Dot» de ibisPaint)
    if ((Number(o.dot) || 0) > 0) {
      const ds = Math.max(1, (radius || 1) * (0.35 + (Number(o.dot) / 100) * 1.15));
      px = Math.round(px / ds) * ds; py = Math.round(py / ds) * ds;
    }
    // Ángulo: inicial, siguiendo la dirección del trazo y temblor de ángulo
    let angle = s.dotAngle != null ? s.dotAngle : (o.angle || 0);
    if ((o.jitterAngle || 0) > 0) angle += (rnd(10) - 0.5) * 2 * (o.jitterAngle / 100) * 90;
    const roundness = o.roundness == null ? 70 : o.roundness;
    // Inclinación del lápiz (tiltX/tiltY): ensancha y orienta el sello como un lápiz tumbado
    const tiltSrc = s.dotTilt || s.lastTilt || { x: 0, y: 0 };
    const tx = o.tilt === false ? 0 : clamp(Number(tiltSrc.x) || 0, -1, 1);
    const ty = o.tilt === false ? 0 : clamp(Number(tiltSrc.y) || 0, -1, 1);
    const tmRaw = Math.min(1, Math.hypot(tx, ty));
    const tm = (tmRaw > 0.04 && o.tiltCurve) ? evalBrushCurve(o.tiltCurve, tmRaw) : tmRaw;
    const tStrength = clamp((o.tiltStrength == null ? 60 : o.tiltStrength) / 100, 0, 1.4);
    let stampRot = 0, stampSx = 1, stampSy = 1;
    if (tm > 0.04 && tStrength > 0) {
      radius *= 1 + tm * tStrength * 0.55;
      stampRot = Math.atan2(ty, tx);
      stampSx = 1 + tm * tStrength * 0.95;
      stampSy = Math.max(0.28, 1 - tm * tStrength * 0.38);
    }
    const xform = (stampRot || stampSx !== 1 || stampSy !== 1) ? { rot: stampRot, sx: stampSx, sy: stampSy } : null;
    let baseColor = ((btype === 'water' || btype === 'color') && !s.isEraser && s.mixColor) ? s.mixColor : s.color;
    // Temblor de color: variación aleatoria de tono/brillo por sello
    const jHue = Number(o.jitterHue) || 0, jBri = Number(o.jitterBrightness) || 0;
    if (!s.isEraser && (jHue > 0 || jBri > 0)) {
      const [pr, pg, pb] = hexToRgb(baseColor);
      const [ph, ps, pl] = rgbToHsl(pr, pg, pb);
      const nh = (ph + (rnd(12) - 0.5) * 2 * (jHue / 100) * 0.25 + 1) % 1;
      const nl = clamp(pl + (rnd(13) - 0.5) * 2 * (jBri / 100) * 0.25, 0.02, 0.98);
      const rgb = hslToRgb(nh, ps, nl);
      baseColor = rgbToHex(rgb[0], rgb[1], rgb[2]);
    }
    const patInfo = (o.patternData && (texture === 'custom' || texture === 'pattern'))
      ? { data: o.patternData, mode: o.patternMode || 'mono', base: o.patternBase || '#ffffff', scale: o.patternScale == null ? 100 : o.patternScale, angle: (Number(o.patternAngle) || 0) + ((o.patternRotate || o.followRotation) ? (angle - (o.angle || 0)) : 0) }
      : null;
    const texCfg = (texture && texture !== 'none' && texture !== 'custom') ? { invert: !!o.textureInvert, scale: o.textureScale, angle: o.textureAngle, opacity: o.textureOpacity, lowerLimit: o.textureLowerLimit } : null;
    const prevOp = s.drawCtx.globalCompositeOperation;
    if (o.addOpacity && !s.isEraser) s.drawCtx.globalCompositeOperation = 'lighter';
    // Tipo Doble: sombra/contorno desplazado detrás del sello principal
    if (btype === 'double' && !s.isEraser) {
      const shScale = 1 + clamp((o.shadowSize == null ? 40 : o.shadowSize) / 100, 0, 2);
      const shDist = ((o.shadowDistance == null ? 20 : o.shadowDistance) / 100) * o.size;
      const shAng = ((o.shadowAngle == null ? 45 : o.shadowAngle) * Math.PI) / 180;
      const shColor = (o.selectShadowColor && /^#[0-9a-f]{6}$/i.test(o.shadowColor || '')) ? o.shadowColor : shadeHexColor(baseColor, 0.38);
      const shStamp = getStamp(shColor, effHardness, shape, texture, angle, roundness, patInfo, texCfg, radius * shScale);
      drawSymmetricStamp(s.drawCtx, px + Math.cos(shAng) * shDist, py + Math.sin(shAng) * shDist, radius * shScale, shStamp, opacity * 0.96, xform);
    }
    const stamp = getStamp(baseColor, effHardness, shape, texture, angle, roundness, patInfo, texCfg, radius);
    drawSymmetricStamp(s.drawCtx, px, py, radius, stamp, opacity, xform);
    if (o.addOpacity && !s.isEraser) s.drawCtx.globalCompositeOperation = prevOp || 'source-over';
    const pad = radius * (btype === 'double' ? 1.6 : 1) + 2;
    const _symMode = state.ruler && state.ruler.mode ? state.ruler.mode : 'none';
    const _W = state.doc.width, _H = state.doc.height;
    const _rl = state.ruler || {};
    const _cx = _W / 2 + ((Number(_rl.offsetX) || 0) / 100) * (_W / 2);
    const _cy = _H / 2 + ((Number(_rl.offsetY) || 0) / 100) * (_H / 2);
    const _mx = 2 * _cx - px, _my = 2 * _cy - py;
    const _symPts = [[px, py]];
    if (_symMode === 'mirror-x' || _symMode === 'mirror-xy' || _symMode === 'multiaxis') _symPts.push([_mx, py]);
    if (_symMode === 'mirror-y' || _symMode === 'mirror-xy' || _symMode === 'multiaxis') _symPts.push([px, _my]);
    if (_symMode === 'mirror-xy' || _symMode === 'multiaxis') _symPts.push([_mx, _my]);
    for (const [qx, qy] of _symPts) {
      s.bbox.minX = Math.min(s.bbox.minX, qx - pad);
      s.bbox.minY = Math.min(s.bbox.minY, qy - pad);
      s.bbox.maxX = Math.max(s.bbox.maxX, qx + pad);
      s.bbox.maxY = Math.max(s.bbox.maxY, qy + pad);
      if (s.drawCtx === s.tempCanvasCtx) {
        const ad = s.adaptiveDirty || (s.adaptiveDirty = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
        const ap = pad + 4;
        ad.minX = Math.min(ad.minX, qx - ap); ad.minY = Math.min(ad.minY, qy - ap);
        ad.maxX = Math.max(ad.maxX, qx + ap); ad.maxY = Math.max(ad.maxY, qy + ap);
      }
    }
  }

  function addStrokePoint(target, pressure, first = false, timestamp) {
    const s = stroke;
    if (!s) return;
    if (!first) hapticTick(4);
    if (state.ruler.mode === 'line') {
      const cx = state.doc.width / 2 + ((Number(state.ruler.offsetX) || 0) / 100) * (state.doc.width / 2);
      const cy = state.doc.height / 2 + ((Number(state.ruler.offsetY) || 0) / 100) * (state.doc.height / 2);
      const ang = ((state.ruler.angle || 0) * Math.PI) / 180;
      const dx = target.x - cx, dy = target.y - cy;
      const t = dx * Math.cos(ang) + dy * Math.sin(ang);
      target = { x: cx + t * Math.cos(ang), y: cy + t * Math.sin(ang) };
    }
    const now = (typeof timestamp === 'number' && isFinite(timestamp)) ? timestamp : performance.now();
    let sx, sy;
    if (first || !s.lastDrawn) {
      sx = target.x; sy = target.y;
    } else {
      const dt0 = Math.max(1, now - s.lastInput.t);
      const sp = Math.hypot(target.x - s.lastInput.x, target.y - s.lastInput.y) / dt0 * 1000; // px/s
      s.speed = s.speed * 0.5 + sp * 0.5;
      // Estabilizador nuevo (Constante / Trazos rápidos) vs. estabilizador anterior (un solo nivel)
      let stabVal;
      if (state.usePrevStab === true) stabVal = s.opts.stabilizer == null ? 30 : +s.opts.stabilizer;
      else {
        const cVal = clamp(state.stabConstant == null ? 10 : +state.stabConstant, 0, 100);
        const fVal = clamp(state.stabFast == null ? 30 : +state.stabFast, 0, 100);
        const kFast = clamp((sp * speedViewScale()) / (1400 * 0.55), 0, 1);
        stabVal = cVal + (fVal - cVal) * kFast;
      }
      const stab = clamp(stabVal / 100, 0, 1);
      let strength = stab * 0.94;
      if (state.stabMode === 'fast') {
        const speedFactor = clamp(sp / 55, 0, 1);
        strength *= (1 - 0.68 * speedFactor);
      } else if (state.stabMode === 'later') {
        strength = Math.min(0.985, strength * 1.12);
      }
      const factor = strength <= 0.001 ? 1 : Math.max(0.06, 1 - strength);
      sx = s.smooth.x + (target.x - s.smooth.x) * factor;
      sy = s.smooth.y + (target.y - s.smooth.y) * factor;
    }
    if (first) s.speed = 0;
    s.lastInput = { x: target.x, y: target.y, t: now };
    s.smooth.x = sx; s.smooth.y = sy;
    // Suavizado de presión para reducir saltos del lápiz sin retrasar el trazo
    let pUse = clamp(pressure == null ? 0.78 : pressure, 0.02, 1);
    if (first || s.pressureSmooth == null) s.pressureSmooth = pUse;
    else s.pressureSmooth = s.pressureSmooth * 0.55 + pUse * 0.45;
    pUse = clamp(s.pressureSmooth, 0.02, 1);
    pressure = pUse;
    s.lastPressure = pressure;
    const ptTilt = { x: target.tiltX || 0, y: target.tiltY || 0, twist: target.twist || 0 };
    s.lastTilt = ptTilt;
    s.points.push({ x: sx, y: sy, pressure, speed: s.speed || 0, t: now, tiltX: ptTilt.x, tiltY: ptTilt.y });
    if (s.points.length > 6000) {
      s.points.splice(0, 1000);
      s.sumP = 0; s.sumSp = 0; s.nPts = 0;
      for (let i = 0; i < s.points.length; i++) { const q = s.points[i]; s.sumP += clamp(q.pressure == null ? 0.78 : q.pressure, 0, 1); s.sumSp += speedNormK(q.speed || 0); s.nPts++; }
    } else {
      s.sumP += clamp(pressure == null ? 0.78 : pressure, 0, 1);
      s.sumSp += speedNormK(s.speed || 0);
      s.nPts++;
    }
    s.rev = (s.rev || 0) + 1;
    s.compositeAlpha = strokeCompositeAlpha(s);
    if (s.liveReplay) {
      // El replay completo se reconstruye una sola vez por frame (no por cada evento)
      s.needsReplay = true;
      s.lastDrawn = { x: sx, y: sy };
      return;
    }
    if (!s.lastDrawn) {
      drawStrokeDot(sx, sy, pressure);
      s.lastDrawn = { x: sx, y: sy };
      return;
    }
    const dx = sx - s.lastDrawn.x, dy = sy - s.lastDrawn.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;
    const spacing = s.spacing;
    let d = spacing - s.accum;
    if (d <= 0) d = spacing;
    if (d <= dist) {
      let lastD = d;
      while (lastD <= dist) {
        const u = lastD / dist;
        drawStrokeDot(s.lastDrawn.x + dx * u, s.lastDrawn.y + dy * u, pressure);
        lastD += spacing;
      }
      s.accum = dist - (lastD - spacing);
    } else {
      s.accum += dist;
    }
    s.lastDrawn = { x: sx, y: sy };
  }

  function rdpSimplify(points, eps) {
    if (!points || points.length < 3) return points ? points.slice() : [];
    const first = points[0], last = points[points.length - 1];
    const dx = last.x - first.x, dy = last.y - first.y;
    const len = Math.hypot(dx, dy) || 1;
    let maxDist = -1, idx = -1;
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      const d = Math.abs(dy * (p.x - first.x) - dx * (p.y - first.y)) / len;
      if (d > maxDist) { maxDist = d; idx = i; }
    }
    if (maxDist > eps) {
      const left = rdpSimplify(points.slice(0, idx + 1), eps);
      const right = rdpSimplify(points.slice(idx), eps);
      return left.slice(0, -1).concat(right);
    }
    return [first, last];
  }

  // Forma inteligente: reconoce líneas, círculos/arcos, óvalos y polígonos de
  // cualquier número de lados. No exige cerrar el trazo: si el gesto rodea un
  // centro (aunque falte un lado) se cierra solo; si no, se conserva abierto.
  function buildSmartShapePath(points) {
    if (!points || points.length < 5) return null;
    const cfg = state.smartShapeSettings || { tolerance: 0.035, shapeMode: 'auto' };
    const modePref = cfg.shapeMode || 'auto';
    const tol = clamp(Number(cfg.tolerance) || 0.035, 0.005, 0.2);
    // Limpiar puntos duplicados consecutivos
    const pts = [];
    for (const p of points) {
      const q = pts[pts.length - 1];
      if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 0.35) pts.push({ x: p.x, y: p.y, pressure: p.pressure == null ? 1 : p.pressure });
    }
    if (pts.length < 5) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
    const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
    const diag = Math.hypot(w, h);
    if (diag < 12) return null;
    const first = pts[0], last = pts[pts.length - 1];
    const gap = Math.hypot(first.x - last.x, first.y - last.y);
    // Un trazo casi cerrado (o que rodea un centro) se considera forma cerrada
    const closedLike = gap < diag * Math.max(0.38, tol * 6);
    const outPts = (arr) => arr.map((p) => ({ x: p.x, y: p.y, pressure: p.pressure == null ? 1 : p.pressure }));

    // 1) Línea recta (abierta): poca desviación respecto a la cuerda
    if (!closedLike) {
      const dx = last.x - first.x, dy = last.y - first.y;
      const len = Math.hypot(dx, dy) || 1;
      let maxDev = 0;
      for (const p of pts) maxDev = Math.max(maxDev, Math.abs(dy * (p.x - first.x) - dx * (p.y - first.y)) / len);
      if (maxDev < diag * Math.max(0.05, tol * 1.5)) return outPts([first, last]);
    }

    // 2) Círculo / arco: ajuste algebraico de Kasa (funciona también con trazos abiertos)
    const n = pts.length;
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sz = 0, sxz = 0, syz = 0;
    for (const p of pts) {
      const z = p.x * p.x + p.y * p.y;
      sx += p.x; sy += p.y; sxx += p.x * p.x; syy += p.y * p.y; sxy += p.x * p.y;
      sz += z; sxz += p.x * z; syz += p.y * z;
    }
    // Resolver [sxx sxy sx; sxy syy sy; sx sy n] * [A B C]^T = [sxz syz sz]^T
    const det3 = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    const mat = [sxx, sxy, sx, sxy, syy, sy, sx, sy, n];
    const D = det3(mat);
    let circ = null;
    if (Math.abs(D) > 1e-6) {
      const A = det3([sxz, sxy, sx, syz, syy, sy, sz, sy, n]) / D;
      const B = det3([sxx, sxz, sx, sxy, syz, sy, sx, sz, n]) / D;
      const C = det3([sxx, sxy, sxz, sxy, syy, syz, sx, sy, sz]) / D;
      const ccx = A / 2, ccy = B / 2, r2 = C + ccx * ccx + ccy * ccy;
      if (r2 > 0 && isFinite(r2)) {
        const r = Math.sqrt(r2);
        let err = 0, sweep = 0, prevA = null, a0 = null;
        for (const p of pts) {
          const d = Math.hypot(p.x - ccx, p.y - ccy);
          err += (d - r) * (d - r);
          const a = Math.atan2(p.y - ccy, p.x - ccx);
          if (prevA != null) { let da = a - prevA; if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2; sweep += da; }
          else a0 = a;
          prevA = a;
        }
        circ = { cx: ccx, cy: ccy, r, rms: Math.sqrt(err / n), coverage: Math.abs(sweep) * 180 / Math.PI, sweep, a0 };
      }
    }
    if (circ && circ.r > diag * 0.17 && circ.r < diag * 1.2) {
      const goodRms = circ.rms / circ.r < Math.max(0.075, tol * 2.1);
      const rounded = Math.abs(circ.coverage - 360) < 55 || circ.coverage > 300;
      if (goodRms && (modePref === 'circle' || rounded || (closedLike && circ.coverage > 210))) {
        const steps = Math.max(40, Math.min(180, Math.round(circ.r * 1.1)));
        const out = [];
        for (let i = 0; i <= steps; i++) { const a = circ.a0 + (i / steps) * Math.PI * 2 * (circ.sweep < 0 ? -1 : 1); out.push({ x: circ.cx + circ.r * Math.cos(a), y: circ.cy + circ.r * Math.sin(a), pressure: 1 }); }
        return out;
      }
      // Arco abierto suave: se conserva la curvatura sin cerrar la forma
      if (goodRms && modePref !== 'rect' && circ.coverage > 22 && circ.coverage <= 300) {
        const steps = Math.max(12, Math.min(140, Math.round(circ.r * circ.coverage / 360)));
        const out = [];
        for (let i = 0; i <= steps; i++) { const a = circ.a0 + (i / steps) * circ.sweep; out.push({ x: circ.cx + circ.r * Math.cos(a), y: circ.cy + circ.r * Math.sin(a), pressure: 1 }); }
        return out;
      }
    }

    if (modePref === 'rect') {
      return outPts([{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }, { x: minX, y: minY }]);
    }

    // 3) Polígono / polilínea: simplificar primero para detectar esquinas reales
    // (cualquier forma, no solo polígonos regulares) antes de probar el óvalo.
    let eps = Math.max(1.4, diag * clamp(tol * 0.72, 0.012, 0.05));
    let simp = rdpSimplify(pts, eps);
    for (let tries = 0; tries < 4 && simp.length > 12; tries++) { eps *= 1.35; simp = rdpSimplify(pts, eps); }
    let corners = simp.slice();
    if (corners.length > 2 && Math.hypot(corners[0].x - corners[corners.length - 1].x, corners[0].y - corners[corners.length - 1].y) < Math.max(eps * 2, diag * 0.1)) corners.pop();
    // ¿Cerrar un polígono abierto es geométricamente válido (sin cruzar aristas)?
    const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const segCut = (a, b, c, d) => {
      const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
      return (o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0);
    };
    const simplePoly = (arr) => {
      const n = arr.length; if (n < 3) return false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        if (j === i || j === (i + 1) % n || i === (j + 1) % n) continue;
        if (segCut(arr[i], arr[(i + 1) % n], arr[j], arr[(j + 1) % n])) return false;
      }
      return true;
    };
    // Polígono de 3 a 8 esquinas reales (rectángulos, triángulos, trapecios, formas libres)
    if (corners.length >= 3 && corners.length <= 8) {
      const simple = simplePoly(corners);
      let wraps = closedLike && simple;
      if (!wraps && simple) {
        // Un trazo abierto que forma un polígono simple (p. ej. 3 lados de un triángulo)
        // se cierra automáticamente; un zigzag abierto no es un polígono simple y se respeta.
        let pathLen = 0; for (let i = 1; i < corners.length; i++) pathLen += Math.hypot(corners[i].x - corners[i - 1].x, corners[i].y - corners[i - 1].y);
        const closeLen = Math.hypot(corners[0].x - corners[corners.length - 1].x, corners[0].y - corners[corners.length - 1].y);
        wraps = corners.length >= 3 && closeLen < diag * 0.85 && closeLen <= pathLen * 0.85;
      }
      // Rectángulo alineado a los ejes: se ajusta al cuadro delimitador
      if (wraps) {
        let axisOk = 0, edges = 0;
        for (let i = 0; i < corners.length; i++) {
          const a = corners[i], b = corners[(i + 1) % corners.length];
          const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
          if (dx + dy > diag * 0.18) { edges++; if (Math.min(dx, dy) < Math.max(dx, dy) * 0.14) axisOk++; }
        }
        if (edges >= 3 && axisOk === edges) return outPts([{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }, { x: minX, y: minY }]);
        return outPts(corners.concat([{ x: corners[0].x, y: corners[0].y, pressure: corners[0].pressure }]));
      }
      if (!closedLike) return outPts(corners); // polilínea abierta con esquinas reales
    }

    // 4) Óvalo / elipse (cerrado o casi cerrado, sin esquinas de polígono)
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const rx = Math.max(1, w / 2), ry = Math.max(1, h / 2);
    const aspect = Math.abs(rx - ry) / Math.max(rx, ry);
    if (closedLike || modePref === 'ellipse') {
      let sum = 0; const radii = [];
      for (const p of pts) { const r = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry); radii.push(r); sum += r; }
      const avg = sum / radii.length || 1;
      let variance = 0; for (const r of radii) variance += (r - avg) * (r - avg);
      const cov = Math.sqrt(variance / radii.length) / avg;
      if (modePref === 'ellipse' || cov < Math.max(0.19, tol * 4.2)) {
        const crx = aspect < 0.11 ? (rx + ry) / 2 : rx;
        const cry = aspect < 0.11 ? (rx + ry) / 2 : ry;
        const steps = Math.max(40, Math.min(180, Math.round((crx + cry) * 0.9)));
        const out = [];
        for (let i = 0; i <= steps; i++) { const a = -Math.PI / 2 + (i / steps) * Math.PI * 2; out.push({ x: cx + crx * Math.cos(a), y: cy + cry * Math.sin(a), pressure: 1 }); }
        return out;
      }
    }
    if (corners.length >= 3) {
      if (closedLike) return outPts(corners.concat([{ x: corners[0].x, y: corners[0].y, pressure: corners[0].pressure }]));
      return outPts(corners);
    }
    // Curva libre suavizada (sin imponer una forma cerrada)
    return simp.length >= 2 ? outPts(simp) : null;
  }

  function replayStroke(s) {
    let pts = s.points.slice();
    if (s.smartShape) {
      const shaped = buildSmartShapePath(pts);
      if (shaped && shaped.length > 1) pts = shaped;
    }
    if (pts.length < 2) return;
    const segLens = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      segLens.push(l); total += l;
    }
    if (total <= 0) return;
    const spacing = Math.max(0.9, s.spacing);
    const fadeIn = s.fadeIn || 0, fadeOut = s.fadeOut || 0;
    const o = s.opts || {};
    const sizeStart = (o.sizeStart == null ? 100 : o.sizeStart) / 100, sizeEnd = (o.sizeEnd == null ? 100 : o.sizeEnd) / 100;
    const opStart = (o.opacityStart == null ? 100 : o.opacityStart) / 100, opEnd = (o.opacityEnd == null ? 100 : o.opacityEnd) / 100;
    const startDur = clamp((o.startDuration || 0) / 100, 0.001, 0.95);
    const shapeFade = (f) => {
      if (s.fadeShape === 'suave') return f * f * (3 - 2 * f);
      if (s.fadeShape === 'curva') return Math.pow(f, 2.2);
      return f;
    };
    const fadeAt = (t) => {
      let f = 1;
      if (fadeIn > 0) f *= shapeFade(clamp(t / Math.max(1, fadeIn * (total / Math.max(1, total))), 0.06, 1));
      if (fadeOut > 0) f *= shapeFade(clamp((total - t) / Math.max(1, fadeOut), 0.06, 1));
      return f;
    };
    const dynAt = (t) => {
      const p = total > 0 ? clamp(t / total, 0, 1) : 0;
      let sz = 1, op = 1;
      if ((o.startDuration || 0) > 0) {
        const k = clamp(p / startDur, 0, 1);
        sz *= sizeStart + (1 - sizeStart) * k;
        op *= opStart + (1 - opStart) * k;
      } else if (sizeStart !== 1 || opStart !== 1) {
        sz *= sizeStart; op *= opStart;
      }
      if (sizeEnd !== 1 || opEnd !== 1) {
        const k = clamp(p, 0, 1);
        sz *= 1 + (sizeEnd - 1) * k;
        op *= 1 + (opEnd - 1) * k;
      }
      return { sz, op };
    };
    const sampleAt = (t) => {
      let acc = 0;
      for (let i = 0; i < segLens.length; i++) {
        if (t <= acc + segLens[i] || i === segLens.length - 1) {
          const u = segLens[i] > 0 ? clamp((t - acc) / segLens[i], 0, 1) : 0;
          const a = pts[i], b = pts[i + 1];
          let spdA = a.speed, spdB = b.speed;
          if ((spdA == null || spdB == null)) {
            const ta = a.t || 0, tb = b.t || 0, dt = Math.max(1, tb - ta);
            const spp = segLens[i] / dt * 1000;
            if (spdA == null) spdA = spp; if (spdB == null) spdB = spp;
          }
          return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, pressure: (a.pressure || 1) + ((b.pressure || 1) - (a.pressure || 1)) * u, speed: spdA + (spdB - spdA) * u,
            tiltX: (a.tiltX || 0) + ((b.tiltX || 0) - (a.tiltX || 0)) * u, tiltY: (a.tiltY || 0) + ((b.tiltY || 0) - (a.tiltY || 0)) * u };
        }
        acc += segLens[i];
      }
      return pts[pts.length - 1];
    };
    // Desenfoque por desvanecido (inicio / medio / fin) y ángulo según la dirección del trazo
    const blurOn = o.blurShape && o.blurShape !== 'off' && (o.blurDegree || 0) > 0;
    const blurAt = (t) => {
      if (!blurOn) return 0;
      const pr = total > 0 ? clamp(t / total, 0, 1) : 0;
      const bd = clamp((o.blurDegree || 0) / 100, 0, 1);
      const bStart = clamp((o.blurStart || 0) / 100, 0, 1) * Math.max(0, 1 - pr * 2);
      const bEnd = clamp((o.blurEnd || 0) / 100, 0, 1) * Math.max(0, (pr - 0.5) * 2);
      const bMid = clamp((o.blurMiddle || 0) / 100, 0, 1) * Math.sin(Math.PI * pr);
      let b = clamp(bStart + bEnd + bMid, 0, 1) * bd;
      if (o.blurShape === 'round') b = Math.pow(b, 0.72);
      return b;
    };
    const angleAt = (t) => {
      if (!o.followRotation) return null;
      const a = sampleAt(Math.max(0, t - 2)), b = sampleAt(Math.min(total, t + 2));
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.hypot(dx, dy) < 0.001) return o.angle || 0;
      return Math.atan2(dy, dx) * 180 / Math.PI + (o.angle || 0) + 90;
    };
    const jsp = clamp((o.jitterSpacing || 0) / 100, 0, 0.9);
    let stepIdx = 0;
    for (let d = 0; d <= total;) {
      const p = sampleAt(d);
      const dn = dynAt(d);
      s.dotSpeed = p.speed || 0;
      s.dotAngle = angleAt(d);
      s.dotTilt = { x: p.tiltX || 0, y: p.tiltY || 0, twist: 0 };
      drawStrokeDot(p.x, p.y, p.pressure, fadeAt(d) * dn.op, dn.sz, blurAt(d));
      stepIdx++;
      let step = spacing;
      if (jsp > 0) { const v = Math.sin(s.seed + stepIdx * 37.719 + 1.37) * 43758.5453; step *= 1 + ((v - Math.floor(v)) - 0.5) * 2 * jsp; }
      d += Math.max(0.6, step);
    }
    const lastP = pts[pts.length - 1];
    const dnEnd = dynAt(total);
    s.dotSpeed = lastP.speed != null ? lastP.speed : (s.speed || 0);
    s.dotAngle = angleAt(total);
    s.dotTilt = { x: lastP.tiltX || 0, y: lastP.tiltY || 0, twist: 0 };
    drawStrokeDot(lastP.x, lastP.y, lastP.pressure || 0.8, fadeAt(total) * dnEnd.op, dnEnd.sz, blurAt(total));
    s.dotSpeed = null; s.dotAngle = null; s.dotTilt = null;
    s.compositeAlpha = strokeCompositeAlpha(s);
  }

  // Reconstruye la previsualización en vivo de pinceles con dinámicas/desvanecido una vez por frame
  function syncLiveStrokeReplay(s) {
    if (!s || !s.liveReplay || !s.needsReplay) return;
    s.needsReplay = false;
    const lastP = s.points[s.points.length - 1];
    s.drawCtx.save(); s.drawCtx.globalAlpha = 1; s.drawCtx.globalCompositeOperation = 'source-over';
    s.drawCtx.clearRect(0, 0, state.doc.width, state.doc.height);
    s.stampCount = 0;
    if (s.points.length < 2) {
      const p = s.points[0];
      if (p) { s.dotTilt = { x: p.tiltX || 0, y: p.tiltY || 0, twist: 0 }; drawStrokeDot(p.x, p.y, p.pressure); s.dotTilt = null; }
    } else replayStroke(s);
    s.drawCtx.restore();
    s.rev = (s.rev || 0) + 1;
    s.adaptiveForceFull = true;
    s.lastDrawn = lastP ? { x: lastP.x, y: lastP.y } : s.lastDrawn;
  }

  function finishStroke() {
    const s = stroke;
    cancelStrokePump();
    if (s && s.pending && s.pending.length) flushStrokeQueue(s);
    stroke = null;
    if (!s) return;
    try { s.drawCtx.restore(); } catch (e) {}
    const needsReplay = !!s.smartShape || s.fadeIn > 0 || s.fadeOut > 0 || !!s.fullReplayDyn;
    if (needsReplay) {
      s.drawCtx.save();
      s.drawCtx.globalAlpha = 1;
      s.drawCtx.globalCompositeOperation = 'source-over';
      s.drawCtx.clearRect(0, 0, state.doc.width, state.doc.height);
      if (!s.tempCanvas) s.drawCtx.drawImage(s.beforeFull, 0, 0);
      s.drawCtx.restore();
      s.drawCtx.save();
      s.drawCtx.globalAlpha = 1;
      s.drawCtx.globalCompositeOperation = s.tempCanvas ? 'source-over' : (s.isEraser ? 'destination-out' : (s.layer.alphaLock ? 'source-atop' : (s.blend || 'source-over')));
      // drawStrokeDot usa la variable global `stroke`; se restaura temporalmente para que el replay no se pierda al soltar
      s.stampCount = 0;
      stroke = s;
      try { replayStroke(s); } finally { stroke = null; }
      s.drawCtx.restore();
      s.fullBbox = true;
    }
    const b = s.bbox;
    // Snapshot perezoso: en trazos rápidos la capa aún no se ha tocado, así que la
    // copia previa para deshacer se toma justo aquí y solo de la zona afectada.
    let lazyBeforeRegion = null, lazyBeforeFull = null, lazyRX = 0, lazyRY = 0, lazyRW = 0, lazyRH = 0;
    if (s.lazyBefore) {
      if (s.fullBbox) {
        lazyBeforeFull = copyCanvas(s.layer.canvas);
      } else if (isFinite(b.minX) && isFinite(b.maxX)) {
        lazyRX = clamp(Math.floor(b.minX), 0, state.doc.width); lazyRY = clamp(Math.floor(b.minY), 0, state.doc.height);
        lazyRW = clamp(Math.ceil(b.maxX), 0, state.doc.width) - lazyRX; lazyRH = clamp(Math.ceil(b.maxY), 0, state.doc.height) - lazyRY;
        if (lazyRW > 0 && lazyRH > 0) {
          const crop = copyCanvasRegion(s.layer.canvas, lazyRX, lazyRY, lazyRW, lazyRH);
          lazyBeforeRegion = crop.getContext('2d').getImageData(0, 0, lazyRW, lazyRH);
        }
      }
    }
    if (s.tempCanvas) {
      if (s.compositeAlpha == null) s.compositeAlpha = strokeCompositeAlpha(s);
      // Sin selección se compone directamente el búfer del trazo: evita crear y
      // copiar un lienzo completo del tamaño del documento (clave en 4K).
      let src = s.tempCanvas;
      if (state.selection) {
        const masked = createCanvas(state.doc.width, state.doc.height);
        const mctx = masked.getContext('2d');
        mctx.drawImage(s.tempCanvas, 0, 0);
        mctx.globalCompositeOperation = 'destination-in';
        mctx.drawImage(state.selection, 0, 0);
        src = masked;
      }
      s.layer.ctx.save();
      s.layer.ctx.globalCompositeOperation = s.isEraser ? 'destination-out' : (s.layer.alphaLock ? 'source-atop' : (s.blend || 'source-over'));
      s.layer.ctx.globalAlpha = clamp(s.compositeAlpha, 0.005, 1);
      let drewBBox = false;
      if (!s.fullBbox && !state.selection && isFinite(b.minX) && isFinite(b.maxX)) {
        const rx = clamp(Math.floor(b.minX), 0, state.doc.width), ry = clamp(Math.floor(b.minY), 0, state.doc.height);
        const rw = clamp(Math.ceil(b.maxX), 0, state.doc.width) - rx, rh = clamp(Math.ceil(b.maxY), 0, state.doc.height) - ry;
        if (rw > 0 && rh > 0) { s.layer.ctx.drawImage(src, rx, ry, rw, rh, rx, ry, rw, rh); drewBBox = true; }
      }
      if (!drewBBox) s.layer.ctx.drawImage(src, 0, 0);
      s.layer.ctx.restore();
    }
    if (s.lazyBefore) {
      if (s.fullBbox && lazyBeforeFull) pushPixelHistory(s.layer, lazyBeforeFull, 0, 0, state.doc.width, state.doc.height);
      else if (lazyBeforeRegion) pushPixelHistory(s.layer, null, lazyRX, lazyRY, lazyRW, lazyRH, lazyBeforeRegion);
    } else if (s.fullBbox) pushPixelHistory(s.layer, s.beforeFull, 0, 0, state.doc.width, state.doc.height);
    else if (isFinite(b.minX)) pushPixelHistory(s.layer, s.beforeFull, b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    // Free Canvas: replica la parte del trazo que sobresale del documento en el margen exterior
    try { if (typeof hooks.onStrokeFinished === 'function') hooks.onStrokeFinished(s); } catch (e) {}
    // Miniaturas en el siguiente frame para que soltar el trazo sea instantáneo.
    try { requestAnimationFrame(() => { try { updateLayerThumbsDebounced(true); } catch (e) {} }); } catch (e) { updateLayerThumbsDebounced(true); }
    pendingAdaptiveRect = s.fullBbox ? null : rectFromBBox(b, 4);
    renderComposite();
    markDirty();
  }

  // ---------------------------------------------------------------------------
  // Herramienta de forma, texto y difuminado
  // ---------------------------------------------------------------------------
  function shapeLineWidth() {
    return Math.max(1, Math.round(currentBrushOptions().size / 3));
  }

  function drawShapePath(ctx, draft) {
    if (draft.type === 'hexagon') draft = { ...draft, type: 'polygon', sides: 6 };
    if (draft.type === 'curve' || draft.type === 'vectorbezier') draft = { ...draft, type: 'bezier' };
    const t = draft.type;
    const s = draft.start || (draft.points && draft.points[0]) || draft.current || { x: 0, y: 0 };
    const e = draft.current || (draft.points && draft.points[draft.points.length - 1]) || s;
    const x = Math.min(s.x, e.x), y = Math.min(s.y, e.y);
    const w = Math.abs(e.x - s.x), h = Math.abs(e.y - s.y);
    const cx = x + w / 2, cy = y + h / 2;
    ctx.beginPath();
    if (t === 'line' || t === 'polyline') {
      if (t === 'polyline' && draft.points && draft.points.length > 1) {
        ctx.moveTo(draft.points[0].x, draft.points[0].y);
        for (let i = 1; i < draft.points.length; i++) ctx.lineTo(draft.points[i].x, draft.points[i].y);
        if (draft.current && !draft.multi) ctx.lineTo(draft.current.x, draft.current.y);
      } else {
        ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y);
      }
    } else if (t === 'bezier') {
      const pts = (draft.points || [s]).concat(draft.current && !draft.multi ? [draft.current] : []);
      if (pts.length < 2) return;
      const sh = state.shape || {};
      const hmode = draft.handleMode || sh.handleMode || 'smooth';
      const vmode = sh.vectorMode || 'full';
      const closed = !!draft.closed && pts.length > 2;
      ctx.moveTo(pts[0].x, pts[0].y);
      if (vmode === 'section') {
        // Sección transversal: une solo el primer y el último punto
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      } else if (hmode === 'angular' || pts.length === 2) {
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        if (closed) ctx.closePath();
      } else if (hmode === 'normal') {
        // Curva normal: cuadráticas por puntos medios (suavizado moderado)
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.quadraticCurveTo(pts[pts.length - 2].x, pts[pts.length - 2].y, last.x, last.y);
        if (closed) ctx.closePath();
      } else {
        // Curva Bézier cúbica suave (Catmull-Rom → Bézier) pasando por todos los anclajes
        const n = pts.length;
        const ptAt = (i) => closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
        const segs = closed ? n : n - 1;
        for (let i = 0; i < segs; i++) {
          const p0 = ptAt(i - 1), p1 = ptAt(i), p2 = ptAt(i + 1), p3 = ptAt(i + 2);
          const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
          const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
        }
        if (closed) ctx.closePath();
      }
    } else if (t === 'arrow') {
      const ang = Math.atan2(e.y - s.y, e.x - s.x);
      const dist = Math.hypot(e.x - s.x, e.y - s.y);
      const head = Math.min(28, Math.max(8, dist * 0.24));
      ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y);
      ctx.moveTo(e.x - head * Math.cos(ang - 0.52), e.y - head * Math.sin(ang - 0.52)); ctx.lineTo(e.x, e.y);
      ctx.lineTo(e.x - head * Math.cos(ang + 0.52), e.y - head * Math.sin(ang + 0.52));
    } else if (t === 'rect') {
      ctx.rect(x, y, w, h);
    } else if (t === 'roundedrect') {
      const rr = Math.min(Math.min(w, h) * 0.22, 30);
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, rr);
      else {
        ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
      }
    } else if (t === 'circle') {
      const r = Math.min(w, h) / 2;
      ctx.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2);
    } else if (t === 'ellipse') {
      ctx.ellipse(cx, cy, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2);
    } else if (t === 'polygon') {
      const n = clamp(Math.round(draft.sides || 6), 3, 24);
      const rx = Math.max(0.5, w / 2), ry = Math.max(0.5, h / 2);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const px = cx + rx * Math.cos(a), py = cy + ry * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (t === 'bubble') {
      const r = Math.min(w, h) * 0.24;
      const rad = Math.min(r, 24);
      const rr = Math.max(0, Math.min(rad, w / 2, h / 2));
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + w * 0.42, y + h);
      ctx.lineTo(x + w * 0.18, y + h + Math.max(10, h * 0.2));
      ctx.lineTo(x + w * 0.26, y + h);
      ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }
  }

  function isBezierDraft(d) { return !!(d && ['bezier', 'vectorbezier', 'curve'].includes(d.type)); }
  function sampleBezierPath(draft) {
    const sh = state.shape || {};
    const hmode = draft.handleMode || sh.handleMode || 'smooth';
    const vmode = sh.vectorMode || 'full';
    const basePts = draft.points ? draft.points.slice() : [];
    if (!basePts.length) { const s0 = draft.start || draft.current; if (s0) basePts.push(s0); }
    if (draft.current && !draft.multi) basePts.push(draft.current);
    if (basePts.length < 2) return { pts: [], closed: false };
    const closed = !!draft.closed && basePts.length > 2;
    const out = [];
    const push = (x, y) => { const last = out[out.length - 1]; if (!last || Math.hypot(x - last.x, y - last.y) > 0.01) out.push({ x, y }); };
    if (vmode === 'section') {
      const a = basePts[0], b = basePts[basePts.length - 1];
      for (let i = 0; i <= 28; i++) { const t = i / 28; push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); }
      return { pts: out, closed: false };
    }
    if (hmode === 'angular' || basePts.length === 2) {
      const n = basePts.length, segs = closed ? n : n - 1;
      for (let i = 0; i < segs; i++) {
        const a = basePts[i], b = basePts[(i + 1) % n];
        const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
        for (let k = 0; k < steps; k++) { const t = k / steps; push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); }
      }
      const last = closed ? basePts[0] : basePts[n - 1]; push(last.x, last.y);
      return { pts: out, closed };
    }
    if (hmode === 'normal') {
      let cur = basePts[0]; push(cur.x, cur.y);
      for (let i = 1; i < basePts.length - 1; i++) {
        const c = basePts[i], mid = { x: (basePts[i].x + basePts[i + 1].x) / 2, y: (basePts[i].y + basePts[i + 1].y) / 2 };
        for (let k = 1; k <= 12; k++) { const t = k / 12, mt = 1 - t; push(mt * mt * cur.x + 2 * mt * t * c.x + t * t * mid.x, mt * mt * cur.y + 2 * mt * t * c.y + t * t * mid.y); }
        cur = mid;
      }
      if (basePts.length > 2) {
        const c = basePts[basePts.length - 2], b = basePts[basePts.length - 1];
        for (let k = 1; k <= 12; k++) { const t = k / 12, mt = 1 - t; push(mt * mt * cur.x + 2 * mt * t * c.x + t * t * b.x, mt * mt * cur.y + 2 * mt * t * c.y + t * t * b.y); }
      }
      if (closed) push(basePts[0].x, basePts[0].y);
      return { pts: out, closed };
    }
    // Catmull-Rom cúbica pasando por todos los anclajes
    const n = basePts.length; const at = (i) => closed ? basePts[((i % n) + n) % n] : basePts[Math.max(0, Math.min(n - 1, i))];
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      const steps = 16;
      for (let k = (i === 0 ? 0 : 1); k <= steps; k++) {
        const t = k / steps, mt = 1 - t;
        const x = mt*mt*mt*p1.x + 3*mt*mt*t*c1x + 3*mt*t*t*c2x + t*t*t*p2.x;
        const y = mt*mt*mt*p1.y + 3*mt*mt*t*c1y + 3*mt*t*t*c2y + t*t*t*p2.y;
        push(x, y);
      }
    }
    if (closed) push(basePts[0].x, basePts[0].y);
    return { pts: out, closed };
  }
  // Trazo Bézier con punta afilada: los extremos se hacen más finos que el centro
  // (como la pluma vectorial de ibisPaint), proporcional al grosor del pincel.
  function drawBezierRibbon(ctx, draft, opts) {
    const sampled = sampleBezierPath(draft); const pts = sampled.pts;
    if (!pts.length) return;
    const baseW = Math.max(1, (opts && opts.width) || shapeLineWidth());
    const n = pts.length, closed = sampled.closed;
    if (n === 1) { ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, baseW * 0.35, 0, Math.PI * 2); ctx.fill(); return; }
    const left = [], right = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(n - 1, i + 1)];
      let tx = next.x - prev.x, ty = next.y - prev.y; const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
      const nx = -ty, ny = tx;
      const u = i / (n - 1);
      // Punta afilada en ambos extremos; el centro conserva el grosor del pincel.
      const taper = closed ? 1 : Math.max(0.035, Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.62));
      const hw = baseW * 0.5 * taper;
      left.push({ x: pts[i].x + nx * hw, y: pts[i].y + ny * hw });
      right.push({ x: pts[i].x - nx * hw, y: pts[i].y - ny * hw });
    }
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
    ctx.fill();
  }

  function drawVectorDraftOverlay(ctx, draft, scale) {
    if (!draft || !['bezier', 'vectorbezier', 'curve'].includes(draft.type)) return;
    const pts = (draft.points || []).slice();
    if (!pts.length) return;
    const u = 1 / Math.max(0.05, scale || 1);
    const sh = state.shape || {};
    const hmode = draft.handleMode || sh.handleMode || 'smooth';
    const r = 4.2 * u;
    const anchor = (p) => { const h = 4.5 * u; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1e88e5'; ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.rect(p.x - h, p.y - h, h * 2, h * 2); ctx.fill(); ctx.stroke(); };
    const handleDot = (x, y) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#1e88e5'; ctx.lineWidth = 1.4 * u; ctx.stroke(); };
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (pts.length > 1 && hmode !== 'angular') {
      ctx.strokeStyle = 'rgba(30,136,229,.75)'; ctx.lineWidth = 1.1 * u;
      if (hmode === 'smooth') {
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)], cur = pts[i], next = pts[Math.min(pts.length - 1, i + 1)];
          if (i > 0 && i < pts.length - 1) {
            const h1 = { x: cur.x - (next.x - prev.x) / 6, y: cur.y - (next.y - prev.y) / 6 };
            const h2 = { x: cur.x + (next.x - prev.x) / 6, y: cur.y + (next.y - prev.y) / 6 };
            ctx.beginPath(); ctx.moveTo(h1.x, h1.y); ctx.lineTo(h2.x, h2.y); ctx.stroke();
            handleDot(h1.x, h1.y); handleDot(h2.x, h2.y);
          }
        }
      } else if (hmode === 'normal') {
        for (let i = 1; i < pts.length - 1; i++) { handleDot(pts[i].x, pts[i].y); }
      }
    }
    // Línea guía punteada hasta el cursor y anclajes
    if (draft.multi && draft.current && pts.length) {
      const last = pts[pts.length - 1];
      if (Math.hypot(draft.current.x - last.x, draft.current.y - last.y) > 1) {
        ctx.setLineDash([4 * u, 4 * u]); ctx.strokeStyle = 'rgba(30,136,229,.72)'; ctx.lineWidth = 1.2 * u;
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(draft.current.x, draft.current.y); ctx.stroke(); ctx.setLineDash([]);
        handleDot(draft.current.x, draft.current.y);
      }
    }
    pts.forEach(anchor);
    if (pts.length > 1 && draft.closed) anchor(pts[0]);
    ctx.restore();
  }

  function commitShape(draft) {
    const layer = activeLayer();
    if (!layer) return;
    if (!layer.visible) { showToast('La capa activa está oculta.'); return; }
    if (layer.locked) { showToast('La capa está bloqueada.'); return; }
    const beforeFull = copyCanvas(layer.canvas);
    const ctx = layer.ctx;
    const isVec = ['bezier', 'vectorbezier', 'curve', 'polyline', 'polygon', 'bubble'].includes(draft.type);
    ctx.save();
    ctx.globalCompositeOperation = layer.alphaLock ? 'source-atop' : 'source-over';
    ctx.strokeStyle = state.color;
    ctx.lineWidth = shapeLineWidth();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const op = clamp(currentBrushOptions().opacity, 0, 1);
    if (isVec && state.shape && state.shape.fill) {
      ctx.save();
      drawShapePath(ctx, draft);
      ctx.globalAlpha = op * 0.55;
      ctx.fillStyle = state.color;
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = op;
    if (isBezierDraft(draft)) {
      ctx.fillStyle = state.color;
      drawBezierRibbon(ctx, draft, { width: shapeLineWidth() });
    } else {
      drawShapePath(ctx, draft);
      ctx.stroke();
    }
    ctx.restore();
    if (layer.type === 'vector' || draft.type === 'vectorbezier' || draft.type === 'bezier') {
      try {
        layer.vectorPaths = Array.isArray(layer.vectorPaths) ? layer.vectorPaths : [];
        layer.vectorPaths.push({ type: draft.type, points: (draft.points || []).map((p) => ({ x: p.x, y: p.y })), closed: !!draft.closed, handleMode: (state.shape && state.shape.handleMode) || 'smooth', vectorMode: (state.shape && state.shape.vectorMode) || 'full', fill: !!(state.shape && state.shape.fill), color: state.color, width: shapeLineWidth() });
      } catch (e) {}
    }
    pushPixelHistory(layer, beforeFull, 0, 0, state.doc.width, state.doc.height);
    updateLayerThumbnails();
    renderComposite();
    markDirty();
  }

  function clearShapeDraft() { shapeDraft = null; try { renderOverlay(); } catch (e) {} }
  function undoShapeDraftPoint() {
    if (shapeDraft && shapeDraft.multi && shapeDraft.points && shapeDraft.points.length > 1) {
      shapeDraft.points.pop();
      shapeDraft.current = shapeDraft.points[shapeDraft.points.length - 1];
    } else { shapeDraft = null; }
    try { renderOverlay(); } catch (e) {}
  }

  function finishMultiShape() {
    if (!shapeDraft || !shapeDraft.multi) { shapeDraft = null; renderOverlay(); return; }
    if (shapeDraft.points && shapeDraft.points.length >= 2) {
      const d = { ...shapeDraft, current: shapeDraft.points[shapeDraft.points.length - 1] };
      shapeDraft = null;
      commitShape(d);
    } else shapeDraft = null;
    renderOverlay();
    try { document.dispatchEvent(new CustomEvent('krea:vectorstate')); } catch (e) {}
  }

  let blurStroke = null;
  function applyBlurAt(layer, pt) {
    const radius = Math.max(5, Math.round(currentBrushOptions().size * 0.95));
    const w = state.doc.width, h = state.doc.height;
    const x0 = clamp(Math.round(pt.x - radius), 0, w - 2), y0 = clamp(Math.round(pt.y - radius), 0, h - 2);
    const x1 = clamp(Math.round(pt.x + radius), 0, w), y1 = clamp(Math.round(pt.y + radius), 0, h);
    const sw = x1 - x0, sh = y1 - y0;
    if (sw < 2 || sh < 2) return;
    const tmp = createCanvas(sw, sh);
    const tctx = tmp.getContext('2d');
    tctx.drawImage(layer.canvas, x0, y0, sw, sh, 0, 0, sw, sh);
    const blurred = createCanvas(sw, sh);
    const bctx = blurred.getContext('2d');
    bctx.filter = `blur(${Math.max(1, Math.round(radius * 0.18))}px)`;
    bctx.drawImage(tmp, 0, 0);
    layer.ctx.save();
    layer.ctx.beginPath();
    layer.ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    layer.ctx.clip();
    layer.ctx.globalCompositeOperation = 'source-over';
    layer.ctx.drawImage(blurred, x0, y0);
    layer.ctx.restore();
    if (blurStroke) {
      blurStroke.bbox.minX = Math.min(blurStroke.bbox.minX, x0);
      blurStroke.bbox.minY = Math.min(blurStroke.bbox.minY, y0);
      blurStroke.bbox.maxX = Math.max(blurStroke.bbox.maxX, x1);
      blurStroke.bbox.maxY = Math.max(blurStroke.bbox.maxY, y1);
    }
  }

  function startBlur(e) {
    const layer = activeLayer();
    if (!layer) return;
    if (!layer.visible) { showToast('La capa activa está oculta.'); return; }
    if (layer.locked) { showToast('La capa está bloqueada.'); return; }
    const pt = pointFromEvent(e);
    blurStroke = { layer, beforeFull: copyCanvas(layer.canvas), last: pt, bbox: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity } };
    applyBlurAt(layer, pt);
    activePointerId = e.pointerId;
    renderComposite();
  }

  function finishBlur() {
    const b = blurStroke;
    blurStroke = null;
    if (!b) return;
    if (isFinite(b.bbox.minX)) pushPixelHistory(b.layer, b.beforeFull, b.bbox.minX, b.bbox.minY, b.bbox.maxX - b.bbox.minX, b.bbox.maxY - b.bbox.minY);
    updateLayerThumbnails();
    renderComposite();
    markDirty();
  }

  function cancelPendingTouch() {
    if (!pendingTouch) return;
    if (pendingTouch.timer) clearTimeout(pendingTouch.timer);
    pendingTouch = null;
  }
  // Cancela por completo cualquier trazo/toque en curso (p. ej. al llegar un segundo dedo
  // desde fuera del lienzo para iniciar zoom/paneo/rotación sin dejar marcas).
  function cancelActiveTouchInteraction() {
    cancelPendingTouch();
    if (fastStroke) { try { cancelFastStroke(); } catch (e) {} activePointerId = null; }
    let hadLive = false;
    if (stroke) {
      const s = stroke; stroke = null; hadLive = true;
      try { cancelStrokePump(); } catch (e) {}
      try { s.drawCtx.restore(); } catch (err) {}
      if (!s.tempCanvas) {
        try {
          s.layer.ctx.save();
          s.layer.ctx.globalCompositeOperation = 'source-over';
          s.layer.ctx.globalAlpha = 1;
          s.layer.ctx.clearRect(0, 0, state.doc.width, state.doc.height);
          s.layer.ctx.drawImage(s.beforeFull, 0, 0);
          s.layer.ctx.restore();
        } catch (err) {}
      }
    }
    if (blurStroke) { blurStroke = null; hadLive = true; }
    if (lasso || rectSelect || shapeDraft || transformStroke) hadLive = true;
    lasso = null; rectSelect = null; shapeDraft = null; transformStroke = null; activePointerId = null;
    if (hadLive) { try { renderComposite(); } catch (err) {} }
  }
  // Un toque táctil espera ~55 ms antes de convertirse en trazo: así un pellizco
  // (segundo dedo que llega un poco después) nunca deja una raya en el lienzo.
  function flushPendingTouch(ev) {
    const p = pendingTouch; if (!p) return;
    if (p.timer) clearTimeout(p.timer);
    pendingTouch = null;
    state.pendingTouchStroke = true;
    try { beginPointerAction(ev || p.ev); } finally { state.pendingTouchStroke = false; }
  }

  // Atajos de los botones del lápiz/tableta (configurables en Ajustes → Lápiz).
  // Botón 1 = botón lateral (button 2 / buttons & 2); Botón 2 = botón borrador/trasero (button 5 / buttons & 32).
  function penButtonKind(e) {
    if (!e) return 0;
    const b = e.button, bs = Number(e.buttons) || 0;
    if (b === 5 || (bs & 32)) return 2;
    if (b === 2 || (e.pointerType === 'pen' && (bs & 2))) return 1;
    return 0;
  }
  function handlePenButtons(e) {
    // Si parity-tools gestiona los botones del lápiz (Ajustes → Atajos de tableta),
    // no duplicar la acción aquí; este bloque queda como respaldo.
    if (window.KreaTools && typeof window.KreaTools.getPenmap === 'function') return false;
    const kind = penButtonKind(e);
    if (!kind) return false;
    if (penBtnLatch) return true;
    penBtnLatch = true;
    const act = (kind === 2 ? state.penButton2 : state.penButton1) || 'disable';
    if (act === 'disable') return true;
    try { e.preventDefault(); } catch (err) {}
    if (act === 'undo') undo();
    else if (act === 'redo') redo();
    else if (act === 'toggle' || act === 'alternar') swapTool();
    else if (act === 'eyedropper') setTool('eyedropper');
    return true;
  }

  function onPointerDown(e) {
    if (!state.doc) return;
    if (e.pointerType === 'pen') {
      lastPenAt = performance.now();
      if (handlePenButtons(e)) return;
    }
    if (vectorEdit.on) {
      const vl = vectorLayerActive();
      if (vl) {
        const pt0 = pointFromEvent(e); const scale = stageScale() || 1; const thr = 9 / scale;
        let hit = null;
        const sp = vl.vectorPaths[vectorEdit.pathIndex];
        if (sp && sp.points && sp.points[vectorEdit.nodeIndex]) {
          const q = sp.points[vectorEdit.nodeIndex];
          [['hin', q.hinX, q.hinY], ['hout', q.houtX, q.houtY]].forEach(([k, hx, hy]) => { if (Number.isFinite(hx) && Math.hypot(hx - pt0.x, hy - pt0.y) <= thr) hit = { pi: vectorEdit.pathIndex, ni: vectorEdit.nodeIndex, d: 0, kind: k }; });
        }
        if (!hit) (vl.vectorPaths || []).forEach((p, pi) => (p.points || []).forEach((q, ni) => { const d = Math.hypot(q.x - pt0.x, q.y - pt0.y); if (d <= thr && (!hit || d < hit.d)) hit = { pi, ni, d, kind: 'node' }; }));
        if (hit) {
          e.preventDefault(); vectorEdit.pathIndex = hit.pi; vectorEdit.nodeIndex = hit.ni; vectorEdit.dragKind = hit.kind; vectorEdit.dragging = true; vectorEdit.layer = vl; vectorEdit.before = snapshotCanvas(vl.canvas);
          activePointerId = e.pointerId; try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
          renderOverlay(); return;
        }
      }
    }
    // Al tocar el lienzo, quitar el foco de sliders/botones del panel para que los atajos respondan
    try {
      const ae = document.activeElement;
      if (ae && ae !== document.body && /^(input|select|textarea)$/i.test(ae.tagName || '')) ae.blur();
    } catch (err) {}
    if (e.pointerType === 'touch') {
      // Rechazo de palma/toques accidentales: si hay lápiz detectado o se acaba de usar,
      // el tacto no inicia trazos (evita marcas de la mano al dibujar con tableta).
      if (state.penDetected && (state.palmRejection !== false || performance.now() - lastPenAt < 1800)) return;
      if (performance.now() - lastPenAt < 320) return;
      if (touchPoints.has(e.pointerId)) return;
      touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
      if (touchPoints.size >= 2) {
        // Pellizco: se descarta por completo cualquier trazo/toque pendiente del primer dedo
        cancelPendingTouch();
        if (fastStroke) { cancelFastStroke(); activePointerId = null; }
        let hadLive = false;
        if (wasmStroke) { finishWasmStroke(false); hadLive = true; }
        if (stroke) {
          const s = stroke; stroke = null; hadLive = true; cancelStrokePump();
          try { s.drawCtx.restore(); } catch (err) {}
          if (!s.tempCanvas) {
            s.layer.ctx.save();
            s.layer.ctx.globalCompositeOperation = 'source-over';
            s.layer.ctx.globalAlpha = 1;
            s.layer.ctx.clearRect(0, 0, state.doc.width, state.doc.height);
            s.layer.ctx.drawImage(s.beforeFull, 0, 0);
            s.layer.ctx.restore();
          }
        }
        if (blurStroke) { blurStroke = null; hadLive = true; }
        if (lasso || rectSelect || shapeDraft) hadLive = true;
        lasso = null; rectSelect = null; shapeDraft = null; activePointerId = null;
        if (hadLive) { try { renderComposite(); } catch (err) {} }
        {
          const pts = [...touchPoints.values()];
          let pinch = null;
          if (pts.length >= 2) {
            const dist = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
            const angle0 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
            pinch = { startDist: dist, zoom0: viewZoom, panX0: viewPanX, panY0: viewPanY, centerX0: (pts[0].x + pts[1].x) / 2, centerY0: (pts[0].y + pts[1].y) / 2, angle0, rot0: viewRot, started: false, fDist: dist, fAng: angle0, lastAng: angle0, totalAng: 0, baseCx: 0, baseCy: 0 };
          }
          if (!touchGesture) touchGesture = { active: true, start: performance.now(), maxCount: touchPoints.size, moved: false, pinch };
          else {
            // Si se levanta un dedo y se vuelve a apoyar, el pellizco se recalcula sin saltos
            touchGesture.maxCount = Math.max(touchGesture.maxCount, touchPoints.size);
            if (pinch) { touchGesture.pinch = pinch; touchGesture.moved = true; }
          }
        }
        renderOverlay();
        return;
      }
      if (touchGesture && touchGesture.active) return;
      if (performance.now() - lastTouchGestureAt < 160) return; // transición tras un pellizco
      // Pincel simple: empieza a pintar YA (sin espera de 55 ms ni zona muerta de 4 px).
      if (state.tool === 'brush' && canWasmStroke(e)) {
        e.preventDefault();
        try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
        startWasmStroke(e);
        return;
      }
      // Otros trazos: sin espera de 55 ms; si llega un segundo dedo se descarta sin manchar.
      if (canFastStroke(e)) { e.preventDefault(); startFastStroke(e); return; }
      // Un solo dedo (otras herramientas): espera breve para distinguir toque/trazo de pellizco
      if (pendingTouch) { if (pendingTouch.timer) clearTimeout(pendingTouch.timer); }
      pendingTouch = { id: e.pointerId, x: e.clientX, y: e.clientY, ev: e, timer: setTimeout(() => flushPendingTouch(), 55) };
      return;
    }
    beginPointerAction(e);
  }

  function warnFolderPaint() {
    showToast('No se puede pintar en esta sección de carpeta. Elija la capa correcta para dibujar.');
    hapticTick(14);
  }

  let fakeCursorEl = null, fakeCursorRaf = 0, fakeCursorPending = null;
  function ensureFakeCursor() {
    if (fakeCursorEl) return fakeCursorEl;
    fakeCursorEl = document.createElement('div');
    fakeCursorEl.id = 'kreaFakeCursor';
    fakeCursorEl.innerHTML = '<span class="kfc-ring"></span><span class="kfc-dot"></span>';
    fakeCursorEl._ring = fakeCursorEl.querySelector('.kfc-ring');
    fakeCursorEl._px = 0; fakeCursorEl._cross = false; fakeCursorEl._vis = false;
    document.body.appendChild(fakeCursorEl);
    return fakeCursorEl;
  }
  function fakeCursorUpdate(e, pressed) {
    if (!e || typeof e.clientX !== 'number') return;
    const type = e.pointerType || 'mouse';
    if (!(state.tool === 'brush' || state.tool === 'eraser')) { fakeCursorHide(); return; }
    if (type === 'touch' && !pressed && !(touchGesture && touchGesture.active)) return;
    const elc = ensureFakeCursor();
    const opts = state.tool === 'eraser' ? (state.eraser || {}) : (state.brush || {});
    const sc = (stageScale() || 1) * (viewZoom || 1);
    const px = Math.max(8, Math.min(320, Math.max(1, (+opts.size || 10) * sc)));
    if (elc._px !== px && elc._ring) {
      elc._px = px;
      elc._ring.style.width = px + 'px';
      elc._ring.style.height = px + 'px';
    }
    const cross = type === 'pen' || (type === 'mouse' && !!pressed);
    if (elc._cross !== cross) { elc._cross = cross; elc.classList.toggle('show-cross', cross); }
    if (!elc._vis) { elc._vis = true; elc.classList.add('visible'); }
    fakeCursorPending = { x: e.clientX, y: e.clientY };
    if (!fakeCursorRaf) {
      fakeCursorRaf = requestAnimationFrame(() => {
        fakeCursorRaf = 0;
        if (!fakeCursorPending || !fakeCursorEl) return;
        fakeCursorEl.style.transform = `translate3d(${fakeCursorPending.x.toFixed(1)}px, ${fakeCursorPending.y.toFixed(1)}px, 0)`;
      });
    }
  }
  function fakeCursorHide() {
    try {
      if (fakeCursorEl && fakeCursorEl._vis) { fakeCursorEl._vis = false; fakeCursorEl.classList.remove('visible'); }
    } catch (err) {}
  }
  function beginPointerAction(e) {
    window.__kreaLastDrawAt = performance.now();
    fakeCursorUpdate(e, true);
    if (!state.doc) return;
    if (e.pointerType === 'pen') {
      lastPenAt = performance.now();
      const wasDetected = state.penDetected;
      state.penDetected = true;
      if (!wasDetected) { try { document.dispatchEvent(new CustomEvent('krea:pen', { detail: { detected: true } })); } catch (err) {} }
      if (penButtonKind(e)) { handlePenButtons(e); return; }
    }
    if (window.innerWidth <= 900 && isPanelOpen()) closePanel();
    if (el.toolPalette && el.toolPalette.classList.contains('open')) closeToolPalette();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointerId !== null) return;
    // Barra espaciadora + arrastrar: mover el lienzo como la manita de ibisPaint
    if (spaceHeld) {
      e.preventDefault();
      activePointerId = e.pointerId;
      panDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, px: viewPanX, py: viewPanY };
      try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
      el.workspace.classList.add('panning');
      return;
    }
    // Una carpeta no es una superficie pintable (igual que ibisPaint): avisar antes de
    // modificar nada y pedir que se elija la capa correcta.
    {
      const curLayer = activeLayer && activeLayer();
      const paintTools = ['brush', 'eraser', 'bucket', 'shape', 'blur', 'text', 'transform', 'special'];
      if (curLayer && curLayer.type === 'folder' && paintTools.includes(state.tool)) {
        e.preventDefault(); warnFolderPaint(); return;
      }
    }
    if (window.Krea3D && Krea3D.active && Krea3D.active()) {
      if (Krea3D.onDown(e)) { e.preventDefault(); try { el.view.setPointerCapture(e.pointerId); } catch (err) {} return; }
    }
    // Nunca pintar trazos sobre una capa 3D: si la capa activa es 3D fuera del modo 3D, entrar y orbitar/editar
    {
      const l3dCur = activeLayer && activeLayer();
      if (l3dCur && l3dCur.type === '3d' && window.Krea3D && Krea3D.setEditMode) {
        e.preventDefault();
        try {
          Krea3D.setEditMode(true);
          if (Krea3D.active && Krea3D.active() && Krea3D.onDown && Krea3D.onDown(e)) { try { el.view.setPointerCapture(e.pointerId); } catch (err) {} }
        } catch (err) {}
        return;
      }
    }
    if (window.KreaTransform && KreaTransform.active && KreaTransform.active()) {
      // Con la herramienta Transformar activa, pulsar fuera del marco de transformación
      // no debe caer en el transformador antiguo ni mover/deformar la capa.
      if (KreaTransform.onDown(e)) { e.preventDefault(); try { el.view.setPointerCapture(e.pointerId); } catch (err) {} }
      return;
    }
    if (window.KreaSpecial && KreaSpecial.active && KreaSpecial.active()) {
      if (KreaSpecial.onDown(e)) { e.preventDefault(); try { el.view.setPointerCapture(e.pointerId); } catch (err) {} return; }
    }
    const tool = state.tool;
    if (tool === 'brush' || tool === 'eraser') {
      e.preventDefault();
      try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
      if (canFastStroke(e)) startFastStroke(e);
      else if (canWasmStroke(e)) startWasmStroke(e);
      else startStroke(e);
    } else if (tool === 'bucket') {
      e.preventDefault();
      doBucket(e);
    } else if (tool === 'wand') {
      e.preventDefault();
      doMagicWand(e);
    } else if (tool === 'smart') {
      e.preventDefault();
      doSmartSelect(e);
    } else if (tool === 'lasso') {
      e.preventDefault();
      try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
      activePointerId = e.pointerId;
      lasso = { points: [pointFromEvent(e)] };
      renderOverlay();
    } else if (tool === 'rect') {
      e.preventDefault();
      try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
      activePointerId = e.pointerId;
      const p = pointFromEvent(e);
      rectSelect = { start: p, current: p };
      renderOverlay();
    } else if (tool === 'transform') {
      const layer = activeLayer();
      if (!layer) return;
      if (!layer.visible) { showToast('La capa activa está oculta.'); return; }
      if (layer.locked) { showToast('La capa está bloqueada.'); return; }
      e.preventDefault();
      try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
      activePointerId = e.pointerId;
      transformStroke = { layer, beforeFull: copyCanvas(layer.canvas), start: pointFromEvent(e), current: pointFromEvent(e) };
    } else if (tool === 'shape') {
      const layer = activeLayer();
      if (!layer) return;
      if (!layer.visible) { showToast('La capa activa está oculta.'); return; }
      if (layer.locked) { showToast('La capa está bloqueada.'); return; }
      e.preventDefault();
      const p = pointFromEvent(e);
      const stype = state.shape.type || 'off';
      if (stype === 'off') { showToast('Elige una figura en Herramienta de forma'); return; }
      const multi = stype === 'polyline' || stype === 'bezier';
      if (multi) {
        if (!shapeDraft || !shapeDraft.multi) {
          shapeDraft = { type: stype, points: [p], current: p, multi: true, closed: false, handleMode: (state.shape && state.shape.handleMode) || 'smooth' };
        } else if (shapeDraft.points.length >= 2 && Math.hypot(p.x - shapeDraft.points[0].x, p.y - shapeDraft.points[0].y) < 16) {
          shapeDraft.closed = true;
          finishMultiShape();
        } else {
          shapeDraft.points.push(p);
          shapeDraft.current = p;
        }
        renderOverlay();
        try { document.dispatchEvent(new CustomEvent('krea:vectorstate')); } catch (e) {}
      } else {
        try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
        activePointerId = e.pointerId;
        shapeDraft = { type: stype, start: p, current: p, multi: false, sides: state.shape.sides || 6 };
        renderOverlay();
      }
    } else if (tool === 'text') {
      e.preventDefault();
      const layer = activeLayer();
      if (!layer) return;
      if (!layer.visible) { showToast('La capa activa está oculta.'); return; }
      if (layer.locked) { showToast('La capa está bloqueada.'); return; }
      if (typeof hooks.openTextDialog === 'function') hooks.openTextDialog(pointFromEvent(e), e);
      else showToast('Abre el diálogo de texto para añadir tipografía.');
    } else if (tool === 'blur') {
      e.preventDefault();
      try { el.view.setPointerCapture(e.pointerId); } catch (err) {}
      startBlur(e);
    } else if (tool === 'eyedropper') {
      e.preventDefault();
      pickColor(e);
    }
  }

  function onPointerMove(e) {
    if (activePointerId !== null) window.__kreaLastDrawAt = performance.now();
    try { fakeCursorUpdate(e, activePointerId !== null); } catch (err) {}
    if (!state.doc) return;
    if (e.pointerType === 'pen') {
      lastPenAt = performance.now();
      if (penButtonKind(e) && activePointerId === null) { handlePenButtons(e); return; }
      if (!(Number(e.buttons) & (2 | 32))) penBtnLatch = false;
    }
    if (vectorEdit.dragging && e.pointerId === activePointerId) {
      const vl = vectorEdit.layer || vectorLayerActive(); const path = vl && vl.vectorPaths && vl.vectorPaths[vectorEdit.pathIndex];
      if (path && path.points && path.points[vectorEdit.nodeIndex]) {
        const pt = pointFromEvent(e); const q = path.points[vectorEdit.nodeIndex]; const kind = vectorEdit.dragKind || 'node';
        if (kind === 'hin' || kind === 'hout') {
          q[kind + 'X'] = pt.x; q[kind + 'Y'] = pt.y;
          if (vectorEdit.sym) { const opp = kind === 'hin' ? 'hout' : 'hin'; q[opp + 'X'] = q.x * 2 - pt.x; q[opp + 'Y'] = q.y * 2 - pt.y; }
        } else {
          const dx = pt.x - q.x, dy = pt.y - q.y; q.x = pt.x; q.y = pt.y;
          ['hin', 'hout'].forEach((k) => { if (Number.isFinite(q[k + 'X'])) { q[k + 'X'] += dx; q[k + 'Y'] += dy; } });
        }
        if (!Number.isFinite(q.hinX) && !Number.isFinite(q.houtX) && /bezier|vectorbezier|curve/.test(path.type || '')) {
          const pts = path.points, prev = pts[vectorEdit.nodeIndex - 1], next = pts[vectorEdit.nodeIndex + 1];
          if (prev) { q.hinX = q.x * 2 / 3 + prev.x / 3; q.hinY = q.y * 2 / 3 + prev.y / 3; } else { q.hinX = q.x; q.hinY = q.y; }
          if (next) { q.houtX = q.x * 2 / 3 + next.x / 3; q.houtY = q.y * 2 / 3 + next.y / 3; } else { q.houtX = q.x; q.houtY = q.y; }
        }
        drawVectorPathsOnLayer(vl); renderComposite(); renderOverlay(); markDirty();
      }
      return;
    }
    if (e.pointerType === 'touch' && pendingTouch && e.pointerId === pendingTouch.id) {
      if (Math.hypot(e.clientX - pendingTouch.x, e.clientY - pendingTouch.y) > 4) flushPendingTouch();
      else return;
    }
    if (e.pointerType === 'touch' && touchGesture && touchGesture.active) {
      const p = touchPoints.get(e.pointerId);
      if (p) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) touchGesture.moved = true;
        p.x = e.clientX; p.y = e.clientY;
      }
      // Pellizco con dos dedos: zoom, paneo y rotación fluidos (zona muerta + filtro)
      if (touchGesture.pinch && touchPoints.size >= 2) {
        const pts = [...touchPoints.values()];
        const dist = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        const cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
        const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
        const g = touchGesture.pinch;
        let dRaw = ang - g.angle0;
        if (dRaw > Math.PI) dRaw -= Math.PI * 2; else if (dRaw < -Math.PI) dRaw += Math.PI * 2;
        const movedDist = Math.abs(dist - g.startDist), movedAng = Math.abs(dRaw) * 180 / Math.PI;
        const movedCenter = Math.hypot(cx - g.centerX0, cy - g.centerY0);
        if (!g.started) {
          // Zona muerta mínima: un cierre leve no cambia zoom/rotación ni pinta nada.
          if (movedDist < 4 && movedAng < 2 && movedCenter < 4) return;
          g.started = true; touchGesture.moved = true;
          g.zoom0 = viewZoom; g.rot0 = viewRot; g.panX0 = viewPanX; g.panY0 = viewPanY;
          g.startDist = dist; g.angle0 = ang; g.centerX0 = cx; g.centerY0 = cy;
          g.fDist = dist; g.fAng = ang; g.lastAng = ang; g.totalAng = 0;
          // Centro base (sin transformar) cacheado para todo el gesto: evita leer
          // getBoundingClientRect/getComputedStyle en cada pointermove (clave en Android).
          const rect = el.stage.getBoundingClientRect();
          g.baseCx = (rect.left + rect.right) / 2 - g.panX0;
          g.baseCy = (rect.top + rect.bottom) / 2 - g.panY0;
          return;
        }
        // Seguimiento directo 1:1: sin suavizado pesado, el lienzo responde al instante.
        g.fDist = dist;
        let dAng = ang - (g.lastAng == null ? g.angle0 : g.lastAng);
        if (dAng > Math.PI) dAng -= Math.PI * 2; else if (dAng < -Math.PI) dAng += Math.PI * 2;
        g.lastAng = ang;
        // Ángulo acumulado sin envolver: girar más de 180° en un gesto no provoca saltos.
        g.totalAng = (g.totalAng || 0) + dAng;
        const dRot = g.totalAng;
        const ratioRaw = clamp(g.fDist / g.startDist, 0.05, 20);
        const newZoom = clamp(g.zoom0 * Math.pow(ratioRaw, 0.94), VIEW_MIN_ZOOM, viewMaxZoom());
        const newRot = g.rot0 + (dRot * 180 / Math.PI);
        const ratio = newZoom / g.zoom0;
        const v0x = g.centerX0 - g.baseCx - g.panX0, v0y = g.centerY0 - g.baseCy - g.panY0;
        const cD = Math.cos(dRot), sD = Math.sin(dRot);
        // Rotar y escalar alrededor del punto medio inicial del pellizco
        viewZoom = newZoom;
        viewRot = newRot;
        viewPanX = cx - g.baseCx - ratio * (v0x * cD - v0y * sD);
        viewPanY = cy - g.baseCy - ratio * (v0x * sD + v0y * cD);
        applyGestureView();
      }
      return;
    }
    if (panDrag && e.pointerId === panDrag.id) {
      viewPanX = panDrag.px + (e.clientX - panDrag.sx);
      viewPanY = panDrag.py + (e.clientY - panDrag.sy);
      applyGestureView();
      return;
    }
    if (wasmStroke && e.pointerId === wasmStroke.id) { e.preventDefault(); queueWasmStrokeEvent(e); return; }
    if (window.Krea3D && Krea3D.onMove && Krea3D.onMove(e)) return;
    if (window.KreaTransform && KreaTransform.onMove && KreaTransform.onMove(e)) return;
    if (window.KreaSpecial && KreaSpecial.onMove && KreaSpecial.onMove(e)) return;
    const pt = pointFromEvent(e);
    hoverPoint = pt;
    if (activePointerId !== null && e.pointerId === activePointerId) {
      if (fastStroke) {
        const rawCo = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
        const list = (rawCo && rawCo.length) ? rawCo : [e];
        for (const ev of list) pushFastStrokeEvent(ev);
        scheduleFastStrokeOverlay();
      } else if (stroke) {
        const rawCo = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
        const list = (rawCo && rawCo.length) ? rawCo : [e];
        for (const ev of list) {
          const p = pointFromEvent(ev);
          stroke.pending.push({ x: p.x, y: p.y, pressure: eventPressure(ev, stroke.opts), tiltX: ev.tiltX || 0, tiltY: ev.tiltY || 0, twist: ev.twist || 0, t: (typeof ev.timeStamp === 'number' && ev.timeStamp > 0 && Math.abs(ev.timeStamp - performance.now()) < 60000) ? ev.timeStamp : performance.now() });
        }
        // Entrada por frame: consume los puntos coalescidos al refresco de pantalla
        scheduleStrokePump();
        const now = performance.now();
        if (now - lastThumbAt > 150) { lastThumbAt = now; updateActiveLayerThumb(); }
      } else if (lasso) {
        const last = lasso.points[lasso.points.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.4) {
          lasso.points.push(pt);
          renderOverlay();
        }
      } else if (rectSelect) {
        rectSelect.current = pt;
        renderOverlay();
      } else if (shapeDraft) {
        shapeDraft.current = pt;
        renderOverlay();
      } else if (blurStroke) {
        const rad = Math.max(5, currentBrushOptions().size * 0.95);
        if (Math.hypot(pt.x - blurStroke.last.x, pt.y - blurStroke.last.y) > Math.max(3, rad * 0.22)) {
          blurStroke.last = pt;
          applyBlurAt(blurStroke.layer, pt);
          renderComposite();
        }
      } else if (transformStroke) {
        transformStroke.current = pt;
        const dx = transformStroke.current.x - transformStroke.start.x;
        const dy = transformStroke.current.y - transformStroke.start.y;
        const l = transformStroke.layer;
        l.ctx.save();
        l.ctx.setTransform(1, 0, 0, 1, 0, 0);
        l.ctx.globalCompositeOperation = 'source-over';
        l.ctx.globalAlpha = 1;
        l.ctx.clearRect(0, 0, state.doc.width, state.doc.height);
        l.ctx.drawImage(transformStroke.beforeFull, dx, dy);
        l.ctx.restore();
        renderComposite();
      }
    } else if (shapeDraft && shapeDraft.multi) {
      shapeDraft.current = pt;
      renderOverlay();
    }
  }

  function endSpacePan(e) {
    if (!panDrag || (e && e.pointerId !== undefined && e.pointerId !== panDrag.id)) return false;
    try { el.view.releasePointerCapture(panDrag.id); } catch (err) {}
    panDrag = null; activePointerId = null;
    el.workspace.classList.remove('panning');
    if (!spaceHeld) el.workspace.classList.remove('space-pan');
    renderOverlay();
    return true;
  }
  function onPointerUp(e) {
    try { if ((e.pointerType || "mouse") === "touch") fakeCursorHide(); else fakeCursorUpdate(e, false); } catch (err) {}
    if (e.pointerType === 'pen') { lastPenAt = performance.now(); penBtnLatch = false; }
    if (vectorEdit.dragging && e.pointerId === activePointerId) {
      vectorEdit.dragging = false; activePointerId = null; try { el.view.releasePointerCapture(e.pointerId); } catch (err) {}
      const vl = vectorEdit.layer || vectorLayerActive();
      if (vl && vectorEdit.before) { pushPixelHistory(vl, vectorEdit.before, 0, 0, state.doc.width, state.doc.height); vectorEdit.before = null; updateLayerThumbnails(); renderComposite(); markDirty(); }
      renderOverlay(); return;
    }
    if (endSpacePan(e)) return;
    if (e.pointerType === 'touch') {
      // Toque único que se suelta antes de los 55 ms: se ejecuta como toque normal (punto/tap)
      if (pendingTouch && e.pointerId === pendingTouch.id) {
        const p = pendingTouch; if (p.timer) clearTimeout(p.timer); pendingTouch = null;
        state.pendingTouchStroke = true;
        try { beginPointerAction(p.ev); } finally { state.pendingTouchStroke = false; }
      }
      const wasGesture = touchGesture && touchGesture.active;
      touchPoints.delete(e.pointerId);
      if (wasGesture) {
        if (touchPoints.size === 0) {
          const dur = performance.now() - touchGesture.start;
          const count = touchGesture.maxCount;
          const moved = touchGesture.moved;
          touchGesture = null;
          finishGestureView();
          lastTouchGestureAt = performance.now();
          if (!moved && dur < 650 && state.gestures) {
            if (count === 2 && state.gestureUndo2 !== false) { undo(); if (state.showUndoMsg !== false) showToast('Deshacer (gesto de 2 dedos)'); }
            else if (count >= 3 && state.gestureRedo3 !== false) { redo(); if (state.showUndoMsg !== false) showToast('Rehacer (gesto de 3 dedos)'); }
          }
        }
        return;
      }
    }
    if (window.Krea3D && Krea3D.onUp && Krea3D.onUp(e)) return;
    if (window.KreaTransform && KreaTransform.onUp && KreaTransform.onUp(e)) return;
    if (window.KreaSpecial && KreaSpecial.onUp && KreaSpecial.onUp(e)) return;
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    if (wasmStroke && e.pointerId === wasmStroke.id) { e.preventDefault(); queueWasmStrokeEvent(e); finishWasmStroke(true); return; }
    if (fastStroke) {
      try { el.view.releasePointerCapture(e.pointerId); } catch (err) {}
      finishFastStroke(e);
      return;
    }
    activePointerId = null;
    try { el.view.releasePointerCapture(e.pointerId); } catch (err) {}
    if (stroke) {
      const pu = pointFromEvent(e);
      stroke.pending.push({ x: pu.x, y: pu.y, pressure: eventPressure(e, stroke.opts), tiltX: e.tiltX || 0, tiltY: e.tiltY || 0, twist: e.twist || 0, t: (typeof e.timeStamp === 'number' && e.timeStamp > 0 && Math.abs(e.timeStamp - performance.now()) < 60000) ? e.timeStamp : performance.now() });
      cancelStrokePump();
      flushStrokeQueue(stroke);
      finishStroke();
    } else if (lasso) {
      finishLasso();
    } else if (rectSelect) {
      rectSelect.current = pointFromEvent(e);
      finishRectSelect();
    } else if (shapeDraft && !shapeDraft.multi) {
      shapeDraft.current = pointFromEvent(e);
      const d = shapeDraft;
      shapeDraft = null;
      commitShape(d);
      renderOverlay();
    } else if (blurStroke) {
      finishBlur();
    } else if (transformStroke) {
      const t = transformStroke;
      transformStroke = null;
      const dx = pointFromEvent(e).x - t.start.x, dy = pointFromEvent(e).y - t.start.y;
      t.layer.ctx.save();
      t.layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
      t.layer.ctx.globalCompositeOperation = 'source-over';
      t.layer.ctx.globalAlpha = 1;
      t.layer.ctx.clearRect(0, 0, state.doc.width, state.doc.height);
      t.layer.ctx.drawImage(t.beforeFull, dx, dy);
      t.layer.ctx.restore();
      if (dx !== 0 || dy !== 0) {
        pushPixelHistory(t.layer, t.beforeFull, 0, 0, state.doc.width, state.doc.height);
        updateLayerThumbnails(); renderComposite(); markDirty();
        showToast('Capa movida');
      } else renderComposite();
    }
  }

  function onPointerCancel(e) {
    try { fakeCursorHide(); } catch (err) {}
    if (endSpacePan(e)) return;
    if (window.Krea3D && Krea3D.onCancel && Krea3D.onCancel(e)) { /* manejado */ }
    if (window.KreaTransform && KreaTransform.onCancel && KreaTransform.onCancel(e)) { /* manejado */ }
    if (window.KreaSpecial && KreaSpecial.onCancel && KreaSpecial.onCancel(e)) { /* manejado */ }
    if (e.pointerType === 'touch') {
      if (pendingTouch && pendingTouch.id === e.pointerId) cancelPendingTouch();
      touchPoints.delete(e.pointerId);
      if (touchGesture && touchPoints.size === 0) { touchGesture = null; finishGestureView(); lastTouchGestureAt = performance.now(); }
    }
    if (wasmStroke && e.pointerId === wasmStroke.id) { finishWasmStroke(false); return; }
    if (fastStroke) cancelFastStroke();
    if (activePointerId !== null && e.pointerId === activePointerId) {
      activePointerId = null;
      if (stroke) { cancelStrokePump(); stroke = null; try { renderComposite(); } catch (err) {} }
      else if (blurStroke) finishBlur();
      else { lasso = null; rectSelect = null; shapeDraft = null; transformStroke = null; renderOverlay(); }
    }
  }

  // ---------------------------------------------------------------------------
  // Selección
  // ---------------------------------------------------------------------------
  function makeSelectionOverlay(mask) {
    const c = createCanvas(state.doc.width, state.doc.height);
    const ctx = c.getContext('2d');
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.30)';
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function selectionIsEmpty(mask) {
    if (!mask) return true;
    const data = mask.getContext('2d').getImageData(0, 0, mask.width, mask.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return false;
    return true;
  }

  function updateSelectionState() {
    if (state.selection && selectionIsEmpty(state.selection)) state.selection = null;
    state.selectionOverlay = state.selection ? makeSelectionOverlay(state.selection) : null;
    const active = !!state.selection;
    el.selectionActions.classList.toggle('hidden', !active);
    el.selectionStatus.textContent = active ? 'Selección activa' : 'Sin selección';
    el.selectionStatus.classList.toggle('active', active);
  }

  function combineSelectionMask(newMask, mode) {
    if (mode === 'new' || !state.selection) {
      state.selection = newMask;
    } else {
      const ctx = state.selection.getContext('2d');
      ctx.save();
      if (mode === 'add') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(newMask, 0, 0);
      } else {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(newMask, 0, 0);
      }
      ctx.restore();
    }
    updateSelectionState();
    renderOverlay();
  }

  function clearSelection() {
    if (!state.selection) return;
    state.selection = null;
    updateSelectionState();
    renderOverlay();
  }

  function invertSelection() {
    if (!state.doc) return;
    const inv = createCanvas(state.doc.width, state.doc.height);
    const ctx = inv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, inv.width, inv.height);
    if (state.selection) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(state.selection, 0, 0);
    }
    state.selection = inv;
    updateSelectionState();
    renderOverlay();
  }

  function maskCanvasFromBitmap(mask, w, h) {
    const c = createCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i]) { const p = i * 4; d[p] = 255; d[p + 1] = 255; d[p + 2] = 255; d[p + 3] = 255; }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function finishLasso() {
    const current = lasso;
    lasso = null;
    if (!current || current.points.length < 4) { renderOverlay(); return; }
    // Ignorar toques/movimientos mínimos (ruido del lápiz o palma): no crear selecciones "de la nada".
    const sc = stageScale() || 1, minSide = 4 / sc;
    let lminX = Infinity, lminY = Infinity, lmaxX = -Infinity, lmaxY = -Infinity;
    for (const pt of current.points) { if (pt.x < lminX) lminX = pt.x; if (pt.y < lminY) lminY = pt.y; if (pt.x > lmaxX) lmaxX = pt.x; if (pt.y > lmaxY) lmaxY = pt.y; }
    if (lmaxX - lminX < minSide || lmaxY - lminY < minSide) { renderOverlay(); return; }
    const w = state.doc.width, h = state.doc.height;
    const mask = createCanvas(w, h);
    const ctx = mask.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(current.points[0].x, current.points[0].y);
    for (let i = 1; i < current.points.length; i++) ctx.lineTo(current.points[i].x, current.points[i].y);
    ctx.closePath();
    ctx.fill();
    combineSelectionMask(mask, state.lasso.mode);
    hoverPoint = null;
  }

  function finishRectSelect() {
    const current = rectSelect;
    rectSelect = null;
    if (!current || !state.doc) { renderOverlay(); return; }
    const x1 = Math.min(current.start.x, current.current.x);
    const y1 = Math.min(current.start.y, current.current.y);
    const x2 = Math.max(current.start.x, current.current.x);
    const y2 = Math.max(current.start.y, current.current.y);
    // Ignorar micro-arrastres involuntarios del lápiz/dedo (si no, aparece una selección mínima).
    const sc = stageScale() || 1, minSide = 5 / sc;
    if (x2 - x1 < minSide || y2 - y1 < minSide) { renderOverlay(); return; }
    const w = Math.max(1, Math.round(x2 - x1));
    const h = Math.max(1, Math.round(y2 - y1));
    if (w < 2 || h < 2) { renderOverlay(); return; }
    const mask = createCanvas(state.doc.width, state.doc.height);
    const ctx = mask.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(x1), Math.round(y1), w, h);
    combineSelectionMask(mask, state.rect.mode);
    hoverPoint = null;
    renderOverlay();
  }

  // ---------------------------------------------------------------------------
  // Operaciones de selección (cortar, copiar, pegar, expandir/contraer, color)
  // ---------------------------------------------------------------------------
  function getSelectionBounds(mask) {
    if (!mask) return null;
    const w = mask.width, h = mask.height;
    const d = mask.getContext('2d').getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 0) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  }

  function invertMaskCanvas(mask) {
    const c = createCanvas(mask.width, mask.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0);
    return c;
  }

  function expandMaskCanvas(mask, px) {
    const p = Math.max(1, Math.round(Math.abs(px)));
    const out = createCanvas(mask.width, mask.height);
    const ctx = out.getContext('2d');
    const dg = Math.max(1, Math.round(p * 0.7));
    const offs = [[-p, 0], [p, 0], [0, -p], [0, p], [-dg, -dg], [dg, -dg], [-dg, dg], [dg, dg]];
    for (const [dx, dy] of offs) ctx.drawImage(mask, dx, dy);
    return out;
  }

  function resizeSelection(delta) {
    if (!state.selection) { showToast('No hay selección activa'); return; }
    const base = delta >= 0 ? expandMaskCanvas(state.selection, delta) : invertMaskCanvas(expandMaskCanvas(invertMaskCanvas(state.selection), -delta));
    state.selection = base;
    updateSelectionState();
    renderOverlay();
    showToast(delta >= 0 ? 'Selección expandida' : 'Selección contraída');
  }

  function copySelection(cut = false) {
    const layer = activeLayer();
    if (!layer) { showToast('No hay capa activa'); return; }
    if (layer.type === 'folder') { showToast('Selecciona una capa de dibujo para copiar'); return; }
    if (cut && layer.locked) { showToast('La capa está bloqueada.'); return; }
    const hasSelection = !!state.selection;
    const masked = copyCanvas(layer.canvas);
    if (hasSelection) {
      const mctx = masked.getContext('2d');
      mctx.globalCompositeOperation = 'destination-in';
      mctx.drawImage(state.selection, 0, 0);
    }
    state.clipboard = masked;
    if (cut) {
      const before = copyCanvas(layer.canvas);
      layer.ctx.save();
      if (hasSelection) {
        layer.ctx.globalCompositeOperation = 'destination-out';
        layer.ctx.drawImage(state.selection, 0, 0);
      } else {
        layer.ctx.globalCompositeOperation = 'source-over';
        layer.ctx.clearRect(0, 0, state.doc.width, state.doc.height);
      }
      layer.ctx.restore();
      pushPixelHistory(layer, before, 0, 0, state.doc.width, state.doc.height);
      renderComposite();
      updateLayerThumbnails();
      markDirty();
      showToast(hasSelection ? 'Selección cortada' : 'Capa cortada');
    } else {
      showToast(hasSelection ? 'Selección copiada' : 'Capa copiada (sin selección)');
    }
  }

  function pasteClipboard() {
    if (!state.clipboard) { showToast('No hay nada copiado'); return; }
    const before = captureLayerState();
    const layer = makeLayer('Pegado', copyCanvas(state.clipboard));
    const idx = state.doc.layers.indexOf(activeLayer());
    state.doc.layers.splice(idx >= 0 ? idx + 1 : state.doc.layers.length, 0, layer);
    state.doc.activeLayerId = layer.id;
    pushStructuralHistory(before);
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    updateLayerThumbnails();
    markDirty();
    showToast('Pegado como nueva capa');
  }

  function selectColorRange() {
    renderComposite();
    const w = state.doc.width, h = state.doc.height;
    const d = viewCtx.getImageData(0, 0, w, h).data;
    const [tr, tg, tb] = hexToRgb(state.color);
    const threshold = (clamp(state.bucket.tolerance, 0, 100) / 100) * 255;
    const mask = new Uint8Array(w * h);
    let count = 0;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      if (d[i + 3] < 8) continue;
      const dr = d[i] - tr, dg = d[i + 1] - tg, db = d[i + 2] - tb, da = d[i + 3] - 255;
      const dist = Math.sqrt((dr * dr + dg * dg + db * db + da * da) / 4);
      if (dist <= threshold) { mask[p] = 1; count++; }
    }
    if (!count) { showToast('No se encontraron píxeles similares al color actual'); return; }
    const newMask = maskCanvasFromBitmap(mask, w, h);
    combineSelectionMask(newMask, 'new');
    showToast('Selección por rango de color creada');
  }

  function setLayerFlag(flag, value) {
    const layer = activeLayer();
    if (!layer) return;
    if (!!layer[flag] === !!value) return;
    if (flag === 'alphaLock' && value && layer.type === 'folder') { showToast('El bloqueo alfa no está disponible para capas de carpeta.'); return; }
    if (flag === 'alphaLock' && value && (layer.type === 'vector' || layer.type === 'text')) {
      // En ibisPaint, el bloqueo alfa en una capa vectorial/texto pide rasterizar primero
      try {
        if (typeof hooks.requestRasterize === 'function') { hooks.requestRasterize(layer, () => { const b = captureLayerState(); layer.type = 'raster'; layer.alphaLock = true; pushStructuralHistory(b); rebuildLayerList(); updateLayerProperties(); updateLayerThumbnails(); renderComposite(); markDirty(); notifyAnimLayers('props'); }); return; }
      } catch (e) {}
    }
    const before = captureLayerState();
    layer[flag] = !!value;
    pushStructuralHistory(before);
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    updateLayerThumbnails();
    markDirty();
    notifyAnimLayers('props');
  }

  function toggleLayerFlag(flag) {
    const layer = activeLayer();
    if (!layer) return;
    setLayerFlag(flag, !layer[flag]);
  }

  // ---------------------------------------------------------------------------
  // Flood fill (bote y varita)
  // ---------------------------------------------------------------------------
  function buildFloodMask(sourceData, w, h, sx, sy, tolerance, contiguous, selectionData, opts) {
    opts = opts || {};
    const mask = new Uint8Array(w * h);
    const threshold = (clamp(tolerance, 0, 100) / 100) * 255;
    const idx = (sy * w + sx) * 4;
    const sr = sourceData[idx], sg = sourceData[idx + 1], sb = sourceData[idx + 2], sa = sourceData[idx + 3];
    const limit = opts.limit || 'color';
    const excludeUnpainted = !!opts.excludeUnpainted;
    const inSelection = (x, y) => !selectionData || selectionData[(y * w + x) * 4 + 3] > 0;
    if (!inSelection(sx, sy)) return mask;
    const matches = (x, y) => {
      if (mask[y * w + x]) return false;
      if (!inSelection(x, y)) return false;
      const i = (y * w + x) * 4;
      if (excludeUnpainted && sourceData[i + 3] < 8) return false;
      if (limit === 'opacity') return Math.abs(sourceData[i + 3] - sa) <= threshold;
      const dr = sourceData[i] - sr, dg = sourceData[i + 1] - sg, db = sourceData[i + 2] - sb, da = sourceData[i + 3] - sa;
      const dist = Math.sqrt((dr * dr + dg * dg + db * db + da * da) / 4);
      return dist <= threshold;
    };
    const finishMask = (raw) => {
      let m = raw;
      const dil = clamp(Number(opts.dilation) || 0, 0, 12);
      const gapR = opts.gapRecognition ? Math.max(1, Math.round(dil)) : Math.round(dil);
      if (gapR > 0) {
        const passes = Math.min(6, gapR);
        for (let pass = 0; pass < passes; pass++) {
          const next = new Uint8Array(m);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (m[y * w + x]) continue;
            if (!inSelection(x, y)) continue;
            if ((x > 0 && m[y * w + x - 1]) || (x < w - 1 && m[y * w + x + 1]) || (y > 0 && m[(y - 1) * w + x]) || (y < h - 1 && m[(y + 1) * w + x])) next[y * w + x] = 1;
          }
          m = next;
        }
      }
      if (opts.belowBorder) {
        for (let px = 0; px < m.length; px++) {
          if (!m[px]) continue;
          const i = px * 4; const lum = sourceData[i] * 0.299 + sourceData[i + 1] * 0.587 + sourceData[i + 2] * 0.114;
          if (sourceData[i + 3] > 128 && lum < 58) m[px] = 0;
        }
      }
      return m;
    };
    if (!contiguous) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (matches(x, y)) mask[y * w + x] = 1;
      return finishMask(mask);
    }
    const stack = [sy * w + sx];
    while (stack.length) {
      const p = stack.pop();
      const y = Math.floor(p / w);
      let x = p - y * w;
      if (mask[p] || !matches(x, y)) continue;
      let x1 = x;
      while (x1 > 0 && matches(x1 - 1, y)) x1--;
      let x2 = x;
      while (x2 < w - 1 && matches(x2 + 1, y)) x2++;
      for (let i = x1; i <= x2; i++) mask[y * w + i] = 1;
      for (const ny of [y - 1, y + 1]) {
        if (ny < 0 || ny >= h) continue;
        let inSpan = false;
        for (let i = x1; i <= x2; i++) {
          const can = !mask[ny * w + i] && matches(i, ny);
          if (can && !inSpan) { stack.push(ny * w + i); inSpan = true; }
          else if (!can) inSpan = false;
        }
      }
    }
    return finishMask(mask);
  }

  // ---------------------------------------------------------------------------
  // Selección inteligente (estilo Flash Animate): cierra huecos del contorno
  // antes de inundar, restaura el borde y rellena huecos internos sin invadir el trazo
  // ---------------------------------------------------------------------------
  function buildSmartMask(sourceData, w, h, sx, sy, opts) {
    opts = opts || {};
    const n = w * h;
    const gapR = clamp(Math.round(opts.gapSize == null ? 6 : opts.gapSize), 0, 12);
    const threshold = (clamp(opts.intensity != null ? opts.intensity : 28, 0, 100) / 100) * 255;
    const limit = opts.limit || 'color';
    const exclude = !!opts.excludeUnpainted;
    const selectionData = opts.selectionData || null;
    const si = (clamp(sy, 0, h - 1) * w + clamp(sx, 0, w - 1)) * 4;
    const sr = sourceData[si], sg = sourceData[si + 1], sb = sourceData[si + 2], sa = sourceData[si + 3];
    const inSel = (x, y) => !selectionData || selectionData[(y * w + x) * 4 + 3] > 0;
    const barrier = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const p = row + x; const i = p * 4;
        let blocked = !inSel(x, y);
        if (!blocked) {
          if (exclude && sourceData[i + 3] < 8) blocked = true;
          else if (limit === 'opacity') blocked = Math.abs(sourceData[i + 3] - sa) > threshold;
          else {
            const dr = sourceData[i] - sr, dg = sourceData[i + 1] - sg, db = sourceData[i + 2] - sb, da = sourceData[i + 3] - sa;
            blocked = Math.sqrt((dr * dr + dg * dg + db * db + da * da) / 4) > threshold;
          }
        }
        if (blocked) barrier[p] = 1;
      }
    }
    let seed = clamp(sy, 0, h - 1) * w + clamp(sx, 0, w - 1);
    if (barrier[seed]) {
      // Si se toca justo el borde, buscar el píxel libre más cercano
      let found = -1; const rad = gapR + 2;
      outer: for (let r = 1; r <= rad; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = sx + dx, y = sy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
        if (!barrier[y * w + x]) { found = y * w + x; break outer; }
      }
      if (found < 0) return new Uint8Array(n);
      seed = found;
    }
    // Dilatar barreras (paso horizontal + vertical) para cerrar huecos de hasta ~2*gapR px
    let closed = barrier;
    if (gapR > 0) {
      const tmp = new Uint8Array(n);
      for (let y = 0; y < h; y++) {
        const row = y * w; let count = 0;
        for (let x = -gapR; x < w + gapR; x++) {
          const add = x + gapR; if (add < w && barrier[row + add]) count++;
          const rem = x - gapR - 1; if (rem >= 0 && barrier[row + rem]) count--;
          if (x >= 0 && x < w && count > 0) tmp[row + x] = 1;
        }
      }
      closed = new Uint8Array(n);
      for (let x = 0; x < w; x++) {
        let count = 0;
        for (let y = -gapR; y < h + gapR; y++) {
          const add = y + gapR; if (add < h && tmp[add * w + x]) count++;
          const rem = y - gapR - 1; if (rem >= 0 && tmp[rem * w + x]) count--;
          if (y >= 0 && y < h && count > 0) closed[y * w + x] = 1;
        }
      }
    }
    // Inundación (scanline) sobre el mapa cerrado
    const mask = new Uint8Array(n);
    const stack = [seed];
    while (stack.length) {
      const p = stack.pop(); if (mask[p] || closed[p]) continue;
      const y = Math.floor(p / w); const x = p - y * w;
      let x1 = x; while (x1 > 0 && !closed[y * w + x1 - 1] && !mask[y * w + x1 - 1]) x1--;
      let x2 = x; while (x2 < w - 1 && !closed[y * w + x2 + 1] && !mask[y * w + x2 + 1]) x2++;
      for (let i = x1; i <= x2; i++) mask[y * w + i] = 1;
      for (const ny of [y - 1, y + 1]) {
        if (ny < 0 || ny >= h) continue;
        let inSpan = false;
        for (let i = x1; i <= x2; i++) {
          const q = ny * w + i; const can = !mask[q] && !closed[q];
          if (can && !inSpan) { stack.push(q); inSpan = true; } else if (!can) inSpan = false;
        }
      }
    }
    // Restaurar el grosor del borde: crecer hacia píxeles que no son barrera original
    for (let pass = 0; pass < gapR; pass++) {
      const next = new Uint8Array(mask); let changed = false;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const p = row + x; if (mask[p] || barrier[p]) continue;
          if ((x > 0 && mask[p - 1]) || (x < w - 1 && mask[p + 1]) || (y > 0 && mask[p - w]) || (y < h - 1 && mask[p + w])) { next[p] = 1; changed = true; }
        }
      }
      mask.set(next); if (!changed) break;
    }
    // Rellenar huecos internos: píxeles libres (no barrera) encerrados dentro de la máscara
    const outside = new Uint8Array(n); const st2 = [];
    for (let x = 0; x < w; x++) { if (!mask[x]) st2.push(x); if (!mask[(h - 1) * w + x]) st2.push((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { if (!mask[y * w]) st2.push(y * w); if (!mask[y * w + w - 1]) st2.push(y * w + w - 1); }
    while (st2.length) {
      const p = st2.pop(); if (outside[p] || mask[p]) continue;
      const y = Math.floor(p / w); const x = p - y * w;
      let x1 = x; while (x1 > 0 && !mask[y * w + x1 - 1] && !outside[y * w + x1 - 1]) x1--;
      let x2 = x; while (x2 < w - 1 && !mask[y * w + x2 + 1] && !outside[y * w + x2 + 1]) x2++;
      for (let i = x1; i <= x2; i++) outside[y * w + i] = 1;
      for (const ny of [y - 1, y + 1]) {
        if (ny < 0 || ny >= h) continue;
        let inSpan = false;
        for (let i = x1; i <= x2; i++) {
          const q = ny * w + i; const can = !mask[q] && !outside[q];
          if (can && !inSpan) { st2.push(q); inSpan = true; } else if (!can) inSpan = false;
        }
      }
    }
    for (let p = 0; p < n; p++) if (!mask[p] && !outside[p] && !barrier[p]) mask[p] = 1;
    if (opts.belowBorder) {
      for (let px = 0; px < n; px++) {
        if (!mask[px]) continue;
        const i = px * 4; const lum = sourceData[i] * 0.299 + sourceData[i + 1] * 0.587 + sourceData[i + 2] * 0.114;
        if (sourceData[i + 3] > 128 && lum < 58) mask[px] = 0;
      }
    }
    return mask;
  }

  function doBucket(e) {
    const layer = activeLayer();
    if (!layer) return;
    if (!layer.visible) { showToast('La capa activa está oculta.'); return; }
    if (layer.locked) { showToast('La capa está bloqueada.'); return; }
    const w = state.doc.width, h = state.doc.height;
    const pt = pointFromEvent(e);
    const sx = clamp(Math.floor(pt.x), 0, w - 1), sy = clamp(Math.floor(pt.y), 0, h - 1);
    renderComposite();
    const layerData = layer.ctx.getImageData(0, 0, w, h);
    const bo = state.bucket || {};
    let source;
    if (bo.refLayer === 'specific' && bo.refLayerId) {
      // «Capa específica»: el límite de relleno se toma de otra capa del documento
      const refL = state.doc.layers.find((l) => l.id === bo.refLayerId);
      source = (refL && refL.ctx && refL.type !== 'folder') ? refL.ctx.getImageData(0, 0, w, h).data : layerData.data;
    } else {
      source = state.bucket.sample === 'composite' ? viewCtx.getImageData(0, 0, w, h).data : layerData.data;
    }
    const selData = state.selection ? state.selection.getContext('2d').getImageData(0, 0, w, h).data : null;
    const tol = bo.intensity != null ? bo.intensity : (bo.tolerance != null ? bo.tolerance : 28);
    const contiguous = bo.continuousFill ? false : (bo.contiguous !== false);
    const mode = bo.mode || 'fill';
    const mask = mode === 'smart'
      ? buildSmartMask(source, w, h, sx, sy, { limit: bo.limit, intensity: tol, gapSize: bo.gapSize == null ? 6 : bo.gapSize, excludeUnpainted: bo.excludeUnpainted, belowBorder: bo.belowBorder, selectionData: selData })
      : buildFloodMask(source, w, h, sx, sy, tol, contiguous, selData, bo);
    let [fr, fg, fb] = hexToRgb(state.color);
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) { const row = y * w; for (let x = 0; x < w; x++) { if (!mask[row + x]) continue; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } }
    if (maxX < 0) { showToast('No hay nada que rellenar en ese punto'); return; }
    const beforeFull = copyCanvas(layer.canvas);
    if (mode === 'erase') {
      const out = new ImageData(new Uint8ClampedArray(layerData.data), w, h); const od = out.data;
      for (let px = 0; px < mask.length; px++) if (mask[px]) { const i = px * 4; od[i] = od[i + 1] = od[i + 2] = od[i + 3] = 0; }
      layer.ctx.putImageData(out, 0, 0);
    } else if (mode === 'gradient' || mode === 'pattern') {
      const mc = maskCanvasFromBitmap(mask, w, h);
      const gc = createCanvas(w, h); const gctx = gc.getContext('2d');
      if (mode === 'gradient') {
        const g = gctx.createLinearGradient(minX, minY, maxX, maxY);
        g.addColorStop(0, `rgba(${fr},${fg},${fb},1)`); g.addColorStop(0.55, `rgba(${fr},${fg},${fb},.55)`); g.addColorStop(1, `rgba(${fr},${fg},${fb},0)`);
        gctx.fillStyle = g; gctx.fillRect(0, 0, w, h);
      } else {
        const cell = Math.max(6, Math.round(Math.max(8, Math.min(w, h) / 64)));
        for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
          if (((Math.floor(x / cell) + Math.floor(y / cell)) % 2) === 0) { gctx.fillStyle = `rgba(${fr},${fg},${fb},1)`; gctx.fillRect(x, y, cell, cell); }
        }
      }
      gctx.globalCompositeOperation = 'destination-in'; gctx.drawImage(mc, 0, 0);
      layer.ctx.save(); layer.ctx.setTransform(1, 0, 0, 1, 0, 0); layer.ctx.globalAlpha = 1;
      layer.ctx.globalCompositeOperation = layer.alphaLock ? 'source-atop' : 'source-over';
      layer.ctx.drawImage(gc, 0, 0); layer.ctx.restore();
    } else {
      const out = new ImageData(new Uint8ClampedArray(layerData.data), w, h);
      const od = out.data;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          if (!mask[row + x]) continue;
          const i = (row + x) * 4;
          if (layer.alphaLock && layerData.data[i + 3] === 0) continue;
          od[i] = fr; od[i + 1] = fg; od[i + 2] = fb; od[i + 3] = 255;
        }
      }
      layer.ctx.putImageData(out, 0, 0);
    }
    pushPixelHistory(layer, beforeFull, minX, minY, maxX - minX + 1, maxY - minY + 1);
    renderComposite();
    updateLayerThumbnails();
    markDirty();
  }

  function doMagicWand(e) {
    const layer = activeLayer(); if (!layer) return;
    const w = state.doc.width, h = state.doc.height;
    const pt = pointFromEvent(e);
    const sx = clamp(Math.floor(pt.x), 0, w - 1), sy = clamp(Math.floor(pt.y), 0, h - 1);
    renderComposite();
    const wo = state.wand || {};
    const source = wo.refLayer === 'layer' ? layer.ctx.getImageData(0, 0, w, h).data : viewCtx.getImageData(0, 0, w, h).data;
    const wTol = wo.intensity != null ? wo.intensity : (wo.tolerance != null ? wo.tolerance : 28);
    const wContig = wo.continuousFill ? false : (wo.contiguous !== false);
    const mask = buildFloodMask(source, w, h, sx, sy, wTol, wContig, null, wo);
    let count = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) count++;
    if (!count) { showToast('No se encontró ninguna zona similar'); return; }
    const newMask = maskCanvasFromBitmap(mask, w, h);
    combineSelectionMask(newMask, state.wand.mode);
    showToast('Selección creada con la varita mágica');
  }

  function doSmartSelect(e) {
    const layer = activeLayer(); if (!layer) return;
    const w = state.doc.width, h = state.doc.height;
    const pt = pointFromEvent(e);
    const sx = clamp(Math.floor(pt.x), 0, w - 1), sy = clamp(Math.floor(pt.y), 0, h - 1);
    renderComposite();
    const so = state.smart || {};
    let source;
    if (so.refLayer === 'specific' && so.refLayerId) {
      const refL = state.doc.layers.find((l) => l.id === so.refLayerId);
      source = (refL && refL.ctx && refL.type !== 'folder') ? refL.ctx.getImageData(0, 0, w, h).data : layer.ctx.getImageData(0, 0, w, h).data;
    } else if (so.refLayer === 'layer') source = layer.ctx.getImageData(0, 0, w, h).data;
    else source = viewCtx.getImageData(0, 0, w, h).data;
    const selData = state.selection ? state.selection.getContext('2d').getImageData(0, 0, w, h).data : null;
    const gapSize = so.gapRecognition === false ? 0 : (so.gapSize == null ? 6 : so.gapSize);
    const mask = buildSmartMask(source, w, h, sx, sy, {
      limit: so.limit, intensity: so.intensity != null ? so.intensity : 28, gapSize,
      excludeUnpainted: so.excludeUnpainted, belowBorder: so.belowBorder, selectionData: selData
    });
    let count = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) count++;
    if (!count) { showToast('No se encontró una zona que seleccionar'); return; }
    const newMask = maskCanvasFromBitmap(mask, w, h);
    combineSelectionMask(newMask, so.mode || 'new');
    showToast(`Selección inteligente creada${gapSize > 0 ? ` · huecos de hasta ${gapSize * 2} px` : ''}`);
  }

  // ---------------------------------------------------------------------------
  // Cuentagotas
  // ---------------------------------------------------------------------------
  function pickColor(e) {
    renderComposite();
    const pt = pointFromEvent(e);
    const x = clamp(Math.floor(pt.x), 0, state.doc.width - 1);
    const y = clamp(Math.floor(pt.y), 0, state.doc.height - 1);
    const d = viewCtx.getImageData(x, y, 1, 1).data;
    if (d[3] === 0) { showToast('Ese punto es transparente'); return; }
    setColor(rgbToHex(d[0], d[1], d[2]));
  }

  // ---------------------------------------------------------------------------
  // UI de capas
  // ---------------------------------------------------------------------------
  function blendLabel(blend) { return BLEND_NAMES[blend] || 'Normal'; }

  function drawFolderThumb(canvasEl, layer, collapsed) {
    if (!canvasEl || !canvasEl.getContext) return;
    const ctx = canvasEl.getContext('2d'); const W = canvasEl.width, H = canvasEl.height;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (layer.visible === false) ctx.globalAlpha = 0.42;
    const x = W * 0.1, y = H * 0.2, w = W * 0.8, h = H * 0.6;
    // pestaña (gris neutro como las carpetas de ibisPaint)
    ctx.fillStyle = '#8f959d';
    ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.quadraticCurveTo(x, y, x + 3, y); ctx.lineTo(x + w * 0.4, y); ctx.quadraticCurveTo(x + w * 0.45, y, x + w * 0.5, y + h * 0.2); ctx.lineTo(x + w, y + h * 0.2); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    // frente
    ctx.fillStyle = collapsed ? '#aeb4bb' : '#c7ccd2';
    ctx.beginPath(); ctx.moveTo(x, y + h * 0.34); ctx.quadraticCurveTo(x, y + h * 0.3, x + 3, y + h * 0.3); ctx.lineTo(x + w - 3, y + h * 0.3); ctx.quadraticCurveTo(x + w, y + h * 0.3, x + w, y + h * 0.34); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(45,52,60,.3)'; ctx.lineWidth = Math.max(1, W / 30); ctx.strokeRect(x, y + h * 0.3, w, h * 0.7);
    // indicador plegado/desplegado
    ctx.strokeStyle = 'rgba(36,43,52,.78)'; ctx.lineWidth = Math.max(1.6, W / 16); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const cx = x + w / 2, cy = y + h * 0.66, a = W * 0.09;
    ctx.beginPath();
    if (collapsed) { ctx.moveTo(cx - a, cy - a * 0.55); ctx.lineTo(cx + a, cy - a * 0.55); ctx.lineTo(cx, cy + a * 0.7); }
    else { ctx.moveTo(cx - a, cy - a * 0.5); ctx.lineTo(cx, cy + a * 0.6); ctx.lineTo(cx + a, cy - a * 0.5); }
    ctx.stroke();
    ctx.restore();
  }
  function drawLayerThumb(layer, canvasEl, row) {
    if (!canvasEl || !canvasEl.getContext) return;
    if (layer.type === 'folder') {
      const key = layer.folder || layer.name;
      drawFolderThumb(canvasEl, layer, !!(row && row.classList.contains('folder-collapsed')) || collapsedFolders.has(key));
      return;
    }
    const ctx = canvasEl.getContext('2d');
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    const lw = layer.canvas.width, lh = layer.canvas.height;
    const scale = Math.min(canvasEl.width / lw, canvasEl.height / lh);
    const dw = lw * scale, dh = lh * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(layer.canvas, (canvasEl.width - dw) / 2, (canvasEl.height - dh) / 2, dw, dh);
  }

  function updateLayerThumbnails() {
    if (!state.doc) return;
    // Con el panel cerrado no hace falta redibujar miniaturas (se actualizan al abrirlo)
    if (el.sidebar && !el.sidebar.classList.contains('open')) return;
    el.layerList.querySelectorAll('.layer-item').forEach((row) => {
      const layer = getLayer(row.dataset.id);
      if (layer) drawLayerThumb(layer, row.querySelector('.layer-thumb'), row);
    });
  }

  function updateActiveLayerThumb() {
    if (!state.doc) return;
    if (el.sidebar && !el.sidebar.classList.contains('open')) return;
    const row = el.layerList.querySelector('.layer-item.active');
    if (!row) return;
    const layer = activeLayer();
    if (layer) drawLayerThumb(layer, row.querySelector('.layer-thumb'), row);
  }

  function updateLayerThumbsDebounced(now = false) {
    if (now) updateLayerThumbnails();
    else {
      const t = performance.now();
      if (t - lastThumbAt > 120) { lastThumbAt = t; updateActiveLayerThumb(); }
    }
  }

  function updateLayerCount() {
    const count = state.doc ? String(state.doc.layers.length) : '0';
    el.layerCount.textContent = count;
    if (el.layerBadge) el.layerBadge.textContent = count;
  }

  function updateActiveLayerSub() {
    const layer = activeLayer();
    const row = el.layerList.querySelector('.layer-item.active');
    if (!layer || !row) return;
    const opEl = row.querySelector('.layer-op'); const blEl = row.querySelector('.layer-blend-label');
    if (opEl) opEl.textContent = Math.round(layer.opacity * 100) + '%';
    if (blEl) blEl.textContent = blendLabel(layer.blend);
    const sub = row.querySelector('.layer-sub');
    if (sub && !opEl) sub.textContent = `${Math.round(layer.opacity * 100)}% · ${blendLabel(layer.blend)}`;
  }
  function layerBadgeInfo(layer) {
    if (!layer) return null;
    if (layer.type === 'text') return { cls: 'text', text: 'T' };
    if (layer.type === '3d') return { cls: 'd3', text: 'cube' };
    if (layer.type === 'vector') return { cls: 'vector', text: 'V' };
    if (layer.type === 'adjust') return { cls: 'adjust', text: 'FX' };
    return null;
  }
  function layerDisplayName(layer, index) {
    if (layer.type === 'text' && layer.textData) {
      const t = String(layer.textData.text || '').split('\n')[0].trim();
      return `${index + 1}: ${t || 'Texto'}`;
    }
    return layer.name;
  }

  function selectLayer(id) {
    if (!state.doc || !getLayer(id)) return;
    state.doc.activeLayerId = id;
    el.layerList.querySelectorAll('.layer-item').forEach((row) => row.classList.toggle('active', row.dataset.id === id));
    updateLayerProperties();
  }

  function notifyAnimLayers(kind) {
    try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: kind || 'structure' } })); } catch (e) {}
  }

  // Normaliza las carpetas: cada capa de tipo 'folder' agrupa a las capas con
  // layer.folder === clave, que quedan contiguas justo debajo de la fila de carpeta.
  function normalizeFolders(doc) {
    if (!doc || !Array.isArray(doc.layers)) return;
    const arr = doc.layers;
    arr.forEach((l) => { if (l.type === 'folder' && !l.folder) l.folder = l.name; });
    const keys = arr.filter((l) => l.type === 'folder').map((l) => l.folder).filter(Boolean);
    const keySet = new Set(keys);
    arr.forEach((l) => { if (l.type !== 'folder' && l.folder && !keySet.has(l.folder)) l.folder = null; });
    const seen = new Set();
    for (const key of keys) {
      if (seen.has(key)) continue; seen.add(key);
      const f = arr.find((l) => l.type === 'folder' && l.folder === key); if (!f) continue;
      const children = arr.filter((l) => l !== f && l.type !== 'folder' && l.folder === key);
      if (!children.length) continue;
      for (const c of children) { const ci = arr.indexOf(c); if (ci >= 0) arr.splice(ci, 1); }
      const fi = arr.indexOf(f);
      arr.splice(fi, 0, ...children);
    }
  }
  function rebuildLayerList() {
    if (!state.doc) return;
    // FLIP: guardar posiciones actuales para animar de forma fluida los cambios de orden
    const prevRects = new Map();
    let allowFlip = true;
    try { allowFlip = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    if (allowFlip && isPanelOpen()) {
      el.layerList.querySelectorAll('.layer-item[data-id]').forEach((row) => {
        const r = row.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) prevRects.set(row.dataset.id, { top: r.top, left: r.left });
      });
    }
    el.layerList.innerHTML = '';
    normalizeFolders(state.doc);
    const layers = state.doc.layers;
    const folderLayers = {};
    layers.forEach((l) => { if (l.type === 'folder') { if (!l.folder) l.folder = l.name; folderLayers[l.folder] = l; } });
    {
      // Capa de selección (como en ibis): miniatura morada y estado «Selección» / «No seleccionado»
      const hasSel = !!state.selection;
      const selRow = document.createElement('div');
      selRow.className = 'layer-item selection-layer-row' + (hasSel ? ' has-selection' : '');
      selRow.title = hasSel ? 'Capa de selección activa (toca para quitar la selección)' : 'Capa de selección: no seleccionado';
      const selThumbWrap = document.createElement('div'); selThumbWrap.className = 'layer-thumb-wrap';
      const th = document.createElement('canvas'); th.className = 'layer-thumb'; th.width = 44; th.height = 44;
      const sctx = th.getContext('2d');
      if (hasSel) {
        sctx.fillStyle = '#6f5be6'; sctx.fillRect(0, 0, 44, 44);
        sctx.fillStyle = '#9b8bff';
        for (let yy = 0; yy < 44; yy += 9) for (let xx = 0; xx < 44; xx += 9) if (((xx / 9 | 0) + (yy / 9 | 0)) % 2 === 0) sctx.fillRect(xx, yy, 9, 9);
        sctx.globalCompositeOperation = 'destination-in';
        const ov = state.selectionOverlay || state.selection;
        if (ov) { try { sctx.drawImage(ov, 0, 0, 44, 44); } catch (e) {} }
      } else {
        sctx.fillStyle = '#a58bff'; sctx.fillRect(0, 0, 44, 44);
        sctx.fillStyle = '#c9b8ff';
        for (let yy = 0; yy < 44; yy += 9) for (let xx = 0; xx < 44; xx += 9) if (((xx / 9 | 0) + (yy / 9 | 0)) % 2 === 0) sctx.fillRect(xx, yy, 9, 9);
      }
      selThumbWrap.appendChild(th);
      const meta = document.createElement('div'); meta.className = 'layer-meta';
      const nm = document.createElement('span'); nm.className = 'layer-name'; nm.textContent = 'Capa de selección';
      const line2 = document.createElement('div'); line2.className = 'layer-line2';
      const selIco = document.createElement('button'); selIco.type = 'button'; selIco.className = 'layer-eye layer-sel-ico'; selIco.title = hasSel ? 'Quitar selección' : 'Capa de selección';
      selIco.innerHTML = `<svg><use href="#i-select-box"></use></svg>`;
      selIco.addEventListener('click', (ev) => { ev.stopPropagation(); if (state.selection) { clearSelection(); showToast('Selección eliminada'); } });
      const stEl = document.createElement('span'); stEl.className = 'layer-sel-state'; stEl.textContent = hasSel ? 'Selección' : 'No seleccionado';
      line2.append(selIco, stEl);
      meta.append(nm, line2);
      selRow.append(selThumbWrap, meta);
      selRow.addEventListener('click', (ev) => { if (ev.target.closest('.layer-eye')) return; if (state.selection) { clearSelection(); showToast('Selección eliminada'); } else showToast('Capa de selección: usa Marco, Lazo o Varita para seleccionar'); });
      el.layerList.appendChild(selRow);
    }

    const toggleFolder = (key) => { if (collapsedFolders.has(key)) collapsedFolders.delete(key); else collapsedFolders.add(key); rebuildLayerList(); };

    // Aplica el movimiento de una capa al soltarla sobre otra fila (reutilizado por ratón y por arrastre táctil).
    // Carpeta abierta = zona de absorción: una capa que se arrastra desde arriba y se suelta
    // sobre la carpeta, entre sus hijas o justo al final de su sección se adjunta a la carpeta.
    const applyLayerDrop = (draggedId, layer, isFolderArg, keyArg, below) => {
      if (!draggedId || draggedId === layer.id) return false;
      const dragged = getLayer(draggedId); if (!dragged) return false;
      const arr = state.doc.layers;
      const before = captureLayerState();
      // Orden visual actual de filas (de arriba a abajo)
      const seq = [];
      for (let i = arr.length - 1; i >= 0; i--) {
        const l = arr[i]; const isF = l.type === 'folder';
        if (!isF && l.folder && folderLayers[l.folder]) continue;
        if (isF) {
          const k = l.folder || l.name;
          const kids = arr.map((x, idx) => ({ x, idx })).filter((o) => o.x !== l && o.x.type !== 'folder' && o.x.folder === k).sort((a, b) => b.idx - a.idx);
          seq.push({ layer: l, isFolder: true, folderKey: k });
          if (!collapsedFolders.has(k)) kids.forEach((o) => seq.push({ layer: o.x, isFolder: false, folderKey: k }));
        } else seq.push({ layer: l, isFolder: false, folderKey: null });
      }
      const ti = seq.findIndex((e) => e.layer === layer);
      if (ti < 0) return false;
      const pos = ti + (below ? 1 : 0);
      let destFolder = null;
      if (dragged.type === 'folder') {
        // Las carpetas se mueven como bloque; no se meten dentro de otra carpeta
        destFolder = null;
      } else if (layer.type === 'folder') {
        if (below) destFolder = layer.folder || layer.name;
      } else if (layer.folder && folderLayers[layer.folder]) {
        destFolder = layer.folder; // soltar sobre una hija de carpeta
      } else {
        // ¿El hueco de inserción cae dentro de la sección de una carpeta abierta?
        let i = pos - 1;
        while (i >= 0) {
          const e = seq[i];
          if (e.isFolder) { destFolder = e.folderKey; break; }
          if (e.folderKey) { destFolder = e.folderKey; i--; continue; }
          break;
        }
      }
      let movedIntoFolder = null, movedOut = false;
      const di = arr.indexOf(dragged); if (di >= 0) arr.splice(di, 1);
      if (destFolder && dragged.type !== 'folder') {
        if (dragged.folder !== destFolder) movedIntoFolder = destFolder;
        dragged.folder = destFolder;
        const folderLayer = arr.find((l) => l.type === 'folder' && (l.folder || l.name) === destFolder);
        if (!folderLayer) { dragged.folder = null; destFolder = null; }
      } else if (dragged.type !== 'folder') {
        if (dragged.folder) movedOut = true;
        dragged.folder = null;
      }
      if (destFolder) {
        const folderLayer = arr.find((l) => l.type === 'folder' && (l.folder || l.name) === destFolder);
        const fi = arr.indexOf(folderLayer);
        if (layer.type === 'folder') {
          arr.splice(Math.max(0, fi), 0, dragged); // primera hija (justo bajo la carpeta en pantalla)
        } else if (layer.folder === destFolder) {
          const ci = arr.indexOf(layer);
          // Soltar encima/antes de una hija: se coloca antes en pantalla; debajo: después
          arr.splice(Math.max(0, Math.min(arr.length, below ? ci : ci + 1)), 0, dragged);
        } else {
          // Hueco al final de la sección de la carpeta: última hija (abajo del todo)
          const childIdxs = arr.map((l, idx) => (l.type !== 'folder' && l.folder === destFolder) ? idx : -1).filter((idx) => idx >= 0);
          const minIdx = childIdxs.length ? Math.min(...childIdxs) : Math.max(0, fi);
          arr.splice(minIdx, 0, dragged);
        }
      } else {
        const t2 = arr.indexOf(layer);
        arr.splice(Math.max(0, Math.min(arr.length, below ? t2 : t2 + 1)), 0, dragged);
      }
      normalizeFolders(state.doc);
      pushStructuralHistory(before);
      renderComposite();
      rebuildLayerList();
      updateLayerThumbnails();
      notifyAnimLayers('structure');
      if (movedIntoFolder) showToast(`Capa movida a la carpeta "${movedIntoFolder}"`);
      else if (movedOut) showToast('Capa sacada de la carpeta');
      return true;
    };

    const buildRow = (layer, i, opts) => {
      opts = opts || {};
      const isFolder = layer.type === 'folder';
      const key = isFolder ? (layer.folder || layer.name) : null;
      const row = document.createElement('div');
      row.className = 'layer-item' + (layer.id === state.doc.activeLayerId ? ' active' : '') + (!layer.visible ? ' hidden-layer' : '') + (opts.inFolder ? ' in-folder' : '')
        + (opts.folderHidden ? ' folder-hidden-child' : '') + (layer.folder && folderLayers[layer.folder] && !isFolder ? ' has-folder' : '')
        + (isFolder ? ' type-folder folder-row' : '') + (layer.type ? ' type-' + layer.type : '') + (layer.clipped ? ' clipped-layer' : '') + (isFolder && opts.collapsed ? ' folder-collapsed' : '');
      row.dataset.id = layer.id;
      row.draggable = true;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', layer.id === state.doc.activeLayerId ? 'true' : 'false');

      // Miniatura / carpeta
      const thumbWrap = document.createElement('div'); thumbWrap.className = 'layer-thumb-wrap';
      const thumb = document.createElement('canvas');
      thumb.className = 'layer-thumb';
      thumb.width = 44; thumb.height = 44;
      thumbWrap.appendChild(thumb);
      if (isFolder) {
        const t = document.createElement('span'); t.className = 'layer-badge layer-badge-folder';
        t.textContent = opts.collapsed ? '▸' : '▾'; t.title = opts.collapsed ? 'Abrir carpeta' : 'Cerrar carpeta';
        thumbWrap.appendChild(t);
        thumbWrap.title = opts.collapsed ? 'Toca para abrir la carpeta' : 'Toca para cerrar la carpeta';
        thumbWrap.addEventListener('click', (ev) => { ev.stopPropagation(); toggleFolder(key); });
      } else {
        const badge = layerBadgeInfo(layer);
        if (badge) {
          const b = document.createElement('span'); b.className = 'layer-badge layer-badge-' + badge.cls;
          if (badge.text === 'cube') b.innerHTML = '<svg><use href="#i-cube"></use></svg>'; else b.textContent = badge.text;
          thumbWrap.appendChild(b);
        }
        if (layer.clipped) {
          const cm = document.createElement('span'); cm.className = 'layer-clip-mark'; cm.title = 'Capa o máscara de recorte'; cm.innerHTML = '<svg><use href="#i-merge-curve"></use></svg>';
          thumbWrap.appendChild(cm);
        }
      }

      const meta = document.createElement('div');
      meta.className = 'layer-meta';
      const nameRow = document.createElement('div'); nameRow.className = 'layer-name-row';
      const name = document.createElement('span');
      name.className = 'layer-name';
      name.textContent = layerDisplayName(layer, i);
      name.contentEditable = 'true';
      name.spellcheck = false;
      name.title = 'Doble clic para renombrar';
      name.addEventListener('focus', () => { name.dataset.original = layer.name; });
      name.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); name.blur(); }
        else if (ev.key === 'Escape') { name.textContent = layerDisplayName(layer, i); name.blur(); }
      });
      name.addEventListener('blur', () => {
        const newName = (name.textContent || '').trim() || (isFolder ? 'Carpeta' : 'Capa');
        if (newName !== layer.name && newName !== layerDisplayName(layer, i)) {
          const before = captureLayerState();
          if (isFolder) {
            const oldKey = layer.folder || layer.name;
            layer.name = newName.slice(0, 48);
            layer.folder = layer.name;
            state.doc.layers.forEach((l) => { if (l !== layer && l.folder === oldKey) l.folder = layer.name; });
            if (collapsedFolders.has(oldKey)) { collapsedFolders.delete(oldKey); collapsedFolders.add(layer.name); }
          } else {
            layer.name = newName.slice(0, 48);
          }
          pushStructuralHistory(before);
          rebuildLayerList();
          updateLayerThumbnails();
          updateLayerProperties();
          notifyAnimLayers('props');
        } else {
          name.textContent = layerDisplayName(layer, i);
        }
      });
      nameRow.appendChild(name);
      if (isFolder) {
        const cnt = document.createElement('span'); cnt.className = 'layer-folder-n';
        const n = opts.childCount || 0; cnt.textContent = String(n); cnt.title = `${n} capa${n === 1 ? '' : 's'} en la carpeta`; cnt.setAttribute('aria-label', cnt.title);
        nameRow.appendChild(cnt);
      }

      const line2 = document.createElement('div'); line2.className = 'layer-line2';
      const eye = document.createElement('button');
      eye.className = 'layer-eye';
      eye.type = 'button';
      eye.title = layer.visible ? (isFolder ? 'Ocultar carpeta' : 'Ocultar capa') : (isFolder ? 'Mostrar carpeta' : 'Mostrar capa');
      eye.innerHTML = `<svg><use href="#${layer.visible ? 'i-eye' : 'i-eye-off'}"></use></svg>`;
      eye.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const before = captureLayerState();
        layer.visible = !layer.visible;
        renderComposite();
        pushStructuralHistory(before);
        rebuildLayerList();
        updateLayerThumbnails();
        notifyAnimLayers('props');
      });
      const stat = document.createElement('div'); stat.className = 'layer-stat';
      const opEl = document.createElement('span'); opEl.className = 'layer-op'; opEl.textContent = Math.round(layer.opacity * 100) + '%';
      const blEl = document.createElement('span'); blEl.className = 'layer-blend-label'; blEl.textContent = blendLabel(layer.blend);
      stat.append(opEl, blEl);
      const grip = document.createElement('span');
      grip.className = 'layer-grip';
      grip.title = isFolder ? 'Arrastra para mover la carpeta; suelta una capa sobre la carpeta para meterla' : 'Arrastra para reordenar (suéltala sobre una carpeta para meterla dentro)';
      grip.textContent = '☰';
      line2.append(eye, stat, grip);
      meta.append(nameRow, line2);

      row.append(thumbWrap, meta);
      row.addEventListener('click', (ev) => {
        if (Date.now() - layerPointerDragAt < 250) return; // acaba de terminar un arrastre con puntero
        if (ev.target.closest('.layer-eye') || ev.target.closest('.layer-name')) return;
        if (ev.target.closest('.layer-thumb-wrap') && isFolder) return; // ya gestionado por thumbWrap (plegar/desplegar)
        selectLayer(layer.id);
      });
      row.addEventListener('dragstart', (ev) => {
        row.classList.add('dragging');
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', layer.id);
      });
      row.addEventListener('dragend', () => { row.classList.remove('dragging'); el.layerList.querySelectorAll('.drag-over').forEach((r) => r.classList.remove('drag-over')); });
      row.addEventListener('dragover', (ev) => { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; row.classList.add('drag-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (ev) => {
        ev.preventDefault();
        row.classList.remove('drag-over');
        const draggedId = ev.dataTransfer.getData('text/plain');
        const rect = row.getBoundingClientRect();
        applyLayerDrop(draggedId, layer, isFolder, key, ev.clientY > rect.top + rect.height / 2);
      });

      // Arrastre con puntero de capas (ratón, lápiz y táctil):
      //  · Ratón / lápiz: pulsa y arrastra desde cualquier zona libre de la fila (o desde el asa ☰) y suelta.
      //  · Táctil: mantén pulsada 0,3 s el asa ☰ y arrastra.
      const bindLayerPointerDrag = (targetEl, isGrip) => {
        targetEl.addEventListener('pointerdown', (ev) => {
          const isTouch = ev.pointerType === 'touch';
          if (ev.pointerType === 'mouse' && ev.button !== 0) return;
          if (!isGrip) {
            if (isTouch) return; // en táctil solo se arrastra desde el asa para no chocar con el desplazamiento
            if (ev.target.closest && ev.target.closest('button, a, input, select, textarea, [contenteditable="true"], .layer-thumb-wrap, .layer-eye, .layer-grip, .layer-folder-n')) return;
          } else {
            ev.stopPropagation();
          }
          const pointerId = ev.pointerId, startX = ev.clientX, startY = ev.clientY;
          const captureEl = isGrip ? grip : row;
          let active = false, targetRow = null, ghost = null, hint = null, timer = 0;
          let lastX = startX, lastY = startY;
          const listEl = el.layerList;
          const prevRowDraggable = row.draggable;
          // Bloquea el arrastre nativo del navegador y la selección de texto mientras se pulsa
          try { row.draggable = false; grip.draggable = false; } catch (e) {}
          if (!isTouch) document.body.classList.add('layer-drag-arming');
          const clearMark = () => { if (targetRow) targetRow.classList.remove('touch-drop-target'); targetRow = null; };
          const updateTarget = () => {
            const under = document.elementFromPoint(lastX, lastY);
            const tr = under && under.closest ? under.closest('#layerList .layer-item[data-id]') : null;
            if (tr !== targetRow) { if (targetRow) targetRow.classList.remove('touch-drop-target'); targetRow = tr; }
            if (targetRow && targetRow !== row) targetRow.classList.add('touch-drop-target');
            if (hint) {
              const tl = targetRow ? getLayer(targetRow.dataset.id) : null;
              hint.textContent = !tl ? 'Arrastra sobre una capa o carpeta'
                : tl.type === 'folder' ? (tl.id === layer.id ? 'Mueve para reordenar' : 'Suelta para meter en la carpeta')
                : (tl.id === layer.id ? 'Mueve para reordenar' : 'Suelta para colocar aquí');
            }
          };
          const cleanup = () => {
            if (timer) { clearTimeout(timer); timer = 0; }
            window.removeEventListener('pointermove', onMove, true);
            window.removeEventListener('pointerup', onUp, true);
            window.removeEventListener('pointercancel', onCancel, true);
            document.body.classList.remove('layer-drag-arming', 'layer-drag-active');
            if (active) {
              layerPointerDragAt = Date.now();
              row.classList.remove('touch-dragging'); clearMark();
              if (ghost) ghost.remove(); if (hint) hint.remove();
              try { captureEl.releasePointerCapture(pointerId); } catch (e) {}
            }
            try { row.draggable = prevRowDraggable; } catch (e) {}
            active = false;
          };
          const begin = () => {
            if (active) return; active = true;
            row.classList.add('touch-dragging');
            document.body.classList.add('layer-drag-active');
            ghost = document.createElement('div'); ghost.className = 'layer-touch-ghost'; ghost.textContent = layerDisplayName(layer, i);
            hint = document.createElement('div'); hint.className = 'layer-touch-hint'; hint.textContent = 'Arrastra sobre una capa o carpeta';
            ghost.style.left = lastX + 'px'; ghost.style.top = lastY + 'px';
            hint.style.left = lastX + 'px'; hint.style.top = lastY + 'px';
            document.body.append(ghost, hint);
            try { captureEl.setPointerCapture(pointerId); } catch (e) {}
            updateTarget();
          };
          const onMove = (e2) => {
            if (e2.pointerId !== pointerId) return;
            lastX = e2.clientX; lastY = e2.clientY;
            if (!active) {
              const dist = Math.hypot(lastX - startX, lastY - startY);
              if (isTouch) { if (dist > 8) cleanup(); return; }
              if (dist <= 5) return;
              begin(); // ratón / lápiz: el arrastre empieza en cuanto se mueve el puntero
            }
            e2.preventDefault();
            if (ghost) { ghost.style.left = lastX + 'px'; ghost.style.top = lastY + 'px'; }
            if (hint) { hint.style.left = lastX + 'px'; hint.style.top = lastY + 'px'; }
            const lr = listEl.getBoundingClientRect();
            if (lastY < lr.top + 40) listEl.scrollTop -= 10; else if (lastY > lr.bottom - 40) listEl.scrollTop += 10;
            updateTarget();
          };
          const finish = (drop) => {
            const tr = targetRow, tx = lastX, ty = lastY;
            cleanup();
            if (!drop || !tr || tr === row) return;
            const tl = getLayer(tr.dataset.id); if (!tl) return;
            const rect = tr.getBoundingClientRect();
            const isF = tl.type === 'folder'; const k = isF ? (tl.folder || tl.name) : null;
            applyLayerDrop(layer.id, tl, isF, k, ty > rect.top + rect.height / 2);
          };
          const onUp = (e2) => {
            if (e2.pointerId !== pointerId) return;
            if (active) e2.preventDefault();
            finish(active);
          };
          const onCancel = (e2) => { if (e2.pointerId === pointerId) cleanup(); };
          if (isTouch) timer = setTimeout(begin, 300);
          window.addEventListener('pointermove', onMove, true);
          window.addEventListener('pointerup', onUp, true);
          window.addEventListener('pointercancel', onCancel, true);
        });
      };
      bindLayerPointerDrag(grip, true);
      bindLayerPointerDrag(row, false);
      return row;
    };

    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      const isFolder = layer.type === 'folder';
      if (!isFolder && layer.folder && folderLayers[layer.folder]) continue; // se pinta con su carpeta
      if (isFolder) {
        const key = layer.folder || layer.name;
        const children = layers.map((l, idx) => ({ l, idx })).filter((x) => x.l !== layer && x.l.type !== 'folder' && x.l.folder === key).sort((a, b) => b.idx - a.idx);
        const collapsed = collapsedFolders.has(key);
        el.layerList.appendChild(buildRow(layer, i, { isFolder: true, childCount: children.length, collapsed }));
        if (!collapsed) children.forEach(({ l, idx }) => el.layerList.appendChild(buildRow(l, idx, { inFolder: true, folderHidden: layer.visible === false })));
      } else {
        el.layerList.appendChild(buildRow(layer, i, {}));
      }
    }
    // Segunda mitad de FLIP: cada fila que cambió de sitio se desliza desde su posición anterior
    if (prevRects.size && typeof Element.prototype.animate === 'function') {
      el.layerList.querySelectorAll('.layer-item[data-id]').forEach((row) => {
        const prev = prevRects.get(row.dataset.id); if (!prev) return;
        const cur = row.getBoundingClientRect();
        const dx = prev.left - cur.left, dy = prev.top - cur.top;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
        try {
          row.classList.add('layer-moving');
          const anim = row.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
            { duration: 320, easing: 'cubic-bezier(.22,.9,.3,1)' }
          );
          const done = () => row.classList.remove('layer-moving');
          anim.addEventListener('finish', done); anim.addEventListener('cancel', done);
        } catch (e) { row.classList.remove('layer-moving'); }
      });
    }
    updateLayerCount();
    updateLayerThumbnails();
  }

  function updateLayerProperties() {
    const layer = activeLayer();
    if (!layer) return;
    el.layerOpacity.value = Math.round(layer.opacity * 100);
    el.layerOpacityVal.textContent = Math.round(layer.opacity * 100) + '%';
    el.layerBlend.value = layer.blend;
    document.dispatchEvent(new CustomEvent('krea:layerprops'));
  }

  function addLayer() {
    if (!state.doc) return;
    const before = captureLayerState();
    const act = activeLayer();
    const layer = makeLayer('Capa ' + (state.doc.layers.length + 1));
    if (act && act.type === 'folder') {
      // Con una carpeta seleccionada, la nueva capa se crea dentro de la carpeta
      layer.folder = act.folder || act.name;
      const fi = state.doc.layers.indexOf(act);
      state.doc.layers.splice(Math.max(0, fi), 0, layer);
    } else {
      if (act && act.folder) layer.folder = act.folder;
      const idx = state.doc.layers.indexOf(act);
      state.doc.layers.splice(idx >= 0 ? idx + 1 : state.doc.layers.length, 0, layer);
    }
    normalizeFolders(state.doc);
    state.doc.activeLayerId = layer.id;
    pushStructuralHistory(before);
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    markDirty();
    notifyAnimLayers('structure');
  }

  function duplicateLayer() {
    if (!state.doc) return;
    const src = activeLayer();
    if (!src) return;
    const before = captureLayerState();
    const arr = state.doc.layers;
    if (src.type === 'folder') {
      // Duplicar carpeta: copia la carpeta y todas sus capas hijas
      const key = src.folder || src.name;
      const names = new Set(arr.filter((l) => l.folder).map((l) => l.folder));
      let newKey = (src.name + ' copia').slice(0, 44); let n = 1;
      while (names.has(newKey)) { n++; newKey = (src.name + ' copia ' + n).slice(0, 44); }
      const fcopy = makeLayer(newKey); fcopy.type = 'folder'; fcopy.folder = newKey;
      const children = arr.filter((l) => l !== src && l.type !== 'folder' && l.folder === key);
      const copies = children.map((c) => {
        const cp = makeLayer(c.name, copyCanvas(c.canvas));
        cp.type = c.type; cp.visible = c.visible; cp.opacity = c.opacity; cp.blend = c.blend;
        cp.clipped = !!c.clipped; cp.alphaLock = !!c.alphaLock; cp.locked = !!c.locked; cp.solo = !!c.solo;
        cp.textData = c.textData ? JSON.parse(JSON.stringify(c.textData)) : null;
        cp.adjust = c.adjust ? JSON.parse(JSON.stringify(c.adjust)) : null;
        cp.model3d = c.model3d ? JSON.parse(JSON.stringify(c.model3d)) : null;
        cp.folder = newKey; return cp;
      });
      const si = arr.indexOf(src);
      arr.splice(si + 1, 0, ...copies, fcopy);
      normalizeFolders(state.doc);
      state.doc.activeLayerId = fcopy.id;
    } else {
      const copy = makeLayer(src.name + ' copia', copyCanvas(src.canvas));
      copy.visible = src.visible; copy.opacity = src.opacity; copy.blend = src.blend;
      copy.clipped = !!src.clipped; copy.folder = src.folder || null;
      copy.type = (src.type === 'text' || src.type === '3d' || src.type === 'adjust' || src.type === 'vector') ? 'raster' : 'raster';
      if (src.clipped) copy.clipped = false;
      const idx = arr.indexOf(src);
      arr.splice(idx + 1, 0, copy);
      normalizeFolders(state.doc);
      state.doc.activeLayerId = copy.id;
    }
    pushStructuralHistory(before);
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    markDirty();
    notifyAnimLayers('structure');
  }

  function deleteLayer() {
    if (!state.doc) return;
    const layer = activeLayer();
    if (!layer) return;
    if (layer.locked) { showToast('La capa está bloqueada.'); return; }
    const arr = state.doc.layers;
    const isFolder = layer.type === 'folder';
    if (!isFolder && arr.length <= 1) { showToast('Debe quedar al menos una capa'); return; }
    const before = captureLayerState();
    const removeIds = new Set([layer.id]);
    if (isFolder) { const key = layer.folder || layer.name; arr.forEach((l) => { if (l !== layer && l.type !== 'folder' && l.folder === key) removeIds.add(l.id); }); }
    const idx = arr.indexOf(layer);
    const remaining = arr.filter((l) => !removeIds.has(l.id));
    const removedChildren = removeIds.size - 1;
    if (!remaining.length) remaining.push(makeLayer('Capa 1'));
    state.doc.layers = remaining;
    normalizeFolders(state.doc);
    const next = remaining[Math.min(idx, remaining.length - 1)] || remaining[remaining.length - 1];
    state.doc.activeLayerId = next.id;
    pushStructuralHistory(before);
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    markDirty();
    notifyAnimLayers('structure');
    if (isFolder) showToast(removedChildren > 0 ? `Carpeta eliminada con ${removedChildren} capa${removedChildren === 1 ? '' : 's'}` : 'Carpeta eliminada');
  }

  function moveLayer(direction) {
    if (!state.doc) return;
    const layer = activeLayer();
    if (!layer) return;
    const arr = state.doc.layers;
    const idx = arr.indexOf(layer);
    const target = idx + direction;
    if (target < 0 || target >= arr.length) return;
    const before = captureLayerState();
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    normalizeFolders(state.doc);
    pushStructuralHistory(before);
    renderComposite();
    rebuildLayerList();
    updateLayerProperties();
    markDirty();
    notifyAnimLayers('structure');
  }

  async function importImageLayer(file) {
    if (!file) return;
    try {
      const img = await loadBlobImage(file);
      const before = captureLayerState();
      const layer = makeLayer(file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Imagen importada');
      const w = state.doc.width, h = state.doc.height;
      const scale = Math.min(w / img.width, h / img.height, 1);
      const dw = Math.max(1, img.width * scale), dh = Math.max(1, img.height * scale);
      layer.ctx.imageSmoothingEnabled = true;
      layer.ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      const idx = state.doc.layers.indexOf(activeLayer());
      state.doc.layers.splice(idx >= 0 ? idx + 1 : state.doc.layers.length, 0, layer);
      state.doc.activeLayerId = layer.id;
      pushStructuralHistory(before);
      renderComposite();
      rebuildLayerList();
      updateLayerProperties();
      updateLayerThumbnails();
      markDirty();
      notifyAnimLayers('structure');
      showToast('Imagen importada como capa');
      try { if (typeof hooks.onLayerImported === 'function') hooks.onLayerImported(layer); } catch (e) {}
      return layer;
    } catch (err) {
      console.error(err);
      showToast('No se pudo importar la imagen');
      return null;
    }
  }

  // Importar una foto como capa: en el APK usa la galería nativa (sin permisos de
  // almacenamiento); en navegador abre el selector de archivos normal.
  function importPhotoAsLayer() {
    try {
      if (window.KreaAndroid && typeof window.KreaAndroid.pickLayerImage === 'function' && window.KreaAndroid.pickLayerImage()) return;
    } catch (e) {}
    if (el.importFile) { el.importFile.value = ''; el.importFile.click(); }
  }

  // ---------------------------------------------------------------------------
  // Galería
  // ---------------------------------------------------------------------------
  function openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
  }

  let galleryTrashMode = false;
  let galleryFolderFilter = 'all';
  let gallerySortMode = 'recent';
  let galleryLastRecords = [];

  function getFolders() {
    try {
      const arr = JSON.parse(localStorage.getItem('krea:folders') || '[]');
      return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x.trim()) : [];
    } catch (e) { return []; }
  }

  function saveFolders(list) {
    try { localStorage.setItem('krea:folders', JSON.stringify(Array.from(new Set(list)))); } catch (e) {}
  }

  function refreshFolderFilterOptions(records) {
    const sel = document.getElementById('galleryFolderFilter');
    if (!sel) return;
    const folders = getFolders();
    const current = galleryFolderFilter;
    const recs = Array.isArray(records) ? records : (galleryLastRecords || []);
    const active = recs.filter((r) => !r.deletedAt);
    const counts = new Map(); let noneCount = 0;
    active.forEach((r) => { if (r.folder) counts.set(r.folder, (counts.get(r.folder) || 0) + 1); else noneCount++; });
    sel.innerHTML = '';
    const all = document.createElement('option'); all.value = 'all'; all.textContent = `Todas las carpetas (${active.length})`; sel.appendChild(all);
    const none = document.createElement('option'); none.value = 'none'; none.textContent = `Sin carpeta (${noneCount})`; sel.appendChild(none);
    for (const f of folders) {
      const o = document.createElement('option'); o.value = f; o.textContent = `${f} (${counts.get(f) || 0})`; sel.appendChild(o);
    }
    sel.value = Array.from(sel.options).some((o) => o.value === current) ? current : 'all';
    galleryFolderFilter = sel.value;
  }

  async function renderGallery() {
    galleryObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    galleryObjectUrls = [];
    el.galleryGrid.innerHTML = '';
    let records = [];
    try { records = await dbGetAll(); } catch (err) { console.error(err); }
    galleryLastRecords = records;
    refreshFolderFilterOptions(records);
    const folders = getFolders();
    const trashBtn = document.getElementById('galleryTrashBtn');
    if (trashBtn) {
      trashBtn.classList.toggle('active', galleryTrashMode);
      trashBtn.querySelector('span').textContent = galleryTrashMode ? 'Volver a galería' : 'Papelera';
    }
    const folderSel = document.getElementById('galleryFolderFilter');
    if (folderSel) folderSel.disabled = galleryTrashMode;
    const anyDeleted = records.some((r) => r.deletedAt);
    let visible = records.filter((r) => galleryTrashMode ? !!r.deletedAt : !r.deletedAt);
    if (!galleryTrashMode && galleryFolderFilter !== 'all') {
      visible = visible.filter((r) => galleryFolderFilter === 'none' ? !r.folder : r.folder === galleryFolderFilter);
    }
    if (gallerySortMode === 'oldest') visible.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
    else if (gallerySortMode === 'name') visible.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es', { numeric: true }));
    else visible.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    el.galleryCount.textContent = `${visible.length} proyecto${visible.length === 1 ? '' : 's'}`;
    el.galleryEmpty.classList.toggle('hidden', visible.length > 0);
    if (!visible.length) {
      const emptyP = el.galleryEmpty.querySelector('p');
      const emptyH = el.galleryEmpty.querySelector('h3');
      if (galleryTrashMode) {
        if (emptyH) emptyH.textContent = 'Papelera vacía';
        if (emptyP) emptyP.textContent = 'Las obras que elimines aparecerán aquí para poder recuperarlas localmente.';
      } else {
        if (emptyH) emptyH.textContent = 'Aún no hay proyectos';
        if (emptyP) emptyP.textContent = 'Crea tu primer lienzo y empieza a dibujar. Todo quedará guardado en tu galería local.';
      }
    }
    for (const record of visible) {
      const card = document.createElement('article');
      card.className = 'gallery-card';
      card.dataset.recordId = record.id;
      const wrap = document.createElement('div');
      wrap.className = 'gallery-thumb-wrap';
      const img = document.createElement('img');
      img.alt = record.name || 'Proyecto';
      if (record.thumb) {
        const url = URL.createObjectURL(record.thumb);
        galleryObjectUrls.push(url);
        img.src = url;
      }
      wrap.appendChild(img);
      if (!galleryTrashMode) wrap.addEventListener('click', () => openProjectRecord(record));

      const info = document.createElement('div');
      info.className = 'gallery-info';
      const title = document.createElement('div');
      title.className = 'gallery-title';
      title.textContent = record.name || 'Sin título';
      const meta = document.createElement('div');
      meta.className = 'gallery-meta';
      meta.textContent = `${record.width} × ${record.height}${record.dpi ? ' · ' + record.dpi + ' dpi' : ''} · ${formatDate(record.updatedAt)}`;
      info.append(title, meta);

      if (!galleryTrashMode) {
        const fsel = document.createElement('select');
        fsel.className = 'gallery-folder-select';
        fsel.title = 'Mover a carpeta';
        const optNone = document.createElement('option'); optNone.value = ''; optNone.textContent = 'Sin carpeta';
        fsel.appendChild(optNone);
        for (const f of folders) { const o = document.createElement('option'); o.value = f; o.textContent = f; fsel.appendChild(o); }
        fsel.value = record.folder || '';
        fsel.addEventListener('click', (ev) => ev.stopPropagation());
        fsel.addEventListener('change', async () => {
          const updated = { ...record, folder: fsel.value || null, updatedAt: record.updatedAt };
          try { await dbPut(updated); showToast('Proyecto movido de carpeta'); if (galleryFolderFilter !== 'all') await renderGallery(); } catch (e) { showToast('No se pudo mover'); }
        });
        info.appendChild(fsel);
      }

      const actions = document.createElement('div');
      actions.className = 'gallery-actions';
      if (galleryTrashMode) {
        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'btn small primary';
        restoreBtn.type = 'button';
        restoreBtn.innerHTML = '<svg><use href="#i-restore"></use></svg><span>Restaurar</span>';
        restoreBtn.addEventListener('click', async () => {
          const updated = { ...record, deletedAt: null, updatedAt: Date.now() };
          try { await dbPut(updated); await renderGallery(); showToast('Proyecto restaurado'); } catch (e) { showToast('No se pudo restaurar'); }
        });
        const purgeBtn = document.createElement('button');
        purgeBtn.className = 'icon-btn danger';
        purgeBtn.type = 'button';
        purgeBtn.title = 'Eliminar definitivamente';
        purgeBtn.innerHTML = '<svg><use href="#i-trash"></use></svg>';
        purgeBtn.addEventListener('click', async () => {
          const ok = window.KreaUI && window.KreaUI.askConfirm
            ? await window.KreaUI.askConfirm(`¿Eliminar definitivamente "${record.name || 'Sin título'}"? Esta acción no se puede deshacer.`, { title: 'Eliminar proyecto', okText: 'Eliminar', danger: true })
            : confirm(`¿Eliminar definitivamente "${record.name || 'Sin título'}"? Esta acción no se puede deshacer.`);
          if (!ok) return;
          try { await dbDelete(record.id); await renderGallery(); showToast('Proyecto eliminado definitivamente'); } catch (e) { showToast('No se pudo eliminar'); }
        });
        actions.append(restoreBtn, purgeBtn);
      } else {
        const openBtn = document.createElement('button');
        openBtn.className = 'btn small primary';
        openBtn.type = 'button';
        openBtn.textContent = 'Abrir';
        openBtn.addEventListener('click', () => openProjectRecord(record));
        const dupBtn = document.createElement('button');
        dupBtn.className = 'icon-btn';
        dupBtn.type = 'button';
        dupBtn.title = 'Duplicar';
        dupBtn.innerHTML = '<svg><use href="#i-copy"></use></svg>';
        dupBtn.addEventListener('click', async () => {
          const copy = { ...record, id: uid(), name: (record.name || 'Sin título') + ' copia', updatedAt: Date.now(), deletedAt: null };
          try { await dbPut(copy); await renderGallery(); showToast('Proyecto duplicado'); } catch (err) { showToast('No se pudo duplicar'); }
        });
        const renameBtn = document.createElement('button');
        renameBtn.className = 'icon-btn';
        renameBtn.type = 'button';
        renameBtn.title = 'Renombrar';
        renameBtn.textContent = '✎';
        renameBtn.addEventListener('click', async () => {
          const next = window.KreaUI && window.KreaUI.askText
            ? await window.KreaUI.askText({ title: 'Renombrar proyecto', message: 'Nuevo nombre del proyecto:', value: record.name || 'Sin título', okText: 'Guardar', maxLength: 60 })
            : prompt('Nuevo nombre del proyecto:', record.name || 'Sin título');
          if (next === null) return;
          const clean = next.trim();
          if (!clean) return;
          const updated = { ...record, name: clean.slice(0, 60), updatedAt: Date.now() };
          try {
            await dbPut(updated);
            if (state.currentProjectId === record.id && state.doc) { state.doc.name = updated.name; updateHeader(); }
            await renderGallery();
          } catch (err) { showToast('No se pudo renombrar'); }
        });
        const delBtn = document.createElement('button');
        delBtn.className = 'icon-btn danger';
        delBtn.type = 'button';
        delBtn.title = 'Mover a la papelera';
        delBtn.innerHTML = '<svg><use href="#i-trash"></use></svg>';
        delBtn.addEventListener('click', async () => {
          const updated = { ...record, deletedAt: Date.now(), updatedAt: Date.now() };
          try {
            await dbPut(updated);
            if (state.currentProjectId === record.id) { try { localStorage.removeItem('krea:lastProject'); } catch (e) {} }
            await renderGallery();
            showToast('Proyecto movido a la papelera');
          } catch (err) { showToast('No se pudo eliminar'); }
        });
        actions.append(openBtn, dupBtn, renameBtn, delBtn);
      }
      card.append(wrap, info, actions);
      el.galleryGrid.appendChild(card);
    }
    if (trashBtn) {
      // el botón de papelera alterna entre galería y papelera
    }
  }

  async function openGallery() {
    // La galería no muestra el círculo de carga: este aparece solo al abrir/crear un lienzo.
    await renderGallery();
    openDialog(el.galleryDialog);
  }

  async function openProjectRecord(record) {
    try {
      if (state.dirty && state.doc) { try { await saveProject(true); } catch (e) {} }
      const t0 = performance.now();
      await loadProjectRecord(record);
      if (el.galleryDialog.open) el.galleryDialog.close();
      openEditorScreen();
      const elapsed = (performance.now() - t0) / 1000;
      showToast(`Proyecto "${state.doc.name}" abierto en ${elapsed.toFixed(2)} s`);
    } catch (err) {
      console.error(err);
      showToast('No se pudo abrir el proyecto');
    }
  }

  async function loadProjectRecord(record) {
    const doc = {
      id: record.id, name: record.name || 'Sin título', width: clamp(record.width || 1024, 1, MAX_DIM),
      height: clamp(record.height || 1024, 1, MAX_DIM), background: record.background || null,
      bgTexture: (record.bgTexture && record.bgTexture.id && record.bgTexture.id !== 'none') ? { id: record.bgTexture.id, strength: clamp(+record.bgTexture.strength || 45, 0, 100) } : null,
      dpi: record.dpi || 96,
      layers: [], activeLayerId: record.activeLayerId || null, patternBrush: !!record.patternBrush, pixelArt: record.pixelArt || null
    };
    state.doc = doc;
    for (const l of record.layers || []) {
      const layer = makeLayer(l.name || 'Capa');
      layer.id = l.id || uid();
      layer.visible = l.visible !== false;
      layer.opacity = typeof l.opacity === 'number' ? clamp(l.opacity, 0, 1) : 1;
      layer.blend = l.blend in BLEND_NAMES ? l.blend : 'source-over';
      layer.clipped = !!l.clipped;
      layer.alphaLock = !!l.alphaLock;
      layer.locked = !!l.locked;
      layer.solo = !!l.solo;
      layer.type = l.type || 'raster';
      layer.model3d = l.model3d || null;
      layer.textData = l.textData || null;
      layer.adjust = l.adjust || null;
      layer.vectorPaths = Array.isArray(l.vectorPaths) ? JSON.parse(JSON.stringify(l.vectorPaths)) : null;
      layer.folder = l.folder || null;
      if (l.blob) {
        try {
          const img = await loadBlobImage(l.blob);
          layer.ctx.drawImage(img, 0, 0, doc.width, doc.height);
        } catch (err) { console.warn('Capa dañada', err); }
      }
      doc.layers.push(layer);
    }
    if (!doc.layers.length) doc.layers.push(makeLayer('Capa 1'));
    if (!doc.layers.some((l) => l.id === doc.activeLayerId)) doc.activeLayerId = doc.layers[doc.layers.length - 1].id;

    state.currentProjectId = record.id;
    try { localStorage.setItem('krea:lastProject', record.id); } catch (e) {}
    state.selection = null; state.selectionOverlay = null;
    state.undoStack.length = 0; state.redoStack.length = 0;
    setupCanvasBacking();
    fitCanvas();
    updateSelectionState();
    rebuildLayerList();
    updateLayerProperties();
    updateHistoryButtons();
    updateHeader();
    renderComposite();
    try { setTimeout(() => { window.Krea3D && window.Krea3D.rerenderAll && window.Krea3D.rerenderAll(); window.KreaText && window.KreaText.rerenderAll && window.KreaText.rerenderAll(); }, 0); } catch (e) {}
    // Restaurar los cuadros de animación guardados en el proyecto (o limpiar los del proyecto anterior)
    try {
      if (window.KreaIO && typeof window.KreaIO.restoreAnimation === 'function') {
        if (record.anim) await window.KreaIO.restoreAnimation(record.anim);
        else if (typeof window.KreaIO.resetAnimation === 'function') window.KreaIO.resetAnimation();
      }
    } catch (err) { console.warn('Animación del proyecto:', err); }
    try {
      if (window.KreaIO && typeof window.KreaIO.loadFreeCanvasData === 'function') await window.KreaIO.loadFreeCanvasData(record.freeCanvas || null);
      if (window.KreaIO && typeof window.KreaIO.setFreeCanvas === 'function') window.KreaIO.setFreeCanvas(!!record.freeCanvasOn && !!record.freeCanvas, { silent: true, force: true });
    } catch (err) {}
    try { if (window.KreaPixelArt) window.KreaPixelArt.applyFromDoc(doc); } catch (err) {}
    markClean();
    try { scheduleWasmPrewarm(450); } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // Nuevo proyecto
  // ---------------------------------------------------------------------------
  function openNewDialog() {
    el.newName.value = 'Sin título';
    el.newWidth.value = 1024;
    el.newHeight.value = 1024;
    if (el.newDpi) el.newDpi.value = 96;
    const white = document.querySelector('input[name="newBg"][value="white"]');
    if (white) white.checked = true;
    // Abrir primero el diálogo (respuesta inmediata); el resto se actualiza tras pintar.
    openDialog(el.newDialog);
    requestAnimationFrame(() => setTimeout(() => {
      try {
        const nf = document.getElementById('newFolder');
        if (nf) {
          const folders = getFolders();
          nf.innerHTML = '<option value="">Sin carpeta</option>' + folders.map((f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join('');
          nf.value = (galleryFolderFilter && galleryFolderFilter !== 'all' && galleryFolderFilter !== 'none') ? galleryFolderFilter : '';
        }
        if (typeof window.__kreaBeforeNewDialog === 'function') { try { window.__kreaBeforeNewDialog(); } catch (e) {} }
        el.presetGrid.querySelectorAll('.preset').forEach((p) => p.classList.toggle('active', p.dataset.w === '1024' && p.dataset.h === '1024'));
      } catch (e) {}
    }, 0));
  }

  async function createProjectFromDialog() {
    const w = clamp(parseInt(el.newWidth.value, 10) || 1024, 1, MAX_DIM);
    const h = clamp(parseInt(el.newHeight.value, 10) || 1024, 1, MAX_DIM);
    const dpi = clamp(parseInt(el.newDpi ? el.newDpi.value : 96, 10) || 96, 1, 1200);
    const name = (el.newName.value || '').trim().slice(0, 60) || 'Sin título';
    const bg = document.querySelector('input[name="newBg"]:checked');
    const bgValue = bg ? bg.value : 'white';
    const background = bgValue === 'transparent' ? null : (bgValue === 'dark' ? '#0b1020' : '#ffffff');
    const folderSel = document.getElementById('newFolder'); const folder = folderSel ? folderSel.value : '';
    el.newDialog.close();
    const t0 = performance.now();
    try {
      bootRestoreToken++; state._bootRestoreCancelled = true;
      if (state.doc && state.dirty) { try { saveProject(true); } catch (e) {} }
      // Crear en memoria y abrir el editor al instante; el guardado va en segundo plano.
      await newDocument({ name, width: w, height: h, background, dpi, persist: false });
      openEditorScreen();
      if (typeof window.__kreaAfterCreate === 'function') { try { await window.__kreaAfterCreate(folder); } catch (e) {} }
      const elapsed = (performance.now() - t0) / 1000;
      showToast(`Lienzo creado en ${elapsed.toFixed(2)} s. Ya puedes dibujar.`);
      setSaveStatus('saving', 'Guardando…');
      setTimeout(async () => {
        try {
          await saveProject(true);
          if (folder) { const rec = await dbGet(state.currentProjectId); if (rec) { rec.folder = folder; await dbPut(rec); refreshFolderFilterOptions(); } }
        } catch (e) {}
      }, 60);
    } catch (err) {
      console.error(err); showToast('No se pudo crear el lienzo');
    }
  }

  // ---------------------------------------------------------------------------
  // Exportar
  // ---------------------------------------------------------------------------
  function openExportDialog() {
    if (!state.doc) return;
    el.exportName.value = slugify(state.doc.name);
    el.exportInfo.textContent = `Se exportará a la resolución completa del lienzo: ${state.doc.width} × ${state.doc.height} px.`;
    openDialog(el.exportDialog);
  }

  async function doExport() {
    if (!state.doc) return;
    const format = el.exportFormat.value;
    const base = slugify(el.exportName.value || state.doc.name || 'krea');
    const doc = state.doc;
    const transparent = format === 'png-alpha';
    const canvas = composeDocumentCanvas(doc.width, doc.height, {
      includeBackground: !transparent,
      overrideBg: transparent ? null : (doc.background || '#ffffff')
    });
    let type = 'image/png', ext = 'png', quality;
    if (format === 'jpeg') { type = 'image/jpeg'; ext = 'jpg'; quality = 0.92; }
    else if (format === 'webp') { type = 'image/webp'; ext = 'webp'; quality = 0.92; }
    try {
      const blob = await canvasToBlob(canvas, type, quality);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      el.exportDialog.close();
      showToast(`Exportado como ${base}.${ext}`);
    } catch (err) {
      console.error(err);
      showToast('No se pudo exportar la imagen');
    }
  }

  // ---------------------------------------------------------------------------
  // Eventos de UI
  // ---------------------------------------------------------------------------
  function bindEvents() {
    el.toolButtons.forEach((btn) => btn.addEventListener('click', () => {
      setTool(btn.dataset.tool);
      if (btn.closest('.tool-palette') && window.innerWidth <= 900) closeToolPalette();
    }));
    el.undoBtn.addEventListener('click', undo);
    el.redoBtn.addEventListener('click', redo);
    if (el.undoBtnBottom) el.undoBtnBottom.addEventListener('click', undo);
    if (el.redoBtnBottom) el.redoBtnBottom.addEventListener('click', redo);
    if (el.quickSwapBtn) el.quickSwapBtn.addEventListener('click', () => swapTool());

    el.view.addEventListener('pointerdown', onPointerDown);
    el.view.addEventListener('pointermove', onPointerMove);
    el.view.addEventListener('pointerup', onPointerUp);
    el.view.addEventListener('pointercancel', onPointerCancel);
    el.view.addEventListener('pointerleave', () => { hoverPoint = null; fakeCursorHide(); });
    el.view.addEventListener('contextmenu', (e) => e.preventDefault());
    // Evitar que el navegador haga zoom de la interfaz al pellizcar sobre el editor
    document.addEventListener('gesturestart', (e) => { if (!el.editorScreen.classList.contains('hidden')) e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturechange', (e) => { if (!el.editorScreen.classList.contains('hidden')) e.preventDefault(); }, { passive: false });
    document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && !el.editorScreen.classList.contains('hidden')) e.preventDefault(); }, { passive: false });
    el.stage.addEventListener('dblclick', (e) => { if ((e.ctrlKey || e.metaKey) && !el.editorScreen.classList.contains('hidden')) { resetViewTransform(); } });
    // Pellizco en touchpad / Ctrl+rueda: zoom del LIENZO manteniendo la interfaz fija
    const zoomAtPoint = (newZoom, cx, cy, defer) => {
      newZoom = clamp(newZoom, VIEW_MIN_ZOOM, viewMaxZoom());
      if (Math.abs(newZoom - viewZoom) < 0.0005) return;
      const base = stageBaseCenter();
      const ratio = newZoom / viewZoom;
      viewPanX = cx - base.x - ratio * (cx - base.x - viewPanX);
      viewPanY = cy - base.y - ratio * (cy - base.y - viewPanY);
      viewZoom = newZoom;
      if (!defer) scheduleApplyViewTransform();
    };
    el.editorScreen.addEventListener('wheel', (e) => {
      if (el.editorScreen.classList.contains('hidden')) return;
      if (window.KreaCanvas && typeof window.KreaCanvas.cropActive === 'function' && window.KreaCanvas.cropActive()) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const tgt = e.target;
      if (tgt && tgt.closest && tgt.closest('#referenceWindow, dialog, .sidebar, .popup-panel, .tool-palette, .home-screen, .quick-strip, .bottombar, .editor-topbar, #cropToolSheet, #cropLayer, #transformSheet')) return;
      // Rueda del ratón sobre el lienzo/área de trabajo: zoom directo (sin Ctrl).
      // Ctrl+rueda y gesto de touchpad siguen haciendo zoom desde cualquier zona del lienzo.
      const overCanvas = !!(tgt && tgt.closest && tgt.closest('#workspace, .stage-wrap, #canvasStage, #viewCanvas, #overlayCanvas, #gridCanvas'));
      if (!ctrl && !overCanvas) return;
      e.preventDefault();
      if (e.shiftKey && !ctrl) {
        // Mayús + rueda: rotación fluida de la vista alrededor del cursor (PC/touchpad).
        const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        const d = clamp(raw, -100, 100);
        rotateAtPoint(viewRot + d * 0.06, e.clientX, e.clientY, true);
        return;
      }
      const delta = clamp(e.deltaY, -100, 100);
      const speed = ctrl ? 0.0032 : 0.002;
      zoomAtPoint(viewZoom * Math.exp(-delta * speed), e.clientX, e.clientY);
    }, { passive: false });
    // Safari (trackpad): GestureEvent scale + rotation
    let safariPinchBase = null, safariRotBase = null;
    el.editorScreen.addEventListener('gesturestart', (e) => { if (el.editorScreen.classList.contains('hidden')) return; e.preventDefault(); safariPinchBase = viewZoom; safariRotBase = viewRot; });
    el.editorScreen.addEventListener('gesturechange', (e) => {
      if (el.editorScreen.classList.contains('hidden')) return;
      e.preventDefault();
      if (safariPinchBase == null) return;
      const rect = el.stage.getBoundingClientRect();
      const cx = (typeof e.clientX === 'number' && e.clientX) ? e.clientX : (rect.left + rect.width / 2);
      const cy = (typeof e.clientY === 'number' && e.clientY) ? e.clientY : (rect.top + rect.height / 2);
      zoomAtPoint(safariPinchBase * (e.scale || 1), cx, cy, true);
      if (safariRotBase != null && typeof e.rotation === 'number' && Math.abs(e.rotation) > 0.001) {
        rotateAtPoint(safariRotBase + e.rotation, cx, cy, true);
      }
    }, { passive: false });
    el.editorScreen.addEventListener('gestureend', () => { safariPinchBase = null; safariRotBase = null; });

    // =====================================================================
    // Gestos táctiles unificados (lienzo + exterior):
    //  - 1 dedo dentro del lienzo: dibuja (flujo normal de el.view).
    //  - 1 dedo fuera del lienzo (zona gris): arrastra/panea el lienzo.
    //  - 2+ dedos en cualquier combinación (ambos dentro, ambos fuera o uno dentro
    //    y otro fuera): zoom, paneo y rotación fluidos; el gesto continúa mientras
    //    los dedos sigan apoyados. Toque de 2/3 dedos = deshacer/rehacer.
    // =====================================================================
    {
      const gesturePts = new Map();
      const gesture = { active: false, start: 0, maxCount: 0, moved: false, pinch: null };
      let panTouch = null;
      let touchBlockUntilEmpty = false;
      const uiBlockSel = '.editor-topbar, .bottombar, .quick-strip, .sidebar, dialog, .popup-panel, .anim-bar, .ref-window, .fill-bar, #selectionStatus, .selection-pill, .exit-zen-btn, .home-screen, .aclip-pop, .tool-palette.open, .vector-bar, #transformSheet, #cropToolSheet, #cropLayer, .toast, .lp-pop, .brush-more-menu';
      const isUiBlocked = (t) => !t || !t.closest || !!t.closest(uiBlockSel);
      const isInsideCanvas = (t) => !!(t && t.closest && t.closest('#canvasStage, #viewCanvas, #overlayCanvas, #gridCanvas, #freeCanvas'));
      const firstTwo = () => { const arr = [...gesturePts.values()]; return arr.length >= 2 ? [arr[0], arr[1]] : null; };
      const baselinePinch = () => {
        const two = firstTwo(); if (!two) return;
        const [a, b] = two;
        const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const rect = el.stage.getBoundingClientRect();
        gesture.pinch = {
          started: false, startDist: dist, zoom0: viewZoom, panX0: viewPanX, panY0: viewPanY,
          rot0: viewRot, centerX0: cx, centerY0: cy, angle0: ang, fDist: dist, fAng: ang, lastAng: ang, totalAng: 0,
          baseCx: (rect.left + rect.right) / 2 - viewPanX, baseCy: (rect.top + rect.bottom) / 2 - viewPanY
        };
      };
      const updatePinch = () => {
        const two = firstTwo(); if (!two || !gesture.pinch) return false;
        const [a, b] = two;
        const g = gesture.pinch;
        const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        let dRaw = ang - g.angle0;
        if (dRaw > Math.PI) dRaw -= Math.PI * 2; else if (dRaw < -Math.PI) dRaw += Math.PI * 2;
        const movedDist = Math.abs(dist - g.startDist), movedAng = Math.abs(dRaw) * 180 / Math.PI;
        const movedCenter = Math.hypot(cx - g.centerX0, cy - g.centerY0);
        if (!g.started) {
          if (movedDist < 4 && movedAng < 2 && movedCenter < 4) return false;
          gesture.moved = true;
          baselinePinch();
          gesture.pinch.started = true;
          return true;
        }
        g.fDist = dist;
        let dAng = ang - (g.lastAng == null ? g.angle0 : g.lastAng);
        if (dAng > Math.PI) dAng -= Math.PI * 2; else if (dAng < -Math.PI) dAng += Math.PI * 2;
        g.lastAng = ang;
        g.totalAng = (g.totalAng || 0) + dAng;
        const dRot = g.totalAng;
        const ratioRaw = clamp(g.fDist / g.startDist, 0.05, 20);
        const newZoom = clamp(g.zoom0 * Math.pow(ratioRaw, 0.94), VIEW_MIN_ZOOM, viewMaxZoom());
        const newRot = g.rot0 + dRot * 180 / Math.PI;
        const ratio = newZoom / g.zoom0;
        const v0x = g.centerX0 - g.baseCx - g.panX0, v0y = g.centerY0 - g.baseCy - g.panY0;
        const cD = Math.cos(dRot), sD = Math.sin(dRot);
        viewZoom = newZoom; viewRot = newRot;
        viewPanX = cx - g.baseCx - ratio * (v0x * cD - v0y * sD);
        viewPanY = cy - g.baseCy - ratio * (v0x * sD + v0y * cD);
        applyGestureView();
        return true;
      };
      el.workspace.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') return;
        if (el.editorScreen.classList.contains('hidden')) return;
        if (isUiBlocked(e.target)) return;
        gesturePts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (gesturePts.size >= 2) {
          panTouch = null;
          if (!gesture.active) { gesture.active = true; gesture.start = performance.now(); gesture.maxCount = gesturePts.size; gesture.moved = false; }
          else gesture.maxCount = Math.max(gesture.maxCount, gesturePts.size);
          touchPoints.clear(); if (touchGesture) touchGesture = null;
          cancelActiveTouchInteraction();
          try { document.dispatchEvent(new CustomEvent('krea:cancelFreeDraw')); } catch (err) {}
          baselinePinch();
          e.preventDefault(); e.stopPropagation();
          try { e.stopImmediatePropagation(); } catch (err) {}
          return;
        }
        // Un solo dedo: si toca fuera del lienzo (zona de trabajo), arrastra el lienzo.
        if (!touchBlockUntilEmpty && !isInsideCanvas(e.target)) {
          panTouch = { id: e.pointerId, x: e.clientX, y: e.clientY };
          e.preventDefault(); e.stopPropagation();
        }
      }, true);
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'touch') return;
        if (!gesturePts.has(e.pointerId)) return;
        gesturePts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (gesture.active && gesturePts.size >= 2) {
          if (gesture.pinch) updatePinch();
          e.preventDefault(); e.stopPropagation();
          try { e.stopImmediatePropagation(); } catch (err) {}
          return;
        }
        if (panTouch && panTouch.id === e.pointerId && gesturePts.size === 1 && !touchBlockUntilEmpty) {
          const dx = e.clientX - panTouch.x, dy = e.clientY - panTouch.y;
          panTouch.x = e.clientX; panTouch.y = e.clientY;
          if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) { viewPanX += dx; viewPanY += dy; applyGestureView(); }
          e.preventDefault(); e.stopPropagation();
          try { e.stopImmediatePropagation(); } catch (err) {}
        }
      }, true);
      const endGesturePointer = (e) => {
        if (e.pointerType !== 'touch') return;
        if (!gesturePts.has(e.pointerId)) return;
        gesturePts.delete(e.pointerId);
        if (gesture.active) {
          let handled = false;
          if (gesturePts.size === 0) {
            const dur = performance.now() - gesture.start;
            const moved = gesture.moved, count = gesture.maxCount;
            gesture.active = false; gesture.pinch = null; panTouch = null; touchBlockUntilEmpty = false;
            finishGestureView();
            lastTouchGestureAt = performance.now();
            if (!moved && dur < 650 && state.gestures && e.type !== 'pointercancel') {
              if (count === 2 && state.gestureUndo2 !== false) { undo(); if (state.showUndoMsg !== false) showToast('Deshacer (gesto de 2 dedos)'); }
              else if (count >= 3 && state.gestureRedo3 !== false) { redo(); if (state.showUndoMsg !== false) showToast('Rehacer (gesto de 3 dedos)'); }
            }
            handled = true;
          } else {
            touchBlockUntilEmpty = true;
            if (gesturePts.size >= 2) baselinePinch(); else gesture.pinch = null;
            handled = true;
          }
          if (handled) { e.preventDefault(); e.stopPropagation(); try { e.stopImmediatePropagation(); } catch (err) {} return; }
        }
        if (panTouch && panTouch.id === e.pointerId) {
          panTouch = null;
          if (gesturePts.size === 0) { touchBlockUntilEmpty = false; finishGestureView(); lastTouchGestureAt = performance.now(); }
          else touchBlockUntilEmpty = true;
          e.preventDefault(); e.stopPropagation();
          try { e.stopImmediatePropagation(); } catch (err) {}
        }
      };
      window.addEventListener('pointerup', endGesturePointer, true);
      window.addEventListener('pointercancel', endGesturePointer, true);
    }

    el.colorInput.addEventListener('input', () => setColor(el.colorInput.value));
    PALETTE.forEach((color) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = color;
      b.title = color;
      b.addEventListener('click', () => setColor(color));
      el.palette.appendChild(b);
    });

    el.optSize.addEventListener('input', () => { const o = currentBrushOptions(); o.size = clampBrushSize(o, +el.optSize.value); clearActivePreset(); updateBrushOutputs(); });
    el.optOpacity.addEventListener('input', () => { currentBrushOptions().opacity = +el.optOpacity.value / 100; clearActivePreset(); updateBrushOutputs(); });
    el.optHardness.addEventListener('input', () => { currentBrushOptions().hardness = +el.optHardness.value / 100; clearActivePreset(); updateBrushOutputs(); });
    el.optStabilizer.addEventListener('input', () => { currentBrushOptions().stabilizer = +el.optStabilizer.value; clearActivePreset(); updateBrushOutputs(); });
    el.optPressure.addEventListener('change', () => { currentBrushOptions().pressure = el.optPressure.checked; clearActivePreset(); });

    // Sliders rápidos: respuesta inmediata en el control y el readout; el repintado
    // pesado (panel, overlay) se agrupa en un solo rAF por frame.
    let quickSliderRaf = 0;
    const flushQuickSlider = () => {
      quickSliderRaf = 0;
      try { syncToolSliders(); } catch (e) {}
    };
    const scheduleQuickSlider = () => { if (!quickSliderRaf) quickSliderRaf = requestAnimationFrame(flushQuickSlider); };
    if (el.qSize) el.qSize.addEventListener('input', () => {
      const o = currentBrushOptions(); o.size = clampBrushSize(o, +el.qSize.value); clearActivePreset();
      const txt = (Math.round(o.size * 10) / 10).toFixed(1);
      if (el.sizeCircleVal && el.sizeCircleVal.textContent !== txt) el.sizeCircleVal.textContent = txt;
      const qv = document.getElementById('qsSizeVal'); if (qv && qv.textContent !== txt) qv.textContent = txt;
      const sb = brushSizeBounds ? brushSizeBounds(o) : { mn: 0.3, mx: 220 };
      el.qSize.style.setProperty('--fill', clamp((o.size - sb.mn) / Math.max(1, sb.mx - sb.mn) * 100, 0, 100).toFixed(1) + '%');
      scheduleQuickSlider();
    });
    if (el.qOpacity) el.qOpacity.addEventListener('input', () => {
      const o = currentBrushOptions(); o.opacity = clamp((+el.qOpacity.value || 1) / 100, 0.01, 1); clearActivePreset();
      const op = String(Math.round(o.opacity * 100));
      const qv = document.getElementById('qsOpacityVal'); if (qv && qv.textContent !== op) qv.textContent = op;
      el.qOpacity.style.setProperty('--fill', clamp(+op, 0, 100) + '%');
      scheduleQuickSlider();
    });
    if (el.qSizeMinus) el.qSizeMinus.addEventListener('click', () => adjustQuickSize(-brushSizeStep(currentBrushOptions().size)));
    if (el.qSizePlus) el.qSizePlus.addEventListener('click', () => adjustQuickSize(brushSizeStep(currentBrushOptions().size)));
    if (el.qOpacityMinus) el.qOpacityMinus.addEventListener('click', () => adjustQuickOpacity(-5));
    if (el.qOpacityPlus) el.qOpacityPlus.addEventListener('click', () => adjustQuickOpacity(5));
    if (el.qZoom) {
      const applyZoomSlider = () => {
        setViewZoom(sliderValueToZoom(+el.qZoom.value));
        syncZoomQuickUI();
      };
      el.qZoom.addEventListener('input', applyZoomSlider);
      el.qZoom.addEventListener('change', applyZoomSlider);
      if (el.qZoomMinus) el.qZoomMinus.addEventListener('click', () => { zoomCanvasStep(-1); syncZoomQuickUI(); });
      if (el.qZoomPlus) el.qZoomPlus.addEventListener('click', () => { zoomCanvasStep(1); syncZoomQuickUI(); });
      document.addEventListener('krea:viewchange', syncZoomQuickUI);
      syncZoomQuickUI();
    }

    el.optBucketTol.addEventListener('input', () => { state.bucket.tolerance = +el.optBucketTol.value; el.optBucketTolVal.textContent = el.optBucketTol.value; });
    el.optBucketContig.addEventListener('change', () => { state.bucket.contiguous = el.optBucketContig.checked; });
    el.optBucketSample.addEventListener('change', () => { state.bucket.sample = el.optBucketSample.value; });
    el.optWandTol.addEventListener('input', () => { state.wand.tolerance = +el.optWandTol.value; el.optWandTolVal.textContent = el.optWandTol.value; });
    el.optWandContig.addEventListener('change', () => { state.wand.contiguous = el.optWandContig.checked; });

    document.querySelectorAll('.segmented').forEach((seg) => {
      seg.addEventListener('click', (ev) => {
        const btn = ev.target.closest('button[data-value]');
        if (!btn) return;
        const group = seg.dataset.segmented;
        state[group].mode = btn.dataset.value;
        seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    el.invertSelectionBtn.addEventListener('click', invertSelection);
    el.clearSelectionBtn.addEventListener('click', () => { clearSelection(); showToast('Selección eliminada'); });

    el.addLayerBtn.addEventListener('click', addLayer);
    el.duplicateLayerBtn.addEventListener('click', duplicateLayer);
    el.deleteLayerBtn.addEventListener('click', deleteLayer);
    el.moveLayerUpBtn.addEventListener('click', () => moveLayer(1));
    el.moveLayerDownBtn.addEventListener('click', () => moveLayer(-1));
    el.importLayerBtn.addEventListener('click', importPhotoAsLayer);
    el.importFile.addEventListener('change', async () => {
      const file = el.importFile.files && el.importFile.files[0];
      el.importFile.value = '';
      if (file) await importImageLayer(file);
    });
    if (el.topImportBtn) el.topImportBtn.addEventListener('click', importPhotoAsLayer);
    if (el.bgButtons) el.bgButtons.forEach((btn) => btn.addEventListener('click', () => setBackground(btn.dataset.bg)));

    const armProp = () => { armedPropUndo = captureLayerState(); };
    el.layerOpacity.addEventListener('pointerdown', armProp);
    el.layerOpacity.addEventListener('focus', armProp);
    el.layerBlend.addEventListener('pointerdown', armProp);
    el.layerBlend.addEventListener('focus', armProp);

    el.layerOpacity.addEventListener('input', () => {
      const layer = activeLayer();
      if (!layer) return;
      layer.opacity = +el.layerOpacity.value / 100;
      el.layerOpacityVal.textContent = el.layerOpacity.value + '%';
      updateActiveLayerSub();
      renderComposite();
      markDirty();
      notifyAnimLayers('props');
    });
    el.layerOpacity.addEventListener('change', () => {
      if (!armedPropUndo) return;
      const before = armedPropUndo; armedPropUndo = null;
      pushStructuralHistory(before);
      updateLayerThumbnails();
    });
    el.layerBlend.addEventListener('change', () => {
      const layer = activeLayer();
      if (!layer) return;
      layer.blend = el.layerBlend.value;
      updateActiveLayerSub();
      renderComposite();
      markDirty();
      notifyAnimLayers('props');
      if (armedPropUndo) {
        const before = armedPropUndo; armedPropUndo = null;
        pushStructuralHistory(before);
        updateLayerThumbnails();
      }
    });

    el.projectName.addEventListener('input', () => {
      if (!state.doc) return;
      state.doc.name = el.projectName.value || 'Sin título';
      document.title = `${state.doc.name} — Krea`;
      markDirty();
    });
    el.projectName.addEventListener('blur', () => {
      if (!state.doc) return;
      const clean = (el.projectName.value || '').trim().slice(0, 60) || 'Sin título';
      el.projectName.value = clean;
      if (state.doc.name !== clean) { state.doc.name = clean; document.title = `${clean} — Krea`; markDirty(); }
    });
    el.projectName.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.projectName.blur(); });

    if (el.railBrushBtn) el.railBrushBtn.addEventListener('click', () => { if (isPanelOpen()) closePanel(); setToolPaletteOpen(!(el.toolPalette && el.toolPalette.classList.contains('open'))); });
    if (el.railLayersBtn) el.railLayersBtn.addEventListener('click', () => togglePanel('layers'));
    if (el.railColorBtn) el.railColorBtn.addEventListener('click', () => togglePanel('color'));
    if (el.sizeCircleBtn) el.sizeCircleBtn.addEventListener('click', () => togglePanel('settings'));
    if (el.qSettingsBtn) el.qSettingsBtn.addEventListener('click', () => togglePanel('settings'));
    const quickToggle = document.getElementById('quickStripToggle');
    if (quickToggle) quickToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const ws = el.workspace || document.getElementById('workspace');
      const animBar = document.getElementById('animBar');
      // El rail lateral plegable es exclusivo del Modo Clip; en dibujo normal y en animación clásica los sliders son normales.
      if (!ws.classList.contains('anim-mode') || !animBar || !animBar.classList.contains('clip-mode')) {
        ws.classList.remove('sliders-collapsed');
        quickToggle.textContent = '»';
        quickToggle.title = 'Ocultar sliders (solo en Modo clip)';
        quickToggle.setAttribute('aria-label', quickToggle.title);
        quickToggle.setAttribute('aria-expanded', 'true');
        return;
      }
      const collapsed = ws.classList.toggle('sliders-collapsed');
      quickToggle.textContent = collapsed ? '«' : '»';
      const t = collapsed ? 'Mostrar sliders' : 'Ocultar sliders';
      quickToggle.title = t + ' (Alt+S)'; quickToggle.setAttribute('aria-label', t); quickToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
    if (el.closePanelBtn) el.closePanelBtn.addEventListener('click', closePanel);
    el.sheetTabs.forEach((tabBtn) => tabBtn.addEventListener('click', () => setPanelTab(tabBtn.dataset.panelTab)));
    // Pulsar fuera de la ventana flotante (Capa, Color o Pincel) la cierra sin pintar
    // ni dejar un toque accidental en el lienzo (como ibisPaint).
    document.addEventListener('pointerdown', (e) => {
      if (el.editorScreen.classList.contains('hidden')) return;
      const t = e.target;
      if (!(t && t.closest)) return;
      const onCanvas = !!(t.closest('#viewCanvas, #canvasStage, .stage-wrap'));
      const tpEl = $('toolPalette');
      const sidebarOpened = isPanelOpen();
      const tpOpened = !!(tpEl && tpEl.classList.contains('open'));
      if (!sidebarOpened && !tpOpened && !onCanvas) return;
      // La ventana de Color NUNCA se cierra automáticamente al pulsar el lienzo, dibujar,
      // trazar ni abrir menús: solo con su botón/toggle (igual que la ventana de referencia).
      // Paneles Pincel/Capas: se cierran al pulsar fuera sin afectar a la ventana de Color.
      if (isPanelOpen() && !el.sidebar.classList.contains('docked') &&
          !t.closest('#sidebarPanel, #colorFloatWindow, #railLayersBtn, #railColorBtn, #sizeCircleBtn, #qSettingsBtn, #railBrushBtn, .tool-palette, .popup-panel, dialog, .color-style-menu, .ref-window, .lp-pop, .brush-more-menu, #blendDialog, .dialog')) {
        closePanel();
        if (onCanvas) { e.preventDefault(); e.stopPropagation(); return; }
      }
      const tp = $('toolPalette');
      if (tp && tp.classList.contains('open') && !t.closest('#toolPalette, #toolPaletteBtn, #railBrushBtn, .bottombar, .editor-topbar, dialog, .popup-panel')) {
        closeToolPalette();
        if (onCanvas) { e.preventDefault(); e.stopPropagation(); return; }
      }
      if (onCanvas) {
        const openedPop = document.querySelector('.popup-panel.open');
        if (openedPop) { try { U.closePopups && U.closePopups(); } catch (err) {} e.preventDefault(); e.stopPropagation(); }
      }
    }, true);

    if (el.toolPaletteBtn) el.toolPaletteBtn.addEventListener('click', () => setToolPaletteOpen(!(el.toolPalette && el.toolPalette.classList.contains('open'))));
    if (el.paletteLayersBtn) el.paletteLayersBtn.addEventListener('click', () => { closeToolPalette(); openPanel('layers'); });
    if (el.backToHomeBtn) el.backToHomeBtn.addEventListener('click', async () => {
      if (state.dirty && state.doc) await saveProject(true);
      showHome();
    });
    if (el.homeContinueBtn) el.homeContinueBtn.addEventListener('click', openEditorScreen);
    if (el.homeGalleryLink) el.homeGalleryLink.addEventListener('click', openGallery);
    if (el.homeGalleryTopBtn) el.homeGalleryTopBtn.addEventListener('click', openGallery);
    if (el.homeNewTopBtn) el.homeNewTopBtn.addEventListener('click', openNewDialog);

    el.saveBtn.addEventListener('click', saveProjectNow);
    el.exportBtn.addEventListener('click', openExportDialog);
    el.galleryBtn.addEventListener('click', openGallery);
    el.newProjectBtn.addEventListener('click', openNewDialog);
    el.galleryNewBtn.addEventListener('click', () => { el.galleryDialog.close(); openNewDialog(); });
    const galTrashBtn = $('galleryTrashBtn');
    if (galTrashBtn) galTrashBtn.addEventListener('click', () => { galleryTrashMode = !galleryTrashMode; renderGallery(); });
    const galFolderFilter = $('galleryFolderFilter');
    if (galFolderFilter) galFolderFilter.addEventListener('change', () => { galleryFolderFilter = galFolderFilter.value; renderGallery(); });
    const newFolderBtn = $('newFolderBtn');
    if (newFolderBtn) newFolderBtn.addEventListener('click', async () => {
      const name = window.KreaUI && window.KreaUI.askText
        ? await window.KreaUI.askText({ title: 'Nueva carpeta', message: 'Nombre de la nueva carpeta:', value: '', placeholder: 'Mi carpeta', okText: 'Crear', maxLength: 40 })
        : prompt('Nombre de la nueva carpeta:');
      if (name === null) return;
      const clean = name.trim().slice(0, 40);
      if (!clean) return;
      const folders = getFolders();
      if (!folders.includes(clean)) { folders.push(clean); saveFolders(folders); }
      galleryFolderFilter = clean;
      renderGallery();
    });
    el.galleryDialog.addEventListener('close', () => { if (!el.homeScreen.classList.contains('hidden')) renderHomeRecent(); });

    el.createProjectBtn.addEventListener('click', createProjectFromDialog);
    el.doExportBtn.addEventListener('click', doExport);

    el.presetGrid.querySelectorAll('.preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        el.newWidth.value = btn.dataset.w;
        el.newHeight.value = btn.dataset.h;
        if (el.newDpi && btn.dataset.dpi) el.newDpi.value = btn.dataset.dpi;
        el.presetGrid.querySelectorAll('.preset').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    [el.newWidth, el.newHeight].forEach((inp) => inp.addEventListener('input', () => {
      el.presetGrid.querySelectorAll('.preset').forEach((b) => b.classList.toggle('active', b.dataset.w === el.newWidth.value && b.dataset.h === el.newHeight.value));
    }));

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => { const d = $(btn.dataset.close); if (d && d.open) d.close(); });
    });
    [el.newDialog, el.galleryDialog, el.exportDialog].forEach((dialog) => {
      dialog.addEventListener('click', (ev) => {
        if (ev.target === dialog) {
          const rect = dialog.getBoundingClientRect();
          const inDialog = ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom;
          if (!inDialog) dialog.close();
        }
      });
    });

    // Teclas '+' / '-' (laptop y panel numérico): zoom SOLO del lienzo.
    // Con Shift: '+' / '-' cambian el tamaño del pincel. Ctrl sostenido: gotero temporal.
    let ctrlEyedropTimer = 0, ctrlEyedropPrev = null;
    const restoreCtrlEyedrop = () => {
      if (ctrlEyedropTimer) { clearTimeout(ctrlEyedropTimer); ctrlEyedropTimer = 0; }
      if (ctrlEyedropPrev && state.tool === 'eyedropper') { const prev = ctrlEyedropPrev; ctrlEyedropPrev = null; setTool(prev); }
      else ctrlEyedropPrev = null;
    };
    window.addEventListener('keydown', (e) => {
      const k = e.key || '', code = e.code || '';
      // Ctrl solo (mantenido): activa el cuentagotas temporalmente
      if ((k === 'Control' || k === 'Meta') && !e.altKey && !e.shiftKey) {
        if (!el.editorScreen || el.editorScreen.classList.contains('hidden')) return;
        if (isTypingTarget(e.target) || document.querySelector('dialog[open]')) return;
        if (state.tool !== 'eyedropper' && !ctrlEyedropPrev) {
          ctrlEyedropPrev = state.tool || 'brush';
          ctrlEyedropTimer = setTimeout(() => { ctrlEyedropTimer = 0; if (ctrlEyedropPrev && state.tool !== 'eyedropper') { try { setTool('eyedropper'); } catch (err) {} } }, 140);
        }
        return;
      }
      if (e.altKey) return;
      const plus = (k === '+' || k === '=' || code === 'NumpadAdd' || code === 'Equal');
      const minus = (k === '-' || k === '_' || code === 'NumpadSubtract' || code === 'Minus');
      if (!plus && !minus) return;
      if (!el.editorScreen || el.editorScreen.classList.contains('hidden')) {
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); try { e.stopImmediatePropagation(); } catch (err) {} }
        return;
      }
      if (isTypingTarget(e.target) || document.querySelector('dialog[open]')) return;
      e.preventDefault(); e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err) {}
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
        // Shift + '+' / '-' : tamaño del pincel (más grande / más chico)
        const o = currentBrushOptions();
        adjustBrushSize((plus ? 1 : -1) * Math.max(1, brushSizeStep(o.size)));
        return;
      }
      if (e.repeat) return;
      zoomCanvasStep(plus ? 1 : -1);
    }, true);
    window.addEventListener('keyup', (e) => {
      const k = e.key || '';
      if (k === 'Control' || k === 'Meta') restoreCtrlEyedrop();
    }, true);
    window.addEventListener('blur', restoreCtrlEyedrop, true);
    let fitWrapRaf = 0, lastWrapW = el.stageWrap ? el.stageWrap.clientWidth : 0, lastWrapH = el.stageWrap ? el.stageWrap.clientHeight : 0;
    const scheduleWrapFit = () => {
      if (fitWrapRaf) return;
      fitWrapRaf = requestAnimationFrame(() => {
        fitWrapRaf = 0;
        if (!el.stageWrap) return;
        const w = el.stageWrap.clientWidth, h = el.stageWrap.clientHeight;
        if (w === lastWrapW && h === lastWrapH) return;
        lastWrapW = w; lastWrapH = h;
        try { fitCanvas(); } catch (e) {}
      });
    };
    window.addEventListener('resize', scheduleWrapFit);
    if ('ResizeObserver' in window) new ResizeObserver(scheduleWrapFit).observe(el.stageWrap);
    // Espacio mantenido: cursor de mano para mover el lienzo
    window.addEventListener('keydown', (e) => {
      if ((e.code !== 'Space' && e.key !== ' ') || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (isTypingTarget(target)) return;
      if (document.querySelector('dialog[open]')) return;
      if (el.editorScreen.classList.contains('hidden')) return;
      // Si el foco estaba en un botón de la interfaz, Espacio no debe pulsarlo:
      // se usa siempre para mover el lienzo (mano temporal).
      try { if (target && target.tagName === 'BUTTON') target.blur(); } catch (err) {}
      spaceHeld = true;
      el.workspace.classList.add('space-pan');
      e.preventDefault();
    }, true);
    const clearSpace = (e) => {
      if (e && e.type === 'keyup') {
        if (!(e.code === 'Space' || e.key === ' ')) return;
        try { e.preventDefault(); } catch (err) {}
      }
      spaceHeld = false;
      if (!panDrag) el.workspace.classList.remove('space-pan');
      el.workspace.classList.remove('panning');
      panDrag = null;
    };
    window.addEventListener('keyup', clearSpace, true);
    window.addEventListener('blur', () => clearSpace());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') clearSpace(); });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { try { flushOnExit(); } catch (e) {} }
      else { lastExitFlushAt = 0; }
    });

    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const typing = isTypingTarget(target);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveProjectNow();
        return;
      }
      if (typing) return;
      // Con una ventana o diálogo abierto, los atajos del lienzo (Ctrl+Z, herramientas…) no actúan detrás
      if (document.querySelector('dialog[open]')) return;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); if (state.selection) clearSelection(); return; }
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelection(false); return; }
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'x') { e.preventDefault(); copySelection(true); return; }
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteClipboard(); return; }
      if (e.key === 'Escape') {
        if (lasso) { lasso = null; renderOverlay(); }
        else if (rectSelect) { rectSelect = null; renderOverlay(); }
        else if (shapeDraft) { shapeDraft = null; renderOverlay(); }
        else if (el.toolPalette && el.toolPalette.classList.contains('open')) closeToolPalette();
        else if (isPanelOpen()) closePanel();
        return;
      }
      if (e.key === 'Enter' && shapeDraft && shapeDraft.multi) { e.preventDefault(); finishMultiShape(); return; }
      if (e.key === '[') { e.preventDefault(); adjustBrushSize(-brushSizeStep(currentBrushOptions().size)); return; }
      if (e.key === ']') { e.preventDefault(); adjustBrushSize(brushSizeStep(currentBrushOptions().size)); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selection) { e.preventDefault(); clearSelection(); return; }
      const k = e.key.toLowerCase();
      const km = state.keymap || {};
      // E intercambia pincel ↔ borrador (aunque el mapa antiguo la asociara solo a Borrador)
      if (k === 'e' && !mod && !e.altKey) {
        const other = Object.entries(km).find(([tool, key]) => key === k && tool !== 'eraser');
        if (!other) { swapTool(); return; }
      }
      const action = Object.keys(km).find((a) => km[a] === k);
      if (action && TOOL_INFO[action]) { setTool(action); return; }
      if (k === 'b') setTool('brush');
      else if (k === 'e') swapTool();
      else if (k === 'g') setTool('bucket');
      else if (k === 'w') setTool('wand');
      else if (k === 'l') setTool('lasso');
      else if (k === 'm') setTool('rect');
      else if (k === 's') setTool('shape');
      else if (k === 't') setTool('text');
      else if (k === 'u') setTool('blur');
      else if (k === 'i') setTool('eyedropper');
    });
  }

  // ---------------------------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------------------------
  let kreaLoaderEl = null, kreaLoaderStart = 0, kreaLoaderTimer = 0;
  function ensureKreaLoader() {
    if (kreaLoaderEl && kreaLoaderEl.isConnected) return kreaLoaderEl;
    kreaLoaderEl = document.createElement('div');
    kreaLoaderEl.id = 'kreaLoader'; kreaLoaderEl.className = 'krea-loader'; kreaLoaderEl.setAttribute('role', 'status'); kreaLoaderEl.setAttribute('aria-live', 'polite');
    kreaLoaderEl.innerHTML = '<div class="krea-loader-card"><span class="krea-loader-ring" aria-hidden="true"></span><span class="krea-loader-bar" aria-hidden="true"><i></i></span><span class="krea-loader-text">Cargando…</span><span class="krea-loader-time" aria-hidden="true">0.0 s</span></div>';
    document.body.appendChild(kreaLoaderEl);
    return kreaLoaderEl;
  }
  // Carga sin bloque oscuro: la interfaz nunca se tapa con una tarjeta negra.
  // Se conservan las funciones por compatibilidad, pero no crean ni muestran overlay.
  function showKreaLoader() {}
  function hideKreaLoader() { return 0; }
  let bootRestoreToken = 0;

  async function boot() {
    bindEvents();
    // La biblioteca de pinceles activa es la de reskin; no construir la lista
    // heredada (410 canvas/filas ocultas) que solo consumía DOM, memoria y estilo.
    if (el.brushPresetList) { el.brushPresetList.style.display = 'none'; el.brushPresetList.innerHTML = ''; }
    setColor(state.color);
    setTool('brush');
    updateSelectionState();
    try {
      // Entrada inmediata al inicio: documento en memoria y menú visibles sin esperar IndexedDB.
      if (!state.doc) await newDocument({ name: 'Sin título', width: 1024, height: 1024, background: '#ffffff', persist: false });
      showHome();
      const token = ++bootRestoreToken;
      (async () => {
        try {
          const lastId = localStorage.getItem('krea:lastProject'); if (!lastId) return;
          showKreaLoader('Cargando proyectos…');
          const record = await dbGet(lastId);
          if (!record || token !== bootRestoreToken || state._bootRestoreCancelled) return;
          await loadProjectRecord(record);
          if (token !== bootRestoreToken || state._bootRestoreCancelled) return;
          const session = readSession();
          try {
            if (session && session.color && /^#[0-9a-f]{6}$/i.test(session.color)) setColor(session.color);
            if (session && session.tool && TOOL_INFO[session.tool] && !SELECTION_TOOLS.includes(session.tool)) setTool(session.tool);
            else setTool('brush');
            if (session && session.prevTool && TOOL_INFO[session.prevTool] && !SELECTION_TOOLS.includes(session.prevTool)) state.prevTool = session.prevTool;
            if (session && session.smartShape) setSmartShape(true, { silent: true });
          } catch (e) {}
          state._bootRestored = true;
          if (el.homeScreen && !el.homeScreen.classList.contains('hidden')) showHome();
        } catch (e) { /* sin proyecto previo */ } finally { hideKreaLoader(); }
      })();
      return;
    } catch (err) {
      console.error(err);
      hideKreaLoader();
      state.doc = { id: uid(), name: 'Sin título', width: 1024, height: 1024, background: '#ffffff', layers: [], activeLayerId: null };
      state.currentProjectId = state.doc.id;
      const base = makeLayer('Capa 1'); state.doc.layers.push(base); state.doc.activeLayerId = base.id;
      setupCanvasBacking(); fitCanvas(); rebuildLayerList(); updateLayerProperties(); updateHistoryButtons(); updateHeader(); renderComposite();
      setSaveStatus('dirty', 'Sin almacenamiento local'); showHome();
      showToast('No se pudo abrir IndexedDB; el guardado local no estará disponible');
    }
  }

  // ---------------------------------------------------------------------------
  // Apertura rápida de diálogos: show() no bloquea la página con el coste de
  // inertar todo el DOM de showModal(); se conserva el bloqueo visual con ::before.
  // ---------------------------------------------------------------------------
  (function installFastDialogs() {
    try {
      if (!window.HTMLDialogElement || HTMLDialogElement.prototype.__kreaFastPatched) return;
      const nativeShowModal = HTMLDialogElement.prototype.showModal;
      const FAST = new Set([
        'newDialog','galleryDialog','filtersDialog','settingsDialog','helpDialog','blendDialog','textSheet',
        'exportDialog','ibisModalDialog','canvasDialog','animationDialog','animSizeDialog','animExportDialog',
        'brushEditorDialog','patternCreatorDialog','brushQrImportDialog','brushQrExportDialog','brushFolderAssignDialog',
        'textDialog','paletteQrDialog','materialsDialog','speedpaintDialog','videoModeDialog','clipConfigDialog',
        'smartShapeDialog','mangaConfigDialog','canvasMenuDialog','fillSettingsDialog','layer3dSettingsDialog',
        'rasterizeDialog','pcRegisterDialog','patternNoticeDialog','customBrushAddedDialog','customBrushDeleteDialog'
      ]);
      const CENTER = new Set([
        'exportDialog','ibisModalDialog','canvasDialog','animationDialog','animSizeDialog','animExportDialog',
        'brushEditorDialog','patternCreatorDialog','brushQrImportDialog','brushQrExportDialog','brushFolderAssignDialog',
        'textDialog','paletteQrDialog','materialsDialog','speedpaintDialog','videoModeDialog','clipConfigDialog',
        'smartShapeDialog','mangaConfigDialog','canvasMenuDialog','fillSettingsDialog','layer3dSettingsDialog',
        'rasterizeDialog','pcRegisterDialog','patternNoticeDialog','customBrushAddedDialog','customBrushDeleteDialog'
      ]);
      HTMLDialogElement.prototype.showModal = function () {
        try {
          if (this && this.tagName === 'DIALOG' && this.id && FAST.has(this.id) && !this.open) {
            this.classList.add('krea-fast');
            if (CENTER.has(this.id)) this.classList.add('krea-fast-center');
            this.show();
            return;
          }
        } catch (e) {}
        return nativeShowModal.apply(this, arguments);
      };
      HTMLDialogElement.prototype.__kreaFastPatched = true;
      // Escape sigue cerrando el diálogo rápido superior.
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const ds = document.querySelectorAll('dialog.krea-fast[open]');
        if (!ds.length) return;
        try { ds[ds.length - 1].close(); e.preventDefault(); } catch (err) {}
      }, true);
    } catch (e) {}
  })();

  window.Krea = {
    state, el, hooks, perf, BRUSH_PRESETS, PALETTE, TOOL_INFO, BLEND_NAMES, BLEND_ALIASES, resolveBlend, isTypingTarget,
    get doc() { return state.doc; },
    getLayer, activeLayer, makeLayer, createCanvas, copyCanvas, copyCanvasRegion, uid, clamp, hexToRgb, rgbToHex, slugify, showToast, formatDate,
    setupCanvasBacking, fitCanvas, renderComposite, renderOverlay, paintDocument, composeDocumentCanvas, drawLayersToContext,
    updateHeader, rebuildLayerList, updateLayerProperties, updateLayerThumbnails, updateHistoryButtons, syncBackgroundButtons,
    pushHistory, pushPixelHistory, pushStructuralHistory, captureLayerState, restoreLayerState, markDirty, setSaveStatus,
    saveProject, saveProjectNow, openEditorScreen, showHome, openGallery, renderGallery, renderHomeRecent, openNewDialog,
    newDocument, newTransientDocument, loadProjectRecord,
    openExportDialog, doExport, showKreaLoader, hideKreaLoader, isColorPanelFloating, setColor, setTool, setBackground, setCanvasTexture, getBgTextureTile, startBgColorPick, stopBgColorPick, loadProjectRecord, openProjectRecord,
    dbGet, dbGetAll, dbPut, dbDelete, getFolders, saveFolders, refreshFolderFilterOptions,
    setGallerySort(mode) { gallerySortMode = ['recent', 'oldest', 'name'].includes(mode) ? mode : 'recent'; return renderGallery(); },
    setLayerFlag, toggleLayerFlag, getSelectionBounds, invertMaskCanvas, expandMaskCanvas, resizeSelection,
    copySelection, pasteClipboard, selectColorRange, clearSelection, invertSelection, updateSelectionState,
    combineSelectionMask, maskCanvasFromBitmap, buildSmartMask, doSmartSelect, importImageLayer, deleteLayer, addLayer, duplicateLayer, moveLayer,
    openPanel, closePanel, setPanelTab, isPanelOpen, openColorWindow, closeColorWindow, isColorWindowOpen, isColorPanelFloating, setToolPaletteOpen, closeToolPalette,
    syncToolSliders, updateBrushOutputs, syncQuickControls, currentBrushOptions, brushSizeBounds, clampBrushSize, brushSizeStep, BRUSH_MIN_SIZE, applyBrushPreset, renderBrushPresets, normalizeFolders,
    loadBrushPattern, getBrushPatternImage, rgbToHsl, hslToRgb, tintPatternPixels,
    shapeLineWidth, drawShapePath, commitShape, finishMultiShape, clearShapeDraft, undoShapeDraftPoint,
    get shapeDraft() { return shapeDraft; },
    undo, redo, resetViewTransform, setViewRotation, rotateViewBy, rotateAtPoint, viewMaxZoom,
    swapTool, setSmartShape, handleBack, onAppPause, onAppResume, persistSession, hapticTick, setViewFromNative, setViewZoom, applyViewTransform, zoomCanvasStep, importPhotoAsLayer,
    get viewZoom() { return viewZoom; }, get viewRot() { return viewRot; }, get viewPanX() { return viewPanX; }, get viewPanY() { return viewPanY; }
  };

  boot();
})();
