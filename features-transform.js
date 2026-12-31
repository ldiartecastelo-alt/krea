(() => {
  'use strict';
  // =========================================================================
  // Transformar (paridad ibisPaint): hoja inferior plegable con pestañas
  // Mover/Escalar · Perspectiva · Malla · Warp (malla estilo Geometry Dash), ✓ / ✕, marco
  // ajustado al contenido, tiradores y opciones de repetición.
  // =========================================================================
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) return;
  const $ = U.$;
  const clamp = K.clamp;

  const st = {
    active: false, mode: 'move', collapsed: false,
    tx: 0, ty: 0, angle: 0, scale: 1, scaleX: 1, scaleY: 1, flipH: false, flipV: false, hiddenContent: false,
    repeat: false, interpolation: 'smooth', target: 'layer', showFrame: true, zoomPreview: false,
    base: { x: 0, y: 0, w: 1, h: 1 }, snapshots: [], layer: null, docW: 0, docH: 0,
    persp: null, perspOn: true, perspInt: 60, perspRepeat: 'off', perspRepX: 1, perspRepY: 1, perspPhaseX: 0, perspPhaseY: 0, perspInterp: true,
    mesh: null, meshSoft: 100, meshRep: false, meshRepX: 1, meshRepY: 1, meshPhaseX: 0, meshPhaseY: 0, meshOrder: 1,
    warpPts: null, warpBaseLock: true, warpTopW: 100, warpBottomW: 100, warpLeftH: 100, warpRightH: 100, warpActive: null, warpActiveEdge: null,
    history: [], histIdx: -1,
    drag: null, raf: 0, dirty: false
  };

  const view = () => document.getElementById('viewCanvas');
  const pxPerDoc = () => { const d = K.state.doc, v = view(); if (!d || !v) return 1; const r = v.getBoundingClientRect(); return Math.max(0.05, r.width / d.width); };
  const cssToDoc = (px) => px / pxPerDoc();
  function ptFromEvent(e) {
    const doc = K.state.doc, cv = view(); if (!doc || !cv) return { x: 0, y: 0 };
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * doc.width, y: ((e.clientY - r.top) / Math.max(1, r.height)) * doc.height };
  }
  const centerOf = () => ({ x: st.base.x + st.base.w / 2, y: st.base.y + st.base.h / 2 });

  // -------------------------------------------------------------------------
  // Interfaz
  // -------------------------------------------------------------------------
  const SVG_MOVE = '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-2.6 2.6M12 3l2.6 2.6M12 21l-2.6-2.6M12 21l2.6-2.6M3 12l2.6-2.6M3 12l2.6 2.6M21 12l-2.6-2.6M21 12l-2.6 2.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SVG_PERSP = '<svg viewBox="0 0 24 24"><path d="M7 4h10l3 16H4L7 4ZM12 4l-2 16M12 4l2 16M5.5 9h13M4.7 13h14.6M3.8 17h16.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SVG_MESH = '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4V4ZM4 9h16M4 14h16M9 4v16M14 4v16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 12h6" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".6"/></svg>';
  const SVG_TRAP = '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

  function buildUI() {
    const ws = K.el.workspace || document.getElementById('workspace');
    if (!ws || $('#transformSheet')) return;
    ws.insertAdjacentHTML('beforeend', `
      <div id="transformSheet" class="transform-sheet tf-sheet hidden" role="dialog" aria-label="Transformar">
        <div class="tf-handle" id="transformHandle" aria-hidden="true"></div>
        <div class="transform-tabs tf-tabs" role="tablist">
          <button type="button" class="active" data-transform-mode="move" role="tab">${SVG_MOVE}<span>Mover/Escalar</span></button>
          <button type="button" data-transform-mode="perspective" role="tab">${SVG_PERSP}<span>Perspectiva</span></button>
          <button type="button" data-transform-mode="mesh" role="tab">${SVG_MESH}<span>Malla</span></button>
          <button type="button" data-transform-mode="warp" role="tab">${SVG_TRAP}<span>Warp</span></button>
          <button type="button" id="transformCloseTopBtn" class="tf-top-x" title="Cerrar y cancelar transformación" aria-label="Cerrar Transformar"><svg><use href="#i-close"></use></svg></button>
          <button type="button" id="transformApplyBtn" class="transform-check tf-check" title="Aplicar transformación" aria-label="Aplicar transformación"><svg><use href="#i-check"></use></svg></button>
        </div>
        <div class="tf-body">
          <div class="transform-body tf-panes">
            <!-- MOVER / ESCALAR -->
            <div class="tf-pane" data-tf-pane="move">
              <div class="transform-op-row tf-op-row">
                <span class="transform-op-label">Operación</span>
                <div class="transform-op-btns">
                  <button type="button" id="transformUndoBtn" class="tf-round" data-tf-undo title="Deshacer (Ctrl+Z)" aria-label="Deshacer transformación" disabled><svg><use href="#i-undo"></use></svg></button>
                  <button type="button" id="transformRedoBtn" class="tf-round" data-tf-redo title="Rehacer (Ctrl+Mayús+Z)" aria-label="Rehacer transformación" disabled><svg><use href="#i-redo"></use></svg></button>
                  <button type="button" id="transformZoomBtn" class="tf-round" title="Zoom de vista previa" aria-label="Zoom de vista previa"><svg><use href="#i-search"></use></svg></button>
                  <button type="button" id="transformResetBtn" class="tf-round" title="Restablecer transformación" aria-label="Restablecer transformación"><svg><use href="#i-restore"></use></svg></button>
                </div>
              </div>
              <label class="tf-toggle"><span>Repetir</span><input id="transformRepeat" type="checkbox"><i></i></label>
              <div class="tf-field"><div class="tf-head"><span>Movimiento X</span><output id="transformTxVal">0px</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-step="tx" data-delta="-5">−</button><input id="transformTx" type="range" step="1" value="0" aria-label="Movimiento X"><button type="button" class="tf-step" data-transform-step="tx" data-delta="5">+</button></div></div>
              <div class="tf-field"><div class="tf-head"><span>Movimiento Y</span><output id="transformTyVal">0px</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-step="ty" data-delta="-5">−</button><input id="transformTy" type="range" step="1" value="0" aria-label="Movimiento Y"><button type="button" class="tf-step" data-transform-step="ty" data-delta="5">+</button></div></div>
              <div class="tf-field"><div class="tf-head"><span>Zoom</span><output id="transformZoomVal">100%</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-step="scale" data-delta="-0.05">−</button><input id="transformScale" type="range" min="10" max="400" step="1" value="100" aria-label="Zoom"><button type="button" class="tf-step" data-transform-step="scale" data-delta="0.05">+</button></div></div>
              <div class="tf-field"><div class="tf-head"><span>Ángulo</span><output id="transformAngleVal">0.0°</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-step="angle" data-delta="-1">−</button><input id="transformAngle" type="range" min="-180" max="180" step="0.5" value="0" aria-label="Ángulo"><button type="button" class="tf-step" data-transform-step="angle" data-delta="1">+</button></div></div>
              <div class="tf-select-row"><span class="tf-label">Interpolación</span><select id="transformInterp" aria-label="Interpolación"><option value="smooth">Color promedio (píxeles)</option><option value="bilinear">Bilineal</option><option value="nearest">Vecino más cercano</option></select></div>
              <div class="tf-target-row"><span class="tf-label">Objetivo</span><div class="tf-seg tf-target" id="transformTarget" role="group" aria-label="Objetivo de la transformación"><button type="button" data-target="layer" class="active">Capa actual</button><button type="button" data-target="canvas">Lienzo</button></div></div>
              <label class="tf-toggle"><span>Mostrar marco alrededor del objeto</span><input id="transformShowFrame" type="checkbox" checked><i></i></label>
            </div>
            <!-- DEFORMAR PERSPECTIVA -->
            <div class="tf-pane hidden" data-tf-pane="perspective">
              <div class="tf-toggle-with-slider">
                <label class="tf-toggle"><span>Perspectiva</span><input id="transformPerspOn" type="checkbox" checked><i></i></label>
                <input id="transformPerspInt" type="range" min="0" max="100" step="1" value="60" aria-label="Intensidad de perspectiva">
              </div>
              <div class="tf-field"><div class="tf-head"><span>Repetir</span></div><div class="tf-seg tf-seg-4 tf-repeat-seg" id="transformPerspRepeat" role="group" aria-label="Repetir"><button type="button" data-value="off" class="active">Apagado</button><button type="button" data-value="inside">Interno</button><button type="button" data-value="horizon">Horizonte</button><button type="button" data-value="full">Completo</button></div></div>
              <div class="tf-field tf-rep-field" data-rep="persp"><div class="tf-head"><span>Repetir X</span><output id="transformPerspRepXVal">1.00</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-pstep="perspRepX" data-delta="-0.05">−</button><input id="transformPerspRepX" type="range" min="0.25" max="4" step="0.05" value="1" aria-label="Repetir X"><button type="button" class="tf-step" data-transform-pstep="perspRepX" data-delta="0.05">+</button></div></div>
              <div class="tf-field tf-rep-field" data-rep="persp"><div class="tf-head"><span>Repetir Y</span><output id="transformPerspRepYVal">1.00</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-pstep="perspRepY" data-delta="-0.05">−</button><input id="transformPerspRepY" type="range" min="0.25" max="4" step="0.05" value="1" aria-label="Repetir Y"><button type="button" class="tf-step" data-transform-pstep="perspRepY" data-delta="0.05">+</button></div></div>
              <div class="tf-field tf-rep-field" data-rep="persp"><div class="tf-head"><span>Fase X</span><output id="transformPerspPhaseXVal">0%</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-pstep="perspPhaseX" data-delta="-5">−</button><input id="transformPerspPhaseX" type="range" min="-100" max="100" step="1" value="0" aria-label="Fase X"><button type="button" class="tf-step" data-transform-pstep="perspPhaseX" data-delta="5">+</button></div></div>
              <div class="tf-field tf-rep-field" data-rep="persp"><div class="tf-head"><span>Fase Y</span><output id="transformPerspPhaseYVal">0%</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-pstep="perspPhaseY" data-delta="-5">−</button><input id="transformPerspPhaseY" type="range" min="-100" max="100" step="1" value="0" aria-label="Fase Y"><button type="button" class="tf-step" data-transform-pstep="perspPhaseY" data-delta="5">+</button></div></div>
              <label class="tf-toggle"><span>Interpolación</span><input id="transformPerspInterp" type="checkbox" checked><i></i></label>
              <div class="tf-target-row"><span class="tf-label">Objetivo</span><div class="tf-seg tf-target" id="transformTarget2" role="group" aria-label="Objetivo de la transformación"><button type="button" data-target="layer" class="active">Capa actual</button><button type="button" data-target="canvas">Lienzo</button></div></div>
              <div class="tf-m9-actions tf-history-actions">
                <button type="button" class="tf-ghost-btn" data-tf-undo disabled title="Deshacer (Ctrl+Z)">Deshacer</button>
                <button type="button" class="tf-ghost-btn" data-tf-redo disabled title="Rehacer (Ctrl+Mayús+Z)">Rehacer</button>
                <button type="button" class="tf-ghost-btn" id="transformPerspResetBtn">Restablecer</button>
              </div>
            </div>
            <!-- DEFORMAR MALLA -->
            <div class="tf-pane hidden" data-tf-pane="mesh">
              <div class="tf-field"><div class="tf-head"><span>Orden de dibujo</span><output id="transformMeshOrderVal">1</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="meshOrder" data-delta="-1">−</button><input id="transformMeshOrder" type="range" min="1" max="1" step="1" value="1" aria-label="Orden de dibujo"><button type="button" class="tf-step" data-transform-mstep="meshOrder" data-delta="1">+</button></div></div>
              <div class="tf-field"><div class="tf-head"><span>División X</span><output id="transformDivXVal">3</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="divX" data-delta="-1">−</button><input id="transformDivX" type="range" min="1" max="6" step="1" value="3" aria-label="División X"><button type="button" class="tf-step" data-transform-mstep="divX" data-delta="1">+</button></div></div>
              <div class="tf-field"><div class="tf-head"><span>División Y</span><output id="transformDivYVal">3</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="divY" data-delta="-1">−</button><input id="transformDivY" type="range" min="1" max="6" step="1" value="3" aria-label="División Y"><button type="button" class="tf-step" data-transform-mstep="divY" data-delta="1">+</button></div></div>
              <div class="tf-field"><div class="tf-head"><span>Suavidad</span><output id="transformMeshSoftVal">100%</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="meshSoft" data-delta="-5">−</button><input id="transformMeshSoft" type="range" min="0" max="100" step="5" value="100" aria-label="Suavidad"><button type="button" class="tf-step" data-transform-mstep="meshSoft" data-delta="5">+</button></div></div>
              <label class="tf-toggle"><span>Repetir</span><input id="transformMeshRep" type="checkbox"><i></i></label>
              <div class="tf-field tf-rep-field" data-rep="mesh"><div class="tf-head"><span>Repetir X</span><output id="transformMeshRepXVal">1.00</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="meshRepX" data-delta="-0.05">−</button><input id="transformMeshRepX" type="range" min="0.25" max="4" step="0.05" value="1" aria-label="Repetir X"><button type="button" class="tf-step" data-transform-mstep="meshRepX" data-delta="0.05">+</button></div></div>
              <div class="tf-field tf-rep-field" data-rep="mesh"><div class="tf-head"><span>Repetir Y</span><output id="transformMeshRepYVal">1.00</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="meshRepY" data-delta="-0.05">−</button><input id="transformMeshRepY" type="range" min="0.25" max="4" step="0.05" value="1" aria-label="Repetir Y"><button type="button" class="tf-step" data-transform-mstep="meshRepY" data-delta="0.05">+</button></div></div>
              <div class="tf-field tf-rep-field" data-rep="mesh"><div class="tf-head"><span>Fase X</span><output id="transformMeshPhaseXVal">0%</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="meshPhaseX" data-delta="-5">−</button><input id="transformMeshPhaseX" type="range" min="-100" max="100" step="1" value="0" aria-label="Fase X"><button type="button" class="tf-step" data-transform-mstep="meshPhaseX" data-delta="5">+</button></div></div>
              <div class="tf-field tf-rep-field" data-rep="mesh"><div class="tf-head"><span>Fase Y</span><output id="transformMeshPhaseYVal">0%</output></div><div class="tf-step-row"><button type="button" class="tf-step" data-transform-mstep="meshPhaseY" data-delta="-5">−</button><input id="transformMeshPhaseY" type="range" min="-100" max="100" step="1" value="0" aria-label="Fase Y"><button type="button" class="tf-step" data-transform-mstep="meshPhaseY" data-delta="5">+</button></div></div>
              <div class="tf-m9-actions tf-history-actions">
                <button type="button" class="tf-ghost-btn" data-tf-undo disabled title="Deshacer (Ctrl+Z)">Deshacer</button>
                <button type="button" class="tf-ghost-btn" data-tf-redo disabled title="Rehacer (Ctrl+Mayús+Z)">Rehacer</button>
                <button type="button" class="tf-ghost-btn" id="transformMeshResetBtn">Restablecer</button>
              </div>
            </div>
            <!-- WARP limpio: 8 manijas perimetrales (sin pivote), perspectiva rápida y base anclada -->
            <div class="tf-pane hidden" data-tf-pane="warp">
              <div class="tf-field">
                <div class="tf-head"><span>Superior</span><output id="transformWarpTopVal">100%</output></div>
                <div class="tf-step-row"><button type="button" class="tf-step" data-warpstep="warpTopW" data-delta="-2">−</button><input id="transformWarpTop" type="range" min="20" max="180" step="1" value="100" aria-label="Borde superior"><button type="button" class="tf-step" data-warpstep="warpTopW" data-delta="2">+</button></div>
              </div>
              <div class="tf-field">
                <div class="tf-head"><span>Inferior</span><output id="transformWarpBottomVal">100%</output></div>
                <div class="tf-step-row"><button type="button" class="tf-step" data-warpstep="warpBottomW" data-delta="-2">−</button><input id="transformWarpBottom" type="range" min="20" max="180" step="1" value="100" aria-label="Borde inferior"><button type="button" class="tf-step" data-warpstep="warpBottomW" data-delta="2">+</button></div>
              </div>
              <div class="tf-field">
                <div class="tf-head"><span>Izquierda</span><output id="transformWarpLeftVal">100%</output></div>
                <div class="tf-step-row"><button type="button" class="tf-step" data-warpstep="warpLeftH" data-delta="-2">−</button><input id="transformWarpLeft" type="range" min="20" max="180" step="1" value="100" aria-label="Borde izquierdo"><button type="button" class="tf-step" data-warpstep="warpLeftH" data-delta="2">+</button></div>
              </div>
              <div class="tf-field">
                <div class="tf-head"><span>Derecha</span><output id="transformWarpRightVal">100%</output></div>
                <div class="tf-step-row"><button type="button" class="tf-step" data-warpstep="warpRightH" data-delta="-2">−</button><input id="transformWarpRight" type="range" min="20" max="180" step="1" value="100" aria-label="Borde derecho"><button type="button" class="tf-step" data-warpstep="warpRightH" data-delta="2">+</button></div>
              </div>
              <label class="tf-toggle"><span>Anclar base</span><input id="transformWarpBase" type="checkbox" checked><i></i></label>
              <div class="tf-m9-actions tf-warp-actions">
                <button type="button" id="transformWarpUndo" class="tf-ghost-btn" data-tf-undo title="Deshacer el último cambio de Warp (Ctrl+Z)" disabled>Deshacer</button>
                <button type="button" id="transformWarpRedo" class="tf-ghost-btn" data-tf-redo title="Rehacer el cambio de Warp (Ctrl+Mayús+Z)" disabled>Rehacer</button>
                <button type="button" id="transformWarpReset" class="tf-ghost-btn">Restablecer</button>
              </div>
              <p class="hint">Arrastra las 8 manijas (4 esquinas y 4 puntos medios). Los rectángulos superior y derecho mueven ese lado de forma uniforme (paralelogramo); el círculo exterior gira y el candado ancla la base. Los cambios se mantienen dentro del lienzo y se pueden deshacer paso a paso.</p>
            </div>
            <button type="button" id="transformCancelBtn" class="transform-cancel tf-cancel" title="Cancelar transformación" aria-label="Cancelar transformación"><svg><use href="#i-close"></use></svg></button>
          </div>
        </div>
      </div>`);
    ws.insertAdjacentHTML('beforeend', `
      <div id="transformMoveActions" class="tf-move-actions hidden" role="toolbar" aria-label="Acciones de transformación">
        <button type="button" id="transformMoveClear" title="Borrar contenido (aplicar para confirmar)" aria-label="Borrar contenido"><svg><use href="#i-trash"></use></svg></button>
        <button type="button" id="transformMoveFlip" title="Voltear horizontalmente" aria-label="Voltear horizontalmente"><svg><use href="#i-flip-h"></use></svg></button>
        <button type="button" id="transformMoveReset" title="Restablecer transformación" aria-label="Restablecer transformación"><svg><use href="#i-restore"></use></svg></button>
      </div>`);

    $('transformApplyBtn')?.addEventListener('click', () => applyTool());
    $('transformCancelBtn')?.addEventListener('click', () => cancelTool());
    $('transformCloseTopBtn')?.addEventListener('click', () => cancelTool());
    // Asa de la hoja: tocar pliega/despliega y arrastrar hacia abajo/arriba la desliza para ver el lienzo
    (function bindSheetHandle() {
      const h = $('transformHandle'); const sheet = $('transformSheet'); if (!h || !sheet) return;
      let hd = null;
      h.addEventListener('pointerdown', (e) => {
        if (e.button != null && e.button !== 0) return;
        hd = { id: e.pointerId, y: e.clientY, moved: false, collapsed: !!st.collapsed };
        try { h.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      h.addEventListener('pointermove', (e) => {
        if (!hd || e.pointerId !== hd.id) return;
        const dy = e.clientY - hd.y; if (Math.abs(dy) > 5) hd.moved = true;
        sheet.style.transform = `translateX(-50%) translateY(${Math.max(-20, dy)}px)`;
      });
      const end = (e) => {
        if (!hd || e.pointerId !== hd.id) return;
        const dy = e.clientY - hd.y; const was = hd; hd = null; sheet.style.transform = '';
        try { h.releasePointerCapture(e.pointerId); } catch (err) {}
        if (Math.abs(dy) > 22) st.collapsed = dy > 0; else if (!was.moved) st.collapsed = !was.collapsed; else st.collapsed = was.collapsed;
        syncPanel(); refreshOverlay();
      };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    })();
    $('transformZoomBtn')?.addEventListener('click', () => toggleZoomPreview());
    const doResetTransform = () => { resetParams(); syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory(); };
    $('transformResetBtn')?.addEventListener('click', doResetTransform);
    $('transformMoveClear')?.addEventListener('click', () => { st.hiddenContent = !st.hiddenContent; $('transformMoveClear')?.classList.toggle('active', st.hiddenContent); scheduleRender(); refreshOverlay(); K.showToast(st.hiddenContent ? 'Contenido borrado: pulsa ✓ para confirmar' : 'Contenido restaurado'); commitTransformHistory(); });
    $('transformMoveFlip')?.addEventListener('click', () => {
      const cand = { ...currentMoveParams(), flipH: !st.flipH };
      if (moveStateValid(cand)) { st.flipH = cand.flipH; scheduleRender(); refreshOverlay(); commitTransformHistory(); }
    });
    $('transformMoveReset')?.addEventListener('click', doResetTransform);
    $('transformRepeat')?.addEventListener('change', (e) => { st.repeat = e.target.checked; render({ hq: false }); commitTransformHistory(); });
    $('transformInterp')?.addEventListener('change', (e) => { st.interpolation = e.target.value; render({ hq: true }); commitTransformHistory(); });
    $('transformShowFrame')?.addEventListener('change', (e) => { st.showFrame = e.target.checked; refreshOverlay(); });
    $('transformPerspOn')?.addEventListener('change', (e) => { st.perspOn = e.target.checked; syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory(); });
    $('transformPerspInt')?.addEventListener('input', (e) => { st.perspInt = clamp(+e.target.value || 0, 0, 100); scheduleRender(); });
    $('transformPerspInt')?.addEventListener('change', () => commitTransformHistory());
    $('transformPerspInterp')?.addEventListener('change', (e) => { st.perspInterp = e.target.checked; render({ hq: true }); commitTransformHistory(); });
    $('transformPerspResetBtn')?.addEventListener('click', () => {
      st.perspOn = true; st.perspInt = 60; st.perspInterp = true; st.perspRepeat = 'off';
      st.perspRepX = 1; st.perspRepY = 1; st.perspPhaseX = 0; st.perspPhaseY = 0;
      resetPersp(); syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory();
    });
    $('transformMeshSoft')?.addEventListener('input', (e) => { st.meshSoft = clamp(+e.target.value || 0, 0, 100); const o = $('transformMeshSoftVal'); if (o) o.textContent = st.meshSoft + '%'; scheduleRender(); });
    $('transformMeshSoft')?.addEventListener('change', () => commitTransformHistory());
    $('transformMeshRep')?.addEventListener('change', (e) => { st.meshRep = e.target.checked; syncPanel(); render({ hq: false }); commitTransformHistory(); });
    $('transformMeshResetBtn')?.addEventListener('click', () => {
      st.meshSoft = 100; st.meshRep = false; st.meshRepX = 1; st.meshRepY = 1; st.meshPhaseX = 0; st.meshPhaseY = 0; st.meshOrder = 1;
      buildMesh(3, 3); syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory();
    });

    const applyTarget = (target) => {
      if (!st.active || target === st.target) return;
      restoreSnapshots(); st.target = target; st.snapshots = [];
      if (!takeSnapshots()) { st.target = target === 'layer' ? 'canvas' : 'layer'; takeSnapshots(); st.target = target; }
      st.tx = 0; st.ty = 0; st.angle = 0; st.scale = 1; st.scaleX = 1; st.scaleY = 1; st.flipH = false; st.flipV = false; st.hiddenContent = false; st.repeat = false;
      resetPersp(); buildMesh(st.mesh.cols, st.mesh.rows);
      if (st.mode === 'warp') resetWarp();
      const order = $('transformMeshOrder'); if (order) { order.max = String(Math.max(1, st.snapshots.length)); order.value = '1'; }
      st.meshOrder = 1;
      syncPanel(); render({ hq: true }); refreshOverlay();
      resetTransformHistory();
      K.showToast(st.target === 'canvas' ? 'Objetivo: lienzo completo' : 'Objetivo: capa actual');
    };
    const bindTargetSeg = (id) => $(id)?.addEventListener('click', (e) => { const b = e.target.closest('[data-target]'); if (b) applyTarget(b.dataset.target); });
    bindTargetSeg('transformTarget'); bindTargetSeg('transformTarget2');

    document.querySelectorAll('#transformSheet [data-transform-mode]').forEach((b) => b.addEventListener('click', () => {
      if (st.mode === b.dataset.transformMode && !st.collapsed) { st.collapsed = true; syncPanel(); return; }
      if (st.mode === b.dataset.transformMode && st.collapsed) { st.collapsed = false; syncPanel(); return; }
      setMode(b.dataset.transformMode);
    }));
    const stepMove = (kind, delta) => {
      const cur = currentMoveParams();
      if (kind === 'tx' || kind === 'ty') {
        const range = moveTranslationRange(cur); if (!range.fits) return;
        if (kind === 'tx') st.tx = clamp(st.tx + delta, range.minTx, range.maxTx);
        else st.ty = clamp(st.ty + delta, range.minTy, range.maxTy);
      } else if (kind === 'angle') {
        const cand = normalizeAngle(cur.angle + delta);
        if (moveStateValid({ ...cur, angle: cand })) st.angle = cand;
      } else if (kind === 'scale') {
        const cand = clamp(cur.scale + delta, 0.1, 4);
        if (moveStateValid({ ...cur, scale: cand })) st.scale = cand;
      }
      syncPanel(); render({ hq: false }); refreshOverlay();
    };
    document.querySelectorAll('#transformSheet [data-transform-step]').forEach((b) => b.addEventListener('click', () => { stepMove(b.dataset.transformStep, +b.dataset.delta || 0); commitTransformHistory(); }));
    const bindRange = (id, kind) => {
      const el = $(id); if (!el) return;
      el.addEventListener('input', (e) => {
        const v = +e.target.value || 0;
        const cur = currentMoveParams();
        if (kind === 'tx' || kind === 'ty') {
          const range = moveTranslationRange(cur);
          if (!range.fits) { syncPanel(); return; }
          if (kind === 'tx') st.tx = clamp(v, range.minTx, range.maxTx);
          else st.ty = clamp(v, range.minTy, range.maxTy);
        } else if (kind === 'scale') {
          const cand = clamp(v / 100, 0.1, 4);
          if (moveStateValid({ ...cur, scale: cand })) st.scale = cand;
        } else if (kind === 'angle') {
          const cand = normalizeAngle(v);
          if (moveStateValid({ ...cur, angle: cand })) st.angle = cand;
        }
        syncPanel(); render({ hq: false }); refreshOverlay();
      });
      el.addEventListener('change', () => commitTransformHistory());
    };
    bindRange('transformTx', 'tx'); bindRange('transformTy', 'ty'); bindRange('transformAngle', 'angle'); bindRange('transformScale', 'scale');

    // Persp / malla: repetir segmentado, repetir X/Y, fases
    $('transformPerspRepeat')?.addEventListener('click', (e) => { const b = e.target.closest('[data-value]'); if (!b) return; st.perspRepeat = b.dataset.value; syncPanel(); render({ hq: false }); commitTransformHistory(); });
    document.querySelectorAll('#transformSheet [data-transform-pstep]').forEach((b) => b.addEventListener('click', () => { stepRep('persp', b.dataset.transformPstep, +b.dataset.delta || 0); commitTransformHistory(); }));
    document.querySelectorAll('#transformSheet [data-transform-mstep]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.transformMstep, d = +b.dataset.delta || 0;
      if (k === 'divX' || k === 'divY') { const cur = k === 'divX' ? st.mesh.cols : st.mesh.rows; const nv = clamp(cur + d, 1, 6); if (nv !== cur) { if (k === 'divX') buildMesh(nv, st.mesh.rows); else buildMesh(st.mesh.cols, nv); } syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory(); return; }
      if (k === 'meshSoft') { st.meshSoft = clamp(st.meshSoft + d, 0, 100); syncPanel(); render({ hq: false }); commitTransformHistory(); return; }
      if (k === 'meshOrder') { st.meshOrder = clamp(st.meshOrder + d, 1, Math.max(1, st.snapshots.length)); syncPanel(); commitTransformHistory(); return; }
      stepRep('mesh', k, d); commitTransformHistory();
    }));
    const bindRep = (id, key) => { const el = $(id); if (!el) return; el.addEventListener('input', (e) => { st[key] = +e.target.value; syncPanel(); render({ hq: false }); }); el.addEventListener('change', () => commitTransformHistory()); };
    bindRep('transformPerspRepX', 'perspRepX'); bindRep('transformPerspRepY', 'perspRepY'); bindRep('transformPerspPhaseX', 'perspPhaseX'); bindRep('transformPerspPhaseY', 'perspPhaseY');
    bindRep('transformMeshRepX', 'meshRepX'); bindRep('transformMeshRepY', 'meshRepY'); bindRep('transformMeshPhaseX', 'meshPhaseX'); bindRep('transformMeshPhaseY', 'meshPhaseY');
    const divInput = (id, key) => $(id)?.addEventListener('change', (e) => { const n = clamp(Math.round(+e.target.value || 3), 1, 6); if (key === 'cols') buildMesh(n, st.mesh.rows); else buildMesh(st.mesh.cols, n); syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory(); });
    divInput('transformDivX', 'cols'); divInput('transformDivY', 'rows');
    const meshOrderEl = $('transformMeshOrder');
    meshOrderEl?.addEventListener('input', (e) => { st.meshOrder = clamp(Math.round(+e.target.value || 1), 1, Math.max(1, st.snapshots.length)); syncPanel(); });
    meshOrderEl?.addEventListener('change', () => commitTransformHistory());
    // Warp: sliders por borde (Superior/Inferior/Izquierda/Derecha), perspectiva rápida y anclaje de base
    const warpSlider = (id, key) => {
      const el = $(id); if (!el) return;
      el.addEventListener('input', (e) => {
        st[key] = clamp(Math.round(+e.target.value || 0), 20, 180);
        computeWarpFromSliders(); syncPanel(); scheduleRender(); refreshOverlay();
      });
      el.addEventListener('change', () => commitTransformHistory());
    };
    warpSlider('transformWarpTop', 'warpTopW'); warpSlider('transformWarpBottom', 'warpBottomW');
    warpSlider('transformWarpLeft', 'warpLeftH'); warpSlider('transformWarpRight', 'warpRightH');
    $('transformSheet')?.querySelectorAll('[data-warpstep]').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.warpstep; const delta = +b.dataset.delta || 0;
      st[key] = clamp(Math.round((+st[key] || 100) + delta), 20, 180);
      computeWarpFromSliders(); syncPanel(); scheduleRender(); refreshOverlay(); commitTransformHistory();
    }));
    $('transformWarpBase')?.addEventListener('change', (e) => { st.warpBaseLock = !!e.target.checked; computeWarpFromSliders(); syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory(); });
    $('transformWarpReset')?.addEventListener('click', () => { resetWarp(); syncPanel(); render({ hq: true }); refreshOverlay(); commitTransformHistory(); });
    // Historial para todos los modos (botones Deshacer / Rehacer)
    document.querySelectorAll('#transformSheet [data-tf-undo]').forEach((b) => b.addEventListener('click', () => transformUndo()));
    document.querySelectorAll('#transformSheet [data-tf-redo]').forEach((b) => b.addEventListener('click', () => transformRedo()));

    document.addEventListener('krea:tool', (e) => {
      const tool = e.detail && e.detail.tool;
      if (tool === 'transform') activateTool();
      else if (st.active) { restoreSnapshots(); st.active = false; hidePanel(); cleanupZoom(); }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && st.active && !document.querySelector('dialog[open]')) { e.preventDefault(); cancelTool(); }
    });
    // En cualquier modo de Transformar, Ctrl/Cmd+Z y Ctrl/Cmd+Mayús+Z (o Ctrl+Y)
    // deshacen/rehacen los cambios de ese modo sin tocar el historial del documento.
    window.addEventListener('keydown', (e) => {
      if (!st.active || st.drag) return;
      if (document.querySelector('dialog[open]')) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = String(e.key || '').toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        if (transformUndo()) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        if (transformRedo()) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
      }
    }, true);
    document.addEventListener('krea:render', () => { if (st.active && !st.dirty) refreshOverlay(); });
  }

  function stepRep(which, key, d) {
    const ranges = { perspRepX: [0.25, 4], perspRepY: [0.25, 4], perspPhaseX: [-100, 100], perspPhaseY: [-100, 100], meshRepX: [0.25, 4], meshRepY: [0.25, 4], meshPhaseX: [-10, 100], meshPhaseY: [-100, 100] };
    const r = ranges[key] || [-100, 100];
    st[key] = clamp((+st[key] || 0) + d, r[0], r[1]);
    if (key === 'meshPhaseX') st[key] = clamp(st[key], -100, 100);
    syncPanel(); render({ hq: false });
  }

  function normalizeAngle(a) { while (a > 180) a -= 360; while (a < -180) a += 360; return a; }

  function syncPanel() {
    const sheet = $('transformSheet'); if (!sheet) return;
    sheet.classList.toggle('collapsed', !!st.collapsed);
    document.querySelectorAll('#transformSheet [data-transform-mode]').forEach((b) => b.classList.toggle('active', b.dataset.transformMode === st.mode));
    document.querySelectorAll('#transformSheet .tf-pane').forEach((p) => p.classList.toggle('hidden', p.dataset.tfPane !== st.mode));
    const setVal = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = String(v); };
    setVal('transformTx', Math.round(st.tx)); setVal('transformTy', Math.round(st.ty));
    setVal('transformAngle', st.angle); setVal('transformScale', Math.round(st.scale * 100));
    const setT = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    setT('transformTxVal', Math.round(st.tx) + 'px'); setT('transformTyVal', Math.round(st.ty) + 'px');
    setT('transformAngleVal', st.angle.toFixed(1) + '°'); setT('transformZoomVal', Math.round(st.scale * 100) + '%');
    const rep = $('transformRepeat'); if (rep) rep.checked = st.repeat;
    const interp = $('transformInterp'); if (interp) interp.value = st.interpolation;
    const sf = $('transformShowFrame'); if (sf) sf.checked = st.showFrame;
    document.querySelectorAll('#transformSheet .tf-target [data-target]').forEach((b) => b.classList.toggle('active', b.dataset.target === st.target));
    const zoomBtn = $('transformZoomBtn'); if (zoomBtn) zoomBtn.classList.toggle('active', st.zoomPreview);
    // perspectiva
    const po = $('transformPerspOn'); if (po) po.checked = st.perspOn;
    setVal('transformPerspInt', st.perspInt);
    document.querySelectorAll('#transformPerspRepeat [data-value]').forEach((b) => b.classList.toggle('active', b.dataset.value === st.perspRepeat));
    setVal('transformPerspRepX', st.perspRepX); setT('transformPerspRepXVal', (+st.perspRepX).toFixed(2));
    setVal('transformPerspRepY', st.perspRepY); setT('transformPerspRepYVal', (+st.perspRepY).toFixed(2));
    setVal('transformPerspPhaseX', st.perspPhaseX); setT('transformPerspPhaseXVal', Math.round(st.perspPhaseX) + '%');
    setVal('transformPerspPhaseY', st.perspPhaseY); setT('transformPerspPhaseYVal', Math.round(st.perspPhaseY) + '%');
    const pi = $('transformPerspInterp'); if (pi) pi.checked = st.perspInterp;
    document.querySelectorAll('[data-rep="persp"]').forEach((el) => el.classList.toggle('tf-disabled', st.perspRepeat === 'off'));
    // malla
    setVal('transformMeshOrder', st.meshOrder); setT('transformMeshOrderVal', String(st.meshOrder));
    const mx = $('transformMeshOrder'); if (mx) { mx.max = String(Math.max(1, st.snapshots.length)); }
    setVal('transformDivX', st.mesh.cols); setVal('transformDivY', st.mesh.rows); setT('transformDivXVal', String(st.mesh.cols)); setT('transformDivYVal', String(st.mesh.rows));
    setVal('transformMeshSoft', st.meshSoft); setT('transformMeshSoftVal', Math.round(st.meshSoft) + '%');
    const mr = $('transformMeshRep'); if (mr) mr.checked = st.meshRep;
    setVal('transformMeshRepX', st.meshRepX); setT('transformMeshRepXVal', (+st.meshRepX).toFixed(2));
    setVal('transformMeshRepY', st.meshRepY); setT('transformMeshRepYVal', (+st.meshRepY).toFixed(2));
    setVal('transformMeshPhaseX', st.meshPhaseX); setT('transformMeshPhaseXVal', Math.round(st.meshPhaseX) + '%');
    setVal('transformMeshPhaseY', st.meshPhaseY); setT('transformMeshPhaseYVal', Math.round(st.meshPhaseY) + '%');
    document.querySelectorAll('[data-rep="mesh"]').forEach((el) => el.classList.toggle('tf-disabled', !st.meshRep));
    // Warp limpio (8 manijas perimetrales, sliders Superior/Inferior/Izquierda/Derecha)
    setVal('transformWarpTop', st.warpTopW); setT('transformWarpTopVal', Math.round(st.warpTopW) + '%');
    setVal('transformWarpBottom', st.warpBottomW); setT('transformWarpBottomVal', Math.round(st.warpBottomW) + '%');
    setVal('transformWarpLeft', st.warpLeftH); setT('transformWarpLeftVal', Math.round(st.warpLeftH) + '%');
    setVal('transformWarpRight', st.warpRightH); setT('transformWarpRightVal', Math.round(st.warpRightH) + '%');
    const wbase = $('transformWarpBase'); if (wbase) wbase.checked = !!st.warpBaseLock;
    const mact = $('transformMoveActions'); if (mact) mact.classList.toggle('hidden', !(st.active && st.mode === 'move' && !st.collapsed));
    const mclr = $('transformMoveClear'); if (mclr) mclr.classList.toggle('active', !!st.hiddenContent);
    syncTransformHistoryUI();
    void sheet;
  }

  function setMode(mode) {
    if (!st.active || !['move', 'perspective', 'mesh', 'warp'].includes(mode)) return;
    const prev = st.mode;
    if (prev === mode) { st.collapsed = false; syncPanel(); return; }
    st.mode = mode; st.drag = null; st.collapsed = false;
    if (mode === 'warp') resetWarp();
    resetTransformHistory();
    syncPanel(); render({ hq: true }); refreshOverlay();
  }

  function hidePanel() {
    const sheet = $('transformSheet'); if (sheet) sheet.classList.add('hidden');
    $('transformMoveActions')?.classList.add('hidden');
    const w = K.el.workspace || document.getElementById('workspace'); if (w) w.classList.remove('transform-mode');
    try { K.renderOverlay(); U.drawAux(); } catch (e) {}
  }
  function cleanupZoom() {
    st.zoomPreview = false;
    const stage = document.getElementById('canvasStage');
    if (stage) stage.style.transform = '';
    try { K.resetViewTransform && K.resetViewTransform(); } catch (e) {}
  }
  function toggleZoomPreview() {
    st.zoomPreview = !st.zoomPreview;
    const stage = document.getElementById('canvasStage');
    if (stage) stage.style.transform = st.zoomPreview ? 'scale(2)' : '';
    syncPanel();
  }

  // -------------------------------------------------------------------------
  // Geometría base (marco ajustado al contenido)
  // -------------------------------------------------------------------------
  function resetParams() {
    st.tx = 0; st.ty = 0; st.angle = 0; st.scale = 1; st.scaleX = 1; st.scaleY = 1; st.flipH = false; st.flipV = false; st.hiddenContent = false; st.repeat = false;
    st.perspRepeat = 'off'; st.perspRepX = 1; st.perspRepY = 1; st.perspPhaseX = 0; st.perspPhaseY = 0; st.perspInt = 60; st.perspOn = true; st.perspInterp = true;
    st.meshSoft = 100; st.meshRep = false; st.meshRepX = 1; st.meshRepY = 1; st.meshPhaseX = 0; st.meshPhaseY = 0;
    resetPersp(); buildMesh(st.mesh ? st.mesh.cols : 3, st.mesh ? st.mesh.rows : 3);
    st.warpPts = null; st.warpBaseLock = true; st.warpTopW = 100; st.warpBottomW = 100; st.warpLeftH = 100; st.warpRightH = 100; st.warpActive = null; st.warpActiveEdge = null;
    if (st.mode === 'warp') resetWarp();
    syncPanel();
  }
  function resetPersp() {
    const b = st.base;
    st.persp = [
      { x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h },
      { x: b.x + b.w / 2, y: b.y }, { x: b.x + b.w, y: b.y + b.h / 2 }, { x: b.x + b.w / 2, y: b.y + b.h }, { x: b.x, y: b.y + b.h / 2 }
    ];
  }
  function buildMesh(cols, rows) {
    cols = clamp(Math.round(cols), 1, 6); rows = clamp(Math.round(rows), 1, 6);
    const b = st.base; const pts = [];
    for (let r = 0; r <= rows; r++) { const row = []; for (let c = 0; c <= cols; c++) row.push({ x: b.x + (c / cols) * b.w, y: b.y + (r / rows) * b.h }); pts.push(row); }
    st.mesh = { cols, rows, pts };
  }
  // Warp estilo Geometry Dash: 8 cuadros perimetrales + 2 rectángulos de skew
  // (mueven el lado uniformemente), círculo de rotación y candado. Sin círculo central.
  function warpMid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function warpLen(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
  function warpSetCorners(tl, tr, br, bl) {
    const tm = warpMid(tl, tr), rm = warpMid(tr, br), bm = warpMid(bl, br), lm = warpMid(tl, bl);
    const c = warpMid(tm, bm);
    st.warpPts = [[tl, tm, tr], [lm, c, rm], [bl, bm, br]];
    syncWarpToMesh();
  }
  function warpCorners() {
    if (!st.warpPts) resetWarp();
    const P = st.warpPts;
    return [P[0][0], P[0][2], P[2][2], P[2][0]];
  }
  function warpCenter() {
    const [tl, tr, br, bl] = warpCorners();
    return { x: (tl.x + tr.x + br.x + bl.x) / 4, y: (tl.y + tr.y + br.y + bl.y) / 4 };
  }
  function resetWarp() {
    const b = st.base;
    st.warpTopW = 100; st.warpBottomW = 100; st.warpLeftH = 100; st.warpRightH = 100;
    st.warpActive = null; st.warpActiveEdge = null;
    warpSetCorners(
      { x: b.x, y: b.y }, { x: b.x + b.w, y: b.y },
      { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }
    );
  }
  function syncWarpToMesh() { if (!st.warpPts) return; st.mesh = { cols: 2, rows: 2, pts: st.warpPts }; }
  function computeWarpFromSliders() {
    const b = st.base;
    let tl = { x: b.x, y: b.y }, tr = { x: b.x + b.w, y: b.y }, br = { x: b.x + b.w, y: b.y + b.h }, bl = { x: b.x, y: b.y + b.h };
    // Superior / Inferior: escala horizontal del borde (trapecio)
    const topF = clamp(st.warpTopW / 100, 0.2, 1.8), tcx = (tl.x + tr.x) / 2;
    tl.x = tcx + (tl.x - tcx) * topF; tr.x = tcx + (tr.x - tcx) * topF;
    const botF = clamp(st.warpBottomW / 100, 0.2, 1.8), bcx = (bl.x + br.x) / 2;
    bl.x = bcx + (bl.x - bcx) * botF; br.x = bcx + (br.x - bcx) * botF;
    // Izquierda / Derecha: escala vertical del borde; con Anclar base se pivota desde abajo
    const leftF = clamp(st.warpLeftH / 100, 0.2, 1.8);
    if (st.warpBaseLock) { const ay = b.y + b.h; tl.y = ay + (tl.y - ay) * leftF; bl.y = ay; }
    else { const lcy = (tl.y + bl.y) / 2; tl.y = lcy + (tl.y - lcy) * leftF; bl.y = lcy + (bl.y - lcy) * leftF; }
    const rightF = clamp(st.warpRightH / 100, 0.2, 1.8);
    if (st.warpBaseLock) { const ay = b.y + b.h; tr.y = ay + (tr.y - ay) * rightF; br.y = ay; }
    else { const rcy = (tr.y + br.y) / 2; tr.y = rcy + (tr.y - rcy) * rightF; br.y = rcy + (br.y - rcy) * rightF; }
    // Los sliders tampoco pueden sacar el dibujo del lienzo: se limita cada esquina
    // al documento y se comprueba que el cuadrilátero siga siendo convexo.
    tl = warpClampPoint(tl); tr = warpClampPoint(tr); br = warpClampPoint(br); bl = warpClampPoint(bl);
    const next = [tl, tr, br, bl];
    if (!warpQuadValid(next)) {
      const prev = st.warpPts ? warpCorners() : null;
      if (prev && warpQuadValid(prev)) warpSetCorners(prev[0], prev[1], prev[2], prev[3]);
      return;
    }
    warpSetCorners(tl, tr, br, bl);
  }
  function applyWarpSliders() { if (!st.warpPts) resetWarp(); computeWarpFromSliders(); }
  function syncWarpSlidersFromPts() {
    if (!st.warpPts) return;
    const b = st.base; const [tl, tr, br, bl] = warpCorners();
    st.warpTopW = clamp(Math.round(warpLen(tl, tr) / Math.max(1, b.w) * 100), 20, 180);
    st.warpBottomW = clamp(Math.round(warpLen(bl, br) / Math.max(1, b.w) * 100), 20, 180);
    st.warpLeftH = clamp(Math.round(warpLen(tl, bl) / Math.max(1, b.h) * 100), 20, 180);
    st.warpRightH = clamp(Math.round(warpLen(tr, br) / Math.max(1, b.h) * 100), 20, 180);
    syncWarpToMesh();
  }

  // --- Límites del lienzo y validez del cuadrilátero Warp --------------------
  function warpDoc() { return K.state.doc || { width: 1024, height: 1024 }; }
  function warpClampPoint(p, loX, loY, hiX, hiY) {
    const doc = warpDoc();
    const x0 = loX == null ? 0 : loX, y0 = loY == null ? 0 : loY;
    const x1 = hiX == null ? doc.width : hiX, y1 = hiY == null ? doc.height : hiY;
    return { x: clamp(p.x, Math.min(x0, x1), Math.max(x0, x1)), y: clamp(p.y, Math.min(y0, y1), Math.max(y0, y1)) };
  }
  function warpQuadValid(c) {
    if (!Array.isArray(c) || c.length !== 4) return false;
    const doc = warpDoc();
    for (const p of c) {
      if (!p || !isFinite(p.x) || !isFinite(p.y)) return false;
      if (p.x < -0.5 || p.y < -0.5 || p.x > doc.width + 0.5 || p.y > doc.height + 0.5) return false;
    }
    const [tl, tr, br, bl] = c;
    const cross = (a, b, d) => (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
    const c1 = cross(tl, tr, br), c2 = cross(tr, br, bl), c3 = cross(br, bl, tl), c4 = cross(bl, tl, tr);
    const eps = Math.max(0.5, st.base.w * st.base.h * 0.003);
    const allPos = c1 > eps && c2 > eps && c3 > eps && c4 > eps;
    const allNeg = c1 < -eps && c2 < -eps && c3 < -eps && c4 < -eps;
    if (!(allPos || allNeg)) return false; // sin pliegues, cruces ni esquinas invertidas
    const minEdge = Math.max(2, Math.min(st.base.w, st.base.h) * 0.035);
    const lens = [warpLen(tl, tr), warpLen(tr, br), warpLen(br, bl), warpLen(bl, tl)];
    if (lens.some((L) => L < minEdge)) return false; // evita colapsar el dibujo
    const area = Math.abs((tl.x * tr.y - tr.x * tl.y) + (tr.x * br.y - br.x * tr.y) + (br.x * bl.y - bl.x * br.y) + (bl.x * tl.y - tl.x * bl.y)) / 2;
    const baseArea = Math.max(1, st.base.w * st.base.h);
    if (area < baseArea * 0.008) return false;
    return true;
  }
  function setWarpCornersSafe(c) {
    if (!warpQuadValid(c)) return false;
    warpSetCorners(c[0], c[1], c[2], c[3]);
    return true;
  }
  // --- Historial de transformación para TODOS los modos ----------------------
  function warpSnapshot() {
    if (!st.warpPts) resetWarp();
    const c = warpCorners();
    return {
      corners: c.map((p) => ({ x: p.x, y: p.y })),
      lock: !!st.warpBaseLock,
      top: st.warpTopW, bottom: st.warpBottomW, left: st.warpLeftH, right: st.warpRightH
    };
  }
  function moveSnapshot() {
    return { tx: st.tx, ty: st.ty, angle: st.angle, scale: st.scale, scaleX: st.scaleX, scaleY: st.scaleY,
      flipH: !!st.flipH, flipV: !!st.flipV, hiddenContent: !!st.hiddenContent, repeat: !!st.repeat };
  }
  function perspSnapshot() {
    return { pts: st.persp.map((p) => ({ x: p.x, y: p.y })), on: !!st.perspOn, int: st.perspInt,
      repeat: st.perspRepeat, repX: st.perspRepX, repY: st.perspRepY, phaseX: st.perspPhaseX, phaseY: st.perspPhaseY, interp: !!st.perspInterp };
  }
  function meshSnapshot() {
    return { cols: st.mesh.cols, rows: st.mesh.rows, pts: st.mesh.pts.map((row) => row.map((p) => ({ x: p.x, y: p.y }))),
      soft: st.meshSoft, rep: !!st.meshRep, repX: st.meshRepX, repY: st.meshRepY, phaseX: st.meshPhaseX, phaseY: st.meshPhaseY, order: st.meshOrder };
  }
  function transformSnapshot() {
    if (st.mode === 'warp') return { mode: 'warp', warp: warpSnapshot() };
    if (st.mode === 'perspective') return { mode: 'perspective', persp: perspSnapshot() };
    if (st.mode === 'mesh') return { mode: 'mesh', mesh: meshSnapshot() };
    return { mode: 'move', move: moveSnapshot() };
  }
  function transformSnapEquals(a, b) { if (!a || !b) return false; try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } }
  function syncTransformHistoryUI() {
    const on = !!(st.active && !st.drag);
    const canUndo = on && st.histIdx > 0;
    const canRedo = on && st.histIdx >= 0 && st.histIdx < st.history.length - 1;
    document.querySelectorAll('#transformSheet [data-tf-undo]').forEach((b) => { b.disabled = !canUndo; });
    document.querySelectorAll('#transformSheet [data-tf-redo]').forEach((b) => { b.disabled = !canRedo; });
  }
  function resetTransformHistory() {
    if (!st.active) { st.history = []; st.histIdx = -1; syncTransformHistoryUI(); return; }
    st.history = [transformSnapshot()];
    st.histIdx = 0;
    syncTransformHistoryUI();
  }
  function commitTransformHistory() {
    if (!st.active) return;
    const snap = transformSnapshot();
    const cur = st.history[st.histIdx];
    if (cur && transformSnapEquals(cur, snap)) { syncTransformHistoryUI(); return; }
    st.history = st.history.slice(0, st.histIdx + 1);
    st.history.push(snap);
    if (st.history.length > 100) st.history.shift();
    st.histIdx = st.history.length - 1;
    syncTransformHistoryUI();
  }
  function applyTransformSnapshot(snap) {
    if (!snap) return;
    st.drag = null; st.warpActive = null; st.warpActiveEdge = null;
    st.mode = snap.mode || st.mode;
    if (st.mode === 'warp') {
      const w = snap.warp;
      st.warpBaseLock = !!w.lock;
      st.warpTopW = w.top; st.warpBottomW = w.bottom; st.warpLeftH = w.left; st.warpRightH = w.right;
      const c = w.corners.map((p) => ({ x: p.x, y: p.y }));
      warpSetCorners(c[0], c[1], c[2], c[3]); syncWarpToMesh();
    } else if (st.mode === 'move') {
      const m = snap.move;
      st.tx = m.tx; st.ty = m.ty; st.angle = m.angle; st.scale = m.scale; st.scaleX = m.scaleX; st.scaleY = m.scaleY;
      st.flipH = !!m.flipH; st.flipV = !!m.flipV; st.hiddenContent = !!m.hiddenContent; st.repeat = !!m.repeat;
    } else if (st.mode === 'perspective') {
      const p = snap.persp;
      st.persp = p.pts.map((q) => ({ x: q.x, y: q.y }));
      st.perspOn = !!p.on; st.perspInt = p.int; st.perspRepeat = p.repeat;
      st.perspRepX = p.repX; st.perspRepY = p.repY; st.perspPhaseX = p.phaseX; st.perspPhaseY = p.phaseY; st.perspInterp = !!p.interp;
    } else if (st.mode === 'mesh') {
      const m = snap.mesh;
      st.mesh = { cols: m.cols, rows: m.rows, pts: m.pts.map((row) => row.map((q) => ({ x: q.x, y: q.y }))) };
      st.meshSoft = m.soft; st.meshRep = !!m.rep; st.meshRepX = m.repX; st.meshRepY = m.repY;
      st.meshPhaseX = m.phaseX; st.meshPhaseY = m.phaseY; st.meshOrder = m.order;
    }
  }
  function transformUndo() {
    if (!st.active || st.drag || st.histIdx <= 0) return false;
    st.histIdx--;
    applyTransformSnapshot(st.history[st.histIdx]);
    syncPanel(); render({ hq: true }); refreshOverlay();
    return true;
  }
  function transformRedo() {
    if (!st.active || st.drag || st.histIdx < 0 || st.histIdx >= st.history.length - 1) return false;
    st.histIdx++;
    applyTransformSnapshot(st.history[st.histIdx]);
    syncPanel(); render({ hq: true }); refreshOverlay();
    return true;
  }
  function warpUndo() { return st.mode === 'warp' ? transformUndo() : false; }
  function warpRedo() { return st.mode === 'warp' ? transformRedo() : false; }

  // --- Límites y validez para Mover/Escalar, Perspectiva y Malla -------------
  function currentMoveParams() {
    return { tx: st.tx, ty: st.ty, angle: st.angle, scale: st.scale, scaleX: st.scaleX, scaleY: st.scaleY, flipH: st.flipH, flipV: st.flipV };
  }
  function moveFrameFor(p) {
    const c = centerOf(); const a = p.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const sxm = p.scale * (p.scaleX == null ? 1 : p.scaleX) * (p.flipH ? -1 : 1);
    const sym = p.scale * (p.scaleY == null ? 1 : p.scaleY) * (p.flipV ? -1 : 1);
    const b = st.base;
    const src = [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
    return src.map((pt) => {
      const px = (pt.x - c.x) * sxm, py = (pt.y - c.y) * sym;
      return { x: c.x + p.tx + px * ca - py * sa, y: c.y + p.ty + px * sa + py * ca };
    });
  }
  function moveStateValid(p) {
    if (!p || !(p.scale >= 0.1 - 1e-6 && p.scale <= 4 + 1e-6)) return false;
    const pts = moveFrameFor(p);
    return pts.every((q) => isFinite(q.x) && isFinite(q.y) && q.x >= -0.5 && q.y >= -0.5 && q.x <= st.docW + 0.5 && q.y <= st.docH + 0.5);
  }
  function moveTranslationRange(p) {
    // rango permitido de tx/ty para que el marco transformado no salga del lienzo
    const pts = moveFrameFor({ ...p, tx: 0, ty: 0 });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const q of pts) { if (q.x < minX) minX = q.x; if (q.x > maxX) maxX = q.x; if (q.y < minY) minY = q.y; if (q.y > maxY) maxY = q.y; }
    const fits = (maxX - minX) <= st.docW + 0.5 && (maxY - minY) <= st.docH + 0.5;
    return { fits, minTx: -minX, maxTx: st.docW - maxX, minTy: -minY, maxTy: st.docH - maxY };
  }
  function perspValid(P) {
    if (!Array.isArray(P) || P.length < 8) return false;
    for (const p of P) {
      if (!p || !isFinite(p.x) || !isFinite(p.y)) return false;
      if (p.x < -0.5 || p.y < -0.5 || p.x > st.docW + 0.5 || p.y > st.docH + 0.5) return false;
    }
    return warpQuadValid([P[0], P[1], P[2], P[3]]);
  }
  function meshValid(m) {
    if (!m || !m.pts || !m.pts.length) return false;
    const rows = m.rows, cols = m.cols;
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const p = m.pts[r] && m.pts[r][c];
      if (!p || !isFinite(p.x) || !isFinite(p.y)) return false;
      if (p.x < -0.5 || p.y < -0.5 || p.x > st.docW + 0.5 || p.y > st.docH + 0.5) return false;
    }
    const cross = (a, b, d) => (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
    const baseCellW = st.base.w / cols, baseCellH = st.base.h / rows;
    const eps = Math.max(0.3, baseCellW * baseCellH * 0.02);
    const minEdge = Math.max(1.5, Math.min(baseCellW, baseCellH) * 0.04);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = m.pts[r][c], b = m.pts[r][c + 1], d = m.pts[r + 1][c + 1], e = m.pts[r + 1][c];
      const c1 = cross(a, b, d), c2 = cross(b, d, e), c3 = cross(d, e, a), c4 = cross(e, a, b);
      const pos = c1 > eps && c2 > eps && c3 > eps && c4 > eps;
      const neg = c1 < -eps && c2 < -eps && c3 < -eps && c4 < -eps;
      if (!(pos || neg)) return false;
      const lens = [warpLen(a, b), warpLen(b, d), warpLen(d, e), warpLen(e, a)];
      if (lens.some((L) => L < minEdge)) return false;
    }
    return true;
  }
  function warpHandles(P) {
    if (!st.warpPts) resetWarp();
    P = P || st.warpPts;
    const u = cssToDoc(1);
    const doc = K.state.doc || { width: 1024, height: 1024 };
    const clampX = (v) => clamp(v, 18 * u, Math.max(18 * u, doc.width - 18 * u));
    const clampY = (v) => clamp(v, 18 * u, Math.max(18 * u, doc.height - 18 * u));
    const center = warpCenter();
    const tl = P[0][0], tm = P[0][1], tr = P[0][2], rm = P[1][2], br = P[2][2], bm = P[2][1], bl = P[2][0], lm = P[1][0];
    // Normal exterior del borde superior y del borde derecho
    let tx = tr.x - tl.x, ty = tr.y - tl.y; const tlen = Math.hypot(tx, ty) || 1; tx /= tlen; ty /= tlen;
    let tnx = ty, tny = -tx;
    if (tnx * (tm.x - center.x) + tny * (tm.y - center.y) < 0) { tnx = -tnx; tny = -tny; }
    let rx = br.x - tr.x, ry = br.y - tr.y; const rlen = Math.hypot(rx, ry) || 1; rx /= rlen; ry /= rlen;
    let rnx = ry, rny = -rx;
    if (rnx * (rm.x - center.x) + rny * (rm.y - center.y) < 0) { rnx = -rnx; rny = -rny; }
    const gap = 36 * u;
    const topRect = { cx: clampX(tm.x + tnx * gap), cy: clampY(tm.y + tny * gap), w: 34 * u, h: 15 * u };
    const rightRect = { cx: clampX(rm.x + rnx * gap), cy: clampY(rm.y + rny * gap), w: 15 * u, h: 34 * u };
    const rotate = { x: clampX(rm.x + rnx * 82 * u), y: clampY(rm.y + rny * 82 * u), r: 12 * u };
    const lock = { x: clampX(tr.x + tnx * 44 * u + rnx * 22 * u), y: clampY(tr.y + tny * 44 * u + rny * 22 * u), r: 13 * u };
    const list = [
      { key: 'tl', r: 0, c: 0, p: tl, corner: true, edges: [0, 3] },
      { key: 'tm', r: 0, c: 1, p: tm, corner: false, edges: [0], edge: 0 },
      { key: 'tr', r: 0, c: 2, p: tr, corner: true, edges: [0, 1] },
      { key: 'rm', r: 1, c: 2, p: rm, corner: false, edges: [1], edge: 1 },
      { key: 'br', r: 2, c: 2, p: br, corner: true, edges: [1, 2] },
      { key: 'bm', r: 2, c: 1, p: bm, corner: false, edges: [2], edge: 2 },
      { key: 'bl', r: 2, c: 0, p: bl, corner: true, edges: [2, 3] },
      { key: 'lm', r: 1, c: 0, p: lm, corner: false, edges: [3], edge: 3 }
    ];
    return { P, u, center, list, topRect, rightRect, rotate, lock };
  }
  function warpEdges() {
    const P = st.warpPts || []; if (!P.length) return [];
    return [
      { a: P[0][0], b: P[0][2], m: P[0][1] },
      { a: P[0][2], b: P[2][2], m: P[1][2] },
      { a: P[2][2], b: P[2][0], m: P[2][1] },
      { a: P[2][0], b: P[0][0], m: P[1][0] }
    ];
  }
  function warpHighlightEdges() {
    const set = new Set();
    if (st.warpActiveEdge != null) set.add(st.warpActiveEdge);
    if (st.warpActive && st.warpActive.key === 'toprect') set.add(0);
    if (st.warpActive && st.warpActive.key === 'rightrect') set.add(1);
    return set;
  }
  function warpMap() {
    if (!st.warpPts) resetWarp();
    const P = st.warpPts;
    return (u, v) => {
      const cx = clamp(u * 2, 0, 2 - 1e-6), cy = clamp(v * 2, 0, 2 - 1e-6);
      const ix = Math.floor(cx), iy = Math.floor(cy); const s = cx - ix, t = cy - iy;
      const p00 = P[iy][ix], p10 = P[iy][ix + 1], p01 = P[iy + 1][ix], p11 = P[iy + 1][ix + 1];
      const tx = p00.x + (p10.x - p00.x) * s, ty = p00.y + (p10.y - p00.y) * s;
      const bx = p01.x + (p11.x - p01.x) * s, by = p01.y + (p11.y - p01.y) * s;
      return { x: tx + (bx - tx) * t, y: ty + (by - ty) * t };
    };
  }
  function pointInQuad(pts, p) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = pts[i], b = pts[(i + 1) % 4];
      const cr = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      if (Math.abs(cr) < 1e-6) continue;
      const sg = cr > 0 ? 1 : -1;
      if (!sign) sign = sg; else if (sg !== sign) return false;
    }
    return true;
  }
  // bbox del contenido de la capa (para ajustar el marco como ibis)
  function contentBoundsOf(canvas) {
    const w = canvas.width, h = canvas.height;
    let d; try { d = canvas.getContext('2d').getImageData(0, 0, w, h).data; } catch (e) { return null; }
    let minX = w, minY = h, maxX = -1, maxY = -1;
    const step = Math.max(1, Math.round(Math.max(w, h) / 512));
    for (let y = 0; y < h; y += step) { const row = y * w; for (let x = 0; x < w; x += step) { if (d[(row + x) * 4 + 3] > 6) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } } }
    if (maxX < 0) return null;
    const x = Math.max(0, minX - 2), y = Math.max(0, minY - 2);
    return { x, y, w: Math.min(w, maxX + 3) - x, h: Math.min(h, maxY + 3) - y };
  }
  function targetLayers() {
    const doc = K.state.doc; if (!doc) return [];
    if (st.target === 'canvas') return doc.layers.filter((l) => l.visible !== false && l.type !== 'adjust' && l.type !== 'folder').map((l) => l);
    const a = K.activeLayer && K.activeLayer();
    return a ? [a] : [];
  }
  function takeSnapshots() {
    const layers = targetLayers();
    if (!layers.length) { K.showToast('No hay capas visibles'); return false; }
    const snaps = layers.map((layer) => ({ layer, snap: K.copyCanvas(layer.canvas), bounds: contentBoundsOf(layer.canvas) }));
    const valid = snaps.filter((s) => s.bounds);
    if (!valid.length) { K.showToast('La capa está vacía'); return false; }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    valid.forEach((s) => { const b = s.bounds; minX = Math.min(minX, b.x); minY = Math.min(minY, b.y); maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h); });
    const base = { x: Math.floor(minX), y: Math.floor(minY), w: Math.max(1, Math.ceil(maxX - minX)), h: Math.max(1, Math.ceil(maxY - minY)) };
    // recorte del contenido por capa (coordenadas relativas al marco base)
    snaps.forEach((s) => {
      const c = K.createCanvas(base.w, base.h);
      c.getContext('2d').drawImage(s.snap, base.x, base.y, base.w, base.h, 0, 0, base.w, base.h);
      s.src = c;
    });
    st.snapshots = snaps; st.base = base;
    return true;
  }
  function restoreSnapshots() {
    st.snapshots.forEach((s) => {
      const c = s.layer.canvas, ctx = s.layer.ctx;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(s.snap, 0, 0); ctx.restore();
    });
    try { K.renderComposite(); } catch (e) {}
  }

  function activateTool() {
    if (st.active) return;
    const doc = K.state.doc; if (!doc) return;
    if (!doc.layers.some((l) => l.visible !== false)) { K.showToast('No hay capas visibles'); return; }
    const cur = K.activeLayer && K.activeLayer();
    if (st.target === 'layer') {
      if (!cur) return;
      if (!cur.visible) { K.showToast('La capa activa está oculta.'); return; }
      if (cur.locked) { K.showToast('La capa está bloqueada'); return; }
    }
    st.active = true; st.dirty = false; st.drag = null; st.collapsed = false;
    st.docW = doc.width; st.docH = doc.height;
    st.mode = 'move'; st.tx = 0; st.ty = 0; st.angle = 0; st.scale = 1; st.repeat = false;
    const ok = takeSnapshots();
    if (!ok) { st.active = false; st.snapshots = []; return; }
    resetParams();
    resetTransformHistory();
    const sheet = $('transformSheet'); if (sheet) sheet.classList.remove('hidden');
    const w = K.el.workspace || document.getElementById('workspace'); if (w) { w.classList.add('transform-mode'); w.classList.remove('special-mode'); }
    const order = $('transformMeshOrder'); if (order) order.max = String(Math.max(1, st.snapshots.length));
    syncPanel();
    try { if (K.setToolPaletteOpen) K.setToolPaletteOpen(false); } catch (e) {}
    refreshOverlay();
    try { K.showToast('Arrastra el dedo para moverlo.'); } catch (e) {}
    void cur;
  }

  function applyTool() {
    if (!st.active) return;
    render({ hq: true });
    const doc = K.state.doc;
    st.snapshots.forEach((s) => { try { K.pushPixelHistory(s.layer, s.snap, 0, 0, doc.width, doc.height); } catch (e) {} });
    st.dirty = true;
    try { K.updateLayerThumbnails && K.updateLayerThumbnails(); } catch (e) {}
    try { K.renderComposite(); K.markDirty && K.markDirty(); } catch (e) {}
    K.showToast('Transformación aplicada');
    finishAndExit();
  }
  function cancelTool() {
    if (!st.active) return;
    restoreSnapshots();
    K.showToast('Transformación cancelada');
    finishAndExit();
  }
  function finishAndExit() {
    const shouldSwitch = K.state.tool === 'transform';
    st.active = false; st.drag = null; st.snapshots = [];
    cleanupZoom();
    hidePanel();
    if (shouldSwitch) { try { K.setTool('brush'); } catch (e) {} }
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  function scheduleRender() {
    if (st.raf) return;
    st.raf = requestAnimationFrame(() => { st.raf = 0; render({ hq: false }); refreshOverlay(); });
  }
  function refreshOverlay() { try { K.renderOverlay(); U.drawAux(); } catch (e) {} }

  function smoothingFor(ctx, hq) {
    const interp = st.mode === 'perspective' ? (st.perspInterp ? 'smooth' : 'nearest') : st.interpolation;
    if (interp === 'nearest') { ctx.imageSmoothingEnabled = false; }
    else { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = interp === 'smooth' ? 'high' : (hq ? 'high' : 'medium'); }
  }

  // --- Mover / Escalar ---
  function renderMove(ctx, hq) {
    const c = centerOf();
    const repeat = st.repeat;
    st.snapshots.forEach((s) => {
      const src = s.src, b = st.base;
      ctx.save();
      if (st.hiddenContent) { ctx.restore(); return; }
      const sxm = st.scale * (st.scaleX == null ? 1 : st.scaleX) * (st.flipH ? -1 : 1);
      const sym = st.scale * (st.scaleY == null ? 1 : st.scaleY) * (st.flipV ? -1 : 1);
      ctx.translate(c.x + st.tx, c.y + st.ty);
      ctx.rotate(st.angle * Math.PI / 180);
      ctx.scale(sxm, sym);
      ctx.translate(-c.x, -c.y);
      const tiles = repeat ? [-1, 0, 1] : [0];
      for (const ox of tiles) for (const oy of tiles) {
        if (ox === 0 && oy === 0) ctx.drawImage(src, b.x, b.y);
        else ctx.drawImage(src, b.x + ox * b.w, b.y + oy * b.h);
      }
      ctx.restore();
    });
    void hq;
  }
  function moveMapPoint(p) {
    const c = centerOf(); const a = st.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const px = (p.x - c.x) * st.scale * (st.scaleX == null ? 1 : st.scaleX) * (st.flipH ? -1 : 1);
    const py = (p.y - c.y) * st.scale * (st.scaleY == null ? 1 : st.scaleY) * (st.flipV ? -1 : 1);
    return { x: c.x + st.tx + px * ca - py * sa, y: c.y + st.ty + px * sa + py * ca };
  }
  function framePoints() {
    const b = st.base;
    return [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }].map(moveMapPoint);
  }
  function rotationHandle() {
    const pts = framePoints();
    const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
    const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y, len = Math.hypot(dx, dy) || 1;
    const nx = dy / len, ny = -dx / len; const off = cssToDoc(44);
    return { x: mx + nx * off, y: my + ny * off, baseX: mx, baseY: my };
  }

  // --- Perspectiva (parche de Coons con 8 puntos) ---
  function bez(a, c, b, t) { const mt = 1 - t; return { x: mt * mt * a.x + 2 * mt * t * c.x + t * t * b.x, y: mt * mt * a.y + 2 * mt * t * c.y + t * t * b.y }; }
  function perspMap() {
    const P = st.persp; const k = st.perspOn ? clamp(st.perspInt / 100, 0, 1) : 0;
    const [TL, TR, BR, BL, MT, MR, MB, ML] = P;
    const ctrl = (A, M, B) => ({ x: (A.x + B.x) / 2 + (2 * M.x - A.x - B.x) * 0.5 * k, y: (A.y + B.y) / 2 + (2 * M.y - A.y - B.y) * 0.5 * k });
    const cT = ctrl(TL, MT, TR), cR = ctrl(TR, MR, BR), cB = ctrl(BL, MB, BR), cL = ctrl(TL, ML, BL);
    return (u, v) => {
      const top = bez(TL, cT, TR, u), bot = bez(BL, cB, BR, u), left = bez(TL, cL, BL, v), right = bez(TR, cR, BR, v);
      const x = (1 - v) * top.x + v * bot.x + (1 - u) * left.x + u * right.x - ((1 - u) * (1 - v) * TL.x + u * (1 - v) * TR.x + (1 - u) * v * BL.x + u * v * BR.x);
      const y = (1 - v) * top.y + v * bot.y + (1 - u) * left.y + u * right.y - ((1 - u) * (1 - v) * TL.y + u * (1 - v) * TR.y + (1 - u) * v * BL.y + u * v * BR.y);
      return { x, y };
    };
  }

  // --- Malla ---
  function meshMap() {
    const m = st.mesh; const soft = clamp(st.meshSoft / 100, 0, 1);
    const ease = (t) => { const s = t * t * (3 - 2 * t); return t + (s - t) * soft; };
    return (u, v) => {
      const cols = m.cols, rows = m.rows;
      let cx = clamp(u * cols, 0, cols - 1e-6), cy = clamp(v * rows, 0, rows - 1e-6);
      const ix = Math.floor(cx), iy = Math.floor(cy);
      const s = ease(cx - ix), t = ease(cy - iy);
      const p00 = m.pts[iy][ix], p10 = m.pts[iy][ix + 1], p01 = m.pts[iy + 1][ix], p11 = m.pts[iy + 1][ix + 1];
      const topX = p00.x + (p10.x - p00.x) * s, topY = p00.y + (p10.y - p00.y) * s;
      const botX = p01.x + (p11.x - p01.x) * s, botY = p01.y + (p11.y - p01.y) * s;
      return { x: topX + (botX - topX) * t, y: topY + (botY - topY) * t };
    };
  }
  function warpMapBounds(mapFn) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) { const p = mapFn(i / 6, j / 6); if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  }
  function renderWarped(ctx, src, mapFn, N) {
    const sw = src.width, sh = src.height;
    const grid = [];
    for (let j = 0; j <= N; j++) { const row = []; for (let i = 0; i <= N; i++) { const u = i / N, v = j / N; row.push({ sx: u * sw, sy: v * sh, d: mapFn(u, v) }); } grid.push(row); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
      drawTriangle(ctx, src, { x: a.sx, y: a.sy }, { x: b.sx, y: b.sy }, { x: c.sx, y: c.sy }, a.d, b.d, c.d);
      drawTriangle(ctx, src, { x: b.sx, y: b.sy }, { x: d.sx, y: d.sy }, { x: c.sx, y: c.sy }, b.d, d.d, c.d);
    }
    void sw; void sh;
  }
  function drawTriangle(ctx, img, s0, s1, s2, d0, d1, d2) {
    const x0 = s0.x, y0 = s0.y, x1 = s1.x, y1 = s1.y, x2 = s2.x, y2 = s2.y;
    const den = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(den) < 1e-6) return;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(d0.x, d0.y); ctx.lineTo(d1.x, d1.y); ctx.lineTo(d2.x, d2.y); ctx.closePath(); ctx.clip();
    const m11 = ((d1.x - d0.x) * (y2 - y0) - (d2.x - d0.x) * (y1 - y0)) / den;
    const m12 = ((d2.x - d0.x) * (x1 - x0) - (d1.x - d0.x) * (x2 - x0)) / den;
    const m21 = ((d1.y - d0.y) * (y2 - y0) - (d2.y - d0.y) * (y1 - y0)) / den;
    const m22 = ((d2.y - d0.y) * (x1 - x0) - (d1.y - d0.y) * (x2 - x0)) / den;
    const dx = d0.x - m11 * x0 - m12 * y0, dy = d0.y - m21 * x0 - m22 * y0;
    ctx.transform(m11, m21, m12, m22, dx, dy);
    // Optimización: dibujar solo el rectángulo fuente que rodea el triángulo
    // (antes se dibujaba la imagen completa en cada triángulo, N× más lento).
    const sx0 = Math.floor(Math.min(x0, x1, x2)), sy0 = Math.floor(Math.min(y0, y1, y2));
    const sx1 = Math.ceil(Math.max(x0, x1, x2)), sy1 = Math.ceil(Math.max(y0, y1, y2));
    const sw = Math.max(1, sx1 - sx0), sh = Math.max(1, sy1 - sy0);
    ctx.drawImage(img, sx0, sy0, sw, sh, sx0, sy0, sw, sh);
    ctx.restore();
  }
  // Pinta un warp con repetición (modos: off | inside | horizon | full)
  function renderWarpTiled(ctx, src, mapFn, N, opts) {
    const mode = opts.repeat, repX = Math.max(0.05, opts.repX), repY = Math.max(0.05, opts.repY);
    const phaseX = (opts.phaseX / 100) * repX, phaseY = (opts.phaseY / 100) * repY;
    if (mode === 'off') { renderWarped(ctx, src, mapFn, N); return; }
    const bb = warpMapBounds(mapFn);
    const tileW = Math.max(12, bb.w * repX), tileH = Math.max(12, bb.h * repY);
    const docW = st.docW, docH = st.docH;
    let clip = null;
    if (mode === 'inside') clip = { x: st.base.x, y: st.base.y, w: st.base.w, h: st.base.h };
    let x0 = bb.x, x1 = bb.x + bb.w, y0 = bb.y, y1 = bb.y + bb.h;
    if (mode === 'horizon') { x0 = Math.min(x0, -tileW); x1 = Math.max(x1, docW + tileW); }
    if (mode === 'full' || mode === 'inside') { const c = clip || { x: 0, y: 0, w: docW, h: docH }; x0 = Math.min(x0, c.x - tileW); x1 = Math.max(x1, c.x + c.w + tileW); y0 = Math.min(y0, c.y - tileH); y1 = Math.max(y1, c.y + c.h + tileH); }
    const maxTiles = 14;
    const k0 = Math.floor((x0 - bb.x) / tileW), k1 = Math.ceil((x1 - bb.x) / tileW);
    const j0 = mode === 'horizon' ? 0 : Math.floor((y0 - bb.y) / tileH), j1 = mode === 'horizon' ? 0 : Math.ceil((y1 - bb.y) / tileH);
    ctx.save();
    if (clip) { ctx.beginPath(); ctx.rect(clip.x, clip.y, clip.w, clip.h); ctx.clip(); }
    let count = 0;
    for (let j = j0; j <= j1 && count < maxTiles * maxTiles; j++) for (let k = k0; k <= k1 && count < maxTiles * maxTiles; k++) {
      if (j === 0 && k === 0) { renderWarped(ctx, src, mapFn, N); count++; continue; }
      const ox = k * tileW + phaseX * tileW, oy = j * tileH + phaseY * tileH;
      ctx.save(); ctx.translate(ox, oy); renderWarped(ctx, src, mapFn, N); ctx.restore(); count++;
    }
    ctx.restore();
  }

  function render(opts = {}) {
    if (!st.active) return;
    const doc = K.state.doc; if (!doc) return;
    const hq = !!opts.hq;
    const w = st.docW, h = st.docH;
    st.snapshots.forEach((s) => {
      const ctx = s.layer.ctx;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);
      smoothingFor(ctx, hq);
      if (st.mode === 'move') renderMove(ctx, hq);
      else if (st.mode === 'perspective') renderWarpTiled(ctx, s.src, perspMap(), hq ? 22 : 10, { repeat: st.perspRepeat, repX: st.perspRepX, repY: st.perspRepY, phaseX: st.perspPhaseX, phaseY: st.perspPhaseY });
      else if (st.mode === 'warp') { syncWarpToMesh(); renderWarped(ctx, s.src, warpMap(), hq ? 30 : 7); }
      else renderWarpTiled(ctx, s.src, meshMap(), hq ? 36 : 14, { repeat: st.meshRep ? 'full' : 'off', repX: st.meshRepX, repY: st.meshRepY, phaseX: st.meshPhaseX, phaseY: st.meshPhaseY });
      ctx.restore();
    });
    st.dirty = true;
    try { K.renderComposite(); } catch (e) {}
  }

  // -------------------------------------------------------------------------
  // Overlay: marco y tiradores
  // -------------------------------------------------------------------------
  function draw() {
    if (!st.active || !K.state.doc) return;
    const overlay = K.el.overlay; if (!overlay) return;
    if (!st.showFrame && st.mode === 'move') return;
    const ctx = overlay.getContext('2d');
    const unit = cssToDoc(1);
    const lw = Math.max(1.4, 2 * unit);
    const r = 8 * unit;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const drawHandle = (x, y, radius) => {
      const rr = radius || r;
      ctx.beginPath(); ctx.arc(x, y, rr + 2.5 * unit, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fillStyle = '#2f7df6'; ctx.fill();
    };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (st.mode === 'move') {
      // Controles estilo FlipaClip: marco rojo, esquinas circulares, tiradores de lado,
      // rotación arriba, mover en el centro
      const pts = framePoints();
      const accent = '#ff4b3e';
      const mids = [
        { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
        { x: (pts[1].x + pts[2].x) / 2, y: (pts[1].y + pts[2].y) / 2 },
        { x: (pts[2].x + pts[3].x) / 2, y: (pts[2].y + pts[3].y) / 2 },
        { x: (pts[3].x + pts[0].x) / 2, y: (pts[3].y + pts[0].y) / 2 }
      ];
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath();
      ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1.6, 2.2 * unit); ctx.stroke();
      const rh = rotationHandle();
      ctx.beginPath(); ctx.moveTo(rh.baseX, rh.baseY); ctx.lineTo(rh.x, rh.y); ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1.4, 1.9 * unit); ctx.stroke();
      ctx.beginPath(); ctx.arc(rh.x, rh.y, r * 1.2, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.2, 1.7 * unit); ctx.stroke();
      // tiradores de lado (rectángulos rojos)
      mids.forEach((m, i) => {
        const horiz = i === 0 || i === 2; const hw = (horiz ? 25 : 10) * unit, hh = (horiz ? 10 : 25) * unit;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(m.x - hw / 2, m.y - hh / 2, hw, hh, 2.5 * unit); else ctx.rect(m.x - hw / 2, m.y - hh / 2, hw, hh);
        ctx.fillStyle = accent; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, 1.5 * unit); ctx.stroke();
      });
      // esquinas circulares rojas
      pts.forEach((p) => {
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.92, 0, Math.PI * 2);
        ctx.fillStyle = accent; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.2, 1.7 * unit); ctx.stroke();
      });
      // centro: mover (círculo blanco con flechas)
      const c = moveMapPoint(centerOf());
      ctx.beginPath(); ctx.arc(c.x, c.y, r * 1.28, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1.2, 1.7 * unit); ctx.stroke();
      const a = r * 0.72, ah = r * 0.34; ctx.strokeStyle = '#2b2f35'; ctx.fillStyle = '#2b2f35'; ctx.lineWidth = Math.max(1.2, 1.7 * unit); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(c.x - a, c.y); ctx.lineTo(c.x + a, c.y); ctx.moveTo(c.x, c.y - a); ctx.lineTo(c.x, c.y + a); ctx.stroke();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
        const tipX = c.x + dx * a, tipY = c.y + dy * a, bx = c.x + dx * (a - ah), by = c.y + dy * (a - ah);
        ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(bx - dy * ah * 0.72, by + dx * ah * 0.72); ctx.lineTo(bx + dy * ah * 0.72, by - dx * ah * 0.72); ctx.closePath(); ctx.fill();
      });
    } else if (st.mode === 'perspective') {
      const P = st.persp;
      const corners = [P[0], P[1], P[2], P[3]];
      ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y); ctx.closePath();
      ctx.strokeStyle = '#2f8bf5'; ctx.lineWidth = lw; ctx.stroke();
      if (st.perspOn) {
        // curvas reales del parche
        const map = perspMap(); const N = 20;
        ctx.strokeStyle = 'rgba(47,139,245,.55)'; ctx.lineWidth = lw * 0.8; ctx.beginPath();
        for (let i = 0; i <= N; i++) { const p = map(i / N, 0); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke();
        ctx.beginPath(); for (let i = 0; i <= N; i++) { const p = map(i / N, 1); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke();
        ctx.beginPath(); for (let i = 0; i <= N; i++) { const p = map(0, i / N); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke();
        ctx.beginPath(); for (let i = 0; i <= N; i++) { const p = map(1, i / N); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke();
      }
      // 8 tiradores (esquinas + puntos medios) si Perspectiva está activo; si no, solo 4 esquinas
      if (st.perspOn) P.forEach((p, i) => drawHandle(p.x, p.y, i < 4 ? r * 1.08 : r));
      else corners.forEach((p) => drawHandle(p.x, p.y, r * 1.08));
    } else if (st.mode === 'mesh') {
      const m = st.mesh;
      ctx.strokeStyle = '#2f8bf5'; ctx.lineWidth = lw;
      for (let rr = 0; rr <= m.rows; rr++) { ctx.beginPath(); for (let c = 0; c <= m.cols; c++) { const p = m.pts[rr][c]; if (c === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke(); }
      for (let c = 0; c <= m.cols; c++) { ctx.beginPath(); for (let rr = 0; rr <= m.rows; rr++) { const p = m.pts[rr][c]; if (rr === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke(); }
      const node = st.drag && st.drag.type === 'mesh' && st.drag.node;
      for (let rr = 0; rr <= m.rows; rr++) for (let c = 0; c <= m.cols; c++) {
        const rad = node && node.r === rr && node.c === c ? r * 1.25 : r * 0.92;
        drawHandle(m.pts[rr][c].x, m.pts[rr][c].y, rad);
      }
    } else {
      // Warp estilo Geometry Dash: 8 cuadros perimetrales + 2 rectángulos de skew,
      // círculo de rotación y candado. Sin círculo/pivote central.
      if (!st.warpPts) resetWarp();
      const P = st.warpPts; const H = warpHandles(P); const u = unit;
      const edges = warpEdges(); const hl = warpHighlightEdges();
      const active = st.warpActive; const activeKey = active && active.key;
      const hasHighlight = hl.size > 0 || !!activeKey;
      // Esquinas resaltadas al usar un rectángulo o una manija
      const focusCorners = new Set();
      const focusMid = new Set();
      if (activeKey === 'toprect') { focusCorners.add('tl'); focusCorners.add('tr'); focusMid.add('tm'); }
      else if (activeKey === 'rightrect') { focusCorners.add('tr'); focusCorners.add('br'); focusMid.add('rm'); }
      else if (activeKey && ['tl', 'tr', 'br', 'bl'].includes(activeKey)) focusCorners.add(activeKey);
      else if (activeKey && ['tm', 'rm', 'bm', 'lm'].includes(activeKey)) focusMid.add(activeKey);
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // Malla perimetral tenue que muestra el trapecio/paralelogramo en tiempo real
      ctx.strokeStyle = hasHighlight ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.24)';
      ctx.lineWidth = Math.max(1, 1.1 * u);
      ctx.beginPath();
      ctx.moveTo(P[0][1].x, P[0][1].y); ctx.lineTo(P[2][1].x, P[2][1].y);
      ctx.moveTo(P[1][0].x, P[1][0].y); ctx.lineTo(P[1][2].x, P[1][2].y);
      ctx.stroke();
      // Bordes: contraste alto; el borde activo en acento y el resto atenuado
      edges.forEach((ed, i) => {
        const on = hl.has(i); const dim = hasHighlight && !on;
        ctx.beginPath(); ctx.moveTo(ed.a.x, ed.a.y); ctx.lineTo(ed.b.x, ed.b.y);
        ctx.strokeStyle = dim ? 'rgba(0,0,0,.22)' : 'rgba(0,0,0,.58)';
        ctx.lineWidth = Math.max(2.6, 3.2 * u); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ed.a.x, ed.a.y); ctx.lineTo(ed.b.x, ed.b.y);
        ctx.strokeStyle = on ? '#1e88e5' : (dim ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.94)');
        ctx.lineWidth = on ? Math.max(2.2, 2.6 * u) : Math.max(1.3, 1.6 * u); ctx.stroke();
      });
      const rr = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
      // 8 cuadros perimetrales (4 esquinas + 4 puntos medios), sin pivote central
      H.list.forEach((h) => {
        const isAct = activeKey === h.key;
        const isFocus = focusCorners.has(h.key) || focusMid.has(h.key);
        const isOn = isAct || isFocus || (h.edges || []).some((e) => hl.has(e));
        const isDim = hasHighlight && !isOn;
        const hs = (h.corner ? 11 : 10.5) * u; const x = h.p.x, y = h.p.y;
        if (isAct) { rr(x - hs - 3.4 * u, y - hs - 3.4 * u, (hs + 3.4 * u) * 2, (hs + 3.4 * u) * 2, 4 * u); ctx.fillStyle = 'rgba(30,136,229,.26)'; ctx.fill(); }
        rr(x - hs - 1.4 * u, y - hs - 1.4 * u, (hs + 1.4 * u) * 2, (hs + 1.4 * u) * 2, 2.4 * u); ctx.fillStyle = 'rgba(4,8,14,.6)'; ctx.fill();
        rr(x - hs, y - hs, hs * 2, hs * 2, 1.6 * u);
        ctx.fillStyle = isAct ? 'rgba(30,136,229,.88)' : (isDim ? 'rgba(20,30,46,.34)' : 'rgba(24,36,56,.66)'); ctx.fill();
        ctx.strokeStyle = isAct || isOn ? '#ffffff' : (isDim ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.95)');
        if (isAct) ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.3, 1.8 * u); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, hs * 0.4, 0, Math.PI * 2); ctx.strokeStyle = isOn ? '#ffffff' : (isDim ? 'rgba(255,255,255,.42)' : 'rgba(255,255,255,.9)'); ctx.lineWidth = Math.max(1, 1.25 * u); ctx.stroke();
        if (h.corner) { ctx.beginPath(); ctx.arc(x, y, hs * 0.14, 0, Math.PI * 2); ctx.fillStyle = isOn ? '#ffffff' : (isDim ? 'rgba(255,255,255,.42)' : '#ffffff'); ctx.fill(); }
      });
      // Rectángulos de skew (mueven el lado uniformemente como paralelogramo)
      const drawRectHandle = (rc, key) => {
        const isAct = activeKey === key; const isOn = isAct || hasHighlight && hl.size > 0 && ((key === 'toprect' && hl.has(0)) || (key === 'rightrect' && hl.has(1)));
        const isDim = hasHighlight && !isOn;
        const x = rc.cx - rc.w / 2, y = rc.cy - rc.h / 2;
        rr(x - 1.3 * u, y - 1.3 * u, rc.w + 2.6 * u, rc.h + 2.6 * u, 3 * u); ctx.fillStyle = 'rgba(4,8,14,.58)'; ctx.fill();
        rr(x, y, rc.w, rc.h, Math.min(rc.w, rc.h) * 0.25); ctx.fillStyle = isAct ? 'rgba(30,136,229,.9)' : (isDim ? 'rgba(20,30,46,.34)' : 'rgba(24,36,56,.68)'); ctx.fill();
        ctx.strokeStyle = isOn ? '#ffffff' : (isDim ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.95)'); ctx.lineWidth = Math.max(1.3, 1.8 * u); ctx.stroke();
        ctx.beginPath(); ctx.arc(rc.cx, rc.cy, Math.min(rc.w, rc.h) * 0.28, 0, Math.PI * 2); ctx.strokeStyle = isOn ? '#ffffff' : (isDim ? 'rgba(255,255,255,.42)' : 'rgba(255,255,255,.9)'); ctx.lineWidth = Math.max(1, 1.25 * u); ctx.stroke();
      };
      drawRectHandle(H.topRect, 'toprect'); drawRectHandle(H.rightRect, 'rightrect');
      // Círculo de rotación exterior
      const rotOn = activeKey === 'rotate'; const rotDim = hasHighlight && !rotOn && !(activeKey && ['tl','tr','br','bl','tm','rm','bm','lm','toprect','rightrect'].includes(activeKey) && false);
      ctx.beginPath(); ctx.arc(H.rotate.x, H.rotate.y, H.rotate.r + 1.5 * u, 0, Math.PI * 2); ctx.fillStyle = 'rgba(4,8,14,.55)'; ctx.fill();
      ctx.beginPath(); ctx.arc(H.rotate.x, H.rotate.y, H.rotate.r, 0, Math.PI * 2); ctx.fillStyle = rotOn ? 'rgba(30,136,229,.9)' : 'rgba(24,36,56,.68)'; ctx.fill();
      ctx.strokeStyle = rotOn ? '#ffffff' : 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(1.3, 1.8 * u); ctx.stroke();
      ctx.beginPath(); ctx.arc(H.rotate.x, H.rotate.y, H.rotate.r * 0.36, 0, Math.PI * 2); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, 1.25 * u); ctx.stroke();
      // Candado (anclar base)
      const lockOn = !!st.warpBaseLock;
      ctx.beginPath(); ctx.arc(H.lock.x, H.lock.y, H.lock.r + 1.5 * u, 0, Math.PI * 2); ctx.fillStyle = 'rgba(4,8,14,.55)'; ctx.fill();
      ctx.beginPath(); ctx.arc(H.lock.x, H.lock.y, H.lock.r, 0, Math.PI * 2); ctx.fillStyle = lockOn ? 'rgba(30,136,229,.9)' : 'rgba(24,36,56,.68)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(1.3, 1.8 * u); ctx.stroke();
      const lx = H.lock.x, ly = H.lock.y, lu = H.u;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, 1.8 * lu); ctx.beginPath();
      if (lockOn) ctx.arc(lx, ly - 2 * lu, 3.4 * lu, Math.PI, 0);
      else ctx.arc(lx + 2.4 * lu, ly - 2 * lu, 3.2 * lu, Math.PI * 1.02, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#ffffff'; rr(lx - 5 * lu, ly - 1.4 * lu, 10 * lu, 8 * lu, 1.4 * lu); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Interacción
  // -------------------------------------------------------------------------
  function active() { return st.active && K.state.tool === 'transform' && !!K.state.doc; }

  function onDown(e) {
    if (!active()) return false;
    if (e.pointerType === 'mouse' && e.button !== 0) return false;
    const pt = ptFromEvent(e);
    const r = cssToDoc(12);
    const near = (p, rad) => Math.hypot(pt.x - p.x, pt.y - p.y) <= rad;
    st.drag = null;
    if (st.mode === 'move') {
      const pts = framePoints(); const rh = rotationHandle();
      const mids = [
        { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
        { x: (pts[1].x + pts[2].x) / 2, y: (pts[1].y + pts[2].y) / 2 },
        { x: (pts[2].x + pts[3].x) / 2, y: (pts[2].y + pts[3].y) / 2 },
        { x: (pts[3].x + pts[0].x) / 2, y: (pts[3].y + pts[0].y) / 2 }
      ];
      const c = centerOf(); const cX = c.x + st.tx, cY = c.y + st.ty;
      const localOf = (p) => { const a = st.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); const dx = p.x - cX, dy = p.y - cY; return { x: dx * ca + dy * sa, y: -dx * sa + dy * ca }; };
      let edge = -1; mids.forEach((m, i) => { if (edge < 0 && near(m, cssToDoc(14))) edge = i; });
      const inQuad = pointInQuad(pts, pt);
      // En objetos muy delgados (p. ej. un trazo horizontal) los tiradores de lado
      // tapan todo el interior: dentro del marco se prioriza mover sobre escalar.
      const thinPerp = edge >= 0 && (((edge === 0 || edge === 2) ? st.base.h : st.base.w) * pxPerDoc() < 64);
      if (near(rh, cssToDoc(24))) {
        st.drag = { type: 'rotate', pointerId: e.pointerId, center: { x: cX, y: cY }, startAng: Math.atan2(pt.y - cY, pt.x - cX), baseAngle: st.angle };
      } else if (edge >= 0 && !(inQuad && thinPerp)) {
        const lc = localOf(pt);
        st.drag = { type: 'scale-edge', pointerId: e.pointerId, edge, center: { x: cX, y: cY }, startLocal: (edge === 1 || edge === 3) ? lc.x : lc.y, baseScaleX: st.scaleX == null ? 1 : st.scaleX, baseScaleY: st.scaleY == null ? 1 : st.scaleY };
      } else {
        let corner = -1; pts.forEach((p, i) => { if (corner < 0 && near(p, cssToDoc(19))) corner = i; });
        if (corner >= 0) {
          st.drag = { type: 'scale', pointerId: e.pointerId, corner, center: { x: cX, y: cY }, startDist: Math.max(4, Math.hypot(pt.x - cX, pt.y - cY)), baseScale: st.scale };
        } else if (inQuad) {
          st.drag = { type: 'move', pointerId: e.pointerId, start: pt, baseTx: st.tx, baseTy: st.ty };
        }
      }
    } else if (st.mode === 'perspective') {
      const P = st.persp; const count = st.perspOn ? 8 : 4; let hitIdx = -1;
      for (let i = 0; i < count && hitIdx < 0; i++) if (near(P[i], cssToDoc(18))) hitIdx = i;
      if (hitIdx >= 0) st.drag = { type: 'persp', pointerId: e.pointerId, index: hitIdx };
      else if (pointInQuad([P[0], P[1], P[2], P[3]], pt)) st.drag = { type: 'persp-all', pointerId: e.pointerId, start: pt, base: P.map((p) => ({ ...p })) };
    } else if (st.mode === 'mesh') {
      let node = null;
      for (let rr = 0; rr <= st.mesh.rows && !node; rr++) for (let c = 0; c <= st.mesh.cols && !node; c++) if (near(st.mesh.pts[rr][c], cssToDoc(18))) node = { r: rr, c };
      if (node) st.drag = { type: 'mesh', pointerId: e.pointerId, node };
      else {
        const mp = st.mesh.pts, rr = st.mesh.rows, cc = st.mesh.cols;
        if (pointInQuad([mp[0][0], mp[0][cc], mp[rr][cc], mp[rr][0]], pt)) {
          st.drag = { type: 'mesh-all', pointerId: e.pointerId, start: pt, base: st.mesh.pts.map((row) => row.map((p) => ({ ...p }))) };
        }
      }
    } else {
      if (!st.warpPts) resetWarp();
      const H = warpHandles(); const P = st.warpPts; const u = cssToDoc(1);
      const nearP = (x, y, rad) => Math.hypot(pt.x - x, pt.y - y) <= rad;
      const inRect = (rc, pad) => Math.abs(pt.x - rc.cx) <= rc.w / 2 + pad && Math.abs(pt.y - rc.cy) <= rc.h / 2 + pad;
      if (nearP(H.lock.x, H.lock.y, H.lock.r + 10 * u)) {
        st.warpBaseLock = !st.warpBaseLock; syncPanel(); refreshOverlay(); return true;
      } else if (nearP(H.rotate.x, H.rotate.y, H.rotate.r + 10 * u)) {
        st.warpActive = { key: 'rotate' }; st.warpActiveEdge = null;
        const c = warpCenter();
        st.drag = { type: 'warp-rotate', pointerId: e.pointerId, center: c, startAng: Math.atan2(pt.y - c.y, pt.x - c.x), base: warpCorners().map((p) => ({ ...p })) };
      } else if (inRect(H.topRect, 7 * u)) {
        st.warpActive = { key: 'toprect' }; st.warpActiveEdge = 0;
        st.drag = { type: 'warp-rect', axis: 'top', pointerId: e.pointerId, start: pt, base: warpCorners().map((p) => ({ ...p })) };
      } else if (inRect(H.rightRect, 7 * u)) {
        st.warpActive = { key: 'rightrect' }; st.warpActiveEdge = 1;
        st.drag = { type: 'warp-rect', axis: 'right', pointerId: e.pointerId, start: pt, base: warpCorners().map((p) => ({ ...p })) };
      } else {
        let hit = null;
        for (const h of H.list) { if (nearP(h.p.x, h.p.y, 24 * u)) { hit = h; break; } }
        if (hit) {
          st.warpActive = { key: hit.key, r: hit.r, c: hit.c, corner: hit.corner, edge: hit.edge == null ? null : hit.edge };
          st.warpActiveEdge = hit.corner ? null : hit.edge;
          const base = warpCorners().map((p) => ({ ...p }));
          if (hit.corner) st.drag = { type: 'warp-corner', corner: ['tl', 'tr', 'br', 'bl'].indexOf(hit.key), pointerId: e.pointerId, start: pt, base };
          else st.drag = { type: 'warp-edge', edge: hit.edge, pointerId: e.pointerId, start: pt, base };
        } else if (pointInQuad([P[0][0], P[0][2], P[2][2], P[2][0]], pt)) {
          st.warpActive = null; st.warpActiveEdge = null;
          st.drag = { type: 'warp-all', pointerId: e.pointerId, start: pt, base: warpCorners().map((p) => ({ ...p })) };
        }
      }
    }
    if (st.drag) { refreshOverlay(); return true; }
    return false;
  }

  function onMove(e) {
    if (!st.drag || e.pointerId !== st.drag.pointerId) return false;
    const pt = ptFromEvent(e);
    const d = st.drag;
    if (d.type === 'move') {
      const cur = currentMoveParams(); const range = moveTranslationRange(cur);
      if (range.fits) {
        st.tx = clamp(d.baseTx + (pt.x - d.start.x), range.minTx, range.maxTx);
        st.ty = clamp(d.baseTy + (pt.y - d.start.y), range.minTy, range.maxTy);
      }
    }
    else if (d.type === 'rotate') {
      const ang = Math.atan2(pt.y - d.center.y, pt.x - d.center.x); const cand = normalizeAngle(d.baseAngle + (ang - d.startAng) * 180 / Math.PI);
      if (moveStateValid({ ...currentMoveParams(), angle: cand })) st.angle = cand;
    }
    else if (d.type === 'scale') {
      const dist = Math.max(4, Math.hypot(pt.x - d.center.x, pt.y - d.center.y)); const cand = clamp(d.baseScale * (dist / d.startDist), 0.1, 4);
      if (moveStateValid({ ...currentMoveParams(), scale: cand })) st.scale = cand;
    }
    else if (d.type === 'scale-edge') {
      const a = st.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); const dx = pt.x - d.center.x, dy = pt.y - d.center.y;
      const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca; const cur = (d.edge === 1 || d.edge === 3) ? lx : ly;
      const ratio = Math.abs(d.startLocal) > 1e-3 ? cur / d.startLocal : 1;
      const r = clamp(ratio, 0.1, 5);
      const cand = { ...currentMoveParams() };
      if (d.edge === 1 || d.edge === 3) cand.scaleX = clamp(d.baseScaleX * r, 0.1, 5); else cand.scaleY = clamp(d.baseScaleY * r, 0.1, 5);
      if (moveStateValid(cand)) { st.scaleX = cand.scaleX; st.scaleY = cand.scaleY; }
    }
    else if (d.type === 'persp') {
      const np = { x: clamp(pt.x, 0, st.docW), y: clamp(pt.y, 0, st.docH) };
      const next = st.persp.map((p) => ({ ...p })); next[d.index] = np;
      if (perspValid(next)) st.persp = next;
    }
    else if (d.type === 'persp-all') {
      const dx = pt.x - d.start.x, dy = pt.y - d.start.y;
      const next = d.base.map((p) => ({ x: p.x + dx, y: p.y + dy }));
      if (perspValid(next)) st.persp = next;
    }
    else if (d.type === 'mesh') {
      const np = { x: clamp(pt.x, 0, st.docW), y: clamp(pt.y, 0, st.docH) };
      const next = { cols: st.mesh.cols, rows: st.mesh.rows, pts: st.mesh.pts.map((row) => row.map((p) => ({ ...p }))) };
      next.pts[d.node.r][d.node.c] = np;
      if (meshValid(next)) st.mesh.pts = next.pts;
    }
    else if (d.type === 'mesh-all') {
      const dx = pt.x - d.start.x, dy = pt.y - d.start.y;
      const next = { cols: st.mesh.cols, rows: st.mesh.rows, pts: d.base.map((row) => row.map((p) => ({ x: p.x + dx, y: p.y + dy }))) };
      if (meshValid(next)) st.mesh.pts = next.pts;
    }
    else if (d.type === 'warp-corner') {
      const b = st.base; const cl = d.base.map((p) => ({ ...p })); const dx = pt.x - d.start.x, dy = pt.y - d.start.y; const c = cl[d.corner];
      // El tirador no puede salir del lienzo; si la nueva posición pliega o cruza
      // el cuadrilátero se conserva la última posición válida (sin deformar).
      const want = warpClampPoint({ x: d.base[d.corner].x + dx, y: d.base[d.corner].y + dy });
      c.x = want.x; c.y = want.y;
      if (st.warpBaseLock && d.corner >= 2 && Math.abs(d.base[d.corner].y - (b.y + b.h)) < 1.5) c.y = b.y + b.h;
      c.x = clamp(c.x, 0, st.docW); c.y = clamp(c.y, 0, st.docH);
      if (setWarpCornersSafe(cl)) syncWarpSlidersFromPts();
    }
    else if (d.type === 'warp-edge') {
      const b = st.base; const cl = d.base.map((p) => ({ ...p })); const dx = pt.x - d.start.x, dy = pt.y - d.start.y;
      const move = (i, mx, my) => { const q = warpClampPoint({ x: d.base[i].x + mx, y: d.base[i].y + my }); cl[i].x = q.x; cl[i].y = q.y; };
      if (d.edge === 0) { move(0, dx, dy); move(1, dx, dy); }
      else if (d.edge === 2) {
        const nearBase = st.warpBaseLock && Math.abs(d.base[2].y - (b.y + b.h)) < 1.5 && Math.abs(d.base[3].y - (b.y + b.h)) < 1.5;
        move(2, dx, dy); move(3, dx, dy); if (nearBase) { cl[2].y = b.y + b.h; cl[3].y = b.y + b.h; }
      }
      else if (d.edge === 1) { move(1, dx, dy); move(2, dx, dy); if (st.warpBaseLock && Math.abs(d.base[2].y - (b.y + b.h)) < 1.5) cl[2].y = b.y + b.h; }
      else if (d.edge === 3) { move(0, dx, dy); move(3, dx, dy); if (st.warpBaseLock && Math.abs(d.base[3].y - (b.y + b.h)) < 1.5) cl[3].y = b.y + b.h; }
      if (setWarpCornersSafe(cl)) syncWarpSlidersFromPts();
    }
    else if (d.type === 'warp-rect') {
      const cl = d.base.map((p) => ({ ...p })); const dx = pt.x - d.start.x, dy = pt.y - d.start.y;
      const move = (i, mx, my) => { const q = warpClampPoint({ x: d.base[i].x + mx, y: d.base[i].y + my }); cl[i].x = q.x; cl[i].y = q.y; };
      // El rectángulo mueve su lado de forma uniforme (paralelogramo / skew)
      if (d.axis === 'top') { move(0, dx, dy); move(1, dx, dy); }
      else { move(1, dx, dy); move(2, dx, dy); }
      if (setWarpCornersSafe(cl)) syncWarpSlidersFromPts();
    }
    else if (d.type === 'warp-rotate') {
      const ang = Math.atan2(pt.y - d.center.y, pt.x - d.center.x); const da = ang - d.startAng;
      const ca = Math.cos(da), sa = Math.sin(da);
      const cl = d.base.map((p) => { const x = p.x - d.center.x, y = p.y - d.center.y; return { x: d.center.x + x * ca - y * sa, y: d.center.y + x * sa + y * ca }; });
      // Giro rígido: si algún vértice saldría del lienzo se rechaza el paso (no se deforma)
      if (setWarpCornersSafe(cl)) syncWarpSlidersFromPts();
    }
    else if (d.type === 'warp-all') {
      const b = st.base; const cl = d.base.map((p) => ({ ...p })); const dx = pt.x - d.start.x, dy = pt.y - d.start.y;
      const nearBase = st.warpBaseLock && Math.abs(d.base[2].y - (b.y + b.h)) < 1.5 && Math.abs(d.base[3].y - (b.y + b.h)) < 1.5;
      for (const p of cl) { p.x += dx; p.y += dy; }
      if (nearBase) { cl[2].y = b.y + b.h; cl[3].y = b.y + b.h; }
      // Traslado rígido: no se recorta ni deforma; si sale del lienzo se ignora el paso
      if (setWarpCornersSafe(cl)) syncWarpSlidersFromPts();
    }
    syncPanel();
    scheduleRender();
    return true;
  }

  function onUp(e) {
    if (!st.drag || e.pointerId !== st.drag.pointerId) return false;
    st.drag = null; st.warpActive = null; st.warpActiveEdge = null;
    render({ hq: true }); refreshOverlay();
    commitTransformHistory();
    try { view()?.releasePointerCapture(e.pointerId); } catch (err) {}
    return true;
  }
  function onCancel(e) {
    if (!st.drag || e.pointerId !== st.drag.pointerId) return false;
    st.drag = null; st.warpActive = null; st.warpActiveEdge = null; render({ hq: true }); refreshOverlay();
    commitTransformHistory();
    try { view()?.releasePointerCapture(e.pointerId); } catch (err) {}
    return true;
  }

  function init() { buildUI(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);

  window.KreaTransform = {
    active, onDown, onMove, onUp, onCancel, draw, warpUndo, warpRedo, get state() { return st; },
    _debug: () => ({ active: st.active, mode: st.mode, collapsed: st.collapsed, tx: st.tx, ty: st.ty, angle: st.angle, scale: st.scale, target: st.target, snaps: st.snapshots.length, base: st.base, perspOn: st.perspOn, perspRepeat: st.perspRepeat, meshCols: st.mesh && st.mesh.cols, meshRows: st.mesh && st.mesh.rows, warp: st.warpPts && st.warpPts.map((row) => row.map((p) => ({ x: p.x, y: p.y }))), warpBaseLock: st.warpBaseLock, warpTopW: st.warpTopW, warpBottomW: st.warpBottomW, warpLeftH: st.warpLeftH, warpRightH: st.warpRightH, warpActive: st.warpActive && st.warpActive.key, warpActiveEdge: st.warpActiveEdge, scaleX: st.scaleX, scaleY: st.scaleY, flipH: st.flipH, hiddenContent: st.hiddenContent, drag: st.drag && st.drag.type })
  };
})();
