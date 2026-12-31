/* ============================================================================
 * Krea · Motor de dibujo adaptativo de ultra baja latencia (React + WebGPU/
 * WebGL2/WebGL1/Canvas2D)
 * ----------------------------------------------------------------------------
 * - React solo monta el host (canvas de vista, capa superior de trazo y HUD);
 *   la cámara, el trazo activo y los buffers viven en refs: 0 re-renders.
 * - Autodetección de RAM, núcleos, DPR, límites gráficos y backend:
 *   WebGPU → WebGL2/ANGLE (Vulkan/OpenGL) → WebGL1 → Canvas2D (respaldo).
 * - Tiles 128–512 px con caché LRU, prefetch cancelable, mipmaps y 0–2 workers
 *   según gama (1/2/4/8+ GB).
 * - Benchmark inicial, dirty rects, degradación dinámica por FPS/memoria,
 *   fallback a Canvas2D y recuperación de webglcontextlost.
 * - Capa superior de trazo con pointer events coalescidos/predichos, pool de
 *   buffers, commit asíncrono a capas/animación a 12 FPS y soporte tableta
 *   (OpenTabletDriver/WebHID + lápiz/pointer con presión e inclinación).
 * ========================================================================== */
(() => {
  'use strict';
  const K = window.Krea;
  if (!K) return;
  const clamp = K.clamp || ((v, a, b) => Math.max(a, Math.min(b, v)));
  const now = () => performance.now();
  const nextFrame = (cb) => requestAnimationFrame(cb);
  const idle = (cb) => (window.requestIdleCallback ? window.requestIdleCallback(cb, { timeout: 90 }) : setTimeout(cb, 16));

  const BACKEND_LABEL = { webgpu: 'WebGPU', webgl2: 'WebGL2/ANGLE', webgl1: 'WebGL/OpenGL', canvas2d: 'Canvas 2D' };
  const TIER_PRESETS = {
    low:  { tileSize: 128, workers: 0, mipmaps: false, dprCap: 1.0, cacheTiles: 24, renderScale: 0.65, prefetch: 0 },
    mid:  { tileSize: 256, workers: 1, mipmaps: false,  dprCap: 1.5, cacheTiles: 48, renderScale: 0.85, prefetch: 2 },
    high: { tileSize: 512, workers: 2, mipmaps: false,  dprCap: 2.0, cacheTiles: 96, renderScale: 1.0,  prefetch: 4 }
  };

  // ---------------------------------------------------------------------------
  // Detección de hardware/gráficos
  // ---------------------------------------------------------------------------
  function probeWebGL() {
    const out = { webgl: false, webgl2: false, renderer: '', vendor: '', maxTexture: 0, maxViewport: 0, angle: false, vulkan: false, software: false, extensions: [] };
    try {
      const cv = document.createElement('canvas');
      const attrs = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
      const gl2 = cv.getContext('webgl2', attrs);
      const gl = gl2 || cv.getContext('webgl', attrs) || cv.getContext('experimental-webgl', attrs);
      if (!gl) return out;
      out.webgl = true; out.webgl2 = !!gl2;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      out.renderer = String((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
      out.vendor = String((dbg && gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) || gl.getParameter(gl.VENDOR) || '');
      out.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
      out.maxViewport = vp ? Math.min(vp[0], vp[1]) : 0;
      out.extensions = gl.getSupportedExtensions() || [];
      const rl = (out.renderer + ' ' + out.vendor).toLowerCase();
      out.angle = rl.includes('angle');
      out.vulkan = rl.includes('vulkan') || rl.includes('angle') && rl.includes('vulkan');
      out.software = /swiftshader|llvmpipe|softpipe|software|basic render|swangle/.test(rl);
      // liberar el contexto de prueba
      try { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } catch (e) {}
    } catch (e) {}
    return out;
  }

  async function probeWebGPU() {
    const out = { available: false, adapter: null, info: '', maxTexture: 0, features: [] };
    try {
      if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return out;
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return out;
      out.available = true; out.adapter = adapter;
      const info = adapter.info || {};
      out.info = [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' ');
      const lim = adapter.limits || {};
      out.maxTexture = lim.maxTextureDimension2D || 0;
      out.features = Array.from(adapter.features || []);
    } catch (e) {}
    return out;
  }

  function detectCapabilitiesSync() {
    const nav = navigator || {};
    let ram = Number(nav.deviceMemory) || 0;
    if (!ram) { try { ram = (nav.hardwareConcurrency || 4) >= 8 ? 8 : 4; } catch (e) { ram = 4; } }
    ram = clamp(ram, 0.5, 64);
    const cores = Math.max(1, Number(nav.hardwareConcurrency) || 2);
    const dpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    const gl = probeWebGL();
    let tier = 'mid';
    if ((window.Krea && Krea.perf && Krea.perf.low) || ram <= 2 || cores <= 2 || gl.software) tier = 'low';
    else if (ram >= 8 && cores >= 8) tier = 'high';
    return { ramGB: ram, cores, dpr, gl, tier };
  }

  function chooseBackend(caps, gpu) {
    const rl = (caps.gl.renderer || '').toLowerCase();
    if (gpu && gpu.available && navigator.gpu) return 'webgpu';
    if (caps.gl.software) return 'canvas2d';
    if (caps.gl.webgl2) return 'webgl2';
    if (caps.gl.webgl) return 'webgl1';
    return 'canvas2d';
  }

  function runBenchmark() {
    // Benchmark corto no bloqueante (relleno 2D + creación de bitmap si existe)
    const t0 = now();
    let ops = 0;
    try {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 2 ? '#2b6cff' : '#ff7a1a';
        ctx.fillRect((i * 17) % 200, (i * 11) % 200, 48, 48);
        ctx.getImageData(0, 0, 64, 64);
        ops++;
      }
    } catch (e) {}
    const ms = Math.max(0.01, now() - t0);
    const score = Math.round((ops / ms) * 100);
    return { ms: Math.round(ms * 100) / 100, ops, score, estimatedFps: clamp(Math.round(1000 / Math.max(4, ms / 8)), 12, 120), at: Date.now() };
  }

  // ---------------------------------------------------------------------------
  // Worker de mipmaps / teselas (0–2 según gama)
  // ---------------------------------------------------------------------------
  const WORKER_SRC = `
    self.onmessage = async function(ev) {
      const d = ev.data || {};
      if (d.type === 'cancel') return;
      try {
        const bm = d.bitmap;
        const levels = [];
        if (bm && d.levels > 1 && typeof createImageBitmap === 'function') {
          for (let i = 1; i < d.levels; i++) {
            const w = Math.max(1, bm.width >> i), h = Math.max(1, bm.height >> i);
            try { levels.push(await createImageBitmap(bm, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })); } catch (e) { break; }
          }
        }
        self.postMessage({ id: d.id, key: d.key, generation: d.generation, mips: levels }, levels);
        if (bm && bm.close) bm.close();
      } catch (e) {
        self.postMessage({ id: d.id, key: d.key, generation: d.generation, error: String(e) });
      }
    };`;

  class WorkerPool {
    constructor(count) {
      this.size = clamp(Math.round(count), 0, 2);
      this.workers = []; this.jobs = new Map(); this.seq = 0; this.url = null; this.generation = 0;
      if (!this.size) return;
      try { this.url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })); } catch (e) { this.size = 0; return; }
      for (let i = 0; i < this.size; i++) {
        try {
          const w = new Worker(this.url);
          w.onmessage = (ev) => this._done(w, ev.data || {});
          w.onerror = () => { try { w.terminate(); } catch (e) {} };
          this.workers.push({ w, busy: false, id: null });
        } catch (e) { this.size = i; break; }
      }
    }
    resize(count) { /* se recrea bajo demanda en init */ void count; }
    cancelAll() {
      this.generation++;
      this.jobs.clear();
      this.workers.forEach((slot) => { try { slot.w.postMessage({ type: 'cancel' }); } catch (e) {} slot.busy = false; slot.id = null; });
    }
    submit(payload, cb) {
      if (!this.workers.length) { cb(null); return null; }
      // preferir worker libre; si todos ocupados, encolar en el menos cargado
      let slot = this.workers.find((s) => !s.busy) || this.workers[0];
      const id = ++this.seq;
      this.jobs.set(id, { cb, key: payload.key, generation: this.generation });
      slot.busy = true; slot.id = id;
      payload.id = id; payload.generation = this.generation;
      try { slot.w.postMessage(payload, payload.bitmap ? [payload.bitmap] : []); }
      catch (e) { this.jobs.delete(id); slot.busy = false; cb(null); return null; }
      return id;
    }
    _done(slot, msg) {
      const job = this.jobs.get(msg.id);
      this.jobs.delete(msg.id);
      if (slot && slot.id === msg.id) { slot.busy = false; slot.id = null; }
      if (job) job.cb({ ok: !msg.error && msg.generation === job.generation, mips: msg.mips || [], key: msg.key, stale: msg.generation !== this.generation });
    }
    destroy() {
      this.cancelAll();
      this.workers.forEach((slot) => { try { slot.w.close(); } catch (e) {} });
      this.workers = [];
      try { if (this.url) URL.revokeObjectURL(this.url); } catch (e) {}
    }
  }

  // ---------------------------------------------------------------------------
  // Motor principal
  // ---------------------------------------------------------------------------
  class AdaptiveEngine {
    constructor() {
      this.cameraRef = { current: { zoom: 1, panX: 0, panY: 0, rot: 0, stageW: 0, stageH: 0 } };
      this.sourceRef = { current: null };
      this.viewCanvasRef = { current: null };
      this.strokeCanvasRef = { current: null };
      this.hudRef = { current: null };
      this.ctx2d = null;
      this.gl = null; this.isWebGL2 = false; this.glProgram = null; this.glUniforms = null; this.glBuffer = null;
      this.webgpu = null;
      this.backend = 'canvas2d';
      this.caps = null; this.gpu = null; this.tier = 'mid';
      this.config = Object.assign({}, TIER_PRESETS.mid, { backend: 'canvas2d' });
      this.tiles = new Map(); // key -> { key, tx, ty, x, y, w, h, tex, canvas, image, lastUsed, dirty }
      this.tileClock = 0;
      this._baseCache = null;
      this._mipTimers = new Map();
      this._uploadScratchCanvas = null;
      this.dirty = []; // rects sucios en coordenadas de documento
      this.fullDirty = true;
      this.prefetchRaf = 0; this.prefetchTimer = 0; this.prefetchGeneration = 0;
      this.renderRaf = 0; this.renderRequested = false;
      this.presenting = false;
      this.benchmark = null;
      this.fpsSamples = []; this.lastFrameAt = 0; this.degradeStep = 0;
      this.engineReady = false; this.failed = false;
      this.workers = new WorkerPool(0);
      this.mountEl = null; this.root = null; this.hostEl = null;
      this.resizeObs = null;
      this.gestureHideTimer = 0;
      // trazo activo (capa superior) + pool de buffers + commit 12 FPS
      this.stroke = null;
      this.bufferPool = this._createBufferPool(4, 4096);
      this.committer = { timer: 0, busy: false, dirty: null, layer: null };
      this.tablet = { device: null, connected: false, samples: 0, last: null, lastDown: false, active: false, pointerId: 940 };
      this._bound = {};
      this._startedAt = Date.now();
    }

    _createBufferPool(count, size) {
      const pool = [];
      for (let i = 0; i < count; i++) pool.push({ data: new Float32Array(size * 4), used: 0, inUse: false });
      return pool;
    }
    _borrowBuffer() {
      let b = this.bufferPool.find((x) => !x.inUse) || this.bufferPool[0];
      b.inUse = true; b.used = 0;
      return b;
    }
    _returnBuffer(b) { if (b) { b.inUse = false; b.used = 0; } }

    async init() {
      if (this.engineReady || this.failed) return this;
      try {
        this.caps = detectCapabilitiesSync();
        this.gpu = await probeWebGPU();
        this.benchmark = runBenchmark();
        this.tier = this.caps.tier;
        if (this.benchmark.ms > 24 && this.tier === 'high') this.tier = 'mid';
        if (this.benchmark.ms > 40 && this.tier !== 'low') this.tier = 'low';
        this.backend = chooseBackend(this.caps, this.gpu);
        this._applyTierConfig();
        this._mountReact();
        // esperar a que React monte los canvas (useEffect asigna los refs)
        await new Promise((resolve) => { let n = 0; const check = () => { if (this.viewCanvasRef.current || n++ > 45) resolve(); else setTimeout(check, 16); }; check(); });
        await this._initBackend();
        this._initWorkers();
        this._bindEvents();
        this._startMonitor();
        this.engineReady = true;
        this._resizeCanvases();
        this._syncPresentation();
        this.requestRender();
        this._updateHud();
        console.info('[KreaAdaptive]', this.status());
        this._emit('ready', this.status());
        return this;
      } catch (e) {
        console.warn('[KreaAdaptive] init falló, usando Canvas 2D:', e);
        this.failed = true;
        this.backend = 'canvas2d';
        try { this._fallbackCanvas2D('init-error'); } catch (err) {}
        return this;
      }
    }

    _applyTierConfig() {
      const p = TIER_PRESETS[this.tier] || TIER_PRESETS.mid;
      const maxTex = Math.min(this.caps.gl.maxTexture || 4096, this.gpu && this.gpu.maxTexture || 4096);
      let tile = p.tileSize;
      while (tile > 128 && tile > maxTex) tile /= 2;
      const dpr = Math.min(this.caps.dpr, p.dprCap);
      this.config = Object.assign({}, p, {
        tileSize: tile, dprCap: p.dprCap, effectiveDpr: dpr, maxTexture: maxTex,
        backend: this.backend,
        renderer: this.caps.gl.renderer || this.gpu && this.gpu.info || 'desconocido',
        workers: p.workers
      });
    }

    async _initBackend() {
      if (this.backend === 'webgpu') {
        try { await this._initWebGPU(); return; } catch (e) { console.warn('[KreaAdaptive] WebGPU no disponible, usando WebGL2:', e); this.backend = this.caps.gl.webgl2 ? 'webgl2' : this.caps.gl.webgl ? 'webgl1' : 'canvas2d'; this.config.backend = this.backend; }
      }
      if (this.backend === 'webgl2' || this.backend === 'webgl1') {
        if (this._initWebGL()) return;
        this.backend = 'canvas2d'; this.config.backend = 'canvas2d';
      }
    }

    _initWebGL() {
      const cv = this.viewCanvasRef.current; if (!cv) return false;
      const attrs = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
      let gl = null;
      try { gl = this.backend === 'webgl2' ? cv.getContext('webgl2', attrs) : cv.getContext('webgl', attrs) || cv.getContext('experimental-webgl', attrs); } catch (e) {}
      if (!gl) return false;
      this.gl = gl; this.isWebGL2 = (this.backend === 'webgl2');
      const vs = this.isWebGL2
        ? `#version 300 es\nin vec2 aPos; uniform vec4 uRectDoc; uniform vec4 uAff; uniform vec4 uView; out vec2 vUv; void main(){ vUv=aPos; vec2 d=uRectDoc.xy + aPos*uRectDoc.zw; vec2 p=vec2(uAff.x*d.x + uAff.y*d.y + uAff.z, uAff.w*d.x + uAff.w*0.0 + uAff.w*0.0); float px = uAff.x*d.x + uAff.y*d.y + uAff.z; float py = uAff.w*d.x + uAff.w*0.0; gl_Position=vec4(0.0); }`
        : '';
      // Shader sencillo y robusto (compatible WebGL1 y WebGL2 con #version generado aparte)
      const makeVS = (gl2) => gl2
        ? `#version 300 es\nin vec2 aPos; uniform vec4 uRect; uniform vec4 uAx; uniform vec4 uAy; uniform vec4 uOff; out vec2 vUv; void main(){ vUv=aPos; vec2 d=uRect.xy + aPos*uRect.zw; vec2 c=uOff.xy + uAx.xy*d.x + uAy.xy*d.y; gl_Position=vec4(c,0.0,1.0); }`
        : `attribute vec2 aPos; uniform vec4 uRect; uniform vec4 uAx; uniform vec4 uAy; uniform vec4 uOff; varying vec2 vUv; void main(){ vUv=aPos; vec2 d=uRect.xy + aPos*uRect.zw; vec2 c=uOff.xy + uAx.xy*d.x + uAy.xy*d.y; gl_Position=vec4(c,0.0,1.0); }`;
      const makeFS = (gl2) => gl2
        ? `#version 300 es\nprecision mediump float; uniform sampler2D uTex; in vec2 vUv; out vec4 outColor; void main(){ outColor=texture(uTex, vUv); }`
        : `precision mediump float; uniform sampler2D uTex; varying vec2 vUv; void main(){ gl_FragColor=texture2D(uTex, vUv); }`;
      const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader'); return sh; };
      try {
        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, makeVS(this.isWebGL2)));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, makeFS(this.isWebGL2)));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
        this.glProgram = prog; this.glUniforms = {
          aPos: gl.getAttribLocation(prog, 'aPos'), uRect: gl.getUniformLocation(prog, 'uRect'),
          uAx: gl.getUniformLocation(prog, 'uAx'), uAy: gl.getUniformLocation(prog, 'uAy'),
          uOff: gl.getUniformLocation(prog, 'uOff'), uTex: gl.getUniformLocation(prog, 'uTex')
        };
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 0,1, 1,0, 1,1]), gl.STATIC_DRAW);
        this.glBuffer = buf;
        gl.useProgram(prog);
        gl.enableVertexAttribArray(this.glUniforms.aPos);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.vertexAttribPointer(this.glUniforms.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        this.gl = gl;
        // webglcontextlost → fallback Canvas2D
        cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); console.warn('[KreaAdaptive] webglcontextlost'); this._fallbackCanvas2D('webglcontextlost'); }, false);
        cv.addEventListener('webglcontextrestored', () => { try { if (this.backend !== 'webgpu') this._reinitWebGLAfterRestore(); } catch (e) {} }, false);
        return true;
      } catch (e) { console.warn('[KreaAdaptive] WebGL shader:', e); this.gl = null; return false; }
    }

    _reinitWebGLAfterRestore() {
      this.tiles.forEach((t) => { t.tex = null; t.dirty = true; });
      this.fullDirty = true; this.requestRender();
    }

    async _initWebGPU() {
      const adapter = this.gpu && this.gpu.adapter; if (!adapter) throw new Error('sin adapter');
      const device = await adapter.requestDevice();
      const cv = this.viewCanvasRef.current;
      const ctx = cv.getContext('webgpu');
      if (!ctx) throw new Error('sin contexto webgpu');
      const format = navigator.gpu.getPreferredCanvasFormat ? navigator.gpu.getPreferredCanvasFormat() : 'bgra8unorm';
      ctx.configure({ device, format, alphaMode: 'premultiplied' });
      const shader = device.createShaderModule({ code: `
        struct U { rect: vec4f, ax: vec4f, ay: vec4f, off: vec4f };
        @group(0) @binding(0) var<uniform> u: U;
        @group(0) @binding(1) var samp: sampler;
        @group(0) @binding(2) var tex: texture_2d<f32>;
        struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
        @vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
          var p = array<vec2f, 6>(vec2f(0.,0.), vec2f(1.,0.), vec2f(0.,1.), vec2f(0.,1.), vec2f(1.,0.), vec2f(1.,1.));
          let a = p[i]; let d = u.rect.xy + a * u.rect.zw;
          let c = u.off.xy + u.ax.xy * d.x + u.ay.xy * d.y;
          var o: VOut; o.pos = vec4f(c, 0., 1.); o.uv = a; return o;
        }
        @fragment fn fs(in: VOut) -> @location(0) vec4f { return textureSample(tex, samp, in.uv); }
      ` });
      const pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: shader, entryPoint: 'vs' },
        fragment: { module: shader, entryPoint: 'fs', targets: [{ format }] },
        primitive: { topology: 'triangle-list' }
      });
      const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
      this.webgpu = { device, ctx, format, pipeline, sampler, bindGroups: new Map(), textures: new Map() };
    }

    _initWorkers() {
      try { if (this._mipTimers) { this._mipTimers.forEach((tm) => clearTimeout(tm)); this._mipTimers.clear(); } } catch (e) {}
      try { if (this.workers) this.workers.destroy(); } catch (e) {}
      this.workers = new WorkerPool(this.config.workers || 0);
      this.config.workers = this.workers.workers.length;
    }

    _mountReact() {
      const React = window.React, ReactDOM = window.ReactDOM;
      if (!React || !ReactDOM || !ReactDOM.createRoot) return;
      this.mountEl = document.createElement('div');
      this.mountEl.id = 'adaptiveLayerHost';
      this.mountEl.className = 'adaptive-layer-host';
      const stageWrap = document.querySelector('.stage-wrap') || document.getElementById('workspace');
      if (!stageWrap) return;
      stageWrap.insertBefore(this.mountEl, stageWrap.firstChild);
      const engine = this;
      const KreaAdaptiveHost = function KreaAdaptiveHost() {
        // Cámara y trazo viven en refs del motor: nunca provocan re-render de React.
        const viewRef = React.useRef(null);
        const strokeRef = React.useRef(null);
        const hudRef = React.useRef(null);
        React.useEffect(() => {
          engine.viewCanvasRef.current = viewRef.current;
          engine.strokeCanvasRef.current = strokeRef.current;
          engine.hudRef.current = hudRef.current;
          engine._onCanvasesAttached();
          return () => { engine.viewCanvasRef.current = null; engine.strokeCanvasRef.current = null; engine.hudRef.current = null; };
        }, []);
        return React.createElement(React.Fragment, null,
          React.createElement('canvas', { ref: viewRef, className: 'adaptive-view-canvas', 'aria-hidden': 'true' }),
          React.createElement('div', { ref: hudRef, className: 'adaptive-hud hidden', 'aria-live': 'off' }),
          React.createElement('canvas', { ref: strokeRef, className: 'adaptive-stroke-canvas', 'aria-hidden': 'true' })
        );
      };
      this.root = ReactDOM.createRoot(this.mountEl);
      this.root.render(React.createElement(KreaAdaptiveHost));
      this.hostEl = this.mountEl;
    }

    _onCanvasesAttached() {
      const cv = this.viewCanvasRef.current; if (!cv) return;
      this._resizeCanvases();
      if (typeof ResizeObserver === 'function') {
        try {
          this.resizeObs = new ResizeObserver(() => { this._resizeCanvases(); this.requestRender(); });
          const sw = document.querySelector('.stage-wrap'); if (sw) this.resizeObs.observe(sw);
          const st = document.getElementById('canvasStage'); if (st) this.resizeObs.observe(st);
        } catch (e) {}
      }
      if (this.engineReady) { this._syncPresentation(); this.requestRender(); }
    }

    _resizeCanvases() {
      this._baseCache = null;
      const wrap = document.querySelector('.stage-wrap'); if (!wrap) return;
      const r = wrap.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
      const dpr = Math.min(this.caps ? this.caps.dpr : window.devicePixelRatio || 1, this.config.dprCap || 1);
      this.config.effectiveDpr = dpr;
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      [this.viewCanvasRef.current, this.strokeCanvasRef.current].forEach((cv) => {
        if (!cv) return;
        if (cv.width !== w) cv.width = w;
        if (cv.height !== h) cv.height = h;
        cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
      });
      if (this.strokeCanvasRef.current) { const sctx = this.strokeCanvasRef.current.getContext('2d'); if (sctx) this._strokeDpr = dpr; }
      this.viewSize = { w: r.width, h: r.height, dpr, bw: w, bh: h };
    }

    _bindEvents() {
      const onResize = () => { this._baseCache = null; this._resizeCanvases(); this.requestRender(); };
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);
      // eventos de Krea
      document.addEventListener('krea:render', () => { if (this.presenting) this.requestRender(); });
      document.addEventListener('krea:tool', () => this._syncPresentation());
      // Tablet / lápiz (OpenTabletDriver/WebHID + pointerrawupdate)
      try {
        if (navigator.hid && typeof navigator.hid.addEventListener === 'function') {
          navigator.hid.addEventListener('disconnect', (ev) => { if (this.tablet.device && ev.device === this.tablet.device) this._tabletDisconnected(); });
        }
      } catch (e) {}
    }

    _startMonitor() {
      this._monitorTimer = setInterval(() => {
        try {
          this._syncPresentation();
          // Presión de memoria (Chrome/WebView expose performance.memory)
          const m = performance.memory;
          if (m && m.jsHeapSizeLimit && m.usedJSHeapSize / m.jsHeapSizeLimit > 0.9) {
            this.degrade('memoria');
            if (this.backend !== 'canvas2d' && this.degradeStep >= 3) this._fallbackCanvas2D('presión de memoria');
          }
          if (this.hudRef.current && !this.hudRef.current.classList.contains('hidden')) this._updateHud();
        } catch (e) {}
      }, 700);
      try {
        this._sourcePoll = setInterval(() => {
          if (!this.presenting) return;
          const src = this._source(); if (src && (src.width !== this._docW || src.height !== this._docH)) { this._onDocumentResized(); }
        }, 1000);
      } catch (e) {}
    }

    _emit(name, detail) { try { document.dispatchEvent(new CustomEvent('krea:adaptive', { detail: Object.assign({ event: name }, detail || {}) })); } catch (e) {} }

    status() {
      return {
        ready: this.engineReady, failed: this.failed, backend: this.backend, backendLabel: BACKEND_LABEL[this.backend] || this.backend,
        presenting: this.presenting, tier: this.tier, config: Object.assign({}, this.config),
        capabilities: this.caps ? { ramGB: this.caps.ramGB, cores: this.caps.cores, dpr: this.caps.dpr, renderer: this.caps.gl.renderer, vendor: this.caps.gl.vendor, maxTexture: this.caps.gl.maxTexture, angle: this.caps.gl.angle, vulkan: this.caps.gl.vulkan, software: this.caps.gl.software, webgpu: !!(this.gpu && this.gpu.available), webgpuInfo: this.gpu && this.gpu.info } : null,
        benchmark: this.benchmark, tilesCached: this.tiles.size, degradeStep: this.degradeStep,
        workers: this.workers ? this.workers.workers.length : 0, mipmaps: !!this.config.mipmaps,
        camera: Object.assign({}, this.cameraRef.current),
        tablet: { connected: this.tablet.connected, driver: this.tablet.driver || null, samples: this.tablet.samples, active: this.tablet.active }
      };
    }

    _updateHud() {
      const el = this.hudRef.current; if (!el) return;
      const c = this.status();
      el.textContent = `⚡ ${c.backendLabel} · ${c.config.tileSize}px · ${c.workers}w${c.mipmaps ? ' · mip' : ''} · ${c.tier}${c.presenting ? '' : ' (respaldo)'}`;
    }
    toggleHud(force) {
      const el = this.hudRef.current; if (!el) return;
      const show = typeof force === 'boolean' ? force : el.classList.contains('hidden');
      el.classList.toggle('hidden', !show);
      if (show) this._updateHud();
    }

    _source() { return K.el && K.el.view && K.el.view.width ? K.el.view : this.sourceRef.current; }
    _onDocumentResized() {
      const src = this._source(); if (!src) return;
      this._docW = src.width; this._docH = src.height;
      this._clearTiles(); this.fullDirty = true; this.dirty = []; this.requestRender();
    }

    setCamera(cam) {
      const c = this.cameraRef.current;
      if (!cam) return;
      c.zoom = clamp(+cam.zoom || 1, 0.05, 4096);
      c.panX = +cam.panX || 0; c.panY = +cam.panY || 0; c.rot = +cam.rot || 0;
      // Zoom extremo (ver píxeles individuales): se usa el lienzo web a resolución
      // nativa con pixelado nítido en vez de teselas WebGL ampliadas.
      this._syncPresentation();
      if (!this.presenting) return;
      this.prefetchGeneration++;
      this.requestRender();
      this._schedulePrefetch();
    }

    isPresenting() { return !!this.presenting; }
    _syncPresentation() {
      const can = this._canPresent();
      const next = can && this.engineReady && this.backend !== 'canvas2d';
      if (next !== this.presenting) {
        this.presenting = next;
        try { document.documentElement.classList.toggle('adaptive-presentation', next); } catch (e) {}
        if (next) { this._resizeCanvases(); this._updateHud(); this.fullDirty = true; this._onDocumentResized(); }
        else { this._clearTiles(); }
        this.requestRender();
      }
    }
    _canPresent() {
      if (!K || !K.el) return false;
      // En la app Android el lienzo se presenta con #viewCanvas + transformación CSS
      // GPU (estable en WebView/GPU móviles). El motor WebGL se reserva para navegador
      // de escritorio, donde no hay los artefactos de composición observados en Android.
      try { if (window.KreaAndroid) return false; } catch (e) {}
      const ed = K.el.editorScreen;
      if (!ed || ed.classList.contains('hidden')) return false;
      const driveSec = document.getElementById('driveSection');
      if (driveSec && !driveSec.classList.contains('hidden')) return false;
      // Por encima de 10× las teselas GPU se sustituyen por el lienzo original (píxel nítido).
      if ((+K.viewZoom || 1) > 10) return false;
      const src = this._source(); if (!src || !K.state || !K.state.doc) return false;
      if (window.KreaNativeEngine && KreaNativeEngine.isActive && KreaNativeEngine.isActive()) return false;
      if (K.state.freeCanvasOn) return false;
      if (window.KreaTransform && KreaTransform.active && KreaTransform.active()) return false;
      if (window.Krea3D && Krea3D.active && Krea3D.active()) return false;
      const cur = K.activeLayer && K.activeLayer();
      if (cur && cur.type === '3d') return false;
      return true;
    }

    // -------------------------------------------------------------------------
    // Dirty rects + teselas + caché LRU + prefetch
    // -------------------------------------------------------------------------
    notifyDocumentChanged(rect) {
      if (!this.engineReady) return;
      this._syncPresentation();
      if (!this.presenting) return;
      const src = this._source(); if (!src) return;
      if (src.width !== this._docW || src.height !== this._docH) { this._onDocumentResized(); return; }
      if (!rect || rect.w >= this._docW || rect.h >= this._docH) { this.fullDirty = true; this.dirty = []; this._invalidateAllTiles(); }
      else {
        const r = { x: Math.max(0, rect.x - 2), y: Math.max(0, rect.y - 2), w: Math.min(this._docW, rect.w + 4), h: Math.min(this._docH, rect.h + 4) };
        this._addDirty(r);
        this._invalidateTilesForRect(r);
      }
      this.requestRender();
    }
    _addDirty(r) {
      // fusionar rectángulos sucios simples
      let merged = false;
      for (const d of this.dirty) {
        if (r.x <= d.x + d.w && r.x + r.w >= d.x && r.y <= d.y + d.h && r.y + r.h >= d.y) {
          const nx = Math.min(d.x, r.x), ny = Math.min(d.y, r.y);
          d.w = Math.max(d.x + d.w, r.x + r.w) - nx; d.h = Math.max(d.y + d.h, r.y + r.h) - ny; d.x = nx; d.y = ny; merged = true; break;
        }
      }
      if (!merged) this.dirty.push(r);
      if (this.dirty.length > 64) this.dirty = [{ x: 0, y: 0, w: this._docW, h: this._docH }];
    }
    _invalidateTilesForRect(r) {
      // Reconstrucción completa solo de las teselas intersectadas: con el trazo
      // rápido en capa superior esto ocurre una vez al soltar (no por frame) y
      // evita errores de actualizaciones parciales texSubImage2D en GPU móviles.
      for (const t of this.tiles.values()) {
        if (t.x + t.w <= r.x || t.x >= r.x + r.w || t.y + t.h <= r.y || t.y >= r.y + r.h) continue;
        t.dirty = true;
        if (t.dirtyRects) t.dirtyRects.length = 0;
      }
    }
    _invalidateAllTiles() {
      for (const t of this.tiles.values()) {
        t.dirty = true;
        if (t.dirtyRects) t.dirtyRects.length = 0;
      }
    }
    _clearTiles() {
      for (const t of this.tiles.values()) this._disposeTile(t);
      this.tiles.clear();
      try { if (this.webgpu) { this.webgpu.bindGroups.clear(); this.webgpu.textures.clear(); } } catch (e) {}
    }
    _disposeTile(t) {
      try {
        const tm = this._mipTimers && this._mipTimers.get(t.key);
        if (tm) { clearTimeout(tm); this._mipTimers.delete(t.key); }
      } catch (e) {}
      try { if (t.tex && this.gl) this.gl.deleteTexture(t.tex); } catch (e) {}
      try { if (t.image && t.image.close) t.image.close(); } catch (e) {}
      try { if (t.mips) t.mips.forEach((m) => { if (m && m.close) m.close(); }); } catch (e) {}
    }
    _tileKey(tx, ty) { return `t:${this.config.tileSize}:${tx}:${ty}`; }
    _touchTile(t) { t.lastUsed = ++this.tileClock; }
    _evictLRU(keepKeys) {
      const max = Math.max(8, this.config.cacheTiles || 32);
      if (this.tiles.size <= max) return;
      const arr = Array.from(this.tiles.values()).filter((t) => !keepKeys || !keepKeys.has(t.key)).sort((a, b) => a.lastUsed - b.lastUsed);
      let n = this.tiles.size;
      for (const t of arr) {
        if (n <= max) break;
        if (t.uploading) continue;
        this._disposeTile(t); this.tiles.delete(t.key); n--;
      }
    }

    _tileFor(tx, ty, allowBuild) {
      const src = this._source(); if (!src) return null;
      const ts = this.config.tileSize;
      const x = tx * ts, y = ty * ts;
      if (x >= src.width || y >= src.height) return null;
      const w = Math.min(ts, src.width - x), h = Math.min(ts, src.height - y);
      const key = this._tileKey(tx, ty);
      let t = this.tiles.get(key);
      if (!t) {
        if (!allowBuild) return null;
        t = { key, tx, ty, x, y, w, h, tex: null, canvas: null, image: null, mips: null, lastUsed: 0, dirty: true, dirtyRects: [], uploading: false, uploaded: false, mipsStale: false, generation: this.prefetchGeneration };
        this.tiles.set(key, t);
      } else { this._touchTile(t); }
      if (t.dirty || !t.uploaded) { if (allowBuild) this._buildTile(t); }
      return t;
    }

    _uploadScratch(w, h) {
      let c = this._uploadScratchCanvas;
      if (!c) { c = document.createElement('canvas'); this._uploadScratchCanvas = c; }
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      return c;
    }

    _scheduleMipRefresh(t) {
      if (this.backend !== 'webgl2' && this.backend !== 'webgl1') return;
      if (this._mipTimers.has(t.key)) return;
      const timer = setTimeout(() => {
        this._mipTimers.delete(t.key);
        try {
          const cur = this.tiles.get(t.key);
          if (!cur || cur !== t || !cur.tex || !cur.mipsStale || cur.dirty) return;
          const g = this.gl; if (!g) return;
          g.bindTexture(g.TEXTURE_2D, cur.tex);
          g.generateMipmap(g.TEXTURE_2D);
          cur.mipsStale = false;
        } catch (e) {}
      }, 180);
      this._mipTimers.set(t.key, timer);
    }

    _updateTileRects(t) {
      const src = this._source(); if (!src) return;
      if (this.backend === 'webgpu') { t.dirty = true; t.dirtyRects = []; return; }
      if (!t.canvas || !t.uploaded) { t.dirty = true; t.dirtyRects = []; return; }
      let rx0 = Infinity, ry0 = Infinity, rx1 = -Infinity, ry1 = -Infinity;
      for (const r of t.dirtyRects) {
        if (r.x < rx0) rx0 = r.x; if (r.y < ry0) ry0 = r.y;
        if (r.x + r.w > rx1) rx1 = r.x + r.w; if (r.y + r.h > ry1) ry1 = r.y + r.h;
      }
      t.dirtyRects.length = 0;
      rx0 = clamp(Math.floor(rx0), t.x, t.x + t.w); ry0 = clamp(Math.floor(ry0), t.y, t.y + t.h);
      rx1 = clamp(Math.ceil(rx1), t.x, t.x + t.w); ry1 = clamp(Math.ceil(ry1), t.y, t.y + t.h);
      const rw = rx1 - rx0, rh = ry1 - ry0;
      if (rw <= 0 || rh <= 0) return;
      const lx = rx0 - t.x, ly = ry0 - t.y;
      try {
        const cx = t.canvas.getContext('2d');
        cx.setTransform(1, 0, 0, 1, 0, 0);
        cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
        cx.clearRect(lx, ly, rw, rh);
        cx.drawImage(src, rx0, ry0, rw, rh, lx, ly, rw, rh);
        if (this.backend === 'webgl2' || this.backend === 'webgl1') {
          const gl = this.gl; if (!gl || !t.tex) return;
          const sc = this._uploadScratch(rw, rh);
          const sctx = sc.getContext('2d');
          sctx.setTransform(1, 0, 0, 1, 0, 0);
          sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
          sctx.clearRect(0, 0, rw, rh);
          sctx.drawImage(src, rx0, ry0, rw, rh, 0, 0, rw, rh);
          gl.bindTexture(gl.TEXTURE_2D, t.tex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, lx, ly, gl.RGBA, gl.UNSIGNED_BYTE, sc);
          if (this.config.mipmaps) { t.mipsStale = true; this._scheduleMipRefresh(t); }
        }
      } catch (e) {
        t.dirty = true; t.dirtyRects = [];
      }
    }

    // Prepara la tesela: recorte en canvas + subida a GPU + mipmaps (worker si está disponible)
    _buildTile(t) {
      const src = this._source(); if (!src) return;
      t.dirty = false; t.dirtyRects = []; t.mipsStale = false; t.uploading = true;
      try {
        const tm = this._mipTimers && this._mipTimers.get(t.key);
        if (tm) { clearTimeout(tm); this._mipTimers.delete(t.key); }
      } catch (e) {}
      try {
        if (!t.canvas) t.canvas = document.createElement('canvas');
        const c = t.canvas;
        if (c.width !== t.w) c.width = t.w;
        if (c.height !== t.h) c.height = t.h;
        const cx = c.getContext('2d');
        cx.setTransform(1, 0, 0, 1, 0, 0);
        cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
        cx.clearRect(0, 0, t.w, t.h);
        cx.drawImage(src, t.x, t.y, t.w, t.h, 0, 0, t.w, t.h);
        if (this.backend === 'webgl2' || this.backend === 'webgl1') {
          const gl = this.gl; if (!gl) { t.uploading = false; return; }
          if (!t.tex) t.tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, t.tex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
          const pot = (v) => (v & (v - 1)) === 0;
          const canMip = this.config.mipmaps && (this.isWebGL2 || (pot(t.w) && pot(t.h)));
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          if (canMip) {
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            try { gl.generateMipmap(gl.TEXTURE_2D); } catch (e) {}
          } else {
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          }
          t.uploaded = true;
          // Mipmaps asíncronos en worker (si hay workers y WebGL2 con NPOT)
          if (this.workers && this.workers.workers.length && canMip && typeof createImageBitmap === 'function' && this.isWebGL2) {
            try {
              const levels = Math.min(6, Math.floor(Math.log2(Math.max(t.w, t.h))) + 1);
              if (levels > 1) {
                createImageBitmap(c).then((bm) => {
                  this.workers.submit({ key: t.key, bitmap: bm, levels }, (res) => {
                    if (!res || !res.ok || !res.mips.length) return;
                    try {
                      const cur = this.tiles.get(t.key); if (!cur || cur !== t || !t.tex) return;
                      const g = this.gl; if (!g) return;
                      g.bindTexture(g.TEXTURE_2D, t.tex);
                      res.mips.forEach((bm2, idx) => {
                        try { g.texImage2D(g.TEXTURE_2D, idx + 1, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, bm2); } catch (e) {}
                        if (bm2.close) bm2.close();
                      });
                    } catch (e) {}
                  });
                }).catch(() => {});
              }
            } catch (e) {}
          }
        } else if (this.backend === 'webgpu' && this.webgpu) {
          // Subida simple a WebGPU: textura + bind group
          try {
            const dev = this.webgpu.device;
            if (t.gpuTex) t.gpuTex.destroy();
            const tex = dev.createTexture({ size: [t.w, t.h, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
            dev.queue.copyExternalImageToTexture({ source: c }, { texture: tex, premultipliedAlpha: true }, [t.w, t.h]);
            t.gpuTex = tex; t.uploaded = true;
            this.webgpu.textures.set(t.key, { tex, w: t.w, h: t.h });
          } catch (e) { t.uploaded = false; }
        } else { t.uploaded = true; }
      } catch (e) { t.dirty = true; }
      t.uploading = false;
    }

    _schedulePrefetch() {
      if (!this.presenting || !this.config.prefetch) return;
      const gen = ++this.prefetchGeneration;
      if (this.prefetchTimer) clearTimeout(this.prefetchTimer);
      this.prefetchTimer = setTimeout(() => {
        this.prefetchTimer = 0;
        if (!this.presenting || gen !== this.prefetchGeneration) return;
        idle(() => { if (gen !== this.prefetchGeneration || !this.presenting) return; this._prefetchVisible(gen); });
      }, 90);
    }
    _prefetchVisible(gen) {
      const src = this._source(); if (!src) return;
      const bounds = this._visibleDocBounds(); if (!bounds) return;
      const ts = this.config.tileSize;
      const cx0 = Math.floor(bounds.x0 / ts), cy0 = Math.floor(bounds.y0 / ts), cx1 = Math.floor(bounds.x1 / ts), cy1 = Math.floor(bounds.y1 / ts);
      const max = this.tiles.size + (this.config.prefetch || 0) * 2;
      const maxCount = Math.min(8, Math.max(1, this.config.prefetch * 2));
      let built = 0;
      // anillo exterior (una tesela alrededor)
      for (let ty = cy0 - 1; ty <= cy1 + 1 && built < maxCount; ty++) {
        for (let tx = cx0 - 1; tx <= cx1 + 1 && built < maxCount; tx++) {
          if (tx >= cx0 && tx <= cx1 && ty >= cy0 && ty <= cy1) continue;
          if (tx < 0 || ty < 0 || tx * ts >= src.width || ty * ts >= src.height) continue;
          const key = this._tileKey(tx, ty);
          if (this.tiles.has(key)) continue;
          if (gen !== this.prefetchGeneration || this.tiles.size >= max) return;
          const t = this._tileFor(tx, ty, true);
          if (t) built++;
          if (this.tiles.size > this.config.cacheTiles) this._evictLRU(this._visibleTileKeys());
        }
      }
      this._evictLRU(this._visibleTileKeys());
    }
    _visibleTileKeys() {
      const bounds = this._visibleDocBounds(); const keys = new Set();
      if (!bounds) return keys;
      const ts = this.config.tileSize;
      for (let ty = Math.floor(bounds.y0 / ts); ty <= Math.floor(bounds.y1 / ts); ty++)
        for (let tx = Math.floor(bounds.x0 / ts); tx <= Math.floor(bounds.x1 / ts); tx++) keys.add(this._tileKey(tx, ty));
      return keys;
    }

    // -------------------------------------------------------------------------
    // Geometría de cámara (mapea coordenadas de documento a píxeles CSS)
    // -------------------------------------------------------------------------
    _baseStage() {
      if (this._baseCache) return this._baseCache;
      const sw = this.viewSize; if (!sw) return null;
      const wrap = document.querySelector('.stage-wrap'); const stage = document.getElementById('canvasStage');
      if (!wrap || !stage) return null;
      const cs = getComputedStyle(wrap);
      const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0, padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
      const wrapW = sw.w, wrapH = sw.h;
      const areaCx = padL + Math.max(1, wrapW - padL - padR) / 2;
      const areaCy = padT + Math.max(1, wrapH - padT - padB) / 2;
      const stageW = stage.offsetWidth || Math.max(1, stage.clientWidth), stageH = stage.offsetHeight || Math.max(1, stage.clientHeight);
      // Se cachea: antes se leía getComputedStyle + offsetWidth en cada frame de cámara/trazo.
      this._baseCache = { cx: areaCx, cy: areaCy, w: stageW, h: stageH, left: areaCx - stageW / 2, top: areaCy - stageH / 2 };
      return this._baseCache;
    }
    _affine() {
      const base = this._baseStage(); const src = this._source(); const cam = this.cameraRef.current;
      if (!base || !src) return null;
      const sw = this.viewSize; if (!sw) return null;
      const W = sw.w, H = sw.h;
      const docW = src.width, docH = src.height; if (!docW || !docH) return null;
      const zoom = cam.zoom, rot = (cam.rot || 0) * Math.PI / 180;
      const cos = Math.cos(rot), sin = Math.sin(rot);
      const sx = zoom * base.w / docW, sy = zoom * base.h / docH;
      // px = cx + panX + cos*sx*(x - docW/2) - sin*sy*(y - docH/2)
      const a = cos * sx, b = -sin * sy, c = sin * sx, d = cos * sy;
      const e = base.cx + cam.panX - a * docW / 2 - b * docH / 2;
      const f = base.cy + cam.panY - c * docW / 2 - d * docH / 2;
      // a clip space (y invertida): clipX = (px/W)*2-1; clipY = 1-(py/H)*2
      const kx = 2 / W, ky = -2 / H;
      return {
        aCss: a, bCss: b, cCss: c, dCss: d, eCss: e, fCss: f,
        W, H, docW, docH,
        aClip: a * kx, bClip: b * kx, cClip: c * ky, dClip: d * ky,
        eClip: e * kx - 1, fClip: f * ky + 1
      };
    }
    _visibleDocBounds() {
      const A = this._affine(); if (!A) return null;
      const det = A.aCss * A.dCss - A.bCss * A.cCss;
      if (Math.abs(det) < 1e-9) return null;
      const inv = (px, py) => {
        const dx = px - A.eCss, dy = py - A.fCss;
        return { x: (dx * A.dCss - dy * A.bCss) / det, y: (-dx * A.cCss + dy * A.aCss) / det };
      };
      const cs = [inv(0, 0), inv(A.W, 0), inv(0, A.H), inv(A.W, A.H)];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      cs.forEach((p) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
      return { x0: clamp(Math.floor(x0), 0, A.docW), y0: clamp(Math.floor(y0), 0, A.docH), x1: clamp(Math.ceil(x1), 0, A.docW), y1: clamp(Math.ceil(y1), 0, A.docH) };
    }

    // -------------------------------------------------------------------------
    // Render
    // -------------------------------------------------------------------------
    requestRender() {
      if (this.renderRaf) return;
      this.renderRaf = requestAnimationFrame(() => { this.renderRaf = 0; this.render(); });
    }
    render() {
      if (!this.presenting || !this.engineReady) return;
      const t0 = now();
      const A = this._affine(); const cv = this.viewCanvasRef.current;
      if (!A || !cv) return;
      if (cv.width !== this.viewSize.bw || cv.height !== this.viewSize.bh) this._resizeCanvases();
      const dpr = this.viewSize.dpr;
      if (this.backend === 'canvas2d') { this._renderCanvas2D(A, cv, dpr); return; }
      if (this.backend === 'webgpu') { this._renderWebGPU(A, cv, dpr); this._monitorFrame(t0); return; }
      const gl = this.gl; if (!gl) { this._fallbackCanvas2D('sin-gl'); return; }
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.glProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glBuffer);
      gl.enableVertexAttribArray(this.glUniforms.aPos);
      gl.vertexAttribPointer(this.glUniforms.aPos, 2, gl.FLOAT, false, 0, 0);
      // convertir affine CSS->clip usando tamaño real del canvas
      const kx = 2 / this.viewSize.w, ky = -2 / this.viewSize.h;
      // gl_Position = uOff + uAx * d.x + uAy * d.y; (uAx/uAy con .xy)
      gl.uniform4f(this.glUniforms.uOff, A.eCss * kx - 1, A.fCss * ky + 1, 0, 0);
      gl.uniform4f(this.glUniforms.uAx, A.aCss * kx, A.cCss * ky, 0, 0);
      gl.uniform4f(this.glUniforms.uAy, A.bCss * kx, A.dCss * ky, 0, 0);
      gl.activeTexture(gl.TEXTURE0); gl.uniform1i(this.glUniforms.uTex, 0);
      const ts = this.config.tileSize;
      const b = this._visibleDocBounds() || { x0: 0, y0: 0, x1: this._docW, y1: this._docH };
      const tx0 = Math.floor(b.x0 / ts), ty0 = Math.floor(b.y0 / ts), tx1 = Math.floor(Math.max(0, b.x1 - 1) / ts), ty1 = Math.floor(Math.max(0, b.y1 - 1) / ts);
      const keep = new Set();
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const t = this._tileFor(tx, ty, true); if (!t || !t.tex) continue;
          keep.add(t.key); this._touchTile(t);
          gl.bindTexture(gl.TEXTURE_2D, t.tex);
          gl.uniform4f(this.glUniforms.uRect, t.x, t.y, t.w, t.h);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      }
      this._evictLRU(keep);
      this._monitorFrame(t0);
    }
    _renderWebGPU(A, cv, dpr) {
      try {
        const g = this.webgpu; if (!g) return;
        const { device, ctx, pipeline, sampler } = g;
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(pipeline);
        const kx = 2 / this.viewSize.w, ky = -2 / this.viewSize.h;
        const ts = this.config.tileSize;
        const b = this._visibleDocBounds() || { x0: 0, y0: 0, x1: this._docW, y1: this._docH };
        const tx0 = Math.floor(b.x0 / ts), ty0 = Math.floor(b.y0 / ts), tx1 = Math.floor(Math.max(0, b.x1 - 1) / ts), ty1 = Math.floor(Math.max(0, b.y1 - 1) / ts);
        const keep = new Set();
        for (let ty = ty0; ty <= ty1; ty++) {
          for (let tx = tx0; tx <= tx1; tx++) {
            const t = this._tileFor(tx, ty, true); if (!t || !t.gpuTex) continue;
            keep.add(t.key); this._touchTile(t);
            let entry = g.bindGroups.get(t.key);
            if (!entry || entry.tex !== t.gpuTex) {
              const ubuf = device.createBuffer({ size: 16 * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
              const vals = new Float32Array([t.x, t.y, t.w, t.h, A.aCss * kx, A.cCss * ky, 0, 0, A.bCss * kx, A.dCss * ky, 0, 0, A.eCss * kx - 1, A.fCss * ky + 1, 0, 0]);
              device.queue.writeBuffer(ubuf, 0, vals);
              const bg = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
                { binding: 0, resource: { buffer: ubuf } },
                { binding: 1, resource: sampler },
                { binding: 2, resource: t.gpuTex.createView() }
              ] });
              entry = { tex: t.gpuTex, bg, ubuf }; g.bindGroups.set(t.key, entry);
            }
            pass.setBindGroup(0, entry.bg);
            pass.draw(6, 1, 0, 0);
          }
        }
        pass.end();
        device.queue.submit([encoder.finish()]);
        this._evictLRU(keep);
      } catch (e) { console.warn('[KreaAdaptive] WebGPU render falló:', e); this._fallbackCanvas2D('webgpu-error'); }
    }
    _renderCanvas2D(A, cv, dpr) {
      const ctx = cv.getContext('2d'); if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      const ts = this.config.tileSize;
      const b = this._visibleDocBounds() || { x0: 0, y0: 0, x1: this._docW, y1: this._docH };
      const tx0 = Math.floor(b.x0 / ts), ty0 = Math.floor(b.y0 / ts), tx1 = Math.floor(Math.max(0, b.x1 - 1) / ts), ty1 = Math.floor(Math.max(0, b.y1 - 1) / ts);
      const keep = new Set();
      ctx.setTransform(A.aCss * dpr, A.cCss * dpr, A.bCss * dpr, A.dCss * dpr, A.eCss * dpr, A.fCss * dpr);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const t = this._tileFor(tx, ty, true); if (!t || !t.canvas) continue;
        keep.add(t.key); this._touchTile(t);
        ctx.drawImage(t.canvas, t.x, t.y);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this._evictLRU(keep);
    }
    _monitorFrame(t0) {
      const dt = t0 - (this.lastFrameAt || t0);
      this.lastFrameAt = t0;
      if (dt > 0 && dt < 300) {
        this.fpsSamples.push(1000 / dt);
        if (this.fpsSamples.length > 45) {
          const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
          this.fpsSamples.length = 0;
          if (avg < 42 && this.degradeStep < 4) this.degrade(`fps ${Math.round(avg)}`);
        }
      }
    }

    degrade(reason) {
      this.degradeStep++;
      const cfg = this.config;
      cfg.renderScale = Math.max(0.45, (cfg.renderScale || 0.85) * 0.85);
      cfg.dprCap = Math.max(1, (cfg.dprCap || 1.5) * 0.85);
      if (this.degradeStep >= 2) cfg.mipmaps = false;
      if (this.degradeStep >= 2) cfg.prefetch = Math.max(0, (cfg.prefetch || 0) - 1);
      if (this.degradeStep >= 3 && cfg.tileSize > 128) this._resizeTileGrid(cfg.tileSize / 2);
      if (this.degradeStep === 4 && this.workers && this.workers.workers.length) { try { this.workers.destroy(); this.workers = new WorkerPool(0); cfg.workers = 0; } catch (e) {} }
      if (this.degradeStep >= 5 && this.backend !== 'canvas2d') { this._fallbackCanvas2D('degradación ' + reason); return; }
      this._resizeCanvases(); this._clearTiles(); this.fullDirty = true; this.requestRender(); this._updateHud();
      this._emit('degrade', { reason, step: this.degradeStep, status: this.status() });
      console.info('[KreaAdaptive] degradación', this.degradeStep, reason, cfg);
    }
    _resizeTileGrid(newSize) {
      const old = this.config.tileSize;
      let ts = clamp(Math.round(newSize), 128, 512);
      if (ts >= old) return;
      this._clearTiles(); this.config.tileSize = ts;
    }

    _fallbackCanvas2D(reason) {
      console.warn('[KreaAdaptive] fallback Canvas2D:', reason);
      this.presenting = false;
      try { document.documentElement.classList.remove('adaptive-presentation'); } catch (e) {}
      try { this._clearTiles(); } catch (e) {}
      try { if (this.webgpu) { this.webgpu.device.destroy && this.webgpu.device.destroy(); } } catch (e) {}
      this.webgpu = null; this.gl = null;
      this.backend = 'canvas2d'; this.config.backend = 'canvas2d';
      this._updateHud();
      this._emit('fallback', { reason, status: this.status() });
      try { if (K && K.applyViewTransform) K.applyViewTransform(); } catch (e) {}
    }

    // -------------------------------------------------------------------------
    // Trazo activo en capa superior (coalescido + predicho + pool de buffers)
    // + commit asíncrono a capas/animación a 12 FPS
    // -------------------------------------------------------------------------
    _strokeCtx() {
      const cv = this.strokeCanvasRef.current; if (!cv) return null;
      const sw = this.viewSize; if (!sw) return null;
      if (cv.width !== sw.bw || cv.height !== sw.bh) { cv.width = sw.bw; cv.height = sw.bh; cv.style.width = sw.w + 'px'; cv.style.height = sw.h + 'px'; }
      return cv.getContext('2d');
    }
    // API de trazo: recibe eventos/puntos en coordenadas de viewport CSS
    beginStroke(ev, opts) {
      const buf = this._borrowBuffer();
      const b = K.currentBrushOptions ? K.currentBrushOptions() : { size: 12, opacity: 1 };
      const layer = K.activeLayer && K.activeLayer();
      const point = this._evtPoint(ev, 0);
      this.stroke = {
        id: ev && ev.pointerId != null ? ev.pointerId : 1, buffer: buf, opts: Object.assign({ size: b.size || 12, opacity: b.opacity == null ? 1 : b.opacity, color: (K.state && K.state.color) || '#111' }, opts || {}),
        points: [], last: point, predicted: [], layer, startAt: now(), lastCommitAt: now(), dirty: null, pointerType: ev && ev.pointerType || 'pen',
        pressure: ev && ev.pressure != null ? clamp(ev.pressure, 0.02, 1) : 0.6, tiltX: ev && ev.tiltX || 0, tiltY: ev && ev.tiltY || 0
      };
      this._pushStrokeBuffer(point, this.stroke.pressure);
      this._drawStrokeOverlay();
      this._scheduleStrokeCommit();
      return true;
    }
    moveStroke(ev) {
      if (!this.stroke) return false;
      const raw = (ev && typeof ev.getCoalescedEvents === 'function' && ev.getCoalescedEvents()) || (ev ? [ev] : []);
      for (const e of raw) {
        const p = this._evtPoint(e, raw.length > 1 ? 0 : (ev && ev.pressure));
        const pr = e && e.pressure != null && e.pressure > 0 ? clamp(e.pressure, 0.02, 1) : (ev && ev.pressure != null && ev.pressure > 0 ? clamp(ev.pressure, 0.02, 1) : this.stroke.pressure);
        this._pushStrokeBuffer(p, pr);
        const s = this.stroke; s.pressure = pr; s.last = p;
        if (s.buffer.used < 4096 - 4) { s.buffer.data.set([p.x, p.y, pr, now()], s.buffer.used); s.buffer.used += 4; }
      }
      // puntos predichos: se dibujan solo como previsualización efímera en la capa superior
      try {
        const pred = ev && typeof ev.getPredictedEvents === 'function' ? ev.getPredictedEvents() : [];
        this.stroke.predicted = pred ? pred.map((e) => this._evtPoint(e, e.pressure)) : [];
      } catch (e) { this.stroke.predicted = []; }
      this._drawStrokeOverlay();
      return true;
    }
    endStroke(ev) {
      if (!this.stroke) return false;
      const s = this.stroke;
      // último punto + predicciones descartadas
      if (ev) { const p = this._evtPoint(ev, ev.pressure); this._pushStrokeBuffer(p, ev.pressure || s.pressure); }
      s.predicted = [];
      // commit final inmediato (no esperar al tick de 12 FPS)
      this._commitStrokeChunk(true);
      this._drawStrokeOverlay();
      this._returnBuffer(s.buffer);
      this.stroke = null;
      if (this.committer.timer) { clearTimeout(this.committer.timer); this.committer.timer = 0; }
      return true;
    }
    _evtPoint(e, pressure) {
      const wrap = document.querySelector('.stage-wrap'); const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0 };
      if (e && typeof e.clientX === 'number') return { x: e.clientX - r.left, y: e.clientY - r.top };
      if (e && typeof e.x === 'number') return { x: e.x - r.left, y: e.y - r.top };
      return { x: 0, y: 0 };
    }
    _pushStrokeBuffer(p, pressure) {
      const s = this.stroke; if (!s) return;
      const d = s.buffer.data; const i = s.buffer.used;
      if (i + 4 > d.length) return;
      d[i] = p.x; d[i + 1] = p.y; d[i + 2] = clamp(pressure == null ? s.pressure : pressure, 0.02, 1); d[i + 3] = now();
      s.buffer.used += 4;
      s.points.push({ x: p.x, y: p.y, p: clamp(pressure == null ? s.pressure : pressure, 0.02, 1) });
      if (s.points.length > 4096) s.points.splice(0, 1024);
    }
    _drawStrokeOverlay() {
      const ctx = this._strokeCtx(); const s = this.stroke;
      if (!ctx) return;
      const cv = ctx.canvas; const dpr = this.viewSize ? this.viewSize.dpr : 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!s) return;
      const pts = s.points;
      if (!pts.length) return;
      const baseW = Math.max(0.6, (s.opts.size || 12) / 3);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = s.opts.color || '#111';
      ctx.globalAlpha = clamp(s.opts.opacity == null ? 1 : s.opts.opacity, 0.05, 1);
      if (pts.length === 1) {
        ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, Math.max(0.5, baseW * pts[0].p * 0.55), 0, Math.PI * 2); ctx.fillStyle = s.opts.color || '#111'; ctx.fill();
      } else {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          ctx.beginPath(); ctx.lineWidth = Math.max(0.5, baseW * (a.p + b.p) * 0.62); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      // predicción: extremo corto translúcido (se sustituye por puntos reales al llegar)
      if (s.predicted && s.predicted.length) {
        const last = pts[pts.length - 1];
        ctx.save(); ctx.globalAlpha *= 0.45; ctx.beginPath(); ctx.lineWidth = Math.max(0.6, baseW * s.pressure * 0.7);
        ctx.moveTo(last.x, last.y); s.predicted.forEach((pp) => ctx.lineTo(pp.x, pp.y)); ctx.stroke(); ctx.restore();
      }
    }
    _scheduleStrokeCommit() {
      if (this.committer.timer) return;
      const period = Math.round(1000 / 12); // 12 FPS de commit asíncrono a capas/animación
      const tick = () => {
        this.committer.timer = 0;
        if (!this.stroke) return;
        this._commitStrokeChunk(false);
        if (this.stroke) this.committer.timer = setTimeout(tick, period);
      };
      this.committer.timer = setTimeout(tick, period);
    }
    _commitStrokeChunk(final) {
      const s = this.stroke; if (!s) return;
      const layer = s.layer || (K.activeLayer && K.activeLayer()); if (!layer || !layer.ctx) return;
      const nowT = now();
      if (!final && nowT - s.lastCommitAt < 45) return;
      // regiones sucias en coordenadas de documento
      const sw = this.viewSize; if (!sw) return;
      const src = this._source(); const docW = src ? src.width : (K.state.doc.width), docH = src ? src.height : (K.state.doc.height);
      const A = this._affine(); if (!A) return;
      const det = A.aCss * A.dCss - A.bCss * A.cCss; if (Math.abs(det) < 1e-9) return;
      const toDoc = (p) => { const dx = p.x - A.eCss, dy = p.y - A.fCss; return { x: (dx * A.dCss - dy * A.bCss) / det, y: (-dx * A.cCss + dy * A.aCss) / det }; };
      if (!s.commitIdx) s.commitIdx = 0;
      if (s.commitIdx >= s.points.length) { s.lastCommitAt = nowT; return; }
      const from = Math.max(0, s.commitIdx - 1), to = s.points.length;
      // límite por tick para no bloquear el hilo principal
      const limit = final ? to : Math.min(to, from + 48);
      const baseW = Math.max(0.7, (s.opts.size || 12) / 3);
      const ctx = layer.ctx;
      try {
        ctx.save();
        ctx.globalCompositeOperation = (K.state.tool === 'eraser') ? 'destination-out' : 'source-over';
        ctx.globalAlpha = clamp(s.opts.opacity == null ? 1 : s.opts.opacity, 0.05, 1);
        ctx.strokeStyle = s.opts.color || (K.state && K.state.color) || '#111';
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const scaleDoc = Math.max(docW / Math.max(1, sw.w * (this.cameraRef.current.zoom || 1)), docH / Math.max(1, sw.h * (this.cameraRef.current.zoom || 1)));
        const lw = baseW * scaleDoc;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = Math.max(1, from); i < limit; i++) {
          const a = toDoc(s.points[i - 1]), b = toDoc(s.points[i]);
          const pa = s.points[i - 1].p, pb = s.points[i].p;
          ctx.beginPath(); ctx.lineWidth = Math.max(0.4, lw * (pa + pb) * 0.62);
          ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          minX = Math.min(minX, a.x, b.x); minY = Math.min(minY, a.y, b.y); maxX = Math.max(maxX, a.x, b.x); maxY = Math.max(maxY, a.y, b.y);
        }
        ctx.restore();
        s.commitIdx = limit; s.lastCommitAt = nowT;
        if (isFinite(minX)) {
          const pad = lw + 2;
          const rect = { x: Math.floor(minX - pad), y: Math.floor(minY - pad), w: Math.ceil(maxX - minX + pad * 2), h: Math.ceil(maxY - minY + pad * 2) };
          // commit asíncrono: el repintado de la capa/animación se agenda en idle para no bloquear la entrada
          idle(() => {
            try {
              if (K.renderComposite) K.renderComposite();
              if (K.markDirty) K.markDirty();
              if (K.updateActiveLayerThumb) K.updateActiveLayerThumb(); else if (K.updateLayerThumbnails) K.updateLayerThumbnails();
              this.notifyDocumentChanged(rect);
              this._emit('commit', { rect, final: !!final, fps: 12 });
            } catch (e) {}
          });
        }
      } catch (e) {}
    }

    // -------------------------------------------------------------------------
    // Tableta: OpenTabletDriver / WebHID + lápiz/pointer
    // -------------------------------------------------------------------------
    async connectTablet(opts) {
      // OpenTabletDriver: en escritorio suele exponer la tableta como HID USB;
      // aquí se usa WebHID con filtros de digitizadores/tabletas habituales.
      const out = { ok: false, driver: 'OpenTabletDriver/WebHID', reason: '' };
      try {
        if (!navigator.hid || typeof navigator.hid.requestDevice !== 'function') {
          out.reason = 'WebHID no disponible en este navegador/WebView; se usan eventos pointer con lápiz/presión.';
          this._tabletStatus(out.reason); return out;
        }
        const filters = [
          { usagePage: 0x000D, usage: 0x0002 }, { usagePage: 0x000D, usage: 0x0001 }, { usagePage: 0xFF00 },
          { vendorId: 0x056A }, { vendorId: 0x256C }, { vendorId: 0x28BD }, { vendorId: 0x2FEB }, { vendorId: 0x5543 }
        ];
        const devices = await navigator.hid.requestDevice({ filters });
        const dev = devices && devices[0];
        if (!dev) { out.reason = 'Sin tableta seleccionada'; return out; }
        if (!dev.opened) await dev.open();
        dev.addEventListener('inputreport', (ev) => this._onHidReport(ev));
        this.tablet.device = dev; this.tablet.connected = true; this.tablet.driver = 'OpenTabletDriver/WebHID';
        this.tablet.name = (dev.productName || 'Tableta HID');
        out.ok = true; this._tabletStatus('Conectada: ' + this.tablet.name + ' (WebHID)');
        this._emit('tablet', { connected: true, name: this.tablet.name });
        return out;
      } catch (e) {
        out.reason = String(e && e.message || e);
        this._tabletStatus(out.reason); return out;
      }
    }
    disconnectTablet() {
      try { if (this.tablet.device && this.tablet.device.close) this.tablet.device.close(); } catch (e) {}
      this._tabletDisconnected();
    }
    _tabletDisconnected() {
      this.tablet.device = null; this.tablet.connected = false; this.tablet.active = false; this.tablet.down = false;
      this._tabletStatus('Tableta desconectada');
      this._emit('tablet', { connected: false });
    }
    _tabletStatus(msg) { try { if (K && K.showToast) K.showToast('Tableta: ' + msg); } catch (e) {} }
    _onHidReport(ev) {
      // Parser heurístico para reportes HID de tabletas (Wacom/Huion/XP-Pen/OTD-compatible)
      try {
        const u8 = new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength);
        if (u8.length < 4) return;
        const rider = ev.reportId || 0;
        let x = 0, y = 0, pressure = 0, tip = false, tiltX = 0, tiltY = 0;
        // Wacom Intuos/One típico: reportId 2/8, 8+ bytes big-endian (x,y,pressure)
        if ((rider === 2 || rider === 8 || rider === 12) && u8.length >= 7) {
          x = (u8[0] << 8) | u8[1]; y = (u8[2] << 8) | u8[3]; pressure = (u8[4] << 8) | u8[5];
          tiltX = (u8.length > 6 ? (u8[6] << 24 >> 24) : 0); tiltY = (u8.length > 7 ? (u8[7] << 24 >> 24) : 0);
          tip = pressure > 0 || (u8[5] & 1) === 1;
        } else if ((rider === 7 || rider === 6) && u8.length >= 8) {
          // Huion/XP-Pen/OTD genérico little-endian: x(LE16), y(LE16), presión(LE16), flags
          x = u8[0] | (u8[1] << 8); y = u8[2] | (u8[3] << 8); pressure = u8[4] | (u8[5] << 8);
          tip = (u8[6] & 1) === 1 || pressure > 12;
        } else {
          // heurística general: buscar máximos y presión en bytes altos
          if (u8.length >= 8) {
            x = (u8[0] << 8) | u8[1]; y = (u8[2] << 8) | u8[3];
            pressure = Math.max((u8[4] << 8) | u8[5], u8[6] * 16);
            tip = pressure > 8;
          } else return;
        }
        if (!this.tablet.maxX || x > this.tablet.maxX) this.tablet.maxX = Math.max(x, 1000);
        if (!this.tablet.maxY || y > this.tablet.maxY) this.tablet.maxY = Math.max(y, 1000);
        const nx = x / this.tablet.maxX, ny = y / this.tablet.maxY;
        const wrap = document.querySelector('.stage-wrap'); const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
        const sample = { x: r.left + nx * r.width, y: r.top + ny * r.height, pressure: clamp(pressure / 4095, 0.01, 1), tiltX, tiltY, down: tip };
        this.feedTabletSample(sample);
      } catch (e) {}
    }
    feedTabletSample(sample) {
      if (!sample) return;
      this.tablet.samples++; this.tablet.last = sample; this.tablet.active = true;
      const down = !!sample.down;
      const was = !!this.tablet.lastDown;
      const target = (K.el && K.el.view) || null;
      try {
        const opts = { bubbles: true, cancelable: true, pointerId: this.tablet.pointerId, pointerType: 'pen', isPrimary: true, pressure: clamp(sample.pressure == null ? 0.5 : sample.pressure, 0.01, 1), tiltX: sample.tiltX || 0, tiltY: sample.tiltY || 0, buttons: down ? 1 : 0, clientX: sample.x, clientY: sample.y, width: 1, height: 1 };
        if (target) {
          if (down && !was) target.dispatchEvent(new PointerEvent('pointerdown', Object.assign({}, opts, { button: 0 })));
          else if (down && was) target.dispatchEvent(new PointerEvent('pointermove', Object.assign({}, opts, { button: -1 })));
          else if (!down && was) { target.dispatchEvent(new PointerEvent('pointermove', Object.assign({}, opts, { button: -1 }))); target.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, opts, { button: 0 }))); }
        }
      } catch (e) {}
      this.tablet.lastDown = down;
    }
    enablePenPointerCapture(target) {
      // Usa pointerrawupdate (si existe) para muestrear lápiz/pen con coalescidos + predichos
      const el = target || (K.el && K.el.view); if (!el || this._penBound) return; this._penBound = true;
      const handler = (ev) => {
        if (ev.pointerType !== 'pen') return;
        this.feedTabletSample({ x: ev.clientX, y: ev.clientY, pressure: ev.pressure, tiltX: ev.tiltX, tiltY: ev.tiltY, down: ev.buttons > 0 });
      };
      try { el.addEventListener('pointerrawupdate', handler, { passive: true }); } catch (e) { el.addEventListener('pointermove', handler, { passive: true }); }
    }

    // -------------------------------------------------------------------------
    // API de pruebas / extensión
    // -------------------------------------------------------------------------
    _debug() {
      return {
        status: this.status(), tiles: Array.from(this.tiles.values()).map((t) => ({ key: t.key, x: t.x, y: t.y, w: t.w, h: t.h, uploaded: !!t.uploaded, dirty: !!t.dirty, dirtyRects: t.dirtyRects ? t.dirtyRects.length : 0, mipsStale: !!t.mipsStale })),
        dirty: this.dirty, fullDirty: this.fullDirty, pool: this.bufferPool.length, stroke: this.stroke ? { points: this.stroke.points.length, predicted: this.stroke.predicted.length, bufferUsed: this.stroke.buffer.used } : null,
        tablet: this.tablet
      };
    }
    benchmarkNow() { this.benchmark = runBenchmark(); this._emit('benchmark', this.benchmark); return this.benchmark; }
    destroy() {
      try { if (this._monitorTimer) clearInterval(this._monitorTimer); if (this._sourcePoll) clearInterval(this._sourcePoll); } catch (e) {}
      try { if (this.committer && this.committer.timer) clearTimeout(this.committer.timer); } catch (e) {}
      try { if (this.resizeObs) this.resizeObs.disconnect(); } catch (e) {}
      try { if (this.workers) this.workers.destroy(); } catch (e) {}
      try { if (this.root) this.root.unmount(); } catch (e) {}
      try { if (this.mountEl && this.mountEl.parentNode) this.mountEl.parentNode.removeChild(this.mountEl); } catch (e) {}
    }
  }

  // ---------------------------------------------------------------------------
  // Arranque + API pública
  // ---------------------------------------------------------------------------
  let engine = null;
  const api = {
    get engine() { return engine; },
    get ready() { return !!(engine && engine.engineReady); },
    get status() { return engine ? engine.status() : null; },
    isPresenting() { return !!(engine && engine.presenting); },
    setCamera(cam) { if (engine) engine.setCamera(cam); },
    notifyDocumentChanged(rect) { if (engine) engine.notifyDocumentChanged(rect); },
    requestRender() { if (engine) engine.requestRender(); },
    toggleHud(force) { if (engine) engine.toggleHud(force); },
    connectTablet(opts) { return engine ? engine.connectTablet(opts) : Promise.resolve({ ok: false, reason: 'motor no listo' }); },
    disconnectTablet() { if (engine) engine.disconnectTablet(); },
    feedTabletSample(s) { if (engine) engine.feedTabletSample(s); },
    enablePenPointerCapture(el) { if (engine) engine.enablePenPointerCapture(el); },
    beginStroke(ev, opts) { return engine ? engine.beginStroke(ev, opts) : false; },
    moveStroke(ev) { return engine ? engine.moveStroke(ev) : false; },
    endStroke(ev) { return engine ? engine.endStroke(ev) : false; },
    benchmarkNow() { return engine ? engine.benchmarkNow() : null; },
    fallback(reason) { if (engine) engine._fallbackCanvas2D(reason || 'manual'); },
    _debug() { return engine ? engine._debug() : null; },
    _engine: () => engine
  };
  window.KreaAdaptive = api;

  // En Linux de escritorio (Fedora/RPM, DEB, AppImage, tar.gz) algunos drivers
  // de Chromium pintan mal las teselas WebGL/WebGPU (bloques grises sobre el lienzo).
  // Se usa directamente el render Canvas 2D, estable y sin artefactos.
  function adaptiveDisabledReason() {
    try {
      const q = new URLSearchParams(location.search || '');
      if (q.get('render') === '2d' || q.get('gpu') === 'off' || q.get('safe') === '1') return 'param';
      const ua = navigator.userAgent || '', plat = navigator.platform || '';
      const android = /Android/i.test(ua);
      if (!android && !/CrOS/i.test(ua) && (/Linux/i.test(plat) || /X11;.*Linux|Wayland.*Linux/i.test(ua))) return 'linux-desktop';
    } catch (e) {}
    return '';
  }

  async function boot() {
    if (engine) return;
    const disabled = adaptiveDisabledReason();
    if (disabled) {
      window.KreaAdaptive._ready = true;
      window.KreaAdaptive._disabled = disabled;
      try { document.dispatchEvent(new CustomEvent('krea:adaptive-ready', { detail: { disabled: true, reason: disabled } })); } catch (e) {}
      return;
    }
    if (!window.React || !window.ReactDOM || !window.Krea) { setTimeout(boot, 180); return; }
    if (window.KreaNativeEngine && KreaNativeEngine.isActive && KreaNativeEngine.isActive()) {
      // El motor nativo pinta el lienzo en Android; el motor adaptativo sigue disponible
      // para tableta/trazo y se activará cuando el nativo no esté disponible.
    }
    engine = new AdaptiveEngine();
    await engine.init();
    window.KreaAdaptive._ready = true;
    try { document.dispatchEvent(new CustomEvent('krea:adaptive-ready', { detail: api.status })); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 120));
  else setTimeout(boot, 120);
})();
