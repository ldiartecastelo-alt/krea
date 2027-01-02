(() => {
  'use strict';
  const K = window.Krea;
  if (!K) return;
  const U = window.KreaUI;
  if (!U) { console.error('KreaUI no disponible'); return; }
  const $ = U.$;
  const sleep = U.sleep;
  const clamp = K.clamp;

  // =========================================================================
  // Construcción de diálogos adicionales
  // =========================================================================
  function buildIOUI() {
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="canvasDialog" class="dialog">
        <div class="dialog-head"><h2>Configuración de lienzo</h2>
          <button class="icon-btn dialog-close" type="button" data-close="canvasDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body">
          <div class="cfg-grid">
            <label class="field-block"><span>Ancho (px)</span><input id="cfgWidth" type="number" min="1" max="4096" value="1024"></label>
            <label class="field-block"><span>Alto (px)</span><input id="cfgHeight" type="number" min="1" max="4096" value="1024"></label>
            <label class="field-block"><span>DPI</span><input id="cfgDpi" type="number" min="1" max="1200" value="96"></label>
          </div>
          <div class="cfg-actions">
            <button type="button" id="cfgApplySize" class="btn small">Redimensionar lienzo</button>
            <button type="button" id="cfgTrimSel" class="btn small">Recortar a selección</button>
            <button type="button" id="cfgTrimAlpha" class="btn small">Recortar bordes transparentes</button>
          </div>
          <div class="cfg-sep">Voltear y rotar</div>
          <div class="cfg-actions">
            <button type="button" id="cfgFlipH" class="btn small">Voltear horizontal</button>
            <button type="button" id="cfgFlipV" class="btn small">Voltear vertical</button>
            <button type="button" id="cfgRotL" class="btn small">Rotar 90° ←</button>
            <button type="button" id="cfgRotR" class="btn small">Rotar 90° →</button>
          </div>
          <p class="hint">Redimensionar conserva el contenido centrado. Si reduces el tamaño se recorta lo que quede fuera. Las transformaciones se guardan en el historial.</p>
        </div>
        <div class="dialog-foot"><button type="button" class="btn ghost" data-close="canvasDialog">Cerrar</button><button type="button" id="cfgApplyDpi" class="btn primary">Aplicar DPI</button></div>
      </dialog>

      <dialog id="filtersDialog" class="filter-sheet" aria-label="Filtro">
        <div class="fsheet-inner">
          <div class="fsheet-grab" id="filterGrab" role="button" tabindex="0" aria-label="Deslizar o tocar para ocultar o mostrar los filtros" title="Deslizar para ocultar/mostrar"><span class="fsheet-grab-pill"></span><b class="fsheet-grab-label">Filtros</b></div>
          <button type="button" id="filterCloseBtn" class="fsheet-close" data-close="filtersDialog" aria-label="Cerrar filtros" title="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>
          <div class="fsheet-params hidden" id="filterParamsPanel">
            <div class="fsheet-param-list" id="filterParams"></div>
            <div class="fsheet-side">
              <button type="button" id="filterApplyBtn" class="fsheet-apply" title="Aplicar filtro" aria-label="Aplicar filtro" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 12.7 9.5 17.8 19.8 6.4" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button type="button" id="filterResetBtn" class="fsheet-icon" title="Restablecer valores" aria-label="Restablecer valores"><svg><use href="#i-restore"></use></svg></button>
              <button type="button" id="filterCollapseBtn" class="fsheet-icon" title="Plegar parámetros" aria-label="Plegar parámetros"><svg><use href="#i-chevron-down"></use></svg></button>
            </div>
          </div>
          <div class="fsheet-strip" id="filterList" role="listbox" aria-label="Filtros"></div>
          <div class="fsheet-tabs" id="filterTabs" role="tablist" aria-label="Categorías de filtros"></div>
        </div>
      </dialog>

      <dialog id="settingsDialog" class="dialog wide">
        <div class="dialog-head"><h2>Ajustes</h2>
          <button class="icon-btn dialog-close" type="button" data-close="settingsDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body settings-body">
          <section class="settings-section">
            <h3>Atajos de teclado</h3>
            <div id="keymapGrid" class="keymap-grid"></div>
          </section>
          <section class="settings-section">
            <h3>Curva de presión</h3>
            <label class="slider-row"><span>Respuesta</span><input id="setPressureCurve" type="range" min="0.2" max="3" step="0.1" value="1"><output id="setPressureCurveVal">1.0</output></label>
            <p class="hint">Valores menores hacen la presión más sensible; mayores exigen más presión para obtener grosor completo.</p>
          </section>
          <section class="settings-section">
            <h3>Gestos y rendimiento</h3>
            <label class="check-row"><input id="setGestures" type="checkbox" checked><span>Gestos táctiles: 2 dedos = deshacer, 3 dedos = rehacer</span></label>
            <label class="check-row"><input id="setFloating" type="checkbox" checked><span>Mostrar paneles flotantes</span></label>
            <label class="check-row"><input id="setNoAnim" type="checkbox"><span>Reducir animaciones de interfaz (rendimiento)</span></label>
          </section>
        </div>
        <div class="dialog-foot"><button type="button" class="btn ghost" id="settingsResetBtn">Restablecer</button><button type="button" class="btn primary" id="settingsSaveBtn">Guardar ajustes</button></div>
      </dialog>

      <dialog id="helpDialog" class="dialog wide">
        <div class="dialog-head"><h2>Cómo utilizar</h2>
          <button class="icon-btn dialog-close" type="button" data-close="helpDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body help-body">
          <section><h3>Lienzo y proyecto</h3><p>En <b>Mi galería</b> puedes abrir, duplicar, renombrar, mover a carpetas o enviar obras a la <b>papelera</b> (recuperable). <b>Nuevo lienzo</b> incluye tamaños de ilustración, impresión, manga y personalizados con DPI.</p></section>
          <section><h3>Herramientas</h3><p>La paleta flotante contiene pincel, borrador, bote, varita, lazo, marco, forma, texto, difuminar, cuentagotas, filtros y capas. En la barra inferior: pincel/borrador, selector de herramienta, propiedades de pincel, color, pantalla completa, deshacer, rehacer, capas y menú Atrás.</p></section>
          <section><h3>Barra superior derecha</h3><p><b>Vista</b>: referencia flotante, cuadrícula, paneles flotantes y suavizado de zoom. <b>Selección</b>: cortar, copiar, pegar, invertir, expandir/contraer y rango de color. <b>Estabilizador</b>: modo constante/trazos rápidos, Force Fade y Forma inteligente. <b>Forma</b>, <b>Regla</b> (espejo, caleidoscopio, arreglo, perspectiva…) y <b>Materiales</b> (texturas, tramas, 2D/3D y manga).</p></section>
          <section><h3>Capas</h3><p>Opacidad, modos de fusión, recorte, bloqueo alfa, bloqueo de capa, modo Solo, capas vectoriales/rasterizar y exportar capa en PNG.</p></section>
          <section><h3>Guardar</h3><p>El menú <b>Atrás</b> guarda PNG, PNG transparente, JPG, PSD con capas, PSD CMYK, Speedpaint en vídeo, respaldo nativo <b>.ipv</b> con capas e historial visual, y abre configuración de lienzo, estabilizador, filtros, animación y ajustes.</p></section>
          <section><h3>Gestos</h3><p>Con dos dedos toca la pantalla para deshacer; con tres para rehacer. Los gestos se pueden desactivar en Ajustes.</p></section>
        </div>
      </dialog>

      <dialog id="speedpaintDialog" class="dialog wide">
        <div class="dialog-head"><h2>Speedpaint</h2>
          <button class="icon-btn dialog-close" type="button" data-close="speedpaintDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body speed-body">
          <div class="speed-stage"><canvas id="speedCanvas" width="640" height="480"></canvas></div>
          <div class="speed-controls">
            <button id="speedPlayBtn" type="button" class="btn"><svg><use href="#i-play"></use></svg><span>Reproducir</span></button>
            <input id="speedRange" type="range" min="0" max="0" value="0" aria-label="Cuadro del historial">
            <span id="speedInfo" class="muted">0 pasos</span>
            <select id="speedFps" aria-label="Velocidad"><option value="2">2 fps</option><option value="4" selected>4 fps</option><option value="8">8 fps</option><option value="12">12 fps</option></select>
          </div>
          <p class="hint">Se captura automáticamente un cuadro por cada acción de dibujo/edición realizada en el proyecto actual.</p>
        </div>
        <div class="dialog-foot"><button type="button" class="btn ghost" data-close="speedpaintDialog">Cerrar</button><button type="button" id="speedExportBtn" class="btn primary">Exportar vídeo (.webm)</button></div>
      </dialog>

      <dialog id="animationDialog" class="dialog anim-dialog">
        <div class="dialog-head anim-head">
          <div class="anim-head-title"><h2>Animación</h2></div>
          <button class="icon-btn anim-ok-btn" type="button" data-close="animationDialog" aria-label="Listo" title="Listo"><svg><use href="#i-check"></use></svg></button>
        </div>
        <div class="dialog-body animation-body">
          <div class="anim-pane" data-anim-pane="settings">
            <div class="anim-preview-wrap anim-preview-wide">
              <canvas id="animCanvas" width="480" height="360"></canvas>
            </div>
            <div class="anim-settings-col">
              <div class="anim-set-section">
                <label class="anim-set-label" for="animFpsRange"><span>Fotogramas por segundo</span><output id="animFpsVal">12</output></label>
                <div class="anim-step-row">
                  <button id="animFpsMinus" class="anim-step" type="button" aria-label="Reducir FPS">−</button>
                  <input id="animFpsRange" type="range" min="1" max="60" step="1" value="12">
                  <button id="animFpsPlus" class="anim-step" type="button" aria-label="Aumentar FPS">+</button>
                </div>
              </div>
              <div class="anim-set-section">
                <div class="anim-set-label"><span>Opciones de reproducción</span></div>
                <div class="anim-seg anim-seg-icons" id="animLoopSeg" role="group" aria-label="Opciones de reproducción">
                  <button type="button" data-loop="loop" class="active" title="Bucle" aria-label="Bucle"><svg viewBox="0 0 24 24"><path d="M7 8h10a3.5 3.5 0 0 1 3.5 3.5v1A3.5 3.5 0 0 1 17 16H7a3.5 3.5 0 0 1-3.5-3.5v-1A3.5 3.5 0 0 1 7 8Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14.5 5 17.5 8l-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                  <button type="button" data-loop="pingpong" title="Ping-pong" aria-label="Ping-pong"><svg viewBox="0 0 24 24"><path d="M17 7H8.5A3.5 3.5 0 0 0 5 10.5v0A3.5 3.5 0 0 0 8.5 14H17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 10l3.5 4-3.5 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                  <button type="button" data-loop="once" title="Una vez" aria-label="Una vez"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                </div>
              </div>
              <div class="anim-onion-block">
                <div class="anim-set-label"><span>Piel de cebolla</span></div>
                <div class="anim-field-caption">Modo de visualización</div>
                <div class="anim-seg anim-seg-text anim-onion-mode" id="animOnionModeSeg" role="group" aria-label="Modo de visualización de la piel de cebolla">
                  <button type="button" data-onion-mode="none">Ninguno</button>
                  <button type="button" data-onion-mode="both" class="active">Ambos</button>
                  <button type="button" data-onion-mode="prev">Pasado</button>
                  <button type="button" data-onion-mode="next">Futuro</button>
                </div>
                <div id="animOnionOpts" class="anim-onion-opts-full">
                  <div class="anim-set-section">
                    <label class="anim-set-label" for="animOnionLeaves"><span>Número de pieles de cebolla</span><output id="animOnionLeavesVal">1</output></label>
                    <div class="anim-step-row">
                      <button id="animOnionLeavesMinus" class="anim-step" type="button" aria-label="Menos pieles">−</button>
                      <input id="animOnionLeaves" type="range" min="1" max="5" step="1" value="1">
                      <button id="animOnionLeavesPlus" class="anim-step" type="button" aria-label="Más pieles">+</button>
                    </div>
                  </div>
                  <div class="anim-set-section">
                    <label class="anim-set-label" for="animOnionStart"><span>Primera opacidad</span><output id="animOnionStartVal">50%</output></label>
                    <div class="anim-step-row">
                      <button id="animOnionStartMinus" class="anim-step" type="button" aria-label="Reducir primera opacidad">−</button>
                      <input id="animOnionStart" type="range" min="5" max="100" step="5" value="50">
                      <button id="animOnionStartPlus" class="anim-step" type="button" aria-label="Aumentar primera opacidad">+</button>
                    </div>
                  </div>
                  <div class="anim-set-section">
                    <label class="anim-set-label" for="animOnionEnd"><span>Última opacidad</span><output id="animOnionEndVal">50%</output></label>
                    <div class="anim-step-row">
                      <button id="animOnionEndMinus" class="anim-step" type="button" aria-label="Reducir última opacidad">−</button>
                      <input id="animOnionEnd" type="range" min="5" max="100" step="5" value="50">
                      <button id="animOnionEndPlus" class="anim-step" type="button" aria-label="Aumentar última opacidad">+</button>
                    </div>
                  </div>
                  <div class="anim-color-row">
                    <div class="anim-set-section">
                      <div class="anim-set-label"><span>Color pasado</span></div>
                      <div class="anim-swatches" data-onion-color="prev">
                        <button type="button" class="anim-swatch" data-color="#808080" style="background:#808080" title="Gris" aria-label="Gris"></button>
                        <input id="animOnionPrevColor" class="active" type="color" value="#ff0000" title="Color pasado" aria-label="Color pasado">
                      </div>
                    </div>
                    <div class="anim-set-section">
                      <div class="anim-set-label"><span>Color futuro</span></div>
                      <div class="anim-swatches" data-onion-color="next">
                        <button type="button" class="anim-swatch" data-color="#808080" style="background:#808080" title="Gris" aria-label="Gris"></button>
                        <input id="animOnionNextColor" class="active" type="color" value="#00ff00" title="Color futuro" aria-label="Color futuro">
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <button type="button" id="animResetBtn" class="anim-reset-pill">Restablecer</button>
            </div>
          </div>
        </div>
      </dialog>

      <dialog id="animExportDialog" class="dialog anim-export-dialog">
        <div class="dialog-head"><div><h2>Guardar animación</h2><p class="dialog-sub">Exportación local; el archivo no sale de tu dispositivo.</p></div>
          <button class="icon-btn dialog-close" type="button" data-close="animExportDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body anim-export-body">
          <div class="anim-export-summary" id="animExportSummary">—</div>
          <div class="save-card">
            <label class="save-row"><span>Formato</span>
              <select id="animExportFormat">
                <option value="webm">Vídeo WebM</option>
                <option value="gif">GIF animado</option>
                <option value="png">PNG por lotes (.zip)</option>
              </select>
            </label>
            <label class="save-row"><span>Resolución</span>
              <select id="animExportRes">
                <option value="original">Original (hasta 1920)</option>
                <option value="1080">1080 px</option>
                <option value="720">720 px</option>
                <option value="480">480 px</option>
              </select>
            </label>
            <label class="save-row"><span>Fotogramas</span>
              <span class="anim-range-inputs"><input type="number" id="animExportFrom" min="1" value="1" aria-label="Desde fotograma"><em>–</em><input type="number" id="animExportTo" min="1" value="1" aria-label="Hasta fotograma"></span>
            </label>
            <label class="save-row"><span>Velocidad</span>
              <select id="animExportFps">
                <option value="0">Original (FPS actual)</option>
                <option value="6">6 FPS</option>
                <option value="8">8 FPS</option>
                <option value="12">12 FPS</option>
                <option value="15">15 FPS</option>
                <option value="24">24 FPS</option>
                <option value="30">30 FPS</option>
                <option value="60">60 FPS</option>
              </select>
            </label>
            <label class="save-row" id="animExportRepeatRow"><span>Repeticiones</span>
              <select id="animExportRepeat">
                <option value="1">1 vez</option>
                <option value="2">2 veces</option>
                <option value="3">3 veces</option>
                <option value="5">5 veces</option>
                <option value="10">10 veces</option>
              </select>
            </label>
            <label class="save-row" id="animExportBatchRow"><span>Lote (fotogramas)</span>
              <input type="number" id="animExportBatch" min="0" max="9999" step="1" value="0" placeholder="0 = todo en un ZIP" title="0 = todas las imágenes en un solo lote; N = divide la secuencia en carpetas lote_01, lote_02… dentro del ZIP">
            </label>
            <label class="save-row" id="animExportColsRow"><span>Columnas hoja</span>
              <input type="number" id="animExportCols" min="0" max="999" step="1" value="0" placeholder="0 = Auto" title="0 = cuadrícula automática; N = número de columnas de la hoja de sprites">
            </label>
            <div class="save-row"><span>Incluir audio</span><label class="anim-check"><input type="checkbox" id="animExportAudio" checked><span id="animExportAudioLbl">—</span></label></div>
          </div>
          <p class="hint" id="animExportHint">Se guardará un vídeo WebM con la duración, velocidad y audio seleccionados.</p>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" data-close="animExportDialog">Cancelar</button>
          <button type="button" id="animExportGoBtn" class="btn primary">Exportar</button>
        </div>
      </dialog>

      <dialog id="videoModeDialog" class="dialog video-mode-dialog">
        <div class="dialog-head"><h2>Convertir a modo vídeo</h2>
          <button class="icon-btn dialog-close" type="button" data-close="videoModeDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body video-mode-body">
          <p>Convierte la animación a <b>modo vídeo local</b> (opcional: puedes importar o grabar audio sin convertir):</p>
          <ul>
            <li>La tasa de fotogramas pasa a <b>60 fps</b> y no se puede cambiar después.</li>
            <li>La conversión no se puede deshacer ni volver al modo animación.</li>
            <li>No se admite la reproducción Ping-pong; se usará Bucle.</li>
          </ul>
          <p class="hint">El audio se importa o graba directamente en la fila «Audio 1» del modo clip.</p>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" data-close="videoModeDialog">Cancelar</button>
          <button type="button" id="videoModeConvertBtn" class="btn primary">Convertir</button>
        </div>
      </dialog>

      <input type="file" id="animAudioFile" accept="audio/*" hidden>

      <dialog id="clipConfigDialog" class="dialog clip-config-dialog">
        <div class="dialog-head"><div><h2>Configuración del fotograma</h2><p class="dialog-sub" id="clipConfigSub">Ajusta la duración del fotograma seleccionado.</p></div>
          <button class="icon-btn dialog-close" type="button" data-close="clipConfigDialog" aria-label="Cerrar"><svg><use href="#i-close"></use></svg></button></div>
        <div class="dialog-body clip-body">
          <div class="clip-field">
            <label class="clip-field-head" for="clipDurationRange"><span>Duración</span><output id="clipDurationVal">83 ms</output></label>
            <div class="anim-step-row">
              <button id="clipDurMinus" class="anim-step" type="button" aria-label="Reducir duración">−</button>
              <input id="clipDurationRange" type="range" min="20" max="10000" step="10" value="83">
              <button id="clipDurPlus" class="anim-step" type="button" aria-label="Aumentar duración">+</button>
            </div>
          </div>
          <div class="clip-field clip-frames-field" id="clipFramesField" hidden>
            <label class="clip-field-head" for="clipFrameCount"><span>Conteo de fotogramas</span><output id="clipFramesHint">1 fotograma</output></label>
            <div class="clip-frames-row">
              <button id="clipFramesMinus" class="anim-step" type="button" aria-label="Menos fotogramas">−</button>
              <input id="clipFrameCount" type="number" min="1" max="240" step="1" value="1" aria-label="Conteo de fotogramas">
              <button id="clipFramesPlus" class="anim-step" type="button" aria-label="Más fotogramas">+</button>
              <button id="clipFramesApply" type="button" class="anim-mini-btn">Aplicar</button>
            </div>
          </div>
          <div class="clip-actions">
            <button type="button" id="clipDupBtn" class="btn small anim-act"><svg><use href="#i-copy"></use></svg><span>Duplicar fotograma</span></button>
            <button type="button" id="clipDelBtn" class="btn small anim-act danger"><svg><use href="#i-trash"></use></svg><span>Eliminar fotograma</span></button>
          </div>
        </div>
        <div class="dialog-foot"><button type="button" class="btn primary" data-close="clipConfigDialog">Listo</button></div>
      </dialog>

      <input type="file" id="importBackupFile" accept=".ipv,.json,application/json" hidden>

      <!-- Popover de duración del clip (se ancla a la miniatura activa) -->
      <div id="clipPopover" class="clip-pop hidden" role="dialog" aria-label="Duración del fotograma">
        <div class="clip-pop-top"><span class="clip-pop-title">Duración</span><span class="clip-pop-meta"><b id="cpCount">1</b><span id="cpSeconds">0.08s</span></span></div>
        <div class="clip-pop-slider"><button type="button" id="cpMinus" class="clip-pop-step" aria-label="Reducir duración">−</button><input id="cpDuration" type="range" min="20" max="10000" step="10" value="83" aria-label="Duración del fotograma"><button type="button" id="cpPlus" class="clip-pop-step" aria-label="Aumentar duración">+</button></div>
        <div class="clip-pop-frames hidden" id="cpFramesRow"><span>Fotogramas</span><button type="button" id="cpFramesMinus" class="clip-pop-step" aria-label="Menos fotogramas">−</button><input id="cpFrames" type="number" min="1" max="240" step="1" value="1" aria-label="Conteo de fotogramas"><button type="button" id="cpFramesPlus" class="clip-pop-step" aria-label="Más fotogramas">+</button></div>
        <div class="clip-pop-actions"><button type="button" id="cpDup">Duplicar</button><button type="button" id="cpDel">Eliminar</button></div>
        <span class="clip-pop-notch" id="cpNotch" aria-hidden="true"></span>
      </div>
    `);
  }

  // =========================================================================
  // Canvas: redimensionar, recortar, voltear, rotar
  // =========================================================================
  function snapshotDoc() {
    const doc = K.state.doc;
    return {
      width: doc.width, height: doc.height, dpi: doc.dpi || 96, background: doc.background, activeId: doc.activeLayerId,
      layers: doc.layers.map((l) => ({
        id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend,
        clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo, type: l.type || 'raster',
        canvas: K.copyCanvas(l.canvas)
      }))
    };
  }

  function restoreDoc(snap) {
    const doc = K.state.doc;
    doc.width = snap.width; doc.height = snap.height; doc.dpi = snap.dpi; doc.background = snap.background;
    const prevById = new Map((doc.layers || []).map((l) => [l.id, l]));
    doc.layers = snap.layers.map((s) => {
      const c = K.copyCanvas(s.canvas);
      const L = prevById.get(s.id) || {};
      Object.assign(L, {
        id: s.id, name: s.name, canvas: c, ctx: c.getContext('2d'), visible: s.visible, opacity: s.opacity,
        blend: s.blend, clipped: s.clipped, alphaLock: s.alphaLock, locked: s.locked, solo: s.solo, type: s.type
      });
      return L;
    });
    try { syncPoolWithDoc(); } catch (e) {}
    doc.activeLayerId = doc.layers.some((l) => l.id === snap.activeId) ? snap.activeId : (doc.layers[doc.layers.length - 1] || {}).id;
    K.state.selection = null;
    K.setupCanvasBacking(); K.fitCanvas(); K.updateSelectionState(); K.renderComposite();
    K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.updateHistoryButtons(); K.updateHeader(); K.markDirty();
  }

  function transformDoc(label, mutate) {
    const doc = K.state.doc;
    if (!doc) return;
    const before = snapshotDoc();
    mutate(doc);
    const after = snapshotDoc();
    restoreDocAfterMutation(doc, after, false);
    K.pushHistory({
      undo() { restoreDoc(before); U.drawAux(); },
      redo() { restoreDoc(after); U.drawAux(); }
    });
    U.drawAux();
    K.showToast(label);
  }

  function restoreDocAfterMutation(doc, snap, doMark = true) {
    // Reutiliza el estado ya mutado en el documento (no clona de nuevo para no duplicar memoria)
    K.setupCanvasBacking(); K.fitCanvas(); K.updateSelectionState(); K.renderComposite();
    K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.updateHistoryButtons(); K.updateHeader();
    if (doMark) K.markDirty();
  }

  function resizeCanvas(offsetX, offsetY, newW, newH) {
    const doc = K.state.doc;
    for (const layer of doc.layers) {
      const nc = K.createCanvas(newW, newH);
      nc.getContext('2d').drawImage(layer.canvas, offsetX, offsetY);
      layer.canvas = nc; layer.ctx = nc.getContext('2d');
    }
    doc.width = newW; doc.height = newH;
    K.state.selection = null;
  }

  function syncCanvasDialog() {
    const doc = K.state.doc; if (!doc) return;
    if ($('cfgWidth')) $('cfgWidth').value = doc.width;
    if ($('cfgHeight')) $('cfgHeight').value = doc.height;
    if ($('cfgDpi')) $('cfgDpi').value = doc.dpi || 96;
  }

  function openCanvasDialog() { syncCanvasDialog(); $('canvasDialog').showModal(); }

  function bindCanvasConfig() {
    $('bmCanvasCfg')?.addEventListener('click', () => { U.closePopups(); openCanvasDialog(); });
    $('cfgApplySize')?.addEventListener('click', () => {
      const doc = K.state.doc; if (!doc) return;
      const nw = clamp(parseInt($('cfgWidth').value, 10) || doc.width, 64, 4096);
      const nh = clamp(parseInt($('cfgHeight').value, 10) || doc.height, 64, 4096);
      const dx = Math.round((nw - doc.width) / 2), dy = Math.round((nh - doc.height) / 2);
      transformDoc('Lienzo redimensionado', (d) => { resizeCanvas(dx, dy, nw, nh); });
      syncCanvasDialog();
    });
    $('cfgApplyDpi')?.addEventListener('click', () => {
      const doc = K.state.doc; if (!doc) return;
      doc.dpi = clamp(parseInt($('cfgDpi').value, 10) || 96, 1, 1200);
      K.updateHeader(); K.markDirty(); K.showToast(`DPI del lienzo: ${doc.dpi}`);
    });
    $('cfgTrimSel')?.addEventListener('click', () => {
      const doc = K.state.doc; if (!doc) return;
      if (!K.state.selection) { K.showToast('Crea una selección para recortar'); return; }
      const b = K.getSelectionBounds(K.state.selection);
      if (!b) { K.showToast('La selección está vacía'); return; }
      transformDoc('Lienzo recortado a la selección', (d) => { resizeCanvas(-b.x, -b.y, b.width, b.height); });
      syncCanvasDialog();
    });
    $('cfgTrimAlpha')?.addEventListener('click', () => {
      const doc = K.state.doc; if (!doc) return;
      const comp = K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: false });
      const d = comp.getContext('2d').getImageData(0, 0, doc.width, doc.height).data;
      let minX = doc.width, minY = doc.height, maxX = -1, maxY = -1;
      for (let y = 0; y < doc.height; y++) for (let x = 0; x < doc.width; x++) {
        if (d[(y * doc.width + x) * 4 + 3] > 4) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      if (maxX < 0) { K.showToast('No hay contenido visible'); return; }
      if (minX === 0 && minY === 0 && maxX === doc.width - 1 && maxY === doc.height - 1) { K.showToast('No hay bordes transparentes que recortar'); return; }
      const nw = maxX - minX + 1, nh = maxY - minY + 1;
      transformDoc('Lienzo recortado a los bordes', (dd) => { resizeCanvas(-minX, -minY, nw, nh); });
      syncCanvasDialog();
    });
    $('cfgFlipH')?.addEventListener('click', () => {
      transformDoc('Lienzo volteado horizontalmente', (doc) => {
        for (const layer of doc.layers) {
          const nc = K.createCanvas(doc.width, doc.height); const c = nc.getContext('2d');
          c.translate(doc.width, 0); c.scale(-1, 1); c.drawImage(layer.canvas, 0, 0);
          layer.canvas = nc; layer.ctx = c;
        }
      });
    });
    $('cfgFlipV')?.addEventListener('click', () => {
      transformDoc('Lienzo volteado verticalmente', (doc) => {
        for (const layer of doc.layers) {
          const nc = K.createCanvas(doc.width, doc.height); const c = nc.getContext('2d');
          c.translate(0, doc.height); c.scale(1, -1); c.drawImage(layer.canvas, 0, 0);
          layer.canvas = nc; layer.ctx = c;
        }
      });
    });
    const rotate = (dir) => {
      transformDoc(dir > 0 ? 'Lienzo rotado 90° a la derecha' : 'Lienzo rotado 90° a la izquierda', (doc) => {
        const ow = doc.width, oh = doc.height;
        for (const layer of doc.layers) {
          const nc = K.createCanvas(oh, ow); const c = nc.getContext('2d');
          c.translate(oh / 2, ow / 2); c.rotate(dir * Math.PI / 2); c.drawImage(layer.canvas, -ow / 2, -oh / 2);
          layer.canvas = nc; layer.ctx = c;
        }
        doc.width = oh; doc.height = ow;
      });
      syncCanvasDialog();
    };
    $('cfgRotL')?.addEventListener('click', () => rotate(-1));
    $('cfgRotR')?.addEventListener('click', () => rotate(1));
  }

  // =========================================================================
  // Exportación directa y PSD / CMYK
  // =========================================================================
  function currentExportCanvas(kind) {
    const doc = K.state.doc;
    if (!doc) return null;
    if (kind === 'png-alpha') return K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: false, overrideBg: null });
    return K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: true, overrideBg: doc.background || '#ffffff' });
  }

  const PSD_BLEND = { 'source-over': 'norm', multiply: 'mul ', screen: 'scrn', overlay: 'over', darken: 'dark', lighten: 'lite', 'color-dodge': 'div ', 'color-burn': 'idiv', 'hard-light': 'hLit', 'soft-light': 'sLit', difference: 'diff', exclusion: 'smud', hue: 'hue ', saturation: 'sat ', color: 'colr', luminosity: 'lum ', lighter: 'lddg' };

  // Perfil ICC sRGB incrustado (PNG iCCP, JPEG APP2 y PSD recurso 1039)
  let ICC_SRGB = null;
  try { fetch('assets/sRGB.icc').then((r) => r.ok ? r.arrayBuffer() : null).then((b) => { if (b && b.byteLength > 100) ICC_SRGB = new Uint8Array(b); }).catch(() => {}); } catch (e) {}
  const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function pngChunk(type, data) {
    const out = new Uint8Array(12 + data.length); const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length, false); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false); return out;
  }
  async function addIccToPng(blob, icc) {
    if (!icc) return blob;
    try {
      const src = new Uint8Array(await blob.arrayBuffer());
      if (!(src[0] === 0x89 && src[1] === 0x50)) return blob;
      const comp = new Uint8Array(await new Response(new Blob([icc]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      const name = new TextEncoder().encode('ICC Profile');
      const data = new Uint8Array(name.length + 2 + comp.length); data.set(name, 0); data[name.length] = 0; data[name.length + 1] = 0; data.set(comp, name.length + 2);
      const chunk = pngChunk('iCCP', data);
      const sigEnd = 8; const ihdrLen = 8 + 4 + 4 + 13 + 4; // signature + IHDR chunk
      const out = new Uint8Array(src.length + chunk.length); out.set(src.subarray(0, ihdrLen), 0); out.set(chunk, ihdrLen); out.set(src.subarray(ihdrLen), ihdrLen + chunk.length);
      return new Blob([out], { type: 'image/png' });
    } catch (e) { return blob; }
  }
  async function addIccToJpeg(blob, icc) {
    if (!icc) return blob;
    try {
      const src = new Uint8Array(await blob.arrayBuffer()); if (!(src[0] === 0xff && src[1] === 0xd8)) return blob;
      const hdr = 'ICC_PROFILE\x00'; const segLen = 2 + 12 + 2 + icc.length; const seg = new Uint8Array(2 + segLen); seg[0] = 0xff; seg[1] = 0xe2; seg[2] = (segLen >> 8) & 255; seg[3] = segLen & 255;
      for (let i = 0; i < hdr.length; i++) seg[4 + i] = hdr.charCodeAt(i); seg[16] = 1; seg[17] = 1; seg.set(icc, 18);
      const out = new Uint8Array(2 + seg.length + src.length - 2); out[0] = 0xff; out[1] = 0xd8; out.set(seg, 2); out.set(src.subarray(2), 2 + seg.length);
      return new Blob([out], { type: 'image/jpeg' });
    } catch (e) { return blob; }
  }
  function buildPsdBytes(doc, mode) {
    const big = (arr, size, val) => { for (let i = size - 1; i >= 0; i--) { arr.push(val & 255); val = Math.floor(val / 256); } };
    const ascii = (arr, str) => { for (let i = 0; i < str.length; i++) arr.push(str.charCodeAt(i) & 255); };
    const w = doc.width, h = doc.height;
    const comp = currentExportCanvas('png-bg');
    const compData = comp.getContext('2d').getImageData(0, 0, w, h).data;
    const out = [];
    ascii(out, '8BPS'); big(out, 2, 1); for (let i = 0; i < 6; i++) out.push(0);
    big(out, 2, mode === 'cmyk' ? 4 : 4);
    big(out, 4, h); big(out, 4, w); big(out, 2, 8); big(out, 2, mode === 'cmyk' ? 4 : 3);
    big(out, 4, 0); // color mode data
    if (ICC_SRGB && ICC_SRGB.length) {
      const res = []; ascii(res, '8BIM'); big(res, 2, 1039); res.push(0, 0); // nombre vacío + padding par
      big(res, 4, ICC_SRGB.length); for (let i = 0; i < ICC_SRGB.length; i++) res.push(ICC_SRGB[i]); if (ICC_SRGB.length % 2) res.push(0);
      big(out, 4, res.length); for (let i = 0; i < res.length; i++) out.push(res[i]);
    } else big(out, 4, 0); // image resources
    if (mode === 'cmyk') {
      big(out, 4, 0); // layer and mask info empty -> flattened CMYK PSD
      big(out, 2, 0); // compression raw
      const planes = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)];
      for (let i = 0, p = 0; i < compData.length; i += 4, p++) {
        const r = compData[i] / 255, g = compData[i + 1] / 255, b = compData[i + 2] / 255;
        const k = 1 - Math.max(r, g, b);
        const c = k >= 0.999 ? 0 : (1 - r - k) / (1 - k);
        const m = k >= 0.999 ? 0 : (1 - g - k) / (1 - k);
        const y = k >= 0.999 ? 0 : (1 - b - k) / (1 - k);
        planes[0][p] = Math.round(clamp(c, 0, 1) * 255); planes[1][p] = Math.round(clamp(m, 0, 1) * 255);
        planes[2][p] = Math.round(clamp(y, 0, 1) * 255); planes[3][p] = Math.round(clamp(k, 0, 1) * 255);
      }
      for (const pl of planes) for (let i = 0; i < pl.length; i++) out.push(pl[i]);
      return new Uint8Array(out);
    }
    // Capas RGB
    const layers = doc.layers.slice();
    const layerChunks = [];
    const records = [];
    for (const layer of layers) {
      const img = layer.ctx.getImageData(0, 0, w, h).data;
      const ch = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)];
      for (let i = 0, p = 0; i < img.length; i += 4, p++) { ch[0][p] = img[i]; ch[1][p] = img[i + 1]; ch[2][p] = img[i + 2]; ch[3][p] = img[i + 3]; }
      const ids = [-1, 0, 1, 2];
      const dataByteLength = 2 + w * h;
      const rec = [];
      big(rec, 4, 0); big(rec, 4, 0); big(rec, 4, h); big(rec, 4, w); // top,left,bottom,right
      big(rec, 2, 4);
      for (let k = 0; k < 4; k++) { big(rec, 2, ids[k] & 0xffff); big(rec, 4, dataByteLength); }
      ascii(rec, '8BIM'); ascii(rec, PSD_BLEND[layer.blend] || 'norm');
      rec.push(Math.round(clamp(layer.opacity, 0, 1) * 255));
      rec.push(layer.clipped ? 1 : 0);
      rec.push(layer.visible === false ? 2 : 0);
      rec.push(0);
      const nameBytes = [];
      const nm = String(layer.name || 'Capa').slice(0, 255);
      nameBytes.push(nm.length); for (let i = 0; i < nm.length; i++) nameBytes.push(nm.charCodeAt(i) & 255);
      while (nameBytes.length % 4 !== 0) nameBytes.push(0);
      const extraLen = 4 + 4 + nameBytes.length;
      big(rec, 4, extraLen);
      big(rec, 4, 0); big(rec, 4, 0);
      for (const b of nameBytes) rec.push(b);
      records.push(rec);
      // channel data raw: compression 0 + bytes; orden: alpha, R, G, B
      const order = [3, 0, 1, 2];
      for (const ci of order) {
        const arr = ch[ci];
        const cc = new Uint8Array(2 + arr.length);
        cc[0] = 0; cc[1] = 0;
        cc.set(arr, 2);
        layerChunks.push(cc);
      }
    }
    // Layer info
    const info = [];
    big(info, 2, -layers.length);
    for (const rec of records) for (const b of rec) info.push(b);
    for (const ch of layerChunks) for (let i = 0; i < ch.length; i++) info.push(ch[i]);
    const layerAndMask = [];
    big(layerAndMask, 4, info.length);
    for (const b of info) layerAndMask.push(b);
    big(layerAndMask, 4, 0); // global layer mask info
    // nos aseguramos de que el largo sea par
    if (layerAndMask.length % 2) layerAndMask.push(0);
    big(out, 4, layerAndMask.length);
    for (const b of layerAndMask) out.push(b);
    // composite data RGB
    big(out, 2, 0);
    const planes = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)];
    for (let i = 0, p = 0; i < compData.length; i += 4, p++) { planes[0][p] = compData[i]; planes[1][p] = compData[i + 1]; planes[2][p] = compData[i + 2]; }
    for (const pl of planes) for (let i = 0; i < pl.length; i++) out.push(pl[i]);
    return new Uint8Array(out);
  }

  async function exportDirect(kind) {
    const doc = K.state.doc;
    if (!doc) return;
    U.closePopups();
    const base = U.safeName(doc.name, 'krea');
    try {
      if (kind === 'psd' || kind === 'cmyk') {
        const bytes = buildPsdBytes(doc, kind === 'cmyk' ? 'cmyk' : 'rgb');
        const blob = new Blob([bytes], { type: 'image/vnd.adobe.photoshop' });
        const saved = await U.downloadBlob(blob, `${base}${kind === 'cmyk' ? '-cmyk' : ''}.psd`);
        if (saved !== false) K.showToast(kind === 'cmyk' ? 'Guardado PSD CMYK' : 'Guardado PSD con capas');
        return;
      }
      const cv = currentExportCanvas(kind === 'png-alpha' ? 'png-alpha' : 'png-bg');
      let blob, ext = 'png', quality;
      if (kind === 'jpg') { blob = await U.canvasToBlob(cv, 'image/jpeg', 0.92); ext = 'jpg'; if (ICC_SRGB) blob = await addIccToJpeg(blob, ICC_SRGB); }
      else { blob = await U.canvasToBlob(cv, 'image/png'); ext = 'png'; if (ICC_SRGB) blob = await addIccToPng(blob, ICC_SRGB); }
      const saved = await U.downloadBlob(blob, `${base}${kind === 'png-alpha' ? '-transparente' : ''}.${ext}`);
      if (saved !== false) K.showToast(`Guardado como ${ext.toUpperCase()}${ICC_SRGB ? ' (sRGB)' : ''}`);
    } catch (e) {
      console.error(e);
      K.showToast('No se pudo exportar la imagen');
    }
  }

  // =========================================================================
  // Respaldo nativo .ipv (capas + historial visual)
  // =========================================================================
  // Convierte la animación serializada (con blobs) al formato JSON del respaldo .ipv
  async function animToBackupData(s) {
    if (!s || !Array.isArray(s.frames) || !s.frames.length) return null;
    const frames = [];
    for (const f of s.frames) {
      const flayers = [];
      for (const l of f.layers || []) {
        let dataURL = null;
        if (l.dataURL) dataURL = l.dataURL;
        else if (l.blob) { try { dataURL = await blobToDataURL(l.blob); } catch (e) { dataURL = null; } }
        flayers.push({
          id: l.id, name: l.name, visible: l.visible !== false, opacity: l.opacity, blend: l.blend,
          clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo,
          type: l.type || 'raster', folder: l.folder || null, textData: l.textData || null, adjust: l.adjust || null,
          model3d: l.model3d || null, dataURL
        });
      }
      frames.push({ width: f.width, height: f.height, background: f.background || null, dpi: f.dpi || 96, activeLayerId: f.activeLayerId, durationMs: f.durationMs == null ? null : f.durationMs, layers: flayers });
    }
    const audioTracks = [];
    const srcTracks = Array.isArray(s.audioTracks) ? s.audioTracks : (s.audio && s.audio.blob ? [Object.assign({ label: 'Audio 1' }, s.audio)] : []);
    for (const at of srcTracks) {
      if (!at) continue;
      let dataURL = at.dataURL || null;
      if (!dataURL && at.blob) { try { dataURL = await blobToDataURL(at.blob); } catch (e) { dataURL = null; } }
      if (!dataURL) continue;
      audioTracks.push({
        id: at.id, label: at.label || ('Audio ' + (audioTracks.length + 1)), name: at.name || 'Pista de audio', mime: at.mime || 'audio/webm',
        dataURL, volume: at.volume, muted: !!at.muted, offset: at.offset,
        trimStart: at.trimStart, trimEnd: at.trimEnd, duration: at.duration,
        fadeIn: at.fadeIn || 0, fadeOut: at.fadeOut || 0, loop: !!at.loop
      });
    }
    let audio = null;
    if (audioTracks[0]) audio = { dataURL: audioTracks[0].dataURL, name: audioTracks[0].name, mime: audioTracks[0].mime, volume: audioTracks[0].volume, muted: !!audioTracks[0].muted, offset: audioTracks[0].offset };
    return {
      v: 3, fps: s.fps, loopMode: s.loopMode, videoMode: !!s.videoMode, current: s.current,
      onion: !!s.onion, onionMode: s.onionMode, onionLeaves: s.onionLeaves,
      onionOpacityStart: s.onionOpacityStart, onionOpacityEnd: s.onionOpacityEnd,
      onionPrevColor: s.onionPrevColor, onionNextColor: s.onionNextColor, frames, audio, audioTracks,
      bgMedia: s.bgMedia || null, bgTrim: s.bgTrim || null, keyframes: s.keyframes || {}
    };
  }

  // Respaldo .ipv de un proyecto guardado en IndexedDB (para sincronizar toda la galería sin abrirlo)
  async function buildBackupForRecord(record) {
    if (!record || !record.layers) return null;
    const layers = [];
    for (const l of record.layers) {
      let dataURL = null;
      if (l.dataURL) dataURL = l.dataURL;
      else if (l.blob) { try { dataURL = await blobToDataURL(l.blob); } catch (e) { dataURL = null; } }
      layers.push({
        id: l.id, name: l.name, visible: l.visible !== false, opacity: typeof l.opacity === 'number' ? l.opacity : 1, blend: l.blend || 'source-over',
        clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo, type: l.type || 'raster',
        dataURL
      });
    }
    let animBackup = null;
    try { if (record.anim && Array.isArray(record.anim.frames) && record.anim.frames.length) animBackup = await animToBackupData(record.anim); }
    catch (err) { console.warn('Respaldo de proyecto: animación no incluida', err); }
    const backup = {
      format: 'krea-ipv', version: 2, app: 'Krea', exportedAt: new Date().toISOString(),
      document: { name: record.name || 'Sin título', width: record.width || 1024, height: record.height || 1024, background: record.background || null, dpi: record.dpi || 96, activeLayerId: record.activeLayerId || null },
      layers,
      history: { steps: 0, frames: [] },
      animation: animBackup,
      freeCanvas: record.freeCanvas || null,
      freeCanvasOn: !!record.freeCanvasOn
    };
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    return { blob, filename: `${U.safeName(record.name || 'krea', 'krea')}.ipv`, animBackup, size: blob.size, recordId: record.id };
  }

  async function buildBackup(opts) {
    const doc = K.state.doc;
    if (!doc) return null;
    const includeHistory = !opts || opts.history !== false;
    const layers = doc.layers.map((l) => ({
      id: l.id, name: l.name, visible: l.visible !== false, opacity: l.opacity, blend: l.blend,
      clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo, type: l.type || 'raster',
      dataURL: l.canvas.toDataURL('image/png')
    }));
    // Animación + pista de audio dentro del respaldo .ipv
    let animBackup = null;
    try {
      if (anim.frames.length && window.KreaIO && typeof window.KreaIO.serializeAnimation === 'function') {
        const s = await serializeAnimation();
        if (s) {
          const frames = [];
          for (const f of s.frames) {
            const flayers = [];
            for (const l of f.layers) {
              flayers.push({
                id: l.id, name: l.name, visible: l.visible !== false, opacity: l.opacity, blend: l.blend,
                clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo,
                type: l.type || 'raster', folder: l.folder || null, textData: l.textData || null, adjust: l.adjust || null,
                model3d: l.model3d || null, dataURL: l.blob ? await blobToDataURL(l.blob) : null
              });
            }
            frames.push({ width: f.width, height: f.height, background: f.background || null, dpi: f.dpi || 96, activeLayerId: f.activeLayerId, durationMs: f.durationMs == null ? null : f.durationMs, layers: flayers });
          }
          const audioTracks = [];
          const srcTracks = Array.isArray(s.audioTracks) ? s.audioTracks : (s.audio && s.audio.blob ? [Object.assign({ label: 'Audio 1' }, s.audio)] : []);
          for (const at of srcTracks) {
            if (!at || !at.blob) continue;
            audioTracks.push({
              id: at.id, label: at.label || ('Audio ' + (audioTracks.length + 1)), name: at.name || 'Pista de audio', mime: at.mime || 'audio/webm',
              dataURL: await blobToDataURL(at.blob), volume: at.volume, muted: !!at.muted, offset: at.offset,
              trimStart: at.trimStart, trimEnd: at.trimEnd, duration: at.duration,
              fadeIn: at.fadeIn || 0, fadeOut: at.fadeOut || 0, loop: !!at.loop
            });
          }
          let audio = null;
          if (audioTracks[0]) audio = { dataURL: audioTracks[0].dataURL, name: audioTracks[0].name, mime: audioTracks[0].mime, volume: audioTracks[0].volume, muted: !!audioTracks[0].muted, offset: audioTracks[0].offset };
          animBackup = {
            v: 3, fps: s.fps, loopMode: s.loopMode, videoMode: !!s.videoMode, current: s.current,
            onion: !!s.onion, onionMode: s.onionMode, onionLeaves: s.onionLeaves,
            onionOpacityStart: s.onionOpacityStart, onionOpacityEnd: s.onionOpacityEnd,
            onionPrevColor: s.onionPrevColor, onionNextColor: s.onionNextColor, frames, audio, audioTracks,
            bgMedia: s.bgMedia || null, bgTrim: s.bgTrim || null, keyframes: s.keyframes || {}
          };
        }
      }
    } catch (err) { console.warn('Respaldo: animación no incluida', err); }
    const backup = {
      format: 'krea-ipv', version: 2, app: 'Krea', exportedAt: new Date().toISOString(),
      document: { name: doc.name, width: doc.width, height: doc.height, background: doc.background, dpi: doc.dpi || 96, activeLayerId: doc.activeLayerId },
      layers,
      history: includeHistory ? { steps: speedFrames.length, frames: speedFrames.slice(-40).map((f) => f.dataURL) } : { steps: 0, frames: [] },
      animation: animBackup,
      freeCanvas: (() => { try { return getFreeCanvasDataURL(); } catch (e) { return null; } })(),
      freeCanvasOn: !!K.state.freeCanvasOn
    };
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    return { blob, filename: `${U.safeName(doc.name, 'krea')}.ipv`, animBackup, size: blob.size };
  }

  async function exportBackup() {
    if (!K.state.doc) return;
    U.closePopups();
    try {
      const built = await buildBackup();
      if (!built) return;
      U.downloadBlob(built.blob, built.filename);
      K.showToast(built.animBackup ? 'Respaldo .ipv guardado (con animación y audio)' : 'Respaldo .ipv guardado');
    } catch (e) { console.error(e); K.showToast('No se pudo guardar el respaldo'); }
  }

  async function importBackupFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || data.format !== 'krea-ipv' || !data.document || !Array.isArray(data.layers)) throw new Error('formato');
      const d = data.document;
      const record = {
        id: K.uid(), name: (d.name || 'Proyecto importado').slice(0, 60),
        width: clamp(d.width || 1024, 64, 4096), height: clamp(d.height || 1024, 64, 4096),
        background: d.background || null, dpi: d.dpi || 96, activeLayerId: d.activeLayerId || null,
        updatedAt: Date.now(),
        layers: data.layers.map((l) => ({
          id: l.id || K.uid(), name: l.name || 'Capa', visible: l.visible !== false, opacity: typeof l.opacity === 'number' ? l.opacity : 1, blend: l.blend || 'source-over',
          clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo, type: l.type || 'raster',
          blob: U.dataURLToBlob(l.dataURL)
        })),
        freeCanvas: data.freeCanvas || null,
        freeCanvasOn: !!data.freeCanvasOn
      };
      // Animación y audio del respaldo .ipv
      if (data.animation && Array.isArray(data.animation.frames) && data.animation.frames.length) {
        try {
          const sa = data.animation;
          const frames = sa.frames.map((sf) => ({
            width: sf.width, height: sf.height, background: sf.background || null, dpi: sf.dpi || 96,
            activeLayerId: sf.activeLayerId || null, durationMs: sf.durationMs == null ? null : sf.durationMs,
            layers: (sf.layers || []).map((sl) => ({
              id: sl.id || K.uid(), name: sl.name || 'Capa', visible: sl.visible !== false, opacity: typeof sl.opacity === 'number' ? sl.opacity : 1,
              blend: sl.blend || 'source-over', clipped: !!sl.clipped, alphaLock: !!sl.alphaLock, locked: !!sl.locked, solo: !!sl.solo,
              type: sl.type || 'raster', folder: sl.folder || null, textData: sl.textData || null, adjust: sl.adjust || null,
              model3d: sl.model3d || null, blob: sl.dataURL ? U.dataURLToBlob(sl.dataURL) : null
            }))
          }));
          const saTracks = [];
          if (Array.isArray(sa.audioTracks) && sa.audioTracks.length) {
            sa.audioTracks.forEach((at, idx) => {
              if (!at || !at.dataURL) return;
              saTracks.push({
                label: at.label || ('Audio ' + (idx + 1)), name: at.name || 'Pista de audio', mime: at.mime || 'audio/webm',
                blob: U.dataURLToBlob(at.dataURL), volume: typeof at.volume === 'number' ? at.volume : 1, muted: !!at.muted, offset: +at.offset || 0,
                trimStart: +at.trimStart || 0, trimEnd: at.trimEnd == null ? null : +at.trimEnd, duration: +at.duration || 0,
                fadeIn: +at.fadeIn || 0, fadeOut: +at.fadeOut || 0, loop: !!at.loop
              });
            });
          } else if (sa.audio && sa.audio.dataURL) {
            saTracks.push({
              label: 'Audio 1', name: sa.audio.name || 'Pista de audio', mime: sa.audio.mime || 'audio/webm',
              blob: U.dataURLToBlob(sa.audio.dataURL), volume: typeof sa.audio.volume === 'number' ? sa.audio.volume : 1, muted: !!sa.audio.muted, offset: +sa.audio.offset || 0
            });
          }
          const audio = saTracks[0] ? { blob: saTracks[0].blob, name: saTracks[0].name, mime: saTracks[0].mime, volume: saTracks[0].volume, muted: saTracks[0].muted, offset: saTracks[0].offset } : null;
          record.anim = {
            v: 3, fps: sa.fps, loopMode: sa.loopMode, videoMode: !!sa.videoMode, current: sa.current,
            onion: !!sa.onion, onionMode: sa.onionMode, onionLeaves: sa.onionLeaves,
            onionOpacityStart: sa.onionOpacityStart, onionOpacityEnd: sa.onionOpacityEnd,
            onionPrevColor: sa.onionPrevColor, onionNextColor: sa.onionNextColor, frames, audio, audioTracks: saTracks,
            bgMedia: sa.bgMedia || null, bgTrim: sa.bgTrim || null, keyframes: sa.keyframes || {}
          };
        } catch (err) { console.warn('Respaldo: animación no válida', err); }
      }
      if (K.el.galleryDialog && K.el.galleryDialog.open) K.el.galleryDialog.close();
      await K.loadProjectRecord(record);
      speedFrames = [];
      if (data.history && Array.isArray(data.history.frames)) {
        data.history.frames.forEach((url, i) => speedFrames.push({ dataURL: url, t: Date.now() + i, step: i + 1 }));
      }
      K.openEditorScreen();
      K.markDirty();
      await K.saveProject(true);
      K.showToast('Respaldo .ipv importado');
    } catch (e) {
      console.error(e);
      K.showToast('Archivo .ipv no válido');
    }
  }

  // =========================================================================
  // Speedpaint
  // =========================================================================
  let speedFrames = [];
  let speedTimer = null;
  let speedImages = [];
  let speedIndex = 0;
  let speedPlaying = false;
  let speedLastCapture = 0;

  function markProjectMedia(type) {
    try {
      const id = K.state.currentProjectId || (K.state.doc && K.state.doc.id);
      if (!id) return;
      const map = JSON.parse(localStorage.getItem('krea:media') || '{}');
      map[id] = { type, at: Date.now() };
      localStorage.setItem('krea:media', JSON.stringify(map));
    } catch (e) {}
  }

  function captureSpeedFrame(force = false) {
    const doc = K.state.doc; if (!doc) return;
    const now = Date.now();
    if (!force && now - speedLastCapture < 300) return;
    speedLastCapture = now;
    try {
      // Componer directamente en el tamaño reducido (480 px): antes se creaba un
      // lienzo del documento completo y se codificaba JPEG tras cada trazo, lo que
      // provocaba un tirón periódico (toDataURL de varios megapíxeles).
      const maxW = 480; const sc = Math.min(1, maxW / doc.width);
      const tw = Math.max(1, Math.round(doc.width * sc)), th = Math.max(1, Math.round(doc.height * sc));
      const c = K.createCanvas(tw, th);
      const cx = c.getContext('2d');
      cx.imageSmoothingEnabled = true;
      try {
        K.paintDocument(cx, tw, th, { includeBackground: true, overrideBg: doc.background || '#ffffff' });
      } catch (e) {
        const full = K.composeDocumentCanvas(doc.width, doc.height, { overrideBg: doc.background || '#ffffff' });
        cx.drawImage(full, 0, 0, tw, th);
      }
      speedFrames.push({ dataURL: c.toDataURL('image/jpeg', 0.72), t: now, step: K.state.undoStack.length });
      if (speedFrames.length > 140) speedFrames.splice(0, speedFrames.length - 140);
    } catch (e) {}
  }

  function loadImg(src) {
    return new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; });
  }

  function drawExportWatermark(cv) {
    try {
      if (window.KreaReskin && window.KreaReskin.settings && window.KreaReskin.settings.videoWatermark === false) return;
      const ctx = cv.getContext('2d');
      const text = 'Krea · ' + ((K.state.doc && K.state.doc.name) || 'local');
      const fs = Math.max(11, Math.round(cv.width / 44));
      ctx.save();
      ctx.font = `600 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(text, cv.width - 11, cv.height - 9);
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillText(text, cv.width - 12, cv.height - 10);
      ctx.restore();
    } catch (e) {}
  }

  function drawSpeedFrame(idx) {
    const cv = $('speedCanvas'); if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#dfe3ea'; ctx.fillRect(0, 0, cv.width, cv.height);
    const img = speedImages[idx];
    if (img) {
      const sc = Math.min(cv.width / img.width, cv.height / img.height);
      const dw = img.width * sc, dh = img.height * sc;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
    }
    const rng = $('speedRange'); if (rng) rng.value = idx;
    const info = $('speedInfo'); if (info) info.textContent = `${idx + 1} / ${speedImages.length} pasos`;
  }

  function stopSpeedPlay() {
    speedPlaying = false;
    clearInterval(speedTimer);
    const btn = $('speedPlayBtn');
    if (btn) btn.innerHTML = '<svg><use href="#i-play"></use></svg><span>Reproducir</span>';
  }

  function toggleSpeedPlay() {
    if (speedPlaying) { stopSpeedPlay(); return; }
    if (speedImages.length < 1) return;
    speedPlaying = true;
    const btn = $('speedPlayBtn');
    if (btn) btn.innerHTML = '<svg><use href="#i-pause"></use></svg><span>Pausar</span>';
    const fps = +($('speedFps')?.value || 4);
    speedIndex = speedIndex >= speedImages.length - 1 ? 0 : speedIndex;
    drawSpeedFrame(speedIndex);
    speedTimer = setInterval(() => {
      speedIndex++;
      if (speedIndex >= speedImages.length) { stopSpeedPlay(); return; }
      drawSpeedFrame(speedIndex);
    }, Math.max(40, 1000 / fps));
  }

  async function openSpeedpaint() {
    U.closePopups();
    if (!speedFrames.length) captureSpeedFrame(true);
    speedImages = (await Promise.all(speedFrames.map((f) => loadImg(f.dataURL)))).filter(Boolean);
    speedIndex = 0;
    const rng = $('speedRange');
    if (rng) { rng.max = String(Math.max(0, speedImages.length - 1)); rng.value = '0'; }
    drawSpeedFrame(0);
    $('speedpaintDialog').showModal();
  }

  function exportSpeedpaint() {
    if (!speedImages.length) { K.showToast('Aún no hay pasos grabados'); return; }
    const cv = $('speedCanvas');
    if (!cv.captureStream || typeof MediaRecorder === 'undefined') { K.showToast('Tu navegador no permite exportar vídeo local'); return; }
    const fps = Math.max(2, +($('speedFps')?.value || 4));
    const stream = cv.captureStream(fps);
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      U.downloadBlob(blob, `${U.safeName(K.state.doc ? K.state.doc.name : 'krea', 'krea')}-speedpaint.webm`);
      K.showToast('Speedpaint exportado');
    };
    let idx = 0; let finished = false;
    stopSpeedPlay();
    rec.start();
    const step = () => {
      if (finished) return;
      drawSpeedFrame(idx);
      drawExportWatermark($('speedCanvas'));
      idx++;
      if (idx >= speedImages.length) {
        finished = true;
        setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, Math.max(120, Math.round(1000 / fps)));
        return;
      }
      setTimeout(step, Math.max(40, 1000 / fps));
    };
    step();
  }

  function bindSpeedpaint() {
    $('bmSpeedpaint')?.addEventListener('click', openSpeedpaint);
    $('speedPlayBtn')?.addEventListener('click', toggleSpeedPlay);
    $('speedRange')?.addEventListener('input', (e) => { stopSpeedPlay(); speedIndex = +e.target.value || 0; drawSpeedFrame(speedIndex); });
    $('speedExportBtn')?.addEventListener('click', exportSpeedpaint);
    $('speedpaintDialog')?.addEventListener('close', stopSpeedPlay);
    document.addEventListener('krea:history', () => {
      // Diferido a tiempo libre para no interrumpir el trazo ni el gesto.
      if (typeof window.requestIdleCallback === 'function') { try { window.requestIdleCallback(() => captureSpeedFrame(), { timeout: 1600 }); return; } catch (e) {} }
      setTimeout(() => captureSpeedFrame(), 120);
    });
    setTimeout(() => { if (K.state.doc) captureSpeedFrame(true); }, 1400);
    // Capturar también al abrir el editor desde inicio
    $('homeContinueBtn')?.addEventListener('click', () => setTimeout(() => captureSpeedFrame(true), 400));
  }

  // =========================================================================
  // Filtros locales
  // =========================================================================
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b); let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) { case r: h = (g - b) / d + (g < b ? 6 : 0); break; case g: h = (b - r) / d + 2; break; default: h = (r - g) / d + 4; }
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    let r, g, b;
    if (s === 0) { r = g = b = l; }
    else {
      const hue2rgb = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s; const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3); g = hue2rgb(p, q, h); b = hue2rgb(p, q, h - 1 / 3);
    }
    return [r * 255, g * 255, b * 255];
  }

  function pixelFilter(layer, fn) {
    // Usa el tamaño real del lienzo de la capa: así funciona igual en la capa
    // completa, en miniaturas 96x96 y en la vista previa reducida.
    const w = layer.canvas.width, h = layer.canvas.height;
    const img = layer.ctx.getImageData(0, 0, w, h); fn(img.data, w, h); layer.ctx.putImageData(img, 0, 0);
  }

  const FILTER_DEFS = [
    { id: 'brightness', name: 'Brillo', group: 'Tonal', desc: 'Ajusta la luminosidad general.', params: [{ k: 'v', label: 'Brillo', min: -100, max: 100, val: 20 }], apply: (l, p) => pixelFilter(l, (d) => { const a = p.v * 2.55; for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] + a, 0, 255); d[i + 1] = clamp(d[i + 1] + a, 0, 255); d[i + 2] = clamp(d[i + 2] + a, 0, 255); } }) },
    { id: 'contrast', name: 'Contraste', group: 'Tonal', desc: 'Aumenta o reduce la diferencia entre luces y sombras.', params: [{ k: 'v', label: 'Contraste', min: -100, max: 100, val: 25 }], apply: (l, p) => pixelFilter(l, (d) => { const f = (259 * (p.v + 255)) / (255 * (259 - p.v)); for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = clamp(f * (d[i + j] - 128) + 128, 0, 255); }) },
    { id: 'hsl', name: 'Tono / Saturación / Luminosidad', group: 'Tonal', desc: 'Ajusta matiz, saturación y luminosidad.', params: [{ k: 'h', label: 'Tono', min: -180, max: 180, val: 0 }, { k: 's', label: 'Saturación', min: -100, max: 100, val: 20 }, { k: 'l', label: 'Luminosidad', min: -100, max: 100, val: 0 }], apply: (l, p) => pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; let [h, s, li] = rgbToHsl(d[i], d[i + 1], d[i + 2]); h = (h + p.h / 360 + 1) % 1; s = clamp(s * (1 + p.s / 100), 0, 1); li = clamp(li + p.l / 100 * 0.5, 0, 1); const rgb = hslToRgb(h, s, li); d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; } }) },
    { id: 'balance', name: 'Balance de color', group: 'Tonal', desc: 'Desplaza los canales rojo, verde y azul.', params: [{ k: 'r', label: 'Rojo', min: -100, max: 100, val: 0 }, { k: 'g', label: 'Verde', min: -100, max: 100, val: 0 }, { k: 'b', label: 'Azul', min: -100, max: 100, val: 0 }], apply: (l, p) => pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] + p.r * 2.55, 0, 255); d[i + 1] = clamp(d[i + 1] + p.g * 2.55, 0, 255); d[i + 2] = clamp(d[i + 2] + p.b * 2.55, 0, 255); } }) },
    { id: 'grayscale', name: 'Escala de grises', group: 'Tonal', desc: 'Convierte a blanco y negro.', params: [], apply: (l) => pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; d[i] = d[i + 1] = d[i + 2] = g; } }) },
    { id: 'invert', name: 'Invertir colores', group: 'Tonal', desc: 'Invierte los canales de color.', params: [], apply: (l) => pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } }) },
    { id: 'sepia', name: 'Sepia', group: 'Tonal', desc: 'Tono cálido de fotografía antigua.', params: [], apply: (l) => pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; d[i] = clamp(r * 0.393 + g * 0.769 + b * 0.189, 0, 255); d[i + 1] = clamp(r * 0.349 + g * 0.686 + b * 0.168, 0, 255); d[i + 2] = clamp(r * 0.272 + g * 0.534 + b * 0.131, 0, 255); } }) },
    { id: 'levels', name: 'Niveles', group: 'Tonal', desc: 'Ajusta el punto negro, el blanco y la gamma por canales.', params: [{ k: 'b', label: 'Negro', min: 0, max: 250, val: 0 }, { k: 'w', label: 'Blanco', min: 5, max: 255, val: 255 }, { k: 'g', label: 'Gamma (%)', min: 10, max: 300, val: 100 }], apply: (l, p) => { const b = Math.max(0, Math.min(250, Math.round(p.b))), w = Math.max(b + 1, Math.min(255, Math.round(p.w))), g = Math.max(0.1, Math.min(3, (+p.g || 100) / 100)); const lut = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) { const t = Math.max(0, Math.min(1, (i - b) / (w - b))); lut[i] = Math.round(255 * Math.pow(t, 1 / g)); } pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; } }); } },
    { id: 'curves', name: 'Curvas', group: 'Tonal', desc: 'Ajusta sombras, medios y luces con una curva suave.', params: [{ k: 's', label: 'Sombras', min: -100, max: 100, val: 0 }, { k: 'm', label: 'Medios', min: -100, max: 100, val: 0 }, { k: 'h', label: 'Luces', min: -100, max: 100, val: 0 }], apply: (l, p) => { const cl = (v) => Math.max(0, Math.min(1, v)); const pts = [[0, 0], [0.25, cl(0.25 + (+p.s || 0) / 100 * 0.22)], [0.5, cl(0.5 + (+p.m || 0) / 100 * 0.3)], [0.75, cl(0.75 + (+p.h || 0) / 100 * 0.22)], [1, 1]]; const lut = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) { const x = i / 255; let k = 0; while (k < pts.length - 2 && x > pts[k + 1][0]) k++; const a = pts[k], b = pts[k + 1]; const t = (x - a[0]) / Math.max(0.0001, b[0] - a[0]); lut[i] = Math.round(cl(a[1] + (b[1] - a[1]) * cl(t)) * 255); } pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; } }); } },
    { id: 'posterize', name: 'Posterizar', group: 'Tonal', desc: 'Reduce el número de niveles por canal.', params: [{ k: 'n', label: 'Niveles', min: 2, max: 16, val: 5 }], apply: (l, p) => pixelFilter(l, (d) => { const n = Math.max(2, Math.round(p.n)); const step = 255 / (n - 1); for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = Math.round(d[i + j] / step) * step; }) },
    { id: 'threshold', name: 'Umbral', group: 'Tonal', desc: 'Blanco y negro puro según el umbral.', params: [{ k: 't', label: 'Umbral', min: 1, max: 254, val: 128 }], apply: (l, p) => pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; const v = lum >= p.t ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; } }) },
    { id: 'gradientmap', name: 'Mapa de degradado', group: 'Tonal', desc: 'Lleva las luces hacia el color actual sobre sombras azuladas.', params: [], apply: (l) => { const [tr, tg, tb] = K.hexToRgb(K.state.color); pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255; d[i] = 12 + (tr - 12) * lum; d[i + 1] = 18 + (tg - 18) * lum; d[i + 2] = 34 + (tb - 34) * lum; } }); } },
    { id: 'gaussian', name: 'Desenfoque gaussiano', group: 'Desenfoque', desc: 'Suaviza toda la capa con un radio ajustable.', params: [{ k: 'r', label: 'Radio', min: 1, max: 80, val: 8 }], apply: (l, p) => { const copy = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height); l.ctx.save(); l.ctx.filter = `blur(${Math.max(0.5, +p.r || 8)}px)`; l.ctx.drawImage(copy, 0, 0); l.ctx.restore(); } },
    { id: 'motion', name: 'Desenfoque de movimiento', group: 'Desenfoque', desc: 'Estela direccional con ángulo y longitud configurables.', params: [{ k: 'r', label: 'Longitud', min: 1, max: 60, val: 12 }, { k: 'a', label: 'Ángulo', min: -180, max: 180, val: 0 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, w, h); l.ctx.save(); l.ctx.translate(w / 2, h / 2); l.ctx.rotate(((+p.a || 0) * Math.PI) / 180); l.ctx.translate(-w / 2, -h / 2); l.ctx.globalAlpha = 1 / 12; for (let i = 0; i < 12; i++) { const dx = (i - 5.5) * ((+p.r || 12) / 11); l.ctx.drawImage(copy, dx, 0); } l.ctx.restore(); } },
    { id: 'lens', name: 'Desenfoque de lente', group: 'Desenfoque', desc: 'Desenfoque suave con mayor radio.', params: [{ k: 'r', label: 'Radio', min: 2, max: 80, val: 12 }], apply: (l, p) => { const copy = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height); l.ctx.save(); l.ctx.filter = `blur(${Math.max(0.5, +p.r || 12)}px)`; l.ctx.drawImage(copy, 0, 0); l.ctx.restore(); } },
    { id: 'mosaic', name: 'Mosaico', group: 'Desenfoque', desc: 'Convierte la imagen en bloques.', params: [{ k: 's', label: 'Tamaño', min: 2, max: 120, val: 16 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const bs = Math.max(2, Math.round(p.s)); const small = K.createCanvas(Math.max(1, Math.ceil(w / bs)), Math.max(1, Math.ceil(h / bs))); const sc = small.getContext('2d'); sc.drawImage(l.canvas, 0, 0, small.width, small.height); l.ctx.clearRect(0, 0, w, h); l.ctx.imageSmoothingEnabled = false; l.ctx.drawImage(small, 0, 0, w, h); l.ctx.imageSmoothingEnabled = true; } },
    { id: 'pixelate', name: 'Pixelar', group: 'Pixelar', desc: 'Píxeles nítidos de gran tamaño.', params: [{ k: 's', label: 'Píxel', min: 2, max: 120, val: 16 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const bs = Math.max(2, Math.round(p.s)); const sw = Math.max(1, Math.round(w / bs)), sh = Math.max(1, Math.round(h / bs)); const full = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, w, h); l.ctx.imageSmoothingEnabled = false; l.ctx.drawImage(full, 0, 0, w, h, 0, 0, sw, sh); l.ctx.drawImage(l.canvas, 0, 0, sw, sh, 0, 0, w, h); l.ctx.imageSmoothingEnabled = true; } },
    { id: 'halftone', name: 'Semitono / trama de puntos', group: 'Estilos', desc: 'Convierte la capa en puntos de trama.', params: [{ k: 's', label: 'Tamaño', min: 3, max: 24, val: 8 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h).data; const bs = Math.max(3, Math.round(p.s)); const out = K.createCanvas(w, h); const oc = out.getContext('2d'); for (let y = 0; y < h; y += bs) for (let x = 0; x < w; x += bs) { let lum = 0, alpha = 0, n = 0; for (let yy = y; yy < Math.min(h, y + bs); yy++) for (let xx = x; xx < Math.min(w, x + bs); xx++) { const i = (yy * w + xx) * 4; const a = img[i + 3] / 255; lum += (img[i] * 0.299 + img[i + 1] * 0.587 + img[i + 2] * 0.114) * a; alpha += a; n++; } if (!n) continue; const av = alpha / n; const lv = (alpha ? lum / alpha : 128) / 255; const r = (bs / 2) * Math.max(0, 1 - lv); if (av > 0.02 && r > 0.25) { oc.fillStyle = `rgba(18,20,26,${av})`; oc.beginPath(); oc.arc(x + bs / 2, y + bs / 2, r, 0, Math.PI * 2); oc.fill(); } } l.ctx.clearRect(0, 0, w, h); l.ctx.drawImage(out, 0, 0); } },
    { id: 'sharpen', name: 'Enfocar (nitidez)', group: 'Desenfoque', desc: 'Aumenta la nitidez de bordes y detalles.', params: [{ k: 'a', label: 'Cantidad', min: 5, max: 100, val: 35 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const src = new Uint8ClampedArray(d); const a = Math.max(0.05, Math.min(1.2, (+p.a || 35) / 75)); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const idx = (y * w + x) * 4; if (src[idx + 3] === 0) continue; for (let c = 0; c < 3; c++) { const center = src[idx + c]; const sum = src[((y - 1) * w + x) * 4 + c] + src[((y + 1) * w + x) * 4 + c] + src[(y * w + x - 1) * 4 + c] + src[(y * w + x + 1) * 4 + c]; d[idx + c] = clamp(center + a * (center * 4 - sum), 0, 255); } } l.ctx.putImageData(img, 0, 0); } },
    { id: 'noise', name: 'Ruido', group: 'Estilos', desc: 'Añade grano aleatorio monocromo o de color.', params: [{ k: 'a', label: 'Intensidad', min: 1, max: 100, val: 25 }, { k: 'm', label: 'Monocromo', type: 'check', val: true, checkLabel: 'Solo escala de grises' }], apply: (l, p) => { const amt = Math.max(1, Math.min(100, +p.a || 25)) * 1.3; pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; if (p.m !== false) { const n = (Math.random() - 0.5) * 2 * amt; d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255); } else { d[i] = clamp(d[i] + (Math.random() - 0.5) * 2 * amt, 0, 255); d[i + 1] = clamp(d[i + 1] + (Math.random() - 0.5) * 2 * amt, 0, 255); d[i + 2] = clamp(d[i + 2] + (Math.random() - 0.5) * 2 * amt, 0, 255); } } }); } },
    { id: 'oil', name: 'Pintura al óleo', group: 'Estilos', desc: 'Aproximación local con posterizado y suavizado.', params: [{ k: 'n', label: 'Pinceladas', min: 3, max: 24, val: 6 }, { k: 'r', label: 'Suavizado', min: 1, max: 12, val: 3 }], apply: (l, p) => { const n = Math.max(3, Math.round(p.n)); const step = 255 / (n - 1); pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = Math.round(d[i + j] / step) * step; }); const copy = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height); l.ctx.save(); l.ctx.filter = `blur(${Math.max(0.5, +p.r || 3)}px)`; l.ctx.drawImage(copy, 0, 0); l.ctx.restore(); } },
    { id: 'emboss', name: 'Relieve HQ (emboss)', group: 'Estilos', desc: 'Relieve por convolución 3×3.', params: [], apply: (l) => { pixelFilter(l, (d, w, h) => { const src = new Uint8ClampedArray(d); const gray = (i) => src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114; const k = [-2, -1, 0, -1, 1, 1, 0, 1, 2]; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const idx = (y * w + x) * 4; if (src[idx + 3] === 0) continue; let v = 0, t = 0; for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) { v += gray(((y + ky) * w + (x + kx)) * 4) * k[t++]; } v = clamp(v + 128, 0, 255); d[idx] = d[idx + 1] = d[idx + 2] = v; } }); } },
    { id: 'reliefhq', name: 'Relieve HQ', group: 'Estilos', desc: 'Relieve con iluminación direccional, ángulo, profundidad y suavizado.', params: [{ k: 'a', label: 'Ángulo', min: -180, max: 180, val: 45 }, { k: 'd', label: 'Profundidad', min: 1, max: 12, val: 4 }, { k: 's', label: 'Suavizado', min: 0, max: 3, val: 1 }], apply: (l, p) => { pixelFilter(l, (d, w, h) => { const src = new Uint8ClampedArray(d); let gray = new Float32Array(w * h); const lum = (i) => src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114; for (let i = 0, px = 0; i < d.length; i += 4, px++) gray[px] = lum(i); const passes = Math.max(0, Math.min(3, Math.round(p.s))); for (let pass = 0; pass < passes; pass++) { const tmp = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; const l = x > 0 ? gray[i - 1] : gray[i], r = x < w - 1 ? gray[i + 1] : gray[i], u = y > 0 ? gray[i - w] : gray[i], dn = y < h - 1 ? gray[i + w] : gray[i]; tmp[i] = (gray[i] * 2 + l + r + u + dn) / 6; } gray = tmp; } const ang = p.a * Math.PI / 180, lx = Math.cos(ang), ly = Math.sin(ang); const depth = p.d; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const idx = (y * w + x) * 4; if (src[idx + 3] === 0) continue; const i = y * w + x; const gx = (gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1]) - (gray[i - w - 1] + 2 * gray[i - 1] + gray[i + w - 1]); const gy = (gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1]) - (gray[i - w - 1] + 2 * gray[i - w] + gray[i - w + 1]); const dir = (gx * lx + gy * ly) / 4; const spec = Math.pow(Math.max(0, dir / 90), 2) * 150; const v = clamp(150 + dir * depth + spec, 0, 255); d[idx] = d[idx + 1] = d[idx + 2] = v; } }); } },
    { id: 'outerOutline', name: 'Trazo exterior', group: 'Estilos', desc: 'Añade un contorno alrededor del contenido (color actual o elegido).', params: [{ k: 's', label: 'Grosor', min: 1, max: 16, val: 3 }, { k: 'c', label: 'Color', type: 'color', val: '#111827' }, { k: 'o', label: 'Opacidad', min: 10, max: 100, val: 100 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const [cr, cg, cb] = K.hexToRgb(p.c || K.state.color); const rad = Math.max(1, Math.round(p.s)); const op = clamp((p.o == null ? 100 : +p.o) / 100, 0.1, 1); const out = new Uint8ClampedArray(d); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const idx = (y * w + x) * 4; if (d[idx + 3] > 32) continue; let near = false; for (let dy = -rad; dy <= rad && !near; dy++) for (let dx = -rad; dx <= rad; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; if (dx * dx + dy * dy > rad * rad) continue; if (d[(ny * w + nx) * 4 + 3] > 64) { near = true; break; } } if (near) { out[idx] = cr; out[idx + 1] = cg; out[idx + 2] = cb; out[idx + 3] = Math.round(255 * op); } } img.data.set(out); l.ctx.putImageData(img, 0, 0); } },
    { id: 'innerOutline', name: 'Trazo interior', group: 'Estilos', desc: 'Colorea el borde interior de las zonas opacas.', params: [{ k: 's', label: 'Grosor', min: 1, max: 16, val: 2 }, { k: 'c', label: 'Color', type: 'color', val: '#111827' }, { k: 'o', label: 'Opacidad', min: 10, max: 100, val: 100 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const [cr, cg, cb] = K.hexToRgb(p.c || K.state.color); const rad = Math.max(1, Math.round(p.s)); const op = clamp((p.o == null ? 100 : +p.o) / 100, 0.1, 1); const out = new Uint8ClampedArray(d); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const idx = (y * w + x) * 4; if (d[idx + 3] <= 64) continue; let edge = false; for (let dy = -rad; dy <= rad && !edge; dy++) for (let dx = -rad; dx <= rad; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) { edge = true; break; } if (dx * dx + dy * dy > rad * rad) continue; if (d[(ny * w + nx) * 4 + 3] <= 48) { edge = true; break; } } if (edge) { out[idx] = Math.round(d[idx] * (1 - op) + cr * op); out[idx + 1] = Math.round(d[idx + 1] * (1 - op) + cg * op); out[idx + 2] = Math.round(d[idx + 2] * (1 - op) + cb * op); } } img.data.set(out); l.ctx.putImageData(img, 0, 0); } },
    { id: 'bevel', name: 'Bisel', group: 'Estilos', desc: 'Relieve con contraste suave.', params: [], apply: (l) => { pixelFilter(l, (d, w, h) => { const src = new Uint8ClampedArray(d); const gray = (i) => src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const idx = (y * w + x) * 4; if (src[idx + 3] === 0) continue; const gx = gray(((y - 1) * w + x + 1) * 4) - gray(((y + 1) * w + x - 1) * 4); const gy = gray(((y + 1) * w + x + 1) * 4) - gray(((y - 1) * w + x - 1) * 4); const v = clamp(128 + (gx + gy) * 0.9, 0, 255); d[idx] = d[idx + 1] = d[idx + 2] = v; } }); } },
    { id: 'lightrays', name: 'Rayos de luz', group: 'Estilos', desc: 'Añade un resplandor radial direccional.', params: [{ k: 's', label: 'Intensidad', min: 10, max: 100, val: 55 }, { k: 'a', label: 'Ángulo', min: -180, max: 180, val: 45 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const a = ((+p.a || 0) * Math.PI) / 180; const cx = w / 2 - Math.cos(a) * w * 0.55, cy = h / 2 - Math.sin(a) * h * 0.55; const g = l.ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 1.25); g.addColorStop(0, `rgba(255,255,255,${p.s / 110})`); g.addColorStop(0.35, `rgba(255,245,210,${p.s / 230})`); g.addColorStop(1, 'rgba(255,255,255,0)'); l.ctx.save(); l.ctx.globalCompositeOperation = 'source-atop'; l.ctx.fillStyle = g; l.ctx.fillRect(0, 0, w, h); l.ctx.restore(); } },
    { id: 'lineart', name: 'Extraer dibujo lineal', group: 'Tonal', desc: 'Detecta bordes y devuelve líneas oscuras sobre blanco.', params: [{ k: 't', label: 'Sensibilidad', min: 20, max: 220, val: 90 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const gray = new Float32Array(w * h); for (let i = 0, px = 0; i < d.length; i += 4, px++) { const a = d[i + 3] / 255; gray[px] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) * a + 255 * (1 - a); } const out = new Uint8ClampedArray(d); const thr = p.t; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const idx = (y * w + x) * 4; const gx = -gray[(y - 1) * w + x - 1] - 2 * gray[y * w + x - 1] - gray[(y + 1) * w + x - 1] + gray[(y - 1) * w + x + 1] + 2 * gray[y * w + x + 1] + gray[(y + 1) * w + x + 1]; const gy = -gray[(y - 1) * w + x - 1] - 2 * gray[(y - 1) * w + x] - gray[(y - 1) * w + x + 1] + gray[(y + 1) * w + x - 1] + 2 * gray[(y + 1) * w + x] + gray[(y + 1) * w + x + 1]; const mag = Math.hypot(gx, gy); const v = mag > thr ? 0 : 255; out[idx] = out[idx + 1] = out[idx + 2] = v; out[idx + 3] = 255; } img.data.set(out); l.ctx.putImageData(img, 0, 0); } },
    { id: 'skew', name: 'Transformación (inclinar)', group: 'Transformaciones', desc: 'Inclina la capa horizontal o verticalmente.', params: [{ k: 's', label: 'Inclinación', min: -45, max: 45, val: 15 }, { k: 'e', label: 'Eje', type: 'select', options: [['h', 'Horizontal'], ['v', 'Vertical']], val: 'h' }], apply: (l, p) => { const copy = K.copyCanvas(l.canvas); const w = l.canvas.width, h = l.canvas.height; l.ctx.clearRect(0, 0, w, h); l.ctx.save(); const t = Math.tan((p.s * Math.PI) / 180); if (p.e === 'v') l.ctx.setTransform(1, 0, t, 1, -t * w / 2, 0); else l.ctx.setTransform(1, t, 0, 1, 0, -t * h / 2); l.ctx.drawImage(copy, 0, 0); l.ctx.restore(); } },
    { id: 'blur', name: 'Desenfoque suave', group: 'Desenfoque', desc: 'Desenfoca toda la capa con un radio ajustable.', params: [{ k: 'r', label: 'Radio', min: 1, max: 24, val: 4 }], apply: (l, p) => { const copy = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height); l.ctx.save(); l.ctx.filter = `blur(${Math.max(0.5, +p.r || 4)}px)`; l.ctx.drawImage(copy, 0, 0); l.ctx.restore(); } },
    { id: 'radialblur', name: 'Desenfoque radial', group: 'Desenfoque', desc: 'Difumina desde el punto central hacia fuera, como zoom en movimiento.', params: [{ k: 'a', label: 'Intensidad', min: 1, max: 40, val: 12 }, { k: 'x', label: 'Centro X', min: 0, max: 100, val: 50 }, { k: 'y', label: 'Centro Y', min: 0, max: 100, val: 50 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const k = Math.max(1, Math.min(40, Math.round(p.a || 12))); const steps = Math.max(3, Math.min(14, Math.round(k / 2.2))); const tmp = K.createCanvas(w, h); const tc = tmp.getContext('2d'); tc.drawImage(l.canvas, 0, 0); l.ctx.clearRect(0, 0, w, h); l.ctx.save(); l.ctx.globalAlpha = 1 / steps; const maxS = 1 + k * 0.018; const cx = w * clamp((p.x == null ? 50 : +p.x) / 100, 0, 1), cy = h * clamp((p.y == null ? 50 : +p.y) / 100, 0, 1); for (let i = 0; i < steps; i++) { const sc = 1 + (maxS - 1) * (i / Math.max(1, steps - 1)); l.ctx.save(); l.ctx.translate(cx, cy); l.ctx.scale(sc, sc); l.ctx.translate(-cx, -cy); l.ctx.drawImage(tmp, 0, 0); l.ctx.restore(); } l.ctx.restore(); } },
    { id: 'chromatic', name: 'Aberración cromática', group: 'Estilos', desc: 'Separa los canales rojo y azul para un efecto de lente.', params: [{ k: 's', label: 'Separación', min: 1, max: 40, val: 6 }, { k: 'a', label: 'Ángulo', min: -180, max: 180, val: 0 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const src = new Uint8ClampedArray(d); const sh = Math.max(1, Math.round(p.s || 6)); const ang = ((+p.a || 0) * Math.PI) / 180; const dx = Math.round(Math.cos(ang) * sh), dy = Math.round(Math.sin(ang) * sh); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; const rx = Math.max(0, Math.min(w - 1, x - dx)), ry = Math.max(0, Math.min(h - 1, y - dy)); const bx = Math.max(0, Math.min(w - 1, x + dx)), by = Math.max(0, Math.min(h - 1, y + dy)); d[i] = src[(ry * w + rx) * 4]; d[i + 2] = src[(by * w + bx) * 4 + 2]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'glow', name: 'Resplandor', group: 'Estilos', desc: 'Añade un halo luminoso alrededor del dibujo.', params: [{ k: 'r', label: 'Radio', min: 1, max: 30, val: 10 }, { k: 'i', label: 'Intensidad', min: 10, max: 100, val: 60 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); l.ctx.save(); l.ctx.globalCompositeOperation = 'lighter'; l.ctx.globalAlpha = Math.max(0.05, Math.min(1, (+p.i || 60) / 100)); l.ctx.filter = `blur(${Math.max(1, +p.r || 10)}px) brightness(1.35)`; l.ctx.drawImage(copy, 0, 0); l.ctx.restore(); } },
    { id: 'vignette', name: 'Viñeta', group: 'Estilos', desc: 'Oscurece las esquinas de la capa con un degradado radial.', params: [{ k: 'i', label: 'Intensidad', min: 5, max: 100, val: 55 }, { k: 'w', label: 'Extensión', min: 10, max: 100, val: 60 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const r = Math.max(w, h) * 0.72; const g = l.ctx.createRadialGradient(w / 2, h / 2, r * Math.max(0.05, (+p.w || 60) / 100), w / 2, h / 2, r); g.addColorStop(0, 'rgba(0,0,0,0)'); const a = Math.max(0.05, Math.min(1, (+p.i || 55) / 100)); g.addColorStop(1, `rgba(0,0,0,${a})`); l.ctx.save(); l.ctx.globalCompositeOperation = 'source-atop'; l.ctx.fillStyle = g; l.ctx.fillRect(0, 0, w, h); l.ctx.restore(); } },
    { id: 'tint', name: 'Tinte de color', group: 'Tonal', desc: 'Tiñe la capa con el color actual manteniendo las luces y sombras.', params: [{ k: 'a', label: 'Cantidad', min: 5, max: 100, val: 45 }], apply: (l, p) => { const [tr, tg, tb] = K.hexToRgb(K.state.color); const a = Math.max(0.05, Math.min(1, (+p.a || 45) / 100)); pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255; const r = tr * lum, g = tg * lum, b = tb * lum; d[i] = clamp(d[i] * (1 - a) + r * a, 0, 255); d[i + 1] = clamp(d[i + 1] * (1 - a) + g * a, 0, 255); d[i + 2] = clamp(d[i + 2] * (1 - a) + b * a, 0, 255); } }); } },
    { id: 'softfocus', name: 'Enfoque suave', group: 'Desenfoque', desc: 'Mezcla la capa con una copia desenfocada para un brillo suave.', params: [{ k: 'r', label: 'Radio', min: 1, max: 30, val: 8 }, { k: 'a', label: 'Intensidad', min: 5, max: 100, val: 55 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const src = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, w, h); l.ctx.drawImage(src, 0, 0); l.ctx.save(); l.ctx.globalCompositeOperation = 'screen'; l.ctx.globalAlpha = clamp((+p.a || 55) / 100, 0.05, 1); l.ctx.filter = `blur(${Math.max(0.5, +p.r || 8)}px)`; l.ctx.drawImage(src, 0, 0); l.ctx.restore(); } },
    { id: 'wave', name: 'Onda', group: 'Distorsión', desc: 'Ondula la imagen con un desplazamiento senoidal.', params: [{ k: 'a', label: 'Amplitud', min: 1, max: 40, val: 10 }, { k: 'w', label: 'Longitud de onda', min: 8, max: 120, val: 40 }, { k: 'd', label: 'Dirección', type: 'select', options: [['h', 'Horizontal'], ['v', 'Vertical']], val: 'h' }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const amp = Math.max(1, +p.a || 10), len = Math.max(8, +p.w || 40); if (p.d === 'v') { for (let x = 0; x < w; x++) { const shift = Math.round(Math.sin((x / len) * Math.PI * 2) * amp); for (let y = 0; y < h; y++) { const sy = Math.max(0, Math.min(h - 1, y - shift)); const di = (y * w + x) * 4, si = (sy * w + x) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } } } else { for (let y = 0; y < h; y++) { const shift = Math.round(Math.sin((y / len) * Math.PI * 2) * amp); for (let x = 0; x < w; x++) { const sx = Math.max(0, Math.min(w - 1, x - shift)); const di = (y * w + x) * 4, si = (y * w + sx) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } } } l.ctx.putImageData(img, 0, 0); } },
    { id: 'twirl', name: 'Torbellino', group: 'Distorsión', desc: 'Gira los píxeles alrededor del centro con intensidad ajustable.', params: [{ k: 'a', label: 'Ángulo', min: -180, max: 180, val: 70 }, { k: 'r', label: 'Radio', min: 10, max: 100, val: 55 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const cx = w / 2, cy = h / 2, maxR = Math.min(w, h) * Math.max(0.1, Math.min(1, (+p.r || 55) / 100)); const ang = ((+p.a || 70) * Math.PI) / 180; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy); if (dist >= maxR) continue; const k = (1 - dist / maxR); const th = Math.atan2(dy, dx) + ang * k * k; const sx = Math.max(0, Math.min(w - 1, Math.round(cx + Math.cos(th) * dist))), sy = Math.max(0, Math.min(h - 1, Math.round(cy + Math.sin(th) * dist))); const di = (y * w + x) * 4, si = (sy * w + sx) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'perspective', name: 'Perspectiva', group: 'Transformaciones', desc: 'Deforma la capa en perspectiva vertical u horizontal.', params: [{ k: 'v', label: 'Vertical', min: -60, max: 60, val: 26 }, { k: 'h', label: 'Horizontal', min: -60, max: 60, val: 0 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, w, h); const kv = (+p.v || 0) / 100, kh = (+p.h || 0) / 100; const strips = Math.min(h, 180); const sh = Math.max(1, Math.ceil(h / strips)); for (let y0 = 0; y0 < h; y0 += sh) { const y1 = Math.min(h, y0 + sh); const t = ((y0 + y1) / 2 / h - 0.5) * 2; const sc = Math.max(0.35, 1 + kv * t * 1.2); const srcW = w / sc; const sx = (w - srcW) / 2 + kh * t * (w * 0.35); l.ctx.drawImage(copy, sx, y0, srcW, y1 - y0, 0, y0, w, y1 - y0); } } }
  ];

  // Filtros adicionales de ibisPaint (Etapa 3): opciones completas y grupos
  // Ajustar color, Desenfoque, Pixelar, Estilos, Dibujar y Transformar.
  FILTER_DEFS.push(
    { id: 'brightcontrast', name: 'Brillo y contraste', group: 'Tonal', desc: 'Ajusta brillo y contraste a la vez.', params: [{ k: 'b', label: 'Brillo', min: -100, max: 100, val: 0 }, { k: 'c', label: 'Contraste', min: -100, max: 100, val: 25 }], apply: (l, p) => pixelFilter(l, (d) => { const f = (259 * ((+p.c || 0) + 255)) / (255 * (259 - (+p.c || 0))); const a = (+p.b || 0) * 2.55; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = clamp(f * (d[i + j] - 128) + 128 + a, 0, 255); }) },
    { id: 'edgedetect', name: 'Buscar bordes', group: 'Tonal', desc: 'Detecta los bordes de la capa.', params: [{ k: 's', label: 'Fuerza', min: 1, max: 100, val: 50 }, { k: 'w', label: 'Fondo blanco', type: 'check', val: false, checkLabel: 'Líneas negras sobre blanco' }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const gray = new Float32Array(w * h); for (let i = 0, px = 0; i < d.length; i += 4, px++) gray[px] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) * (d[i + 3] / 255); const out = new Uint8ClampedArray(d); const st = Math.max(1, +p.s || 50); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const idx = (y * w + x) * 4; const gx = -gray[(y - 1) * w + x - 1] - 2 * gray[y * w + x - 1] - gray[(y + 1) * w + x - 1] + gray[(y - 1) * w + x + 1] + 2 * gray[y * w + x + 1] + gray[(y + 1) * w + x + 1]; const gy = -gray[(y - 1) * w + x - 1] - 2 * gray[(y - 1) * w + x] - gray[(y - 1) * w + x + 1] + gray[(y + 1) * w + x - 1] + 2 * gray[(y + 1) * w + x] + gray[(y + 1) * w + x + 1]; const mag = Math.min(255, Math.hypot(gx, gy) * st / 40); if (p.w) { const v = 255 - Math.round(mag); out[idx] = v; out[idx + 1] = v; out[idx + 2] = v; out[idx + 3] = 255; } else { out[idx] = 0; out[idx + 1] = 0; out[idx + 2] = 0; out[idx + 3] = Math.round(mag); } } img.data.set(out); l.ctx.putImageData(img, 0, 0); } },
    { id: 'replacecolor', name: 'Reemplazar color', group: 'Tonal', desc: 'Cambia los tonos cercanos por el color actual.', params: [{ k: 'h', label: 'Tono objetivo', min: 0, max: 360, val: 0 }, { k: 't', label: 'Tolerancia', min: 5, max: 90, val: 30 }], apply: (l, p) => { const [rr, gg, bb] = K.hexToRgb(K.state.color); const rh = rgbToHsl(rr, gg, bb); const th = (+p.h || 0) / 360; const tol = Math.max(0.02, (+p.t || 30) / 360 * 1.6); pixelFilter(l, (d) => { for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; const [hh, ss, ll] = rgbToHsl(d[i], d[i + 1], d[i + 2]); if (ss < 0.05) continue; let dh = Math.abs(hh - th); dh = Math.min(dh, 1 - dh); if (dh > tol) continue; const rgb = hslToRgb(rh[0], clamp(Math.max(ss, rh[1] * 0.5), 0, 1), clamp(ll * 0.7 + rh[2] * 0.3, 0, 1)); d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; } }); } },
    { id: 'spinblur', name: 'Desenfoque de giro', group: 'Desenfoque', desc: 'Gira y mezcla copias alrededor del centro.', params: [{ k: 'a', label: 'Ángulo', min: 1, max: 120, val: 18 }, { k: 'r', label: 'Radio', min: 10, max: 100, val: 75 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); const cx = w / 2, cy = h / 2; const steps = 14; const total = ((+p.a || 18) * Math.PI) / 180 * clamp((+p.r || 75) / 100, 0.2, 1.6); l.ctx.clearRect(0, 0, w, h); l.ctx.save(); l.ctx.globalAlpha = 1 / steps; for (let i = 0; i < steps; i++) { const ang = -total / 2 + total * i / (steps - 1); l.ctx.save(); l.ctx.translate(cx, cy); l.ctx.rotate(ang); l.ctx.drawImage(copy, -cx, -cy); l.ctx.restore(); } l.ctx.restore(); } },
    { id: 'frosted', name: 'Vidrio esmerilado', group: 'Desenfoque', desc: 'Bloques suavizados como cristal esmerilado.', params: [{ k: 's', label: 'Tamaño', min: 2, max: 60, val: 10 }, { k: 'r', label: 'Suavizado', min: 0, max: 16, val: 3 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const bs = Math.max(2, Math.round(+p.s || 10)); const sw = Math.max(1, Math.ceil(w / bs)), sh = Math.max(1, Math.ceil(h / bs)); const small = K.createCanvas(sw, sh); const sc = small.getContext('2d'); sc.drawImage(l.canvas, 0, 0, sw, sh); const tmp = K.createCanvas(w, h); const tc = tmp.getContext('2d'); tc.imageSmoothingEnabled = false; tc.drawImage(small, 0, 0, w, h); l.ctx.clearRect(0, 0, w, h); l.ctx.save(); const r = +p.r || 0; if (r > 0) l.ctx.filter = `blur(${r}px)`; l.ctx.drawImage(tmp, 0, 0); l.ctx.restore(); } },
    { id: 'innerglow', name: 'Brillo interior', group: 'Estilos', desc: 'Ilumina los bordes interiores del dibujo.', params: [{ k: 'r', label: 'Radio', min: 1, max: 40, val: 8 }, { k: 'i', label: 'Intensidad', min: 10, max: 100, val: 55 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); l.ctx.save(); l.ctx.globalCompositeOperation = 'source-atop'; l.ctx.globalAlpha = clamp((+p.i || 55) / 100, 0.05, 1); l.ctx.filter = `blur(${Math.max(1, +p.r || 8)}px)`; l.ctx.drawImage(copy, 0, 0); l.ctx.restore(); } },
    { id: 'dropshadow', name: 'Sombra paralela', group: 'Estilos', desc: 'Añade una sombra desplazada detrás del contenido.', params: [{ k: 'd', label: 'Distancia', min: 1, max: 50, val: 8 }, { k: 'a', label: 'Ángulo', min: -180, max: 180, val: 45 }, { k: 'b', label: 'Desenfoque', min: 0, max: 24, val: 4 }, { k: 'o', label: 'Opacidad', min: 10, max: 100, val: 65 }, { k: 'c', label: 'Color', type: 'color', val: '#000000' }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); const sh = K.createCanvas(w, h); const sc = sh.getContext('2d'); const ang = ((+p.a || 45) * Math.PI) / 180; const dist = +p.d || 8; sc.drawImage(copy, Math.cos(ang) * dist, Math.sin(ang) * dist); sc.globalCompositeOperation = 'source-in'; sc.fillStyle = p.c || '#000000'; sc.fillRect(0, 0, w, h); l.ctx.clearRect(0, 0, w, h); l.ctx.save(); l.ctx.globalAlpha = clamp((+p.o || 65) / 100, 0.1, 1); const blurR = +p.b || 0; if (blurR > 0) l.ctx.filter = `blur(${blurR}px)`; l.ctx.drawImage(sh, 0, 0); l.ctx.restore(); l.ctx.drawImage(copy, 0, 0); } },
    { id: 'bevelouter', name: 'Bisel exterior', group: 'Estilos', desc: 'Relieve direccional sobre los bordes.', params: [{ k: 's', label: 'Tamaño', min: 1, max: 12, val: 3 }, { k: 'd', label: 'Profundidad', min: 1, max: 10, val: 3 }, { k: 'a', label: 'Ángulo', min: -180, max: 180, val: 45 }], apply: (l, p) => pixelFilter(l, (d, w, h) => { const src = new Uint8ClampedArray(d); const ang = ((+p.a || 45) * Math.PI) / 180; const dist = Math.max(1, Math.round(+p.s || 3)); const dx = Math.round(Math.cos(ang) * dist), dy = Math.round(Math.sin(ang) * dist); const lum = (i) => src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (src[i + 3] === 0) continue; const nx = Math.max(0, Math.min(w - 1, x - dx)), ny = Math.max(0, Math.min(h - 1, y - dy)); const diff = lum(i) - lum((ny * w + nx) * 4); const v = clamp(128 + diff * (+p.d || 3) * 4, 0, 255); d[i] = d[i + 1] = d[i + 2] = v; } }) },
    { id: 'satin', name: 'Satinado', group: 'Estilos', desc: 'Brillo sedoso diagonal sobre el contenido.', params: [{ k: 'i', label: 'Intensidad', min: 10, max: 100, val: 45 }, { k: 'a', label: 'Ángulo', min: -180, max: 180, val: 45 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; l.ctx.save(); l.ctx.globalCompositeOperation = 'source-atop'; l.ctx.globalAlpha = clamp((+p.i || 45) / 100, 0.05, 1); l.ctx.translate(w / 2, h / 2); l.ctx.rotate(((+p.a || 45) * Math.PI) / 180); const g = l.ctx.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.35, 'rgba(255,255,255,0.75)'); g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(0.72, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); l.ctx.fillStyle = g; l.ctx.fillRect(-w * 1.5, -h * 1.5, w * 3, h * 3); l.ctx.restore(); } },
    { id: 'droplet', name: 'Gota de agua', group: 'Distorsión', desc: 'Amplía o reduce el centro como una lente de agua.', params: [{ k: 's', label: 'Tamaño', min: 2, max: 60, val: 16 }, { k: 'f', label: 'Fuerza', min: -100, max: 100, val: 60 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const cx = w / 2, cy = h / 2; const R = Math.min(w, h) * clamp((+p.s || 16) / 100, 0.02, 0.6); const k = (+p.f || 0) / 100; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = y - cy; const dist = Math.hypot(dx, dy); if (dist >= R) continue; const t = dist / R; const sc = 1 + k * 1.3 * (1 - t) * (1 - t); const sx = Math.round(cx + dx / sc), sy = Math.round(cy + dy / sc); if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue; const di = (y * w + x) * 4, si = (sy * w + sx) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'wetedge', name: 'Borde húmedo', group: 'Estilos', desc: 'Oscurece los bordes del contenido como acuarela húmeda.', params: [{ k: 's', label: 'Grosor', min: 1, max: 16, val: 3 }, { k: 'i', label: 'Intensidad', min: 10, max: 100, val: 60 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const src = new Uint8ClampedArray(d); const dist = Math.max(1, Math.round(+p.s || 3)); const k = clamp((+p.i || 60) / 100, 0.05, 1); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i4 = (y * w + x) * 4; const a = src[i4 + 3]; if (a < 8) continue; const x1 = Math.min(w - 1, x + dist), y1 = Math.min(h - 1, y + dist), x0 = Math.max(0, x - dist), y0 = Math.max(0, y - dist); const n = (src[(y * w + x1) * 4 + 3] + src[(y1 * w + x) * 4 + 3] + src[(y * w + x0) * 4 + 3] + src[(y0 * w + x) * 4 + 3]) / 1020; const f = 1 - clamp(1 - n, 0, 1) * k * 0.65; d[i4] *= f; d[i4 + 1] *= f; d[i4 + 2] *= f; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'bloom', name: 'Bloom', group: 'Estilos', desc: 'Resplandor luminoso en las zonas claras.', params: [{ k: 'r', label: 'Radio', min: 1, max: 50, val: 10 }, { k: 'i', label: 'Intensidad', min: 10, max: 100, val: 70 }, { k: 't', label: 'Umbral', min: 0, max: 255, val: 180 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); const b = K.createCanvas(w, h); const bc = b.getContext('2d'); bc.drawImage(copy, 0, 0); const id = bc.getImageData(0, 0, w, h); const dd = id.data; const thr = +p.t || 0; for (let i = 0; i < dd.length; i += 4) { const lum = dd[i] * 0.299 + dd[i + 1] * 0.587 + dd[i + 2] * 0.114; if (lum < thr || dd[i + 3] === 0) dd[i + 3] = 0; } bc.putImageData(id, 0, 0); l.ctx.save(); l.ctx.globalCompositeOperation = 'screen'; l.ctx.globalAlpha = clamp((+p.i || 70) / 100, 0.05, 1); l.ctx.filter = `blur(${Math.max(1, +p.r || 10)}px)`; l.ctx.drawImage(b, 0, 0); l.ctx.restore(); } },
    { id: 'glitch', name: 'Glitch', group: 'Estilos', desc: 'Desplaza bandas y separa canales RGB.', params: [{ k: 's', label: 'Desplazamiento', min: 1, max: 80, val: 12 }, { k: 'b', label: 'Bandas', min: 2, max: 30, val: 7 }, { k: 'c', label: 'Separación RGB', min: 0, max: 30, val: 8 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const copy = K.copyCanvas(l.canvas); l.ctx.clearRect(0, 0, w, h); const bands = Math.max(2, Math.round(+p.b || 7)); const bh = h / bands; for (let i = 0; i < bands; i++) { const seed = Math.sin(i * 12.9898 + 3.17) * 43758.5453; const rnd = seed - Math.floor(seed); const shift = Math.round((rnd - 0.5) * 2 * (+p.s || 12) * (i % 2 ? 1 : -1)); l.ctx.drawImage(copy, 0, Math.floor(i * bh), w, Math.ceil(bh), shift, Math.floor(i * bh), w, Math.ceil(bh)); } if ((+p.c || 0) > 0) { const id = l.ctx.getImageData(0, 0, w, h); const dd = id.data; const src = new Uint8ClampedArray(dd); const sh = Math.max(1, Math.round(p.c)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; dd[i] = src[(y * w + Math.max(0, x - sh)) * 4]; dd[i + 2] = src[(y * w + Math.min(w - 1, x + sh)) * 4 + 2]; } l.ctx.putImageData(id, 0, 0); } } },
    { id: 'retro', name: 'Juego retro', group: 'Estilos', desc: 'Colores posterizados con saturación y viñeta.', params: [{ k: 'n', label: 'Niveles', min: 2, max: 8, val: 4 }, { k: 'v', label: 'Viñeta', min: 0, max: 100, val: 45 }, { k: 's', label: 'Saturación', min: -100, max: 100, val: 20 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const d = img.data; const n = Math.max(2, Math.round(+p.n || 4)); const step = 255 / (n - 1); const cx = w / 2, cy = h / 2, maxR = Math.hypot(cx, cy); const vk = clamp((+p.v || 0) / 100, 0, 1); const sat = 1 + (+p.s || 0) / 100; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] === 0) continue; const [hh, ss, ll] = rgbToHsl(d[i], d[i + 1], d[i + 2]); const rgb = hslToRgb(hh, clamp(ss * sat, 0, 1), ll); const edge = clamp(Math.hypot(x - cx, y - cy) / maxR, 0, 1); const f = 1 - vk * edge * edge * 0.85; for (let j = 0; j < 3; j++) d[i + j] = clamp(Math.round(rgb[j] / step) * step * f, 0, 255); } l.ctx.putImageData(img, 0, 0); } },
    { id: 'chrome', name: 'Cromo', group: 'Estilos', desc: 'Brillo metálico tipo cromo.', params: [{ k: 'i', label: 'Intensidad', min: 10, max: 100, val: 70 }, { k: 'w', label: 'Ancho de banda', min: 10, max: 100, val: 50 }], apply: (l, p) => pixelFilter(l, (d) => { const k = clamp((+p.i || 70) / 100, 0.05, 1); const wd = clamp((+p.w || 50) / 100, 0.1, 1); for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255; const v = 0.5 + 0.5 * Math.sin((lum * wd * 2.2 + 0.15) * Math.PI * 2); const cr = v * 220 + 20, cg = v * 235 + 20, cb = v * 255 + 20; d[i] = clamp(d[i] * (1 - k) + cr * k, 0, 255); d[i + 1] = clamp(d[i + 1] * (1 - k) + cg * k, 0, 255); d[i + 2] = clamp(d[i + 2] * (1 - k) + cb * k, 0, 255); } }) },
    { id: 'crystallize', name: 'Cristalizar', group: 'Pixelar', desc: 'Convierte la imagen en facetas irregulares.', params: [{ k: 's', label: 'Tamaño', min: 3, max: 50, val: 10 }, { k: 'j', label: 'Variación', min: 0, max: 100, val: 55 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const bs = Math.max(3, Math.round(+p.s || 10)); const jit = clamp((+p.j || 0) / 100, 0, 1); for (let by = 0; by < h; by += bs) for (let bx = 0; bx < w; bx += bs) { const s1 = Math.sin(bx * 0.137 + by * 0.291 + 1.7) * 43758.5453, r1 = s1 - Math.floor(s1); const s2 = Math.sin(bx * 0.311 - by * 0.173 + 5.3) * 43758.5453, r2 = s2 - Math.floor(s2); const sx = Math.min(w - 1, Math.max(0, Math.round(bx + bs / 2 + (r1 - 0.5) * bs * jit))); const sy = Math.min(h - 1, Math.max(0, Math.round(by + bs / 2 + (r2 - 0.5) * bs * jit))); const si = (sy * w + sx) * 4; for (let y = by; y < Math.min(h, by + bs); y++) for (let x = bx; x < Math.min(w, bx + bs); x++) { const di = (y * w + x) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } } l.ctx.putImageData(img, 0, 0); } },
    { id: 'hexpixel', name: 'Pixelado hexagonal', group: 'Pixelar', desc: 'Píxeles con celdas hexagonales.', params: [{ k: 's', label: 'Tamaño', min: 3, max: 50, val: 12 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const size = Math.max(3, +p.s || 12); const rt3 = Math.sqrt(3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = (rt3 / 3 * x - y / 3) / size, r = (2 / 3 * y) / size; let xc = q, zc = r, yc = -q - r; let rx = Math.round(xc), ry = Math.round(yc), rz = Math.round(zc); const xd = Math.abs(rx - xc), yd = Math.abs(ry - yc), zd = Math.abs(rz - zc); if (xd > yd && xd > zd) rx = -ry - rz; else if (yd > zd) ry = -rx - rz; else rz = -rx - ry; const cx = Math.round(size * rt3 * (rx + rz / 2)), cy = Math.round(size * 1.5 * rz); const sx = Math.max(0, Math.min(w - 1, cx)), sy = Math.max(0, Math.min(h - 1, cy)); const si = (sy * w + sx) * 4, di = (y * w + x) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'pointillize', name: 'Puntillize', group: 'Pixelar', desc: 'Convierte la capa en puntos de color.', params: [{ k: 's', label: 'Tamaño', min: 1, max: 20, val: 5 }, { k: 'd', label: 'Densidad', min: 10, max: 100, val: 85 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = img.data; l.ctx.clearRect(0, 0, w, h); const bs = Math.max(2, Math.round(+p.s || 5) * 2); const dens = clamp((+p.d || 85) / 100, 0.1, 1); for (let gy = 0; gy < h + bs; gy += bs) for (let gx = 0; gx < w + bs; gx += bs) { const s1 = Math.sin(gx * 0.17 + gy * 0.23 + 2.1) * 43758.5453, r1 = s1 - Math.floor(s1); if (r1 > dens) continue; const s2 = Math.sin(gx * 0.31 - gy * 0.19 + 4.2) * 43758.5453, r2 = s2 - Math.floor(s2); const s3 = Math.sin(gx * 0.11 + gy * 0.37 + 7.7) * 43758.5453, r3 = s3 - Math.floor(s3); const x = Math.min(w - 1, Math.max(0, Math.round(gx + (r2 - 0.5) * bs))); const y = Math.min(h - 1, Math.max(0, Math.round(gy + (r3 - 0.5) * bs))); const si = (y * w + x) * 4; l.ctx.fillStyle = `rgba(${src[si]},${src[si + 1]},${src[si + 2]},${(src[si + 3] / 255) * 0.92})`; l.ctx.beginPath(); l.ctx.arc(x, y, bs * (0.28 + r2 * 0.22), 0, Math.PI * 2); l.ctx.fill(); } } },
    { id: 'fisheye', name: 'Lente ojo de pez', group: 'Transformaciones', desc: 'Distorsiona como una lente ojo de pez.', params: [{ k: 'f', label: 'Fuerza', min: -100, max: 100, val: 60 }, { k: 'r', label: 'Radio', min: 10, max: 100, val: 75 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const cx = w / 2, cy = h / 2; const R = Math.min(w, h) / 2 * clamp((+p.r || 75) / 100, 0.1, 1.5); const k = (+p.f || 0) / 100; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = y - cy; const dist = Math.hypot(dx, dy); if (dist >= R) continue; const dn = dist / R; const fac = Math.pow(Math.max(dn, 1e-6), 1 + k * 0.9) / Math.max(dn, 1e-6); const sx = Math.max(0, Math.min(w - 1, Math.round(cx + dx * fac))); const sy = Math.max(0, Math.min(h - 1, Math.round(cy + dy * fac))); const di = (y * w + x) * 4, si = (sy * w + sx) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'ripple', name: 'Ondulación', group: 'Transformaciones', desc: 'Ondas circulares desde el centro.', params: [{ k: 'a', label: 'Amplitud', min: 1, max: 40, val: 8 }, { k: 'f', label: 'Frecuencia', min: 1, max: 12, val: 4 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy); const amp = +p.a || 8, freq = +p.f || 4; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = y - cy; const dist = Math.hypot(dx, dy); if (dist < 1) continue; const wave = Math.sin((dist / maxD) * freq * Math.PI * 2) * amp; const fac = (dist + wave) / dist; const sx = Math.round(cx + dx * fac), sy = Math.round(cy + dy * fac); if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue; const di = (y * w + x) * 4, si = (sy * w + sx) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'polar', name: 'Coordenadas polares', group: 'Transformaciones', desc: 'Convierte entre coordenadas rectangulares y polares.', params: [{ k: 'm', label: 'Modo', type: 'select', options: [['r2p', 'Rectangular a polar'], ['p2r', 'Polar a rectangular']], val: 'r2p' }, { k: 'a', label: 'Rotación', min: -180, max: 180, val: 0 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const cx = w / 2, cy = h / 2, maxR = Math.max(w, h) / 2; const rot = ((+p.a || 0) * Math.PI) / 180; const sample = (sx, sy) => { sx = ((Math.round(sx) % w) + w) % w; sy = Math.max(0, Math.min(h - 1, Math.round(sy))); return (sy * w + sx) * 4; }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let si; if (p.m === 'p2r') { const theta = (x / w) * Math.PI * 2 + rot; const rad = (y / h) * maxR; si = sample(cx + Math.cos(theta) * rad, cy + Math.sin(theta) * rad); } else { const dx = x - cx, dy = y - cy; let theta = Math.atan2(dy, dx) + rot; theta = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); const rad = Math.hypot(dx, dy) / maxR; si = sample(theta / (Math.PI * 2) * w, clamp(rad, 0, 1) * (h - 1)); } const di = (y * w + x) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'expand', name: 'Expansión', group: 'Transformaciones', desc: 'Expande o contrae desde el centro.', params: [{ k: 'f', label: 'Cantidad', min: -100, max: 100, val: 40 }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const img = l.ctx.getImageData(0, 0, w, h); const src = new Uint8ClampedArray(img.data); const d = img.data; const cx = w / 2, cy = h / 2; const maxR = Math.hypot(cx, cy); const k = (+p.f || 0) / 100; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = y - cy; const dist = Math.hypot(dx, dy); if (dist < 1) continue; const dn = Math.min(1, dist / maxR); const r2 = dist + k * maxR * Math.sin(Math.PI * dn) * 0.35; const fac = r2 / dist; const sx = Math.max(0, Math.min(w - 1, Math.round(cx + dx * fac))); const sy = Math.max(0, Math.min(h - 1, Math.round(cy + dy * fac))); const di = (y * w + x) * 4, si = (sy * w + sx) * 4; d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = src[si + 3]; } l.ctx.putImageData(img, 0, 0); } },
    { id: 'clouds', name: 'Nubes', group: 'Dibujar', desc: 'Añade nubes procedurales del color elegido.', params: [{ k: 'd', label: 'Densidad', min: 1, max: 100, val: 50 }, { k: 's', label: 'Escala', min: 4, max: 64, val: 18 }, { k: 'o', label: 'Opacidad', min: 10, max: 100, val: 55 }, { k: 'c', label: 'Color', type: 'color', val: '#3b82f6' }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const sc = Math.max(4, +p.s || 18); const small = K.createCanvas(Math.max(8, Math.round(w / sc)), Math.max(8, Math.round(h / sc))); const ctx = small.getContext('2d'); const sw = small.width, sh = small.height; const [rr, gg, bb] = K.hexToRgb(p.c || K.state.color); const dens = clamp((+p.d || 50) / 100, 0.05, 1); const puffs = Math.round(sw * sh * dens * 0.06) + 12; for (let i = 0; i < puffs; i++) { const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453, r1 = s1 - Math.floor(s1); const s2 = Math.sin(i * 7.233 + 3.1) * 43758.5453, r2 = s2 - Math.floor(s2); const x = r1 * sw, y = r2 * sh, rad = Math.max(2, (0.12 + r2 * 0.22) * Math.max(sw, sh)); const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(${rr},${gg},${bb},0.95)`); g.addColorStop(0.55, `rgba(${rr},${gg},${bb},0.45)`); g.addColorStop(1, `rgba(${rr},${gg},${bb},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); } l.ctx.save(); l.ctx.globalAlpha = clamp((+p.o || 55) / 100, 0.05, 1); l.ctx.imageSmoothingEnabled = true; l.ctx.drawImage(small, 0, 0, w, h); l.ctx.restore(); } },
    { id: 'speedlines', name: 'Línea de velocidad', group: 'Dibujar', desc: 'Líneas radiales de manga hacia el centro.', params: [{ k: 'd', label: 'Densidad', min: 1, max: 100, val: 55 }, { k: 'x', label: 'Centro X', min: 0, max: 100, val: 50 }, { k: 'y', label: 'Centro Y', min: 0, max: 100, val: 50 }, { k: 'o', label: 'Opacidad', min: 20, max: 100, val: 85 }, { k: 'c', label: 'Color', type: 'color', val: '#111111' }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const cx = w * clamp((p.x == null ? 50 : +p.x) / 100, 0, 1), cy = h * clamp((p.y == null ? 50 : +p.y) / 100, 0, 1); const maxR = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)); const count = Math.round(12 + (+p.d || 55) * 0.6); const [rr, gg, bb] = K.hexToRgb(p.c || '#111111'); l.ctx.save(); l.ctx.globalAlpha = clamp((+p.o || 85) / 100, 0.1, 1); l.ctx.fillStyle = `rgb(${rr},${gg},${bb})`; for (let i = 0; i < count; i++) { const s1 = Math.sin(i * 12.9898 + 4.77) * 43758.5453, r1 = s1 - Math.floor(s1); const ang = (i / count) * Math.PI * 2 + r1 * 0.12; const inner = maxR * (0.32 + r1 * 0.3); const wide = 0.008 + r1 * 0.022; l.ctx.beginPath(); l.ctx.moveTo(cx + Math.cos(ang - wide) * maxR, cy + Math.sin(ang - wide) * maxR); l.ctx.lineTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner); l.ctx.lineTo(cx + Math.cos(ang + wide) * maxR, cy + Math.sin(ang + wide) * maxR); l.ctx.closePath(); l.ctx.fill(); } l.ctx.restore(); } },
    { id: 'gradparallel', name: 'Gradación paralela', group: 'Dibujar', desc: 'Degradado lineal con el color elegido sobre el contenido.', params: [{ k: 'a', label: 'Ángulo', min: -180, max: 180, val: 0 }, { k: 'o', label: 'Opacidad', min: 10, max: 100, val: 70 }, { k: 'c', label: 'Color', type: 'color', val: '#000000' }, { k: 'r', label: 'Invertir', type: 'check', val: false, checkLabel: 'Invertir degradado' }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const ang = ((+p.a || 0) * Math.PI) / 180; const [rr, gg, bb] = K.hexToRgb(p.c || '#000000'); const op = clamp((+p.o || 70) / 100, 0.05, 1); const g = l.ctx.createLinearGradient(0, 0, Math.cos(ang) * w, Math.sin(ang) * h); g.addColorStop(0, `rgba(${rr},${gg},${bb},${p.r ? op : 0})`); g.addColorStop(1, `rgba(${rr},${gg},${bb},${p.r ? 0 : op})`); l.ctx.save(); l.ctx.globalCompositeOperation = 'source-atop'; l.ctx.fillStyle = g; l.ctx.fillRect(0, 0, w, h); l.ctx.restore(); } },
    { id: 'gradconcentric', name: 'Gradación concéntrica', group: 'Dibujar', desc: 'Degradado radial con el color elegido sobre el contenido.', params: [{ k: 'r', label: 'Radio', min: 10, max: 100, val: 80 }, { k: 'o', label: 'Opacidad', min: 10, max: 100, val: 70 }, { k: 'c', label: 'Color', type: 'color', val: '#000000' }, { k: 'i', label: 'Invertir', type: 'check', val: false, checkLabel: 'Color en el centro' }], apply: (l, p) => { const w = l.canvas.width, h = l.canvas.height; const [rr, gg, bb] = K.hexToRgb(p.c || '#000000'); const op = clamp((+p.o || 70) / 100, 0.05, 1); const rad = Math.max(10, Math.min(w, h) / 2 * clamp((+p.r || 80) / 100, 0.1, 1.5)); const g = l.ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, rad); g.addColorStop(0, `rgba(${rr},${gg},${bb},${p.i ? op : 0})`); g.addColorStop(1, `rgba(${rr},${gg},${bb},${p.i ? 0 : op})`); l.ctx.save(); l.ctx.globalCompositeOperation = 'source-atop'; l.ctx.fillStyle = g; l.ctx.fillRect(0, 0, w, h); l.ctx.restore(); } }
  );

  // -------------------------------------------------------------------------
  // Filtros al estilo ibisPaint: hoja inferior transparente sobre el lienzo,
  // tira horizontal de miniaturas reales, pestañas negras de categorías,
  // panel de parámetros con −/deslizador/+ y ✓ verde para aplicar.
  // -------------------------------------------------------------------------
  const FILTER_TABS = [
    { id: 'all', label: 'Todo' },
    { id: 'history', label: 'Historial' },
    { id: 'Tonal', label: 'Ajustar color' },
    { id: 'Desenfoque', label: 'Desenfoque' },
    { id: 'Distorsión', label: 'Distorsión' },
    { id: 'Pixelar', label: 'Pixelar' },
    { id: 'Estilos', label: 'Estilos' },
    { id: 'Dibujar', label: 'Dibujar' },
    { id: 'Transformaciones', label: 'Transformar' }
  ];
  const FILTER_HISTORY_KEY = 'krea:filterHistory';
  function loadFilterHistory() {
    try {
      const a = JSON.parse(localStorage.getItem(FILTER_HISTORY_KEY) || '[]');
      return Array.isArray(a) ? a.filter((id) => FILTER_DEFS.some((f) => f.id === id)).slice(0, 12) : [];
    } catch (e) { return []; }
  }
  function saveFilterHistory() { try { localStorage.setItem(FILTER_HISTORY_KEY, JSON.stringify(filterHistory.slice(0, 12))); } catch (e) {} }
  let filterHistory = loadFilterHistory();
  function pushFilterHistory(id) {
    filterHistory = [id, ...filterHistory.filter((x) => x !== id)].slice(0, 12);
    saveFilterHistory();
  }
  let activeFilter = null;
  let filterParamValues = {};
  let filterPreviewTimer = 0, filterPreviewActive = false;
  let filterTab = 'all';
  let filterParamsCollapsed = false;
  let filterThumbCache = null;

  function clearFilterPreview() {
    if (filterPreviewTimer) { clearTimeout(filterPreviewTimer); filterPreviewTimer = 0; }
    if (!filterPreviewActive) return;
    filterPreviewActive = false;
    try { K.renderOverlay(); U.drawAux(); } catch (e) {}
  }
  function scheduleFilterPreview() {
    if (!activeFilter) return;
    if (filterPreviewTimer) clearTimeout(filterPreviewTimer);
    filterPreviewTimer = setTimeout(renderFilterPreview, 90);
  }
  function renderFilterPreview() {
    filterPreviewTimer = 0;
    const def = activeFilter; const doc = K.state.doc; const layer = K.activeLayer(); const overlay = K.el.overlay;
    if (!def || !doc || !layer || !overlay) { clearFilterPreview(); return; }
    if (layer.type === 'folder' || layer.type === 'adjust' || layer.visible === false) { clearFilterPreview(); return; }
    if (overlay.width !== doc.width || overlay.height !== doc.height) return;
    try {
      // Vista previa a resolución reducida (máx. 360-768 px según GPU/perfil):
      // se filtra una copia pequeña y se escala al lienzo de superposición. El
      // filtro real a resolución completa solo se ejecuta al confirmar (✓).
      const maxSide = Math.max(160, (K.perf && K.perf.previewMax) || 640);
      const k = Math.min(1, maxSide / Math.max(doc.width, doc.height));
      const pw = Math.max(1, Math.round(doc.width * k)), ph = Math.max(1, Math.round(doc.height * k));
      const tmp = K.createCanvas(pw, ph);
      const tctx = tmp.getContext('2d');
      tctx.imageSmoothingEnabled = true;
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(layer.canvas, 0, 0, pw, ph);
      const fake = { canvas: tmp, ctx: tctx };
      def.apply(fake, Object.assign({}, filterParamValues));
      const ctx = overlay.getContext('2d');
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, doc.width, doc.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(tmp, 0, 0, doc.width, doc.height);
      ctx.restore();
      filterPreviewActive = true;
    } catch (e) { clearFilterPreview(); }
  }

  function filterDefaultParams(def) { const p = {}; (def.params || []).forEach((pr) => { p[pr.k] = pr.val; }); return p; }
  function filterParamUnit(p) {
    const l = String(p.label || '').toLowerCase();
    if (/(ángulo|inclinación)/.test(l)) return '°';
    if (/(radio|longitud|grosor|tamaño|píxel|profundidad)/.test(l)) return 'px';
    if (/(niveles|pinceladas|suavizado|umbral|negro|blanco)/.test(l)) return '';
    return '%';
  }
  function filterParamText(pr, v) {
    if (pr.type === 'select') {
      const hit = (pr.options || []).find((o) => String(Array.isArray(o) ? o[0] : o) === String(v));
      if (hit) return Array.isArray(hit) ? hit[1] : String(hit);
      return String(v == null ? '' : v);
    }
    if (pr.type === 'check') return v ? 'Sí' : 'No';
    if (pr.type === 'color') return String(v || '').toUpperCase();
    return Math.round(v) + filterParamUnit(pr);
  }

  // Miniaturas reales: se componen una vez y se generan por lotes en tiempo
  // libre para que abrir Filtro sea inmediato (sin bloquear 100+ ms la UI).
  let filterThumbToken = 0;
  function buildFilterBaseThumb() {
    const doc = K.state.doc; if (!doc) return null;
    const S = 96;
    try {
      const side = Math.max(1, Math.max(doc.width, doc.height));
      const tw = Math.max(1, Math.round(S * doc.width / side));
      const th = Math.max(1, Math.round(S * doc.height / side));
      const mini = K.createCanvas(tw, th);
      K.paintDocument(mini.getContext('2d'), tw, th, { includeBackground: true });
      const base = K.createCanvas(S, S); const bctx = base.getContext('2d');
      bctx.fillStyle = '#dfe3e8'; bctx.fillRect(0, 0, S, S);
      bctx.imageSmoothingEnabled = true;
      bctx.drawImage(mini, Math.round((S - tw) / 2), Math.round((S - th) / 2));
      return base;
    } catch (e) {
      const base = K.createCanvas(S, S); const bctx = base.getContext('2d');
      bctx.fillStyle = '#dfe3e8'; bctx.fillRect(0, 0, S, S);
      return base;
    }
  }
  function paintFilterThumbIntoDom(id, thumb) {
    try {
      const card = document.querySelector(`#filterList .filter-btn[data-filter="${id}"]`);
      const cv = card && card.querySelector('canvas'); if (!cv || !thumb) return;
      const cctx = cv.getContext('2d'); cctx.clearRect(0, 0, 96, 96); cctx.drawImage(thumb, 0, 0);
    } catch (e) {}
  }
  function ensureFilterThumbs(docKey) {
    if (filterThumbCache && filterThumbKey === docKey) return;
    filterThumbKey = docKey;
    filterThumbCache = new Map();
    const token = ++filterThumbToken;
    const base = buildFilterBaseThumb();
    if (!base) return;
    const S = 96;
    let i = 0;
    const yieldNext = window.requestIdleCallback
      ? (cb) => { try { window.requestIdleCallback(cb, { timeout: 220 }); } catch (e) { setTimeout(cb, 8); } }
      : (cb) => setTimeout(cb, 0);
    const chunk = () => {
      if (token !== filterThumbToken) return;
      const end = Math.min(FILTER_DEFS.length, i + 2);
      for (; i < end; i++) {
        const def = FILTER_DEFS[i];
        try {
          const c = K.createCanvas(S, S); const cx = c.getContext('2d');
          cx.drawImage(base, 0, 0);
          def.apply({ canvas: c, ctx: cx }, filterDefaultParams(def));
          filterThumbCache.set(def.id, c);
        } catch (e) {
          const c = K.createCanvas(S, S); const cx = c.getContext('2d');
          cx.drawImage(base, 0, 0);
          cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(0, 0, S, S);
          cx.fillStyle = '#fff'; cx.font = '700 28px system-ui, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
          cx.fillText('FX', S / 2, S / 2);
          filterThumbCache.set(def.id, c);
        }
        paintFilterThumbIntoDom(def.id, filterThumbCache.get(def.id));
      }
      if (i < FILTER_DEFS.length) yieldNext(chunk);
    };
    yieldNext(chunk);
  }

  function buildFilterTabs() {
    const tabs = $('filterTabs'); if (!tabs) return;
    tabs.innerHTML = '';
    FILTER_TABS.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fsheet-tab' + (t.id === filterTab ? ' active' : '');
      b.dataset.ftab = t.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t.id === filterTab ? 'true' : 'false');
      b.textContent = t.id === 'all' ? `Todo (${FILTER_DEFS.length})` : t.label;
      tabs.appendChild(b);
    });
  }

  function buildFilterCards() {
    const list = $('filterList'); if (!list) return;
    const prevScroll = list.scrollLeft;
    list.innerHTML = '';
    let defs;
    if (filterTab === 'all') defs = FILTER_DEFS.slice();
    else if (filterTab === 'history') defs = filterHistory.map((id) => FILTER_DEFS.find((f) => f.id === id)).filter(Boolean);
    else defs = FILTER_DEFS.filter((f) => f.group === filterTab);
    if (!defs.length) {
      const empty = document.createElement('div'); empty.className = 'fsheet-empty';
      empty.textContent = filterTab === 'history' ? 'Los filtros que apliques aparecerán aquí.' : 'No hay filtros en esta categoría.';
      list.appendChild(empty);
      return;
    }
    defs.forEach((f) => {
      const card = document.createElement('button');
      card.type = 'button'; card.className = 'filter-btn fsheet-card' + (activeFilter && activeFilter.id === f.id ? ' active' : '');
      card.dataset.filter = f.id; card.setAttribute('role', 'option');
      card.setAttribute('aria-selected', activeFilter && activeFilter.id === f.id ? 'true' : 'false');
      card.title = f.desc || f.name;
      const cv = document.createElement('canvas'); cv.width = 96; cv.height = 96; cv.className = 'fsheet-card-img';
      const thumb = filterThumbCache ? filterThumbCache.get(f.id) : null;
      const cctx = cv.getContext('2d');
      if (thumb) cctx.drawImage(thumb, 0, 0); else { cctx.fillStyle = '#c9ced4'; cctx.fillRect(0, 0, 96, 96); }
      const nm = document.createElement('span'); nm.className = 'fsheet-card-name'; nm.textContent = f.name;
      card.append(cv, nm);
      card.addEventListener('click', () => selectFilter(f.id));
      list.appendChild(card);
    });
    requestAnimationFrame(() => { list.scrollLeft = prevScroll; });
  }

  function syncFilterParamRow(key) {
    const def = activeFilter; if (!def) return;
    const pr = def.params.find((p) => p.k === key); if (!pr) return;
    const v = filterParamValues[key];
    const list = $('filterParams'); if (!list) return;
    const row = list.querySelector(`.fsheet-param[data-fkey="${key}"]`); if (!row) return;
    const out = row.querySelector('output'); if (out) out.textContent = filterParamText(pr, v);
    if (pr.type === 'select') { const sel = row.querySelector('select'); if (sel) sel.value = String(v); }
    else if (pr.type === 'check') { const ch = row.querySelector('input[type="checkbox"]'); if (ch) ch.checked = !!v; }
    else if (pr.type === 'color') { const ci = row.querySelector('input[type="color"]'); if (ci) ci.value = String(v || '#000000'); }
    else {
      const inp = row.querySelector('input[type="range"]');
      if (inp) { inp.value = String(v); inp.style.setProperty('--fill', clamp((v - pr.min) / Math.max(1, pr.max - pr.min) * 100, 0, 100) + '%'); }
    }
  }

  function renderFilterParams() {
    const box = $('filterParams'); if (!box) return;
    box.innerHTML = '';
    const def = activeFilter; if (!def) return;
    if (!def.params || !def.params.length) {
      const p = document.createElement('p'); p.className = 'fsheet-noparams'; p.textContent = 'Este filtro no necesita parámetros. Pulsa ✓ para aplicarlo.';
      box.appendChild(p);
      return;
    }
    def.params.forEach((pr) => {
      const v = filterParamValues[pr.k];
      const row = document.createElement('div'); row.className = 'fsheet-param fsheet-param-' + (pr.type || 'range'); row.dataset.fkey = pr.k;
      const head = `<div class="fsheet-param-head"><span class="fsheet-param-name">${pr.label}</span><output class="fsheet-param-val">${filterParamText(pr, v)}</output></div>`;
      let body = '';
      if (pr.type === 'select') {
        body = `<div class="fsheet-param-row"><select class="fsheet-select" data-fkey="${pr.k}" aria-label="${pr.label}">` +
          (pr.options || []).map((o) => { const val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o; return `<option value="${val}"${String(val) === String(v) ? ' selected' : ''}>${lab}</option>`; }).join('') +
          `</select></div>`;
      } else if (pr.type === 'check') {
        body = `<div class="fsheet-param-row"><label class="fsheet-check"><input type="checkbox" data-fkey="${pr.k}"${v ? ' checked' : ''} aria-label="${pr.label}"><span>${pr.checkLabel || 'Activar'}</span></label></div>`;
      } else if (pr.type === 'color') {
        body = `<div class="fsheet-param-row"><input type="color" class="fsheet-color" data-fkey="${pr.k}" value="${v || '#000000'}" aria-label="${pr.label}"></div>`;
      } else {
        body = `<div class="fsheet-param-row"><button type="button" class="fsheet-step" data-fstep="-1" data-fkey="${pr.k}" aria-label="Reducir ${pr.label}">−</button>` +
          `<input type="range" class="fsheet-range" min="${pr.min}" max="${pr.max}" step="${pr.step || 1}" value="${v}" data-fkey="${pr.k}" aria-label="${pr.label}">` +
          `<button type="button" class="fsheet-step" data-fstep="1" data-fkey="${pr.k}" aria-label="Aumentar ${pr.label}">+</button></div>`;
      }
      row.innerHTML = head + body;
      box.appendChild(row);
      syncFilterParamRow(pr.k);
    });
  }

  function selectFilter(id) {
    const def = FILTER_DEFS.find((f) => f.id === id);
    if (!def) return;
    activeFilter = def;
    filterParamValues = filterDefaultParams(def);
    filterParamsCollapsed = false;
    document.querySelectorAll('#filterList .filter-btn').forEach((b) => {
      const on = b.dataset.filter === id;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) { try { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) {} }
    });
    renderFilterParams();
    const panel = $('filterParamsPanel');
    if (panel) { panel.classList.remove('hidden'); panel.classList.remove('collapsed'); }
    const collapse = $('filterCollapseBtn'); if (collapse) collapse.classList.remove('collapsed');
    const apply = $('filterApplyBtn'); if (apply) apply.disabled = false;
    renderFilterPreview();
  }

  let filterThumbKey = '';
  function filterDocKey() {
    const doc = K.state.doc; if (!doc) return '';
    return doc.id + '|' + doc.width + 'x' + doc.height + '|' + (doc.layers ? doc.layers.map((l) => l.id || '').join(',') : '');
  }
  function openFilters() {
    U.closePopups(); clearFilterPreview();
    activeFilter = null; filterParamValues = {}; filterTab = 'all'; filterParamsCollapsed = false;
    const dlg = $('filtersDialog'); if (!dlg) return;
    const panel = $('filterParamsPanel'); if (panel) panel.classList.add('hidden');
    const apply = $('filterApplyBtn'); if (apply) apply.disabled = true;
    const fin = dlg.querySelector('.fsheet-inner'); if (fin) { fin.classList.remove('minimized'); fin.style.transform = ''; }
    // 1) Abrir la ventana al instante; 2) construir pestañas/miniaturas/tarjetas
    // después del primer frame y reutilizar la caché de miniaturas mientras el
    // documento no cambie de estructura.
    $('editorScreen')?.classList.add('filters-open');
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    try { const ae = document.activeElement; if (ae && dlg.contains(ae) && typeof ae.blur === 'function') ae.blur(); } catch (e) {}
    const populate = () => {
      try {
        buildFilterTabs();
        const key = filterDocKey();
        ensureFilterThumbs(key);
        buildFilterCards();
        const list = $('filterList'); if (list) list.scrollLeft = 0;
      } catch (e) {}
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(populate, 0));
    else populate();
  }

  function applyActiveFilter() {
    if (!activeFilter) return;
    const layer = K.activeLayer();
    if (!layer) return;
    if (layer.visible === false) { K.showToast('La capa activa está oculta'); return; }
    if (layer.locked) { K.showToast('La capa está bloqueada'); return; }
    if (layer.type === 'folder' || layer.type === 'adjust') { K.showToast('Selecciona una capa de dibujo para aplicar el filtro'); return; }
    const doc = K.state.doc;
    const before = K.copyCanvas(layer.canvas);
    try {
      activeFilter.apply(layer, filterParamValues);
      K.pushPixelHistory(layer, before, 0, 0, doc.width, doc.height);
      K.updateLayerThumbnails(); K.renderComposite(); K.markDirty();
      pushFilterHistory(activeFilter.id);
      K.showToast(`Filtro aplicado: ${activeFilter.name}`);
      clearFilterPreview();
      $('filtersDialog').close();
    } catch (e) { console.error(e); K.showToast('No se pudo aplicar el filtro'); }
  }

  function resetActiveFilterParams() {
    if (!activeFilter) return;
    filterParamValues = filterDefaultParams(activeFilter);
    renderFilterParams();
    renderFilterPreview();
  }

  function toggleFilterCollapse() {
    const panel = $('filterParamsPanel'); const btn = $('filterCollapseBtn'); if (!panel) return;
    filterParamsCollapsed = !filterParamsCollapsed;
    panel.classList.toggle('collapsed', filterParamsCollapsed);
    if (btn) { btn.classList.toggle('collapsed', filterParamsCollapsed); btn.title = filterParamsCollapsed ? 'Desplegar parámetros' : 'Plegar parámetros'; }
  }

  function bindFilters() {
    $('bmFilters')?.addEventListener('click', openFilters);
    $('paletteFilterBtn')?.addEventListener('click', () => { K.closeToolPalette(); openFilters(); });
    $('filterApplyBtn')?.addEventListener('click', applyActiveFilter);
    $('filterCloseBtn')?.addEventListener('click', () => { try { $('filtersDialog').close(); } catch (e) {} });
    $('filterResetBtn')?.addEventListener('click', resetActiveFilterParams);
    $('filterCollapseBtn')?.addEventListener('click', toggleFilterCollapse);
    // Asa deslizable: arrastrar hacia abajo oculta la hoja (deja solo la pestaña) para ver el lienzo;
    // tocar o arrastrar hacia arriba la vuelve a mostrar.
    (function bindFilterGrab() {
      const grab = $('filterGrab'); const fin = $('filtersDialog')?.querySelector('.fsheet-inner'); if (!grab || !fin) return;
      let gd = null; let lastToggleAt = 0;
      const setMin = (on) => { fin.classList.toggle('minimized', !!on); grab.setAttribute('aria-expanded', on ? 'false' : 'true'); if (!on) { try { renderFilterPreview(); } catch (e) {} } };
      grab.addEventListener('pointerdown', (e) => {
        if (e.button != null && e.button !== 0) return;
        gd = { id: e.pointerId, y: e.clientY, moved: false, minimized: fin.classList.contains('minimized') };
        try { grab.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      grab.addEventListener('pointermove', (e) => {
        if (!gd || e.pointerId !== gd.id) return;
        const dy = e.clientY - gd.y; if (Math.abs(dy) > 5) gd.moved = true;
        if (gd.minimized) { fin.style.transform = `translateY(${Math.min(0, dy)}px)`; }
        else { fin.style.transform = `translateY(${Math.max(0, dy)}px)`; }
      });
      const end = (e) => {
        if (!gd || e.pointerId !== gd.id) return;
        const dy = e.clientY - gd.y; const was = gd; gd = null; fin.style.transform = '';
        try { grab.releasePointerCapture(e.pointerId); } catch (err) {}
        if (Math.abs(dy) > 22) setMin(dy > 0); else if (!was.moved) setMin(!was.minimized); else setMin(was.minimized);
        lastToggleAt = performance.now();
      };
      grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
      grab.addEventListener('click', () => { if (performance.now() - lastToggleAt < 350) return; setMin(!fin.classList.contains('minimized')); });
      grab.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setMin(!fin.classList.contains('minimized')); } });
    })();
    $('filterTabs')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ftab]'); if (!b) return;
      filterTab = b.dataset.ftab || 'all';
      buildFilterTabs(); buildFilterCards();
      const list = $('filterList'); if (list) list.scrollLeft = 0;
    });
    const list = $('filterList');
    list?.addEventListener('scroll', () => {
      // marca visual sutil en los bordes cuando la tira es desplazable
      list.classList.toggle('at-start', list.scrollLeft <= 2);
      list.classList.toggle('at-end', list.scrollLeft + list.clientWidth >= list.scrollWidth - 2);
    }, { passive: true });
    const params = $('filterParams');
    const setFilterParam = (key, val) => { if (!activeFilter) return; filterParamValues[key] = val; syncFilterParamRow(key); scheduleFilterPreview(); };
    params?.addEventListener('input', (e) => {
      const t = e.target; const key = t && t.dataset ? t.dataset.fkey : ''; if (!key || !activeFilter) return;
      const pr = activeFilter.params.find((p) => p.k === key); if (!pr) return;
      if (t.type === 'range') setFilterParam(key, clamp(Math.round(+t.value || 0), pr.min, pr.max));
      else if (t.type === 'color') setFilterParam(key, t.value);
      else if (t.type === 'checkbox') setFilterParam(key, !!t.checked);
      else if (t.tagName === 'SELECT') setFilterParam(key, t.value);
    });
    params?.addEventListener('change', (e) => {
      const t = e.target; const key = t && t.dataset ? t.dataset.fkey : ''; if (!key || !activeFilter) return;
      const pr = activeFilter.params.find((p) => p.k === key); if (!pr) return;
      if (t.type === 'checkbox') setFilterParam(key, !!t.checked);
      else if (t.tagName === 'SELECT') setFilterParam(key, t.value);
      else if (t.type === 'color') setFilterParam(key, t.value);
    });
    params?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fstep]'); if (!b || !activeFilter) return;
      const key = b.dataset.fkey; const pr = activeFilter.params.find((p) => p.k === key); if (!pr || pr.type) return;
      const delta = (+b.dataset.fstep || 0) * Math.max(1, Math.round((pr.max - pr.min) / 100 > 2 ? 2 : 1));
      filterParamValues[key] = clamp(Math.round((filterParamValues[key] ?? pr.val) + delta), pr.min, pr.max);
      syncFilterParamRow(key); scheduleFilterPreview();
    });
    const dlg = $('filtersDialog');
    dlg?.addEventListener('close', () => { clearFilterPreview(); $('editorScreen')?.classList.remove('filters-open'); });
    dlg?.addEventListener('click', (e) => { if (e.target === dlg) { try { dlg.close(); } catch (err) {} } });
  }

  // =========================================================================
  // Ajustes y ayuda
  // =========================================================================
  const KEY_ACTIONS = [
    ['brush', 'Pincel'], ['eraser', 'Borrador'], ['bucket', 'Bote de pintura'], ['wand', 'Varita mágica'],
    ['lasso', 'Lazo'], ['rect', 'Marco rectangular'], ['shape', 'Forma'], ['text', 'Texto'],
    ['blur', 'Difuminar'], ['eyedropper', 'Cuentagotas']
  ];
  const defaultKeymap = { brush: 'b', eraser: 'e', bucket: 'g', wand: 'w', lasso: 'l', rect: 'm', shape: 's', text: 't', blur: 'u', eyedropper: 'i' };

  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem('krea:settings') || '{}');
      if (s.keymap && typeof s.keymap === 'object') Object.assign(K.state.keymap, s.keymap);
      if (typeof s.pressureCurve === 'number') K.state.pressureCurve = clamp(s.pressureCurve, 0.2, 3);
      if (typeof s.gestures === 'boolean') K.state.gestures = s.gestures;
      if (typeof s.floating === 'boolean') { U.viewState.floatingPanels = s.floating; }
      if (typeof s.reduceAnim === 'boolean') document.documentElement.classList.toggle('reduce-anim', s.reduceAnim);
    } catch (e) {}
  }

  function saveSettings(settings) {
    try { localStorage.setItem('krea:settings', JSON.stringify(settings)); } catch (e) {}
  }

  let openSettingsFillRaf = 0;
  function openSettings() {
    U.closePopups();
    const dlg = $('settingsDialog'); if (!dlg) return;
    // 1) Mostrar la ventana ya; 2) rellenar controles tras el primer pintado.
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    if (openSettingsFillRaf) { try { cancelAnimationFrame(openSettingsFillRaf); } catch (e) {} }
    openSettingsFillRaf = requestAnimationFrame(() => {
      openSettingsFillRaf = 0;
      setTimeout(() => {
        try {
          if (!dlg.open) return;
          const grid = $('keymapGrid');
          if (grid) {
            grid.innerHTML = '';
            KEY_ACTIONS.forEach(([key, label]) => {
              const row = document.createElement('label'); row.className = 'keymap-row';
              row.innerHTML = `<span>${label}</span><input type="text" maxlength="1" data-keyaction="${key}" value="${(K.state.keymap && K.state.keymap[key]) || ''}">`;
              grid.appendChild(row);
            });
          }
          if ($('setPressureCurve')) { $('setPressureCurve').value = K.state.pressureCurve || 1; $('setPressureCurveVal').textContent = (K.state.pressureCurve || 1).toFixed(1); }
          if ($('setGestures')) $('setGestures').checked = K.state.gestures !== false;
          if ($('setFloating')) $('setFloating').checked = U.viewState.floatingPanels !== false;
          if ($('setNoAnim')) $('setNoAnim').checked = document.documentElement.classList.contains('reduce-anim');
          try { window.__kreaRedrawPressure && window.__kreaRedrawPressure(); } catch (e) {}
        } catch (e) {}
      }, 0);
    });
  }

  function bindSettings() {
    $('bmSettings')?.addEventListener('click', openSettings);
    $('setPressureCurve')?.addEventListener('input', (e) => { $('setPressureCurveVal').textContent = (+e.target.value).toFixed(1); });
    $('settingsSaveBtn')?.addEventListener('click', () => {
      const keymap = {};
      const used = new Set();
      document.querySelectorAll('#keymapGrid input[data-keyaction]').forEach((inp) => {
        let v = (inp.value || '').trim().toLowerCase().slice(0, 1);
        if (used.has(v)) { v = ''; inp.value = ''; }
        if (v) used.add(v);
        keymap[inp.dataset.keyaction] = v;
      });
      for (const [key, val] of Object.entries(defaultKeymap)) if (!keymap[key]) keymap[key] = val;
      K.state.keymap = keymap;
      K.state.pressureCurve = clamp(parseFloat($('setPressureCurve').value) || 1, 0.2, 3);
      K.state.gestures = $('setGestures').checked;
      U.viewState.floatingPanels = $('setFloating').checked;
      const reduceAnim = $('setNoAnim').checked;
      document.documentElement.classList.toggle('reduce-anim', reduceAnim);
      U.applyViewSettings();
      saveSettings({ keymap, pressureCurve: K.state.pressureCurve, gestures: K.state.gestures, floating: U.viewState.floatingPanels, reduceAnim });
      $('settingsDialog').close();
      K.showToast('Ajustes guardados');
    });
    $('settingsResetBtn')?.addEventListener('click', () => {
      K.state.keymap = { ...defaultKeymap };
      K.state.pressureCurve = 1;
      K.state.gestures = true;
      U.viewState.floatingPanels = true;
      document.documentElement.classList.remove('reduce-anim');
      saveSettings({ keymap: K.state.keymap, pressureCurve: 1, gestures: true, floating: true, reduceAnim: false });
      openSettings();
      K.showToast('Ajustes restablecidos');
    });
    $('bmHelp')?.addEventListener('click', () => { U.closePopups(); $('helpDialog').showModal(); });
  }

  // =========================================================================
  // Animación cuadro a cuadro (100 % local)
  // =========================================================================
  function readAnimPrefs() {
    try { const o = JSON.parse(localStorage.getItem('krea:animSettings') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  }
  const animPrefs = readAnimPrefs();
  const animNum = (v, def) => (Number.isFinite(+v) ? +v : def);
  const animInt = (v, lo, hi, def) => { const n = Math.round(animNum(v, def)); return Math.max(lo, Math.min(hi, n)); };
  const animHex = (v, def) => (/^#[0-9a-f]{6}$/i.test(v || '') ? String(v).toLowerCase() : def);
  const animDefaultMode = ['none', 'both', 'prev', 'next'].includes(animPrefs.onionMode) ? animPrefs.onionMode : (animPrefs.onion === false ? 'none' : 'both');
  const animVideoDefault = !!animPrefs.videoMode;
  const anim = {
    frames: [], current: -1, videoMode: animVideoDefault,
    fps: animVideoDefault ? 60 : animInt(animPrefs.fps, 1, 60, 12),
    loopMode: animVideoDefault ? 'loop' : (['loop', 'pingpong', 'once'].includes(animPrefs.loopMode) ? animPrefs.loopMode : 'loop'),
    onionMode: animDefaultMode,
    onion: animDefaultMode !== 'none',
    onionLeaves: animInt(animPrefs.onionLeaves, 1, 5, 1),
    onionOpacityStart: Math.max(0.05, Math.min(1, animNum(animPrefs.onionOpacityStart, 0.5))),
    onionOpacityEnd: Math.max(0.05, Math.min(1, animNum(animPrefs.onionOpacityEnd, 0.5))),
    onionPrevColor: animHex(animPrefs.onionPrevColor, '#ff0000'),
    onionNextColor: animHex(animPrefs.onionNextColor, '#00ff00'),
    audioVolume: Math.max(0, Math.min(1, animNum(animPrefs.audioVolume, 1))),
    audioMuted: !!animPrefs.audioMuted,
    audioOffset: animInt(animPrefs.audioOffset, 0, 5000, 0),
    audio: null, audioURL: null, audioName: '', audioBlob: null, audioMime: '',
    audioTracks: [], audioActiveId: '', audioSeq: 0, audioImportTargetId: '',
    playing: false, raf: 0, playIdx: 0, playDir: 1, playAcc: 0, playLast: 0, audioTimer: 0,
    barVisible: false, exporting: false,
    // El modo old es el predeterminado; el modo clip se activa desde el menú ⋮
    clipMode: false, clipSel: [], clipManual: false, clipClipboard: [], clipCollapsed: false, clipRangeLoop: false, playRange: null,
    clipHeight: (Number.isFinite(+animPrefs.clipHeight) && +animPrefs.clipHeight >= 150 && +animPrefs.clipHeight <= 900) ? Math.round(+animPrefs.clipHeight) : null,
    fixBg: !!animPrefs.fixBg, bgHidden: false, bgPrev: '#ffffff', bgMedia: null, bgTrim: null, keyframes: {}
  };
  const clipAudioRec = { recorder: null, stream: null, chunks: [], timer: 0, started: 0, recording: false, nameSeq: 0, saveWanted: true, finalizing: false, trackId: '' };
  let animDragFrom = -1;

  // -------------------------------------------------------------------------
  // Historial de animación POR FOTOGRAMA (deshacer/rehacer individual)
  // Cada fotograma (fid estable) conserva su propia pila de acciones y sus
  // objetos de capa vivos (pool) para que un trazo se pueda deshacer aunque
  // se haya cambiado de fotograma o se haya movido de posición.
  // -------------------------------------------------------------------------
  const ANIM_UNDO_LIMIT = 100;
  const frameLivePools = new Map();   // fid -> Map(layerId -> objeto capa vivo)
  const frameHistories = new Map();   // fid -> { undo: [], redo: [] }
  let animFidSeq = 0;

  function newFrameFid() {
    animFidSeq++;
    return 'f' + Date.now().toString(36) + '_' + animFidSeq.toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function ensureFrameFid(f) { if (f && !f.fid) f.fid = newFrameFid(); return f && f.fid; }
  function getFramePool(fid) {
    let p = frameLivePools.get(fid);
    if (!p) { p = new Map(); frameLivePools.set(fid, p); }
    return p;
  }
  function syncPoolWithDoc(fid) {
    const doc = K.state && K.state.doc; if (!doc) return;
    const cur = anim.frames[anim.current];
    const id = fid || (cur && ensureFrameFid(cur));
    if (!id) return;
    const pool = getFramePool(id);
    (doc.layers || []).forEach((l) => { if (l && l.id) pool.set(l.id, l); });
  }
  function frameHistory(fid) {
    let h = frameHistories.get(fid);
    if (!h) { h = { undo: [], redo: [] }; frameHistories.set(fid, h); }
    return h;
  }
  function clearAnimHistoryState() {
    frameLivePools.clear();
    frameHistories.clear();
  }
  // Libera historial/pools de fotogramas eliminados para que las sesiones largas no acumulen memoria
  function pruneOrphanAnimState() {
    const live = new Set((anim.frames || []).map((f) => f && f.fid).filter(Boolean));
    frameHistories.forEach((_, fid) => { if (!live.has(fid)) frameHistories.delete(fid); });
    frameLivePools.forEach((_, fid) => { if (!live.has(fid)) frameLivePools.delete(fid); });
  }
  function animHistoryActive() {
    return !!(anim.barVisible && K.state && K.state.doc && anim.frames.length && anim.current >= 0 && anim.frames[anim.current]);
  }
  function animHistoryPush(entry) {
    if (!animHistoryActive()) return false;
    try { syncPoolWithDoc(); } catch (e) {}
    const cur = anim.frames[anim.current];
    const h = frameHistory(ensureFrameFid(cur));
    h.undo.push(entry);
    if (h.undo.length > ANIM_UNDO_LIMIT) h.undo.shift();
    h.redo.length = 0;
    return true;
  }
  function animHistoryState() {
    if (!animHistoryActive()) return null;
    const cur = anim.frames[anim.current];
    const h = frameHistory(ensureFrameFid(cur));
    return { undo: h.undo.length > 0, redo: h.redo.length > 0, undoCount: h.undo.length, redoCount: h.redo.length, frame: anim.current + 1, fid: cur.fid };
  }
  function layerHistoryIdsSig() {
    const doc = K.state && K.state.doc; if (!doc) return '';
    return (doc.layers || []).map((l) => l.id).join('|');
  }
  function layerHistoryPropsSig() {
    const doc = K.state && K.state.doc; if (!doc) return '';
    return (doc.layers || []).map((l) => [l.id, l.name, l.visible !== false ? 1 : 0, l.opacity, l.blend, l.clipped ? 1 : 0, l.alphaLock ? 1 : 0, l.locked ? 1 : 0, l.solo ? 1 : 0, l.type || 'raster', l.folder || ''].join(':')).join('|');
  }
  function timelineSnap() {
    anim.frames.forEach(ensureFrameFid);
    const cur = anim.frames[anim.current];
    return {
      frames: anim.frames.slice(),
      curFid: cur ? cur.fid : null,
      curIdx: anim.current,
      sel: Array.isArray(anim.clipSel) ? anim.clipSel.slice() : []
    };
  }
  function pruneTimelineEntries(exceptFid) {
    frameHistories.forEach((h, fid) => {
      if (fid === exceptFid) return;
      h.undo = h.undo.filter((e) => !e || e.kind !== 'timeline');
      h.redo = h.redo.filter((e) => !e || e.kind !== 'timeline');
    });
  }
  function applyTimelineSnap(target, other, hostFid) {
    stopAnimPlay(false);
    syncCurrentFrame();
    const live = new Map();
    anim.frames.forEach((f) => { if (f) live.set(ensureFrameFid(f), f); });
    const remap = (snap) => snap.frames.map((f) => (f && live.get(f.fid)) || f);
    if (target) target.frames = remap(target);
    if (other) other.frames = remap(other);
    const frames = target.frames.slice();
    if (!frames.length) return;
    anim.frames = frames;
    pruneOrphanAnimState();
    let idx = hostFid ? frames.findIndex((f) => f.fid === hostFid) : -1;
    if (idx < 0 && target.curFid) idx = frames.findIndex((f) => f.fid === target.curFid);
    if (idx < 0) idx = Math.max(0, Math.min(frames.length - 1, target.curIdx == null ? 0 : target.curIdx));
    anim.current = idx; anim.playIdx = idx;
    const n = frames.length;
    const sel = (Array.isArray(target.sel) ? target.sel : []).filter((i) => i >= 0 && i < n);
    anim.clipSel = sel.length ? sel : [idx];
    applyAnimFrame(frames[idx]);
    clipUISig = '';
    renderAnimStrip(); renderClipUI(); syncClipRangeUI(); updateAnimInfo(); renderAnimPreview(frames[idx]);
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    try { K.markDirty && K.markDirty(); } catch (e) {}
    markProjectMedia('animation');
  }
  function recordTimelineEntry(before, hostFrameOrFid, label) {
    const after = timelineSnap();
    const same = after.frames.length === before.frames.length && after.frames.every((f, i) => f === before.frames[i]);
    if (same) { try { K.updateHistoryButtons(); } catch (e) {} return null; }
    let hostFid = typeof hostFrameOrFid === 'string' ? hostFrameOrFid : (hostFrameOrFid && hostFrameOrFid.fid);
    if (!hostFid || !after.frames.some((f) => f.fid === hostFid)) hostFid = after.curFid || (after.frames[0] && after.frames[0].fid);
    pruneTimelineEntries(hostFid);
    const entry = {
      kind: 'timeline', label: label || 'Línea de tiempo', hostFid,
      undo() { applyTimelineSnap(before, after, hostFid); },
      redo() { applyTimelineSnap(after, before, hostFid); }
    };
    if (hostFid) {
      const h = frameHistory(hostFid);
      h.undo.push(entry);
      if (h.undo.length > ANIM_UNDO_LIMIT) h.undo.shift();
      h.redo.length = 0;
    }
    try { K.updateHistoryButtons(); } catch (e) {}
    try { K.markDirty && K.markDirty(); } catch (e) {}
    return entry;
  }
  function refreshClipAfterHistory() {
    if (!anim.clipMode || !anim.barVisible) return;
    const panel = $('animClipPanel'); if (!panel) return;
    if (!panel.querySelector('.aclip-lane.layer .aclip-cell')) { try { renderClipUI(); } catch (e) {} return; }
    const cells = panel.querySelectorAll(`.aclip-lane.layer .aclip-cell[data-frame="${Math.max(0, Math.min(anim.frames.length - 1, anim.current))}"]`);
    if (cells.length) scheduleClipThumbs([...cells], false);
    syncClipRangeUI();
    updateClipRecUI();
  }
  function runAnimHistoryEntry(isRedo) {
    if (!animHistoryActive()) return false;
    stopAnimPlay(false);
    const curF = anim.frames[anim.current];
    const fid = ensureFrameFid(curF);
    const h = frameHistory(fid);
    const from = isRedo ? h.redo : h.undo;
    const to = isRedo ? h.undo : h.redo;
    if (!from.length) {
      K.showToast(isRedo ? `Nada que rehacer en F${anim.current + 1}` : `Nada que deshacer en F${anim.current + 1}`);
      try { K.updateHistoryButtons(); } catch (e) {}
      return true;
    }
    const entry = from.pop();
    const sigIdsBefore = layerHistoryIdsSig();
    const sigPropsBefore = layerHistoryPropsSig();
    try { syncPoolWithDoc(); } catch (e) {}
    try {
      if (isRedo) entry.redo(); else entry.undo();
    } catch (err) { console.error('Historial de animación:', err); }
    try { syncPoolWithDoc(); } catch (e) {}
    to.push(entry);
    // Si la acción cambió el fotograma actual (p. ej. añadir/eliminar/pegar), pasar el testigo
    // de la entrada a la pila del nuevo fotograma actual para que Deshacer/Rehacer sigan disponibles.
    const cur2 = anim.frames[anim.current];
    if (cur2) {
      ensureFrameFid(cur2);
      if (cur2.fid !== fid) {
        const i = to.lastIndexOf(entry); if (i >= 0) to.splice(i, 1);
        const h2 = frameHistory(cur2.fid);
        if (isRedo) { h2.undo.push(entry); if (h2.undo.length > ANIM_UNDO_LIMIT) h2.undo.shift(); }
        else h2.redo.push(entry);
      }
      if (entry && entry.kind === 'timeline') pruneTimelineEntries(cur2.fid);
    }
    // Sincronizar estructura/propiedades de capas entre fotogramas si el historial las cambió
    try {
      const sigIdsAfter = layerHistoryIdsSig();
      const sigPropsAfter = layerHistoryPropsSig();
      if (anim.barVisible && anim.frames.length && sigIdsAfter !== sigIdsBefore) {
        document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'structure' } }));
      } else if (anim.barVisible && anim.frames.length && sigPropsAfter !== sigPropsBefore) {
        document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'props' } }));
      }
    } catch (e) {}
    try { K.updateHistoryButtons(); } catch (e) {}
    try { K.markDirty && K.markDirty(); } catch (e) {}
    refreshClipAfterHistory();
    const base = entry && entry.label ? (isRedo ? `Rehecho: ${entry.label}` : `Deshecho: ${entry.label}`) : (isRedo ? 'Rehecho' : 'Deshecho');
    K.showToast(`${base} · F${Math.max(0, anim.current) + 1}`);
    return true;
  }
  function animUndo() { return runAnimHistoryEntry(false); }
  function animRedo() { return runAnimHistoryEntry(true); }
  function migrateDocHistoryToAnim() {
    if (!animHistoryActive()) return;
    const st = K.state; if (!st) return;
    const curF = anim.frames[anim.current]; if (!curF) return;
    const h = frameHistory(ensureFrameFid(curF));
    if (st.undoStack && st.undoStack.length) {
      h.undo.push(...st.undoStack); st.undoStack.length = 0;
      if (h.undo.length > ANIM_UNDO_LIMIT) h.undo.splice(0, h.undo.length - ANIM_UNDO_LIMIT);
    }
    if (st.redoStack && st.redoStack.length) { h.redo.push(...st.redoStack); st.redoStack.length = 0; }
  }
  function migrateAnimHistoryToDoc() {
    const st = K.state; if (!st || !st.doc) return;
    const curF = anim.frames[anim.current]; if (!curF) return;
    const h = frameHistory(ensureFrameFid(curF));
    if (h.undo.length) {
      st.undoStack.push(...h.undo); h.undo.length = 0;
      if (st.undoStack.length > 100) st.undoStack.splice(0, st.undoStack.length - 100);
    }
    if (h.redo.length) { st.redoStack.push(...h.redo); h.redo.length = 0; }
  }

  function persistAnimPrefs() {
    try {
      const at = (anim.audioTracks && (anim.audioTracks.find((t) => t.id === anim.audioActiveId) || anim.audioTracks[0])) || null;
      localStorage.setItem('krea:animSettings', JSON.stringify({
        fps: anim.fps, loopMode: anim.loopMode, onion: anim.onion, onionMode: anim.onionMode, onionLeaves: anim.onionLeaves,
        onionOpacityStart: anim.onionOpacityStart, onionOpacityEnd: anim.onionOpacityEnd,
        onionPrevColor: anim.onionPrevColor, onionNextColor: anim.onionNextColor,
        audioVolume: at ? (at.volume == null ? 1 : at.volume) : anim.audioVolume,
        audioMuted: at ? !!at.muted : !!anim.audioMuted,
        audioOffset: at ? Math.max(0, +at.offset || 0) : anim.audioOffset,
        videoMode: !!anim.videoMode,
        fixBg: !!anim.fixBg,
        clipHeight: anim.clipHeight || null
      }));
    } catch (e) {}
  }

  function animIsHex(v) { return typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v); }
  function frameDuration(frame) {
    if (!frame) return Math.max(20, 1000 / Math.max(1, anim.fps));
    if (frame.durationMs != null && frame.durationMs > 0) return Math.max(20, +frame.durationMs);
    return Math.max(20, 1000 / Math.max(1, anim.fps));
  }
  function totalAnimDuration() { return anim.frames.reduce((s, f) => s + frameDuration(f), 0); }
  function animModeLabel(mode) { return mode === 'both' ? 'Ambos' : mode === 'prev' ? 'Pasado' : mode === 'next' ? 'Futuro' : 'Ninguno'; }
  function animLoopName(mode) { return mode === 'pingpong' ? 'Ping-pong' : mode === 'once' ? 'Una vez' : 'Bucle'; }

  function captureAnimFrame() {
    const doc = K.state.doc; if (!doc) return null;
    const layers = doc.layers.map((l) => ({
      id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend,
      clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo, type: l.type || 'raster',
      folder: l.folder || null, model3d: l.model3d ? JSON.parse(JSON.stringify(l.model3d)) : undefined,
      canvas: K.copyCanvas(l.canvas)
    }));
    const composite = K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: false });
    return { width: doc.width, height: doc.height, background: doc.background, dpi: doc.dpi || 96, activeLayerId: doc.activeLayerId, layers, composite, durationMs: null };
  }

  function syncCurrentFrame() {
    if (anim.current < 0 || anim.current >= anim.frames.length || !K.state.doc) return;
    const old = anim.frames[anim.current];
    try { syncPoolWithDoc(old && old.fid); } catch (e) {}
    const f = captureAnimFrame();
    if (f && old) {
      if (old.durationMs != null) f.durationMs = old.durationMs;
      f.fid = ensureFrameFid(old);
    }
    if (f) { if (!f.fid) ensureFrameFid(f); anim.frames[anim.current] = f; }
  }

  // Las capas 3D son procedurales: se regeneran desde su model3d para que el objeto
  // siga visible (con la pose propia de cada cuadro) al cambiar de clip o reproducir.
  function renderLayers3D(layers) {
    if (!window.Krea3D || !Array.isArray(layers)) return;
    layers.forEach((l) => {
      if (l && l.type === '3d' && l.model3d && l.ctx) {
        try { window.Krea3D.renderLayer(l); } catch (e) {}
      }
    });
  }
  function applyAnimFrame(frame) {
    const doc = K.state.doc; if (!doc || !frame) return;
    if (!frame.fid) ensureFrameFid(frame);
    const sizeChanged = doc.width !== frame.width || doc.height !== frame.height;
    doc.width = frame.width; doc.height = frame.height; doc.background = frame.background; doc.dpi = frame.dpi;
    // Liberar pools de fotogramas sin historial pendiente (no hay cierres que los necesiten)
    frameLivePools.forEach((p, fid) => {
      if (fid === frame.fid) return;
      const hist = frameHistories.get(fid);
      if (!hist || (!hist.undo.length && !hist.redo.length)) frameLivePools.delete(fid);
    });
    // Reutiliza los objetos de capa vivos del fotograma (pool por fid) para que las
    // entradas de historial (que referencian esas capas) sigan siendo válidas al volver.
    const pool = getFramePool(frame.fid);
    doc.layers = frame.layers.map((s) => {
      const c = K.copyCanvas(s.canvas);
      let l = pool.get(s.id);
      if (!l) l = { id: s.id };
      Object.assign(l, {
        id: s.id, name: s.name, canvas: c, ctx: c.getContext('2d'), visible: s.visible !== false, opacity: s.opacity == null ? 1 : s.opacity, blend: s.blend || 'source-over',
        clipped: !!s.clipped, alphaLock: !!s.alphaLock, locked: !!s.locked, solo: !!s.solo, type: s.type || 'raster', folder: s.folder || null,
        model3d: s.model3d ? JSON.parse(JSON.stringify(s.model3d)) : undefined
      });
      pool.set(s.id, l);
      return l;
    });
    renderLayers3D(doc.layers);
    doc.activeLayerId = frame.layers.some((l) => l.id === frame.activeLayerId) ? frame.activeLayerId : (doc.layers[doc.layers.length - 1] || {}).id;
    K.state.selection = null;
    K.setupCanvasBacking();
    if (sizeChanged) K.fitCanvas();
    K.updateSelectionState(); K.renderComposite();
    K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.updateHistoryButtons(); K.updateHeader(); K.markDirty();
    U.drawAux();
  }

  // -------------------------------------------------------------------------
  // Capas estilo FlipaClip en modo animación: estructura compartida por cuadros
  // -------------------------------------------------------------------------
  let animLayerSyncLock = false, animPropsRaf = 0;
  function composeAnimFrame(f) {
    const c = K.createCanvas(f.width, f.height); const ctx = c.getContext('2d');
    const frameIdx = Math.max(0, anim.frames.indexOf(f));
    // Carpetas: la capa de tipo 'folder' agrupa a las capas con layer.folder === su clave
    const folderMap = {}; f.layers.forEach((l) => { if (l.type === 'folder') folderMap[l.folder || l.name] = l; });
    const effOf = (l) => {
      const ownVis = l.visible !== false; const ownOp = l.opacity == null ? 1 : l.opacity;
      const fo = (l.type !== 'folder' && l.folder && folderMap[l.folder]) ? folderMap[l.folder] : null;
      if (!fo || fo === l) return { visible: ownVis, opacity: ownOp, solo: !!l.solo, clipped: !!l.clipped, folder: null };
      return { visible: ownVis && fo.visible !== false, opacity: ownOp * (fo.opacity == null ? 1 : fo.opacity), solo: !!l.solo || !!fo.solo, clipped: !!l.clipped || !!fo.clipped, folder: fo };
    };
    const effs = f.layers.map(effOf);
    const anySolo = f.layers.some((l, i) => effs[i].solo && effs[i].visible && effs[i].opacity > 0);
    f.layers.forEach((l, i) => {
      if (l.type === 'folder') return;
      const e = effs[i];
      if (!e.visible || e.opacity <= 0) return;
      if (anySolo && !e.solo) return;
      let kf = null;
      try { kf = getLayerKeyframeTransform(l.id, frameIdx); } catch (err) { kf = null; }
      ctx.save();
      const kfOpacity = kf ? Math.max(0, Math.min(1, kf.opacity)) : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, e.opacity * kfOpacity));
      ctx.globalCompositeOperation = l.blend || 'source-over';
      if (kf) {
        ctx.translate(f.width / 2 + kf.x, f.height / 2 + kf.y);
        if (kf.rotation) ctx.rotate(kf.rotation * Math.PI / 180);
        if (kf.scaleX !== 1 || kf.scaleY !== 1) ctx.scale(kf.scaleX, kf.scaleY);
        ctx.translate(-f.width / 2, -f.height / 2);
      }
      if (e.clipped) {
        let base = null;
        for (let j = i - 1; j >= 0; j--) {
          const b = f.layers[j]; if (b.type === 'folder') continue;
          if (e.folder && effs[j].folder === e.folder) continue;
          const be = effs[j]; if (be.visible && be.opacity > 0 && !be.clipped && (!anySolo || be.solo)) { base = b; break; }
        }
        if (base) {
          const tmp = K.createCanvas(f.width, f.height); const tc = tmp.getContext('2d');
          tc.drawImage(l.canvas, 0, 0);
          tc.globalCompositeOperation = 'destination-in'; tc.drawImage(base.canvas, 0, 0);
          ctx.drawImage(tmp, 0, 0);
        }
      } else ctx.drawImage(l.canvas, 0, 0);
      ctx.restore();
    });
    return c;
  }
  function makeFrameLayerFrom(templateLayer, existing, w, h) {
    const c = (existing && existing.canvas && existing.canvas.width === w && existing.canvas.height === h)
      ? K.copyCanvas(existing.canvas) : K.createCanvas(w, h);
    return {
      id: templateLayer.id, name: templateLayer.name, canvas: c, ctx: c.getContext('2d'),
      visible: templateLayer.visible, opacity: templateLayer.opacity, blend: templateLayer.blend,
      clipped: !!templateLayer.clipped, alphaLock: !!templateLayer.alphaLock, locked: !!templateLayer.locked,
      solo: !!templateLayer.solo, type: templateLayer.type || 'raster', folder: templateLayer.folder || null,
      model3d: templateLayer.model3d ? JSON.parse(JSON.stringify(templateLayer.model3d)) : undefined
    };
  }
  function syncAnimLayerStructure() {
    if (animLayerSyncLock || !anim.barVisible || !K.state.doc || !anim.frames.length) return;
    const cur = anim.current; if (cur < 0 || cur >= anim.frames.length) return;
    animLayerSyncLock = true;
    try {
      const doc = K.state.doc;
      try { syncPoolWithDoc(); } catch (e) {}
      const activeSnap = captureAnimFrame(); if (!activeSnap) return;
      const oldActive = anim.frames[cur];
      if (oldActive) { activeSnap.fid = ensureFrameFid(oldActive); if (oldActive.durationMs != null) activeSnap.durationMs = oldActive.durationMs; }
      else ensureFrameFid(activeSnap);
      anim.frames[cur] = activeSnap;
      const template = doc.layers;
      for (let fi = 0; fi < anim.frames.length; fi++) {
        if (fi === cur) continue;
        const f = anim.frames[fi];
        const oldById = new Map(f.layers.map((l) => [l.id, l]));
        const legacy = f.layers.length > 0 && !f.layers.some((l) => template.some((tl) => tl.id === l.id));
        const newLayers = template.map((tl, idx) => {
          const existing = oldById.get(tl.id) || (legacy ? f.layers[idx] : null) || null;
          return makeFrameLayerFrom(tl, existing, f.width, f.height);
        });
        f.layers = newLayers; f.activeLayerId = doc.activeLayerId;
        renderLayers3D(f.layers);
        f.composite = composeAnimFrame(f);
        invalidateFrameThumb(f);
      }
      renderAnimStrip();
    } finally { animLayerSyncLock = false; }
  }
  function syncAnimLayerProps() {
    if (animLayerSyncLock || !anim.barVisible || !K.state.doc || !anim.frames.length) return;
    const cur = anim.current; if (cur < 0 || cur >= anim.frames.length) return;
    animLayerSyncLock = true;
    try {
      const doc = K.state.doc;
      try { syncPoolWithDoc(); } catch (e) {}
      const activeSnap = captureAnimFrame(); if (!activeSnap) return;
      const oldActive = anim.frames[cur];
      if (oldActive) { activeSnap.fid = ensureFrameFid(oldActive); if (oldActive.durationMs != null) activeSnap.durationMs = oldActive.durationMs; }
      else ensureFrameFid(activeSnap);
      anim.frames[cur] = activeSnap;
      const template = doc.layers;
      for (let fi = 0; fi < anim.frames.length; fi++) {
        if (fi === cur) continue;
        const f = anim.frames[fi];
        const oldById = new Map(f.layers.map((l) => [l.id, l]));
        const legacy = f.layers.length > 0 && !f.layers.some((l) => template.some((tl) => tl.id === l.id));
        f.layers = template.map((tl, idx) => {
          const fl = oldById.get(tl.id) || (legacy ? f.layers[idx] : null); if (!fl) return null;
          fl.name = tl.name; fl.visible = tl.visible; fl.opacity = tl.opacity; fl.blend = tl.blend;
          fl.clipped = !!tl.clipped; fl.alphaLock = !!tl.alphaLock; fl.locked = !!tl.locked; fl.solo = !!tl.solo;
          fl.type = tl.type || 'raster'; fl.folder = tl.folder || null;
          if (tl.model3d) fl.model3d = JSON.parse(JSON.stringify(tl.model3d));
          return fl;
        }).filter(Boolean);
        f.activeLayerId = doc.activeLayerId;
        f.composite = composeAnimFrame(f);
        invalidateFrameThumb(f);
      }
      renderAnimStrip();
    } finally { animLayerSyncLock = false; }
  }
  function scheduleAnimPropsSync() {
    if (animPropsRaf) return;
    animPropsRaf = requestAnimationFrame(() => { animPropsRaf = 0; syncAnimLayerProps(); });
  }

  function drawOnion() {
    const dialogOpen = !!($('animationDialog') && $('animationDialog').open);
    const mode = anim.onion ? anim.onionMode : 'none';
    if (mode === 'none' || (!anim.barVisible && !dialogOpen) || anim.current < 0 || !anim.frames.length) return;
    const doc = K.state.doc; if (!doc) return;
    const overlay = K.el.overlay; if (!overlay) return;
    const ctx = overlay.getContext('2d');
    const leaves = Math.max(1, Math.min(5, anim.onionLeaves || 1));
    const start = Math.max(0.05, Math.min(1, anim.onionOpacityStart));
    const end = Math.max(0.05, Math.min(1, anim.onionOpacityEnd));
    const far = Math.max(0.01, start * end); // En ibis: opacidad más lejana = Primera × Última
    const alphaFor = (k) => (leaves <= 1 ? start : start + (far - start) * ((k - 1) / (leaves - 1)));
    const drawLeaf = (frame, alpha, tint) => {
      if (!frame || alpha <= 0.004) return;
      const tmp = K.createCanvas(doc.width, doc.height); const tc = tmp.getContext('2d');
      tc.drawImage(frame.composite, 0, 0, frame.width, frame.height, 0, 0, doc.width, doc.height);
      tc.globalCompositeOperation = 'source-in'; tc.fillStyle = tint; tc.fillRect(0, 0, doc.width, doc.height);
      ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(tmp, 0, 0); ctx.restore();
    };
    for (let k = leaves; k >= 1; k--) {
      if (mode === 'prev' || mode === 'both') {
        const f = anim.frames[anim.current - k];
        if (f) drawLeaf(f, alphaFor(k), anim.onionPrevColor);
      }
      if (mode === 'next' || mode === 'both') {
        const f = anim.frames[anim.current + k];
        if (f) drawLeaf(f, alphaFor(k), anim.onionNextColor);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Fondo / BG multimedia (imagen o vídeo) del Modo clip (pista Fondo / BG)
  // -------------------------------------------------------------------------
  let animBgVideoRaf = 0, animBgVideoLast = 0;
  function animBgIsActive() {
    if (!anim.bgMedia || anim.bgHidden) return false;
    const dlg = $('animationDialog');
    return !!(anim.barVisible || (dlg && dlg.open));
  }
  // Recorte del fondo: tramo de fotogramas y, para vídeo, tramo de tiempo de origen.
  function ensureAnimBgTrim() {
    const n = Math.max(1, anim.frames.length);
    const raw = anim.bgTrim && typeof anim.bgTrim === 'object' ? anim.bgTrim : {};
    const custom = raw.custom === true;
    let sf = custom ? animInt(raw.startFrame == null ? 0 : raw.startFrame, 0, Math.max(0, n - 1), 0) : 0;
    let ef = custom ? animInt(raw.endFrame == null ? n - 1 : raw.endFrame, 0, Math.max(0, n - 1), n - 1) : Math.max(0, n - 1);
    if (ef < sf) ef = sf;
    const m = anim.bgMedia;
    let dur = 0;
    if (m && m.type === 'video' && m.video && isFinite(m.video.duration) && m.video.duration > 0) dur = m.video.duration;
    let st = Math.max(0, +raw.startTime || 0), et = +raw.endTime || 0;
    if (dur > 0) {
      if (st > dur) st = 0;
      if (et <= 0 || et > dur) et = dur;
      if (et <= st + 0.01) { st = 0; et = dur; }
    } else if (m && m.type === 'video') { et = Math.max(st, et || 0); }
    else { st = 0; et = 0; }
    anim.bgTrim = { startFrame: sf, endFrame: ef, startTime: st, endTime: et, custom };
    return anim.bgTrim;
  }
  function animBgTimeRange(m) {
    m = m || anim.bgMedia;
    if (!m || m.type !== 'video' || !m.video) return null;
    const dur = isFinite(m.video.duration) && m.video.duration > 0 ? m.video.duration : 0;
    if (!dur) return null;
    const t = ensureAnimBgTrim();
    let st = Math.max(0, Math.min(dur, t.startTime || 0));
    let et = t.endTime > 0 ? Math.min(dur, t.endTime) : dur;
    if (et <= st + 0.02) { st = 0; et = dur; }
    return { start: st, end: et, duration: dur };
  }
  function animBgFrameInRange(frameIdx) {
    const n = Math.max(1, anim.frames.length);
    const idx = frameIdx == null ? anim.current : frameIdx;
    if (idx < 0) return true;
    const t = ensureAnimBgTrim();
    return idx >= t.startFrame && idx <= t.endFrame && (anim.frames.length === 0 || idx < n);
  }
  // Dibuja el medio de fondo ajustado tipo «cubrir» dentro del rectángulo indicado
  function animBgDrawRect(ctx, x, y, w, h, frameIdx) {
    const m = anim.bgMedia; if (!m) return false;
    if (frameIdx !== null && frameIdx !== undefined && !animBgFrameInRange(frameIdx)) return false;
    let src = null, sw = 0, sh = 0;
    if (m.type === 'video') {
      const v = m.video;
      if (v && v.readyState >= 2 && v.videoWidth) { src = v; sw = v.videoWidth; sh = v.videoHeight; }
    } else {
      const img = m.drawable || m.img;
      if (img) { src = img; sw = img.width || img.naturalWidth || 0; sh = img.height || img.naturalHeight || 0; }
    }
    if (!src || !sw || !sh) return false;
    const sc = Math.max(w / sw, h / sh); const dw = sw * sc, dh = sh * sc;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, x + w / 2 - dw / 2, y + h / 2 - dh / 2, dw, dh);
    ctx.restore();
    return true;
  }
  function invalidateAnimBgThumbs() {
    (anim.frames || []).forEach((f) => { try { invalidateFrameThumb(f); } catch (e) {} });
    try { resetClipThumbState && resetClipThumbState(); } catch (e) {}
  }
  function stopAnimBgVideoLoop() {
    if (animBgVideoRaf) { cancelAnimationFrame(animBgVideoRaf); animBgVideoRaf = 0; }
    animBgVideoLast = 0;
    if (K.state) K.state._animVideoBg = false;
  }
  function startAnimBgVideoLoop() {
    stopAnimBgVideoLoop();
    const m = anim.bgMedia; if (!m || m.type !== 'video' || !m.video) return;
    if (K.state) K.state._animVideoBg = animBgIsActive();
    const step = (now) => {
      animBgVideoRaf = 0;
      const mm = anim.bgMedia, active = animBgIsActive();
      if (K.state) K.state._animVideoBg = !!(mm && mm.type === 'video' && active);
      if (!mm || mm.type !== 'video' || !active) { return; }
      // Recorte de tiempo del vídeo: mantener la reproducción dentro del tramo elegido
      try {
        const v = mm.video, tr = animBgTimeRange(mm);
        if (v && tr && tr.end - tr.start < tr.duration - 0.05) {
          if (v.currentTime >= tr.end - 0.015 || v.currentTime < tr.start - 0.06 || v.ended) {
            v.currentTime = tr.start;
            const pp = v.play(); if (pp && pp.catch) pp.catch(() => {});
          }
        }
      } catch (e) {}
      if (now - animBgVideoLast >= 40) {
        animBgVideoLast = now;
        try { K.renderComposite && K.renderComposite(); } catch (e) {}
        const dlg = $('animationDialog');
        if (dlg && dlg.open && !previewNeedsRunner() && !anim.playing) { const f = anim.frames[anim.current]; if (f) { const cv = $('animCanvas'); if (cv) drawFrameToCtx(cv.getContext('2d'), f, cv.width, cv.height); } }
      }
      animBgVideoRaf = requestAnimationFrame(step);
    };
    animBgVideoRaf = requestAnimationFrame(step);
  }
  function refreshAnimBgUI() {
    invalidateAnimBgThumbs();
    if (animBgIsActive()) { const m = anim.bgMedia; if (m && m.type === 'video' && m.video) { try { const p = m.video.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } }
    startAnimBgVideoLoop();
    try { renderClipUI(); } catch (e) {}
    try { renderAnimStrip(); } catch (e) {}
    try { const f = anim.frames[anim.current]; if (f) renderAnimPreview(f); } catch (e) {}
    try { K.renderComposite && K.renderComposite(); K.markDirty && K.markDirty(); } catch (e) {}
    // Reafirmar el bucle del vídeo después de actualizar la interfaz del Modo clip
    if (anim.bgMedia && anim.bgMedia.type === 'video' && animBgIsActive()) startAnimBgVideoLoop();
  }
  function disposeAnimBgMedia() {
    const m = anim.bgMedia; if (!m) return;
    try { if (m.video) { m.video.pause(); m.video.removeAttribute('src'); m.video.load && m.video.load(); } } catch (e) {}
    try { if (m.url) URL.revokeObjectURL(m.url); } catch (e) {}
    if (m.drawable && typeof m.drawable.close === 'function') { try { m.drawable.close(); } catch (e) {} }
    anim.bgMedia = null;
    anim.bgTrim = null;
    stopAnimBgVideoLoop();
  }
  async function setAnimBgMedia(blobOrFile, nameHint, opts) {
    opts = opts || {};
    if (!blobOrFile) return false;
    const type = blobOrFile.type || '';
    const name = nameHint || blobOrFile.name || 'Fondo';
    const isVideo = /^video\//.test(type) || /\.(mp4|webm|mov|m4v|mkv|3gp)$/i.test(name);
    disposeAnimBgMedia();
    try {
      if (isVideo) {
        const url = URL.createObjectURL(blobOrFile);
        const v = document.createElement('video');
        v.muted = true; v.loop = false; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = url;
        const syncVideo = () => {
          if (!anim.bgMedia || anim.bgMedia.video !== v) return;
          try {
            ensureAnimBgTrim();
            const tr = animBgTimeRange(anim.bgMedia);
            if (tr && (v.currentTime >= tr.end - 0.02 || v.currentTime < tr.start - 0.05 || v.ended)) {
              v.currentTime = tr.start;
              const pp = v.play(); if (pp && pp.catch) pp.catch(() => {});
            }
          } catch (e) {}
          try { renderAnimStrip(); const f = anim.frames[anim.current]; if (f) renderAnimPreview(f); K.renderComposite && K.renderComposite(); } catch (e) {}
          try { syncBgTrimPop(); } catch (e) {}
          // Asegura que el bucle de repintado siga activo tras cargar/volver a reproducir el vídeo
          try { startAnimBgVideoLoop(); } catch (e) {}
        };
        ['loadeddata', 'canplay', 'playing', 'seeked', 'timeupdate'].forEach((evt) => v.addEventListener(evt, syncVideo));
        anim.bgMedia = { type: 'video', name, mime: type || 'video/mp4', video: v, url, blob: blobOrFile };
        anim.bgTrim = Object.assign({ startFrame: 0, endFrame: Math.max(0, anim.frames.length - 1), startTime: 0, endTime: 0, custom: false }, opts.trim || {});
        anim.bgHidden = false;
        try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      } else {
        const drawable = opts.drawable || await blobToDrawable(blobOrFile);
        anim.bgMedia = { type: 'image', name, mime: type || 'image/png', drawable, blob: blobOrFile };
        anim.bgTrim = Object.assign({ startFrame: 0, endFrame: Math.max(0, anim.frames.length - 1), startTime: 0, endTime: 0, custom: false }, opts.trim || {});
        anim.bgHidden = false;
      }
      ensureAnimBgTrim();
      if (K.state.doc) K.state.doc._bgLocked = !!anim.fixBg;
      refreshAnimBgUI();
      if (!opts.silent) K.showToast(`Fondo insertado: ${name}`);
      return true;
    } catch (e) { try { disposeAnimBgMedia(); } catch (err) {} K.showToast('No se pudo insertar el fondo'); return false; }
  }
  function openAnimBgPicker() {
    if (!K.state.doc) return;
    try { if (window.KreaAndroid && typeof KreaAndroid.pickBackgroundMedia === 'function' && KreaAndroid.pickBackgroundMedia()) return; } catch (e) {}
    let inp = $('animBgInput');
    if (!inp) {
      inp = document.createElement('input'); inp.type = 'file'; inp.id = 'animBgInput'; inp.accept = 'image/*,video/*'; inp.hidden = true;
      document.body.appendChild(inp);
      inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) await setAnimBgMedia(f); });
    }
    inp.value = ''; inp.click();
  }
  async function receiveNativeBackgroundMedia(dataUrl, name) {
    if (!dataUrl) { K.showToast('No se pudo leer el fondo elegido'); return; }
    try {
      let blob;
      if (U.dataURLToBlob) blob = U.dataURLToBlob(dataUrl);
      else { const res = await fetch(dataUrl); blob = await res.blob(); }
      let ext = ''; const m = /^data:([^;,]+)/.exec(dataUrl); const mime = (blob && blob.type) || (m && m[1]) || 'image/png';
      const base = String(name || 'Fondo').replace(/[\\/:*?"<>|]/g, '_').trim() || 'Fondo';
      if (!/\.[a-z0-9]{2,5}$/i.test(base)) ext = /^video\//.test(mime) ? '.mp4' : '.png';
      const file = new File([blob], base + ext, { type: mime });
      await setAnimBgMedia(file, file.name);
    } catch (e) { K.showToast('No se pudo insertar el fondo'); }
  }

  // -------------------------------------------------------------------------
  // Recorte de tramos del fondo (imagen/vídeo) y controles del popover
  // -------------------------------------------------------------------------
  function closeAnimToolPops(keepId) {
    ['animBgTrimPop', 'animKeyframePop'].forEach((id) => { if (id !== keepId) $(id)?.classList.add('hidden'); });
    if (keepId !== 'animAudioPop') { try { closeAudioPopover(); } catch (e) {} }
    if (keepId !== 'animClipFpsPop') { try { toggleClipFpsPop(false); } catch (e) {} }
  }
  function syncBgTrimPop() {
    const pop = $('animBgTrimPop'), m = anim.bgMedia; if (!pop || pop.classList.contains('hidden')) return;
    const n = Math.max(1, anim.frames.length);
    const tr = ensureAnimBgTrim();
    const nm = $('animBgTrimName');
    if (nm) nm.textContent = m ? `${m.type === 'video' ? '🎞' : '🖼'} ${m.name || (m.type === 'video' ? 'Vídeo' : 'Imagen')} · fijo detrás de las capas` : 'Sin fondo multimedia';
    const sf = $('animBgTrimStartF'), ef = $('animBgTrimEndF');
    if (sf) { sf.min = '0'; sf.max = String(Math.max(0, n - 1)); sf.value = String(tr.startFrame); sf.disabled = !m || n <= 1; }
    if (ef) { ef.min = '0'; ef.max = String(Math.max(0, n - 1)); ef.value = String(tr.endFrame); ef.disabled = !m || n <= 1; }
    if ($('animBgTrimStartFVal')) $('animBgTrimStartFVal').textContent = 'F' + (tr.startFrame + 1);
    if ($('animBgTrimEndFVal')) $('animBgTrimEndFVal').textContent = 'F' + (tr.endFrame + 1);
    const vf = $('animBgTrimVideoFields');
    const isVid = !!(m && m.type === 'video' && m.video);
    if (vf) { try { vf.hidden = !isVid; } catch (e) {} vf.style.display = isVid ? '' : 'none'; }
    if (isVid) {
      const dur = isFinite(m.video.duration) && m.video.duration > 0 ? m.video.duration : 0;
      const rt = animBgTimeRange(m) || { start: 0, end: dur || 1, duration: dur || 1 };
      const st = $('animBgTrimStartT'), et = $('animBgTrimEndT');
      if (st) { st.min = '0'; st.max = String(Math.max(0.1, dur || 1)); st.step = '0.01'; st.value = String(rt.start); st.disabled = !dur; }
      if (et) { et.min = '0'; et.max = String(Math.max(0.1, dur || 1)); et.step = '0.01'; et.value = String(rt.end); et.disabled = !dur; }
      if ($('animBgTrimStartTVal')) $('animBgTrimStartTVal').textContent = rt.start.toFixed(2) + ' s';
      if ($('animBgTrimEndTVal')) $('animBgTrimEndTVal').textContent = rt.end.toFixed(2) + ' s';
    }
    const hint = $('animBgTrimHint');
    if (hint) hint.textContent = m
      ? (isVid ? 'El fondo se repite dentro del tramo de vídeo elegido y queda fijo detrás de las capas en los fotogramas seleccionados.' : 'La imagen queda fija detrás de las capas en los fotogramas del tramo elegido; puedes ampliarlo o reducirlo con los controles.')
      : 'Inserta primero una imagen o vídeo desde la sección Fondo / BG.';
  }
  function setAnimBgTrim(patch, opts) {
    opts = opts || {};
    const n = Math.max(1, anim.frames.length);
    const cur = ensureAnimBgTrim();
    const next = Object.assign({}, cur, patch || {});
    next.custom = patch && Object.prototype.hasOwnProperty.call(patch, 'custom') ? !!patch.custom : true;
    next.startFrame = animInt(next.startFrame, 0, Math.max(0, n - 1), 0);
    next.endFrame = animInt(next.endFrame, next.startFrame, Math.max(0, n - 1), n - 1);
    if (next.endFrame < next.startFrame) next.endFrame = next.startFrame;
    const m = anim.bgMedia;
    if (m && m.type === 'video' && m.video) {
      const dur = isFinite(m.video.duration) && m.video.duration > 0 ? m.video.duration : 0;
      if (dur > 0) {
        next.startTime = Math.max(0, Math.min(dur, +next.startTime || 0));
        next.endTime = +next.endTime > 0 ? Math.min(dur, +next.endTime) : dur;
        if (next.endTime <= next.startTime + 0.02) { next.startTime = 0; next.endTime = dur; }
      }
    } else { next.startTime = 0; next.endTime = 0; }
    anim.bgTrim = next;
    if (m && m.type === 'video' && m.video) {
      const tr = animBgTimeRange(m);
      if (tr && (m.video.currentTime < tr.start - 0.05 || m.video.currentTime >= tr.end - 0.02 || m.video.ended)) {
        try { m.video.currentTime = tr.start; const pp = m.video.play(); if (pp && pp.catch) pp.catch(() => {}); } catch (e) {}
      }
    }
    if (!opts.silent) {
      try { syncBgTrimPop(); } catch (e) {}
      invalidateAnimBgThumbs();
      try { if (animBgIsActive() && m && m.type === 'video') { const pp = m.video && m.video.play(); if (pp && pp.catch) pp.catch(() => {}); } } catch (e) {}
      startAnimBgVideoLoop();
      try { renderClipUI(); } catch (e) {}
      try { renderAnimStrip(); const f = anim.frames[anim.current]; if (f) renderAnimPreview(f); K.renderComposite && K.renderComposite(); } catch (e) {}
      try { K.markDirty && K.markDirty(); markProjectMedia('animation'); } catch (e) {}
    }
  }
  function openBgTrimPop() {
    if (!anim.bgMedia) { K.showToast('Inserta primero una imagen o vídeo en la sección Fondo / BG'); return; }
    closeAnimToolPops('animBgTrimPop');
    const pop = $('animBgTrimPop'); if (!pop) return;
    pop.classList.remove('hidden');
    pop.dataset.v = '1';
    syncBgTrimPop();
  }

  // -------------------------------------------------------------------------
  // Keyframes por capa (posición, escala, rotación y opacidad interpoladas)
  // -------------------------------------------------------------------------
  function keyframeIdentity() { return { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 }; }
  function ensureAnimKeyframes() {
    if (!anim.keyframes || typeof anim.keyframes !== 'object' || Array.isArray(anim.keyframes)) anim.keyframes = {};
    return anim.keyframes;
  }
  function layerKeyframeList(layerId) {
    const map = ensureAnimKeyframes();
    const list = map[layerId];
    if (!Array.isArray(list)) return [];
    return list.slice().sort((a, b) => (+a.frame || 0) - (+b.frame || 0));
  }
  function normalizeKeyframe(k, frame) {
    const f = frame == null ? (+k.frame || 0) : frame;
    const sx = Math.max(0.05, Math.min(8, k.scaleX == null ? (k.scale == null ? 1 : +k.scale) : +k.scaleX));
    const sy = Math.max(0.05, Math.min(8, k.scaleY == null ? (k.scale == null ? 1 : +k.scale) : +k.scaleY));
    return {
      frame: Math.max(0, Math.round(f)),
      x: Math.max(-10000, Math.min(10000, +k.x || 0)),
      y: Math.max(-10000, Math.min(10000, +k.y || 0)),
      scaleX: sx, scaleY: sy,
      rotation: Math.max(-3600, Math.min(3600, +k.rotation || 0)),
      opacity: Math.max(0, Math.min(1, k.opacity == null ? 1 : +k.opacity))
    };
  }
  function getLayerKeyframeTransform(layerId, frameIdx) {
    const list = layerKeyframeList(layerId);
    if (!list.length) return null;
    const idx = Math.max(0, +frameIdx || 0);
    let a = null, b = null;
    for (const k of list) {
      if ((+k.frame || 0) <= idx) a = k;
      if ((+k.frame || 0) >= idx) { b = k; break; }
    }
    if (!a) a = list[0];
    if (!b) b = list[list.length - 1];
    const ka = normalizeKeyframe(a), kb = normalizeKeyframe(b);
    if (ka.frame === kb.frame || a === b) return ka;
    const t = Math.max(0, Math.min(1, (idx - ka.frame) / Math.max(1, kb.frame - ka.frame)));
    return {
      x: ka.x + (kb.x - ka.x) * t, y: ka.y + (kb.y - ka.y) * t,
      scaleX: ka.scaleX + (kb.scaleX - ka.scaleX) * t, scaleY: ka.scaleY + (kb.scaleY - ka.scaleY) * t,
      rotation: ka.rotation + (kb.rotation - ka.rotation) * t,
      opacity: ka.opacity + (kb.opacity - ka.opacity) * t
    };
  }
  function hasExactLayerKeyframe(layerId, frameIdx) {
    const idx = Math.max(0, Math.round(+frameIdx || 0));
    return layerKeyframeList(layerId).some((k) => (+k.frame || 0) === idx);
  }
  function setLayerKeyframe(layerId, frameIdx, vals, opts) {
    if (!layerId) return null;
    opts = opts || {};
    const map = ensureAnimKeyframes();
    const idx = Math.max(0, Math.min(Math.max(0, anim.frames.length - 1), Math.round(+frameIdx || 0)));
    const prev = layerKeyframeList(layerId).find((k) => (+k.frame || 0) === idx) || {};
    const nk = normalizeKeyframe(Object.assign({}, prev, vals || {}, { frame: idx }), idx);
    const list = layerKeyframeList(layerId).filter((k) => (+k.frame || 0) !== idx);
    list.push(nk); list.sort((a, b) => (+a.frame || 0) - (+b.frame || 0));
    map[layerId] = list;
    if (!opts.silent) refreshAnimKeyframeViews();
    return nk;
  }
  function deleteLayerKeyframe(layerId, frameIdx, opts) {
    opts = opts || {};
    const map = ensureAnimKeyframes(); const idx = Math.max(0, Math.round(+frameIdx || 0));
    const list = layerKeyframeList(layerId);
    const next = list.filter((k) => (+k.frame || 0) !== idx);
    if (next.length === list.length) return false;
    if (next.length) map[layerId] = next; else delete map[layerId];
    if (!opts.silent) refreshAnimKeyframeViews();
    return true;
  }
  function hasActiveKeyframes() {
    if (!anim.frames.length) return false;
    const map = ensureAnimKeyframes();
    return Object.keys(map).some((id) => Array.isArray(map[id]) && map[id].length > 0);
  }
  function refreshAnimKeyframeViews() {
    if (!K.state.doc) return;
    try { syncCurrentFrame(); } catch (e) {}
    const doc = K.state.doc;
    for (let i = 0; i < anim.frames.length; i++) {
      const f = anim.frames[i]; if (!f) continue;
      try {
        f.composite = (i === anim.current) ? K.composeDocumentCanvas(doc.width, doc.height, { includeBackground: false }) : composeAnimFrame(f);
        invalidateFrameThumb(f);
      } catch (e) {}
    }
    try { renderAnimStrip(); const f = anim.frames[anim.current]; if (f) renderAnimPreview(f); K.renderComposite(); K.updateLayerThumbnails && K.updateLayerThumbnails(); K.markDirty && K.markDirty(); } catch (e) {}
    try { markProjectMedia('animation'); } catch (e) {}
    try { renderClipUI(); } catch (e) {}
    try { syncKeyframePop(); } catch (e) {}
  }
  function updateKeyframeButtonState() {
    const btn = $('animClipKeyframe'); if (!btn) return;
    const layer = K.activeLayer ? K.activeLayer() : null;
    if (!layer) { btn.classList.remove('active'); btn.disabled = true; return; }
    btn.disabled = false;
    const list = layerKeyframeList(layer.id);
    const exact = hasExactLayerKeyframe(layer.id, anim.current);
    btn.classList.toggle('active', !!exact);
    btn.title = list.length ? `Keyframes de ${layer.name} (${list.length})${exact ? ' · keyframe en este fotograma' : ''}` : 'Keyframes de la capa actual';
    btn.setAttribute('aria-pressed', exact ? 'true' : 'false');
  }
  function syncKeyframePop() {
    updateKeyframeButtonState();
    const pop = $('animKeyframePop'); if (!pop || pop.classList.contains('hidden')) return;
    const layer = K.activeLayer ? K.activeLayer() : null;
    if (!layer) { pop.classList.add('hidden'); return; }
    const kf = getLayerKeyframeTransform(layer.id, anim.current) || keyframeIdentity();
    const exact = hasExactLayerKeyframe(layer.id, anim.current);
    const list = layerKeyframeList(layer.id);
    if ($('animKfTitle')) $('animKfTitle').textContent = `Keyframes · ${layer.name}`;
    if ($('animKfInfo')) $('animKfInfo').textContent = `Fotograma F${Math.max(0, anim.current) + 1} de ${Math.max(1, anim.frames.length)} · ${list.length} keyframe${list.length === 1 ? '' : 's'}${exact ? ' · keyframe aquí' : ''}`;
    const set = (id, val, txt) => {
      const el = $(id); if (el) { const s = String(val); if (document.activeElement !== el || el.dataset.kfDirty !== '1') el.value = s; const out = $(id + 'Val'); if (out) out.textContent = txt; }
    };
    set('animKfX', Math.round(kf.x), Math.round(kf.x) + ' px');
    set('animKfY', Math.round(kf.y), Math.round(kf.y) + ' px');
    set('animKfScale', Math.round(kf.scaleX * 100), Math.round(kf.scaleX * 100) + '%');
    set('animKfRot', Math.round(kf.rotation), Math.round(kf.rotation) + '°');
    set('animKfOpacity', Math.round(kf.opacity * 100), Math.round(kf.opacity * 100) + '%');
    const del = $('animKfDelete'); if (del) del.disabled = !exact;
  }
  function readKeyframeSliders() {
    return {
      x: +($('animKfX')?.value || 0), y: +($('animKfY')?.value || 0),
      scaleX: Math.max(0.1, (+($('animKfScale')?.value || 100)) / 100),
      scaleY: Math.max(0.1, (+($('animKfScale')?.value || 100)) / 100),
      rotation: +($('animKfRot')?.value || 0),
      opacity: Math.max(0, Math.min(1, (+($('animKfOpacity')?.value || 100)) / 100))
    };
  }
  function applyKeyframeSliders() {
    const layer = K.activeLayer ? K.activeLayer() : null; if (!layer) return;
    setLayerKeyframe(layer.id, anim.current, readKeyframeSliders());
  }
  function openKeyframePop() {
    if (!anim.frames.length) { K.showToast('Activa la animación o el Modo clip para usar keyframes'); return; }
    const layer = K.activeLayer ? K.activeLayer() : null; if (!layer) return;
    if (layer.type === 'folder') { K.showToast('Selecciona una capa de dibujo (no una carpeta) para sus keyframes'); return; }
    closeAnimToolPops('animKeyframePop');
    const pop = $('animKeyframePop'); if (!pop) return;
    pop.classList.remove('hidden');
    syncKeyframePop();
  }

  // -------------------------------------------------------------------------
  // Free Canvas: dibujar fuera del lienzo en un margen alrededor del documento
  // -------------------------------------------------------------------------
  let freeDraw = null;
  function freePadFor(doc) { return Math.max(32, Math.round(Math.min(doc.width, doc.height) * 0.3)); }
  function ensureFreeCanvas() {
    const doc = K.state && K.state.doc; const cv = $('freeCanvas'); if (!cv || !doc) return null;
    const pad = freePadFor(doc);
    const w = doc.width + pad * 2, h = doc.height + pad * 2;
    if (cv.width !== w || cv.height !== h) {
      let old = null, oldPad = 0;
      if (cv.width > 1 && cv.height > 1 && cv._pad != null) { try { old = K.copyCanvas(cv); oldPad = cv._pad; } catch (e) {} }
      cv.width = w; cv.height = h; cv._pad = pad;
      if (old) { try { cv.getContext('2d').drawImage(old, pad - oldPad, pad - oldPad); } catch (e) {} }
      else cv._dirty = false;
    }
    cv._pad = pad;
    cv.style.left = (-(pad / doc.width) * 100).toFixed(4) + '%';
    cv.style.top = (-(pad / doc.height) * 100).toFixed(4) + '%';
    cv.style.width = (((doc.width + pad * 2) / doc.width) * 100).toFixed(4) + '%';
    cv.style.height = (((doc.height + pad * 2) / doc.height) * 100).toFixed(4) + '%';
    return cv;
  }
  function restoreFreeCanvasSnapshot(snapshot) {
    const cv = $('freeCanvas'); if (!cv || !snapshot) return;
    ensureFreeCanvas();
    const c = cv.getContext('2d');
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, cv.width, cv.height);
    if (snapshot.width === cv.width && snapshot.height === cv.height) c.drawImage(snapshot, 0, 0);
    else c.drawImage(snapshot, 0, 0, cv.width, cv.height);
    c.restore();
    cv._dirty = true;
    try { K.renderComposite && K.renderComposite(); } catch (e) {}
  }
  function freeCanvasDocPoint(e) {
    const doc = K.state.doc, stage = K.el.stage; if (!doc || !stage) return null;
    const rect = stage.getBoundingClientRect();
    const lw = stage.offsetWidth || rect.width || doc.width, lh = stage.offsetHeight || rect.height || doc.height;
    const cx = (rect.left + rect.right) / 2, cy = (rect.top + rect.bottom) / 2;
    const dx = e.clientX - cx, dy = e.clientY - cy;
    const z = +K.viewZoom || 1, rot = ((+K.viewRot || 0) * Math.PI) / 180, cos = Math.cos(rot), sin = Math.sin(rot);
    const rx = dx * cos + dy * sin, ry = -dx * sin + dy * cos;
    const off = K.state.touchOffset || { x: 0, y: 0 };
    const lx = rx / z + lw / 2 + (off.x || 0) / z, ly = ry / z + lh / 2 + (off.y || 0) / z;
    return { x: (lx / lw) * doc.width, y: (ly / lh) * doc.height };
  }
  function freeClipOutsideDoc(ctx, cv, doc, pad) {
    ctx.beginPath();
    ctx.rect(0, 0, cv.width, cv.height);
    ctx.rect(pad, pad, doc.width, doc.height);
    try { ctx.clip('evenodd'); } catch (e) { try { ctx.clip(); } catch (e2) {} }
  }
  function freePaintPoints(ctx, cv, doc, pad, pts, st) {
    if (!pts || !pts.length) return;
    ctx.save();
    freeClipOutsideDoc(ctx, cv, doc, pad);
    ctx.globalCompositeOperation = st.eraser ? 'destination-out' : 'source-over';
    ctx.globalAlpha = Math.max(0.01, Math.min(1, st.opacity == null ? 1 : st.opacity));
    ctx.strokeStyle = st.color || '#111827'; ctx.fillStyle = st.color || '#111827';
    ctx.lineWidth = Math.max(1, st.size || 24); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (pts.length === 1 || (pts.length === 2 && pts[0].x === pts[1].x && pts[0].y === pts[1].y)) {
      const p = pts[pts.length - 1];
      ctx.beginPath(); ctx.arc(p.x + pad, p.y + pad, Math.max(0.5, (st.size || 24) / 2), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(pts[0].x + pad, pts[0].y + pad);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x + pad, pts[i].y + pad);
      ctx.stroke();
    }
    ctx.restore();
  }
  function freeCanvasDirty() { const cv = $('freeCanvas'); if (cv) { try { cv._dirty = true; } catch (e) {} } }
  function paintLayerStrokeOnFreeCanvas(s) {
    if (!K.state || !K.state.freeCanvasOn || !s || !s.points || !s.points.length) return;
    const doc = K.state.doc; if (!doc) return;
    const size = Math.max(1, +(s.opts && s.opts.size) || 24), edge = size * 0.55;
    const near = s.points.some((p) => p.x < edge || p.y < edge || p.x > doc.width - edge || p.y > doc.height - edge);
    if (!near) return;
    const cv = ensureFreeCanvas(); if (!cv) return;
    const pad = cv._pad;
    const before = K.copyCanvas(cv);
    const ctx = cv.getContext('2d');
    const op = K.clamp(s.compositeAlpha == null ? (s.opts && s.opts.opacity != null ? s.opts.opacity : 1) : s.compositeAlpha, 0.005, 1);
    freePaintPoints(ctx, cv, doc, pad, s.points, { color: s.color || '#111827', eraser: !!s.isEraser, size, opacity: op });
    freeCanvasDirty();
    const after = K.copyCanvas(cv);
    try {
      K.pushHistory({
        undo() { restoreFreeCanvasSnapshot(before); },
        redo() { restoreFreeCanvasSnapshot(after); }
      });
    } catch (e) {}
    try { markProjectMedia('document'); } catch (e) {}
  }
  function onFreeDrawMove(e) {
    if (!freeDraw || e.pointerId !== freeDraw.id) return;
    const p = freeCanvasDocPoint(e); if (!p) return;
    const doc = K.state.doc, cv = freeDraw.cv;
    freePaintPoints(cv.getContext('2d'), cv, doc, freeDraw.pad, [freeDraw.last, p], freeDraw.st);
    freeDraw.last = p; freeDraw.pts.push(p);
    try { e.preventDefault(); } catch (err) {}
  }
  function onFreeDrawUp(e) {
    if (!freeDraw || e.pointerId !== freeDraw.id) return;
    window.removeEventListener('pointermove', onFreeDrawMove, true);
    window.removeEventListener('pointerup', onFreeDrawUp, true);
    window.removeEventListener('pointercancel', onFreeDrawUp, true);
    const fd = freeDraw; freeDraw = null;
    const cv = fd.cv; const after = K.copyCanvas(cv);
    freeCanvasDirty();
    try { K.pushHistory({ undo() { restoreFreeCanvasSnapshot(fd.before); }, redo() { restoreFreeCanvasSnapshot(after); } }); } catch (err) {}
    try { K.markDirty && K.markDirty(); markProjectMedia('document'); } catch (err) {}
  }
  function onFreeDrawDown(e) {
    if (!K.state || !K.state.freeCanvasOn || !K.state.doc) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (freeDraw) return;
    const t = e.target;
    if (!(t && t.closest)) return;
    if (t.closest('#canvasStage, .sidebar, .popup-panel, .anim-bar, .quick-strip, .bottombar, .tool-palette, .ref-window, .fill-bar, dialog, button, input, select, textarea, .aclip-tool-pop, .aclip-toolbar, .aclip-body, .aclip-transport, .aclip-foot-status')) return;
    const doc = K.state.doc, layer = K.activeLayer ? K.activeLayer() : null;
    if (!layer) return;
    if (layer.type === 'folder') { K.showToast('No se puede pintar en una carpeta. Elige una capa de dibujo.'); return; }
    if (layer.visible === false) { K.showToast('La capa activa está oculta. Hazla visible para dibujar.'); return; }
    if (layer.locked) { K.showToast('La capa está bloqueada.'); return; }
    if (K.state.tool !== 'brush' && K.state.tool !== 'eraser') { try { K.setTool('brush'); } catch (err) {} }
    const p = freeCanvasDocPoint(e); if (!p) return;
    const pad = freePadFor(doc);
    if (p.x < -pad || p.y < -pad || p.x > doc.width + pad || p.y > doc.height + pad) return;
    const cv = ensureFreeCanvas(); if (!cv) return;
    const before = K.copyCanvas(cv);
    const opts = K.currentBrushOptions ? K.currentBrushOptions() : {};
    const isEraser = K.state.tool === 'eraser';
    const op = K.clamp(opts.opacity == null ? 1 : +opts.opacity, 0.01, 1);
    freeDraw = {
      id: e.pointerId, before, cv, pad, last: p, pts: [p],
      st: { color: isEraser ? '#000000' : (K.state.color || '#111827'), eraser: isEraser, size: Math.max(1, +(opts.size || 24)), opacity: op }
    };
    freePaintPoints(cv.getContext('2d'), cv, doc, pad, [p, p], freeDraw.st);
    freeCanvasDirty();
    window.addEventListener('pointermove', onFreeDrawMove, true);
    window.addEventListener('pointerup', onFreeDrawUp, true);
    window.addEventListener('pointercancel', onFreeDrawUp, true);
    try { e.preventDefault(); } catch (err) {}
  }
  function setFreeCanvas(on, opts) {
    opts = opts || {};
    if (!K.state) return;
    const next = !!on;
    if (K.state.freeCanvasOn === next && !opts.force) { }
    K.state.freeCanvasOn = next;
    const ws = K.el.workspace || document.getElementById('workspace');
    if (ws) ws.classList.toggle('free-canvas-on', next);
    if (next) ensureFreeCanvas();
    const btn = $('animClipFree');
    if (btn) { btn.classList.toggle('active', next); btn.setAttribute('aria-pressed', next ? 'true' : 'false'); }
    const mi = document.querySelector('#animBarMenu [data-anim-action="free-canvas"]');
    if (mi) { mi.classList.toggle('active', next); mi.setAttribute('aria-checked', next ? 'true' : 'false'); }
    try { K.fitCanvas && K.fitCanvas(); K.renderOverlay && K.renderOverlay(); } catch (e) {}
    try { K.renderComposite && K.renderComposite(); } catch (e) {}
    try { window.KreaNativeEngine && window.KreaNativeEngine.tick && window.KreaNativeEngine.tick(); } catch (e) {}
    if (!opts.silent) K.showToast(next ? 'Free Canvas activado: puedes dibujar fuera del lienzo' : 'Free Canvas desactivado');
    try { document.dispatchEvent(new CustomEvent('krea:freecanvas', { detail: { on: next } })); } catch (e) {}
  }
  function getFreeCanvasDataURL() {
    const cv = $('freeCanvas'); if (!cv || !cv.width || !cv._dirty) return null;
    try { ensureFreeCanvas(); return cv.toDataURL('image/png'); } catch (e) { return null; }
  }
  async function loadFreeCanvasData(dataUrl) {
    const cv = ensureFreeCanvas(); if (!cv) return;
    const c = cv.getContext('2d');
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, cv.width, cv.height); c.restore();
    cv._dirty = false;
    if (!dataUrl) { try { K.renderComposite && K.renderComposite(); } catch (e) {} return; }
    try {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl; });
      const c2 = cv.getContext('2d');
      c2.drawImage(img, 0, 0, cv.width, cv.height);
      cv._dirty = true;
      try { K.renderComposite && K.renderComposite(); } catch (e) {}
    } catch (e) {}
  }

  function drawFrameToCtx(ctx, frame, cw, ch) {
    ctx.fillStyle = '#22262b'; ctx.fillRect(0, 0, cw, ch);
    if (!frame) return;
    const bg = animIsHex(frame.background) ? frame.background : '#ffffff';
    const sc = Math.min(cw / frame.width, ch / frame.height);
    const dw = frame.width * sc, dh = frame.height * sc;
    const ox = (cw - dw) / 2, oy = (ch - dh) / 2;
    ctx.fillStyle = bg; ctx.fillRect(ox, oy, dw, dh);
    const fIdx = Math.max(0, anim.frames.indexOf(frame));
    if (animBgIsActive()) animBgDrawRect(ctx, ox, oy, dw, dh, fIdx);
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, dw, dh); ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(frame.composite, 0, 0, frame.width, frame.height, ox, oy, dw, dh);
    ctx.restore();
  }
  // Caché de miniaturas por fotograma (evita recomponer todas las tiras en sesiones largas)
  const frameThumbCache = new WeakMap();
  function frameThumbFor(frame, w, h) {
    if (!frame) return null;
    let entry = frameThumbCache.get(frame);
    if (!entry) { entry = Object.create(null); frameThumbCache.set(frame, entry); }
    const key = w + 'x' + h;
    if (!entry[key]) {
      const c = K.createCanvas(w, h);
      try { drawFrameToCtx(c.getContext('2d'), frame, w, h); } catch (e) { return null; }
      entry[key] = c;
    }
    return entry[key];
  }
  function invalidateFrameThumb(frame) { if (frame) frameThumbCache.delete(frame); }

  // Vista previa de la hoja Animación: si solo hay 0–1 cuadros se muestra un
  // muñeco genérico corriendo (dibujo propio) a los fps configurados.
  let runnerTimer = 0, runnerIdx = 0;
  function previewNeedsRunner() { const d = $('animationDialog'); return !!(d && d.open && anim.frames.length <= 1); }
  function drawRunnerFrame(ctx, W, H, idx) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    if (animBgIsActive()) animBgDrawRect(ctx, 0, 0, W, H, Math.max(0, Math.min(anim.frames.length - 1, anim.current)));
    const ph = ((idx % 6) / 6) * Math.PI * 2;
    const cx = W * 0.60, cy = H * 0.58, u = H / 360;
    ctx.translate(cx, cy); ctx.scale(u, u);
    ctx.strokeStyle = '#1d2126'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const limb = (x, y, a1, a2, l1, l2) => {
      const x1 = x + Math.sin(a1) * l1, y1 = y + Math.cos(a1) * l1;
      const x2 = x1 + Math.sin(a1 + a2) * l2, y2 = y1 + Math.cos(a1 + a2) * l2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };
    const bob = Math.abs(Math.sin(ph)) * 7;
    ctx.save(); ctx.translate(0, -bob); ctx.rotate(0.2);
    // torso
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -84); ctx.stroke();
    // cabeza
    ctx.beginPath(); ctx.arc(6, -108, 20, 0, Math.PI * 2); ctx.stroke();
    // brazos (opuestos a las piernas)
    const swing = Math.sin(ph);
    limb(2, -78, swing * 1.15 + 0.15, 1.15 + 0.45 * Math.max(0, -swing), 34, 30);
    limb(2, -78, -swing * 1.15 + 0.15, 1.15 + 0.45 * Math.max(0, swing), 34, 30);
    // piernas
    const legA = -swing * 0.95;
    const kneeA = 0.25 + 1.05 * Math.max(0, -swing);
    limb(0, 0, legA, kneeA, 44, 42);
    const legB = swing * 0.95;
    const kneeB = 0.25 + 1.05 * Math.max(0, swing);
    limb(0, 0, legB, kneeB, 44, 42);
    ctx.restore();
    ctx.restore();
  }
  function stopRunner() { if (runnerTimer) { clearTimeout(runnerTimer); runnerTimer = 0; } }
  function startRunner() {
    if (runnerTimer) return;
    const step = () => {
      runnerTimer = 0;
      if (!previewNeedsRunner()) { if (anim.frames.length) { const f = anim.frames[anim.current] || anim.frames[0]; const cv = $('animCanvas'); if (cv) drawFrameToCtx(cv.getContext('2d'), f, cv.width, cv.height); } return; }
      const cv = $('animCanvas');
      if (cv) drawRunnerFrame(cv.getContext('2d'), cv.width, cv.height, runnerIdx++);
      runnerTimer = setTimeout(step, Math.max(30, 1000 / Math.max(1, anim.fps)));
    };
    step();
  }
  function renderAnimPreview(frame) {
    const cv = $('animCanvas'); if (!cv) return;
    if (previewNeedsRunner()) { startRunner(); return; }
    stopRunner();
    drawFrameToCtx(cv.getContext('2d'), frame || null, cv.width, cv.height);
  }

  // ---------------- Popover de duración del clip (anclado a la miniatura) ----------------
  function clipPopEl() { return $('clipPopover'); }
  function closeClipPopover() { clipPopEl()?.classList.add('hidden'); }
  function activeThumbEl() {
    const bar = $('animBarFrames'); const cur = bar && bar.querySelector(`.anim-thumb[data-index="${anim.current}"]`);
    if (cur) return cur;
    return document.querySelector(`#animFrames .anim-thumb[data-index="${anim.current}"]`);
  }
  function syncClipPopover() {
    const pop = clipPopEl(); if (!pop || pop.classList.contains('hidden')) return;
    const n = anim.frames.length; if (!n) { closeClipPopover(); return; }
    const cur = Math.max(0, Math.min(anim.current, n - 1)); const f = anim.frames[cur]; if (!f) return;
    const dur = Math.round(frameDuration(f));
    const autoMs = 1000 / Math.max(1, anim.fps);
    const frames = Math.max(1, Math.round(dur / autoMs));
    const range = $('cpDuration'); if (range && document.activeElement !== range) range.value = String(Math.max(20, Math.min(10000, dur)));
    const cnt = $('cpCount'); if (cnt) cnt.textContent = String(frames);
    const sec = $('cpSeconds'); if (sec) sec.textContent = (dur / 1000).toFixed(2) + 's';
    const fr = $('cpFramesRow'); if (fr) fr.classList.toggle('hidden', !anim.videoMode);
    const fc = $('cpFrames'); if (fc && document.activeElement !== fc) fc.value = String(frames);
    const del = $('cpDel'); if (del) del.disabled = n <= 1;
    const ntc = $('cpNotch'); const anchor = activeThumbEl();
    if (ntc && anchor) {
      const pr = pop.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
      ntc.style.left = Math.round(Math.max(18, Math.min(pr.width - 18, ar.left + ar.width / 2 - pr.left))) + 'px';
    }
  }
  function positionClipPopover(anchor) {
    const pop = clipPopEl(); if (!pop) return;
    const ar = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    if (!ar || !ar.width) return;
    const pw = pop.offsetWidth || 320, ph = pop.offsetHeight || 170;
    const vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.max(8, Math.min(vw - pw - 8, ar.left + ar.width / 2 - pw / 2));
    let top = ar.top - ph - 12;
    if (top < 8) top = Math.min(vh - ph - 8, ar.bottom + 12);
    pop.style.left = Math.round(left) + 'px'; pop.style.top = Math.round(top) + 'px';
  }
  function openClipPopover(anchor) {
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    stopAnimPlay(true);
    const pop = clipPopEl(); if (!pop) return;
    pop.classList.remove('hidden');
    positionClipPopover(anchor || activeThumbEl());
    syncClipPopover();
    // Reanclar cuando termine de pintarse (por si cambia el alto al mostrar el conteo de fotogramas)
    requestAnimationFrame(() => { positionClipPopover(anchor || activeThumbEl()); syncClipPopover(); });
  }
  function setClipDurationMs(ms) {
    const f = anim.frames[anim.current]; if (!f) return;
    f.durationMs = Math.max(20, Math.min(10000, Math.round(+ms || 0)));
    renderAnimStrip(); renderAnimPreview(f); syncClipDialog(); syncClipPopover();
  }

  function renderPlaybackFrame(frame) {
    renderAnimPreview(frame);
    const doc = K.state.doc, overlay = K.el.overlay;
    if (!doc || !overlay || overlay.width !== doc.width || overlay.height !== doc.height) return;
    const ctx = overlay.getContext('2d');
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, doc.width, doc.height);
    if (frame) {
      const bg = animIsHex(frame.background) ? frame.background : '#ffffff';
      ctx.fillStyle = bg; ctx.fillRect(0, 0, doc.width, doc.height);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(frame.composite, 0, 0, frame.width, frame.height, 0, 0, doc.width, doc.height);
    }
    ctx.restore();
  }
  function restoreStageAfterPlayback() {
    try { K.renderOverlay(); U.drawAux(); } catch (e) {}
  }

  function updateAnimStripActive() {
    document.querySelectorAll('#animFrames .anim-thumb[data-index], #animBarFrames .anim-thumb[data-index], #animClipFilmstrip .anim-thumb[data-index]').forEach((el) => {
      el.classList.toggle('active', +el.dataset.index === anim.current);
    });
  }

  function readExportOptions() {
    const n = anim.frames.length || 1;
    const fmt = ($('animExportFormat') && $('animExportFormat').value) || 'webm';
    const res = ($('animExportRes') && $('animExportRes').value) || 'original';
    const from = animInt($('animExportFrom') ? $('animExportFrom').value : 1, 1, n, 1);
    const to = animInt($('animExportTo') ? $('animExportTo').value : n, 1, n, n);
    const fps = $('animExportFps') ? Math.max(0, parseInt($('animExportFps').value, 10) || 0) : 0;
    const repeat = $('animExportRepeat') ? animInt($('animExportRepeat').value, 1, 10, 1) : 1;
    const audioEl = $('animExportAudio');
    const audio = audioEl ? !!audioEl.checked : true;
    const batch = $('animExportBatch') ? Math.max(0, Math.min(9999, parseInt($('animExportBatch').value, 10) || 0)) : 0;
    const cols = $('animExportCols') ? Math.max(0, Math.min(999, parseInt($('animExportCols').value, 10) || 0)) : 0;
    return { format: fmt, resolution: res, from, to, fps, repeat, audio, batch, cols };
  }
  function spriteGridInfo(opts) {
    const seq = buildSpriteSequence(opts);
    const m = exportMetrics(opts);
    const n = seq.length;
    let cols = opts.cols > 0 ? opts.cols : Math.max(1, Math.ceil(Math.sqrt(n)));
    cols = Math.max(1, Math.min(n, cols));
    const rows = Math.max(1, Math.ceil(n / cols));
    let cw = m.ew, ch = m.eh;
    const maxSheet = 8192;
    const factor = Math.min(1, maxSheet / Math.max(1, cols * cw), maxSheet / Math.max(1, rows * ch));
    if (factor < 1) { cw = Math.max(2, Math.floor(cw * factor)); ch = Math.max(2, Math.floor(ch * factor)); }
    return { seq, n, cols, rows, cw, ch, sheetW: cols * cw, sheetH: rows * ch };
  }
  function updateExportSummary() {
    const box = $('animExportSummary'); if (!box) return;
    const n = anim.frames.length;
    if (!n) { box.textContent = 'Añade al menos un cuadro para exportar.'; return; }
    const opts = readExportOptions();
    const f0 = anim.frames[0];
    const resSel = opts.resolution || 'original';
    const cap = resSel === 'original' ? 1920 : Math.max(240, +resSel || 1920);
    const sc = Math.min(1, cap / Math.max(f0.width, f0.height));
    const w = Math.max(2, Math.round((f0.width * sc) / 2) * 2), h = Math.max(2, Math.round((f0.height * sc) / 2) * 2);
    const isSprite = opts.format === 'sprites-png' || opts.format === 'sprites-xml' || opts.format === 'sprites-pack';
    const order = isSprite ? null : buildExportSequence(opts);
    const ms = isSprite ? 0 : order.reduce((sum, o) => sum + o.dur, 0);
    const lo = Math.min(opts.from, opts.to), hi = Math.max(opts.from, opts.to);
    const fmtName = opts.format === 'gif' ? 'GIF animado'
      : opts.format === 'png' ? 'Secuencia PNG (.zip)'
      : opts.format === 'sprites-png' ? 'Hoja de sprites PNG'
      : opts.format === 'sprites-xml' ? 'Atlas XML de sprites'
      : opts.format === 'sprites-pack' ? 'Sprites PNG + XML (.zip)'
      : 'Vídeo WebM';
    const tracksAudio = audioTracksWithData().filter((t) => !t.muted && (t.volume == null ? 1 : +t.volume) > 0).length;
    const audioTxt = tracksAudio ? (opts.audio ? ` · audio (${tracksAudio} pista${tracksAudio === 1 ? '' : 's'})` : ' · sin audio') : ' · sin audio';
    if (isSprite) {
      const g = spriteGridInfo(opts);
      const lote = opts.format === 'sprites-pack' ? ' · 1 hoja + XML' : '';
      box.innerHTML = `<strong>${fmtName}</strong> · F${lo}–F${hi} (${g.n} fotograma${g.n === 1 ? '' : 's'}) · cuadrícula ${g.cols} × ${g.rows} · hoja ${g.sheetW} × ${g.sheetH} px · celda ${g.cw} × ${g.ch} px${lote}`;
    } else {
      const loteTxt = opts.format === 'png' && opts.batch > 0 ? ` · lotes de ${opts.batch}` : '';
      box.innerHTML = `<strong>${fmtName}</strong> · F${lo}–F${hi} (${order.length} cuadro${order.length === 1 ? '' : 's'}) · ${(ms / 1000).toFixed(2)} s · ${w} × ${h} px · ${opts.fps ? opts.fps + ' fps' : anim.fps + ' fps'}${opts.repeat > 1 ? ' · ×' + opts.repeat : ''}${loteTxt}${opts.format === 'webm' ? audioTxt : ''}`;
    }
    const hint = $('animExportHint');
    if (hint) hint.textContent = opts.format === 'gif'
      ? 'GIF animado local en bucle (hasta 800 px; sin sonido).'
      : opts.format === 'png'
        ? (opts.batch > 0 ? `ZIP local con un PNG por fotograma dividido en carpetas lote_01, lote_02… de ${opts.batch} imágenes (sin sonido).` : 'ZIP local con un PNG por fotograma en la raíz (sin sonido).')
        : opts.format === 'sprites-png'
          ? 'PNG secuencial con todos los fotogramas en una cuadrícula (orden F desde → hasta, sin ping-pong ni repeticiones).'
          : opts.format === 'sprites-xml'
            ? 'Atlas XML (estilo TexturePacker/Starling) con la posición y duración de cada fotograma en la hoja PNG.'
            : opts.format === 'sprites-pack'
              ? 'ZIP local con la hoja de sprites PNG y su atlas XML listos para motores 2D.'
              : 'Vídeo WebM local con la duración, velocidad y audio seleccionados.';
    const batchRow = $('animExportBatchRow'); if (batchRow) batchRow.style.display = opts.format === 'png' ? '' : 'none';
    const colsRow = $('animExportColsRow'); if (colsRow) colsRow.style.display = isSprite ? '' : 'none';
    const repRow = $('animExportRepeatRow'); if (repRow) repRow.style.display = isSprite ? 'none' : '';
    const aLbl = $('animExportAudioLbl');
    if (aLbl) aLbl.textContent = opts.format !== 'webm' ? 'solo WebM' : (tracksAudio ? (tracksAudio === 1 ? '1 pista' : tracksAudio + ' pistas') : 'sin pistas');
    const aChk = $('animExportAudio'); if (aChk) { aChk.disabled = tracksAudio === 0 || opts.format !== 'webm'; }
  }

  function updateAnimInfo() {
    const n = anim.frames.length;
    const cur = anim.current >= 0 && anim.current < n ? anim.current : 0;
    const barInfo = $('animBarInfo'); if (barInfo) barInfo.textContent = n ? `${cur + 1}/${n}` : '0/0';
    const layerBadge = $('animLayerBadge'); if (layerBadge) layerBadge.classList.toggle('hidden', !anim.barVisible);
    const cmItem = document.querySelector('#animBarMenu [data-anim-action="clip-mode"]');
    if (cmItem) { cmItem.classList.toggle('active', !!anim.clipMode); cmItem.setAttribute('aria-checked', anim.clipMode ? 'true' : 'false'); }
    const fcItem = document.querySelector('#animBarMenu [data-anim-action="free-canvas"]');
    if (fcItem) { fcItem.classList.toggle('active', !!K.state.freeCanvasOn); fcItem.setAttribute('aria-checked', K.state.freeCanvasOn ? 'true' : 'false'); }
    try { updateKeyframeButtonState(); } catch (e) {}
    const dupSec = document.querySelector('#animBarMenu [data-anim-action="dup-section"]'); if (dupSec) dupSec.disabled = n === 0;
    ['animBarPlay', 'animBarAdd'].forEach((id) => { const b = $(id); if (b) b.disabled = n === 0; });
    const delClip = document.querySelector('#animBarMenu [data-anim-action="delete"]');
    if (delClip) delClip.disabled = n <= 1;
    const audioClear = $('animMenuAudioClear'); const audioSep = $('animMenuAudioSep');
    const showAudioClear = !!(anim.audioTracks && anim.audioTracks.some((t) => t && t.blob));
    if (audioClear) { audioClear.hidden = !showAudioClear; audioClear.disabled = !showAudioClear; }
    if (audioSep) audioSep.hidden = !showAudioClear;
    const fpsRange = $('animFpsRange');
    if (fpsRange) {
      if (document.activeElement !== fpsRange) fpsRange.value = String(anim.fps);
      fpsRange.disabled = !!anim.videoMode;
    }
    const fpsVal = $('animFpsVal'); if (fpsVal) fpsVal.textContent = String(anim.fps);
    ['animFpsMinus', 'animFpsPlus'].forEach((id) => { const b = $(id); if (b) b.disabled = !!anim.videoMode; });
    document.querySelectorAll('#animLoopSeg [data-loop]').forEach((b) => {
      const on = b.dataset.loop === anim.loopMode;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (b.dataset.loop === 'pingpong') b.disabled = !!anim.videoMode;
    });
    const mode = anim.onion ? anim.onionMode : 'none';
    document.querySelectorAll('#animOnionModeSeg [data-onion-mode]').forEach((b) => {
      const on = b.dataset.onionMode === mode;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const onionOpts = $('animOnionOpts'); if (onionOpts) onionOpts.classList.toggle('disabled', mode === 'none');
    const setRange = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = String(v); };
    setRange('animOnionLeaves', anim.onionLeaves);
    setRange('animOnionStart', Math.round(anim.onionOpacityStart * 100));
    setRange('animOnionEnd', Math.round(anim.onionOpacityEnd * 100));
    const setTxt = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    setTxt('animOnionLeavesVal', String(anim.onionLeaves));
    setTxt('animOnionStartVal', Math.round(anim.onionOpacityStart * 100) + '%');
    setTxt('animOnionEndVal', Math.round(anim.onionOpacityEnd * 100) + '%');
    const setVal = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = v; };
    setVal('animOnionPrevColor', anim.onionPrevColor); setVal('animOnionNextColor', anim.onionNextColor);
    document.querySelectorAll('.anim-swatches[data-onion-color]').forEach((grp) => {
      const target = grp.dataset.onionColor === 'prev' ? anim.onionPrevColor : anim.onionNextColor;
      grp.querySelectorAll('.anim-swatch').forEach((sw) => sw.classList.toggle('active', (sw.dataset.color || '').toLowerCase() === target));
      const inp = grp.querySelector('input[type="color"]');
      if (inp) {
        if (document.activeElement !== inp) inp.value = target;
        inp.classList.toggle('active', target.toLowerCase() !== '#808080');
      }
    });
    document.querySelectorAll('#animBarPlay').forEach((btn) => {
      btn.innerHTML = `<svg><use href="#i-${anim.playing ? 'pause' : 'play'}"></use></svg>`;
      btn.classList.toggle('playing', anim.playing);
      btn.title = anim.playing ? 'Pausar' : 'Reproducir';
    });
    if ($('clipConfigDialog')?.open) syncClipDialog();
    syncClipPopover();
    syncClipRangeUI();
    updateClipRecUI();
    if (anim.clipMode && anim.barVisible) { try { renderClipUI(); } catch (e) {} }
    updateExportSummary();
  }

  function makeAnimThumb(frame, i, compact) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'anim-thumb' + (i === anim.current ? ' active' : '') + (compact ? ' compact' : '');
    b.dataset.index = String(i);
    b.title = `Fotograma ${i + 1} · ${Math.round(frameDuration(frame))} ms (toca de nuevo para configurar; mantén pulsado o arrastra para reordenar)`;
    const cv = document.createElement('canvas'); cv.width = compact ? 64 : 96; cv.height = compact ? 64 : 72;
    const cachedThumb = frameThumbFor(frame, cv.width, cv.height);
    if (cachedThumb) cv.getContext('2d').drawImage(cachedThumb, 0, 0);
    else drawFrameToCtx(cv.getContext('2d'), frame, cv.width, cv.height);
    const num = document.createElement('span'); num.textContent = compact ? String(i + 1) : String(i + 1).padStart(2, '0');
    const dur = document.createElement('i'); dur.className = 'anim-thumb-dur';
    dur.textContent = frame.durationMs != null ? Math.round(frame.durationMs) + ' ms' : `1/${anim.fps}`;
    b.append(cv, num, dur);
    let pressTimer = 0, dragState = null, scrollState = null, suppressClick = false;
    const stripOf = () => b.parentElement;
    const findTarget = (clientX) => {
      const st = stripOf(); if (!st) return i;
      const thumbs = [...st.querySelectorAll('.anim-thumb[data-index]')];
      let target = i;
      for (const t of thumbs) {
        const r = t.getBoundingClientRect(); const mid = r.left + r.width / 2;
        if (clientX > mid) target = +t.dataset.index;
      }
      return Math.max(0, Math.min(anim.frames.length - 1, target));
    };
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const startX = e.clientX, startY = e.clientY; const isMouse = e.pointerType === 'mouse';
      const beginDrag = () => {
        dragState = { pointerId: e.pointerId, startX, startY, target: i };
        b.classList.add('dragging');
        try { b.setPointerCapture(e.pointerId); } catch (err) {}
      };
      const onMove = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (!dragState && !scrollState) {
          if (Math.hypot(dx, dy) > 7) {
            clearTimeout(pressTimer);
            if (isMouse) beginDrag();
            else { const st = stripOf(); scrollState = { startScroll: st ? st.scrollLeft : 0, startX }; }
          } else return;
        }
        if (scrollState) {
          ev.preventDefault();
          const st = stripOf(); if (st) st.scrollLeft = scrollState.startScroll - (ev.clientX - scrollState.startX);
          return;
        }
        if (!dragState) return;
        ev.preventDefault();
        b.style.transform = `translateX(${Math.max(-72, Math.min(72, dx))}px)`;
        const target = findTarget(ev.clientX);
        dragState.target = target;
        document.querySelectorAll('.anim-thumb.drag-over').forEach((n) => n.classList.remove('drag-over'));
        if (target !== i) {
          const el = stripOf() && stripOf().querySelector(`.anim-thumb[data-index="${target}"]`);
          if (el) el.classList.add('drag-over');
        }
      };
      const onUp = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        clearTimeout(pressTimer);
        if (dragState) {
          const from = i, to = dragState.target;
          suppressClick = true; setTimeout(() => { suppressClick = false; }, 80);
          b.style.transform = '';
          document.querySelectorAll('.anim-thumb.drag-over').forEach((n) => n.classList.remove('drag-over'));
          b.classList.remove('dragging');
          try { b.releasePointerCapture(e.pointerId); } catch (err) {}
          dragState = null;
          cleanup();
          if (to !== from) moveAnimFrame(from, to);
        } else {
          if (scrollState) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 80); scrollState = null; }
          cleanup();
        }
      };
      const cleanup = () => {
        clearTimeout(pressTimer);
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        b.classList.remove('dragging');
      };
      if (!isMouse) pressTimer = setTimeout(() => { if (!dragState && !scrollState) beginDrag(); }, 300);
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });
    b.addEventListener('click', (e) => {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
      if (anim.clipMode) {
        closeClipPopover();
        handleClipThumbClick(i);
        if (i !== anim.current) selectAnimFrame(i); else syncClipRangeUI();
        return;
      }
      if (i === anim.current) { openClipPopover(b); }
      else { closeClipPopover(); selectAnimFrame(i); }
    });
    return b;
  }

  function renderAnimStrip() {
    pruneOrphanAnimState();
    const strip = $('animBarFrames');
    const fs = $('animClipFilmstrip');
    const clipOn = !!anim.clipMode;
    // En modo clip solo se construye la tira visible (la barra antigua está oculta)
    if (strip) {
      strip.innerHTML = '';
      if (!clipOn) anim.frames.forEach((frame, i) => strip.appendChild(makeAnimThumb(frame, i, true)));
    }
    if (fs) {
      fs.innerHTML = '';
      if (clipOn) anim.frames.forEach((frame, i) => { const th = makeAnimThumb(frame, i, true); th.classList.add('film-thumb'); fs.appendChild(th); });
    }
    updateAnimInfo();
    syncClipRangeUI();
  }
  // Resalta y mantiene visible el fotograma actual en la tira de fotogramas del modo clip
  function syncClipFilmstrip(idx, selSet) {
    const fs = $('animClipFilmstrip'); if (!fs) return;
    fs.querySelectorAll('.anim-thumb[data-index]').forEach((el) => {
      const i = +el.dataset.index;
      el.classList.toggle('active', i === idx);
      if (selSet) el.classList.toggle('sel', selSet.has(i));
    });
    const at = fs.querySelector('.anim-thumb[data-index="' + idx + '"]'); if (!at) return;
    const fr = fs.getBoundingClientRect(), ar = at.getBoundingClientRect();
    if (!(fr.width > 0)) return;
    if (ar.left < fr.left + 6) fs.scrollLeft -= (fr.left + 6 - ar.left);
    else if (ar.right > fr.right - 6) fs.scrollLeft += (ar.right - (fr.right - 6));
  }

  // -------------------------------------------------------------------------
  // Modo clip avanzado (propuesta ibisPaint/FlipaClip): se activa desde ⋮ y
  // sustituye la barra simple por una línea de tiempo con capas apiladas de
  // abajo hacia arriba, ojos de visibilidad, +Capa, audio, FPS, Fijar BG,
  // selección manual, Copiar e Insertar Atrás/Adelante.
  // -------------------------------------------------------------------------
  function cloneAnimFrame(f) {
    return {
      fid: newFrameFid(),
      width: f.width, height: f.height, background: f.background || null, dpi: f.dpi || 96,
      activeLayerId: f.activeLayerId, durationMs: f.durationMs == null ? null : f.durationMs,
      layers: f.layers.map((l) => ({
        id: l.id, name: l.name, canvas: K.copyCanvas(l.canvas), ctx: null, visible: l.visible !== false, opacity: l.opacity,
        blend: l.blend, clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo,
        type: l.type || 'raster', folder: l.folder || null, model3d: l.model3d ? JSON.parse(JSON.stringify(l.model3d)) : undefined
      })),
      composite: K.copyCanvas(f.composite)
    };
  }
  function clampClipSelection() {
    const n = anim.frames.length;
    if (!Array.isArray(anim.clipSel)) anim.clipSel = [];
    const seen = new Set(), out = [];
    anim.clipSel.forEach((v) => { const i = Math.round(+v); if (Number.isFinite(i) && i >= 0 && i < n && !seen.has(i)) { seen.add(i); out.push(i); } });
    out.sort((a, b) => a - b);
    anim.clipSel = out;
    if (!out.length && n > 0 && !anim.clipManual) anim.clipSel = [Math.max(0, Math.min(n - 1, anim.current))];
    if (n <= 0) anim.clipSel = [];
    if (n > 0 && (anim.current < 0 || anim.current >= n)) anim.current = Math.max(0, Math.min(n - 1, anim.current));
  }
  const clampClipRange = clampClipSelection;
  let clipUISig = '', clipLockPlayheadScroll = false;
  function clipUISigNow() {
    const doc = K.state.doc || {};
    const audioSig = (anim.audioTracks || []).map((t) => [t.id, t.label, t.name, t.blob ? 1 : 0, t.muted ? 1 : 0, t.volume, t.offset, t.trimStart, t.trimEnd, t.duration, t.fadeIn || 0, t.fadeOut || 0, t.loop ? 1 : 0].join(':')).join(',') + '|' + (anim.audioActiveId || '') + '|' + (clipAudioRec.recording ? clipAudioRec.trackId : '');
    return [anim.frames.length, (doc.layers || []).map((l) => [l.id, l.name, l.visible !== false ? 1 : 0, l.locked ? 1 : 0, l.type || 'r'].join(':')).join(','), doc.activeLayerId || '', String(doc.background || ''), audioSig, anim.bgHidden ? 1 : 0, anim.fixBg ? 1 : 0, anim.clipManual ? 1 : 0, anim.clipCollapsed ? 1 : 0, anim.bgMedia ? (anim.bgMedia.type + ':' + (anim.bgMedia.name || '')) : '', (() => { const t = anim.bgTrim ? [anim.bgTrim.startFrame, anim.bgTrim.endFrame, anim.bgTrim.startTime, anim.bgTrim.endTime, anim.bgTrim.custom ? 1 : 0].join(',') : ''; return t; })(), (() => { const map = anim.keyframes && typeof anim.keyframes === 'object' ? anim.keyframes : {}; return Object.keys(map).map((id) => id + ':' + (Array.isArray(map[id]) ? map[id].map((k) => k.frame).join('.') : '')).join(','); })()].join('|');
  }
  const A_CLIP_AUDIO_SVG = '<svg class="aclip-ticon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.4V6.2l9-1.8v10.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.7" cy="17.4" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="15.7" cy="15.3" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  function clipLayerTypeIcon(l) {
    if (!l) return 'i-brush';
    if (l.type === 'folder') return 'i-folder';
    if (l.type === 'adjust') return 'i-filter';
    if (l.type === 'text') return 'i-text';
    if (l.type === '3d') return 'i-cube';
    if (l.type === 'vector') return 'i-vector-square';
    return 'i-brush';
  }
  function selectClipLayer(id) {
    const doc = K.state.doc; if (!doc || !doc.layers.some((l) => l.id === id)) return;
    doc.activeLayerId = id;
    try { K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.renderComposite(); } catch (e) {}
    renderClipUI(); syncClipRangeUI();
  }
  function toggleClipLayerVisible(id) {
    const doc = K.state.doc; if (!doc) return;
    const l = doc.layers.find((x) => x.id === id); if (!l) return;
    let before = null; try { before = K.captureLayerState(); } catch (e) {}
    l.visible = (l.visible === false);
    try { if (before && K.pushStructuralHistory) K.pushStructuralHistory(before); } catch (e) {}
    try { K.renderComposite(); K.rebuildLayerList(); K.updateLayerProperties(); K.updateLayerThumbnails(); K.markDirty(); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('krea:layers', { detail: { kind: 'props' } })); } catch (e) {}
    renderClipUI(); syncClipRangeUI(); updateAnimInfo();
  }
  function toggleClipBgVisible() {
    if (anim.fixBg) { K.showToast('Fondo fijado: desactiva «Fijar BG» para cambiar su visibilidad'); return; }
    const doc = K.state.doc; if (!doc) return;
    if (!anim.bgHidden) { anim.bgPrev = typeof doc.background === 'string' ? doc.background : '#ffffff'; anim.bgHidden = true; }
    else anim.bgHidden = false;
    const newBg = anim.bgHidden ? null : (anim.bgPrev || '#ffffff');
    doc.background = newBg;
    if (Array.isArray(anim.frames)) anim.frames.forEach((f) => { f.background = newBg; });
    if (anim.bgMedia) { try { refreshAnimBgUI(); } catch (e) {} }
    try { syncCurrentFrame(); K.renderComposite(); K.updateLayerThumbnails(); K.markDirty(); } catch (e) {}
    renderAnimStrip(); renderClipUI(); syncClipRangeUI(); updateAnimInfo();
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
  }
  function setFixBg(on) {
    anim.fixBg = !!on;
    if (K.state.doc) K.state.doc._bgLocked = anim.fixBg;
    persistAnimPrefs();
    renderClipUI(); syncClipRangeUI(); updateAnimInfo();
    K.showToast(anim.fixBg ? 'Fondo fijado (Fijar BG)' : 'Fondo desbloqueado');
  }
  function renderClipUI() {
    if (!anim.clipMode || !anim.barVisible) return;
    const panel = $('animClipPanel'); if (!panel) return;
    const doc = K.state.doc || { layers: [] };
    const n = Math.max(1, anim.frames.length);
    const side = $('animClipSideRows'), ruler = $('animClipRuler'), lanes = $('animClipLanes'), inner = $('animClipTracksInner');
    if (!side || !ruler || !lanes || !inner) return;
    const sigNow = clipUISigNow();
    if (clipUISig === sigNow && side.children.length) { syncClipRangeUI(); updateClipRecUI(); try { updateKeyframeButtonState(); if ($('animKeyframePop') && !$('animKeyframePop').classList.contains('hidden')) syncKeyframePop(); } catch (e) {} return; }
    clipUISig = sigNow;
    const prevScroll = $('animClipTracks') ? $('animClipTracks').scrollLeft : 0;
    side.innerHTML = ''; ruler.innerHTML = ''; lanes.innerHTML = '';
    panel.style.setProperty('--aclip-cols', String(n));
    inner.style.width = `max(100%, calc(var(--aclip-cell) * ${n}))`;
    // Regla de fotogramas
    for (let i = 0; i < n; i++) {
      const h = document.createElement('button');
      h.type = 'button'; h.className = 'aclip-fhead'; h.dataset.frame = String(i); h.textContent = 'F' + (i + 1);
      h.title = `Fotograma ${i + 1} · arrastra para recorrer${n > 1 ? ' o mantén pulsado para mover' : ''}`;
      ruler.appendChild(h);
    }
    const layerList = Array.isArray(doc.layers) ? doc.layers.slice().reverse() : [];
    layerList.forEach((l) => {
      const sr = document.createElement('div');
      sr.className = 'aclip-side-row layer' + (l.id === doc.activeLayerId ? ' active' : '') + (l.visible === false ? ' off' : '');
      sr.dataset.layerId = l.id;
      const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'aclip-eye'; eye.title = l.visible === false ? 'Mostrar capa' : 'Ocultar capa'; eye.setAttribute('aria-label', eye.title);
      eye.innerHTML = `<svg><use href="#${l.visible === false ? 'i-eye-off' : 'i-eye'}"></use></svg>`;
      eye.addEventListener('click', (e) => { e.stopPropagation(); toggleClipLayerVisible(l.id); });
      const ic = document.createElement('span'); ic.className = 'aclip-ticon-wrap'; ic.innerHTML = `<svg class="aclip-ticon"><use href="#${clipLayerTypeIcon(l)}"></use></svg>`;
      const nm = document.createElement('span'); nm.className = 'aclip-name'; nm.textContent = l.name || 'Capa';
      sr.append(eye, ic, nm);
      if (l.locked) { const lk = document.createElement('span'); lk.className = 'aclip-lockicon'; lk.innerHTML = '<svg><use href="#i-lock"></use></svg>'; sr.appendChild(lk); }
      { const kcount = layerKeyframeList(l.id).length; if (kcount) { const kb = document.createElement('span'); kb.className = 'aclip-kf-badge'; kb.textContent = '◆' + kcount; kb.title = `${kcount} keyframe${kcount === 1 ? '' : 's'} en esta capa`; sr.appendChild(kb); } }
      sr.addEventListener('click', () => selectClipLayer(l.id));
      side.appendChild(sr);
      const lane = document.createElement('div');
      lane.className = 'aclip-lane layer' + (l.id === doc.activeLayerId ? ' active' : '') + (l.visible === false ? ' off' : '');
      lane.dataset.layerId = l.id;
      for (let i = 0; i < n; i++) {
        const cell = document.createElement('div'); cell.className = 'aclip-cell'; cell.dataset.frame = String(i); cell.dataset.layerId = l.id;
        cell.title = n > 1 ? `Fotograma ${i + 1} · arrastra para reordenar` : `Fotograma ${i + 1}`;
        lane.appendChild(cell);
      }
      lanes.appendChild(lane);
    });
    // Filas de audio (hasta 4 pistas): silencio, importar, grabar, onda y recorte
    {
      ensureAudioTracks();
      anim.audioTracks.forEach((tr) => {
        const recordingHere = !!(clipAudioRec.recording && clipAudioRec.trackId === tr.id);
        const audioOn = !!tr.blob && !tr.muted;
        const sr = document.createElement('div');
        sr.className = 'aclip-side-row audio' + (tr.muted ? ' off' : '') + (recordingHere ? ' recording' : '') + (anim.audioActiveId === tr.id ? ' active-audio' : '');
        sr.dataset.trackId = tr.id;
        const muteBtn = document.createElement('button'); muteBtn.type = 'button'; muteBtn.className = 'aclip-eye aclip-audio-mute' + (audioOn ? '' : ' muted'); muteBtn.dataset.trackId = tr.id;
        muteBtn.title = !tr.blob ? 'Sin pista de audio' : (tr.muted ? 'Activar sonido' : 'Silenciar audio');
        muteBtn.setAttribute('aria-label', muteBtn.title); muteBtn.setAttribute('aria-pressed', tr.muted ? 'true' : 'false');
        muteBtn.innerHTML = `<svg><use href="#${audioOn ? 'i-volume' : 'i-mute'}"></use></svg>`;
        muteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!tr.blob) { K.showToast('No hay pista de audio: pulsa ♪ para importar o ● para grabar'); return; }
          tr.muted = !tr.muted; applyTrackPrefs(tr); persistAnimPrefs();
          try { K.markDirty && K.markDirty(); } catch (err) {}
          renderClipUI(); updateAnimInfo();
          K.showToast(tr.muted ? `${tr.label} silenciada` : `${tr.label} activada`);
        });
        const ic = document.createElement('span'); ic.className = 'aclip-ticon-wrap'; ic.innerHTML = A_CLIP_AUDIO_SVG;
        const nm = document.createElement('span'); nm.className = 'aclip-name'; nm.textContent = tr.label;
        const impBtn = document.createElement('button'); impBtn.type = 'button'; impBtn.className = 'aclip-audio-import'; impBtn.dataset.trackId = tr.id;
        impBtn.title = `Importar sonido local en ${tr.label}`; impBtn.setAttribute('aria-label', impBtn.title);
        impBtn.innerHTML = '<svg><use href="#i-music"></use></svg>';
        impBtn.addEventListener('click', (e) => { e.stopPropagation(); requestAddAudio(tr.id); });
        const recBtn = document.createElement('button'); recBtn.type = 'button'; recBtn.className = 'aclip-audio-rec' + (recordingHere ? ' recording' : ''); recBtn.dataset.trackId = tr.id;
        recBtn.title = recordingHere ? 'Detener grabación' : 'Grabar en esta pista'; recBtn.setAttribute('aria-label', recBtn.title);
        recBtn.setAttribute('aria-pressed', recordingHere ? 'true' : 'false');
        recBtn.innerHTML = '<span class="anim-rec-dot"></span>';
        recBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (clipAudioRec.recording) { if (clipAudioRec.trackId === tr.id) stopClipAudioRecording(true); else K.showToast('Detén la grabación actual antes de grabar en otra pista'); }
          else startClipAudioRecording(tr.id);
        });
        const tm = document.createElement('span'); tm.className = 'aclip-audio-time'; tm.dataset.trackId = tr.id; tm.textContent = '00:00';
        sr.append(muteBtn, ic, nm, impBtn, recBtn, tm);
        sr.addEventListener('click', (e) => {
          if (e.target && e.target.closest && e.target.closest('button')) return;
          if (tr.blob) openAudioPopover(tr.id); else K.showToast('Pulsa ♪ para importar un sonido local o ● para grabar');
        });
        side.appendChild(sr);
        const lane = document.createElement('div');
        lane.className = 'aclip-lane audio' + (recordingHere ? ' recording' : ''); lane.dataset.trackId = tr.id;
        if (recordingHere) {
          const clip = document.createElement('div'); clip.className = 'aclip-audio-clip recording'; clip.dataset.trackId = tr.id;
          const dot = document.createElement('span'); dot.className = 'aclip-audio-dot';
          const tx = document.createElement('span'); tx.className = 'aclip-audio-name'; tx.textContent = `Grabando en ${tr.label}…`;
          clip.append(dot, tx); lane.appendChild(clip);
        } else if (tr.blob) {
          const clip = document.createElement('div'); clip.className = 'aclip-audio-clip' + (tr.muted ? ' muted' : ''); clip.dataset.trackId = tr.id;
          clip.title = `${tr.label} · ${tr.name || 'Audio'} (toca para volumen, desfase y recorte)`;
          const wave = document.createElement('canvas'); wave.className = 'aclip-audio-wave'; wave.width = 480; wave.height = 44;
          clip.appendChild(wave);
          const shL = document.createElement('span'); shL.className = 'aclip-audio-shade left';
          const shR = document.createElement('span'); shR.className = 'aclip-audio-shade right';
          clip.append(shL, shR);
          const hL = document.createElement('span'); hL.className = 'aclip-audio-trim left'; hL.title = 'Recortar inicio';
          const hR = document.createElement('span'); hR.className = 'aclip-audio-trim right'; hR.title = 'Recortar fin';
          clip.append(hL, hR);
          const dot = document.createElement('span'); dot.className = 'aclip-audio-dot';
          const tx = document.createElement('span'); tx.className = 'aclip-audio-name'; tx.textContent = tr.name || 'Pista de audio';
          clip.append(dot, tx);
          clip.addEventListener('click', (e) => {
            e.stopPropagation();
            if (clip.dataset.justTrimmed === '1') { clip.dataset.justTrimmed = ''; return; }
            openAudioPopover(tr.id);
          });
          const bindTrim = (handle, which) => {
            handle.addEventListener('pointerdown', (e) => {
              if (e.button != null && e.button !== 0) return;
              e.preventDefault(); e.stopPropagation();
              const rect = clip.getBoundingClientRect(); const dur = Math.max(1, tr.duration || 0);
              if (!(rect.width > 0) || !(tr.duration > 0)) return;
              clip.classList.add('trimming'); anim.audioActiveId = tr.id;
              let moved = false;
              const move = (ev) => {
                moved = true;
                const pctv = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
                const ms = Math.round(pctv * dur);
                const cur = trackEffectiveTrim(tr);
                if (which === 'start') tr.trimStart = Math.max(0, Math.min(Math.max(0, cur.end - 20), ms));
                else tr.trimEnd = Math.min(dur, Math.max(cur.start + 20, ms));
                updateAudioClipVisual(tr); updateAudioPopoverValues(tr);
              };
              const up = () => {
                window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
                clip.classList.remove('trimming');
                if (moved) { clip.dataset.justTrimmed = '1'; setTimeout(() => { try { clip.dataset.justTrimmed = ''; } catch (err) {} }, 120); try { K.markDirty && K.markDirty(); } catch (err) {} persistAnimPrefs(); markProjectMedia('animation'); refreshAudioPopover(); }
              };
              window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
            });
          };
          bindTrim(hL, 'start'); bindTrim(hR, 'end');
          lane.appendChild(clip);
          paintAudioWaveCanvas(wave, tr);
          const pct = audioTrackPct(tr);
          shL.style.width = pct.s + '%'; shR.style.width = Math.max(0, 100 - pct.e) + '%';
          hL.style.left = pct.s + '%'; hR.style.left = pct.e + '%';
        } else {
          const em = document.createElement('div'); em.className = 'aclip-audio-empty'; em.textContent = `${tr.label} vacía · importa ♪ o graba ●`; lane.appendChild(em);
        }
        lanes.appendChild(lane);
      });
    }
    // Fondo / BG (fila inferior)
    {
      const sr = document.createElement('div');
      sr.className = 'aclip-side-row bg' + (anim.bgHidden ? ' off' : '');
      const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'aclip-eye'; eye.title = anim.bgHidden ? 'Mostrar fondo' : 'Ocultar fondo'; eye.setAttribute('aria-label', eye.title);
      eye.innerHTML = `<svg><use href="#${anim.bgHidden ? 'i-eye-off' : 'i-eye'}"></use></svg>`;
      eye.addEventListener('click', (e) => { e.stopPropagation(); toggleClipBgVisible(); });
      const ic = document.createElement('span'); ic.className = 'aclip-ticon-wrap'; ic.innerHTML = '<svg class="aclip-ticon"><use href="#i-image"></use></svg>';
      const nm = document.createElement('span'); nm.className = 'aclip-name'; nm.textContent = 'Fondo / BG';
      const bm = anim.bgMedia;
      sr.append(eye, ic, nm);
      if (bm) { const badge = document.createElement('span'); badge.className = 'aclip-bg-kind'; badge.textContent = bm.type === 'video' ? 'VÍDEO' : 'IMG'; badge.title = bm.name || ''; sr.appendChild(badge); }
      if (anim.fixBg) { const lk = document.createElement('span'); lk.className = 'aclip-lockicon'; lk.innerHTML = '<svg><use href="#i-lock"></use></svg>'; sr.appendChild(lk); }
      side.appendChild(sr);
      const lane = document.createElement('div'); lane.className = 'aclip-lane bg' + (bm ? ' has-media' : '');
      const bar = document.createElement('div'); bar.className = 'aclip-bg-bar' + (anim.bgHidden ? ' off' : '') + (bm ? ' has-media' : '');
      const bgc = (!anim.bgHidden && typeof doc.background === 'string' && /^(#|rgb)/.test(doc.background)) ? doc.background : (anim.bgHidden ? 'transparent' : '#ffffff');
      bar.style.setProperty('--bg', bgc);
      let trimTag = '';
      if (bm) {
        const tr = ensureAnimBgTrim();
        const full = tr.startFrame <= 0 && tr.endFrame >= n - 1;
        if (!full) {
          bar.style.left = `calc(${(tr.startFrame / n * 100).toFixed(3)}% + 4px)`;
          bar.style.width = `calc(${((tr.endFrame - tr.startFrame + 1) / n * 100).toFixed(3)}% - 8px)`;
          bar.style.right = 'auto';
          trimTag = ` · F${tr.startFrame + 1}–F${tr.endFrame + 1}`;
          bar.classList.add('has-trim');
        }
        bar.title = `${bm.type === 'video' ? 'Vídeo' : 'Imagen'} de fondo fijo en cada fotograma${full ? '' : ' (tramo recortado)'}`;
      }
      const lbl = document.createElement('span'); lbl.textContent = anim.bgHidden ? (bm ? 'Fondo multimedia oculto' : 'Fondo oculto') : (bm ? ((bm.type === 'video' ? '▶ ' : '▣ ') + (bm.name || (bm.type === 'video' ? 'Vídeo' : 'Imagen')) + trimTag) : (anim.fixBg ? 'Fondo fijado' : 'Fondo · toca para imagen o vídeo'));
      bar.appendChild(lbl); lane.appendChild(bar); lanes.appendChild(lane);
      // Pulsar la barra o la fila «Fondo / BG» inserta una imagen o un vídeo como fondo
      const openBgPicker = (e) => { e.stopPropagation(); openAnimBgPicker(); };
      lane.style.cursor = 'pointer'; lane.title = 'Fondo / BG: insertar imagen o vídeo de fondo';
      lane.addEventListener('click', openBgPicker);
      sr.style.cursor = 'pointer'; sr.title = 'Fondo / BG: insertar imagen o vídeo de fondo';
      sr.addEventListener('click', (e) => { if (!e.target.closest('.aclip-eye')) openBgPicker(e); });
    }
    const hint = $('animClipLayerHint');
    if (hint) hint.textContent = `${layerList.length} capa${layerList.length === 1 ? '' : 's'} compartida${layerList.length === 1 ? '' : 's'} · ${n} fotograma${n === 1 ? '' : 's'}${n > 1 ? ' · ↔ reordenar' : ''}${anim.clipClipboard && anim.clipClipboard.length ? ' · portapapeles: ' + anim.clipClipboard.length : ''}`;
    try { $('animClipTracks').scrollLeft = prevScroll; } catch (e) {}
    try { syncClipTimelineScroll(); } catch (e) {}
    // Miniaturas reales perezosas: solo se pintan las celdas visibles (IntersectionObserver)
    observeClipThumbCells(inner);
    syncClipRangeUI();
    updateClipRecUI();
    try { updateKeyframeButtonState(); if ($('animKeyframePop') && !$('animKeyframePop').classList.contains('hidden')) syncKeyframePop(); } catch (e) {}
  }
  function renderClipLayers() { renderClipUI(); }

  // --- Miniaturas reales de cada celda (fotograma × capa) en la línea de tiempo ---
  let clipThumbPending = new Set(), clipThumbTimer = 0, clipThumbCurFrame = -1;
  let clipCellObserver = null;
  let animLiveRenderRev = 0;
  const clipSourceCache = new WeakMap();
  function clipLayerCanvasFor(frameIdx, layerId) {
    const doc = K.state.doc;
    if (doc && frameIdx === anim.current) {
      const live = doc.layers.find((l) => l.id === layerId);
      if (live && live.canvas) return live.canvas;
    }
    const f = anim.frames[frameIdx];
    if (!f || !Array.isArray(f.layers)) return null;
    const fl = f.layers.find((l) => l.id === layerId);
    return fl && fl.canvas ? fl.canvas : null;
  }
  function ensureClipCellCanvas(cell) {
    if (!cell._thumb) {
      const cv = document.createElement('canvas'); cv.className = 'aclip-thumb'; cv.width = 64; cv.height = 64; cv.setAttribute('aria-hidden', 'true');
      cell.insertBefore(cv, cell.firstChild);
      cell._thumb = cv;
      try { cell._thumbCtx = cv.getContext('2d'); } catch (e) { cell._thumbCtx = null; }
    }
    return cell._thumb;
  }
  function clipThumbCacheEntry(src, live) {
    const rev = live ? animLiveRenderRev : 0;
    let entry = clipSourceCache.get(src);
    if (entry && entry.rev === rev) return entry;
    const cv = K.createCanvas(64, 64);
    let has = false;
    try {
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (src.width > 0 && src.height > 0) {
        const s = Math.min(64 / src.width, 64 / src.height);
        const dw = src.width * s, dh = src.height * s;
        ctx.imageSmoothingEnabled = true; try { ctx.imageSmoothingQuality = 'medium'; } catch (e) {}
        ctx.drawImage(src, 0, 0, src.width, src.height, (64 - dw) / 2, (64 - dh) / 2, dw, dh);
        try {
          const data = ctx.getImageData(0, 0, 64, 64).data;
          for (let p = 3; p < data.length; p += 4) { if (data[p] > 6) { has = true; break; } }
        } catch (e) { has = true; }
      }
    } catch (e) { has = false; }
    entry = { rev, cv, has };
    clipSourceCache.set(src, entry);
    return entry;
  }
  function paintClipCellThumb(cell) {
    if (!cell || !cell.isConnected) return;
    const i = +cell.dataset.frame, lid = cell.dataset.layerId;
    const src = clipLayerCanvasFor(i, lid);
    if (!src) {
      cell.classList.remove('has-content');
      cell._paintedSrc = null; cell._paintedRev = -1;
      return;
    }
    const live = i === anim.current;
    const entry = clipThumbCacheEntry(src, live);
    if (cell._paintedSrc === src && cell._paintedRev === entry.rev) { cell.classList.toggle('has-content', entry.has); return; }
    const cv = ensureClipCellCanvas(cell);
    const ctx = cell._thumbCtx || cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(entry.cv, 0, 0);
    cell._paintedSrc = src; cell._paintedRev = entry.rev;
    cell.classList.toggle('has-content', entry.has);
  }
  function drainClipThumbs() {
    clipThumbTimer = 0;
    if (!anim.clipMode || !anim.barVisible) { clipThumbPending.clear(); return; }
    const t0 = performance.now(); let n = 0;
    while (clipThumbPending.size && (n < 24 || performance.now() - t0 < 10)) {
      const c = clipThumbPending.values().next().value; clipThumbPending.delete(c);
      if (!c || !c.isConnected) continue;
      paintClipCellThumb(c); n++;
    }
    if (clipThumbPending.size) clipThumbTimer = setTimeout(drainClipThumbs, 16);
  }
  function scheduleClipThumbs(cells, reset) {
    if (reset) { clipThumbPending = new Set(); if (clipThumbTimer) { clearTimeout(clipThumbTimer); clipThumbTimer = 0; } }
    (cells || []).forEach((c) => { if (c && c.isConnected) clipThumbPending.add(c); });
    if (clipThumbPending.size && !clipThumbTimer) clipThumbTimer = setTimeout(drainClipThumbs, 0);
  }
  function ensureClipCellObserver() {
    if (clipCellObserver) return clipCellObserver;
    if (typeof IntersectionObserver !== 'function') return null;
    clipCellObserver = new IntersectionObserver((entries) => {
      const add = [];
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const c = en.target;
        if (c && c.isConnected) add.push(c);
      });
      if (add.length) scheduleClipThumbs(add, false);
    }, { root: null, rootMargin: '140px 0px' });
    return clipCellObserver;
  }
  function resetClipThumbState() {
    clipThumbPending = new Set();
    if (clipThumbTimer) { clearTimeout(clipThumbTimer); clipThumbTimer = 0; }
    if (clipCellObserver) { try { clipCellObserver.disconnect(); } catch (e) {} clipCellObserver = null; }
    clipThumbCurFrame = -1;
  }
  function observeClipThumbCells(inner) {
    const obs = ensureClipCellObserver();
    if (clipCellObserver) { try { clipCellObserver.disconnect(); } catch (e) {} }
    const cells = inner.querySelectorAll('.aclip-lane.layer .aclip-cell');
    if (!obs) { scheduleClipThumbs([...cells], true); return; }
    cells.forEach((c) => { c.classList.remove('has-content'); obs.observe(c); });
    // La columna actual se pinta primero (visible o no) para que la edición se refleje al instante
    const curKey = String(Math.max(0, anim.current));
    const curCells = [...cells].filter((c) => c.dataset.frame === curKey);
    clipThumbCurFrame = Math.max(0, anim.current);
    if (curCells.length) scheduleClipThumbs(curCells, true);
  }

  // --- Ondas, recorte y popover de ajustes de audio ---
  function audioTrackPct(t) {
    const dur = Math.max(1, (t && t.duration) || 1);
    const tr = trackEffectiveTrim(t);
    const s = (t && t.blob) ? Math.max(0, Math.min(100, tr.start / dur * 100)) : 0;
    const e = (t && t.blob) ? Math.max(0, Math.min(100, tr.end / dur * 100)) : 100;
    return { s, e, start: tr.start, end: tr.end, dur };
  }
  function paintAudioWaveCanvas(cv, t) {
    if (!cv || !t) return;
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    if (!t.blob) return;
    const dur = Math.max(1, t.duration || 1);
    const peaks = (t.peaks && t.peaks.length) ? t.peaks : fallbackAudioPeaks(240);
    const { start, end } = trackEffectiveTrim(t);
    const bars = Math.max(40, Math.min(140, Math.floor(W / 4)));
    const step = W / bars;
    for (let i = 0; i < bars; i++) {
      const ms = (i + 0.5) / bars * dur;
      const pi = Math.min(peaks.length - 1, Math.max(0, Math.floor(ms / dur * peaks.length)));
      const p = peaks[pi] || 0;
      const h = Math.max(2, Math.round(p * (H - 6)));
      const inside = ms >= start && ms <= end;
      ctx.fillStyle = inside ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.26)';
      ctx.fillRect(i * step + step * 0.22, Math.round((H - h) / 2), Math.max(1, step * 0.56), h);
    }
  }
  function updateAudioClipVisual(t) {
    if (!t) return;
    const panel = $('animClipPanel'); if (!panel) return;
    const clips = panel.querySelectorAll('.aclip-audio-clip');
    let clip = null; clips.forEach((c) => { if (c.dataset.trackId === t.id) clip = c; });
    if (!clip) return;
    const pct = audioTrackPct(t);
    const cv = clip.querySelector('canvas.aclip-audio-wave'); if (cv) paintAudioWaveCanvas(cv, t);
    const shapes = clip.querySelectorAll('.aclip-audio-shade');
    if (shapes[0]) shapes[0].style.width = pct.s + '%';
    if (shapes[1]) shapes[1].style.width = Math.max(0, 100 - pct.e) + '%';
    const hl = clip.querySelector('.aclip-audio-trim.left'), hr = clip.querySelector('.aclip-audio-trim.right');
    if (hl) hl.style.left = pct.s + '%';
    if (hr) hr.style.left = pct.e + '%';
  }
  function updateAudioPopoverValues(t) {
    const pop = $('animAudioPop'); if (!pop || pop.classList.contains('hidden') || !t) return;
    const dur = Math.max(20, Math.round(t.duration || 0));
    const pct = audioTrackPct(t);
    const set = (id, v) => { const el = $(id); if (el) el.value = String(v); };
    const txt = (id, s) => { const el = $(id); if (el) el.textContent = s; };
    const vol = Math.round((t.volume == null ? 1 : t.volume) * 100);
    set('animAudioVolume', vol); txt('animAudioVolumeVal', vol + '%');
    const off = Math.max(0, Math.round(t.offset || 0));
    set('animAudioOffset', Math.min(2000, off)); txt('animAudioOffsetVal', off + ' ms');
    const ts = $('animAudioTrimStart'), te = $('animAudioTrimEnd');
    if (ts) ts.max = String(dur); if (te) te.max = String(dur);
    set('animAudioTrimStart', Math.round(pct.start)); txt('animAudioTrimStartVal', (pct.start / 1000).toFixed(2) + ' s');
    set('animAudioTrimEnd', Math.round(pct.end)); txt('animAudioTrimEndVal', (pct.end / 1000).toFixed(2) + ' s');
    const sNum = $('animAudioTrimStartNum'), eNum = $('animAudioTrimEndNum');
    if (sNum && document.activeElement !== sNum) { sNum.max = String((dur / 1000).toFixed(2)); sNum.value = (pct.start / 1000).toFixed(2); }
    if (eNum && document.activeElement !== eNum) { eNum.max = String((dur / 1000).toFixed(2)); eNum.value = (pct.end / 1000).toFixed(2); }
    const fi = Math.max(0, Math.min(2000, Math.round(t.fadeIn || 0)));
    const fo = Math.max(0, Math.min(2000, Math.round(t.fadeOut || 0)));
    set('animAudioFadeIn', fi); txt('animAudioFadeInVal', (fi / 1000).toFixed(2) + ' s');
    set('animAudioFadeOut', fo); txt('animAudioFadeOutVal', (fo / 1000).toFixed(2) + ' s');
    const lp = $('animAudioLoop'); if (lp) lp.checked = !!t.loop;
  }
  function refreshAudioPopover() {
    const pop = $('animAudioPop'); if (!pop || pop.classList.contains('hidden')) return;
    const t = activeAudioTrack(); if (!t || !t.blob) { closeAudioPopover(); return; }
    const title = $('animAudioPopTitle'); if (title) title.textContent = `${t.label}${t.name ? ' · ' + t.name : ''}`;
    const file = $('animAudioPopFile'); if (file) file.textContent = `${t.name || 'Pista de audio'} · ${((t.duration || 0) / 1000).toFixed(2)} s · ${t.mime || 'audio'}`;
    updateAudioPopoverValues(t);
    const clr = $('animAudioTrackClear'); if (clr) clr.disabled = !t.blob;
    const del = $('animAudioTrackDel');
    if (del) { del.textContent = 'Eliminar pista'; del.disabled = anim.audioTracks.length <= 1; del.style.display = anim.audioTracks.length > 1 ? '' : 'none'; }
  }
  function closeAudioPopover() {
    const pop = $('animAudioPop'); if (pop) pop.classList.add('hidden');
    const panel = $('animClipPanel'); if (panel) panel.querySelectorAll('.aclip-side-row.audio').forEach((row) => row.classList.remove('active-audio'));
  }
  function openAudioPopover(trackId) {
    ensureAudioTracks();
    const t = trackId ? audioTrackById(trackId) : activeAudioTrack(); if (!t) return;
    anim.audioActiveId = t.id;
    if (!t.blob) { K.showToast('Pista vacía: importa ♪ o graba ● en esta pista'); return; }
    const pop = $('animAudioPop'); if (!pop) return;
    pop.classList.remove('hidden');
    refreshAudioPopover();
    const panel = $('animClipPanel'); if (panel) panel.querySelectorAll('.aclip-side-row.audio').forEach((row) => row.classList.toggle('active-audio', row.dataset.trackId === t.id));
  }
  function clearAudioTrack(t) {
    if (!t) return;
    stopAudioPlayback(); revokeTrackAudio(t);
    t.blob = null; t.mime = ''; t.name = ''; t.url = ''; t.el = null;
    t.volume = 1; t.muted = false; t.offset = 0; t.trimStart = 0; t.trimEnd = null; t.duration = 0; t.peaks = null;
    t.fadeIn = 0; t.fadeOut = 0; t.loop = false;
    if (anim.audioImportTargetId === t.id) anim.audioImportTargetId = '';
    try { K.markDirty && K.markDirty(); } catch (e) {}
    persistAnimPrefs(); markProjectMedia('animation');
    refreshAudioPopover(); updateAnimInfo(); updateClipRecUI(); if (anim.clipMode) renderClipUI();
    K.showToast(`${t.label}: audio quitado`);
  }
  function deleteAudioTrack(t) {
    if (!t) return;
    ensureAudioTracks();
    if (anim.audioTracks.length <= 1) { clearAudioTrack(t); return; }
    stopAudioPlayback(); revokeTrackAudio(t);
    anim.audioTracks = anim.audioTracks.filter((x) => x.id !== t.id);
    anim.audioActiveId = anim.audioTracks[0].id;
    closeAudioPopover();
    try { K.markDirty && K.markDirty(); } catch (e) {}
    persistAnimPrefs(); markProjectMedia('animation');
    refreshAudioPopover(); updateAnimInfo(); updateClipRecUI(); if (anim.clipMode) renderClipUI();
    K.showToast(`Pista ${t.label} eliminada`);
  }

  // Rango seleccionado (2+ fotogramas en Sel. Manual) y texto de transporte
  function clipRangeLoopBounds() {
    if (!anim.clipManual) return null;
    const sel = Array.isArray(anim.clipSel) ? anim.clipSel : [];
    if (sel.length < 2) return null;
    const lo = Math.min(...sel), hi = Math.max(...sel);
    return hi > lo ? { lo, hi } : null;
  }
  function clipTransportInfoText(idx) {
    const n = anim.frames.length;
    if (!n) return 'F0/0 · 0.00 s';
    const rng = (anim.playing && anim.playRange) ? anim.playRange : (anim.clipRangeLoop ? clipRangeLoopBounds() : null);
    if (rng) return `F${idx + 1}/${n} · bucle F${rng.lo + 1}–F${rng.hi + 1}`;
    return `F${idx + 1}/${n} · ${(totalAnimDuration() / 1000).toFixed(2)} s`;
  }

  // Mantiene sincronizados el desplazamiento horizontal (regla, pistas y barra de rango)
  // y el vertical (filas laterales y pistas) con cabecera/pie fijos.
  function syncClipTimelineScroll() {
    const panel = $('animClipPanel'); if (!panel) return;
    const tracks = $('animClipTracks'); if (!tracks) return;
    const x = tracks.scrollLeft, y = tracks.scrollTop;
    const rs = $('animClipRulerScroll'), gs = $('animClipRangeScroll'), sr = $('animClipSideRows');
    if (rs && Math.abs(rs.scrollLeft - x) > 0.5) rs.scrollLeft = x;
    if (gs && Math.abs(gs.scrollLeft - x) > 0.5) gs.scrollLeft = x;
    if (sr && Math.abs(sr.scrollTop - y) > 0.5) sr.scrollTop = y;
    panel.style.setProperty('--aclip-scroll-x', x + 'px');
  }
  function ensureClipPlayheadVisible(frameIdx) {
    if (!anim.clipMode || !anim.barVisible || clipLockPlayheadScroll) return;
    const tracks = $('animClipTracks'), panel = $('animClipPanel'); if (!tracks || !panel) return;
    const n = anim.frames.length; if (!n) return;
    const idx = frameIdx == null ? anim.current : Math.max(0, Math.min(n - 1, frameIdx));
    const cell = parseFloat(getComputedStyle(panel).getPropertyValue('--aclip-cell')) || 36;
    const x = (idx + 0.5) * cell;
    const margin = cell * 1.25;
    const left = tracks.scrollLeft, right = left + tracks.clientWidth;
    if (x < left + margin) tracks.scrollLeft = Math.max(0, x - margin);
    else if (x > right - margin) tracks.scrollLeft = Math.min(Math.max(0, tracks.scrollWidth - tracks.clientWidth), x - tracks.clientWidth + margin);
    try { syncClipTimelineScroll(); } catch (e) {}
  }
  function syncClipRangeUI() {
    clampClipSelection();
    const panel = $('animClipPanel'); if (!panel) return;
    const n = anim.frames.length, sel = new Set(anim.clipSel || []), cur = anim.current;
    const multiSel = !!(anim.clipManual && sel.size > 1);
    if (!multiSel && anim.clipRangeLoop && !anim.playing) anim.clipRangeLoop = false;
    // Al cambiar de fotograma, refrescar las miniaturas de la columna anterior (ya sincronizada) y la nueva
    if (clipThumbCurFrame !== cur && anim.clipMode && anim.barVisible && clipThumbCurFrame >= 0) {
      const prev = clipThumbCurFrame; clipThumbCurFrame = cur;
      const cols = panel.querySelectorAll(`.aclip-lane.layer .aclip-cell[data-frame="${prev}"], .aclip-lane.layer .aclip-cell[data-frame="${cur}"]`);
      const cells = [...cols].filter((c) => c.isConnected);
      if (cells.length) scheduleClipThumbs(cells, false);
    } else if (clipThumbCurFrame !== cur) clipThumbCurFrame = cur;
    const setAct = (id, on) => { const b = $(id); if (!b) return; b.classList.toggle('active', !!on); if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    setAct('animClipFixBg', anim.fixBg); setAct('animClipManual', anim.clipManual);
    const fpsBtn = $('animClipFpsBtn'); if (fpsBtn) fpsBtn.textContent = `${anim.videoMode ? 60 : anim.fps} FPS`;
    const playIco = `<svg><use href="#i-${anim.playing ? 'pause' : 'play'}"></use></svg>`;
    const rangeOn = !!(anim.clipRangeLoop && multiSel);
    const playTitle = anim.playing ? 'Pausar' : (rangeOn ? 'Reproducir rango en bucle' : 'Reproducir');
    ['animClipPlay', 'animClipCenterPlay'].forEach((id) => { const b = $(id); if (b) { b.innerHTML = playIco; b.title = playTitle; b.setAttribute('aria-label', playTitle); b.classList.toggle('playing', !!anim.playing); } });
    const loopBtn = $('animClipRangeLoop');
    if (loopBtn) {
      const rng = multiSel ? clipRangeLoopBounds() : null;
      loopBtn.disabled = !multiSel;
      loopBtn.classList.toggle('active', rangeOn);
      loopBtn.classList.toggle('playing', !!(rangeOn && anim.playing && anim.playRange));
      loopBtn.setAttribute('aria-pressed', rangeOn ? 'true' : 'false');
      loopBtn.title = rng ? (rangeOn ? `Bucle del rango F${rng.lo + 1}–F${rng.hi + 1} activado (toca para desactivar)` : `Reproducir solo el rango F${rng.lo + 1}–F${rng.hi + 1} en bucle`) : 'Selecciona un rango con Sel. Manual para reproducir en bucle';
      loopBtn.setAttribute('aria-label', loopBtn.title);
    }
    const trInfo = $('animClipTransportInfo');
    if (trInfo) trInfo.textContent = clipTransportInfoText(cur);
    const copyBtn = $('animClipCopy'); if (copyBtn) copyBtn.disabled = n === 0;
    const cbLen = (anim.clipClipboard || []).length;
    ['animClipBack', 'animClipFwd'].forEach((id) => { const b = $(id); if (b) b.disabled = cbLen === 0 || n === 0; });
    const mCopy = document.querySelector('#animBarMenu [data-anim-action="clip-copy"]'); if (mCopy) mCopy.disabled = n === 0;
    const mCut = document.querySelector('#animBarMenu [data-anim-action="clip-cut"]'); if (mCut) mCut.disabled = n === 0;
    const mPaste = document.querySelector('#animBarMenu [data-anim-action="clip-paste"]'); if (mPaste) mPaste.disabled = cbLen === 0;
    panel.querySelectorAll('.aclip-fhead, .aclip-cell').forEach((el) => {
      const i = +el.dataset.frame;
      el.classList.toggle('sel', sel.has(i));
      el.classList.toggle('current', i === cur);
    });
    panel.querySelectorAll('.aclip-side-row.layer, .aclip-lane.layer').forEach((el) => {
      const doc = K.state.doc; const on = !!(doc && el.dataset.layerId === doc.activeLayerId);
      el.classList.toggle('active', on);
    });
    syncClipFilmstrip(cur, sel);
    const ph = $('animClipPlayhead');
    if (ph) {
      ph.style.display = n ? 'block' : 'none';
      ph.style.left = `calc(var(--aclip-cell) * ${cur + 0.5} - var(--aclip-scroll-x, 0px))`;
      let bub = ph.querySelector('.aclip-playbubble'); if (!bub) { bub = document.createElement('div'); bub.className = 'aclip-playbubble'; ph.appendChild(bub); }
      bub.textContent = n ? `F${cur + 1} · F${n}` : 'F0';
    }
    const rb = $('animClipRangeBar');
    if (rb) {
      rb.innerHTML = '';
      if (sel.size > 1) {
        const min = Math.min(...sel), max = Math.max(...sel);
        const b = document.createElement('div'); b.className = 'aclip-bracket' + (rangeOn ? ' looping' : '');
        b.style.left = `calc(var(--aclip-cell) * ${min})`;
        b.style.width = `calc(var(--aclip-cell) * ${max - min + 1})`;
        b.textContent = (rangeOn ? '◀ bucle' : '◀ recorte') + ` · ${sel.size} ▶`;
        rb.appendChild(b);
      }
    }
    ensureClipPlayheadVisible();
  }
  // Durante la reproducción, mueve el cabezal y la burbuja del modo clip por la línea de tiempo
  function syncClipPlaybackUI() {
    if (!anim.clipMode || !anim.barVisible) return;
    const panel = $('animClipPanel'); if (!panel) return;
    const n = anim.frames.length; if (!n) return;
    const idx = anim.playing ? Math.max(0, Math.min(n - 1, anim.playIdx)) : Math.max(0, Math.min(n - 1, anim.current));
    panel.querySelectorAll('.aclip-fhead, .aclip-cell').forEach((el) => { const i = +el.dataset.frame; el.classList.toggle('current', i === idx); });
    const ph = $('animClipPlayhead');
    if (ph) {
      ph.style.display = 'block'; ph.style.left = `calc(var(--aclip-cell) * ${idx + 0.5} - var(--aclip-scroll-x, 0px))`;
      let bub = ph.querySelector('.aclip-playbubble'); if (!bub) { bub = document.createElement('div'); bub.className = 'aclip-playbubble'; ph.appendChild(bub); }
      bub.textContent = `F${idx + 1} · F${n}`;
    }
    const tr = $('animClipTransportInfo'); if (tr) tr.textContent = clipTransportInfoText(idx);
    const lb = $('animClipRangeLoop'); if (lb) lb.classList.toggle('playing', !!(anim.playRange && anim.playing));
    syncClipFilmstrip(idx, null);
    ensureClipPlayheadVisible(idx);
  }
  function selectClipFrame(i) {
    const n = anim.frames.length; if (i < 0 || i >= n) return;
    if (anim.clipManual) {
      const set = new Set(anim.clipSel || []);
      if (set.has(i) && set.size > 1) set.delete(i); else set.add(i);
      anim.clipSel = [...set].sort((a, b) => a - b);
      syncClipRangeUI();
      if (anim.playing && anim.playRange) stopAnimPlay(true);
      K.showToast(`${anim.clipSel.length} fotograma${anim.clipSel.length === 1 ? '' : 's'} seleccionado${anim.clipSel.length === 1 ? '' : 's'}`);
      return;
    }
    anim.clipSel = [i];
    if (i !== anim.current) selectAnimFrame(i);
    else { syncClipRangeUI(); updateAnimInfo(); }
  }
  function handleClipThumbClick(i) {
    if (!anim.clipManual) { anim.clipSel = [i]; syncClipRangeUI(); return; }
    const set = new Set(anim.clipSel || []);
    if (set.has(i) && set.size > 1) set.delete(i); else set.add(i);
    anim.clipSel = [...set].sort((a, b) => a - b);
    syncClipRangeUI();
  }
  function applyClipHeight() {
    const root = document.documentElement;
    if (anim.clipHeight) root.style.setProperty('--animclip-h', Math.round(anim.clipHeight) + 'px');
    else root.style.removeProperty('--animclip-h');
    try { K.fitCanvas && K.fitCanvas(); } catch (e) {}
    try { K.renderOverlay && K.renderOverlay(); } catch (e) {}
  }
  function applyClipModeUI() {
    const bar = $('animBar'), panel = $('animClipPanel');
    const on = !!(anim.clipMode && anim.barVisible);
    if (on) applyClipHeight();
    clipUISig = '';
    if (!on) resetClipThumbState();
    if (bar) { bar.classList.toggle('clip-mode', on); bar.classList.toggle('clip-collapsed', !!(on && anim.clipCollapsed)); }
    if (panel) panel.classList.toggle('hidden', !on);
    const grab = $('animClipGrab'); if (grab) grab.setAttribute('aria-expanded', anim.clipCollapsed ? 'false' : 'true');
    if (on) {
      if (K.state.doc) K.state.doc._bgLocked = !!anim.fixBg;
      anim.barVisible = true;
      renderClipUI(); syncClipRangeUI();
    } else {
      closeClipFpsPop();
      if (K.state.doc) K.state.doc._bgLocked = false;
    }
    const mi = document.querySelector('#animBarMenu [data-anim-action="clip-mode"]');
    if (mi) { mi.classList.toggle('active', !!anim.clipMode); mi.setAttribute('aria-checked', anim.clipMode ? 'true' : 'false'); }
  }
  function setClipMode(on) {
    anim.clipMode = !!on;
    anim.clipCollapsed = false;
    anim.clipRangeLoop = false;
    if (anim.clipMode) {
      if (!anim.frames.length) K.showToast('Añade al menos un fotograma para usar el modo clip');
      const cur = anim.current >= 0 && anim.current < anim.frames.length ? anim.current : 0;
      anim.clipSel = anim.frames.length ? [cur] : [];
      anim.clipManual = false;
      K.showToast('Modo clip activado');
    } else {
      if (clipAudioRec.recording) stopClipAudioRecording(true);
      closeClipFpsPop(); closeAudioPopover(); closeAnimToolPops();
      try { $('animBarMenu')?.classList.add('hidden'); } catch (e) {}
      K.showToast('Modo anterior');
    }
    persistAnimPrefs();
    applyClipModeUI();
    if (anim.clipMode) setClipSlidersCollapsed(isMobileClipLayout());
    else resetAnimSliderCollapse();
    renderAnimStrip();
    updateAnimInfo();
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
  }
  function setClipCollapsed(on) {
    anim.clipCollapsed = !!on;
    const bar = $('animBar'); if (bar) bar.classList.toggle('clip-collapsed', !!(anim.clipMode && anim.barVisible && anim.clipCollapsed));
    const grab = $('animClipGrab'); if (grab) grab.setAttribute('aria-expanded', anim.clipCollapsed ? 'false' : 'true');
    if (anim.clipCollapsed) closeClipFpsPop();
    try { K.fitCanvas && K.fitCanvas(); } catch (e) {}
    try { K.renderOverlay && K.renderOverlay(); } catch (e) {}
    K.showToast(anim.clipCollapsed ? 'Línea de tiempo plegada' : 'Línea de tiempo desplegada');
  }
  function cutClipSelection() {
    if (!anim.frames.length) { K.showToast('Añade al menos un fotograma'); return; }
    syncCurrentFrame(); stopAnimPlay(false); clampClipSelection();
    if (anim.clipManual && !(anim.clipSel && anim.clipSel.length)) { K.showToast('Selecciona al menos un fotograma con «Sel. Manual»'); return; }
    const sel = (anim.clipSel && anim.clipSel.length ? anim.clipSel.slice() : [Math.max(0, Math.min(anim.frames.length - 1, anim.current))]).sort((a, b) => a - b);
    if (sel.length >= anim.frames.length) { K.showToast('Debe quedar al menos un fotograma'); return; }
    const beforeSnap = timelineSnap();
    anim.clipClipboard = sel.map((i) => cloneAnimFrame(anim.frames[i]));
    for (let k = sel.length - 1; k >= 0; k--) anim.frames.splice(sel[k], 1);
    pruneOrphanAnimState();
    const next = Math.max(0, Math.min(sel[0], anim.frames.length - 1));
    anim.current = next; anim.clipSel = [next];
    applyAnimFrame(anim.frames[next]); renderAnimPreview(anim.frames[next]); renderAnimStrip();
    applyClipModeUI(); renderClipUI(); syncClipRangeUI();
    recordTimelineEntry(beforeSnap, anim.frames[next], sel.length === 1 ? 'Cortar fotograma' : 'Cortar fotogramas');
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux(); markProjectMedia('animation');
    K.showToast(`${sel.length} fotograma${sel.length === 1 ? '' : 's'} cortado${sel.length === 1 ? '' : 's'} · pulsa Pegar o Atrás/Adelante para insertar`);
  }
  function pasteClipClipboard() {
    const clip = anim.clipClipboard || [];
    if (!clip.length) { K.showToast('No hay fotogramas en el portapapeles'); return; }
    if (!anim.frames.length) return;
    syncCurrentFrame(); stopAnimPlay(false); clampClipSelection();
    const sel = (anim.clipSel && anim.clipSel.length ? anim.clipSel.slice() : [Math.max(0, Math.min(anim.frames.length - 1, anim.current))]).sort((a, b) => a - b);
    const at = Math.max(...sel) + 1;
    const beforeSnap = timelineSnap();
    const copies = clip.map((f) => cloneAnimFrame(f));
    anim.frames.splice(at, 0, ...copies);
    anim.current = at; anim.clipSel = copies.map((_, k) => at + k);
    applyAnimFrame(anim.frames[at]); renderAnimPreview(anim.frames[at]); renderAnimStrip();
    applyClipModeUI(); renderClipUI(); syncClipRangeUI();
    recordTimelineEntry(beforeSnap, copies[0], copies.length === 1 ? 'Pegar fotograma' : 'Pegar fotogramas');
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux(); markProjectMedia('animation');
    K.showToast(`${copies.length} fotograma${copies.length === 1 ? '' : 's'} pegado${copies.length === 1 ? '' : 's'}`);
  }
  function copyClipSelection() {
    if (!anim.frames.length) { K.showToast('Añade al menos un fotograma'); return; }
    syncCurrentFrame(); stopAnimPlay(false); clampClipSelection();
    if (anim.clipManual && !(anim.clipSel && anim.clipSel.length)) { K.showToast('Selecciona al menos un fotograma con «Sel. Manual»'); return; }
    const sel = (anim.clipSel && anim.clipSel.length ? anim.clipSel.slice() : [Math.max(0, Math.min(anim.frames.length - 1, anim.current))]).sort((a, b) => a - b);
    anim.clipClipboard = sel.map((i) => cloneAnimFrame(anim.frames[i]));
    updateAnimInfo(); syncClipRangeUI(); renderClipUI();
    K.showToast(`${sel.length} fotograma${sel.length === 1 ? '' : 's'} copiado${sel.length === 1 ? '' : 's'} · elige Atrás o Adelante para insertar`);
  }
  function insertClipClipboard(where) {
    const clip = anim.clipClipboard || [];
    if (!clip.length) { K.showToast('Copia primero uno o varios fotogramas'); return; }
    if (!anim.frames.length) return;
    syncCurrentFrame(); stopAnimPlay(false); clampClipSelection();
    const sel = (anim.clipSel && anim.clipSel.length ? anim.clipSel.slice() : [Math.max(0, Math.min(anim.frames.length - 1, anim.current))]).sort((a, b) => a - b);
    const at = where === 'back' ? Math.min(...sel) : Math.max(...sel) + 1;
    const beforeSnap = timelineSnap();
    const copies = clip.map((f) => cloneAnimFrame(f));
    anim.frames.splice(at, 0, ...copies);
    anim.current = at;
    anim.clipSel = copies.map((_, k) => at + k);
    applyAnimFrame(anim.frames[anim.current]);
    renderAnimPreview(anim.frames[anim.current]);
    renderAnimStrip();
    applyClipModeUI(); renderClipUI(); syncClipRangeUI();
    recordTimelineEntry(beforeSnap, copies[0], where === 'back' ? 'Insertar atrás' : 'Insertar adelante');
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    markProjectMedia('animation');
    K.showToast(`${copies.length} fotograma${copies.length === 1 ? '' : 's'} insertado${copies.length === 1 ? '' : 's'} ${where === 'back' ? 'atrás' : 'adelante'}`);
  }
  function duplicateAnimSection() {
    if (!anim.frames.length) { K.showToast('Añade al menos un fotograma'); return; }
    syncCurrentFrame(); stopAnimPlay(false); clampClipSelection();
    const sel = (anim.clipSel && anim.clipSel.length ? anim.clipSel.slice() : [Math.max(0, Math.min(anim.frames.length - 1, anim.current))]).sort((a, b) => a - b);
    const beforeSnap = timelineSnap();
    const copies = sel.map((i) => cloneAnimFrame(anim.frames[i]));
    const at = sel[sel.length - 1] + 1;
    anim.frames.splice(at, 0, ...copies);
    anim.current = at;
    anim.clipSel = copies.map((_, k) => at + k);
    applyAnimFrame(anim.frames[anim.current]);
    renderAnimPreview(anim.frames[anim.current]);
    renderAnimStrip();
    applyClipModeUI(); renderClipUI(); syncClipRangeUI();
    recordTimelineEntry(beforeSnap, copies[0], 'Duplicar sección');
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    markProjectMedia('animation');
    K.showToast(`Sección duplicada: ${copies.length} fotograma${copies.length === 1 ? '' : 's'}`);
  }

  // --- Grabador de audio local por pista (modo clip) ---
  function fmtRecTime(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function updateClipRecUI() {
    const st = $('animRecStatus');
    const rec = !!clipAudioRec.recording;
    const tracks = ensureAudioTracks();
    const withAudio = tracks.filter((t) => t && t.blob);
    if (st) {
      st.textContent = rec ? 'Grabando micrófono…'
        : (withAudio.length === 0 ? 'Sin grabación'
          : (withAudio.length === 1 ? `Pista: ${withAudio[0].name || withAudio[0].label || 'Audio'}` : `${withAudio.length} pistas: ${withAudio.map((t) => t.label).join(', ')}`));
    }
    const panel = $('animClipPanel'); if (!panel) return;
    panel.querySelectorAll('.aclip-side-row.audio').forEach((row) => {
      const t = audioTrackById(row.dataset.trackId);
      const isRec = !!(rec && t && clipAudioRec.trackId === t.id);
      row.classList.toggle('recording', isRec);
      const rb = row.querySelector('.aclip-audio-rec');
      if (rb) {
        rb.classList.toggle('recording', isRec);
        const ttl = isRec ? 'Detener grabación' : 'Grabar en esta pista';
        rb.title = ttl; rb.setAttribute('aria-label', ttl); rb.setAttribute('aria-pressed', isRec ? 'true' : 'false');
      }
      const tm = row.querySelector('.aclip-audio-time');
      if (tm) tm.textContent = isRec ? fmtRecTime(performance.now() - clipAudioRec.started) : '00:00';
    });
  }
  function finishClipAudioRecording() {
    const r = clipAudioRec;
    if (r.finalizing) return;
    r.finalizing = true;
    clearInterval(r.timer); r.timer = 0;
    const targetId = r.trackId; r.trackId = '';
    const wasRec = r.recording; r.recording = false;
    const chunks = r.chunks || [];
    r.chunks = [];
    if (wasRec && r.saveWanted !== false && chunks.length) {
      try {
        ensureAudioTracks();
        const target = audioTrackById(targetId) || activeAudioTrack();
        const blob = new Blob(chunks, { type: (r.recorder && r.recorder.mimeType) || 'audio/webm' });
        clipAudioRec.nameSeq = (clipAudioRec.nameSeq || 0) + 1;
        setAudioTrackBlob(target, blob, 'Grabación ' + clipAudioRec.nameSeq, { volume: 1, muted: false, offset: 0, mime: blob.type });
        anim.audioActiveId = target.id;
        persistAnimPrefs();
        try { K.markDirty && K.markDirty(); } catch (e) {}
        markProjectMedia('animation');
        K.showToast(`Grabación añadida a ${target.label} (se guarda con el proyecto)`);
      } catch (e) { K.showToast('No se pudo guardar la grabación'); }
    }
    r.recorder = null; r.stream = null; r.saveWanted = true;
    r.finalizing = false;
    updateAnimInfo(); updateClipRecUI();
    if (anim.clipMode) renderClipUI();
  }
  async function startClipAudioRecording(trackId) {
    if (clipAudioRec.recording) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') { K.showToast('Micrófono no disponible en este navegador'); return; }
    if (typeof MediaRecorder === 'undefined') { K.showToast('Grabación de audio no disponible en este navegador'); return; }
    ensureAudioTracks();
    const target = (trackId && audioTrackById(trackId)) || activeAudioTrack();
    if (!target) return;
    clipAudioRec.trackId = target.id;
    anim.audioActiveId = target.id;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const mime = types.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || '';
      let rec; try { rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); } catch (e) { rec = new MediaRecorder(stream); }
      clipAudioRec.recorder = rec; clipAudioRec.stream = stream; clipAudioRec.chunks = [];
      clipAudioRec.saveWanted = true; clipAudioRec.recording = true; clipAudioRec.started = performance.now();
      rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) clipAudioRec.chunks.push(ev.data); };
      rec.onerror = () => { K.showToast('Error al grabar audio'); stopClipAudioRecording(true); };
      rec.onstop = () => { finishClipAudioRecording(); };
      rec.start();
      clipAudioRec.timer = setInterval(updateClipRecUI, 250);
      updateClipRecUI();
      if (anim.clipMode) renderClipUI();
      if (anim.frames.length && !anim.playing) { try { playAnim(); } catch (e) {} }
      K.showToast(`Grabando en ${target.label}…`);
    } catch (err) { clipAudioRec.trackId = ''; K.showToast('No se pudo acceder al micrófono'); clipAudioRec.recording = false; updateClipRecUI(); }
  }
  function stopClipAudioRecording(save) {
    const r = clipAudioRec;
    if (!r.recording) return;
    r.saveWanted = save !== false;
    clearInterval(r.timer); r.timer = 0;
    try { if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop(); else finishClipAudioRecording(); } catch (e) { finishClipAudioRecording(); }
    try { if (r.stream) r.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
    if (anim.playing) { try { stopAnimPlay(true); } catch (e) {} }
    updateClipRecUI();
  }
  function renderClipFpsPop() {
    const pop = $('animClipFpsPop'); if (!pop) return;
    pop.innerHTML = '';
    const vals = [6, 8, 12, 15, 24, 30, 60];
    const cur = anim.videoMode ? 60 : anim.fps;
    if (!vals.includes(cur)) vals.push(cur);
    vals.sort((a, b) => a - b);
    vals.forEach((v) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'aclip-fps-opt' + (v === cur ? ' active' : ''); b.dataset.fps = String(v); b.textContent = v + ' FPS'; b.setAttribute('role', 'option');
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (anim.videoMode) K.showToast('En modo vídeo la tasa es fija de 60 fps');
        else { anim.fps = animInt(v, 1, 60, 12); persistAnimPrefs(); renderAnimStrip(); updateAnimInfo(); K.showToast(`${anim.fps} FPS`); }
        closeClipFpsPop();
      });
      pop.appendChild(b);
    });
  }
  function toggleClipFpsPop(open) {
    const pop = $('animClipFpsPop'), btn = $('animClipFpsBtn'); if (!pop) return;
    const show = typeof open === 'boolean' ? open : pop.classList.contains('hidden');
    if (show) renderClipFpsPop();
    pop.classList.toggle('hidden', !show);
    if (btn) btn.setAttribute('aria-expanded', show ? 'true' : 'false');
  }
  function closeClipFpsPop() { const pop = $('animClipFpsPop'); if (pop && !pop.classList.contains('hidden')) toggleClipFpsPop(false); }

  function insertAnimFrame(frame, at) {
    ensureFrameFid(frame);
    const idx = Math.max(0, Math.min(anim.frames.length, at));
    anim.frames.splice(idx, 0, frame);
    anim.current = idx;
    applyAnimFrame(frame);
    renderAnimPreview(frame);
    renderAnimStrip();
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    markProjectMedia('animation');
  }

  function selectAnimFrame(i) {
    if (i < 0 || i >= anim.frames.length) return;
    closeClipPopover();
    stopAnimPlay(false);
    if (i === anim.current) { renderAnimPreview(anim.frames[i]); updateAnimStripActive(); updateAnimInfo(); return; }
    syncCurrentFrame();
    anim.current = i;
    applyAnimFrame(anim.frames[i]);
    renderAnimPreview(anim.frames[i]);
    renderAnimStrip();
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    markProjectMedia('animation');
  }

  function stepAnimFrame(delta) {
    const n = anim.frames.length; if (!n) return;
    stopAnimPlay(false);
    const next = (Math.max(0, anim.current) + delta + n) % n;
    selectAnimFrame(next);
  }

  function createBlankAnimFrame() {
    const doc = K.state.doc;
    const rawBg = doc.background;
    // FlipaClip: cada cuadro nuevo hereda la misma pila de capas, pero vacía
    const layers = doc.layers.map((l) => ({
      id: l.id, name: l.name, canvas: K.createCanvas(doc.width, doc.height), ctx: null,
      visible: l.visible, opacity: l.opacity, blend: l.blend, clipped: !!l.clipped, alphaLock: !!l.alphaLock,
      locked: !!l.locked, solo: !!l.solo, type: l.type || 'raster', folder: l.folder || null,
      model3d: l.model3d ? JSON.parse(JSON.stringify(l.model3d)) : undefined
    }));
    layers.forEach((l) => { l.ctx = l.canvas.getContext('2d'); });
    renderLayers3D(layers);
    const frame = {
      width: doc.width, height: doc.height, background: rawBg || null, dpi: doc.dpi || 96,
      activeLayerId: doc.activeLayerId, layers,
      composite: K.createCanvas(doc.width, doc.height), durationMs: null
    };
    try { frame.composite = composeAnimFrame(frame); } catch (e) {}
    invalidateFrameThumb(frame);
    return frame;
  }

  function addBlankFrame() {
    if (!K.state.doc) return;
    closeClipPopover();
    stopAnimPlay(false);
    syncCurrentFrame();
    const beforeSnap = timelineSnap();
    const at = anim.current >= 0 ? anim.current + 1 : anim.frames.length;
    const nf = createBlankAnimFrame();
    insertAnimFrame(nf, at);
    recordTimelineEntry(beforeSnap, nf, 'Añadir fotograma');
    K.showToast('Fotograma en blanco añadido');
  }

  function addCapturedFrame() {
    if (!K.state.doc) return;
    stopAnimPlay(false);
    syncCurrentFrame();
    const beforeSnap = timelineSnap();
    const at = anim.current >= 0 ? anim.current + 1 : anim.frames.length;
    const f = captureAnimFrame(); if (!f) return;
    insertAnimFrame(f, at);
    recordTimelineEntry(beforeSnap, f, 'Capturar fotograma');
    K.showToast('Fotograma capturado desde el lienzo');
  }

  // Importa fotos locales como fotogramas nuevos (acceso desde Fondo / BG en animación)
  async function importPhotosAsFrames(files) {
    const list = Array.from(files || []).filter(Boolean);
    if (!list.length || !K.state.doc) return 0;
    stopAnimPlay(false);
    if (!anim.barVisible) setAnimBar(true);
    if (!anim.frames.length) { const f0 = captureAnimFrame(); if (f0) { ensureFrameFid(f0); anim.frames.push(f0); anim.current = 0; } }
    syncCurrentFrame();
    const beforeSnap = timelineSnap();
    const doc = K.state.doc, W = doc.width, H = doc.height;
    let added = 0, at = anim.current >= 0 ? anim.current + 1 : anim.frames.length;
    for (const file of list) {
      try {
        const drawable = await blobToDrawable(file);
        const dw = drawable.width || drawable.naturalWidth || drawable.videoWidth || W;
        const dh = drawable.height || drawable.naturalHeight || drawable.videoHeight || H;
        const layerCv = K.createCanvas(W, H); const lctx = layerCv.getContext('2d');
        lctx.imageSmoothingEnabled = true; lctx.imageSmoothingQuality = 'high';
        // Ajuste tipo «cubrir»: la foto llena el lienzo sin deformarse y centrada
        const sc = Math.max(W / dw, H / dh); const sw = W / sc, sh = H / sc;
        lctx.drawImage(drawable, (dw - sw) / 2, (dh - sh) / 2, sw, sh, 0, 0, W, H);
        try { if (drawable.close) drawable.close(); } catch (e) {}
        const lname = (file.name || 'Foto importada').replace(/\.[^.]+$/, '').slice(0, 32) || 'Foto importada';
        const layers = [{ id: K.uid(), name: lname, canvas: layerCv, ctx: null, visible: true, opacity: 1, blend: 'source-over', clipped: false, alphaLock: false, locked: false, solo: false, type: 'raster', folder: null }];
        const bg = doc.background;
        const comp = K.createCanvas(W, H); const cc = comp.getContext('2d');
        if (typeof bg === 'string' && /^#/.test(bg)) { cc.fillStyle = bg; cc.fillRect(0, 0, W, H); }
        cc.drawImage(layerCv, 0, 0);
        const frame = { fid: newFrameFid(), width: W, height: H, background: bg, dpi: doc.dpi || 96, activeLayerId: layers[0].id, durationMs: null, layers, composite: comp };
        insertAnimFrame(frame, at); at++; added++;
      } catch (err) { console.warn('No se pudo importar la foto', err); }
    }
    if (added) {
      anim.clipManual = false;
      renderClipUI(); syncClipRangeUI(); updateAnimInfo();
      recordTimelineEntry(beforeSnap, anim.frames[anim.current], 'Importar fotos como fotogramas');
      try { K.rebuildLayerList && K.rebuildLayerList(); K.updateLayerProperties && K.updateLayerProperties(); } catch (e) {}
      markProjectMedia('animation');
      try { K.markDirty && K.markDirty(); } catch (e) {}
      K.showToast(`${added} foto${added === 1 ? '' : 's'} importada${added === 1 ? '' : 's'} como fotograma${added === 1 ? '' : 's'}`);
    } else K.showToast('No se pudieron importar las fotos');
    return added;
  }

  function updateCurrentFrame() {
    if (anim.current < 0 || anim.current >= anim.frames.length) return;
    syncCurrentFrame();
    renderAnimStrip();
    renderAnimPreview(anim.frames[anim.current]);
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    K.showToast('Fotograma actualizado');
  }

  function duplicateAnimFrame() {
    if (anim.current < 0 || anim.current >= anim.frames.length) return;
    stopAnimPlay(false);
    syncCurrentFrame();
    const beforeSnap = timelineSnap();
    const f = anim.frames[anim.current];
    const copy = cloneAnimFrame(f);
    insertAnimFrame(copy, anim.current + 1);
    recordTimelineEntry(beforeSnap, copy, 'Duplicar fotograma');
    K.showToast('Fotograma duplicado');
  }

  function deleteAnimFrame() {
    if (anim.frames.length <= 1) { K.showToast('Debe quedar al menos un fotograma'); return; }
    if (anim.current < 0 || anim.current >= anim.frames.length) return;
    stopAnimPlay(false);
    syncCurrentFrame();
    const beforeSnap = timelineSnap();
    const old = anim.current;
    anim.frames.splice(old, 1);
    pruneOrphanAnimState();
    const next = Math.max(0, Math.min(old, anim.frames.length - 1));
    anim.current = next;
    applyAnimFrame(anim.frames[next]);
    renderAnimPreview(anim.frames[next]);
    renderAnimStrip();
    recordTimelineEntry(beforeSnap, anim.frames[next], 'Eliminar fotograma');
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    markProjectMedia('animation');
    K.showToast('Fotograma eliminado');
  }

  function moveAnimFrame(from, to) {
    const n = anim.frames.length;
    if (from === to || from < 0 || to < 0 || from >= n || to >= n) return;
    stopAnimPlay(false);
    syncCurrentFrame();
    const beforeSnap = timelineSnap();
    const sel = anim.frames[anim.current];
    const moved = anim.frames.splice(from, 1)[0];
    anim.frames.splice(to, 0, moved);
    anim.current = Math.max(0, anim.frames.indexOf(sel));
    renderAnimStrip();
    renderAnimPreview(anim.frames[anim.current]);
    recordTimelineEntry(beforeSnap, moved, 'Reordenar fotograma');
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    markProjectMedia('animation');
    K.showToast('Fotograma reordenado');
  }

  // Reordena uno o varios fotogramas seleccionados en la línea de tiempo del modo clip.
  // slot = posición de inserción (0..n) medida sobre la disposición original.
  function reorderClipFramesTo(sel, slot) {
    const n = anim.frames.length; if (!n) return null;
    const uniq = [...new Set((sel || []).map((i) => Math.round(+i)))].filter((i) => i >= 0 && i < n).sort((a, b) => a - b);
    if (!uniq.length) return null;
    slot = Math.max(0, Math.min(n, Math.round(+slot || 0)));
    const prevLock = clipLockPlayheadScroll;
    clipLockPlayheadScroll = true;
    try {
      stopAnimPlay(false);
      syncCurrentFrame();
      const beforeSnap = timelineSnap();
      const selSet = new Set(uniq);
      const picked = uniq.map((i) => anim.frames[i]);
      const remaining = anim.frames.filter((_, i) => !selSet.has(i));
      const before = uniq.filter((i) => i < slot).length;
      const ins = Math.max(0, Math.min(remaining.length, slot - before));
      const next = remaining.slice(0, ins).concat(picked, remaining.slice(ins));
      if (next.every((f, i) => f === anim.frames[i])) return null;
      const curFrame = anim.frames[Math.max(0, Math.min(n - 1, anim.current))] || null;
      // El historial del movimiento vive en el fotograma actual si forma parte de la selección;
      // si no, en el primer fotograma movido (hay que seleccionarlo para poder deshacerlo).
      const hostFrame = (curFrame && picked.indexOf(curFrame) >= 0) ? curFrame : picked[0];
      anim.frames = next;
      const newCur = curFrame ? next.indexOf(curFrame) : -1;
      anim.current = newCur >= 0 ? newCur : Math.max(0, Math.min(next.length - 1, ins));
      anim.playIdx = anim.current;
      anim.clipSel = picked.map((_, k) => ins + k);
      clipUISig = '';
      renderAnimStrip();
      renderClipUI();
      syncClipRangeUI();
      updateAnimInfo();
      renderAnimPreview(anim.frames[anim.current]);
      recordTimelineEntry(beforeSnap, hostFrame, picked.length > 1 ? 'Reordenar bloque' : 'Reordenar fotograma');
      try { K.renderOverlay(); } catch (e) {}
      U.drawAux();
      try { K.markDirty && K.markDirty(); } catch (e) {}
      markProjectMedia('animation');
      return { ins, count: picked.length };
    } finally { clipLockPlayheadScroll = prevLock; }
  }

  function setCurrentFrameDuration(ms) {
    const f = anim.frames[anim.current]; if (!f) return;
    const val = Number(ms);
    f.durationMs = Number.isFinite(val) && val >= 20 ? Math.min(10000, Math.round(val)) : null;
    renderAnimStrip();
    renderAnimPreview(f);
  }

  function refreshOnionUI() {
    anim.onion = anim.onionMode !== 'none';
    updateAnimInfo();
    persistAnimPrefs();
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
  }

  function applyAudioPrefsToElement() {
    (anim.audioTracks || []).forEach((t) => applyTrackPrefs(t));
  }

  function stopAudioPlayback() {
    clearTimeout(anim.audioTimer); anim.audioTimer = 0;
    (anim.audioTracks || []).forEach((t) => {
      if (!t) return;
      clearTimeout(t._startTimer); clearTimeout(t._stopTimer); clearInterval(t._playTimer);
      t._startTimer = t._stopTimer = t._playTimer = 0;
      if (t._onEnded && t.el) { try { t.el.removeEventListener('ended', t._onEnded); } catch (e) {} }
      t._onEnded = null;
      if (t.el) { try { t.el.pause(); } catch (e) {} }
      applyTrackPrefs(t);
    });
  }

  function rangeStartMs(frameIndex) {
    let ms = 0; const n = Math.min(anim.frames.length, Math.max(0, +frameIndex || 0));
    for (let i = 0; i < n; i++) ms += frameDuration(anim.frames[i]);
    return ms;
  }

  // Reproduce todas las pistas activas sincronizadas con el tiempo de animación startMs.
  // Soporta fundidos de entrada/salida y repetición en bucle de la pista recortada.
  function startAudioPlayback(startMs) {
    stopAudioPlayback();
    const T = Math.max(0, +startMs || 0);
    (anim.audioTracks || []).forEach((t) => {
      if (!t || !t.blob || t.muted) return;
      const el = trackEl(t); if (!el) return;
      applyTrackPrefs(t);
      const { start, end } = trackEffectiveTrim(t);
      const len = Math.max(0, end - start);
      if (!(len > 20)) return;
      const off = Math.max(0, +t.offset || 0);
      let delay = 0, pos = start;
      if (T < off) delay = off - T;
      else pos = start + (T - off);
      if (t.loop) {
        if (pos >= end - 5) pos = start + ((pos - start) % len);
      } else if (pos >= end - 5) return;
      const remaining = end - pos;
      const baseVol = clamp(t.volume == null ? 1 : +t.volume, 0, 1);
      const setVol = (ms) => { try { el.volume = baseVol * trackFadeFactor(t, ms, start, end); } catch (e) {} };
      const stopAtEnd = () => {
        clearInterval(t._playTimer); t._playTimer = 0;
        try { el.pause(); } catch (e) {}
        try { el.volume = baseVol; } catch (e) {}
      };
      let restarting = false;
      const restartLoop = () => {
        if (restarting || !anim.playing) return;
        restarting = true;
        try { el.currentTime = Math.max(0, start / 1000); } catch (e) {}
        setVol(start);
        try { const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
        setTimeout(() => { restarting = false; }, 60);
      };
      const begin = () => {
        if (!anim.playing) return;
        try { el.currentTime = Math.max(0, pos / 1000); } catch (e) {}
        setVol(pos);
        const onEnded = () => { if (t.loop && anim.playing) restartLoop(); };
        el.addEventListener('ended', onEnded);
        t._onEnded = onEnded;
        try { const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
        clearInterval(t._playTimer);
        t._playTimer = setInterval(() => {
          if (!anim.playing) { clearInterval(t._playTimer); t._playTimer = 0; return; }
          if (el.paused) {
            if (t.loop && (el.ended || (el.currentTime || 0) * 1000 >= end - 20)) restartLoop();
            return;
          }
          let cur = (el.currentTime || 0) * 1000;
          if (cur >= end - 12) {
            if (t.loop) restartLoop(); else stopAtEnd();
            return;
          }
          if (cur < start - 40) cur = start;
          setVol(cur);
        }, 25);
        if (!t.loop) {
          clearTimeout(t._stopTimer);
          t._stopTimer = setTimeout(() => { if (anim.playing) stopAtEnd(); }, remaining + 80);
        }
      };
      if (delay > 0) { clearTimeout(t._startTimer); t._startTimer = setTimeout(begin, delay); }
      else begin();
    });
  }

  function stopAnimPlay(restore) {
    if (anim.raf) cancelAnimationFrame(anim.raf);
    anim.raf = 0;
    anim.playing = false;
    anim.playRange = null;
    stopAudioPlayback();
    if (restore !== false) {
      const f = anim.frames[anim.current >= 0 ? anim.current : 0];
      if (f) renderAnimPreview(f);
      updateAnimStripActive();
    }
    restoreStageAfterPlayback();
    updateAnimInfo();
  }

  function playAnim() {
    if (anim.playing) { stopAnimPlay(true); return; }
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    syncCurrentFrame();
    renderAnimStrip();
    const n = anim.frames.length;
    const rng = (anim.clipRangeLoop && anim.clipManual) ? clipRangeLoopBounds() : null;
    anim.playRange = rng;
    let idx = anim.current >= 0 && anim.current < n ? anim.current : 0;
    if (rng) { if (idx < rng.lo || idx > rng.hi) idx = rng.lo; }
    else if (anim.loopMode === 'once' && idx >= n - 1) idx = 0;
    anim.playing = true; anim.playIdx = idx; anim.playDir = 1; anim.playAcc = 0; anim.playLast = performance.now();
    renderPlaybackFrame(anim.frames[anim.playIdx]);
    document.querySelectorAll('#animFrames .anim-thumb[data-index], #animBarFrames .anim-thumb[data-index], #animClipFilmstrip .anim-thumb[data-index]').forEach((el) => el.classList.toggle('active', +el.dataset.index === anim.playIdx));
    syncClipPlaybackUI();
    startAudioPlayback(rng ? rangeStartMs(rng.lo) : 0);
    updateAnimInfo();
    const tick = (now) => {
      if (!anim.playing) return;
      const dt = Math.min(250, Math.max(0, now - anim.playLast)); anim.playLast = now; anim.playAcc += dt;
      let guard = 0, wrapped = false;
      while (anim.playing && anim.playAcc >= frameDuration(anim.frames[anim.playIdx]) && guard++ < 60) {
        anim.playAcc -= frameDuration(anim.frames[anim.playIdx]);
        const r = anim.playRange;
        if (r) {
          // Bucle dentro del rango seleccionado (siempre en bucle)
          const nxt = anim.playIdx + 1;
          if (nxt > r.hi) { anim.playIdx = r.lo; wrapped = true; } else if (nxt >= 0) anim.playIdx = nxt;
        } else if (n <= 1) {
          if (anim.loopMode === 'once') { stopAnimPlay(false); return; }
          anim.playAcc = 0; break;
        } else if (anim.loopMode === 'pingpong') {
          let nxt = anim.playIdx + anim.playDir;
          if (nxt >= n || nxt < 0) { anim.playDir *= -1; nxt = anim.playIdx + anim.playDir; }
          anim.playIdx = Math.max(0, Math.min(n - 1, nxt));
        } else {
          const nxt = anim.playIdx + 1;
          if (nxt >= n) {
            if (anim.loopMode === 'once') { renderAnimPreview(anim.frames[n - 1]); stopAnimPlay(false); return; }
            anim.playIdx = 0;
          } else anim.playIdx = nxt;
        }
      }
      if (!anim.playing) return;
      if (wrapped && anim.playRange && audioTracksWithData().length) startAudioPlayback(rangeStartMs(anim.playRange.lo));
      renderPlaybackFrame(anim.frames[anim.playIdx]);
      document.querySelectorAll('#animFrames .anim-thumb[data-index], #animBarFrames .anim-thumb[data-index], #animClipFilmstrip .anim-thumb[data-index]').forEach((el) => el.classList.toggle('active', +el.dataset.index === anim.playIdx));
      syncClipPlaybackUI();
      anim.raf = requestAnimationFrame(tick);
    };
    anim.raf = requestAnimationFrame(tick);
  }

  function isMobileClipLayout() {
    try { return window.matchMedia('(max-width: 759px)').matches; } catch (e) { return false; }
  }
  function setClipSlidersCollapsed(collapsed) {
    const ws = K.el.workspace || document.getElementById('workspace');
    if (ws) ws.classList.toggle('sliders-collapsed', !!collapsed);
    const t = $('quickStripToggle');
    if (!t) return;
    t.textContent = collapsed ? '«' : '»';
    const base = collapsed ? 'Mostrar sliders' : 'Ocultar sliders';
    const clipActive = !!(anim.clipMode && anim.barVisible);
    t.title = base + (clipActive ? ' (Alt+S)' : '');
    t.setAttribute('aria-label', base);
    t.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }
  function resetAnimSliderCollapse() {
    setClipSlidersCollapsed(false);
    const t = $('quickStripToggle');
    if (t) { t.title = 'Ocultar sliders (Modo clip)'; t.setAttribute('aria-label', 'Ocultar sliders'); }
  }
  function setAnimBar(visible) {
    const bar = $('animBar'); if (!bar) return;
    const ws = K.el.workspace || document.getElementById('workspace');
    const want = !!visible;
    if (want && anim.barVisible) return;
    if (!want && !anim.barVisible) return;
    if (want) {
      if (!anim.frames.length && K.state.doc) {
        const f = captureAnimFrame();
        if (f) { ensureFrameFid(f); anim.frames.push(f); anim.current = 0; }
      } else if (anim.frames.length) {
        syncCurrentFrame();
      }
      anim.barVisible = true;
      bar.hidden = false;
      if (ws) ws.classList.add('anim-mode');
      applyClipHeight();
      resetAnimSliderCollapse();
      try { syncPoolWithDoc(); } catch (e) {}
      if (anim.frames.length > 1) syncAnimLayerStructure();
      applyClipModeUI();
      renderAnimStrip();
      const f = anim.frames[anim.current >= 0 ? anim.current : 0];
      renderAnimPreview(f || null);
      updateAnimInfo();
      // El historial global pendiente (ediciones hechas con la barra oculta) pasa al fotograma actual
      migrateDocHistoryToAnim();
      try { K.updateHistoryButtons(); } catch (e) {}
      markProjectMedia('animation');
    } else {
      if (clipAudioRec.recording) stopClipAudioRecording(true);
      stopAnimPlay(true);
      anim.clipRangeLoop = false;
      closeAudioPopover();
      // Devolver el historial del fotograma actual al historial del documento
      migrateAnimHistoryToDoc();
      anim.barVisible = false;
      bar.hidden = true;
      const menu = $('animBarMenu'); if (menu) menu.classList.add('hidden');
      applyClipModeUI();
      if (ws) ws.classList.remove('anim-mode');
      resetAnimSliderCollapse();
      const dlg = $('animationDialog'); if (dlg && dlg.open) dlg.close();
      try { K.updateHistoryButtons(); } catch (e) {}
    }
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
  }

  function toggleAnimBar(force) {
    const want = typeof force === 'boolean' ? force : !anim.barVisible;
    setAnimBar(want);
  }

  function openAnimation() {
    U.closePopups();
    if (!anim.barVisible) setAnimBar(true);
    if (!anim.frames.length && K.state.doc) {
      const f = captureAnimFrame();
      if (f) { ensureFrameFid(f); anim.frames.push(f); anim.current = 0; }
    }
    if (anim.frames.length) syncCurrentFrame();
    try { K.updateHistoryButtons(); } catch (e) {}
    renderAnimStrip();
    renderAnimPreview(anim.frames[anim.current] || anim.frames[0] || null);
    updateAnimInfo();
    const dlg = $('animationDialog');
    if (dlg && !dlg.open) dlg.showModal();
    if (previewNeedsRunner()) startRunner();
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
  }

  function startAnimationProject(fps) {
    anim.fps = animInt(fps, 1, 60, 12);
    anim.videoMode = false; anim.loopMode = 'loop';
    clearAnimHistoryState();
    anim.clipRangeLoop = false; anim.playRange = null;
    anim.frames = []; anim.current = -1;
    stopAnimPlay(false);
    const f = captureAnimFrame();
    if (f) { ensureFrameFid(f); anim.frames.push(f); anim.current = 0; }
    persistAnimPrefs();
    if (!anim.barVisible) setAnimBar(true);
    else { try { syncPoolWithDoc(); migrateDocHistoryToAnim(); K.updateHistoryButtons(); } catch (e) {} renderAnimStrip(); renderAnimPreview(f); updateAnimInfo(); }
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    K.showToast(`Lienzo de animación listo · ${anim.fps} fps`);
  }

  // -------------------------------------------------------------------------
  // Persistencia de la animación dentro del proyecto (IndexedDB)
  // -------------------------------------------------------------------------
  // Convierte un Blob de imagen en algo dibujable (ImageBitmap si se puede; si no, <img> con blob URL)
  async function blobToDrawable(blob) {
    if (!blob) throw new Error('Sin imagen');
    if (typeof createImageBitmap === 'function') {
      try { return await createImageBitmap(blob); } catch (e) { /* probar con <img> */ }
    }
    return await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob); const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagen no válida')); };
      img.src = url;
    });
  }

  // -------------------------------------------------------------------------
  // Audio multipista local: hasta 4 pistas con forma de onda, recorte (trim),
  // volumen, desfase y silencio. Todo vive en memoria local y se guarda en el proyecto.
  // -------------------------------------------------------------------------
  function newAudioTrack(label) {
    const n = ++anim.audioSeq;
    return {
      id: 'at_' + Date.now().toString(36) + '_' + n, label: label || ('Audio ' + n), name: '',
      blob: null, mime: '', url: '', el: null, volume: 1, muted: false, offset: 0,
      trimStart: 0, trimEnd: null, duration: 0, peaks: null,
      fadeIn: 0, fadeOut: 0, loop: false, _startTimer: 0, _stopTimer: 0, _playTimer: 0
    };
  }
  function ensureAudioTracks() {
    if (!Array.isArray(anim.audioTracks)) anim.audioTracks = [];
    if (!anim.audioTracks.length) { const t = newAudioTrack('Audio 1'); anim.audioTracks.push(t); anim.audioActiveId = t.id; }
    if (!anim.audioTracks.some((t) => t.id === anim.audioActiveId)) anim.audioActiveId = anim.audioTracks[0].id;
    return anim.audioTracks;
  }
  function audioTrackById(id) { return (anim.audioTracks || []).find((t) => t.id === id) || null; }
  function activeAudioTrack() { ensureAudioTracks(); return audioTrackById(anim.audioActiveId) || anim.audioTracks[0]; }
  function audioTracksWithData() { return (anim.audioTracks || []).filter((t) => t && t.blob); }
  function nextAudioLabel() {
    let max = 0;
    (anim.audioTracks || []).forEach((t) => { const m = /(\d+)\s*$/.exec(t.label || t.name || ''); if (m) max = Math.max(max, +m[1]); });
    return 'Audio ' + (max + 1);
  }
  function addAudioTrack() {
    ensureAudioTracks();
    if (anim.audioTracks.length >= 4) { K.showToast('Máximo 4 pistas de audio'); return null; }
    const t = newAudioTrack(nextAudioLabel());
    anim.audioTracks.push(t); anim.audioActiveId = t.id;
    return t;
  }
  function trackEl(t) {
    if (!t) return null;
    if (!t.el && t.blob) {
      if (!t.url) { try { t.url = URL.createObjectURL(t.blob); } catch (e) { t.url = ''; } }
      if (t.url) { try { t.el = new Audio(t.url); t.el.preload = 'auto'; } catch (e) { t.el = null; } }
    }
    return t.el;
  }
  function revokeTrackAudio(t) {
    if (!t) return;
    clearTimeout(t._startTimer); clearTimeout(t._stopTimer); clearInterval(t._playTimer);
    t._startTimer = t._stopTimer = t._playTimer = 0;
    if (t._onEnded && t.el) { try { t.el.removeEventListener('ended', t._onEnded); } catch (e) {} }
    t._onEnded = null;
    if (t.el) { try { t.el.pause(); } catch (e) {} t.el = null; }
    if (t.url) { try { URL.revokeObjectURL(t.url); } catch (e) {} t.url = ''; }
  }
  // Fundido de entrada/salida aplicado al volumen de reproducción (0..1)
  function trackFadeFactor(t, posMs, start, end) {
    if (!t) return 1;
    const len = Math.max(1, end - start);
    const fi = Math.max(0, Math.min(len, +t.fadeIn || 0));
    const fo = Math.max(0, Math.min(len, +t.fadeOut || 0));
    let f = 1;
    if (fi > 0) f *= Math.max(0, Math.min(1, (posMs - start) / fi));
    if (fo > 0) f *= Math.max(0, Math.min(1, (end - posMs) / fo));
    return Math.max(0, Math.min(1, f));
  }
  function trackEffectiveTrim(t) {
    const dur = Math.max(0, (t && t.duration) || 0);
    const start = Math.max(0, Math.min(dur, +((t && t.trimStart) || 0)));
    let end = (!t || t.trimEnd == null) ? dur : Math.max(0, Math.min(dur, +t.trimEnd || 0));
    if (dur > 0 && !(end > start + 1)) end = Math.min(dur, start + 20);
    return { start, end: Math.max(start, end) };
  }
  function applyTrackPrefs(t) {
    if (!t) return;
    const el = trackEl(t); if (!el) return;
    try { el.volume = t.muted ? 0 : Math.max(0, Math.min(1, t.volume == null ? 1 : t.volume)); } catch (e) {}
  }
  function fallbackAudioPeaks(n) {
    const out = new Array(n || 240).fill(0);
    for (let i = 0; i < out.length; i++) out[i] = 0.16 + 0.34 * Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.113));
    return out;
  }
  function computePeaksFromBuffer(buf, n) {
    const chs = []; for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
    const len = buf.length; const peaks = new Array(n).fill(0);
    for (let b = 0; b < n; b++) {
      const s0 = Math.floor(b * len / n), s1 = Math.max(s0 + 1, Math.floor((b + 1) * len / n));
      const stride = Math.max(1, Math.floor((s1 - s0) / 320)); let peak = 0;
      for (const data of chs) for (let i = s0; i < s1; i += stride) { const a = Math.abs(data[i] || 0); if (a > peak) peak = a; }
      peaks[b] = Math.min(1, peak);
    }
    return peaks;
  }
  // Lector WAV PCM nativo (duración y onda sin depender de AudioContext)
  function parseWavBuffer(ab) {
    try {
      if (!ab || ab.byteLength < 44) return null;
      const dv = new DataView(ab);
      const tag = (o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
      if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
      let pos = 12, fmt = null, dataOff = -1, dataLen = 0;
      while (pos + 8 <= ab.byteLength) {
        const id = tag(pos), size = dv.getUint32(pos + 4, true), body = pos + 8;
        if (id === 'fmt ') fmt = { format: dv.getUint16(body, true), channels: dv.getUint16(body + 2, true), sampleRate: dv.getUint32(body + 4, true), blockAlign: dv.getUint16(body + 12, true), bits: dv.getUint16(body + 14, true) };
        else if (id === 'data') { dataOff = body; dataLen = Math.min(size, ab.byteLength - body); break; }
        pos = body + size + (size & 1);
      }
      if (!fmt || dataOff < 0 || !fmt.sampleRate || !fmt.channels || !fmt.blockAlign) return null;
      const frames = Math.floor(dataLen / fmt.blockAlign); const duration = frames / fmt.sampleRate * 1000;
      if (!(duration > 0)) return null;
      const peaks = new Array(240).fill(0); const bytes = fmt.bits / 8;
      for (let b = 0; b < 240; b++) {
        const s0 = Math.floor(b * frames / 240), s1 = Math.max(s0 + 1, Math.floor((b + 1) * frames / 240));
        const stride = Math.max(1, Math.floor((s1 - s0) / 360)); let peak = 0;
        for (let fr = s0; fr < s1; fr += stride) {
          const base = dataOff + fr * fmt.blockAlign;
          for (let ch = 0; ch < fmt.channels; ch++) {
            const o = base + ch * bytes; let v = 0;
            if (fmt.format === 3) v = fmt.bits === 32 ? dv.getFloat32(o, true) : (fmt.bits === 64 ? dv.getFloat64(o, true) : 0);
            else if (fmt.bits === 8) v = (dv.getUint8(o) - 128) / 128;
            else if (fmt.bits === 16) v = dv.getInt16(o, true) / 32768;
            else if (fmt.bits === 24) { const x = dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getInt8(o + 2) << 16); v = x / 8388608; }
            else if (fmt.bits === 32) v = dv.getInt32(o, true) / 2147483648;
            const a = Math.abs(v); if (a > peak) peak = a;
          }
        }
        peaks[b] = Math.min(1, peak);
      }
      return { duration, peaks };
    } catch (e) { return null; }
  }
  async function loadAudioTrackInfo(t) {
    if (!t || !t.blob) { if (t) { t.duration = 0; t.peaks = null; t.trimStart = 0; t.trimEnd = null; } return; }
    try {
      const ab = await t.blob.arrayBuffer();
      const wav = parseWavBuffer(ab);
      if (wav) {
        t.duration = wav.duration; t.peaks = wav.peaks;
        if (t.trimEnd == null || t.trimEnd > t.duration) t.trimEnd = t.duration;
        t.trimStart = Math.max(0, Math.min(t.duration, t.trimStart || 0));
        return;
      }
    } catch (e) {}
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ab = await t.blob.arrayBuffer(); const ctx = new AC();
        const buf = await ctx.decodeAudioData(ab);
        t.duration = Math.max(0, buf.duration * 1000); t.peaks = computePeaksFromBuffer(buf, 240);
        try { ctx.close(); } catch (e) {}
        if (t.trimEnd == null || t.trimEnd > t.duration) t.trimEnd = t.duration;
        t.trimStart = Math.max(0, Math.min(t.duration, t.trimStart || 0));
        return;
      }
    } catch (e) {}
    try {
      const el = trackEl(t);
      if (el) await new Promise((res) => { if (isFinite(el.duration) && el.duration > 0) return res(); el.addEventListener('loadedmetadata', res, { once: true }); setTimeout(res, 1200); });
      const dur = el && isFinite(el.duration) && el.duration > 0 ? el.duration * 1000 : (t.duration || 0);
      t.duration = dur || t.duration || 0;
      if (!t.peaks) t.peaks = fallbackAudioPeaks(240);
      if (t.trimEnd == null || (dur && t.trimEnd > dur)) t.trimEnd = t.duration || null;
    } catch (e) { if (!t.peaks) t.peaks = fallbackAudioPeaks(240); }
  }
  function setAudioTrackBlob(t, blob, name, opts = {}) {
    if (!t || !blob) return false;
    stopAudioPlayback();
    revokeTrackAudio(t);
    t.blob = blob; t.mime = opts.mime || blob.type || 'audio/webm';
    t.name = String(name || t.label || 'Pista de audio').slice(0, 60);
    t.volume = opts.volume == null ? 1 : clamp(+opts.volume, 0, 1);
    t.muted = !!opts.muted;
    t.offset = opts.offset == null ? 0 : clamp(+opts.offset, 0, 5000);
    t.trimStart = Math.max(0, +opts.trimStart || 0);
    t.trimEnd = opts.trimEnd == null ? null : Math.max(0, +opts.trimEnd || 0);
    t.fadeIn = Math.max(0, Math.min(2000, +opts.fadeIn || 0));
    t.fadeOut = Math.max(0, Math.min(2000, +opts.fadeOut || 0));
    t.loop = !!opts.loop;
    t.duration = Math.max(0, +opts.duration || 0);
    t.peaks = Array.isArray(opts.peaks) && opts.peaks.length ? opts.peaks.slice() : null;
    try { t.url = URL.createObjectURL(blob); } catch (e) { t.url = ''; }
    try { t.el = t.url ? new Audio(t.url) : null; if (t.el) t.el.preload = 'auto'; } catch (e) { t.el = null; }
    applyTrackPrefs(t);
    const token = t.blob;
    loadAudioTrackInfo(t).then(() => {
      if (t.blob !== token) return;
      if (anim.clipMode || anim.barVisible) { try { renderClipUI(); updateAnimInfo(); refreshAudioPopover(); } catch (e) {} }
    });
    return true;
  }
  function resetAnimAudioSilent() {
    stopAudioPlayback();
    (anim.audioTracks || []).forEach((t) => revokeTrackAudio(t));
    anim.audioTracks = []; anim.audioActiveId = ''; anim.audioSeq = 0; anim.audioImportTargetId = '';
    ensureAudioTracks();
  }
  function setAnimAudioFromBlob(blob, name, opts = {}, trackId) {
    if (!blob) return false;
    ensureAudioTracks();
    const t = (trackId && audioTrackById(trackId)) || activeAudioTrack();
    setAudioTrackBlob(t, blob, name || t.label, opts);
    anim.audioActiveId = t.id;
    return true;
  }
  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      try {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ''));
        fr.onerror = () => reject(fr.error || new Error('No se pudo leer el archivo'));
        fr.readAsDataURL(blob);
      } catch (e) { reject(e); }
    });
  }

  async function serializeAnimation() {
    if (!K.state.doc || !anim.frames.length) return null;
    syncCurrentFrame();
    const packLayer = async (l) => ({
      id: l.id, name: l.name, visible: l.visible !== false, opacity: l.opacity, blend: l.blend,
      clipped: !!l.clipped, alphaLock: !!l.alphaLock, locked: !!l.locked, solo: !!l.solo,
      type: l.type || 'raster', folder: l.folder || null, textData: l.textData || null, adjust: l.adjust || null,
      model3d: l.model3d || null, blob: await U.canvasToBlob(l.canvas, 'image/png')
    });
    const frames = [];
    for (const f of anim.frames) {
      const layers = [];
      for (const l of f.layers) layers.push(await packLayer(l));
      frames.push({
        width: f.width, height: f.height, background: f.background || null, dpi: f.dpi || 96,
        activeLayerId: f.activeLayerId, durationMs: f.durationMs == null ? null : f.durationMs, layers
      });
    }
    ensureAudioTracks();
    const audioTracks = [];
    for (const t of anim.audioTracks) {
      if (!t || !t.blob) continue;
      const tr = trackEffectiveTrim(t);
      audioTracks.push({
        id: t.id, label: t.label || ('Audio ' + (audioTracks.length + 1)), name: t.name || t.label || 'Pista de audio',
        mime: t.mime || t.blob.type || 'audio/webm', blob: t.blob,
        volume: t.volume == null ? 1 : clamp(+t.volume, 0, 1), muted: !!t.muted, offset: Math.max(0, +t.offset || 0),
        trimStart: tr.start, trimEnd: tr.end, duration: Math.max(t.duration || 0, tr.end),
        fadeIn: Math.max(0, Math.min(2000, +t.fadeIn || 0)), fadeOut: Math.max(0, Math.min(2000, +t.fadeOut || 0)), loop: !!t.loop
      });
    }
    const a0 = audioTracks[0] || null;
    const audio = a0 ? { blob: a0.blob, name: a0.name, mime: a0.mime, volume: a0.volume, muted: a0.muted, offset: a0.offset } : null;
    let bgMedia = null;
    try {
      if (anim.bgMedia && anim.bgMedia.blob) {
        bgMedia = { type: anim.bgMedia.type, name: anim.bgMedia.name || 'Fondo', mime: anim.bgMedia.mime || anim.bgMedia.blob.type || '', dataURL: await blobToDataURL(anim.bgMedia.blob) };
      }
    } catch (e) { bgMedia = null; }
    return {
      v: 3, fps: anim.fps, loopMode: anim.loopMode, videoMode: !!anim.videoMode, current: anim.current,
      onion: !!anim.onion, onionMode: anim.onionMode, onionLeaves: anim.onionLeaves,
      onionOpacityStart: anim.onionOpacityStart, onionOpacityEnd: anim.onionOpacityEnd,
      onionPrevColor: anim.onionPrevColor, onionNextColor: anim.onionNextColor, frames,
      audio, audioTracks, audioVolume: a0 ? a0.volume : anim.audioVolume, audioMuted: a0 ? a0.muted : false, audioOffset: a0 ? a0.offset : 0,
      bgMedia, bgTrim: anim.bgMedia ? Object.assign({}, ensureAnimBgTrim()) : null,
      keyframes: (() => { const out = {}; const map = ensureAnimKeyframes(); Object.keys(map).forEach((id) => { if (Array.isArray(map[id]) && map[id].length) out[id] = map[id].map((k) => Object.assign({}, k)); }); return out; })()
    };
  }

  async function restoreAnimation(saved) {
    if (!saved || !Array.isArray(saved.frames) || !saved.frames.length || !K.state.doc) return false;
    const doc = K.state.doc;
    closeClipPopover(); closeAudioPopover(); stopRunner(); stopAnimPlay(true);
    clearAnimHistoryState();
    resetClipThumbState();
    anim.clipRangeLoop = false; anim.playRange = null;
    anim.fps = animInt(saved.fps, 1, 60, 12);
    anim.videoMode = !!saved.videoMode;
    anim.loopMode = anim.videoMode ? 'loop' : (['loop', 'pingpong', 'once'].includes(saved.loopMode) ? saved.loopMode : 'loop');
    anim.onion = !!saved.onion;
    anim.onionMode = ['none', 'both', 'prev', 'next'].includes(saved.onionMode) ? saved.onionMode : 'both';
    anim.onionLeaves = animInt(saved.onionLeaves, 1, 5, 1);
    anim.onionOpacityStart = clamp(+saved.onionOpacityStart || 0.5, 0.05, 1);
    anim.onionOpacityEnd = clamp(+saved.onionOpacityEnd || 0.5, 0.05, 1);
    if (animIsHex(saved.onionPrevColor)) anim.onionPrevColor = saved.onionPrevColor;
    if (animIsHex(saved.onionNextColor)) anim.onionNextColor = saved.onionNextColor;
    // Pistas de audio guardadas (v3 audioTracks o respaldo antiguo con audio único)
    resetAnimAudioSilent();
    anim.audioTracks = []; anim.audioActiveId = '';
    const savedTracks = [];
    if (Array.isArray(saved.audioTracks) && saved.audioTracks.length) {
      saved.audioTracks.forEach((st, idx) => { if (st && st.blob && idx < 4) savedTracks.push(st); });
    } else if (saved.audio && saved.audio.blob) {
      savedTracks.push({ label: 'Audio 1', name: saved.audio.name || 'Pista de audio', blob: saved.audio.blob, mime: saved.audio.mime, volume: saved.audio.volume, muted: saved.audio.muted, offset: saved.audio.offset });
    }
    if (savedTracks.length) {
      savedTracks.forEach((st, idx) => {
        const t = newAudioTrack(st.label || ('Audio ' + (idx + 1)));
        anim.audioTracks.push(t);
        setAudioTrackBlob(t, st.blob, st.name || t.label, { mime: st.mime, volume: st.volume, muted: st.muted, offset: st.offset, trimStart: st.trimStart, trimEnd: st.trimEnd, duration: st.duration, fadeIn: st.fadeIn, fadeOut: st.fadeOut, loop: st.loop });
      });
      anim.audioActiveId = anim.audioTracks[0].id;
    } else {
      ensureAudioTracks();
      const t = anim.audioTracks[0]; const au = saved.audio || null;
      t.volume = au && typeof au.volume === 'number' ? clamp(+au.volume, 0, 1) : (saved.audioVolume != null ? clamp(+saved.audioVolume, 0, 1) : 1);
      t.muted = au ? !!au.muted : !!saved.audioMuted;
      t.offset = au ? clamp(+au.offset || 0, 0, 5000) : (saved.audioOffset != null ? clamp(+saved.audioOffset, 0, 5000) : 0);
      anim.audioActiveId = t.id;
    }
    const frames = [];
    for (const sf of saved.frames) {
      const w = Math.max(1, sf.width || doc.width), h = Math.max(1, sf.height || doc.height);
      const layers = [];
      for (const sl of sf.layers || []) {
        const c = K.createCanvas(w, h);
        if (sl.blob) {
          try {
            const img = await blobToDrawable(sl.blob);
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            if (img && typeof img.close === 'function') img.close();
          } catch (e) { console.warn('Cuadro de animación: no se pudo dibujar una capa', e); }
        }
        layers.push({
          id: sl.id || K.uid(), name: sl.name || 'Capa', canvas: c, ctx: c.getContext('2d'),
          visible: sl.visible !== false, opacity: typeof sl.opacity === 'number' ? clamp(sl.opacity, 0, 1) : 1,
          blend: sl.blend || 'source-over', clipped: !!sl.clipped, alphaLock: !!sl.alphaLock, locked: !!sl.locked,
          solo: !!sl.solo, type: sl.type || 'raster', folder: sl.folder || null, textData: sl.textData || null,
          adjust: sl.adjust || null, model3d: sl.model3d || null
        });
      }
      if (!layers.length) { const c = K.createCanvas(w, h); layers.push({ id: K.uid(), name: 'Capa 1', canvas: c, ctx: c.getContext('2d'), visible: true, opacity: 1, blend: 'source-over', type: 'raster', folder: null }); }
      renderLayers3D(layers);
      const frame = { fid: newFrameFid(), width: w, height: h, background: sf.background || null, dpi: sf.dpi || 96, activeLayerId: sf.activeLayerId || layers[layers.length - 1].id, layers, composite: K.createCanvas(w, h), durationMs: sf.durationMs == null ? null : sf.durationMs };
      try { frame.composite = composeAnimFrame(frame); } catch (e) {}
      invalidateFrameThumb(frame);
      frames.push(frame);
    }
    anim.frames = frames;
    anim.current = clamp(saved.current == null ? 0 : Math.round(saved.current), 0, frames.length - 1);
    anim.playing = false;
    anim.barVisible = true;
    const bar = $('animBar'); if (bar) bar.hidden = false;
    const ws = K.el.workspace || document.getElementById('workspace'); if (ws) ws.classList.add('anim-mode');
    // Restaurar el fondo multimedia (imagen o vídeo) guardado con el proyecto y su recorte de tramos
    disposeAnimBgMedia();
    if (saved.bgMedia && saved.bgMedia.dataURL) {
      try {
        const blob = U.dataURLToBlob(saved.bgMedia.dataURL);
        await setAnimBgMedia(blob, saved.bgMedia.name || 'Fondo', { silent: true, trim: saved.bgTrim || null });
        if (saved.bgTrim) { anim.bgTrim = Object.assign({}, saved.bgTrim); ensureAnimBgTrim(); }
      } catch (e) { anim.bgMedia = null; anim.bgTrim = null; }
    }
    // Restaurar keyframes por capa (si el proyecto los guardó)
    anim.keyframes = {};
    try {
      const ks = saved.keyframes && typeof saved.keyframes === 'object' ? saved.keyframes : {};
      Object.keys(ks).forEach((layerId) => {
        const arr = Array.isArray(ks[layerId]) ? ks[layerId] : [];
        const clean = arr.filter((k) => k && typeof k === 'object').map((k) => normalizeKeyframe(k, k.frame)).sort((a, b) => a.frame - b.frame);
        if (clean.length) anim.keyframes[layerId] = clean;
      });
    } catch (e) { anim.keyframes = {}; }
    applyAnimFrame(frames[anim.current]);
    try { await refreshAnimKeyframeViews(); } catch (e) {}
    applyClipModeUI();
    if (anim.clipMode) setClipSlidersCollapsed(isMobileClipLayout());
    renderAnimStrip(); renderAnimPreview(frames[anim.current]); persistAnimPrefs(); updateAnimInfo(); markProjectMedia('animation');
    try { K.updateHistoryButtons(); } catch (e) {}
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
    return true;
  }

  function resetAnimation() {
    stopAnimPlay(true); stopRunner(); closeClipPopover(); closeAudioPopover();
    closeAnimToolPops();
    disposeAnimBgMedia();
    anim.bgTrim = null; anim.keyframes = {};
    resetAnimAudioSilent();
    clearAnimHistoryState();
    resetClipThumbState();
    anim.clipRangeLoop = false; anim.playRange = null;
    anim.frames = []; anim.current = -1; anim.playing = false;
    // Un documento nuevo empieza sin Free Canvas ni restos del fondo anterior
    try { if (K.state.freeCanvasOn) setFreeCanvas(false, { silent: true, force: true }); } catch (e) {}
    try { const cv = $('freeCanvas'); if (cv) { cv._dirty = false; cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); } } catch (e) {}
    anim.barVisible = false;
    const bar = $('animBar'); if (bar) bar.hidden = true;
    const ws = K.el.workspace || document.getElementById('workspace'); if (ws) ws.classList.remove('anim-mode');
    const dlg = $('animationDialog'); if (dlg && dlg.open) dlg.close();
    applyClipModeUI();
    renderAnimStrip(); updateAnimInfo();
    try { K.updateHistoryButtons(); } catch (e) {}
    try { K.renderOverlay(); } catch (e) {}
    U.drawAux();
  }

  function openAnimExportDialog(presetFormat) {
    U.closePopups();
    if (!anim.barVisible) setAnimBar(true);
    if (!anim.frames.length && K.state.doc) {
      const f = captureAnimFrame();
      if (f) { ensureFrameFid(f); anim.frames.push(f); anim.current = 0; renderAnimStrip(); renderAnimPreview(f); }
    }
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    syncCurrentFrame();
    try { K.updateHistoryButtons(); } catch (e) {}
    const n = anim.frames.length;
    const rng = (anim.clipRangeLoop && anim.clipManual) ? clipRangeLoopBounds() : null;
    const fromEl = $('animExportFrom'), toEl = $('animExportTo');
    if (fromEl) { fromEl.min = '1'; fromEl.max = String(n); fromEl.value = String(rng ? rng.lo + 1 : 1); }
    if (toEl) { toEl.min = '1'; toEl.max = String(n); toEl.value = String(rng ? rng.hi + 1 : n); }
    if (presetFormat) {
      const fmtEl = $('animExportFormat');
      if (fmtEl && [...fmtEl.options].some((o) => o.value === presetFormat)) fmtEl.value = presetFormat;
    }
    updateAnimInfo(); updateExportSummary();
    const dlg = $('animExportDialog'); if (dlg && !dlg.open) dlg.showModal();
  }

  function openClipConfigDialog() {
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    // Paridad ibisPaint: la duración del clip se edita en un popover anclado a la miniatura
    openClipPopover(activeThumbEl());
    syncClipDialog();
  }
  function syncClipDialog() {
    const dlg = $('clipConfigDialog'); if (!dlg || !dlg.open) return;
    const n = anim.frames.length; if (!n) return;
    const cur = Math.max(0, Math.min(anim.current, n - 1)); const f = anim.frames[cur]; if (!f) return;
    const dur = Math.round(frameDuration(f));
    const autoMs = 1000 / Math.max(1, anim.fps);
    const frames = Math.max(1, Math.round(dur / autoMs));
    const range = $('clipDurationRange'); if (range && document.activeElement !== range) range.value = String(Math.max(20, Math.min(10000, dur)));
    const val = $('clipDurationVal'); if (val) val.textContent = `${dur} ms`;
    const sub = $('clipConfigSub'); if (sub) sub.textContent = (anim.videoMode ? `Modo vídeo · ${anim.fps} fps · ` : '') + `Fotograma ${cur + 1} de ${n}`;
    const ff = $('clipFramesField'); if (ff) ff.hidden = !anim.videoMode;
    const fc = $('clipFrameCount'); if (fc && document.activeElement !== fc) fc.value = String(frames);
    const fh = $('clipFramesHint'); if (fh) fh.textContent = `${frames} fotograma${frames === 1 ? '' : 's'}`;
    const del = $('clipDelBtn'); if (del) del.disabled = n <= 1;
  }
  function applyClipFrameCount(count) {
    const autoMs = 1000 / Math.max(1, anim.fps);
    const c = animInt(count, 1, 240, 1);
    setClipDurationMs(Math.round(c * autoMs));
  }
  function requestAddAudio(trackId) {
    // Importar un sonido local directamente (sin convertir a modo vídeo)
    if (clipAudioRec.recording) { K.showToast('Detén la grabación antes de importar audio'); return; }
    anim.audioImportTargetId = trackId || '';
    const inp = $('animAudioFile'); if (inp) { try { inp.value = ''; } catch (e) {} inp.click(); }
  }
  function openVideoModeDialog() {
    if (anim.videoMode) { K.showToast('La animación ya está en modo vídeo (60 fps)'); return; }
    const dlg = $('videoModeDialog'); if (dlg && !dlg.open) dlg.showModal();
  }
  function convertToVideoMode() {
    const dlg = $('videoModeDialog'); if (dlg && dlg.open) dlg.close();
    // Congelar la duración real de cada clip antes de fijar 60 fps
    anim.frames.forEach((f) => { if (f.durationMs == null) f.durationMs = Math.round(frameDuration(f)); });
    anim.videoMode = true; anim.fps = 60;
    if (anim.loopMode === 'pingpong') anim.loopMode = 'loop';
    persistAnimPrefs(); renderAnimStrip(); updateAnimInfo();
    K.showToast('Modo vídeo local · 60 fps');
  }
  function clearAnimAudio() {
    resetAnimAudioSilent();
    closeAudioPopover();
    try { K.markDirty && K.markDirty(); } catch (e) {}
    persistAnimPrefs(); markProjectMedia('animation');
    updateAnimInfo();
    updateClipRecUI();
    if (anim.clipMode) renderClipUI();
    K.showToast('Audio de la animación eliminado');
  }

  function buildExportSequence(opts = {}) {
    const n = anim.frames.length;
    if (!n) return [];
    const from = Math.max(1, Math.min(n, animInt(opts.from, 1, n, 1)));
    const to = Math.max(1, Math.min(n, animInt(opts.to, 1, n, n)));
    const lo = Math.min(from, to), hi = Math.max(from, to);
    const repeat = animInt(opts.repeat, 1, 3, 1);
    const fpsOverride = opts.fps ? Math.max(1, +opts.fps) : 0;
    const frameDur = (f) => fpsOverride ? Math.max(20, 1000 / fpsOverride) : frameDuration(f);
    const pass = [];
    for (let i = lo - 1; i <= hi - 1; i++) pass.push(i);
    if (anim.loopMode === 'pingpong' && pass.length > 2) {
      for (let i = pass.length - 2; i >= 1; i--) pass.push(pass[i]);
    }
    const seq = [];
    for (let r = 0; r < repeat; r++) pass.forEach((i) => seq.push({ frame: anim.frames[i], dur: frameDur(anim.frames[i]) }));
    return seq;
  }

  function exportAnimation(opts = {}) {
    markProjectMedia('animation');
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    if (anim.exporting) return;
    syncCurrentFrame();
    if (typeof HTMLCanvasElement === 'undefined' || !HTMLCanvasElement.prototype.captureStream || typeof MediaRecorder === 'undefined') {
      K.showToast('Tu navegador no permite exportar vídeo local'); return;
    }
    stopAnimPlay(true);
    const order = buildExportSequence(opts);
    if (!order.length) { K.showToast('Rango de cuadros no válido'); return; }
    const first = anim.frames[0];
    const resSel = opts.resolution || 'original';
    const cap = resSel === 'original' ? 1920 : Math.max(240, +resSel || 1920);
    const scale = Math.min(1, cap / Math.max(first.width, first.height));
    const ew = Math.max(2, Math.round((first.width * scale) / 2) * 2);
    const eh = Math.max(2, Math.round((first.height * scale) / 2) * 2);
    const ex = K.createCanvas(ew, eh);
    const ectx = ex.getContext('2d');
    let stream;
    try {
      stream = ex.captureStream(0);
      const vt0 = stream.getVideoTracks()[0];
      if (!vt0 || typeof vt0.requestFrame !== 'function') stream = ex.captureStream(Math.max(1, anim.fps));
    } catch (e) { stream = ex.captureStream(Math.max(1, anim.fps)); }
    const videoTrack = stream.getVideoTracks()[0];
    const audioSrcTracks = audioTracksWithData().filter((t) => !t.muted && (t.volume == null ? 1 : +t.volume) > 0);
    const wantAudio = opts.audio !== false && audioSrcTracks.length > 0;
    let audioCtx = null; const exportAudioNodes = [];
    const exportAudioTimers = [];
    if (wantAudio) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AC();
        const dest = audioCtx.createMediaStreamDestination();
        audioSrcTracks.forEach((t) => {
          let url = t.url, ownUrl = false;
          if (!url) { try { url = URL.createObjectURL(t.blob); ownUrl = true; } catch (e) { url = ''; } }
          if (!url) return;
          const el = new Audio(url); el.preload = 'auto';
          const src = audioCtx.createMediaElementSource(el);
          const g = audioCtx.createGain(); g.gain.value = Math.max(0, Math.min(1, t.volume == null ? 1 : +t.volume));
          src.connect(g); g.connect(dest);
          exportAudioNodes.push({ el, t, src, g, ownUrl });
        });
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch (e) { audioCtx = null; exportAudioNodes.length = 0; }
    }
    const codecPref = opts.codec || 'auto';
    const mimes = codecPref === 'vp9' ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9', 'video/webm']
      : codecPref === 'vp8' ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm']
        : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mime = mimes.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || 'video/webm';
    const bitrate = opts.bitrate ? +opts.bitrate : (opts.bitrateNum ? +opts.bitrateNum : 5000000);
    let rec;
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate }); }
    catch (e) { try { rec = new MediaRecorder(stream); } catch (e2) { K.showToast('No se pudo iniciar la grabación'); return; } }
    const chunks = [];
    const btn = $('animExportGoBtn');
    let safetyTimer = 0;
    const resetBtn = () => {
      anim.exporting = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Exportar'; }
    };
    const cleanup = () => {
      clearTimeout(safetyTimer);
      exportAudioTimers.forEach((tm) => { clearInterval(tm.iv); clearTimeout(tm.to); if (tm.onEnded) { try { tm.el.removeEventListener('ended', tm.onEnded); } catch (e) {} } });
      exportAudioTimers.length = 0;
      exportAudioNodes.forEach((n) => {
        try { n.el.pause(); } catch (e) {}
        try { n.src.disconnect(); n.g.disconnect(); } catch (e) {}
        if (n.ownUrl) { try { URL.revokeObjectURL(n.el.src); } catch (e) {} }
      });
      try { if (audioCtx) audioCtx.close(); } catch (e) {}
      try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      resetBtn();
    };
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onerror = () => { cleanup(); K.showToast('Error al exportar la animación'); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      cleanup();
      if (!blob.size) { K.showToast('No se pudo generar el vídeo'); return; }
      U.downloadBlob(blob, `${U.safeName(K.state.doc ? K.state.doc.name : 'krea', 'krea')}-animacion.webm`);
      K.showToast('Animación exportada (.webm)');
    };
    anim.exporting = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Exportando…'; }
    rec.start();
    let exportStartMs = Math.max(0, +opts.startMs || 0);
    if (opts.startMs == null) {
      const nF = anim.frames.length;
      const loIdx = Math.min(animInt(opts.from, 1, nF, 1), animInt(opts.to, nF, nF, nF)) - 1;
      exportStartMs = rangeStartMs(loIdx);
    }
    if (exportAudioNodes.length) {
      exportAudioNodes.forEach(({ el, t, g }) => {
        const tr = trackEffectiveTrim(t); const len = Math.max(0, tr.end - tr.start);
        if (!(len > 20)) return;
        const off = Math.max(0, +t.offset || 0);
        let delay = 0, pos = tr.start;
        if (exportStartMs < off) delay = off - exportStartMs; else pos = tr.start + (exportStartMs - off);
        if (t.loop) { if (pos >= tr.end - 5) pos = tr.start + ((pos - tr.start) % len); }
        else if (pos >= tr.end - 5) return;
        const remaining = tr.end - pos;
        const baseVol = clamp(t.volume == null ? 1 : +t.volume, 0, 1);
        const setGain = (ms) => { try { g.gain.value = baseVol * trackFadeFactor(t, ms, tr.start, tr.end); } catch (e) {} };
        let restarting = false;
        const restart = () => {
          if (restarting) return; restarting = true;
          try { el.currentTime = Math.max(0, tr.start / 1000); } catch (e) {}
          setGain(tr.start);
          try { const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
          setTimeout(() => { restarting = false; }, 60);
        };
        const begin = () => {
          try { el.currentTime = Math.max(0, pos / 1000); } catch (e) {}
          setGain(pos);
          try { const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
          const onEnded = () => { if (t.loop) restart(); };
          el.addEventListener('ended', onEnded);
          const iv = setInterval(() => {
            if (el.paused) { if (t.loop && (el.ended || (el.currentTime || 0) * 1000 >= tr.end - 20)) restart(); return; }
            let cur = (el.currentTime || 0) * 1000;
            if (cur >= tr.end - 12) { if (t.loop) restart(); else { clearInterval(iv); try { el.pause(); } catch (e) {} } return; }
            if (cur < tr.start - 40) cur = tr.start;
            setGain(cur);
          }, 25);
          const to = t.loop ? 0 : setTimeout(() => { try { el.pause(); } catch (e) {} }, remaining + 60);
          const rec = { iv, to, el, onEnded }; exportAudioTimers.push(rec);
        };
        if (delay > 0) { try { el.currentTime = Math.max(0, tr.start / 1000); } catch (e) {} const to = setTimeout(begin, delay); exportAudioTimers.push({ iv: 0, to, el, onEnded: null }); }
        else begin();
      });
    }
    const totalMs = order.reduce((s, o) => s + o.dur, 0);
    const drawExportFrame = (frame) => {
      const rawBg = frame.background;
      ectx.fillStyle = animIsHex(rawBg) ? rawBg : '#ffffff';
      ectx.fillRect(0, 0, ew, eh);
      const sc = Math.min(ew / frame.width, eh / frame.height);
      const dw = frame.width * sc, dh = frame.height * sc;
      if (animBgIsActive()) animBgDrawRect(ectx, (ew - dw) / 2, (eh - dh) / 2, dw, dh, Math.max(0, anim.frames.indexOf(frame)));
      ectx.imageSmoothingEnabled = true;
      ectx.drawImage(frame.composite, (ew - dw) / 2, (eh - dh) / 2, dw, dh);
    };
    let i = 0;
    const step = () => {
      if (i >= order.length) {
        setTimeout(() => { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { cleanup(); } }, 160);
        return;
      }
      const item = order[i++];
      drawExportFrame(item.frame);
      drawExportWatermark(ex);
      if (videoTrack && typeof videoTrack.requestFrame === 'function') { try { videoTrack.requestFrame(); } catch (e) {} }
      setTimeout(step, Math.max(20, item.dur));
    };
    safetyTimer = setTimeout(() => { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { cleanup(); } }, totalMs + 8000);
    step();
  }

  // -------------------------------------------------------------------------
  // Exportación local GIF animado (codificador LZW propio) y secuencia PNG (.zip)
  // -------------------------------------------------------------------------
  function buildSpriteSequence(opts = {}) {
    const n = anim.frames.length;
    if (!n) return [];
    const from = Math.max(1, Math.min(n, animInt(opts.from, 1, n, 1)));
    const to = Math.max(1, Math.min(n, animInt(opts.to, 1, n, n)));
    const lo = Math.min(from, to), hi = Math.max(from, to);
    const fpsOverride = opts.fps ? Math.max(1, +opts.fps) : 0;
    const arr = [];
    for (let i = lo - 1; i <= hi - 1; i++) {
      const f = anim.frames[i];
      arr.push({ frame: f, dur: fpsOverride ? Math.max(20, 1000 / fpsOverride) : frameDuration(f), index: i + 1 });
    }
    return arr;
  }
  function drawExportFrameAt(ectx, x, y, cw, ch, frame) {
    ectx.save();
    ectx.beginPath(); ectx.rect(x, y, cw, ch); ectx.clip();
    ectx.translate(x, y);
    drawExportFrameTo(ectx, cw, ch, frame);
    ectx.restore();
  }
  function xmlEsc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function buildSpriteXml(sheetName, g) {
    const lines = [];
    lines.push('<?xml version="1.0" encoding="UTF-8"?>');
    lines.push(`<TextureAtlas imagePath="${xmlEsc(sheetName)}" width="${g.sheetW}" height="${g.sheetH}" columns="${g.cols}" rows="${g.rows}" cellWidth="${g.cw}" cellHeight="${g.ch}">`);
    g.seq.forEach((it, i) => {
      const col = i % g.cols, row = Math.floor(i / g.cols);
      const name = 'frame_' + String(i + 1).padStart(4, '0') + '.png';
      lines.push(`  <SubTexture name="${name}" x="${col * g.cw}" y="${row * g.ch}" width="${g.cw}" height="${g.ch}" frameX="0" frameY="0" frameWidth="${g.cw}" frameHeight="${g.ch}" duration="${Math.round(it.dur)}" index="${i + 1}"/>`);
    });
    lines.push('</TextureAtlas>');
    return lines.join('\n');
  }
  async function exportSprites(opts = {}) {
    markProjectMedia('animation');
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    if (anim.exporting) return;
    syncCurrentFrame();
    stopAnimPlay(true);
    const g = spriteGridInfo(opts);
    if (!g.n) { K.showToast('Rango de cuadros no válido'); return; }
    const baseName = U.safeName(K.state.doc ? K.state.doc.name : 'krea', 'krea');
    const sheetName = `${baseName}-sprites.png`;
    const xmlName = `${baseName}-sprites.xml`;
    const zipName = `${baseName}-sprites.zip`;
    const btn = $('animExportGoBtn');
    anim.exporting = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Generando sprites…'; }
    try {
      const xml = buildSpriteXml(sheetName, g);
      if (opts.format === 'sprites-xml') {
        const blob = new Blob([xml], { type: 'application/xml' });
        U.downloadBlob(blob, xmlName);
        K.showToast(`Atlas XML exportado (${g.n} fotograma${g.n === 1 ? '' : 's'}, cuadrícula ${g.cols}×${g.rows})`);
        return;
      }
      const sheet = K.createCanvas(g.sheetW, g.sheetH);
      const ctx = sheet.getContext('2d');
      g.seq.forEach((it, i) => {
        const col = i % g.cols, row = Math.floor(i / g.cols);
        drawExportFrameAt(ctx, col * g.cw, row * g.ch, g.cw, g.ch, it.frame);
      });
      if (btn) btn.textContent = 'Codificando PNG…';
      const pngBlob = await new Promise((res) => { try { sheet.toBlob(res, 'image/png'); } catch (e) { res(null); } });
      if (!pngBlob) throw new Error('toBlob falló');
      if (opts.format === 'sprites-png') {
        U.downloadBlob(pngBlob, sheetName);
        K.showToast(`Hoja de sprites PNG exportada (${g.cols}×${g.rows}, ${g.sheetW}×${g.sheetH} px)`);
      } else {
        const pngData = new Uint8Array(await pngBlob.arrayBuffer());
        const xmlData = new TextEncoder().encode(xml);
        const zip = buildStoreZip([{ name: sheetName, data: pngData }, { name: xmlName, data: xmlData }]);
        U.downloadBlob(zip, zipName);
        K.showToast(`Sprites exportados: hoja PNG + atlas XML (${g.n} fotograma${g.n === 1 ? '' : 's'})`);
      }
    } catch (e) {
      console.error(e); K.showToast('No se pudieron exportar los sprites');
    } finally {
      anim.exporting = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Exportar'; }
    }
  }

  function exportMetrics(opts) {
    const first = anim.frames[0];
    const resSel = opts.resolution || 'original';
    const cap = resSel === 'original' ? 1920 : Math.max(240, +resSel || 1920);
    const scale = Math.min(1, cap / Math.max(first.width, first.height));
    return { ew: Math.max(2, Math.round((first.width * scale) / 2) * 2), eh: Math.max(2, Math.round((first.height * scale) / 2) * 2), cap, resSel };
  }
  function drawExportFrameTo(ectx, ew, eh, frame) {
    const rawBg = frame.background;
    ectx.fillStyle = animIsHex(rawBg) ? rawBg : '#ffffff';
    ectx.fillRect(0, 0, ew, eh);
    const sc = Math.min(ew / frame.width, eh / frame.height);
    const dw = frame.width * sc, dh = frame.height * sc;
    ectx.imageSmoothingEnabled = true;
    ectx.drawImage(frame.composite, (ew - dw) / 2, (eh - dh) / 2, dw, dh);
  }
  function gifBuildPalette(samples) {
    let boxes = [samples];
    while (boxes.length < 256) {
      let best = -1, bestRange = -1, bestCh = 0;
      for (let bi = 0; bi < boxes.length; bi++) {
        const b = boxes[bi]; if (b.length < 2) continue;
        let rmin = 255, rmax = 0, gmin = 255, gmax = 0, bmin = 255, bmax = 0;
        for (let k = 0; k < b.length; k++) {
          const q = b[k];
          if (q[0] < rmin) rmin = q[0]; if (q[0] > rmax) rmax = q[0];
          if (q[1] < gmin) gmin = q[1]; if (q[1] > gmax) gmax = q[1];
          if (q[2] < bmin) bmin = q[2]; if (q[2] > bmax) bmax = q[2];
        }
        const ranges = [rmax - rmin, gmax - gmin, bmax - bmin];
        let range = ranges[0], ch = 0;
        if (ranges[1] > range) { range = ranges[1]; ch = 1; }
        if (ranges[2] > range) { range = ranges[2]; ch = 2; }
        if (range > bestRange) { bestRange = range; best = bi; bestCh = ch; }
      }
      if (best < 0 || bestRange <= 0) break;
      const box = boxes[best];
      box.sort((a, b) => a[bestCh] - b[bestCh]);
      const mid = box.length >> 1;
      boxes.splice(best, 1, box.slice(0, mid), box.slice(mid));
    }
    const pal = boxes.map((b) => {
      let r = 0, g = 0, bl = 0;
      for (let k = 0; k < b.length; k++) { r += b[k][0]; g += b[k][1]; bl += b[k][2]; }
      const n = b.length || 1;
      return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
    });
    while (pal.length < 256) pal.push([0, 0, 0]);
    return pal.slice(0, 256);
  }
  function gifPaletteIndexMap(pal) {
    const map = new Uint8Array(32768);
    for (let i = 0; i < 32768; i++) {
      const r = ((i >> 10) & 31) * 8 + 4, g = ((i >> 5) & 31) * 8 + 4, b = (i & 31) * 8 + 4;
      let best = 0, bd = 1e18;
      for (let p = 0; p < pal.length; p++) {
        const dr = r - pal[p][0], dg = g - pal[p][1], db = b - pal[p][2];
        const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
        if (d < bd) { bd = d; best = p; if (d === 0) break; }
      }
      map[i] = best;
    }
    return map;
  }
  function gifMapPixels(data, map) {
    const out = new Uint8Array(data.length >> 2);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      out[j] = map[((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)];
    }
    return out;
  }
  function gifLzwEncode(indices, minCodeSize) {
    const clearCode = 1 << minCodeSize, eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1, nextCode = eoiCode + 1;
    const dict = new Map();
    const out = [];
    let cur = 0, curBits = 0;
    const emit = (code, size) => {
      cur |= code << curBits; curBits += size;
      while (curBits >= 8) { out.push(cur & 255); cur >>= 8; curBits -= 8; }
    };
    emit(clearCode, codeSize);
    if (!indices.length) { emit(eoiCode, codeSize); if (curBits > 0) out.push(cur & 255); return out; }
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const hit = dict.get(key);
      if (hit !== undefined) { prefix = hit; continue; }
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode, codeSize);
        dict.clear(); nextCode = eoiCode + 1; codeSize = minCodeSize + 1;
      }
      prefix = k;
    }
    emit(prefix, codeSize);
    emit(eoiCode, codeSize);
    if (curBits > 0) out.push(cur & 255);
    return out;
  }
  async function exportGif(opts = {}) {
    markProjectMedia('animation');
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    if (anim.exporting) return;
    syncCurrentFrame();
    stopAnimPlay(true);
    const order = buildExportSequence(opts);
    if (!order.length) { K.showToast('Rango de cuadros no válido'); return; }
    const m = exportMetrics(opts); const gifCap = Math.min(m.cap, 800);
    const first = anim.frames[0];
    const sc = Math.min(1, gifCap / Math.max(first.width, first.height));
    const gw = Math.max(2, Math.round(first.width * sc)), gh = Math.max(2, Math.round(first.height * sc));
    const cv = K.createCanvas(gw, gh); const ctx = cv.getContext('2d', { willReadFrequently: true });
    const btn = $('animExportGoBtn');
    anim.exporting = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Preparando GIF…'; }
    try {
      const samples = [];
      const sampleStep = Math.max(1, Math.floor((gw * gh) / 900));
      for (let oi = 0; oi < order.length; oi++) {
        drawExportFrameTo(ctx, gw, gh, order[oi].frame);
        const data = ctx.getImageData(0, 0, gw, gh).data;
        for (let p = 0; p < gw * gh; p += sampleStep) {
          const i = p * 4; samples.push([data[i], data[i + 1], data[i + 2]]);
        }
      }
      const pal = gifBuildPalette(samples);
      const map = gifPaletteIndexMap(pal);
      const parts = [];
      const header = new Uint8Array(13 + 768);
      header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0);
      const hv = new DataView(header.buffer);
      hv.setUint16(6, gw, true); hv.setUint16(8, gh, true);
      header[10] = 0xF7; header[11] = 0; header[12] = 0;
      for (let i = 0; i < 256; i++) { header[13 + i * 3] = pal[i][0]; header[14 + i * 3] = pal[i][1]; header[15 + i * 3] = pal[i][2]; }
      parts.push(header);
      parts.push(new Uint8Array([0x21, 0xFF, 0x0B, 0x4E, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2E, 0x30, 0x03, 0x01, 0x00, 0x00, 0x00]));
      for (let oi = 0; oi < order.length; oi++) {
        if (btn) btn.textContent = `Exportando GIF ${oi + 1}/${order.length}…`;
        drawExportFrameTo(ctx, gw, gh, order[oi].frame);
        const data = ctx.getImageData(0, 0, gw, gh).data;
        const idx = gifMapPixels(data, map);
        const delay = Math.max(2, Math.round(order[oi].dur / 10));
        const gce = new Uint8Array(8);
        gce.set([0x21, 0xF9, 0x04, 0x04], 0); new DataView(gce.buffer).setUint16(4, delay, true);
        parts.push(gce);
        const desc = new Uint8Array(10);
        desc.set([0x2C], 0); const dv = new DataView(desc.buffer);
        dv.setUint16(1, 0, true); dv.setUint16(3, 0, true); dv.setUint16(5, gw, true); dv.setUint16(7, gh, true); desc[9] = 0;
        parts.push(desc);
        parts.push(new Uint8Array([8]));
        const lzw = gifLzwEncode(idx, 8);
        for (let p = 0; p < lzw.length; p += 255) {
          const len = Math.min(255, lzw.length - p);
          const block = new Uint8Array(1 + len); block[0] = len; block.set(lzw.slice(p, p + len), 1);
          parts.push(block);
        }
        parts.push(new Uint8Array([0]));
        if (oi % 2 === 1) await new Promise((r) => setTimeout(r, 0));
      }
      parts.push(new Uint8Array([0x3B]));
      const blob = new Blob(parts, { type: 'image/gif' });
      U.downloadBlob(blob, `${U.safeName(K.state.doc ? K.state.doc.name : 'krea', 'krea')}-animacion.gif`);
      K.showToast(`GIF animado exportado (${order.length} cuadro${order.length === 1 ? '' : 's'})`);
    } catch (e) {
      console.error(e); K.showToast('No se pudo exportar el GIF');
    } finally {
      anim.exporting = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Exportar'; }
    }
  }
  let _crcTable = null;
  function crc32Bytes(u8) {
    if (!_crcTable) {
      _crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); _crcTable[n] = c >>> 0; }
    }
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) crc = _crcTable[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function buildStoreZip(entries) {
    const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
    for (const e of entries) {
      const name = enc.encode(e.name); const data = e.data; const crc = crc32Bytes(data), size = data.length;
      const lh = new Uint8Array(30 + name.length); const dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true); dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true); dv.setUint16(12, 0x0021, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, size, true); dv.setUint32(22, size, true);
      dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true); lh.set(name, 30);
      parts.push(lh, data);
      const ch = new Uint8Array(46 + name.length); const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true); cv.setUint16(14, 0x0021, true); cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true);
      cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true); cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
      ch.set(name, 46); central.push(ch);
      offset += lh.length + size;
    }
    const centralSize = central.reduce((sum, c) => sum + c.length, 0);
    const eocd = new Uint8Array(22); const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
    return new Blob([...parts, ...central, eocd], { type: 'application/zip' });
  }
  async function exportPngZip(opts = {}) {
    markProjectMedia('animation');
    if (!anim.frames.length) { K.showToast('Añade al menos un cuadro'); return; }
    if (anim.exporting) return;
    syncCurrentFrame();
    stopAnimPlay(true);
    const order = buildExportSequence(opts);
    if (!order.length) { K.showToast('Rango de cuadros no válido'); return; }
    const m = exportMetrics(opts);
    const ew = m.ew, eh = m.eh;
    const cv = K.createCanvas(ew, eh); const ctx = cv.getContext('2d');
    const btn = $('animExportGoBtn');
    const batch = Math.max(0, parseInt(opts.batch, 10) || 0);
    anim.exporting = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Generando PNG…'; }
    try {
      const entries = [];
      for (let oi = 0; oi < order.length; oi++) {
        if (btn) btn.textContent = `Generando PNG ${oi + 1}/${order.length}…`;
        drawExportFrameTo(ctx, ew, eh, order[oi].frame);
        const blob = await new Promise((res) => { try { cv.toBlob(res, 'image/png'); } catch (e) { res(null); } });
        if (!blob) throw new Error('toBlob falló');
        const data = new Uint8Array(await blob.arrayBuffer());
        const batchPrefix = batch > 0 ? 'lote_' + String(Math.floor(oi / batch) + 1).padStart(2, '0') + '/' : '';
        entries.push({ name: batchPrefix + 'frame_' + String(oi + 1).padStart(4, '0') + '.png', data });
        if (oi % 2 === 1) await new Promise((r) => setTimeout(r, 0));
      }
      const zip = buildStoreZip(entries);
      U.downloadBlob(zip, `${U.safeName(K.state.doc ? K.state.doc.name : 'krea', 'krea')}-secuencia-png.zip`);
      const lotes = batch > 0 ? Math.ceil(entries.length / batch) : 0;
      K.showToast(`Secuencia PNG exportada (${entries.length} fotograma${entries.length === 1 ? '' : 's'}${lotes ? `, ${lotes} lote${lotes === 1 ? '' : 's'} de ${batch}` : ''})`);
    } catch (e) {
      console.error(e); K.showToast('No se pudo exportar la secuencia PNG');
    } finally {
      anim.exporting = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Exportar'; }
    }
  }

  function bindAnimation() {
    // Menú ←: Guardar vídeo animado abre la ventana Guardar vídeo
    $('bmAnimation')?.addEventListener('click', openAnimExportDialog);
    // Barra de animación sobre el lienzo: +, ▶, ⋮
    $('animBarPlay')?.addEventListener('click', playAnim);
    $('animBarAdd')?.addEventListener('click', addBlankFrame);
    const barMenu = $('animBarMenu'), moreBtn = $('animBarMore');
    const closeBarMenu = () => { if (barMenu) barMenu.classList.add('hidden'); if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false'); };
    moreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!barMenu) return;
      const open = barMenu.classList.toggle('hidden') === false;
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) updateAnimInfo();
    });
    barMenu?.addEventListener('click', (e) => {
      const item = e.target.closest('[data-anim-action]'); if (!item || item.disabled) return;
      const action = item.dataset.animAction;
      closeBarMenu();
      if (action === 'settings') openAnimation();
      else if (action === 'audio') requestAddAudio();
      else if (action === 'video-mode') openVideoModeDialog();
      else if (action === 'audio-clear') clearAnimAudio();
      else if (action === 'clip-mode') setClipMode(!anim.clipMode);
      else if (action === 'free-canvas') setFreeCanvas(!K.state.freeCanvasOn);
      else if (action === 'bg-trim') { if (!anim.clipMode) setClipMode(true); setTimeout(() => { try { openBgTrimPop(); } catch (e) {} }, 80); }
      else if (action === 'keyframe') { if (!anim.clipMode) setClipMode(true); setTimeout(() => { try { openKeyframePop(); } catch (e) {} }, 80); }
      else if (action === 'clip-copy') copyClipSelection();
      else if (action === 'clip-cut') cutClipSelection();
      else if (action === 'clip-paste') pasteClipClipboard();
      else if (action === 'dup-section') {
        if (!anim.clipMode) setClipMode(true);
        clampClipSelection();
        duplicateAnimSection();
      }
      else if (action === 'clip-config') openClipConfigDialog();
      else if (action === 'duplicate') duplicateAnimFrame();
      else if (action === 'delete') deleteAnimFrame();
    });
    // --- Controles del modo clip avanzado ---
    $('animClipPlay')?.addEventListener('click', playAnim);
    $('animClipCenterPlay')?.addEventListener('click', playAnim);
    $('animClipPrev')?.addEventListener('click', () => stepAnimFrame(-1));
    $('animClipNext')?.addEventListener('click', () => stepAnimFrame(1));
    $('animClipRangeLoop')?.addEventListener('click', () => {
      const rng = clipRangeLoopBounds();
      if (!rng) { K.showToast('Selecciona 2 o más fotogramas con «Sel. Manual» para reproducir un rango'); return; }
      const wasPlaying = anim.playing;
      if (wasPlaying) stopAnimPlay(true);
      anim.clipRangeLoop = !anim.clipRangeLoop;
      if (anim.clipRangeLoop) {
        K.showToast(`Bucle del rango F${rng.lo + 1}–F${rng.hi + 1} activado`);
        syncClipRangeUI(); updateAnimInfo();
        playAnim();
      } else {
        K.showToast('Bucle del rango desactivado');
        syncClipRangeUI(); updateAnimInfo();
      }
    });
    $('animClipAdd')?.addEventListener('click', addBlankFrame);
    $('animClipFpsBtn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleClipFpsPop(); });
    $('animClipFixBg')?.addEventListener('click', () => setFixBg(!anim.fixBg));
    $('animClipFree')?.addEventListener('click', () => setFreeCanvas(!K.state.freeCanvasOn));
    $('animClipTrim')?.addEventListener('click', () => openBgTrimPop());
    $('animClipKeyframe')?.addEventListener('click', () => openKeyframePop());
    // Controles del popover Recortar tramos de imagen/vídeo
    $('animBgTrimStartF')?.addEventListener('input', (e) => { const t = ensureAnimBgTrim(); setAnimBgTrim({ startFrame: Math.min(+e.target.value || 0, t.endFrame) }); });
    $('animBgTrimEndF')?.addEventListener('input', (e) => { const t = ensureAnimBgTrim(); setAnimBgTrim({ endFrame: Math.max(+e.target.value || 0, t.startFrame) }); });
    $('animBgTrimStartT')?.addEventListener('input', (e) => { const t = ensureAnimBgTrim(); setAnimBgTrim({ startTime: Math.min(+e.target.value || 0, Math.max(0, (+t.endTime || 0) - 0.05)) }); });
    $('animBgTrimEndT')?.addEventListener('input', (e) => { const t = ensureAnimBgTrim(); setAnimBgTrim({ endTime: Math.max(+e.target.value || 0, (+t.startTime || 0) + 0.05) }); });
    $('animBgTrimReset')?.addEventListener('click', () => { setAnimBgTrim({ startFrame: 0, endFrame: Math.max(0, anim.frames.length - 1), startTime: 0, endTime: 0, custom: false }); });
    $('animBgTrimDone')?.addEventListener('click', () => $('animBgTrimPop')?.classList.add('hidden'));
    $('animBgTrimClose')?.addEventListener('click', () => $('animBgTrimPop')?.classList.add('hidden'));
    // Controles del popover Keyframes
    const kfSyncOutputs = () => {
      const map = { animKfX: ' px', animKfY: ' px', animKfScale: '%', animKfRot: '°', animKfOpacity: '%' };
      Object.keys(map).forEach((id) => { const el = $(id), out = $(id + 'Val'); if (out) out.textContent = el ? (el.value + map[id]) : ''; });
    };
    ['animKfX', 'animKfY', 'animKfScale', 'animKfRot', 'animKfOpacity'].forEach((id) => {
      $(id)?.addEventListener('input', () => { kfSyncOutputs(); applyKeyframeSliders(); });
    });
    $('animKfDelete')?.addEventListener('click', () => {
      const layer = K.activeLayer ? K.activeLayer() : null; if (!layer) return;
      if (deleteLayerKeyframe(layer.id, anim.current)) K.showToast('Keyframe eliminado en este fotograma');
      else K.showToast('No hay keyframe en este fotograma');
    });
    $('animKfDone')?.addEventListener('click', () => $('animKeyframePop')?.classList.add('hidden'));
    $('animKfClose')?.addEventListener('click', () => $('animKeyframePop')?.classList.add('hidden'));
    document.addEventListener('pointerdown', (e) => {
      if (!e.target || !e.target.closest) return;
      if (e.target.closest('#animBgTrimPop, #animClipTrim')) return;
      $('animBgTrimPop')?.classList.add('hidden');
    }, true);
    document.addEventListener('pointerdown', (e) => {
      if (!e.target || !e.target.closest) return;
      if (e.target.closest('#animKeyframePop, #animClipKeyframe')) return;
      $('animKeyframePop')?.classList.add('hidden');
    }, true);
    $('animClipManual')?.addEventListener('click', () => {
      if (anim.playing && anim.playRange) stopAnimPlay(true);
      anim.clipRangeLoop = false;
      anim.clipManual = !anim.clipManual;
      if (anim.clipManual) anim.clipSel = [];
      else anim.clipSel = anim.frames.length ? [Math.max(0, Math.min(anim.frames.length - 1, anim.current))] : [];
      syncClipRangeUI(); updateAnimInfo();
      K.showToast(anim.clipManual ? 'Selección manual: toca o arrastra fotogramas para elegir varios' : 'Selección simple: toca un fotograma para editarlo');
    });
    $('animClipCopy')?.addEventListener('click', copyClipSelection);
    $('animClipBack')?.addEventListener('click', () => insertClipClipboard('back'));
    $('animClipFwd')?.addEventListener('click', () => insertClipClipboard('fwd'));
    $('animClipMore')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const menu = $('animBarMenu'); if (!menu) return;
      const open = menu.classList.toggle('hidden') === false;
      $('animClipMore')?.setAttribute('aria-expanded', open ? 'true' : 'false');
      $('animBarMore')?.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) updateAnimInfo();
    });
    $('animClipClose')?.addEventListener('click', () => setClipMode(false));
    // Asa central sobre la línea de tiempo: arrastrar arriba/abajo redimensiona la línea
    // de tiempo (no pliega ni oculta la interfaz al pulsar). También admite teclado.
    (function bindClipGrab() {
      const g = $('animClipGrab'), panel = $('animClipPanel'); if (!g || !panel) return;
      let gd = null, fitRaf = 0;
      const limits = () => { const vh = window.innerHeight || 800; return { min: 150, max: Math.max(190, Math.round(vh * 0.8)) }; };
      const liveHeight = (h) => {
        document.documentElement.style.setProperty('--animclip-h', Math.round(h) + 'px');
        if (!fitRaf) fitRaf = requestAnimationFrame(() => { fitRaf = 0; try { K.fitCanvas && K.fitCanvas(); } catch (e) {} try { K.renderOverlay && K.renderOverlay(); } catch (e) {} });
      };
      g.addEventListener('pointerdown', (e) => {
        if (e.button != null && e.button !== 0) return;
        const bar = $('animBar'); const h0 = bar ? bar.getBoundingClientRect().height : panel.getBoundingClientRect().height;
        gd = { id: e.pointerId, y: e.clientY, h0: h0 || 260, h: h0 || 260, moved: false };
        g.classList.add('dragging');
        try { g.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault(); e.stopPropagation();
      });
      g.addEventListener('pointermove', (e) => {
        if (!gd || e.pointerId !== gd.id) return;
        const dy = e.clientY - gd.y; if (Math.abs(dy) > 3) gd.moved = true;
        const lim = limits();
        gd.h = Math.max(lim.min, Math.min(lim.max, gd.h0 - dy));
        liveHeight(gd.h);
        e.preventDefault();
      });
      const endG = (e) => {
        if (!gd || e.pointerId !== gd.id) return;
        const was = gd; gd = null; g.classList.remove('dragging');
        try { g.releasePointerCapture(e.pointerId); } catch (err) {}
        if (was.moved) {
          anim.clipHeight = Math.round(was.h);
          persistAnimPrefs();
        } else {
          // Un toque sin arrastre no oculta la interfaz: solo mantiene la altura actual.
          liveHeight(was.h0);
        }
        try { K.fitCanvas && K.fitCanvas(); } catch (err) {}
        try { K.renderOverlay && K.renderOverlay(); } catch (err) {}
        applyClipHeight();
      };
      g.addEventListener('pointerup', endG); g.addEventListener('pointercancel', endG);
      g.addEventListener('click', (e) => { e.stopPropagation(); });
      g.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const bar = $('animBar'); const cur = anim.clipHeight || (bar ? bar.getBoundingClientRect().height : 280);
        const lim = limits();
        anim.clipHeight = Math.round(Math.max(lim.min, Math.min(lim.max, cur + (e.key === 'ArrowUp' ? 24 : -24))));
        persistAnimPrefs(); applyClipHeight();
      });
    })();
    $('animRecBtn')?.addEventListener('click', () => { if (clipAudioRec.recording) stopClipAudioRecording(true); else startClipAudioRecording(); });
    $('animClipLayerAdd')?.addEventListener('click', () => { try { K.addLayer && K.addLayer(); } catch (e) {} setTimeout(() => { renderClipUI(); syncClipRangeUI(); updateAnimInfo(); }, 30); });
    $('animClipAudioAdd')?.addEventListener('click', () => {
      const t = addAudioTrack();
      if (!t) return;
      closeAudioPopover();
      try { K.markDirty && K.markDirty(); } catch (e) {}
      persistAnimPrefs(); markProjectMedia('animation');
      renderClipUI(); syncClipRangeUI(); updateAnimInfo();
      K.showToast(`${t.label} añadida · pulsa ♪ para importar o ● para grabar`);
    });
    // Popover de ajustes de audio (volumen, desfase y recorte)
    $('animAudioPopClose')?.addEventListener('click', closeAudioPopover);
    document.addEventListener('pointerdown', (e) => {
      const pop = $('animAudioPop'); if (!pop || pop.classList.contains('hidden')) return;
      if (e.target.closest && e.target.closest('#animAudioPop')) return;
      if (e.target.closest && e.target.closest('.aclip-side-row.audio')) return;
      if (e.target.closest && e.target.closest('.aclip-audio-clip')) return;
      closeAudioPopover();
    }, true);
    const bindAudioSlider = (id, apply, fmt) => {
      const el = $(id); if (!el) return;
      el.addEventListener('input', () => {
        const tr = activeAudioTrack(); if (!tr || !tr.blob) return;
        apply(tr, +el.value);
        applyTrackPrefs(tr); updateAudioClipVisual(tr); updateAudioPopoverValues(tr);
        persistAnimPrefs();
        try { K.markDirty && K.markDirty(); } catch (e) {}
      });
    };
    bindAudioSlider('animAudioVolume', (tr, v) => { tr.volume = Math.max(0, Math.min(1, v / 100)); });
    bindAudioSlider('animAudioOffset', (tr, v) => { tr.offset = Math.max(0, Math.min(5000, Math.round(v))); });
    bindAudioSlider('animAudioTrimStart', (tr, v) => { const cur = trackEffectiveTrim(tr); tr.trimStart = Math.max(0, Math.min(Math.max(0, cur.end - 20), Math.round(v))); });
    bindAudioSlider('animAudioTrimEnd', (tr, v) => { const cur = trackEffectiveTrim(tr); const dur = Math.max(20, tr.duration || 0); tr.trimEnd = Math.min(dur, Math.max(cur.start + 20, Math.round(v))); });
    bindAudioSlider('animAudioFadeIn', (tr, v) => { tr.fadeIn = Math.max(0, Math.min(2000, Math.round(v))); });
    bindAudioSlider('animAudioFadeOut', (tr, v) => { tr.fadeOut = Math.max(0, Math.min(2000, Math.round(v))); });
    // Recorte numérico exacto (segundos con dos decimales)
    const bindTrimNum = (id, which) => {
      const el = $(id); if (!el) return;
      const apply = () => {
        const tr = activeAudioTrack(); if (!tr || !tr.blob) return;
        const dur = Math.max(20, tr.duration || 0);
        const sec = Math.max(0, Math.min(dur / 1000, parseFloat(String(el.value).replace(',', '.')) || 0));
        const ms = Math.round(sec * 1000);
        const cur = trackEffectiveTrim(tr);
        if (which === 'start') tr.trimStart = Math.max(0, Math.min(Math.max(0, cur.end - 20), ms));
        else tr.trimEnd = Math.min(dur, Math.max(cur.start + 20, ms));
        updateAudioClipVisual(tr); updateAudioPopoverValues(tr); persistAnimPrefs();
        try { K.markDirty && K.markDirty(); } catch (e) {}
        markProjectMedia('animation');
      };
      el.addEventListener('change', apply);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
    };
    bindTrimNum('animAudioTrimStartNum', 'start');
    bindTrimNum('animAudioTrimEndNum', 'end');
    $('animAudioLoop')?.addEventListener('change', (e) => {
      const tr = activeAudioTrack(); if (!tr || !tr.blob) return;
      tr.loop = !!e.target.checked; persistAnimPrefs();
      try { K.markDirty && K.markDirty(); } catch (err) {}
      markProjectMedia('animation');
      updateAudioPopoverValues(tr);
      K.showToast(`${tr.label}: ${tr.loop ? 'repetición en bucle activada' : 'sin bucle'}`);
    });
    $('animAudioTrimReset')?.addEventListener('click', () => {
      const tr = activeAudioTrack(); if (!tr || !tr.blob) return;
      tr.trimStart = 0; tr.trimEnd = tr.duration || null;
      tr.fadeIn = 0; tr.fadeOut = 0; tr.loop = false;
      updateAudioClipVisual(tr); updateAudioPopoverValues(tr); persistAnimPrefs();
      try { K.markDirty && K.markDirty(); } catch (e) {}
      markProjectMedia('animation');
      K.showToast(`${tr.label}: recorte restablecido`);
    });
    $('animAudioTrackClear')?.addEventListener('click', () => { const tr = activeAudioTrack(); if (tr) clearAudioTrack(tr); });
    $('animAudioTrackDel')?.addEventListener('click', () => { const tr = activeAudioTrack(); if (tr) deleteAudioTrack(tr); });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#animClipFpsPop') && !e.target.closest('#animClipFpsBtn')) closeClipFpsPop();
    });
    // Clics y selección manual (arrastre) en la línea de tiempo del modo clip
    let clipSelDrag = null, clipSelDragMoved = false, clipSelSuppress = false;
    const frameAtPoint = (x, y) => {
      const node = document.elementFromPoint(x, y); const el = node && node.closest ? node.closest('#animClipPanel [data-frame]') : null;
      return el ? +el.dataset.frame : -1;
    };
    const clipHit = $('animClipPanel')?.querySelector('.aclip-body') || $('animClipTracks');
    clipHit?.addEventListener('pointerdown', (e) => {
      if (!anim.clipManual || (e.button != null && e.button !== 0)) return;
      const el = e.target.closest('[data-frame]'); if (!el) return;
      const i = +el.dataset.frame;
      // No reiniciar la selección aquí: el clic alterna el fotograma y el arrastre define el rango.
      clipSelDrag = { id: e.pointerId, anchor: i, moved: false };
      clipSelDragMoved = false;
      try { e.preventDefault(); } catch (err) {}
    });
    window.addEventListener('pointermove', (e) => {
      if (!clipSelDrag || e.pointerId !== clipSelDrag.id) return;
      const j = frameAtPoint(e.clientX, e.clientY); if (j < 0) return;
      if (j !== clipSelDrag.anchor) clipSelDrag.moved = true;
      if (!clipSelDrag.moved) return;
      clipSelDragMoved = true;
      const a = Math.min(clipSelDrag.anchor, j), b = Math.max(clipSelDrag.anchor, j);
      const sel = []; for (let k = a; k <= b; k++) sel.push(k);
      anim.clipSel = sel; syncClipRangeUI();
      if (anim.playing && anim.playRange) stopAnimPlay(true);
    });
    window.addEventListener('pointerup', () => {
      if (!clipSelDrag) return;
      if (clipSelDrag.moved) clipSelSuppress = true;
      clipSelDrag = null;
      setTimeout(() => { clipSelSuppress = false; clipSelDragMoved = false; }, 60);
    });
    clipHit?.addEventListener('click', (e) => {
      if (clipSelSuppress || clipScrubSuppress || clipReorderSuppress) { clipSelSuppress = false; clipScrubSuppress = false; clipReorderSuppress = false; return; }
      const el = e.target.closest('[data-frame]'); if (!el) return;
      const i = +el.dataset.frame;
      const lid = el.dataset.layerId || '';
      if (!anim.clipManual && lid && K.state.doc && K.state.doc.activeLayerId !== lid) selectClipLayer(lid);
      selectClipFrame(i);
    });
    // Arrastrar sobre la regla o la burbuja del cabezal para recorrer los fotogramas (scrub)
    let clipScrub = null, clipScrubSuppress = false;
    const clipFrameFromClientX = (clientX) => {
      const ruler = $('animClipRuler'); if (!ruler) return -1;
      const cells = ruler.querySelectorAll('.aclip-fhead'); if (!cells.length) return -1;
      const r = ruler.getBoundingClientRect(); const cw = cells[0].getBoundingClientRect().width || 1;
      return Math.max(0, Math.min(anim.frames.length - 1, Math.floor((clientX - r.left) / cw)));
    };
    clipHit?.addEventListener('pointerdown', (e) => {
      if (anim.clipManual || (e.button != null && e.button !== 0)) return;
      const t = e.target;
      if (!(t.closest('.aclip-fhead') || t.closest('#animClipPlayhead') || t.closest('.aclip-playbubble'))) return;
      clipScrub = { id: e.pointerId };
      clipScrubSuppress = true;
      try { e.preventDefault(); } catch (err) {}
      const i = clipFrameFromClientX(e.clientX);
      if (i >= 0) { closeClipPopover(); selectClipFrame(i); }
    });
    window.addEventListener('pointermove', (e) => {
      if (!clipScrub || e.pointerId !== clipScrub.id) return;
      const i = clipFrameFromClientX(e.clientX);
      if (i >= 0 && i !== anim.current) { closeClipPopover(); selectClipFrame(i); }
    });
    const endScrub = () => { if (!clipScrub) return; clipScrub = null; setTimeout(() => { clipScrubSuppress = false; }, 80); };
    window.addEventListener('pointerup', endScrub);
    window.addEventListener('pointercancel', endScrub);

    // Arrastrar fotogramas para reordenarlos en modo clip:
    //  · ratón/lápiz: arrastra una celda de capa (la regla sigue haciendo scrub)
    //  · táctil: mantén pulsada una celda ~0,4 s y arrastra (un deslizamiento rápido desplaza la línea de tiempo)
    //  · selección manual (varios fotogramas): arrastra la barra «◀ recorte ▶» para mover el bloque
    let clipReorder = null, clipReorderSuppress = false, clipDropLine = null, clipDragBadge = null;
    const clipReorderGeo = () => {
      const ruler = $('animClipRuler'), n = anim.frames.length;
      if (!ruler || !n) return null;
      const r = ruler.getBoundingClientRect();
      return { left: r.left, cell: r.width / n };
    };
    const clipReorderSlotAt = (clientX) => {
      const g = clipReorderGeo(); if (!g || !(g.cell > 0)) return 0;
      return Math.max(0, Math.min(anim.frames.length, Math.round((clientX - g.left) / g.cell)));
    };
    const clipEnsureDragVisuals = () => {
      const inner = $('animClipTracksInner');
      if (clipDropLine && !clipDropLine.isConnected) clipDropLine = null;
      if (inner && !clipDropLine) { clipDropLine = document.createElement('div'); clipDropLine.className = 'aclip-dropline'; inner.appendChild(clipDropLine); }
      if (clipDragBadge && !clipDragBadge.isConnected) clipDragBadge = null;
      if (!clipDragBadge) { clipDragBadge = document.createElement('div'); clipDragBadge.className = 'aclip-dragbadge'; document.body.appendChild(clipDragBadge); }
    };
    const clipClearDragVisuals = () => {
      if (clipDropLine) { try { clipDropLine.remove(); } catch (e) {} clipDropLine = null; }
      if (clipDragBadge) { try { clipDragBadge.remove(); } catch (e) {} clipDragBadge = null; }
      const panel = $('animClipPanel'); if (panel) panel.classList.remove('aclip-reordering');
      document.querySelectorAll('#animClipPanel .reorder-src').forEach((el) => el.classList.remove('reorder-src'));
    };
    const clipUpdateDragVisuals = (clientX, clientY) => {
      const r = clipReorder; if (!r) return;
      const panel = $('animClipPanel'), n = anim.frames.length; if (!panel || !n) return;
      const slot = clipReorderSlotAt(clientX);
      r.slot = slot;
      clipEnsureDragVisuals();
      if (clipDropLine) clipDropLine.style.left = `calc(var(--aclip-cell) * ${slot})`;
      panel.querySelectorAll('.reorder-src').forEach((el) => el.classList.remove('reorder-src'));
      r.sel.forEach((i) => panel.querySelectorAll(`[data-frame="${i}"]`).forEach((el) => el.classList.add('reorder-src')));
      const k = r.sel.length;
      let label;
      if (k === 1) {
        const from = r.sel[0]; const to = Math.max(0, Math.min(n - 1, slot > from ? slot - 1 : slot));
        label = `F${from + 1} → F${to + 1}`;
      } else {
        const before = r.sel.filter((i) => i < slot).length;
        const ins = Math.max(0, Math.min(n - k, slot - before));
        label = `${k} fotogramas → F${ins + 1}${k > 1 ? '–F' + (ins + k) : ''}`;
      }
      if (clipDragBadge) {
        clipDragBadge.textContent = label;
        const vw = window.innerWidth, vh = window.innerHeight;
        clipDragBadge.style.left = Math.max(4, Math.min(Math.max(4, vw - 170), clientX + 10)) + 'px';
        clipDragBadge.style.top = Math.max(4, Math.min(Math.max(4, vh - 34), clientY - 42)) + 'px';
      }
    };
    const activateClipReorder = () => {
      const r = clipReorder; if (!r || r.active) return;
      if (r.timer) { clearTimeout(r.timer); r.timer = 0; }
      r.active = true;
      // No desplazar la línea de tiempo mientras se está arrastrando un fotograma
      clipLockPlayheadScroll = true;
      try {
        stopAnimPlay(false);
        syncCurrentFrame();
        try { closeClipPopover(); } catch (e) {}
      } finally { clipLockPlayheadScroll = false; }
      const panel = $('animClipPanel'); if (panel) panel.classList.add('aclip-reordering');
      clipUpdateDragVisuals(r.lastX, r.lastY);
    };
    const cancelClipReorder = () => {
      if (!clipReorder) return;
      if (clipReorder.timer) clearTimeout(clipReorder.timer);
      clipReorder = null;
      clipClearDragVisuals();
    };
    clipHit?.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      if (clipReorder) return;
      const t = e.target; if (!t || !t.closest) return;
      const bracket = t.closest('.aclip-bracket');
      let mode = '', frame = -1, sel = null;
      if (bracket) {
        if (!anim.clipManual || !(anim.clipSel && anim.clipSel.length > 1)) return;
        mode = 'block'; sel = anim.clipSel.slice();
      } else {
        const cell = t.closest('.aclip-lane.layer .aclip-cell'); if (!cell) return;
        if (anim.clipManual) return; // en selección manual, arrastrar celdas define el rango
        mode = 'frame'; frame = +cell.dataset.frame; sel = [frame];
        if (!(frame >= 0)) return;
      }
      const touch = e.pointerType === 'touch';
      const tracks = $('animClipTracks');
      clipReorder = {
        id: e.pointerId, mode, frame, sel, active: false, touch, scrolling: false,
        startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY,
        startScroll: tracks ? tracks.scrollLeft : 0, slot: frame >= 0 ? frame : 0, timer: 0
      };
      if (bracket) {
        try { e.preventDefault(); } catch (err) {}
      } else if (touch) {
        clipReorder.timer = setTimeout(() => {
          if (!clipReorder || clipReorder.active || clipReorder.scrolling) return;
          activateClipReorder();
        }, 380);
      }
    });
    window.addEventListener('pointermove', (e) => {
      const r = clipReorder; if (!r || e.pointerId !== r.id) return;
      r.lastX = e.clientX; r.lastY = e.clientY;
      if (!r.active) {
        const dx = e.clientX - r.startX, dy = e.clientY - r.startY;
        if (r.touch && r.timer && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          clearTimeout(r.timer); r.timer = 0; r.scrolling = true;
        }
        if (r.scrolling) {
          const tracks = $('animClipTracks'); if (tracks) tracks.scrollLeft = Math.max(0, r.startScroll - dx);
          try { e.preventDefault(); } catch (err) {}
          return;
        }
        if (r.mode === 'frame' && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.4) { cancelClipReorder(); return; }
        if (Math.abs(dx) > 5 && Math.abs(dx) >= Math.abs(dy)) activateClipReorder();
        if (!r.active) return;
      }
      const tracks = $('animClipTracks');
      if (tracks) {
        const tr = tracks.getBoundingClientRect();
        if (e.clientX < tr.left + 26) tracks.scrollLeft = Math.max(0, tracks.scrollLeft - 12);
        else if (e.clientX > tr.right - 26) tracks.scrollLeft = Math.min(Math.max(0, tracks.scrollWidth - tracks.clientWidth), tracks.scrollLeft + 12);
      }
      clipUpdateDragVisuals(e.clientX, e.clientY);
      try { e.preventDefault(); } catch (err) {}
    });
    const finishClipReorder = (e, cancelled) => {
      const r = clipReorder; if (!r) return;
      if (e && e.pointerId != null && e.pointerId !== r.id) return;
      if (r.timer) clearTimeout(r.timer);
      clipReorder = null;
      const wasActive = r.active;
      clipClearDragVisuals();
      if (!wasActive || cancelled) return;
      const slot = clipReorderSlotAt(e.clientX);
      const res = reorderClipFramesTo(r.sel, slot);
      clipReorderSuppress = true;
      setTimeout(() => { clipReorderSuppress = false; }, 180);
      if (res) {
        K.showToast(res.count === 1 ? `Fotograma movido a F${res.ins + 1}` : `${res.count} fotogramas movidos a F${res.ins + 1}–F${res.ins + res.count}`);
      }
    };
    window.addEventListener('pointerup', (e) => { if (clipReorder && e.pointerId === clipReorder.id) finishClipReorder(e, false); });
    window.addEventListener('pointercancel', (e) => { if (clipReorder && e.pointerId === clipReorder.id) finishClipReorder(e, true); });
    // Scroll sincronizado de la línea de tiempo (cabecera y barra de rango fijas)
    {
      const tracksEl = $('animClipTracks'), sideRowsEl = $('animClipSideRows');
      let scrollLock = false;
      tracksEl?.addEventListener('scroll', () => {
        if (scrollLock) return; scrollLock = true;
        try { syncClipTimelineScroll(); } finally { scrollLock = false; }
      }, { passive: true });
      sideRowsEl?.addEventListener('scroll', () => {
        if (scrollLock) return; scrollLock = true;
        try {
          const t = $('animClipTracks'); if (t && sideRowsEl) t.scrollTop = sideRowsEl.scrollTop;
          syncClipTimelineScroll();
        } finally { scrollLock = false; }
      }, { passive: true });
      [$('animClipRulerScroll'), $('animClipRangeScroll')].forEach((el) => el?.addEventListener('wheel', (e) => {
        const t = $('animClipTracks'); if (!t) return;
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!d) return;
        e.preventDefault(); t.scrollLeft += d; syncClipTimelineScroll();
      }, { passive: false }));
    }
    document.addEventListener('krea:layers', () => { if (anim.clipMode && anim.barVisible) setTimeout(renderClipUI, 20); });
    // Refrescar la miniatura de la columna actual cuando se pinta, deshace o rehace (krea:render)
    let clipThumbRefreshTimer = 0;
    document.addEventListener('krea:render', () => {
      animLiveRenderRev++;
      if (!anim.clipMode || !anim.barVisible || !anim.frames.length) return;
      clearTimeout(clipThumbRefreshTimer);
      clipThumbRefreshTimer = setTimeout(() => {
        if (!anim.clipMode || !anim.barVisible || !anim.frames.length) return;
        const panel = $('animClipPanel'); if (!panel) return;
        const cells = panel.querySelectorAll(`.aclip-lane.layer .aclip-cell[data-frame="${Math.max(0, Math.min(anim.frames.length - 1, anim.current))}"]`);
        if (cells.length) scheduleClipThumbs([...cells], false);
      }, 180);
    });
    document.addEventListener('click', (e) => {
      if (!barMenu || barMenu.classList.contains('hidden')) return;
      if (e.target.closest('#animBarMenu') || e.target.closest('#animBarMore') || e.target.closest('#animClipMore')) return;
      closeBarMenu();
    });
    // Hoja Animación (Configuración de animación)
    const setFps = (v) => {
      if (anim.videoMode) { K.showToast('En modo vídeo la tasa es fija de 60 fps'); renderAnimStrip(); return; }
      anim.fps = animInt(v, 1, 60, 12);
      persistAnimPrefs(); renderAnimStrip();
    };
    $('animFpsRange')?.addEventListener('input', (e) => { if (anim.videoMode) return; anim.fps = animInt(e.target.value, 1, 60, 12); persistAnimPrefs(); renderAnimStrip(); if (previewNeedsRunner()) { stopRunner(); startRunner(); } });
    $('animFpsMinus')?.addEventListener('click', () => setFps(anim.fps - 1));
    $('animFpsPlus')?.addEventListener('click', () => setFps(anim.fps + 1));
    $('animLoopSeg')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-loop]'); if (!b || b.disabled) return;
      if (anim.videoMode && b.dataset.loop === 'pingpong') { K.showToast('Ping-pong no está disponible en modo vídeo'); return; }
      anim.loopMode = b.dataset.loop;
      persistAnimPrefs(); updateAnimInfo();
    });
    // Piel de cebolla
    $('animOnionModeSeg')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-onion-mode]'); if (!b) return;
      anim.onionMode = b.dataset.onionMode; refreshOnionUI();
    });
    const stepOnion = (id, delta) => {
      if (id === 'leaves') { anim.onionLeaves = animInt(anim.onionLeaves + delta, 1, 5, 1); refreshOnionUI(); }
      else if (id === 'start') { anim.onionOpacityStart = Math.max(0.05, Math.min(1, (Math.round(anim.onionOpacityStart * 100) + delta * 5) / 100)); refreshOnionUI(); }
      else if (id === 'end') { anim.onionOpacityEnd = Math.max(0.05, Math.min(1, (Math.round(anim.onionOpacityEnd * 100) + delta * 5) / 100)); refreshOnionUI(); }
    };
    $('animOnionLeaves')?.addEventListener('input', (e) => { anim.onionLeaves = animInt(e.target.value, 1, 5, 1); refreshOnionUI(); });
    $('animOnionLeavesMinus')?.addEventListener('click', () => stepOnion('leaves', -1));
    $('animOnionLeavesPlus')?.addEventListener('click', () => stepOnion('leaves', 1));
    $('animOnionStart')?.addEventListener('input', (e) => { anim.onionOpacityStart = Math.max(0.05, Math.min(1, (+e.target.value || 50) / 100)); refreshOnionUI(); });
    $('animOnionStartMinus')?.addEventListener('click', () => stepOnion('start', -1));
    $('animOnionStartPlus')?.addEventListener('click', () => stepOnion('start', 1));
    $('animOnionEnd')?.addEventListener('input', (e) => { anim.onionOpacityEnd = Math.max(0.05, Math.min(1, (+e.target.value || 50) / 100)); refreshOnionUI(); });
    $('animOnionEndMinus')?.addEventListener('click', () => stepOnion('end', -1));
    $('animOnionEndPlus')?.addEventListener('click', () => stepOnion('end', 1));
    $('animOnionPrevColor')?.addEventListener('input', (e) => { anim.onionPrevColor = e.target.value; refreshOnionUI(); });
    $('animOnionNextColor')?.addEventListener('input', (e) => { anim.onionNextColor = e.target.value; refreshOnionUI(); });
    document.querySelectorAll('.anim-swatches[data-onion-color]').forEach((grp) => {
      grp.addEventListener('click', (e) => {
        const sw = e.target.closest('.anim-swatch'); if (!sw) return;
        if (grp.dataset.onionColor === 'prev') anim.onionPrevColor = sw.dataset.color;
        else anim.onionNextColor = sw.dataset.color;
        refreshOnionUI();
      });
    });
    // Añadir pista de audio → conversión a modo vídeo y selector de archivo
    $('videoModeConvertBtn')?.addEventListener('click', convertToVideoMode);
    $('animAudioFile')?.addEventListener('change', () => {
      const file = $('animAudioFile').files && $('animAudioFile').files[0];
      if (!file) { anim.audioImportTargetId = ''; return; }
      ensureAudioTracks();
      let target = anim.audioImportTargetId ? audioTrackById(anim.audioImportTargetId) : null;
      anim.audioImportTargetId = '';
      if (!target) {
        target = anim.audioTracks.find((t) => !t.blob) || null;
        if (!target) { if (anim.audioTracks.length < 4) target = addAudioTrack(); else target = activeAudioTrack(); }
      }
      setAudioTrackBlob(target, file, file.name || 'audio', { volume: 1, muted: false, offset: 0, mime: file.type });
      anim.audioActiveId = target.id;
      persistAnimPrefs();
      $('animAudioFile').value = '';
      try { K.markDirty && K.markDirty(); } catch (e) {}
      markProjectMedia('animation');
      updateAnimInfo();
      if (anim.clipMode) renderClipUI();
      refreshAudioPopover();
      K.showToast(`Audio importado en ${target.label}: ${String(file.name || 'sonido local').slice(0, 40)} (se guarda con el proyecto)`);
    });
    // Configuración del clip de dibujo
    // Popover de duración del clip
    $('cpDuration')?.addEventListener('input', (e) => setClipDurationMs(e.target.value));
    $('cpMinus')?.addEventListener('click', () => { const f = anim.frames[anim.current]; if (f) setClipDurationMs(frameDuration(f) - 1000 / Math.max(1, anim.fps)); });
    $('cpPlus')?.addEventListener('click', () => { const f = anim.frames[anim.current]; if (f) setClipDurationMs(frameDuration(f) + 1000 / Math.max(1, anim.fps)); });
    $('cpFrames')?.addEventListener('change', (e) => applyClipFrameCount(e.target.value));
    $('cpFramesMinus')?.addEventListener('click', () => { const fc = $('cpFrames'); if (fc) applyClipFrameCount((parseInt(fc.value, 10) || 1) - 1); });
    $('cpFramesPlus')?.addEventListener('click', () => { const fc = $('cpFrames'); if (fc) applyClipFrameCount((parseInt(fc.value, 10) || 1) + 1); });
    $('cpDup')?.addEventListener('click', () => { duplicateAnimFrame(); closeClipPopover(); });
    $('cpDel')?.addEventListener('click', () => { deleteAnimFrame(); closeClipPopover(); });
    document.addEventListener('pointerdown', (e) => { const pop = clipPopEl(); if (pop && !pop.classList.contains('hidden') && !e.target.closest('#clipPopover, #animBarFrames, #animFrames, #animBarMore')) closeClipPopover(); }, true);
    $('animBarFrames')?.addEventListener('scroll', closeClipPopover, true);
    window.addEventListener('resize', () => { if (clipPopEl() && !clipPopEl().classList.contains('hidden')) positionClipPopover(activeThumbEl()); });
    $('animationDialog')?.addEventListener('close', () => stopRunner());
    $('animResetBtn')?.addEventListener('click', () => {
      if (clipAudioRec.recording) stopClipAudioRecording(true);
      anim.clipSel = [0]; anim.clipManual = false; anim.clipClipboard = [];
      anim.fps = 12; anim.loopMode = 'loop'; anim.videoMode = false;
      anim.onion = false; anim.onionMode = 'both'; anim.onionLeaves = 1;
      anim.onionOpacityStart = 0.5; anim.onionOpacityEnd = 0.5;
      anim.onionPrevColor = '#ff0000'; anim.onionNextColor = '#00ff00';
      persistAnimPrefs(); renderAnimStrip(); updateAnimInfo();
      if (previewNeedsRunner()) { stopRunner(); startRunner(); }
      K.showToast('Configuración de animación restablecida');
    });
    $('clipDurationRange')?.addEventListener('input', (e) => setClipDurationMs(e.target.value));
    $('clipDurMinus')?.addEventListener('click', () => { const f = anim.frames[anim.current]; if (f) setClipDurationMs(frameDuration(f) - 1000 / Math.max(1, anim.fps)); });
    $('clipDurPlus')?.addEventListener('click', () => { const f = anim.frames[anim.current]; if (f) setClipDurationMs(frameDuration(f) + 1000 / Math.max(1, anim.fps)); });
    $('clipFrameCount')?.addEventListener('change', (e) => applyClipFrameCount(e.target.value));
    $('clipFramesApply')?.addEventListener('click', () => applyClipFrameCount($('clipFrameCount')?.value));
    $('clipFramesMinus')?.addEventListener('click', () => { const fc = $('clipFrameCount'); if (fc) applyClipFrameCount((parseInt(fc.value, 10) || 1) - 1); });
    $('clipFramesPlus')?.addEventListener('click', () => { const fc = $('clipFrameCount'); if (fc) applyClipFrameCount((parseInt(fc.value, 10) || 1) + 1); });
    $('clipDupBtn')?.addEventListener('click', () => { duplicateAnimFrame(); syncClipDialog(); });
    $('clipDelBtn')?.addEventListener('click', () => { deleteAnimFrame(); syncClipDialog(); });
    // Guardar vídeo (ventana simple, como ibis)
    $('animExportGoBtn')?.addEventListener('click', () => {
      const dlg = $('animExportDialog'); const opts = readExportOptions();
      if (dlg && dlg.open) dlg.close();
      setTimeout(() => {
        if (opts.format === 'gif') exportGif(opts);
        else if (opts.format === 'png') exportPngZip(opts);
        else if (opts.format === 'sprites-png' || opts.format === 'sprites-xml' || opts.format === 'sprites-pack') exportSprites(opts);
        else exportAnimation(opts);
      }, 60);
    });
    ['animExportFormat', 'animExportRes', 'animExportFps', 'animExportRepeat', 'animExportFrom', 'animExportTo', 'animExportAudio', 'animExportBatch', 'animExportCols'].forEach((id) => {
      const el = $(id); if (!el) return;
      el.addEventListener('input', updateExportSummary);
      el.addEventListener('change', updateExportSummary);
    });
    // Cierres por fondo
    ['animationDialog', 'animExportDialog', 'clipConfigDialog', 'videoModeDialog'].forEach((id) => {
      $(id)?.addEventListener('click', (e) => { const d = $(id); if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    });
    $('animationDialog')?.addEventListener('close', () => { stopAnimPlay(true); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const ap = $('animAudioPop'), pf = $('animClipFpsPop');
        if (ap && !ap.classList.contains('hidden')) closeAudioPopover();
        else if (pf && !pf.classList.contains('hidden')) closeClipFpsPop();
        else if (barMenu && !barMenu.classList.contains('hidden')) closeBarMenu();
        return;
      }
      if (!anim.barVisible || document.querySelector('dialog[open]')) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
      if (anim.clipMode && (e.ctrlKey || e.metaKey)) {
        const k = String(e.key || '').toLowerCase();
        if (k === 'c') { e.preventDefault(); copyClipSelection(); return; }
        if (k === 'x') { e.preventDefault(); cutClipSelection(); return; }
        if (k === 'v') { e.preventDefault(); pasteClipClipboard(); return; }
      }
      if (anim.clipMode && e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        const tgl = $('quickStripToggle');
        if (tgl) tgl.click(); else setClipSlidersCollapsed(!(K.el.workspace && K.el.workspace.classList.contains('sliders-collapsed')));
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === ',') { e.preventDefault(); stepAnimFrame(-1); }
      else if (e.key === 'ArrowRight' || e.key === '.') { e.preventDefault(); stepAnimFrame(1); }
      else if (e.key === ' ' && e.shiftKey) { e.preventDefault(); playAnim(); }
      else if ((e.altKey || e.ctrlKey) && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); $('animBarAdd')?.click(); }
    });
    document.addEventListener('krea:layers', (e) => {
      if (!anim.barVisible || animLayerSyncLock || !anim.frames.length) return;
      const kind = e.detail && e.detail.kind;
      if (kind === 'props') scheduleAnimPropsSync(); else syncAnimLayerStructure();
    });
    updateAnimInfo();
    window.KreaIO.drawOnion = drawOnion;
  }

  // =========================================================================
  // Menú Atrás y carga de respaldos
  // =========================================================================
  function bindBackMenu() {
    $('backMenuBtn')?.addEventListener('click', () => U.showPopup('backMenu'));
    $('bmGallery')?.addEventListener('click', async () => {
      U.closePopups();
      if (K.state.dirty && K.state.doc) await K.saveProject(true);
      K.showHome();
    });
    $('bmSaveProject')?.addEventListener('click', async () => { U.closePopups(); await K.saveProjectNow(); });
    $('bmPng')?.addEventListener('click', () => exportDirect('png-bg'));
    $('bmPngAlpha')?.addEventListener('click', () => exportDirect('png-alpha'));
    $('bmJpg')?.addEventListener('click', () => exportDirect('jpg'));
    $('bmPsd')?.addEventListener('click', () => exportDirect('psd'));
    $('bmCmyk')?.addEventListener('click', () => exportDirect('cmyk'));
    $('bmBackup')?.addEventListener('click', exportBackup);
    $('bmExportDialog')?.addEventListener('click', () => { U.closePopups(); K.openExportDialog(); });
    // Empaquetado de animación desde la flecha de la esquina inferior derecha
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('#bmAnimPngZip');
      if (!b) return;
      U.closePopups();
      const fmt = 'png';
      openAnimExportDialog(fmt);
    });
    $('bmStabilizer')?.addEventListener('click', () => { U.closePopups(); U.showPopup('stabilizerPanel'); });
    $('importBackupBtn')?.addEventListener('click', () => $('importBackupFile')?.click());
    $('importBackupFile')?.addEventListener('change', async () => {
      const f = $('importBackupFile').files && $('importBackupFile').files[0];
      $('importBackupFile').value = '';
      if (f) await importBackupFile(f);
    });
    if (K.el.galleryDialog) {
      const obs = new MutationObserver(() => { if (K.el.galleryDialog.open) { /* los controles inyectados ya están en HTML */ } });
    }
    // Compatibilidad: botón oculto de exportar
    $('exportBtn')?.addEventListener('click', () => K.openExportDialog());
  }

  // =========================================================================
  // Init
  // =========================================================================
  function init() {
    buildIOUI();
    bindCanvasConfig();
    bindSpeedpaint();
    bindFilters();
    bindSettings();
    bindAnimation();
    bindBackMenu();
    loadSettings();
    // Fondo multimedia (imagen/vídeo) del Modo clip: se pinta detrás de las capas
    if (K.hooks) {
      K.hooks.paintBackground = (ctx, doc, w, h) => { try { if (animBgIsActive()) animBgDrawRect(ctx, 0, 0, w, h, anim.current); } catch (e) {} };
      K.hooks.layerTransform = (layerId) => { try { if (!anim.frames.length) return null; return getLayerKeyframeTransform(layerId, Math.max(0, anim.current)); } catch (e) { return null; } };
      K.hooks.onStrokeFinished = (s) => { try { paintLayerStrokeOnFreeCanvas(s); } catch (e) {} };
      K.hooks.onCanvasBacking = () => { try { ensureFreeCanvas(); } catch (e) {} };
    }
    // Free Canvas: trazos que empiezan fuera del rectángulo del documento
    try { (K.el.workspace || document.getElementById('workspace'))?.addEventListener('pointerdown', onFreeDrawDown, true); } catch (e) {}
    // Si llega un segundo dedo (pellizco fuera del lienzo), cancelar el trazo libre en curso
    document.addEventListener('krea:cancelFreeDraw', () => {
      if (!freeDraw) return;
      window.removeEventListener('pointermove', onFreeDrawMove, true);
      window.removeEventListener('pointerup', onFreeDrawUp, true);
      window.removeEventListener('pointercancel', onFreeDrawUp, true);
      try { restoreFreeCanvasSnapshot(freeDraw.before); } catch (e) {}
      freeDraw = null;
    });
    U.applyViewSettings();
    setTimeout(() => { U.syncColorControls(); captureSpeedFrame(true); }, 1500);
  }

  // -------------------------------------------------------------------------
  // Capas de filtro en vivo: reutilizan los 65 filtros locales como ajustes no
  // destructivos (se aplican al resultado acumulado inferior en cada repintado).
  // Se excluye «Ruido» por ser aleatorio (parpadearía en cada repintado).
  // -------------------------------------------------------------------------
  const LIVE_FILTER_EXCLUDE = new Set(['noise']);
  function liveFilterDefs() {
    return FILTER_DEFS.filter((d) => !LIVE_FILTER_EXCLUDE.has(d.id)).map((d) => ({
      id: d.id, name: d.name, group: d.group || 'Otros', desc: d.desc || '',
      params: (d.params || []).map((p) => ({
        k: p.k, label: p.label || p.k, type: p.type || 'range',
        min: p.min, max: p.max, step: p.step || 1, val: p.val,
        options: p.options || null, checkLabel: p.checkLabel || ''
      }))
    }));
  }
  function normalizeLiveAdjust(adj) {
    const kind = (adj && adj.kind) || 'brightness';
    const oldV = adj && adj.value != null ? Number(adj.value) : undefined;
    let id = kind;
    let src = (adj && adj.params && typeof adj.params === 'object') ? adj.params : null;
    if (!src) {
      if (kind === 'brightness') src = { v: isFinite(oldV) ? oldV : 20 };
      else if (kind === 'contrast') src = { v: isFinite(oldV) ? oldV : 25 };
      else if (kind === 'saturation') { id = 'hsl'; src = { h: 0, s: isFinite(oldV) ? oldV : 20, l: 0 }; }
      else if (kind === 'hue') { id = 'hsl'; src = { h: isFinite(oldV) ? oldV : 30, s: 0, l: 0 }; }
      else if (kind === 'grayscale' || kind === 'invert' || kind === 'sepia') src = {};
      else if (kind === 'posterize') src = { n: isFinite(oldV) ? oldV : 5 };
      else if (kind === 'blur') src = { r: isFinite(oldV) ? oldV : 4 };
      else src = {};
    }
    if (id === 'saturation' || id === 'hue') id = 'hsl';
    let def = FILTER_DEFS.find((d) => d.id === id && !LIVE_FILTER_EXCLUDE.has(d.id));
    if (!def) { id = 'brightness'; def = FILTER_DEFS.find((d) => d.id === 'brightness'); src = src || { v: 20 }; }
    const params = {};
    (def.params || []).forEach((p) => {
      let v = src[p.k];
      if (v == null) v = p.val;
      if (p.type === 'check') v = !!v;
      else if (p.type === 'select' || p.type === 'color') { /* conservar */ }
      else if (typeof v === 'string' && p.type !== 'color') v = +v;
      params[p.k] = v;
    });
    return { id, params };
  }
  // Aplica un ajuste (nuevo {kind,params} o legado {kind,value}) sobre un canvas.
  // Devuelve true si pudo aplicarlo; false deja que app.js use su respaldo local.
  function applyLiveAdjust(canvas, adj) {
    try {
      const norm = normalizeLiveAdjust(adj);
      const def = FILTER_DEFS.find((d) => d.id === norm.id && !LIVE_FILTER_EXCLUDE.has(d.id));
      if (!def || typeof def.apply !== 'function' || !canvas) return false;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      const proxy = { canvas, ctx, id: 'adjust-live', type: 'raster' };
      def.apply(proxy, norm.params);
      return true;
    } catch (err) { try { console.warn('Ajuste en vivo:', err); } catch (e) {} return false; }
  }

  window.KreaIO = Object.assign(window.KreaIO || {}, {
    drawOnion,
    openCanvasDialog, openFilters, openSpeedpaint, openAnimation, toggleAnimBar, startAnimationProject, openAnimExportDialog, openSettings, exportDirect, exportBackup, buildBackupBlob: buildBackup, buildBackupBlobForRecord: buildBackupForRecord, importBackupFile,
    captureSpeedFrame, buildPsdBytes, serializeAnimation, restoreAnimation, resetAnimation,
    animHistoryPush, animHistoryState, animUndo, animRedo, importPhotosAsFrames,
    openAnimBgPicker, receiveNativeBackgroundMedia, setAnimBgMedia, getAnimBgMedia: () => anim.bgMedia,
    openBgTrimPop, setAnimBgTrim, getAnimBgTrim: () => Object.assign({}, ensureAnimBgTrim()),
    openKeyframePop, setLayerKeyframe, deleteLayerKeyframe, getLayerKeyframeTransform,
    hasActiveKeyframes, refreshAnimKeyframeViews,
    setFreeCanvas, getFreeCanvasDataURL, loadFreeCanvasData, ensureFreeCanvas,
    getLiveFilterDefs: liveFilterDefs, normalizeLiveAdjust, applyLiveAdjust
  });

  document.addEventListener('krea:bg', () => {
    try {
      if (!anim.barVisible) return;
      const doc = K.state && K.state.doc;
      if (doc) {
        const bg = doc.background;
        anim.bgHidden = !bg;
        if (bg) anim.bgPrev = typeof bg === 'string' ? bg : '#ffffff';
        (anim.frames || []).forEach((f) => { if (f) f.background = bg; });
        if (anim.frames && anim.frames[anim.current]) anim.frames[anim.current].background = bg;
      }
      const bars = document.querySelectorAll('#animClipPanel .aclip-bg-bar');
      if (bars.length) {
        const bgc = (!anim.bgHidden && typeof doc.background === 'string' && /^(#|rgb)/.test(doc.background)) ? doc.background : (anim.bgHidden ? 'transparent' : '#ffffff');
        bars.forEach((b) => { b.style.setProperty('--bg', bgc); b.classList.toggle('off', !!anim.bgHidden); });
      }
      renderClipUI(); syncClipRangeUI(); updateAnimInfo();
      try { K.renderComposite && K.renderComposite(); } catch (e) {}
    } catch (e) {}
  });

  init();
})();
