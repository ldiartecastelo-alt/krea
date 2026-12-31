(() => {
  'use strict';
  // Changelog / bienvenida de la Alpha (ventana blanca con letras azules)
  const VERSION = '0.4.55-alpha';
  const DAYS_FIRST = 3;   // 26 dic (creación) -> 29 dic (primera versión 0.1.1-alpha)
  const DAYS_TOTAL = 5;   // 26 dic (creación) -> 30 dic (Alfa-estable 0.4.19-alpha)
  const DAYS = DAYS_TOTAL;
  const MILESTONES = 'Creada el 26 dic 2026 · Primera versión: 0.1.1-alpha (29 dic 2026, 3 días) · Última Alfa-estable: 0.4.55-alpha (30 dic 2026, 5 días invertidos)';
  const KEY = 'krea:changelogSeen';
  const ITEMS = [
    ['Nuevo logo principal en el menú de inicio', 'El logo del menú de inicio se reemplazó por la versión de la K segmentada arcoíris con contorno blanco y la tipografía «rea» geométrica extra-gruesa (contornos Poppins ExtraBold). El inicio es idéntico en PC, tableta, Android e iOS: mismo logo proporcional, versión, círculos y jerarquía visual.'],
    ['Carga estilo ibisPaint, mini slider de zoom y sliders flotantes', 'La pantalla de carga usa la tarjeta cuadrada oscura de ibisPaint con anillo giratorio y barra de progreso azul. En tableta y PC se añadió un mini slider de zoom (20 %–3200 %) a la derecha de grosor y opacidad, sincronizado con pellizco, rueda y teclas +/−; en teléfono permanece oculto. Los tres sliders (tamaño, opacidad y zoom) tienen pista fija y solo se mueve el pulgar circular, sin relleno azul ni recuadro diagonal; la opacidad conserva el damero y la tira rápida es transparente, sin fondo gris.'],
    ['Lienzo rápido y regresar seguro en Android', 'El botón Atrás del celular ya no sale de la app ni del proyecto: dentro del lienzo o modo dibujar permanece en el proyecto aunque se pulse repetidamente. El movimiento, zoom y rotación con dos dedos del lienzo son inmediatos (seguimiento 1:1 y transformación GPU directa), y el selector de color en Android se sitúa unos milímetros más abajo.'],
    ['Modo Pixel Art completo', 'Nuevo modo estático y Animación de Sprites con estética Aseprite/LibreSprite + ibisPaint: pincel pixel único, paleta indexada, selector SV/tono/RGB, capas, rail de herramientas, cuadrícula 1 px, pixel-perfect, simetría, PNG 1×/2×/4×/8×, GIF y hoja de sprites.'],
    ['Layouts por plataforma', 'Interfaces adaptadas a PC, tableta y teléfono en vertical y horizontal, en modo normal y animación, con línea de tiempo pixelada, papel cebolla y fotogramas numerados.'],
    ['Personalización de pincel', 'Menú estilo ibisPaint con 7 pestañas e iconos, deslizadores −/+, curvas grandes editables de presión, velocidad e inclinación, vista previa con damero y editor completo actualizado.'],
    ['Favoritos y carpetas', 'Estrella para todos los pinceles, carpetas con contadores, mover pincel por pulsación larga a carpeta existente y crear carpeta pidiendo el nombre al instante.'],
    ['Importación QR directa', 'Lectura de QR de ibisPaint sin paso de confirmación, aviso con el nombre del pincel, soporte de varias imágenes/QR y corrección de opacidad, espaciado, punta, ángulo y curvas IPBZ.'],
    ['Nuevo lienzo', 'Presets de resolución SD/HD/FHD/UHD con desplegable flotante, Tamaño personalizado con vista previa de proporción, filas Carpeta/Importar foto y tarjetas de modo Pixel Art/Animación.'],
    ['Inicio y navegación', 'Menú de inicio al reabrir con Mi galería, Continuar, Nuevo lienzo y proyectos recientes; grosor mínimo de 0.3 px; gestos táctiles unificados dentro y fuera del lienzo; menús usables en modo toggle.'],
    ['Galería y vectorial', 'Galería con orden, contadores por carpeta y selección múltiple en lote; capas vectoriales con nodos y manejadores Bézier; exportación PNG/JPEG/PSD con perfil ICC sRGB incrustado.'],
    ['Interfaz y rendimiento', 'Sin fondos negros transparentes, sin mascotas, iconos pixel-art propios, detección de tableta gráfica/lápiz/WebHID, botones sin retardo táctil y renders memorizados para mayor fluidez.'],
    ['Correcciones varias', 'Mini menú de pulsación larga blanco, curvas de pincel corregidas, resolución y diálogos ajustados a la referencia, y optimización general de la Alpha.']
  ];
  const CSS = `
  dialog#changelogDialog.changelog-dialog { width: min(480px, calc(100vw - 24px)); max-height: 88dvh; padding: 0; border: 0; border-radius: 8px; background: #ffffff !important; color: #1f2933 !important; box-shadow: 0 14px 40px rgba(0,0,0,.35); overflow: hidden; }
  dialog#changelogDialog::backdrop { background: transparent !important; }
  #changelogDialog .cl-wrap { display: flex; flex-direction: column; max-height: 88dvh; background: #ffffff; color: #1f2933; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  #changelogDialog .cl-head { flex: 0 0 auto; padding: 18px 22px 10px; text-align: left; background: #ffffff; border-bottom: 1px solid #e3e3e3; }
  #changelogDialog .cl-badge { display: block; margin: 0 0 4px; padding: 0; background: transparent; color: #2196f3; font-size: 12px; font-weight: 600; letter-spacing: .01em; text-transform: none; }
  #changelogDialog .cl-title { margin: 0 0 6px; font-size: 23px; font-weight: 700; color: #2196f3; line-height: 1.25; }
  #changelogDialog .cl-sub { margin: 0; font-size: 13px; color: #3d4650; font-weight: 400; line-height: 1.4; }
  #changelogDialog .cl-milestones { margin: 7px 0 0; font-size: 12px; color: #4b5563; line-height: 1.45; background: transparent; border: 0; border-left: 3px solid #2196f3; border-radius: 0; padding: 2px 0 2px 9px; font-weight: 400; }
  #changelogDialog .cl-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 4px 22px 10px; display: flex; flex-direction: column; gap: 0; scrollbar-width: thin; }
  #changelogDialog .cl-item { padding: 11px 0; border-radius: 0; background: transparent; border: 0; border-bottom: 1px solid #e8e8e8; }
  #changelogDialog .cl-item:last-child { border-bottom: 0; }
  #changelogDialog .cl-item h3 { margin: 0 0 3px; font-size: 14px; font-weight: 600; color: #2196f3; display: flex; align-items: center; gap: 7px; }
  #changelogDialog .cl-item h3::before { content: '✓'; display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; border-radius: 50%; background: #2196f3; color: #fff; font-size: 11px; font-weight: 700; flex: 0 0 auto; }
  #changelogDialog .cl-item p { margin: 0; font-size: 13px; line-height: 1.45; color: #374151; }
  #changelogDialog .cl-foot { flex: 0 0 auto; display: flex; gap: 0; padding: 0; border-top: 1px solid #d8d8d8; background: #ffffff; }
  #changelogDialog .cl-foot button { flex: 1 1 0; min-height: 52px; border-radius: 0; border: 0; border-right: 1px solid #d8d8d8; background: #ffffff; color: #111827; font: inherit; font-size: 16px; font-weight: 500; cursor: pointer; touch-action: manipulation; }
  #changelogDialog .cl-foot button:last-child { border-right: 0; }
  #changelogDialog .cl-foot button:hover { background: #f3f6fa; }
  #changelogDialog .cl-foot button:active { background: #e6eef8; }
  #changelogDialog #clCloseBtn, #changelogDialog #clUseBtn { background: #ffffff; color: #111827; border: 0; border-right: 1px solid #d8d8d8; }
  #changelogDialog #clUseBtn { border-right: 0; }
  @media (max-width: 480px) { #changelogDialog .cl-title { font-size: 20px; } #changelogDialog .cl-head { padding: 15px 16px 9px; } #changelogDialog .cl-body { padding: 2px 16px 8px; } #changelogDialog .cl-foot button { min-height: 50px; font-size: 15px; } }
  `;
  function ensureStyle() {
    if (document.getElementById('changelogStyle')) return;
    const st = document.createElement('style'); st.id = 'changelogStyle'; st.textContent = CSS; document.head.appendChild(st);
  }
  function ensureDialog() {
    ensureStyle();
    if (document.getElementById('changelogDialog')) return document.getElementById('changelogDialog');
    const dlg = document.createElement('dialog'); dlg.id = 'changelogDialog'; dlg.className = 'changelog-dialog'; dlg.setAttribute('aria-label', 'Novedades de la Alpha');
    dlg.innerHTML = `<div class="cl-wrap">
      <div class="cl-head">
        <span class="cl-badge">Alpha ${VERSION}</span>
        <h2 class="cl-title">¡Bienvenido a la Alpha de Krea ${VERSION}!</h2>
        <p class="cl-sub">${DAYS_FIRST} días hasta la primera versión · ${DAYS_TOTAL} días invertidos hasta la última Alfa-estable</p>
        <p class="cl-milestones">${MILESTONES}</p>
      </div>
      <div class="cl-body" tabindex="0">${ITEMS.map(([t, d]) => `<div class="cl-item"><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
      <div class="cl-foot"><button type="button" id="clCloseBtn">Cerrar</button><button type="button" id="clUseBtn">Usar Krea</button></div>
    </div>`;
    document.body.appendChild(dlg);
    const seen = () => { try { localStorage.setItem(KEY, VERSION); } catch (e) {} };
    dlg.querySelector('#clCloseBtn').addEventListener('click', () => { seen(); try { dlg.close(); } catch (e) {} });
    dlg.querySelector('#clUseBtn').addEventListener('click', () => { seen(); try { dlg.close(); } catch (e) {} try { if (window.Krea && Krea.showHome) Krea.showHome(); } catch (e) {} });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); seen(); try { dlg.close(); } catch (e) {} });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) { seen(); try { dlg.close(); } catch (e) {} } });
    return dlg;
  }
  function open() {
    const dlg = ensureDialog(); if (!dlg) return;
    try { if (!dlg.open) dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
  }
  function addBackMenuEntry() {
    const bm = document.getElementById('backMenu'); if (!bm || document.getElementById('bmChangelog')) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'bmChangelog'; b.className = 'back-item';
    b.innerHTML = '<span>Novedades de esta Alpha</span>';
    b.addEventListener('click', () => { try { window.KreaUI && KreaUI.closePopups && KreaUI.closePopups(); } catch (e) {} open(); });
    bm.appendChild(b);
  }
  function init() {
    try { addBackMenuEntry(); } catch (e) {}
    let seen = null; try { seen = localStorage.getItem(KEY); } catch (e) {}
    if (seen !== VERSION) setTimeout(open, 550);
    setTimeout(addBackMenuEntry, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else setTimeout(init, 0);
  window.KreaChangelog = { version: VERSION, days: DAYS, open, items: ITEMS };
})();
