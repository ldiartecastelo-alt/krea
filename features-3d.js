(() => {
  'use strict';
  // =========================================================================
  // Capa 3D local (paridad ibisPaint 14.1) — Canvas 2D, sin librerías externas
  //  · Escena: cielo degradado (Color del cielo 1/2), suelo, rejilla, sombras.
  //  · Objetos: maniquíes (3 poses), primitivas, silla y .obj importados.
  //  · Edición: barra Objeto / Cámara / Lista / Menú, hojas inferiores,
  //    manipulador en el lienzo (mover / rotar / escalar), lista y ajustes.
  // =========================================================================
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) return;
  const $ = U.$;
  const clamp = K.clamp;

  // -------------------------------------------------------------------------
  // Matemáticas 3D básicas
  // -------------------------------------------------------------------------
  const rad = (d) => (d * Math.PI) / 180;
  const hexRgb = (h) => {
    if (Array.isArray(h)) return h;
    if (typeof h !== 'string') return [200, 207, 216];
    if (/^#[0-9a-f]{3}$/i.test(h)) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    if (!/^#[0-9a-f]{6}$/i.test(h)) return [200, 207, 216];
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  };
  const rotX = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
  const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
  const rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const subv = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const addv = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mulv = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

  // -------------------------------------------------------------------------
  // Mallas procedurales propias
  // -------------------------------------------------------------------------
  function newMesh() { return { verts: [], faces: [] }; }
  function addPoly(mesh, pts, color) {
    const base = mesh.verts.length;
    pts.forEach((p) => mesh.verts.push(p));
    mesh.faces.push({ v: pts.map((_, i) => base + i), color: hexRgb(color) });
  }
  function addBox(mesh, c, s, color, rot = [0, 0, 0]) {
    const hx = s[0] / 2, hy = s[1] / 2, hz = s[2] / 2;
    const corners = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      let p = [x * hx, y * hy, z * hz];
      if (rot[0]) p = rotX(p, rad(rot[0])); if (rot[1]) p = rotY(p, rad(rot[1])); if (rot[2]) p = rotZ(p, rad(rot[2]));
      corners.push([p[0] + c[0], p[1] + c[1], p[2] + c[2]]);
    }
    const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    F.forEach((f) => addPoly(mesh, f.map((i) => corners[i]), color));
  }
  function addCylinder(mesh, p0, p1, r0, r1, color, sides = 9, caps = true) {
    const axis = subv(p1, p0); const len = Math.hypot(axis[0], axis[1], axis[2]) || 1e-6;
    const az = mulv(axis, 1 / len);
    const ref = Math.abs(az[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(az, ref)); const v = norm(cross(az, u));
    const ring0 = [], ring1 = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2; const ca = Math.cos(a), sa = Math.sin(a);
      const radial = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
      ring0.push(addv(p0, mulv(radial, r0))); ring1.push(addv(p1, mulv(radial, r1)));
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      addPoly(mesh, [ring0[i], ring0[j], ring1[j], ring1[i]], color);
    }
    if (caps) for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      addPoly(mesh, [p0, ring0[j], ring0[i]], color);
      addPoly(mesh, [p1, ring1[i], ring1[j]], color);
    }
  }
  function addSphere(mesh, c, r, color, seg = 10, rings = 7) {
    const pts = [];
    for (let j = 0; j <= rings; j++) {
      const phi = (j / rings) * Math.PI; const row = [];
      for (let i = 0; i < seg; i++) {
        const th = (i / seg) * Math.PI * 2;
        row.push([c[0] + r[0] * Math.sin(phi) * Math.cos(th), c[1] + r[1] * Math.cos(phi), c[2] + r[2] * Math.sin(phi) * Math.sin(th)]);
      }
      pts.push(row);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg;
      if (j === 0) addPoly(mesh, [pts[0][0], pts[1][i2], pts[1][i]], color);
      else if (j === rings - 1) addPoly(mesh, [pts[rings][0], pts[rings - 1][i], pts[rings - 1][i2]], color);
      else addPoly(mesh, [pts[j][i], pts[j][i2], pts[j + 1][i2], pts[j + 1][i]], color);
    }
  }
  function addCone(mesh, c, radius, height, color, seg = 12) {
    const base = c[1] - height / 2, apex = [c[0], c[1] + height / 2, c[2]];
    const ring = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; ring.push([c[0] + Math.cos(a) * radius, base, c[2] + Math.sin(a) * radius]); }
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      addPoly(mesh, [ring[i], ring[j], apex], color);
      addPoly(mesh, [[c[0], base, c[2]], ring[j], ring[i]], color);
    }
  }

  const COL = { body: '#aebfd2', dark: '#879bb2', joint: '#dce4ee', head: '#d8e0ea', foot: '#5f6c7b', eye: '#232b35' };
  function buildMannequin(poseName) {
    const mesh = newMesh();
    const poses = {
      stand: { lArm: [4, -11, 8], rArm: [4, 11, 8], lLeg: [0, -3, 4], rLeg: [0, 3, 4] },
      run: { lArm: [58, -12, 78], rArm: [-52, 12, 82], lLeg: [48, -4, 52], rLeg: [-38, 4, 68] },
      jump: { lArm: [-26, -125, 18], rArm: [-26, 125, 18], lLeg: [26, -14, 58], rLeg: [-22, 14, 50] }
    };
    const pose = poses[poseName] || poses.stand;
    addBox(mesh, [0, 0.96, 0], [0.34, 0.22, 0.22], COL.dark);
    addCylinder(mesh, [0, 1.04, 0], [0, 1.48, 0], 0.2, 0.22, COL.body, 9);
    addCylinder(mesh, [0, 1.48, 0], [0, 1.6, 0], 0.07, 0.06, COL.dark, 7);
    addSphere(mesh, [0, 1.74, 0.01], [0.17, 0.2, 0.175], COL.head, 10, 7);
    addBox(mesh, [0, 1.72, 0.17], [0.05, 0.06, 0.05], COL.dark);
    addBox(mesh, [-0.062, 1.77, 0.158], [0.036, 0.024, 0.02], COL.eye);
    addBox(mesh, [0.062, 1.77, 0.158], [0.036, 0.024, 0.02], COL.eye);
    const arm = (side, ang) => {
      const sx = ang[0], sz = ang[1] * side, bend = ang[2];
      const shoulder = [side * 0.275, 1.44, 0];
      const dir = rotX(rotZ([0, -1, 0], rad(sz)), rad(sx));
      const elbow = addv(shoulder, mulv(dir, 0.36));
      const dir2 = rotX(rotZ([0, -1, 0], rad(sz)), rad(sx + bend));
      const wrist = addv(elbow, mulv(dir2, 0.34));
      addSphere(mesh, shoulder, [0.085, 0.085, 0.085], COL.joint, 8, 5);
      addCylinder(mesh, shoulder, elbow, 0.072, 0.06, COL.body, 8);
      addSphere(mesh, elbow, [0.062, 0.062, 0.062], COL.joint, 8, 5);
      addCylinder(mesh, elbow, wrist, 0.058, 0.048, COL.body, 8);
      addSphere(mesh, wrist, [0.072, 0.072, 0.072], COL.joint, 8, 5);
    };
    arm(1, pose.rArm); arm(-1, pose.lArm);
    const leg = (side, ang) => {
      const sx = ang[0], sz = ang[1] * side, bend = ang[2];
      const hip = [side * 0.12, 0.9, 0];
      const dir = rotX(rotZ([0, -1, 0], rad(sz)), rad(sx));
      const knee = addv(hip, mulv(dir, 0.44));
      const dir2 = rotX(rotZ([0, -1, 0], rad(sz)), rad(sx - bend));
      const ankle = addv(knee, mulv(dir2, 0.44));
      addCylinder(mesh, hip, knee, 0.105, 0.085, COL.body, 8);
      addSphere(mesh, knee, [0.085, 0.085, 0.085], COL.joint, 8, 5);
      addCylinder(mesh, knee, ankle, 0.08, 0.06, COL.body, 8);
      addBox(mesh, [ankle[0], Math.max(0.04, ankle[1] - 0.02), ankle[2] + 0.065], [0.125, 0.075, 0.27], COL.foot, [-8 * (sx / 45), 0, 0]);
    };
    leg(1, pose.rLeg); leg(-1, pose.lLeg);
    let minY = Infinity; mesh.verts.forEach((v) => { if (v[1] < minY) minY = v[1]; });
    if (minY < 0) mesh.verts = mesh.verts.map((v) => [v[0], v[1] - minY, v[2]]);
    return mesh;
  }
  function buildPrimitive(kind) {
    const mesh = newMesh();
    if (kind === 'cube') addBox(mesh, [0, 0.5, 0], [1, 1, 1], '#aab0bb');
    else if (kind === 'sphere') addSphere(mesh, [0, 0.55, 0], [0.55, 0.55, 0.55], '#e08d8d', 14, 9);
    else if (kind === 'cylinder') addCylinder(mesh, [0, 0, 0], [0, 1.1, 0], 0.42, 0.42, '#84c79f', 14);
    else if (kind === 'cone') addCone(mesh, [0, 0.58, 0], 0.5, 1.16, '#e5b56b', 14);
    else if (kind === 'chair') {
      addBox(mesh, [0, 0.48, 0], [0.62, 0.08, 0.62], '#c99a6b');
      addBox(mesh, [0, 0.92, -0.28], [0.62, 0.6, 0.08], '#c99a6b');
      [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]].forEach(([x, z]) => addBox(mesh, [x, 0.22, z], [0.08, 0.44, 0.08], '#a87c52'));
    }
    return mesh;
  }

  // -------------------------------------------------------------------------
  // Catálogo de modelos 3D propios
  // -------------------------------------------------------------------------
  const BUILTIN_MODELS = [
    { id: 'mannequin', name: 'Maniquí', kind: 'mannequin', pose: 'stand', cat: 'Maniquíes' },
    { id: 'mannequin-run', name: 'Maniquí (corriendo)', kind: 'mannequin', pose: 'run', cat: 'Maniquíes' },
    { id: 'mannequin-jump', name: 'Maniquí (saltando)', kind: 'mannequin', pose: 'jump', cat: 'Maniquíes' },
    { id: 'cube', name: 'Cubo', kind: 'cube', cat: 'Primitivas' },
    { id: 'sphere', name: 'Esfera', kind: 'sphere', cat: 'Primitivas' },
    { id: 'cylinder', name: 'Cilindro', kind: 'cylinder', cat: 'Primitivas' },
    { id: 'cone', name: 'Cono', kind: 'cone', cat: 'Primitivas' },
    { id: 'chair', name: 'Silla', kind: 'chair', cat: 'Muebles' }
  ];
  let customModels = [];
  try {
    const saved = JSON.parse(localStorage.getItem('krea:models3d') || '[]');
    if (Array.isArray(saved)) customModels = saved.filter((m) => m && m.id && m.mesh && Array.isArray(m.mesh.verts) && Array.isArray(m.mesh.faces));
  } catch (e) { customModels = []; }
  const meshCache = new Map();
  function findModel(id) { return BUILTIN_MODELS.find((m) => m.id === id) || customModels.find((m) => m.id === id) || null; }
  function getMesh(model) {
    if (!model) return newMesh();
    if (model.mesh) return model.mesh;
    const key = model.kind === 'mannequin' ? 'mannequin:' + (model.pose || 'stand') : 'prim:' + model.kind;
    if (!meshCache.has(key)) meshCache.set(key, model.kind === 'mannequin' ? buildMannequin(model.pose) : buildPrimitive(model.kind));
    return meshCache.get(key);
  }

  // -------------------------------------------------------------------------
  // Estado de la capa 3D (model3d) y migración desde el formato anterior
  // -------------------------------------------------------------------------
  const SCENE_DEFAULTS = {
    showGrid: true, showGround: true, groundColor: '#a6b9e3', showShadow: true,
    showSky: true, skyColor1: '#b3d5eb', skyColor2: '#cdeaf2',
    lightAz: -35, lightEl: 48, lightIntensity: 100, ambientIntensity: 60, lightColor: '#ffffff',
    camYaw: 0, camPitch: 5, camRoll: 0, camZoom: 1, fov: 45, tint: ''
  };
  let objSeq = 1;
  function newObjectId() { return 'o' + Date.now().toString(36) + (objSeq++).toString(36) + Math.floor(Math.random() * 999).toString(36); }
  function makeObject(modelId, name, pose) {
    const model = findModel(modelId);
    const initYaw = model && model.kind === 'cube' ? -24 : 0;
    return { id: newObjectId(), name: name || (model ? model.name : 'Objeto 3D'), modelId, x: 0, y: 0, z: 0, yaw: initYaw, pitch: 0, roll: 0, scale: 1, flipH: false, visible: true, pose: pose || (model && model.pose) || 'stand' };
  }
  function defaultModel3D(modelId, tint) {
    const st = Object.assign({}, SCENE_DEFAULTS, { tint: tint || '', objects: [], selectedId: null });
    if (modelId) { const o = makeObject(modelId); st.objects.push(o); st.selectedId = o.id; }
    return st;
  }
  function upgradeModel3D(layer) {
    let st = layer.model3d;
    if (!st) { st = defaultModel3D(null, ''); layer.model3d = st; return st; }
    // Formato anterior: { modelId, yaw, pitch, roll, scale, tx, ty, camYaw, ... }
    if (!Array.isArray(st.objects)) {
      const objs = [];
      if (st.modelId) {
        objs.push({ id: newObjectId(), name: (findModel(st.modelId) || {}).name || 'Objeto 3D', modelId: st.modelId, x: +st.tx || 0, y: 0, z: 0, yaw: +st.yaw || 0, pitch: +st.pitch || 0, roll: +st.roll || 0, scale: st.scale || 1, flipH: false, visible: true, pose: 'stand' });
      }
      st.objects = objs; st.selectedId = objs[0] ? objs[0].id : null;
    }
    const d = SCENE_DEFAULTS;
    const map = { showGrid: 'showGrid', showGround: 'showGround', groundColor: 'groundColor', showShadow: 'showShadow', showSky: 'showSky', skyColor1: 'skyColor1', skyColor2: 'skyColor2', lightAz: 'lightAz', lightEl: 'lightEl', lightIntensity: 'lightIntensity', ambientIntensity: 'ambientIntensity', lightColor: 'lightColor', camYaw: 'camYaw', camPitch: 'camPitch', camRoll: 'camRoll', camZoom: 'camZoom', fov: 'fov', tint: 'tint' };
    Object.keys(map).forEach((k) => { if (st[k] === undefined || st[k] === null) st[k] = d[k]; });
    if (st.camPitch === undefined) st.camPitch = 5;
    return st;
  }
  const selectedObject = (st) => (st && Array.isArray(st.objects)) ? (st.objects.find((o) => o.id === st.selectedId) || st.objects[0] || null) : null;

  // -------------------------------------------------------------------------
  // Proyección y render por software
  // -------------------------------------------------------------------------
  const TARGET = [0, 0.9, 0];
  const DIST_BASE = 4.4;
  function makeCamera(st, W, H) {
    const fov = clamp(+st.fov || 45, 15, 100);
    const focal = (Math.min(W, H) / 2) / Math.tan(rad(fov) / 2);
    const dist = DIST_BASE / clamp(+st.camZoom || 1, 0.2, 5);
    const camYaw = rad(+st.camYaw || 0), camPitch = rad(+st.camPitch == null ? 5 : +st.camPitch);
    const cx = W / 2, cy = H / 2;
    const toCam = (p) => {
      let q = [p[0] - TARGET[0], p[1] - TARGET[1], p[2] - TARGET[2]];
      q = rotY(q, camYaw); q = rotX(q, camPitch);
      return { x: q[0], y: q[1], z: q[2], depth: dist - q[2] };
    };
    const project = (p) => { const c = toCam(p); const depth = Math.max(0.08, c.depth); return { x: cx + (c.x * focal) / depth, y: cy - (c.y * focal) / depth, depth: c.depth }; };
    const horizonY = cy - focal * Math.tan(camPitch);
    return { toCam, project, focal, dist, cx, cy, horizonY, camPitch, camYaw };
  }
  function objectWorldVerts(obj, mesh) {
    const sc = obj.scale || 1, fx = obj.flipH ? -1 : 1;
    const yaw = rad(obj.yaw || 0), pitch = rad(obj.pitch || 0), roll = rad(obj.roll || 0);
    return mesh.verts.map((v) => {
      let p = [v[0] * sc * fx, v[1] * sc, v[2] * sc];
      p = rotY(p, yaw); p = rotX(p, pitch); p = rotZ(p, roll);
      return [p[0] + (obj.x || 0), p[1] + (obj.y || 0), p[2] + (obj.z || 0)];
    });
  }

  function renderScene(ctx, W, H, layerOrSt, opts = {}) {
    const st = layerOrSt && layerOrSt.objects ? layerOrSt : upgradeSt(layerOrSt);
    if (!st) return;
    const cam = makeCamera(st, W, H);
    ctx.save();
    if (!opts.ignoreRoll && st.camRoll) {
      ctx.translate(W / 2, H / 2); ctx.rotate(rad(st.camRoll)); ctx.translate(-W / 2, -H / 2);
    }
    // Cielo y suelo
    const hY = cam.horizonY;
    if (st.showSky) {
      const gy = clamp(hY, 0, H);
      if (gy > 0) {
        const g = ctx.createLinearGradient(0, 0, 0, gy);
        g.addColorStop(0, st.skyColor1 || '#c9e8f8'); g.addColorStop(1, st.skyColor2 || '#4a86e8');
        ctx.fillStyle = g; ctx.fillRect(-W, -H, W * 3, gy + H);
      }
    }
    if (st.showGround) {
      const gy = clamp(hY, 0, H);
      if (gy < H) { ctx.fillStyle = st.groundColor || '#c7cbf0'; ctx.fillRect(-W, gy, W * 3, H * 2); }
    }
    // Rejilla del suelo (perspectiva real)
    if (st.showGrid && st.showGround) {
      ctx.save();
      const N = 10, ext = 3; // 21 líneas en cada eje
      const baseW = Math.max(1, Math.min(W, H) / 620);
      for (let i = -N; i <= N; i++) {
        const t = (i / N) * ext;
        const major = (i % 5 === 0);
        ctx.strokeStyle = major ? 'rgba(4, 9, 20, .92)' : 'rgba(12, 20, 36, .72)';
        ctx.lineWidth = major ? baseW * 2.3 : baseW;
        const segs = [[[t, 0, -ext], [t, 0, ext]], [[-ext, 0, t], [ext, 0, t]]];
        for (const [a, b] of segs) {
          const ca = cam.toCam(a), cb = cam.toCam(b);
          if (ca.depth <= 0.12 || cb.depth <= 0.12) continue;
          const pa = cam.project(a), pb = cam.project(b);
          if (pa.y < hY - 2 && pb.y < hY - 2) continue;
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        }
      }
      ctx.restore();
    }
    // Sombra proyectada de cada objeto
    if (st.showShadow) {
      const az = rad(+st.lightAz || 0);
      const ldx = -Math.cos(az) * 0.22, ldz = Math.sin(az) * 0.22;
      (st.objects || []).forEach((obj) => {
        if (!obj || obj.visible === false) return;
        const model = findModel(obj.modelId); if (!model) return;
        const mesh = getMeshForObject(obj, model);
        let maxR = 0; mesh.verts.forEach((v) => { const r = Math.hypot(v[0], v[2]) * (obj.scale || 1); if (r > maxR) maxR = r; });
        const radius = Math.max(0.35, maxR * 1.05);
        const baseP = [obj.x + ldx * radius * 2, 0, obj.z + ldz * radius * 2];
        const c = cam.toCam(baseP); if (c.depth <= 0.2) return;
        const p = cam.project(baseP);
        const edge = cam.project([baseP[0] + radius, 0, baseP[2]]);
        const rx = Math.abs(edge.x - p.x) * 1.1; const ry = Math.max(2, rx * Math.abs(Math.sin(cam.camPitch)) * 0.8 + rx * 0.12);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(rx, 1));
        g.addColorStop(0, 'rgba(42,62,104,.62)'); g.addColorStop(0.72, 'rgba(42,62,104,.42)'); g.addColorStop(1, 'rgba(42,62,104,0)');
        ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, Math.max(0.18, ry / Math.max(rx, 1))); ctx.translate(-p.x, -p.y);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(rx, 1), 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
    }
    // Objetos (painter por objeto y por cara)
    const az = rad(+st.lightAz || 0), el = rad(st.lightEl == null ? 48 : +st.lightEl);
    const L = norm([Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)]);
    const lc = hexRgb(st.lightColor || '#ffffff'); const lint = (+st.lightIntensity == null ? 100 : +st.lightIntensity) / 100;
    const amb = (+st.ambientIntensity == null ? 60 : +st.ambientIntensity) / 100;
    const drawList = [];
    (st.objects || []).forEach((obj) => {
      if (!obj || obj.visible === false) return;
      const model = findModel(obj.modelId); if (!model) return;
      const mesh = getMeshForObject(obj, model); if (!mesh || !mesh.faces.length) return;
      const world = objectWorldVerts(obj, mesh);
      let zsum = 0, zn = 0;
      for (let i = 0; i < world.length; i += Math.max(1, Math.floor(world.length / 12))) { zsum += cam.toCam(world[i]).depth; zn++; }
      drawList.push({ obj, mesh, world, order: zn ? zsum / zn : 1e9 });
    });
    drawList.sort((a, b) => b.order - a.order);
    const edgeW = Math.max(0.6, Math.min(W, H) / 1000);
    drawList.forEach(({ obj, mesh, world }) => {
      const faces = [];
      mesh.faces.forEach((f) => {
        const wp = f.v.map((i) => world[i]);
        const cp = wp.map(cam.toCam);
        if (cp.some((p) => p.depth <= 0.12)) return;
        const n = norm(cross(subv(wp[1], wp[0]), subv(wp[2], wp[0])));
        const ndl = Math.abs(n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
        const shade = clamp(0.26 + amb * 0.55 + lint * 0.78 * ndl, 0.12, 1.55);
        const base = f.color || [200, 207, 216];
        const col = `rgb(${Math.min(255, Math.round(base[0] * shade * (lc[0] / 255)))},${Math.min(255, Math.round(base[1] * shade * (lc[1] / 255)))},${Math.min(255, Math.round(base[2] * shade * (lc[2] / 255)))})`;
        const pts = cp.map((p) => ({ x: cam.cx + (p.x * cam.focal) / p.depth, y: cam.cy - (p.y * cam.focal) / p.depth }));
        const avg = cp.reduce((s, p) => s + p.depth, 0) / cp.length;
        faces.push({ pts, col, depth: avg });
      });
      faces.sort((a, b) => b.depth - a.depth);
      faces.forEach((f) => {
        ctx.beginPath(); ctx.moveTo(f.pts[0].x, f.pts[0].y);
        for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
        ctx.closePath(); ctx.fillStyle = f.col; ctx.fill();
        ctx.strokeStyle = 'rgba(18,26,40,.22)'; ctx.lineWidth = edgeW; ctx.stroke();
      });
    });
    ctx.restore();
  }
  function upgradeSt(st) {
    // Estado plano (no capa): garantiza arrays y valores por defecto sin mutar formato antiguo
    if (!st) return null;
    if (!Array.isArray(st.objects)) { st.objects = st.modelId ? [{ id: 'legacy', name: 'Objeto 3D', modelId: st.modelId, x: +st.tx || 0, y: 0, z: 0, yaw: +st.yaw || 0, pitch: +st.pitch || 0, roll: +st.roll || 0, scale: st.scale || 1, flipH: false, visible: true, pose: 'stand' }] : []; st.selectedId = st.objects[0] ? st.objects[0].id : null; }
    const d = SCENE_DEFAULTS; Object.keys(d).forEach((k) => { if (st[k] === undefined || st[k] === null) st[k] = d[k]; });
    return st;
  }
  function getMeshForObject(obj, model) {
    if (model.kind === 'mannequin') {
      const pose = obj.pose || model.pose || 'stand';
      const key = 'mannequin:' + pose;
      if (!meshCache.has(key)) meshCache.set(key, buildMannequin(pose));
      return meshCache.get(key);
    }
    return getMesh(model);
  }

  function render3DLayer(layer) {
    if (!layer || layer.type !== '3d' || !K.state.doc) return;
    const doc = K.state.doc; const ctx = layer.ctx; if (!ctx) return;
    const st = upgradeModel3D(layer);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, doc.width, doc.height);
    renderScene(ctx, doc.width, doc.height, st);
    ctx.restore();
    try { const d = layer.ctx.getImageData(0, 0, doc.width, doc.height); void d; } catch (e) {}
    void doc;
  }

  function drawPreview(ctx, W, H, model) {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f6f8fb'); g.addColorStop(1, '#e6ebf2');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const st = defaultModel3D(model.id); st.showGrid = false; st.showSky = false; st.showGround = false; st.showShadow = false;
    st.objects[0].yaw = model.kind === 'mannequin' ? -24 : 28;
    renderScene(ctx, W, H, st, { ignoreRoll: true });
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Importación OBJ local
  // -------------------------------------------------------------------------
  function parseObj(text, name) {
    const verts = []; const faces = [];
    const lines = String(text || '').split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim(); if (!t || t.startsWith('#')) continue;
      const parts = t.split(/\s+/);
      if (parts[0] === 'v') {
        const x = +parts[1], y = +parts[2], z = +parts[3];
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) verts.push([x, y, z]);
      } else if (parts[0] === 'f') {
        const idx = [];
        for (let i = 1; i < parts.length; i++) { const n = parseInt(parts[i].split('/')[0], 10); if (Number.isFinite(n)) idx.push(n > 0 ? n - 1 : verts.length + n); }
        for (let i = 1; i < idx.length - 1; i++) {
          if (idx[0] >= 0 && idx[i] >= 0 && idx[i + 1] >= 0 && idx[0] < verts.length && idx[i] < verts.length && idx[i + 1] < verts.length) faces.push({ v: [idx[0], idx[i], idx[i + 1]], color: [201, 210, 222] });
        }
      }
    }
    if (!verts.length || !faces.length) throw new Error('OBJ sin geometría');
    let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    verts.forEach((v) => { for (let k = 0; k < 3; k++) { if (v[k] < min[k]) min[k] = v[k]; if (v[k] > max[k]) max[k] = v[k]; } });
    const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2, minY = min[1];
    const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
    const sc = 1.75 / size;
    const nv = verts.map((v) => [(v[0] - cx) * sc, (v[1] - minY) * sc, (v[2] - cz) * sc]);
    const id = 'custom_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 999);
    return { id, name: (name || 'Modelo OBJ').slice(0, 36), custom: true, cat: 'Importados', mesh: { verts: nv, faces } };
  }
  async function importModelFile(file) {
    const text = await file.text();
    const model = parseObj(text, (file.name || 'Modelo OBJ').replace(/\.[^.]+$/, ''));
    customModels.push(model);
    try { localStorage.setItem('krea:models3d', JSON.stringify(customModels.slice(-6))); } catch (e) {}
    return model;
  }

  // -------------------------------------------------------------------------
  // Estado de edición 3D
  // -------------------------------------------------------------------------
  let built = false;
  let editMode = false;
  let activeTab = 'object';      // object | camera | list | menu
  let objMode = 'move';          // move | rotate | scale | pose
  let listTarget = 'object';     // object | camera (fila marcada en Lista)
  let drag = null;
  let sheetOpen = false;
  let overlayRaf = 0;

  const ws = () => K.el.workspace || document.getElementById('workspace');
  const active3DLayer = () => {
    const l = K.activeLayer && K.activeLayer();
    return (l && l.type === '3d') ? l : null;
  };
  const currentSt = () => { const l = active3DLayer(); return l ? upgradeModel3D(l) : null; };
  const isEdit3D = () => editMode;
  function refreshOverlaySoon() { if (overlayRaf) return; overlayRaf = requestAnimationFrame(() => { overlayRaf = 0; try { K.renderOverlay(); } catch (e) {} }); }

  function layerChanged(saveHistory) {
    const layer = active3DLayer(); if (!layer) return;
    render3DLayer(layer);
    try { K.renderComposite(); K.updateLayerThumbnails && K.updateLayerThumbnails(); K.markDirty && K.markDirty(); } catch (e) {}
    if (saveHistory) { try { K.saveProject && K.saveProject(true); } catch (e) {} }
    syncUI();
  }

  // -------------------------------------------------------------------------
  // UI: barra 3D (Objeto / Cámara / Lista / Menú), hojas y popovers
  // -------------------------------------------------------------------------
  function buildUI() {
    if (built || document.getElementById('l3dNav')) { built = true; return; }
    built = true;
    const w = ws(); if (!w) return;
    w.insertAdjacentHTML('beforeend', `
      <div id="edit3dTitle" class="edit3d-title hidden" aria-hidden="true">Editar capa 3D</div>
      <div id="l3dHint" class="l3d-hint hidden" role="status">Toca para seleccionar un objeto</div>
      <div id="l3dSheet" class="l3d-sheet hidden" role="dialog" aria-label="Editar objeto o cámara">
        <div class="l3d-sheet-handle" aria-hidden="true"></div>
        <div class="l3d-sheet-head"><button type="button" id="l3dSheetToggle" class="l3d-sheet-toggle" aria-label="Plegar hoja"><svg><use href="#i-down"></use></svg></button><span id="l3dSheetTitle">Editar objeto</span></div>
        <div id="l3dSheetBody" class="l3d-sheet-body"></div>
      </div>
      <div id="l3dNav" class="l3d-nav hidden" role="tablist" aria-label="Capa 3D">
        <button type="button" role="tab" data-l3d-tab="object" class="active"><svg><use href="#i-cube"></use></svg><span>Objeto</span></button>
        <button type="button" role="tab" data-l3d-tab="camera"><svg><use href="#i-camera"></use></svg><span>Cámara</span></button>
        <button type="button" role="tab" data-l3d-tab="list"><svg><use href="#i-list"></use></svg><span>Lista</span></button>
        <button type="button" role="tab" data-l3d-tab="menu"><svg><use href="#i-more-v"></use></svg><span>Menú</span></button>
      </div>
      <div id="l3dListPop" class="l3d-pop l3d-list-pop hidden" role="dialog" aria-label="Lista de objetos 3D">
        <div id="l3dListItems" class="l3d-list-items"></div>
        <div class="l3d-list-strip">
          <div class="l3d-list-seg" role="group" aria-label="Tipo de elemento">
            <button type="button" data-list-target="object" aria-label="Objetos"><svg><use href="#i-cube"></use></svg></button>
            <button type="button" data-list-target="camera" aria-label="Cámara"><svg><use href="#i-camera"></use></svg></button>
          </div>
          <button type="button" class="l3d-round-btn" id="l3dListAdd" title="Añadir objeto 3D" aria-label="Añadir objeto 3D"><svg><use href="#i-plus"></use></svg></button>
          <button type="button" class="l3d-round-btn" id="l3dListOpts" title="Ajustes de la capa 3D" aria-label="Ajustes de la capa 3D"><svg><use href="#i-sliders"></use></svg></button>
        </div>
      </div>
      <div id="l3dMenuPop" class="l3d-pop l3d-menu-pop hidden" role="menu" aria-label="Menú de capa 3D">
        <button type="button" role="menuitem" data-l3d-action="settings"><svg><use href="#i-settings"></use></svg><span>Ajustes de la capa 3D</span></button>
        <button type="button" role="menuitem" data-l3d-action="light"><svg><use href="#i-spark"></use></svg><span>Editar fuente de luz</span></button>
      </div>
      <div id="l3dObjMenuPop" class="l3d-pop l3d-white-pop hidden" role="menu" aria-label="Opciones del objeto">
        <button type="button" role="menuitem" id="l3dObjPoseBtn"><svg><use href="#i-hand"></use></svg><span>Seleccionar pose</span></button>
        <button type="button" role="menuitem" id="l3dObjFlipBtn"><svg><use href="#i-flip-h"></use></svg><span>Voltear horizontalmente</span></button>
        <button type="button" role="menuitem" id="l3dObjDelBtn"><svg><use href="#i-trash"></use></svg><span>Eliminar</span></button>
      </div>
      <div id="l3dItemMenuPop" class="l3d-pop l3d-white-pop hidden" role="menu" aria-label="Opciones del elemento">
        <button type="button" role="menuitem" data-l3d-item="rename"><svg><use href="#i-text"></use></svg><span>Cambiar nombre</span></button>
        <button type="button" role="menuitem" data-l3d-item="duplicate"><svg><use href="#i-copy"></use></svg><span>Duplicar</span></button>
        <button type="button" role="menuitem" data-l3d-item="delete"><svg><use href="#i-trash"></use></svg><span>Eliminar</span></button>
      </div>
      <dialog id="layer3dSettingsDialog" class="dialog parity-sheet l3d-set-dialog">
        <div class="ps-head"><h2>Ajustes de la capa 3D</h2><button class="ps-ok" type="button" data-close="layer3dSettingsDialog" aria-label="Listo"><svg><use href="#i-check"></use></svg></button></div>
        <div class="ps-body l3d-settings-body">
          <div class="l3d-sec-title">Fondo</div>
          <div class="ps-card">
            <div class="ps-row"><span>Mostrar cuadrícula</span><label class="ps-toggle"><input id="l3dShowGrid" type="checkbox" checked><i></i></label></div>
            <div class="ps-row"><span>Mostrar suelo</span><label class="ps-toggle"><input id="l3dShowGround" type="checkbox" checked><i></i></label></div>
            <div class="ps-row"><span>Color del suelo</span><label class="ps-swatch" id="l3dGroundSw"><input id="l3dGroundColor" type="color" value="#c7cbf0" aria-label="Color del suelo"></label></div>
            <div class="ps-row"><span>Mostrar sombra</span><label class="ps-toggle"><input id="l3dShowShadow" type="checkbox" checked><i></i></label></div>
            <div class="ps-row"><span>Mostrar cielo</span><label class="ps-toggle"><input id="l3dShowSky" type="checkbox" checked><i></i></label></div>
            <div class="ps-row"><span>Color del cielo 1</span><label class="ps-swatch" id="l3dSky1Sw"><input id="l3dSkyColor1" type="color" value="#c9e8f8" aria-label="Color del cielo 1"></label></div>
            <div class="ps-row"><span>Color del cielo 2</span><label class="ps-swatch" id="l3dSky2Sw"><input id="l3dSkyColor2" type="color" value="#4a86e8" aria-label="Color del cielo 2"></label></div>
          </div>
          <button type="button" class="ps-pill" id="l3dResetBg">Restablecer fondo</button>
          <div class="l3d-sec-title">Luz</div>
          <div class="ps-card">
            <div class="lp-slider-head"><span>Intensidad de la luz</span><output id="l3dLightIntVal">100</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-l3d-step="lightIntensity" data-delta="-5">−</button><input id="l3dLightInt" type="range" min="0" max="200" step="5" value="100" aria-label="Intensidad de la luz"><button type="button" class="lp-step" data-l3d-step="lightIntensity" data-delta="5">+</button></div>
            <div class="lp-slider-head"><span>Intensidad de la luz ambiental</span><output id="l3dAmbientIntVal">60</output></div>
            <div class="lp-step-row"><button type="button" class="lp-step" data-l3d-step="ambientIntensity" data-delta="-5">−</button><input id="l3dAmbientInt" type="range" min="0" max="100" step="5" value="60" aria-label="Intensidad de la luz ambiental"><button type="button" class="lp-step" data-l3d-step="ambientIntensity" data-delta="5">+</button></div>
            <div class="ps-row"><span>Color de la luz</span><label class="ps-swatch" id="l3dLightSw"><input id="l3dLightColor" type="color" value="#ffffff" aria-label="Color de la luz"></label></div>
          </div>
          <button type="button" class="ps-pill" id="l3dResetLight">Restablecer fuente de luz</button>
        </div>
      </dialog>`);
    bindUI();
  }

  function setTab(tab) {
    activeTab = tab;
    document.querySelectorAll('#l3dNav [data-l3d-tab]').forEach((b) => b.classList.toggle('active', b.dataset.l3dTab === tab));
    closePops3D();
    if (tab === 'menu') { openMenuPop(); sheetOpen = false; $('l3dSheet')?.classList.add('hidden'); return; }
    if (tab === 'list') { openListPop(); }
    else { sheetOpen = true; $('l3dSheet')?.classList.remove('hidden'); $('l3dSheet')?.classList.remove('collapsed'); renderSheet(); }
  }
  function closePops3D() { ['l3dMenuPop', 'l3dListPop', 'l3dObjMenuPop', 'l3dItemMenuPop'].forEach((id) => $(id)?.classList.add('hidden')); }

  // ---------------- Hoja inferior: Editar objeto / Editar cámara ----------------
  function renderSheet() {
    const body = $('l3dSheetBody'), title = $('l3dSheetTitle'); if (!body) return;
    const st = currentSt(); if (!st) return;
    if (activeTab === 'camera') {
      if (title) title.textContent = 'Editar cámara';
      body.innerHTML = `
        <div class="l3d-sheet-card">
          <div class="l3d-card-label">Orientación</div>
          <div class="l3d-slider">
            <div class="l3d-slider-head"><span>Vertical</span><output id="l3dCamRollVal">${(+st.camRoll || 0).toFixed(1)}°</output></div>
            <div class="l3d-slider-row"><button type="button" class="l3d-step" data-l3d-cam="camRoll" data-delta="-1">−</button><input type="range" id="l3dCamRoll" min="-90" max="90" step="0.5" value="${+st.camRoll || 0}" aria-label="Orientación vertical"><button type="button" class="l3d-step" data-l3d-cam="camRoll" data-delta="1">+</button></div>
          </div>
          <div class="l3d-slider">
            <div class="l3d-slider-head"><span>Horizontal</span><output id="l3dCamYawVal">${(+st.camYaw || 0).toFixed(1)}°</output></div>
            <div class="l3d-slider-row"><button type="button" class="l3d-step" data-l3d-cam="camYaw" data-delta="-1">−</button><input type="range" id="l3dCamYaw" min="-180" max="180" step="0.5" value="${+st.camYaw || 0}" aria-label="Orientación horizontal"><button type="button" class="l3d-step" data-l3d-cam="camYaw" data-delta="1">+</button></div>
          </div>
          <div class="l3d-card-label">Zoom <output id="l3dCamZoomVal" class="l3d-label-val">${Math.round((+st.camZoom || 1) * 100)}%</output></div>
          <div class="l3d-zoom-row"><span>Alejar</span><button type="button" class="l3d-pill-sm" data-l3d-zoom="-1">-1%</button><button type="button" class="l3d-pill-sm" data-l3d-zoom="-5">-5%</button><button type="button" class="l3d-pill-sm" data-l3d-zoom="-10">-10%</button></div>
          <div class="l3d-zoom-row"><span>Acercar</span><button type="button" class="l3d-pill-sm" data-l3d-zoom="1">+1%</button><button type="button" class="l3d-pill-sm" data-l3d-zoom="5">+5%</button><button type="button" class="l3d-pill-sm" data-l3d-zoom="10">+10%</button></div>
          <div class="l3d-card-label">Ajustes</div>
          <div class="l3d-slider">
            <div class="l3d-slider-head"><span>Campo de visión</span><output id="l3dFovVal">${Math.round(+st.fov || 45)}°</output></div>
            <div class="l3d-slider-row"><button type="button" class="l3d-step" data-l3d-cam="fov" data-delta="-1">−</button><input type="range" id="l3dFov" min="15" max="100" step="1" value="${Math.round(+st.fov || 45)}" aria-label="Campo de visión"><button type="button" class="l3d-step" data-l3d-cam="fov" data-delta="1">+</button></div>
          </div>
          <button type="button" class="l3d-pill" id="l3dResetCamera">Restablecer cámara</button>
        </div>`;
      return;
    }
    if (activeTab !== 'object') return;
    if (title) title.textContent = 'Editar objeto';
    const sel = selectedObject(st);
    const camTarget = listTarget === 'camera' && !sel;
    const model = sel ? findModel(sel.modelId) : null;
    const isMannequin = !!(model && model.kind === 'mannequin');
    const modes = [['move', 'Mover', '#i-transform'], ['rotate', 'Rotar', '#i-restore'], ['scale', 'Escalar', '#i-select-box'], ['pose', 'Pose', '#i-hand']];
    let controls = '';
    if (!sel) {
      controls = `<div class="l3d-empty-card">No hay objetos en esta capa.<br>Añade uno desde <b>Material → 3D</b> o con el botón + de la lista.</div>`;
    } else if (objMode === 'move') {
      controls = ['x', 'y', 'z'].map((ax, i) => {
        const c = ['red', 'green', 'blue'][i]; const min = ax === 'y' ? 0 : -2.5, max = 2.5;
        return `<input type="range" class="l3d-axis-slider ${c}" id="l3dAxis${ax}" min="${min}" max="${max}" step="0.01" value="${(+sel[ax] || 0)}" aria-label="Posición ${ax.toUpperCase()}" style="--fill:${(((+sel[ax] || 0) - min) / (max - min) * 100).toFixed(1)}%">`;
      }).join('');
    } else if (objMode === 'rotate') {
      controls = ['pitch', 'yaw', 'roll'].map((ax, i) => `<input type="range" class="l3d-axis-slider ${['red', 'green', 'blue'][i]}" id="l3dAxis${ax}" min="-180" max="180" step="1" value="${Math.round(+sel[ax] || 0)}" aria-label="Rotación ${ax}" style="--fill:50%">`).join('');
    } else if (objMode === 'scale') {
      controls = `<div class="l3d-slider"><div class="l3d-slider-head"><span>Escala</span><output id="l3dScaleVal">${Math.round((+sel.scale || 1) * 100)}%</output></div><div class="l3d-slider-row"><button type="button" class="l3d-step" data-l3d-obj="scale" data-delta="-5">−</button><input type="range" id="l3dScaleRange" min="10" max="400" step="1" value="${Math.round((+sel.scale || 1) * 100)}" aria-label="Escala"><button type="button" class="l3d-step" data-l3d-obj="scale" data-delta="5">+</button></div></div>`;
    } else if (objMode === 'pose') {
      controls = isMannequin ? `<div class="l3d-sub-label">Pose del maniquí</div><div class="ps-seg l3d-pose-seg" role="group">${[['stand', 'De pie'], ['run', 'Corriendo'], ['jump', 'Saltando']].map(([v, n]) => `<button type="button" data-l3d-pose="${v}" class="${(sel.pose || 'stand') === v ? 'active' : ''}">${n}</button>`).join('')}</div>` : `<div class="l3d-empty-card">La pose solo está disponible para maniquíes.</div>`;
    }
    body.innerHTML = `
      <div class="l3d-mode-row">
        <div class="l3d-mode-seg" role="group" aria-label="Modo de manipulación">
          ${modes.map(([id, label, icon]) => `<button type="button" data-l3d-objmode="${id}" class="${objMode === id ? 'active' : ''}" title="${label}" aria-label="${label}" ${id === 'pose' && !isMannequin ? 'disabled' : ''}><svg><use href="${icon}"></use></svg></button>`).join('')}
        </div>
        <button type="button" class="l3d-round-btn" id="l3dCenterBtn" title="Encuadrar objeto" aria-label="Encuadrar objeto"><svg><use href="#i-crop"></use></svg></button>
        <button type="button" class="l3d-round-btn" id="l3dTrayBtn" title="Añadir objeto 3D (Material)" aria-label="Añadir objeto 3D"><svg><use href="#i-download"></use></svg></button>
        <button type="button" class="l3d-round-btn" id="l3dObjMoreBtn" title="Más opciones" aria-label="Más opciones"><svg><use href="#i-more-v"></use></svg></button>
      </div>
      <div class="l3d-sheet-card l3d-controls">${controls}</div>`;
    void camTarget;
  }

  // ---------------- Popover Lista ----------------
  function openListPop() {
    const pop = $('l3dListPop'); if (!pop) return;
    const st = currentSt(); if (!st) return;
    const items = $('l3dListItems'); if (!items) return;
    items.innerHTML = '';
    if (listTarget === 'camera') {
      const row = document.createElement('div'); row.className = 'l3d-list-row active';
      row.innerHTML = `<span class="l3d-list-check"><svg><use href="#i-check"></use></svg></span><span class="l3d-list-name">Cámara</span><button type="button" class="l3d-list-more" aria-label="Opciones de cámara"><svg><use href="#i-more-v"></use></svg></button>`;
      row.querySelector('.l3d-list-more').addEventListener('click', (e) => { e.stopPropagation(); openItemMenu('camera', e.currentTarget); });
      row.addEventListener('click', () => { setTab('camera'); });
      items.appendChild(row);
    } else {
      if (!st.objects.length) { const empty = document.createElement('div'); empty.className = 'l3d-list-empty'; empty.textContent = 'Sin objetos'; items.appendChild(empty); }
      st.objects.forEach((obj) => {
        const model = findModel(obj.modelId);
        const row = document.createElement('div'); row.className = 'l3d-list-row' + (obj.id === st.selectedId ? ' active' : '');
        row.innerHTML = `<span class="l3d-list-check">${obj.id === st.selectedId ? '<svg><use href="#i-check"></use></svg>' : ''}</span><span class="l3d-list-name"></span><button type="button" class="l3d-list-more" aria-label="Opciones del objeto"><svg><use href="#i-more-v"></use></svg></button>`;
        row.querySelector('.l3d-list-name').textContent = obj.name || (model ? model.name : 'Objeto 3D');
        row.querySelector('.l3d-list-more').addEventListener('click', (e) => { e.stopPropagation(); openItemMenu(obj.id, e.currentTarget); });
        row.addEventListener('click', () => { st.selectedId = obj.id; listTarget = 'object'; closePops3D(); layerChanged(true); if (activeTab !== 'list') setTab('object'); else { openListPop(); renderSheet(); } });
        items.appendChild(row);
      });
    }
    pop.querySelectorAll('[data-list-target]').forEach((b) => b.classList.toggle('active', b.dataset.listTarget === listTarget));
    pop.classList.remove('hidden');
    positionPopAbove(pop, 'list');
  }
  function openMenuPop() {
    const pop = $('l3dMenuPop'); if (!pop) return;
    pop.classList.remove('hidden');
    positionPopAbove(pop, 'menu');
  }
  function positionPopAbove(pop, tab) {
    const nav = $('l3dNav'); if (!nav) return;
    const btn = nav.querySelector(`[data-l3d-tab="${tab}"]`);
    const w = ws(); if (!btn || !w) return;
    const wr = w.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const pw = pop.offsetWidth || 260;
    const center = br.left + br.width / 2 - wr.left;
    pop.style.left = Math.round(clamp(center - pw / 2, 8, wr.width - pw - 8)) + 'px';
    pop.style.right = 'auto';
  }
  function openItemMenu(id, anchor) {
    const pop = $('l3dItemMenuPop'); if (!pop) return;
    pop.dataset.item = id || '';
    const del = pop.querySelector('[data-l3d-item="delete"]'); if (del) del.classList.toggle('disabled', id === 'camera');
    const dup = pop.querySelector('[data-l3d-item="duplicate"]'); if (dup) dup.classList.toggle('disabled', id === 'camera');
    pop.classList.remove('hidden');
    const w = ws(); if (anchor && w) {
      const wr = w.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
      pop.style.left = Math.round(clamp(ar.right - wr.left - pop.offsetWidth, 8, wr.width - pop.offsetWidth - 8)) + 'px';
      pop.style.top = Math.round(clamp(ar.top - wr.top - pop.offsetHeight - 4, 8, wr.height - pop.offsetHeight - 8)) + 'px';
    }
  }
  function openObjMenu(anchor) {
    const pop = $('l3dObjMenuPop'); if (!pop) return;
    const st = currentSt(), sel = selectedObject(st); const model = sel ? findModel(sel.modelId) : null;
    const poseBtn = $('l3dObjPoseBtn'); if (poseBtn) poseBtn.classList.toggle('disabled', !(model && model.kind === 'mannequin'));
    pop.classList.remove('hidden');
    const w = ws(); if (anchor && w) {
      const wr = w.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
      pop.style.left = Math.round(clamp(ar.right - wr.left - pop.offsetWidth, 8, wr.width - pop.offsetWidth - 8)) + 'px';
      pop.style.top = Math.round(clamp(ar.top - wr.top - pop.offsetHeight - 6, 8, wr.height - pop.offsetHeight - 8)) + 'px';
    }
  }

  // ---------------- Interacción directa en el lienzo ----------------
  function active() {
    return editMode && !!active3DLayer() && !!K.state.doc && K.el.editorScreen && !K.el.editorScreen.classList.contains('hidden') && K.state.tool !== 'transform' && K.state.tool !== 'special';
  }
  const viewEl = () => document.getElementById('viewCanvas');
  function ptFromEvent(e) {
    const doc = K.state.doc, cv = viewEl(); if (!doc || !cv) return { x: 0, y: 0 };
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * doc.width, y: ((e.clientY - r.top) / Math.max(1, r.height)) * doc.height };
  }
  const cssToDoc = (px) => { const d = K.state.doc, v = viewEl(); if (!d || !v) return px; return px / Math.max(0.05, v.getBoundingClientRect().width / d.width); };

  function selectedGeometry(st) {
    const sel = selectedObject(st); if (!sel) return null;
    const model = findModel(sel.modelId); if (!model) return null;
    const mesh = getMeshForObject(sel, model);
    const world = objectWorldVerts(sel, mesh);
    const W = K.state.doc.width, H = K.state.doc.height;
    const cam = makeCamera(st, W, H);
    // centro del objeto (mundo)
    let cx = 0, cy = 0, cz = 0; world.forEach((p) => { cx += p[0]; cy += p[1]; cz += p[2]; });
    cx /= world.length; cy /= world.length; cz /= world.length;
    const center = [cx, cy, cz];
    const proj = world.map((p) => cam.project(p));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    proj.forEach((p) => { if (p.depth > 0.1) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); } });
    if (!Number.isFinite(minX)) return null;
    const cProj = cam.project(center);
    let size = 0; mesh.verts.forEach((v) => { size = Math.max(size, Math.hypot(v[0], v[1], v[2])); });
    size *= (sel.scale || 1);
    const radiusPx = (cam.focal * size * 0.95) / Math.max(0.2, cProj.depth);
    return { sel, cam, center, cProj, bbox: { minX, minY, maxX, maxY }, radiusPx, world };
  }

  function onDown(e) {
    if (!active()) return false;
    if (e.pointerType === 'mouse' && e.button !== 0) return false;
    const st = currentSt(); if (!st) return false;
    if (activeTab === 'list' || activeTab === 'menu') { closePops3D(); return false; }
    const pt = ptFromEvent(e); const geo = selectedGeometry(st);
    const layer = active3DLayer();
    drag = { layer, st, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, start: pt, mode: objMode, before: K.copyCanvas(layer.canvas), moved: false, geo };
    const selNow = st.selectedId && Array.isArray(st.objects) && st.objects.some((o) => o.id === st.selectedId && o.visible !== false);
    // En la pestaña Cámara (o si no hay un objeto seleccionado) arrastrar siempre mueve la cámara
    if (activeTab === 'camera' || !selNow) {
      drag.type = 'camera';
      drag.base = { camYaw: +st.camYaw || 0, camPitch: st.camPitch == null ? 5 : +st.camPitch };
      return true;
    }
    if (geo) {
      const { cProj, center, cam } = geo;
      const hit = (p, r) => Math.hypot(pt.x - p.x, pt.y - p.y) <= r;
      if (objMode === 'move') {
        const axes = [['x', [center[0] + 1.0, center[1], center[2]], 'x'], ['y', [center[0], center[1] + 1.0, center[2]], 'y'], ['z', [center[0], center[1], center[2] + 1.0], 'z']];
        for (const [key, wp] of axes) {
          const ep = cam.project(wp);
          if (hit(ep, cssToDoc(20)) || hit({ x: (cProj.x + ep.x) / 2, y: (cProj.y + ep.y) / 2 }, cssToDoc(14))) {
            const base = { x: geo.sel.x || 0, y: geo.sel.y || 0, z: geo.sel.z || 0 };
            drag.type = 'axis'; drag.axis = key; drag.base = base; drag.axisScreen = { x: ep.x - cProj.x, y: ep.y - cProj.y };
            return true;
          }
        }
      }
      if (objMode === 'scale') {
        const kAng = -Math.PI / 4; const kp = { x: cProj.x + Math.cos(kAng) * geo.radiusPx, y: cProj.y + Math.sin(kAng) * geo.radiusPx };
        if (hit(kp, cssToDoc(22)) || Math.abs(Math.hypot(pt.x - cProj.x, pt.y - cProj.y) - geo.radiusPx) < cssToDoc(24)) {
          drag.type = 'scale'; drag.baseScale = geo.sel.scale || 1; drag.startDist = Math.max(2, Math.hypot(pt.x - cProj.x, pt.y - cProj.y));
          return true;
        }
      }
      if (objMode === 'rotate') {
        // anillos: verde (horizontal, eje Y), azul (vertical frontal, eje Z), rojo (vertical lateral, eje X)
        const rr = geo.radiusPx * 1.08;
        const d = Math.hypot(pt.x - cProj.x, pt.y - cProj.y);
        if (d > rr * 0.55 && d < rr * 1.5) {
          // elige el eje cuyo anillo esté más cerca del punto
          const rx = Math.abs(pt.y - cProj.y) - geo.radiusPx * 0.95; // anillo vertical
          const deltas = { yaw: Math.abs(d - rr) + Math.abs(pt.y - cProj.y) * 0.15, roll: Math.abs(d - rr) + Math.abs(pt.x - cProj.x) > geo.radiusPx * 1.2 ? 0 : 0.3, pitch: Math.abs(Math.abs(pt.x - cProj.x) - Math.min(rr, geo.radiusPx * 0.42)) };
          drag.type = 'rotate'; drag.axis = Math.abs(pt.x - cProj.x) > geo.radiusPx * 0.55 ? 'yaw' : (pt.y < cProj.y ? 'pitch' : 'roll');
          drag.base = { yaw: geo.sel.yaw || 0, pitch: geo.sel.pitch || 0, roll: geo.sel.roll || 0 };
          void rx; void deltas;
          return true;
        }
      }
      // arrastrar sobre el objeto
      if (pt.x >= geo.bbox.minX - 12 && pt.x <= geo.bbox.maxX + 12 && pt.y >= geo.bbox.minY - 12 && pt.y <= geo.bbox.maxY + 12) {
        if (objMode === 'move') { drag.type = 'free-move'; drag.base = { x: geo.sel.x || 0, y: geo.sel.y || 0, z: geo.sel.z || 0 }; return true; }
        if (objMode === 'rotate') { drag.type = 'rotate'; drag.axis = 'yaw'; drag.base = { yaw: geo.sel.yaw || 0, pitch: geo.sel.pitch || 0, roll: geo.sel.roll || 0 }; drag.ry = { yaw: geo.sel.yaw || 0, pitch: geo.sel.pitch || 0 }; return true; }
        if (objMode === 'scale') { drag.type = 'scale'; drag.baseScale = geo.sel.scale || 1; drag.startDist = Math.max(2, Math.hypot(pt.x - cProj.x, pt.y - cProj.y)); return true; }
      }
    }
    // Clic en zona vacía (fuera del objeto): orbitar la cámara en lugar de devolver false (que pintaría sobre la capa 3D)
    drag.type = 'camera';
    drag.base = { camYaw: +st.camYaw || 0, camPitch: st.camPitch == null ? 5 : +st.camPitch };
    return true;
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return false;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 1.5) drag.moved = true;
    if (!drag.moved) return true;
    const pt = ptFromEvent(e); const dx = pt.x - drag.start.x, dy = pt.y - drag.start.y;
    if (drag.type === 'camera') {
      const stc = drag.st;
      stc.camYaw = clamp(drag.base.camYaw - dx * 0.28, -180, 180);
      stc.camPitch = clamp(drag.base.camPitch + dy * 0.22, -70, 85);
      layerChanged(false);
      return true;
    }
    const st = drag.st, sel = selectedObject(st); if (!sel) return true;
    if (drag.type === 'axis') {
      const a = drag.axisScreen; const den = a.x * a.x + a.y * a.y || 1;
      const k = (dx * a.x + dy * a.y) / den;
      if (drag.axis === 'x') sel.x = clamp(drag.base.x + k, -2.5, 2.5);
      else if (drag.axis === 'y') sel.y = clamp(drag.base.y + k, 0, 2.5);
      else sel.z = clamp(drag.base.z - k, -2.5, 2.5);
    } else if (drag.type === 'free-move') {
      const unit = 1 / Math.max(40, drag.geo.radiusPx * 2.2);
      sel.x = clamp(drag.base.x + dx * unit, -2.5, 2.5);
      sel.z = clamp(drag.base.z + dy * unit, -2.5, 2.5);
    } else if (drag.type === 'rotate') {
      if (drag.axis === 'yaw') sel.yaw = (((drag.base.yaw + dx * 0.6) % 360) + 540) % 360 - 180;
      else if (drag.axis === 'pitch') sel.pitch = clamp(drag.base.pitch + dy * 0.5, -180, 180);
      else sel.roll = clamp(drag.base.roll + dx * 0.5, -180, 180);
    } else if (drag.type === 'scale') {
      const c = drag.geo.cProj; const d = Math.max(2, Math.hypot(pt.x - c.x, pt.y - c.y));
      sel.scale = clamp(drag.baseScale * (d / Math.max(2, drag.startDist)), 0.1, 4);
    } else if (!drag.type) {
      // sin preselección: rotar/arrastrar ligeramente (solo si el usuario toca dentro del objeto)
      const c = drag.geo ? drag.geo.cProj : null;
      if (c && Math.hypot(drag.start.x - c.x, drag.start.y - c.y) < (drag.geo.radiusPx || 0) * 1.4) {
        if (drag.mode === 'move') { sel.x = clamp((sel.x || 0) + dx * 0.002, -2.5, 2.5); sel.z = clamp((sel.z || 0) + dy * 0.002, -2.5, 2.5); drag.start = pt; }
        else if (drag.mode === 'rotate') { sel.yaw = (((sel.yaw || 0) + dx * 0.5) % 360 + 540) % 360 - 180; sel.pitch = clamp((sel.pitch || 0) + dy * 0.4, -180, 180); drag.start = pt; }
      }
    }
    layerChanged(false);
    return true;
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return false;
    const d = drag; drag = null;
    if (d.moved) {
      if (d.type !== 'camera') { try { K.pushPixelHistory(d.layer, d.before, 0, 0, K.state.doc.width, K.state.doc.height); } catch (err) {} }
      try { K.updateLayerThumbnails && K.updateLayerThumbnails(); K.markDirty && K.markDirty(); } catch (err) {}
      if (d.type === 'camera') { try { K.saveProject && K.saveProject(false); } catch (err) {} }
    }
    try { viewEl()?.releasePointerCapture(e.pointerId); } catch (err) {}
    syncUI();
    return true;
  }
  function onCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return false;
    const d = drag; drag = null;
    if (d.layer && d.before) {
      const ctx = d.layer.ctx; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, d.layer.canvas.width, d.layer.canvas.height); ctx.drawImage(d.before, 0, 0); ctx.restore();
      try { K.renderComposite(); } catch (err) {}
    }
    try { viewEl()?.releasePointerCapture(e.pointerId); } catch (err) {}
    return true;
  }

  // ---------------- Overlay: contorno rojo + manipulador ----------------
  function drawOverlay() {
    if (!active()) return;
    const overlay = K.el.overlay; if (!overlay) return;
    const st = currentSt(); if (!st) return;
    // Si no hay un objeto seleccionado explícitamente, no dibujar el gizmo (como ibisPaint)
    const selId = st.selectedId;
    const hasSel = !!(selId && Array.isArray(st.objects) && st.objects.some((o) => o.id === selId && o.visible !== false));
    if (!hasSel) return;
    const geo = selectedGeometry(st); if (!geo) return;
    const ctx = overlay.getContext('2d');
    const unit = cssToDoc(1); const lw = Math.max(1.5, 2 * unit);
    const { cProj, bbox, radiusPx: R } = geo;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // contorno rojo del objeto
    ctx.strokeStyle = '#e53935'; ctx.lineWidth = lw; ctx.lineJoin = 'round';
    ctx.strokeRect(bbox.minX - 2 * unit, bbox.minY - 2 * unit, bbox.maxX - bbox.minX + 4 * unit, bbox.maxY - bbox.minY + 4 * unit);
    const arrow = (from, to, color) => {
      const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1; const ux = dx / len, uy = dy / len;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 4.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = lw * 2.6; ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
      const ah = Math.max(8 * unit, 11 * unit);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(to.x + ux * ah * 1.15, to.y + uy * ah * 1.15); ctx.lineTo(to.x - uy * ah * 0.72, to.y + ux * ah * 0.72); ctx.lineTo(to.x + uy * ah * 0.72, to.y - ux * ah * 0.72); ctx.closePath(); ctx.fill();
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(to.x + ux * ah, to.y + uy * ah); ctx.lineTo(to.x - uy * ah * 0.58, to.y + ux * ah * 0.58); ctx.lineTo(to.x + uy * ah * 0.58, to.y - ux * ah * 0.58); ctx.closePath(); ctx.fill();
    };
    if (objMode === 'move') {
      const center = geo.center, cam = geo.cam;
      const axes = [['x', [center[0] + 1.0, center[1], center[2]], '#e5534b'], ['y', [center[0], center[1] + 1.0, center[2]], '#7bbf4c'], ['z', [center[0], center[1], center[2] + 1.0], '#4f8ef7']];
      axes.forEach(([k, wp, col]) => { const ep = cam.project(wp); arrow(cProj, ep, col); });
      ctx.fillStyle = '#7a7d82'; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(cProj.x, cProj.y, Math.max(10 * unit, 13 * unit), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (objMode === 'rotate') {
      const center = geo.center, cam = geo.cam;
      const ring = (axis, col, prog) => {
        const pts = []; const N = 48;
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * Math.PI * 2; const r = 1.02;
          let wp;
          if (axis === 'y') wp = [center[0] + Math.cos(a) * r, center[1], center[2] + Math.sin(a) * r];
          else if (axis === 'z') wp = [center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r, center[2]];
          else wp = [center[0], center[1] + Math.sin(a) * r, center[2] + Math.cos(a) * r];
          const p = cam.project(wp); pts.push(p);
        }
        ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 4.2; ctx.lineCap = 'round'; ctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = lw * 2.2; ctx.beginPath();
        pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }); ctx.stroke();
        const a = pts[Math.round(N * 0.62)], b = pts[Math.round(N * 0.62) + 1];
        if (a && b) { const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, ah = 9 * unit;
          ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(a.x + ux * ah, a.y + uy * ah); ctx.lineTo(a.x - uy * ah * 0.7, a.y + ux * ah * 0.7); ctx.lineTo(a.x + uy * ah * 0.7, a.y - ux * ah * 0.7); ctx.closePath(); ctx.fill(); }
        void prog;
      };
      ring('x', '#e5534b'); ring('y', '#7bbf4c'); ring('z', '#4f8ef7');
      ctx.fillStyle = '#7a7d82'; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cProj.x, cProj.y, Math.max(9 * unit, 12 * unit), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (objMode === 'scale') {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 4; ctx.beginPath(); ctx.arc(cProj.x, cProj.y, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#1b1e22'; ctx.lineWidth = lw * 2; ctx.beginPath(); ctx.arc(cProj.x, cProj.y, R, 0, Math.PI * 2); ctx.stroke();
      const kx = cProj.x + Math.cos(-Math.PI / 4) * R, ky = cProj.y + Math.sin(-Math.PI / 4) * R;
      ctx.fillStyle = '#f5a623'; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 2; ctx.beginPath(); ctx.arc(kx, ky, Math.max(7 * unit, 9 * unit), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------- UI sync ----------------
  function syncUI() {
    const layer = active3DLayer();
    const nav = $('l3dNav');
    if (!editMode || !layer) return;
    const st = upgradeModel3D(layer);
    if ($('l3dHint')) { const hasSel = Array.isArray(st.objects) && st.objects.some((o) => o.id === st.selectedId && o.visible !== false); $('l3dHint').classList.toggle('hidden', hasSel); }
    if (nav) nav.classList.toggle('hidden', false);
    const sheet = $('l3dSheet'); if (sheet) sheet.classList.toggle('hidden', !sheetOpen || activeTab === 'menu' || activeTab === 'list');
    if (activeTab === 'list' && !$('l3dListPop')?.classList.contains('hidden')) openListPop();
    if (sheetOpen && (activeTab === 'object' || activeTab === 'camera')) { const a = document.activeElement; if (!a || !a.closest('#l3dSheet')) renderSheet(); }
  }
  function openSheetOnly() {
    sheetOpen = true; const sh = $('l3dSheet'); if (sh) { sh.classList.remove('hidden'); sh.classList.remove('collapsed'); }
  }

  function setEditMode(on) {
    const want = !!on;
    if (want) {
      if (!active3DLayer()) { K.showToast('Selecciona una capa 3D'); return; }
      if (editMode) { openSheetOnly(); closePops3D(); if (activeTab === 'list') { setTab('list'); } return; }
      editMode = true; closePops3D();
      const w = ws(); if (w) w.classList.add('edit-3d');
      document.body.classList.add('edit-3d');
      $('l3dNav')?.classList.remove('hidden');
      $('edit3dTitle')?.classList.remove('hidden');
      try { clearTimeout(window.__kreaEdit3dTitleT); window.__kreaEdit3dTitleT = setTimeout(() => { if (editMode) $('edit3dTitle')?.classList.add('hidden'); }, 2400); } catch (e) {}
      const rail = $('railBrushBtn'); if (rail && !rail.dataset.prevIcon) { rail.dataset.prevIcon = rail.innerHTML; rail.innerHTML = '<svg><use href="#i-cursor-arrow"></use></svg>'; }
      activeTab = 'object'; objMode = 'move'; sheetOpen = false;
      document.querySelectorAll('#l3dNav [data-l3d-tab]').forEach((b) => b.classList.toggle('active', b.dataset.l3dTab === 'object'));
      $('l3dSheet')?.classList.add('hidden');
      syncUI(); refreshOverlaySoon();
      try { K.fitCanvas(); K.renderOverlay(); } catch (e) {}
    } else {
      if (!editMode) return;
      editMode = false; drag = null; sheetOpen = false; closePops3D();
      const w = ws(); if (w) w.classList.remove('edit-3d');
      document.body.classList.remove('edit-3d');
      try { clearTimeout(window.__kreaEdit3dTitleT); } catch (e) {}
      $('l3dNav')?.classList.add('hidden'); $('l3dSheet')?.classList.add('hidden'); $('edit3dTitle')?.classList.add('hidden'); $('l3dHint')?.classList.add('hidden');
      const rail = $('railBrushBtn'); if (rail && rail.dataset.prevIcon) { rail.innerHTML = rail.dataset.prevIcon; delete rail.dataset.prevIcon; }
      try { K.fitCanvas(); K.renderOverlay(); } catch (e) {}
    }
  }

  // ---------------- Crear capas / añadir objetos ----------------
  function pushStructure(before) { try { K.pushStructuralHistory(before); } catch (e) {} }
  function after3DStructure(msg) {
    try { K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty(); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'structure' } })); } catch (e) {}
    try { window.KreaLayers && KreaLayers.refresh && KreaLayers.refresh(); } catch (e) {}
    syncUI(); refreshOverlaySoon();
    if (msg) K.showToast(msg);
  }
  function createEmptyLayer() {
    if (!K.state.doc) return null;
    const before = K.captureLayerState();
    const layer = K.makeLayer('3D');
    layer.type = '3d'; layer.model3d = defaultModel3D(null, '');
    const act = K.activeLayer && K.activeLayer();
    if (act && act.folder) layer.folder = act.folder; // dentro de la carpeta activa (o si la activa es la carpeta)
    render3DLayer(layer);
    const doc = K.state.doc; const idx = doc.layers.indexOf(act);
    doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, layer);
    doc.activeLayerId = layer.id;
    if (K.normalizeFolders) K.normalizeFolders(doc);
    pushStructure(before);
    after3DStructure('Capa 3D añadida');
    setEditMode(true);
    if (activeTab !== 'list') setTab('object');
    return layer;
  }
  function addModelToCanvas(model, opts = {}) {
    if (!model || !K.state.doc) return null;
    const doc = K.state.doc;
    const active = active3DLayer();
    if (active) {
      const st = upgradeModel3D(active);
      const obj = makeObject(model.id, opts.name || model.name, opts.pose || model.pose);
      if (opts.object) Object.assign(obj, opts.object);
      st.objects.push(obj); st.selectedId = obj.id;
      if (opts.tint) st.tint = opts.tint;
      const before = K.captureLayerState();
      pushStructure(before);
      layerChanged(true);
      after3DStructure('Objeto añadido: ' + obj.name);
      if (!editMode) setEditMode(true); else if (activeTab === 'list') openListPop(); else if (sheetOpen) renderSheet();
      return active;
    }
    const before = K.captureLayerState();
    const layer = K.makeLayer('3D · ' + (model.name || 'Modelo'));
    layer.type = '3d';
    const actL = K.activeLayer && K.activeLayer();
    if (actL && actL.folder) layer.folder = actL.folder;
    const st = defaultModel3D(model.id, opts.tint || '');
    if (opts.object) Object.assign(st.objects[0], opts.object);
    layer.model3d = st;
    render3DLayer(layer);
    const idx = doc.layers.indexOf(actL);
    doc.layers.splice(idx >= 0 ? idx + 1 : doc.layers.length, 0, layer);
    doc.activeLayerId = layer.id;
    if (K.normalizeFolders) K.normalizeFolders(doc);
    pushStructure(before);
    after3DStructure('Capa 3D añadida: ' + (model.name || 'Modelo'));
    return layer;
  }

  // ---------------- Ajustes de capa 3D ----------------
  function syncSettings() {
    const st = currentSt(); if (!st) return;
    const chk = (id, v) => { const el = $(id); if (el) el.checked = !!v; };
    const val = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = v; };
    const sw = (id, v) => { const el = $(id); if (el) el.value = v; const lab = el && el.closest('.ps-swatch'); if (lab) lab.style.background = v; };
    chk('l3dShowGrid', st.showGrid); chk('l3dShowGround', st.showGround); chk('l3dShowShadow', st.showShadow); chk('l3dShowSky', st.showSky);
    val('l3dLightInt', st.lightIntensity); val('l3dAmbientInt', st.ambientIntensity);
    if ($('l3dLightIntVal')) $('l3dLightIntVal').textContent = String(Math.round(st.lightIntensity));
    if ($('l3dAmbientIntVal')) $('l3dAmbientIntVal').textContent = String(Math.round(st.ambientIntensity));
    sw('l3dGroundColor', st.groundColor); sw('l3dSkyColor1', st.skyColor1); sw('l3dSkyColor2', st.skyColor2); sw('l3dLightColor', st.lightColor);
  }
  function openSettings(focusLight) {
    const st = currentSt(); if (!st) return;
    closePops3D(); syncSettings();
    const dlg = $('layer3dSettingsDialog'); if (!dlg) return;
    if (!dlg.open) dlg.showModal();
    if (focusLight) setTimeout(() => { dlg.querySelector('.l3d-settings-body')?.scrollTo({ top: dlg.querySelector('.l3d-settings-body').scrollHeight, behavior: 'smooth' }); }, 60);
  }

  // ---------------- Eventos ----------------
  function bindUI() {
    const w = ws(); if (!w) return;
    w.addEventListener('click', async (e) => {
      const tabBtn = e.target.closest('#l3dNav [data-l3d-tab]');
      if (tabBtn) { setTab(tabBtn.dataset.l3dTab); return; }
      const l3dAct = e.target.closest('[data-l3d-action]');
      if (l3dAct) { closePops3D(); const act = l3dAct.dataset.l3dAction; if (act === 'settings') openSettings(false); else if (act === 'light') openSettings(true); return; }
      const objModeBtn = e.target.closest('[data-l3d-objmode]');
      if (objModeBtn && !objModeBtn.disabled) { objMode = objModeBtn.dataset.l3dObjmode; renderSheet(); refreshOverlaySoon(); return; }
      const poseBtn = e.target.closest('[data-l3d-pose]');
      if (poseBtn) { const st = currentSt(), sel = selectedObject(st); if (sel) { sel.pose = poseBtn.dataset.l3dPose; layerChanged(true); renderSheet(); } return; }
      const zoomBtn = e.target.closest('[data-l3d-zoom]');
      if (zoomBtn) { const st = currentSt(); if (!st) return; st.camZoom = clamp((+st.camZoom || 1) * (1 + (+zoomBtn.dataset.l3dZoom) / 100), 0.2, 5); layerChanged(true); renderSheet(); return; }
      const camStep = e.target.closest('[data-l3d-cam]');
      if (camStep) { const st = currentSt(); if (!st) return; const k = camStep.dataset.l3dCam, d = +camStep.dataset.delta || 0; if (k === 'camRoll') st.camRoll = clamp((+st.camRoll || 0) + d, -90, 90); else if (k === 'camYaw') st.camYaw = clamp((+st.camYaw || 0) + d, -180, 180); else if (k === 'fov') st.fov = clamp((+st.fov || 45) + d, 15, 100); layerChanged(false); renderSheet(); return; }
      const objStep = e.target.closest('[data-l3d-obj]');
      if (objStep) { const st = currentSt(), sel = selectedObject(st); if (!sel) return; const k = objStep.dataset.l3dObj, d = +objStep.dataset.delta || 0; if (k === 'scale') sel.scale = clamp((+sel.scale || 1) + d / 100, 0.1, 4); layerChanged(false); renderSheet(); return; }
      const step = e.target.closest('[data-l3d-step]');
      if (step) { const st = currentSt(); if (!st) return; const k = step.dataset.l3dStep, d = +step.dataset.l3dDelta || 0; st[k] = clamp((+st[k] || 0) + d, k === 'lightIntensity' ? 0 : 0, k === 'lightIntensity' ? 200 : 100); layerChanged(false); syncSettings(); return; }
      const listTargetBtn = e.target.closest('[data-list-target]');
      if (listTargetBtn) { listTarget = listTargetBtn.dataset.listTarget; if (listTarget === 'camera') { setTab('camera'); } else { openListPop(); } return; }
      if (e.target.closest('#l3dListAdd') || e.target.closest('#l3dTrayBtn')) { closePops3D(); try { window.KreaUI && window.__kreaOpenMaterials3D ? window.__kreaOpenMaterials3D() : document.getElementById('materialsBtn')?.click(); } catch (err) {} return; }
      if (e.target.closest('#l3dListOpts') || e.target.closest('#l3dCenterBtn') && false) { openSettings(false); return; }
      if (e.target.closest('#l3dCenterBtn')) { const st = currentSt(), sel = selectedObject(st); if (sel) { sel.x = 0; sel.y = 0; sel.z = 0; sel.yaw = 0; sel.pitch = 0; sel.roll = 0; sel.scale = 1; layerChanged(true); renderSheet(); } return; }
      if (e.target.closest('#l3dObjMoreBtn')) { openObjMenu(e.target.closest('#l3dObjMoreBtn')); return; }
      if (e.target.closest('#l3dResetCamera')) { const st = currentSt(); if (st) { st.camYaw = 0; st.camPitch = 5; st.camRoll = 0; st.camZoom = 1; st.fov = 45; layerChanged(true); renderSheet(); } return; }
      if (e.target.closest('#l3dSheetToggle')) { const sh = $('l3dSheet'); if (sh) { const col = sh.classList.toggle('collapsed'); } return; }
      const itemBtn = e.target.closest('[data-l3d-item]');
      if (itemBtn) {
        const pop = $('l3dItemMenuPop'); const id = pop?.dataset.item; closePops3D();
        if (!id || id === 'camera' || itemBtn.classList.contains('disabled')) return;
        const st = currentSt(); if (!st) return; const obj = st.objects.find((o) => o.id === id); if (!obj) return;
        const act = itemBtn.dataset.l3dItem; const before = K.captureLayerState();
        if (act === 'rename') { const name = U.askText ? await U.askText({ title: 'Renombrar objeto 3D', message: 'Nombre del objeto 3D:', value: obj.name || '', okText: 'Renombrar', maxLength: 40 }) : prompt('Nombre del objeto 3D:', obj.name || ''); if (name === null) return; obj.name = name.trim().slice(0, 40) || obj.name; }
        else if (act === 'duplicate') { const copy = JSON.parse(JSON.stringify(obj)); copy.id = newObjectId(); copy.name = (obj.name || 'Objeto') + ' copia'; copy.x = (obj.x || 0) + 0.25; st.objects.push(copy); st.selectedId = copy.id; }
        else if (act === 'delete') { st.objects = st.objects.filter((o) => o.id !== id); if (st.selectedId === id) st.selectedId = st.objects[0] ? st.objects[0].id : null; }
        pushStructure(before); layerChanged(true); after3DStructure(); if (activeTab === 'list') openListPop(); else renderSheet();
        return;
      }
      if (e.target.closest('#l3dObjPoseBtn')) { const st = currentSt(), sel = selectedObject(st); const model = sel ? findModel(sel.modelId) : null; closePops3D(); if (!sel || !model || model.kind !== 'mannequin') return; const order = ['stand', 'run', 'jump']; sel.pose = order[(order.indexOf(sel.pose || 'stand') + 1) % order.length]; objMode = 'pose'; layerChanged(true); renderSheet(); return; }
      if (e.target.closest('#l3dObjFlipBtn')) { const st = currentSt(), sel = selectedObject(st); closePops3D(); if (!sel) return; sel.flipH = !sel.flipH; layerChanged(true); return; }
      if (e.target.closest('#l3dObjDelBtn')) { const st = currentSt(), sel = selectedObject(st); closePops3D(); if (!sel) return; const before = K.captureLayerState(); st.objects = st.objects.filter((o) => o.id !== sel.id); st.selectedId = st.objects[0] ? st.objects[0].id : null; pushStructure(before); layerChanged(true); after3DStructure(); renderSheet(); return; }
    });
    w.addEventListener('input', (e) => {
      const t = e.target; const st = currentSt(); if (!st) return;
      const id = t.id || '';
      if (id === 'l3dCamRoll') { st.camRoll = clamp(+t.value || 0, -90, 90); const o = $('l3dCamRollVal'); if (o) o.textContent = (+t.value).toFixed(1) + '°'; layerChanged(false); return; }
      if (id === 'l3dCamYaw') { st.camYaw = clamp(+t.value || 0, -180, 180); const o = $('l3dCamYawVal'); if (o) o.textContent = (+t.value).toFixed(1) + '°'; layerChanged(false); return; }
      if (id === 'l3dFov') { st.fov = clamp(+t.value || 45, 15, 100); const o = $('l3dFovVal'); if (o) o.textContent = Math.round(+t.value) + '°'; layerChanged(false); return; }
      const sel = selectedObject(st); if (!sel) return;
      if (id === 'l3dAxisx' || id === 'l3dAxisy' || id === 'l3dAxisz') {
        const ax = id.slice(-1); sel[ax] = +t.value; const min = +t.min, max = +t.max; t.style.setProperty('--fill', (((+t.value - min) / (max - min)) * 100).toFixed(1) + '%');
        layerChanged(false); return;
      }
      if (id === 'l3dAxispitch' || id === 'l3dAxisyaw' || id === 'l3dAxisroll') {
        const ax = id.replace('l3dAxis', ''); sel[ax] = +t.value; layerChanged(false); return;
      }
      if (id === 'l3dScaleRange') { sel.scale = clamp((+t.value || 100) / 100, 0.1, 4); const o = $('l3dScaleVal'); if (o) o.textContent = Math.round(+t.value) + '%'; layerChanged(false); return; }
      if (id === 'l3dLightInt') { st.lightIntensity = clamp(+t.value || 0, 0, 200); if ($('l3dLightIntVal')) $('l3dLightIntVal').textContent = String(Math.round(st.lightIntensity)); layerChanged(false); return; }
      if (id === 'l3dAmbientInt') { st.ambientIntensity = clamp(+t.value || 0, 0, 100); if ($('l3dAmbientIntVal')) $('l3dAmbientIntVal').textContent = String(Math.round(st.ambientIntensity)); layerChanged(false); return; }
      if (id === 'l3dGroundColor' || id === 'l3dSkyColor1' || id === 'l3dSkyColor2' || id === 'l3dLightColor') {
        const key = { l3dGroundColor: 'groundColor', l3dSkyColor1: 'skyColor1', l3dSkyColor2: 'skyColor2', l3dLightColor: 'lightColor' }[id];
        if (key) { st[key] = t.value; const lab = t.closest('.ps-swatch'); if (lab) lab.style.background = t.value; layerChanged(false); }
        return;
      }
    });
    w.addEventListener('change', (e) => {
      const t = e.target; const st = currentSt(); if (!st) return; const id = t.id || '';
      if (id === 'l3dShowGrid' || id === 'l3dShowGround' || id === 'l3dShowShadow' || id === 'l3dShowSky') {
        const key = { l3dShowGrid: 'showGrid', l3dShowGround: 'showGround', l3dShowShadow: 'showShadow', l3dShowSky: 'showSky' }[id];
        st[key] = t.checked; layerChanged(true);
      } else if (id.startsWith('l3d') && t.type === 'range') { layerChanged(true); }
    });
    $('l3dResetBg')?.addEventListener('click', () => {
      const st = currentSt(); if (!st) return; const d = SCENE_DEFAULTS;
      st.showGrid = d.showGrid; st.showGround = d.showGround; st.groundColor = d.groundColor; st.showShadow = d.showShadow; st.showSky = d.showSky; st.skyColor1 = d.skyColor1; st.skyColor2 = d.skyColor2;
      layerChanged(true); syncSettings();
    });
    $('l3dResetLight')?.addEventListener('click', () => {
      const st = currentSt(); if (!st) return; const d = SCENE_DEFAULTS;
      st.lightIntensity = d.lightIntensity; st.ambientIntensity = d.ambientIntensity; st.lightColor = d.lightColor; st.lightAz = d.lightAz; st.lightEl = d.lightEl;
      layerChanged(true); syncSettings();
    });
    // Cierre de popovers 3D al tocar fuera
    document.addEventListener('click', (e) => {
      if (!editMode) return;
      if (e.target.closest('#l3dNav, #l3dListPop, #l3dMenuPop, #l3dObjMenuPop, #l3dItemMenuPop, #l3dSheet, .l3d-list-more, #l3dObjMoreBtn, #layer3dSettingsDialog')) return;
      const wasList = activeTab === 'list', wasMenu = activeTab === 'menu';
      closePops3D();
      if (wasList) { activeTab = listTarget === 'camera' ? 'camera' : 'object'; document.querySelectorAll('#l3dNav [data-l3d-tab]').forEach((b) => b.classList.toggle('active', b.dataset.l3dTab === activeTab)); sheetOpen = true; $('l3dSheet')?.classList.remove('hidden'); renderSheet(); }
      if (wasMenu) { activeTab = 'object'; document.querySelectorAll('#l3dNav [data-l3d-tab]').forEach((b) => b.classList.toggle('active', b.dataset.l3dTab === 'object')); }
    });
    document.addEventListener('keydown', (e) => {
      if (!editMode) return;
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (!$('l3dListPop')?.classList.contains('hidden') || !$('l3dMenuPop')?.classList.contains('hidden') || !$('l3dObjMenuPop')?.classList.contains('hidden') || !$('l3dItemMenuPop')?.classList.contains('hidden')) { closePops3D(); e.preventDefault(); } }
    });
    const onLayerOrToolChange = () => {
      if (editMode) {
        const l = active3DLayer();
        if (!l) { setEditMode(false); return; }
        syncUI();
      }
      refreshOverlaySoon();
    };
    document.addEventListener('krea:layerprops', onLayerOrToolChange);
    document.addEventListener('krea:layers', (e) => {
      if (editMode) { const l = active3DLayer(); if (!l) { setEditMode(false); return; } if (l && !overlayRaf) setTimeout(() => { try { render3DLayer(l); K.renderComposite(); } catch (err) {} syncUI(); refreshOverlaySoon(); }, 30); }
    });
    document.addEventListener('krea:tool', () => { if (editMode) { closePops3D(); refreshOverlaySoon(); } });
    // Asa de la hoja 3D (cuadrito blanco): tocar pliega/despliega y arrastrar la desliza para ver el lienzo
    (function bindSheetHandle3D() {
      const h = document.querySelector('#l3dSheet .l3d-sheet-handle'); const sheet = $('l3dSheet'); if (!h || !sheet || h.dataset.bound) return;
      h.dataset.bound = '1';
      let hd = null;
      h.addEventListener('pointerdown', (e) => {
        if (e.button != null && e.button !== 0) return;
        hd = { id: e.pointerId, y: e.clientY, moved: false, collapsed: sheet.classList.contains('collapsed') };
        try { h.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      h.addEventListener('pointermove', (e) => {
        if (!hd || e.pointerId !== hd.id) return;
        const dy = e.clientY - hd.y; if (Math.abs(dy) > 5) hd.moved = true;
        sheet.style.transform = `translateX(-50%) translateY(${Math.max(-16, dy)}px)`;
      });
      const end = (e) => {
        if (!hd || e.pointerId !== hd.id) return;
        const dy = e.clientY - hd.y; const was = hd; hd = null; sheet.style.transform = '';
        try { h.releasePointerCapture(e.pointerId); } catch (err) {}
        if (Math.abs(dy) > 22) sheet.classList.toggle('collapsed', dy > 0);
        else if (!was.moved) sheet.classList.toggle('collapsed');
        else sheet.classList.toggle('collapsed', was.collapsed);
      };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    })();
    // Rueda del ratón/touchpad en modo 3D: zoom de cámara
    viewEl()?.addEventListener('wheel', (e) => {
      if (!editMode || !active()) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      const st = currentSt(); if (!st) return;
      const k = e.deltaY < 0 ? 1.06 : 1 / 1.06;
      st.camZoom = clamp((+st.camZoom || 1) * k, 0.2, 5);
      layerChanged(false);
      if (sheetOpen && activeTab === 'camera') renderSheet();
    }, { passive: false });

    // Atajos de edición 3D: Esc sale del modo edición si no hay popovers
    document.addEventListener('keydown', (e) => {
      if (editMode && e.key === 'Escape' && !document.querySelector('dialog[open]') && $('l3dListPop')?.classList.contains('hidden') && $('l3dSheet')?.classList.contains('hidden')) { setEditMode(false); }
    });
  }

  function init() { buildUI(); bindUI(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

  window.Krea3D = {
    MODELS: BUILTIN_MODELS, init, addModelToCanvas, drawPreview, importModelFile, findModel,
    getCustomModels: () => customModels.slice(), active, onDown, onMove, onUp, onCancel, drawOverlay,
    isEditMode: isEdit3D, setEditMode, openEdit: () => setEditMode(true), createEmptyLayer,
    rerenderAll: () => { if (!K.state.doc) return; K.state.doc.layers.forEach((l) => { if (l.type === '3d') render3DLayer(l); }); try { K.renderComposite(); } catch (e) {} },
    renderLayer: render3DLayer, refresh: () => { syncUI(); refreshOverlaySoon(); },
    _state: () => ({ editMode, activeTab, objMode, listTarget, sheetOpen, hasDrag: !!drag })
  };
})();
