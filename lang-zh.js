/* Krea · Traducción al chino tradicional (Taiwán / Hong Kong-Cantonés).
 * Se activa únicamente cuando <html lang="zh-TW"> o <html lang="zh-HK">.
 * No modifica la versión en español. */
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || '').toLowerCase();
  var IS_HK = LANG === 'zh-hk' || LANG === 'zh-hant-hk' || LANG.indexOf('yue') >= 0;
  var IS_ZH = LANG.indexOf('zh') === 0;
  if (!IS_ZH) return;

  // Traducciones base en chino tradicional (mandarín de Taiwán).
  // Las variantes de Hong Kong / cantonés se ajustan al final con HK_REPL.
  var W = {
    'Krea · 100% local · sin cuentas ni membresía': 'Krea · 100% 本機 · 免帳號、免會員',
    'Estudio de dibujo local': '本機繪圖工作室',
    'Página principal de Sitios': '網站首頁',
    'Nueva versión de Krea disponible': 'Krea 有新版本可用',
    'Recargar': '重新載入',
    'Krea sin conexión': 'Krea 離線',
    'Abre Krea al menos una vez con conexión para guardar la app y usarla offline.': '請至少連線開啟 Krea 一次，以儲存應用程式並離線使用。',
    'Aceptar': '確定', 'Aceptar y continuar': '接受並繼續', 'Cancelar': '取消', 'Cerrar': '關閉',
    'Cerrar sesión': '登出', 'Cerrar todo': '全部關閉', 'Abrir': '開啟', 'Guardar': '儲存',
    'Guardar cambios': '儲存變更', 'Guardar imagen': '儲存圖片', 'Guardar como': '另存為',
    'Guardar como PNG Transparente': '儲存為透明 PNG', 'Guardar proyecto': '儲存專案',
    'Guardado': '已儲存', 'Guardada': '已儲存', 'Guardado.': '已儲存。', 'Eliminar': '刪除',
    'Eliminar todo': '全部刪除', 'Eliminado': '已刪除', 'Borrar': '清除', 'Limpiar': '清除',
    'Añadir': '新增', 'Agregar': '新增', 'Añadir capa': '新增圖層', 'Agregar capa': '新增圖層',
    'Añadir carpeta': '新增資料夾', 'Añadir página': '新增頁面', 'Añadir audio': '新增音訊',
    'Añadir pista de audio': '新增音軌', 'Añadir fotograma': '新增影格',
    'Añadir fotograma en blanco': '新增空白影格', 'Añadir capa 3D': '新增 3D 圖層',
    'Añadir capa vectorial': '新增向量圖層', 'Añadir capa de ajuste': '新增調整圖層',
    'Agregar capa de ajuste': '新增調整圖層', 'Añade una Capa desde la Carpeta': '從資料夾新增圖層',
    'Añadir pincel': '新增筆刷', 'Añadir color': '新增顏色', 'Añadir a la paleta': '新增至調色盤',
    'Quitar': '移除', 'Quitar audio': '移除音訊', 'Quitar selección': '取消選取',
    'Quitar fondo': '移除背景', 'Quitar capa': '移除圖層', 'Editar': '編輯',
    'Editar capa': '編輯圖層', 'Editar capa 3D': '編輯 3D 圖層', 'Editar texto': '編輯文字',
    'Renombrar': '重新命名', 'Renombrar capa': '重新命名圖層', 'Duplicar': '複製',
    'Duplicar capa': '複製圖層', 'Clonar capa': '複製圖層', 'Duplicar fotograma': '複製影格',
    'Duplicar sección de fotogramas…': '複製影格區段…', 'Copiar': '複製', 'Copiado': '已複製',
    'Pegar': '貼上', 'Pegado': '已貼上', 'Cortar': '剪下', 'Cortar fotogramas': '剪下影格',
    'Copiar capa': '複製圖層', 'Pegar capa': '貼上圖層', 'Copiar fotogramas': '複製影格',
    'Pegar fotogramas': '貼上影格', 'Restablecer': '重設', 'Restablecer todo': '全部重設',
    'Restablecer recorte': '重設裁切', 'Restablecer zoom': '重設縮放',
    'Aplicar': '套用', 'Aplicar cambios': '套用變更', 'Confirmar': '確認', 'Volver': '返回',
    'Atrás': '返回', 'Siguiente': '下一步', 'Anterior': '上一步', 'Hecho': '完成', 'Listo': '完成',
    'Sí': '是', 'No': '否', 'OK': '確定', 'Cancelar todo': '全部取消',
    'Buscar': '搜尋', 'Filtrar': '篩選', 'Filtro': '篩選', 'Todos': '全部', 'Todas': '全部',
    'Ninguno': '無', 'Ninguna': '無', 'Nada': '無', 'Red': '網路', 'Más': '更多', 'Menos': '更少',
    'Opciones': '選項', 'Ajustes': '設定', 'Configuración': '設定', 'Configuración de animación': '動畫設定',
    'Configuración del fotograma': '影格設定', 'Configuración de publicación': '發布設定',
    'Preferencias': '偏好設定', 'General': '一般', 'Interfaz': '介面', 'Gesto': '手勢',
    'Idioma': '語言', 'Tema': '主題', 'Oscuro': '深色', 'Claro': '淺色', 'Sistema': '系統',
    'Atajos': '快捷鍵', 'Acerca de': '關於', 'Versión': '版本', 'Ayuda': '說明', 'Información': '資訊',
    'Mi galería': '我的畫廊', 'Galería': '畫廊', 'Inicio': '首頁', 'Nuevo': '新增',
    'Nuevo lienzo': '新畫布', 'Crear lienzo': '建立畫布', 'Crear': '建立', 'Mis proyectos': '我的專案',
    'Proyectos recientes': '最近的專案', 'Proyecto': '專案', 'Proyectos': '專案',
    'Aún no hay proyectos': '尚無專案', 'Sin título': '無標題', 'Sin título · Sin carpeta': '無標題 · 無資料夾',
    'Sin carpeta': '無資料夾', 'Todas las carpetas': '所有資料夾', 'Nueva carpeta': '新資料夾',
    'Carpeta': '資料夾', 'Carpetas': '資料夾', 'Nombre del proyecto': '專案名稱',
    'Nombre y carpeta': '名稱與資料夾', 'Nombre del archivo': '檔案名稱', 'Nombre': '名稱',
    'Nombre de la nueva paleta:': '新調色盤名稱：', 'Nombre del pincel': '筆刷名稱',
    'Ranking': '排行榜', 'Noticias': '最新消息', 'Obras eliminadas recientemente': '最近刪除的作品',
    'Cambiar carpeta de almacenamiento interno': '變更內部儲存資料夾', 'Mostrar ruta de importación': '顯示匯入路徑',
    'Importar': '匯入', 'Importar foto': '匯入照片', 'Importar foto desde la galería': '從畫廊匯入照片',
    'Importar imagen': '匯入圖片', 'Importar imagen como capa': '將圖片匯入為圖層', 'Importar .ipv': '匯入 .ipv',
    'Importar audio local': '匯入本機音訊', 'Importar respaldo': '匯入備份', 'Importar proyecto': '匯入專案',
    'Exportar': '匯出', 'Exportar imagen': '匯出圖片', 'Exportar capa': '匯出圖層',
    'Exportar animación': '匯出動畫', 'Exportar vídeo': '匯出影片', 'Exportar proyecto': '匯出專案',
    'Exportar como': '匯出為', 'Compartir': '分享', 'Descargar': '下載', 'Subir': '上傳',
    'Seleccionar': '選取', 'Seleccionar todo': '全選', 'Selección': '選取範圍', 'Selección inteligente': '智慧選取',
    'Sel. Manual': '手動選取', 'Selección manual de fotogramas': '手動選取影格',
    'Invertir selección': '反轉選取範圍', 'Invertir la selección': '反轉選取範圍',
    'Invertir color': '反轉顏色', 'Invertir color de la capa': '反轉圖層顏色', 'Invertir': '反轉',
    'La selección está vacía': '選取範圍是空的', 'Crea una selección para recortar': '建立選取範圍以裁切',
    'Añadir a selección': '新增至選取範圍', 'Quitar de selección': '從選取範圍移除',
    'Modo selección': '選取模式', 'Nueva selección': '新選取範圍', 'Despejar selección': '清除選取範圍',
    'Sin selección': '未選取', 'Rectangular': '矩形', 'Elíptica': '橢圓', 'Libre': '自由',
    'Dibujar fuera del lienzo (Free Canvas)': '在畫布外繪圖（Free Canvas）', 'Free canvas': '自由畫布',
    'Free Canvas': '自由畫布', 'Máximo 2048 px por lado. Los proyectos se guardan solo en este navegador.': '每邊最多 2048 px。專案只會儲存在此瀏覽器中。',
    'Crea tu primer lienzo y empieza a dibujar. Todo quedará guardado en tu galería local.': '建立你的第一個畫布並開始繪圖吧。所有內容都會儲存在你的本機畫廊。',
    'Elige un color de la paleta o toca el recuadro para abrir el selector de color.': '從調色盤選擇顏色，或輕觸色塊開啟選色器。',
    'El fondo queda fijo detrás de las capas en cada fotograma del tramo elegido.': '在選定區段的每個影格中，背景會固定於圖層後方。',
    'Arrastra sobre el lienzo para rodear un área; se cierra al soltar.': '在畫布上拖曳圈選區域，放開後即閉合。',
    'Se exportará a la resolución completa del lienzo: 1024 × 1024 px.': '將以畫布完整解析度匯出：1024 × 1024 px。',
    'Toca sobre el lienzo para tomar su color como color principal.': '輕觸畫布以吸取顏色作為主色。',
    'Galería local guardada en IndexedDB dentro de este navegador.': '本機畫廊儲存在此瀏覽器的 IndexedDB 中。',
    'Toca el lienzo para rellenar un área con el color actual.': '輕觸畫布以目前顏色填滿區域。',
    'Arrastra para seleccionar un marco rectangular.': '拖曳以選取矩形框。',
    'Toca un color para seleccionar áreas similares.': '輕觸顏色以選取相似區域。',
    'Cuando creas un patrón de pincel original, la imagen, nombre, título de la obra y fecha de creación de la obra de patrón de pincel se guardan en este dispositivo. No incluyas en ellos ningún contenido inapropiado ni información personal. En Krea nada se sube a Internet ni se muestra a otros usuarios.': '當你建立原創筆刷圖案時，圖片、名稱、作品標題與創作日期會儲存在此裝置。請勿包含不當內容或個人資訊。在 Krea 中，任何內容都不會上傳到網際網路或顯示給其他使用者。',
    'Pincel personalizado añadido.': '已新增自訂筆刷。', '¿Quieres eliminar este pincel personalizado?': '要刪除這個自訂筆刷嗎？',
    'Pincel personalizado': '自訂筆刷', 'Pincel': '筆刷', 'Pinceles': '筆刷', 'Pincel seco': '乾筆',
    'Lápiz de color': '色鉛筆', 'Lápiz (Difuminado)': '鉛筆（柔邊）', 'Aerógrafo': '噴槍',
    'Óleo': '油畫', 'Caligrafía': '書法', 'Cómic': '漫畫', 'Neón': '霓虹', 'Trama de líneas': '線條網點',
    'Patrón': '圖案', 'Patrón de pincel': '筆刷圖案', 'Crear pincel con patrón original': '建立原創圖案筆刷',
    'Bote de pintura': '油漆桶', 'Relleno': '填色', 'Rellenar': '填滿', 'Rellenar área': '填滿區域',
    'Solo zona contigua': '僅連續區域', 'Tolerancia': '容差', 'Suavizar bordes': '平滑邊緣',
    'Varita mágica': '魔法棒', 'Lazo': '套索', 'Pluma especial': '特殊筆', 'Texto': '文字',
    'Vector': '向量', 'Animación': '動畫', 'Lienzo': '畫布', 'Cuentagotas': '滴管', 'Gota': '滴管',
    'Regla': '尺規', 'Forma': '形狀', 'Herramienta': '工具', 'Herramienta de forma': '形狀工具',
    'Herramientas': '工具', 'Estabilizador': '穩定器', 'Difuminar': '模糊', 'Desenfoque': '模糊',
    'Desenfocar': '模糊', 'Desenfoque de movimiento': '動態模糊', 'Desenfoque radial': '放射模糊',
    'Desenfoque de giro': '旋轉模糊', 'Filtros': '濾鏡', 'Filtro': '濾鏡', 'Filtros (FX) de la capa': '圖層濾鏡（FX）',
    'Materiales': '素材', 'Material': '素材', 'Pinceles': '筆刷', 'Capas': '圖層', 'Capa': '圖層',
    'Capa activa': '使用中圖層', 'Capa actual': '目前圖層', 'Nueva capa': '新圖層',
    'Nueva capa rasterizada': '新點陣圖層', 'Nueva capa vectorial': '新向量圖層',
    'Capa rasterizada': '點陣圖層', 'Capa vectorial': '向量圖層', 'Capa de ajuste': '調整圖層',
    'Capa 3D': '3D 圖層', 'Capa o máscara de recorte': '剪裁圖層或遮色片', 'Capa o máscara de recorte (clipping)': '剪裁圖層或遮色片（clipping）',
    'Capas sincronizadas': '同步圖層', 'Capas sincronizadas entre todos los fotogramas (estilo FlipaClip)': '所有影格同步圖層（FlipaClip 風格）',
    'Bloquear capa': '鎖定圖層', 'La capa está bloqueada': '圖層已鎖定', 'La capa ya es raster': '圖層已是點陣圖層',
    'La capa activa está oculta.': '使用中的圖層已隱藏。', 'La capa activa está oculta': '使用中的圖層已隱藏',
    'Rasterizar capa': '點陣化圖層', 'Rasterizar': '點陣化', 'Combinar hacia abajo': '向下合併',
    'Combinar': '合併', 'Acoplar': '合併', 'Fusionar capa': '合併圖層', 'Modo de fusión': '混合模式',
    'Opacidad': '不透明度', 'Grosor': '粗細', 'Tamaño': '尺寸', 'Color': '顏色', 'Colores': '顏色',
    'Saturación': '飽和度', 'Luminosidad': '亮度', 'Tono': '色相', 'Brillo': '亮度', 'Contraste': '對比',
    'Inclinación': '傾斜', 'Presión': '壓力', 'Velocidad': '速度', 'Flujo': '流量', 'Textura': '紋理',
    'Trazo': '筆觸', 'Básica': '基本', 'Escala de grises': '灰階', 'Blanco a transparente (Escala de grises)': '白色轉透明（灰階）',
    'Blanco a transparente (Color)': '白色轉透明（彩色）', 'Sobreexponer color': '加亮顏色', 'Subexponer color': '加深顏色',
    'Multiplicar': '正片疊底', 'Añadir / aclarar': '新增／變亮', 'Normal': '正常', 'Trama': '網點',
    'Aclarar': '變亮', 'Oscurecer': '變暗', 'Sobreexponer': '加亮', 'Subexponer': '加深',
    'Composición visible': '可見合成', 'Composición': '合成', 'Imagen': '圖片', 'Imágenes': '圖片',
    'Fondo': '背景', 'Fondo transparente': '透明背景', 'Fondo transparente (cuadrícula oscura)': '透明背景（深色棋盤格）',
    'Fondo transparente (cuadrícula clara)': '透明背景（淺色棋盤格）', 'Fondo transparente oscuro': '深色透明背景',
    'Color del fondo del lienzo': '畫布背景色', 'Fondo del lienzo': '畫布背景', 'Fondo actual (fijo) y color nuevo (vivo)': '目前背景（固定）與新顏色（即時）',
    'Fijar el fondo (bloquear cambios del fondo)': '固定背景（鎖定背景變更）',
    'Transparente': '透明', 'Blanco': '白色', 'Negro': '黑色', 'Gris': '灰色', 'Rojo': '紅色',
    'Verde': '綠色', 'Azul': '藍色', 'Amarillo': '黃色', 'Naranja': '橘色', 'Morado': '紫色', 'Rosa': '粉紅色',
    'Color principal': '主色', 'Color secundario': '副色', 'Color actual': '目前顏色', 'Nuevo color': '新顏色',
    'Paleta': '調色盤', 'Nueva paleta': '新調色盤', 'Eliminar paleta': '刪除調色盤', 'Paleta de colores': '調色盤',
    'Color añadido a la paleta': '已將顏色加入調色盤', 'Debe quedar al menos una paleta': '必須至少保留一個調色盤',
    'Rueda de color': '色輪', 'Selector de color': '選色器', 'Código hexadecimal': '十六進位色碼',
    'Tono / Saturación / Luminosidad': '色相／飽和度／亮度', 'Modo del selector de color': '選色器模式',
    'Tema de color': '色彩主題', 'Color de la regla': '尺規顏色', 'Color del texto': '文字顏色',
    'Ajustar color': '調整顏色', 'Ajuste de color': '色彩調整', 'Filtro de color': '色彩濾鏡',
    'Vista': '檢視', 'Vista previa': '預覽', 'Zoom': '縮放', 'Restablecer zoom': '重設縮放', 'Ajustar a pantalla': '符合螢幕',
    'Acercar': '放大', 'Alejar': '縮小', 'Desplazar': '平移', 'Pantalla completa': '全螢幕',
    'Salir de pantalla completa': '退出全螢幕', 'Modo toggle (transparentar interfaz)': '切換模式（介面透明）',
    'Paneles acoplados': '停靠面板', 'Paneles flotantes': '浮動面板', 'Ventanas flotantes': '浮動視窗',
    'Ventanas de pincel, color y capas': '筆刷、顏色與圖層視窗', 'Cuadrícula': '格線', 'Cuadrícula': '格線',
    'Referencia': '參考', 'Ventana de referencia': '參考視窗', 'Manuscrito de manga': '漫畫原稿',
    'Manuscrito de manga activado': '已啟用漫畫原稿', 'Manuscrito de manga desactivado': '已停用漫畫原稿',
    'Divisor de viñetas': '分鏡分割', 'Manga: Viñetas 2×2': '漫畫：2×2 分鏡', 'No hay plantilla de viñetas disponible': '沒有可用的分鏡範本',
    'Transformar': '變形', 'Mover / Transformar capa': '移動／變形圖層', 'Mover': '移動', 'Escalar': '縮放',
    'Rotar': '旋轉', 'Rotar 90°': '旋轉 90°', 'Voltear': '翻轉', 'Voltear horizontalmente': '水平翻轉',
    'Voltear verticalmente': '垂直翻轉', 'Horizontal': '水平', 'Vertical': '垂直', 'Diagonal': '對角',
    'Izquierda': '左', 'Derecha': '右', 'Arriba': '上', 'Abajo': '下', 'Centro': '中心',
    'Lienzo rotado 90° a la izquierda': '畫布已向左旋轉 90°', 'Lienzo rotado 90° a la derecha': '畫布已向右旋轉 90°',
    'Lienzo volteado horizontalmente': '畫布已水平翻轉', 'Lienzo volteado verticalmente': '畫布已垂直翻轉',
    'Lienzo redimensionado': '畫布尺寸已調整', 'Lienzo recortado a los bordes': '畫布已裁切至邊緣',
    'Lienzo recortado a la selección': '畫布已裁切至選取範圍', 'Redimensionar': '調整尺寸',
    'Recortar': '裁切', 'Recortar tramos': '裁切片段', 'Recortar tramos de imagen y vídeo…': '裁切圖片與影片片段…',
    'Recortar tramos de imagen y vídeo': '裁切圖片與影片片段',
    'Recortar tramos de imagen y vídeo del fondo': '裁切背景的圖片與影片片段',
    'No hay bordes transparentes que recortar': '沒有可裁切的透明邊緣', 'Tamaño del lienzo': '畫布尺寸',
    'Tamaño personalizado': '自訂尺寸', 'Resolución (DPI)': '解析度 (DPI)', 'Resolución': '解析度',
    'DPI': 'DPI', 'Ancho': '寬度', 'Alto': '高度', 'Anchura': '寬度', 'Altura': '高度',
    'Proporción': '比例', 'Original': '原始', 'Ajustar': '調整', 'Ajustar al contenido': '調整至內容',
    'Ilustración': '插畫', 'Para imprimir': '列印用', 'Personalizado': '自訂', 'Encabezado X': '標題 X',
    'HD (Calidad)': 'HD（高畫質）', 'Postal (JP)': '明信片（日本）', '32 × 32 editable': '32 × 32 可編輯',
    'Orientación': '方向', 'Vertical': '直向', 'Horizontal': '橫向', 'Cuadrado': '正方形',
    'Deshacer': '復原', 'Rehacer': '重做', 'Ajustes restablecidos': '設定已重設', 'Ajustes guardados': '設定已儲存',
    'No se pudo leer la imagen': '無法讀取圖片', 'No se pudo exportar la capa': '無法匯出圖層',
    'No se pudieron abrir los filtros': '無法開啟濾鏡', 'No hay contenido visible': '沒有可見內容',
    'Selecciona una capa de dibujo': '請選取繪圖圖層', 'Selecciona la opacidad': '選擇不透明度',
    'Restaurar': '還原', 'Restaurar copia': '還原備份', 'Cargando': '載入中', 'Cargando…': '載入中…',
    'Error': '錯誤', 'Aviso': '提示', 'Advertencia': '警告', 'Éxito': '成功', 'Hecho': '完成',
    'Copiado al portapapeles': '已複製到剪貼簿', 'No se pudo copiar': '無法複製', 'No se pudo pegar': '無法貼上',
    '¿Eliminar la paleta "${p.name}"?': '要刪除調色盤「${p.name}」嗎？',
    'Animación': '動畫', 'Fotograma': '影格', 'Fotogramas': '影格', 'Fotogramas por segundo': '每秒影格數',
    'Línea de tiempo': '時間軸', 'Línea de tiempo (modo clip)': '時間軸（片段模式）',
    'Eliminar fotograma': '刪除影格', 'Eliminar keyframe actual': '刪除目前關鍵影格',
    'Keyframes de la capa actual…': '目前圖層的關鍵影格…', 'Keyframes de la capa actual': '目前圖層的關鍵影格',
    'Reproducir animación': '播放動畫', 'Reproducir': '播放', 'Pausar': '暫停', 'Detener': '停止',
    'Bucle': '循環', 'Repetir pista en bucle': '循環播放音軌', 'Bucle del rango seleccionado': '循環所選範圍',
    'Fundido de entrada': '淡入', 'Fundido de salida': '淡出', 'Inicio vídeo': '影片開始',
    'Inicio exacto': '精確開始', 'Fin exacto': '精確結束', 'Inicio exacto en segundos': '精確開始秒數',
    'Fin exacto en segundos': '精確結束秒數', 'Sin pista de audio': '沒有音軌', 'Sin grabación': '未錄音',
    'Borrar pista de audio': '刪除音軌', 'Eliminar pista': '刪除音軌', 'Ajustes de la pista de audio': '音軌設定',
    'Iniciar Modo Solo': '開始 Solo 模式', 'Modo Solo': 'Solo 模式', 'Convertir a modo vídeo (60 fps)': '轉換為影片模式（60 fps）',
    'Más opciones de animación': '更多動畫選項', 'Opciones de animación': '動畫選項',
    'Controles de modo clip': '片段模式控制項', 'Insertar fotogramas copiados delante': '插入複製的影格至前方',
    'Insertar fotogramas copiados detrás': '插入複製的影格至後方', 'Cámara': '攝影機', 'Capturar': '擷取',
    'Grabar audio': '錄製音訊', 'Grabación': '錄音', 'Micrófono': '麥克風', 'Volumen': '音量',
    'Reproducir audio': '播放音訊', 'Silenciar': '靜音', 'Inicio': '開始', 'Fin': '結束', 'Duración': '長度',
    'Respaldos en Google Drive': 'Google Drive 備份', 'Google Drive': 'Google Drive',
    'Respaldos en Google Drive': 'Google Drive 備份', 'Conecta tu cuenta de Google Drive': '連結你的 Google Drive 帳戶',
    'Acceder con Google': '使用 Google 登入', 'Acceder con cuenta de Google': '使用 Google 帳戶登入',
    'Acceder': '登入', 'Continuar con Gmail': '使用 Gmail 繼續', 'Correo de Gmail': 'Gmail 電子郵件',
    'Sincronizar ahora': '立即同步', 'Sincronizar': '同步', 'Sincronización': '同步',
    'Sincronizado con Google Drive': '已與 Google Drive 同步', 'Sincronizando con Google Drive…': '正在與 Google Drive 同步…',
    'Google Drive · sin conectar': 'Google Drive · 未連線', 'Desconectar Google Drive': '中斷 Google Drive 連線',
    'Desconectar': '中斷連線', 'Conectar': '連線', 'Conectado': '已連線', 'Desconectado': '未連線',
    'Cuenta': '帳戶', 'Cuenta elegida:': '已選擇帳戶：', 'Elegir carpeta de Google Drive': '選擇 Google Drive 資料夾',
    'Respaldar ahora': '立即備份', 'Respaldo': '備份', 'Respaldos': '備份', 'Subir respaldo': '上傳備份',
    'Eliminar de Drive': '從 Drive 刪除', 'Copia de seguridad': '備份', 'Copia local': '本機備份',
    'Elige o crea la carpeta Krea en Google Drive para permitir el acceso.': '請選擇或建立 Google Drive 中的 Krea 資料夾以允許存取。',
    'Pulsa Acceder, elige tu cuenta de Google y luego la carpeta Krea en Google Drive. Krea guardará tus copias .ipv automáticamente.': '點擊「登入」，選擇你的 Google 帳戶，然後選擇 Google Drive 中的 Krea 資料夾。Krea 會自動儲存你的 .ipv 備份。',
    'Pulsa Acceder con Google: se abrirá la cuenta de Google en este navegador y volverás a Krea con tus respaldos sincronizados.': '點擊「使用 Google 登入」：會在此瀏覽器開啟 Google 登入頁面，完成後會返回 Krea 並同步你的備份。',
    'Novedades de la Alpha': '測試版新功能', '¡Bienvenido a la Alpha de Krea': '歡迎使用 Krea Alpha',
    'Usar Krea': '使用 Krea', 'Bienvenido': '歡迎', 'Nuevo proyecto': '新專案', 'Abrir proyecto': '開啟專案',
    'Borrador': '橡皮擦', 'Lápiz': '鉛筆', 'Tableta': '繪圖板', 'Tableta gráfica': '繪圖板',
    'Botones de la tableta (ExpressKeys)': '繪圖板按鍵（ExpressKeys）', 'Sensibilidad a presión / lápiz': '壓力／觸控筆靈敏度',
    'Sensibilidad a la presión': '壓力靈敏度', 'Sensibilidad débil': '低靈敏度', 'Desplazamiento táctil': '觸控捲動',
    'Guardar automáticamente': '自動儲存', 'Autoajuste': '自動調整', 'Automático': '自動',
    'Mano alzada': '手掌偵測', 'Rechazo de palma': '防誤觸', 'Gestos táctiles': '觸控手勢',
    'Dos dedos': '雙指', 'Pellizco': '雙指縮放', 'Gesto': '手勢', 'Ratón': '滑鼠', 'Teclado': '鍵盤',
    'Lápiz / tableta gráfica detectada': '已偵測到觸控筆／繪圖板', 'Pulsa': '點擊', 'Toca': '輕觸',
    'Arrastra': '拖曳', 'Mantén': '按住', 'Escribe': '輸入', 'Elige': '選擇',
    'Añadir texto': '新增文字', 'Editar texto': '編輯文字', 'Fuente': '字型', 'Tamaño de fuente': '字型大小',
    'Negrita': '粗體', 'Cursiva': '斜體', 'Subrayado': '底線', 'Alineación': '對齊',
    'Izquierda': '靠左', 'Centro': '置中', 'Derecha': '靠右', 'Justificado': '兩端對齊',
    'Interlineado': '行距', 'Espaciado': '間距', 'Sombrear': '陰影', 'Contorno': '外框',
    'Borde': '邊框', 'Relleno': '填色', 'Rotación': '旋轉', 'Ángulo': '角度', 'Escala': '縮放',
    'Brillo': '亮度', 'Saturación': '飽和度', 'Luminosidad': '亮度', 'Opacidad': '不透明度',
    'Radio': '半徑', 'Longitud': '長度', 'Intensidad': '強度', 'Densidad': '密度', 'Dirección': '方向',
    'Aleatorio': '隨機', 'Fijo': '固定', 'Activo': '啟用', 'Inactivo': '停用', 'Activado': '已啟用',
    'Desactivado': '已停用', 'Encendido': '開啟', 'Apagado': '關閉', 'Sí': '是', 'No': '否',
    'Mostrar': '顯示', 'Ocultar': '隱藏', 'Visible': '可見', 'Oculto': '隱藏', 'Oculta': '隱藏',
    'Número': '編號', 'Posición': '位置', 'Capas': '圖層', 'Capa': '圖層', 'Eliminar todo': '全部刪除',
    'Pulsa aquí': '點擊這裡', 'Listo': '完成', 'Hecho': '完成', 'Enviar': '傳送', 'Salir': '離開',
    'Salir de Krea': '離開 Krea', 'Exportar a PNG': '匯出為 PNG', 'PNG — con fondo': 'PNG — 含背景',
    'PNG — fondo transparente': 'PNG — 透明背景', 'JPEG — calidad 92 %': 'JPEG — 品質 92 %',
    'WebP — calidad 92 %': 'WebP — 品質 92 %', 'Calidad': '品質', 'Formato': '格式',
    'Escala': '縮放', 'Tamaño de salida': '輸出尺寸', 'Resolución de salida': '輸出解析度',
    'Derechos de autor': '版權', 'Color de fondo': '背景顏色', 'Con fondo': '含背景',
    'PNG Transparente': '透明 PNG', 'Exportar a': '匯出為', 'Guardar en': '儲存至',
    'Selecciona el formato': '選擇格式', 'Calidad de imagen': '圖片品質', 'Vista previa de exportación': '匯出預覽',
    'Compartir imagen': '分享圖片', 'Abrir en otra app': '在其他應用程式中開啟',
    'Sesión': '工作階段', 'No hay sesión': '沒有工作階段', 'Cerrar sesión': '登出',
    'Pregunta': '問題', 'Confirmar acción': '確認操作', '¿Estás seguro?': '你確定嗎？',
    '¿Quieres continuar?': '要繼續嗎？', '¿Quieres descartar los cambios?': '要捨棄變更嗎？',
    '¿Quieres eliminar este proyecto?': '要刪除這個專案嗎？', '¿Quieres eliminar esta capa?': '要刪除這個圖層嗎？',
    'No se puede deshacer.': '此操作無法復原。', 'Los cambios no se pueden deshacer.': '變更無法復原。',
    'Krea no está disponible': 'Krea 無法使用', 'Cargando proyecto…': '正在載入專案…',
    'Proyecto guardado': '專案已儲存', 'Proyecto eliminado': '專案已刪除', 'Proyecto creado': '專案已建立',
    'Capa añadida': '已新增圖層', 'Capa eliminada': '已刪除圖層', 'Capa duplicada': '已複製圖層',
    'Imagen importada': '已匯入圖片', 'Imagen exportada': '已匯出圖片', 'Respaldo importado': '已匯入備份',
    'Pincel importado': '已匯入筆刷', 'Capa 3D añadida': '已新增 3D 圖層', 'Dibujo': '繪圖',
    'Lienzo nuevo': '新畫布', 'Editar proyecto': '編輯專案', 'Opciones del proyecto': '專案選項',
    'Eliminar proyecto': '刪除專案', 'Duplicar proyecto': '複製專案', 'Exportar proyecto': '匯出專案',
    'Importar proyecto': '匯入專案', 'Ordenar por': '排序方式', 'Fecha': '日期', 'Nombre': '名稱',
    'Reciente': '最近', 'Más reciente': '最新', 'Más antiguo': '最舊', 'Ascendente': '遞增',
    'Descendente': '遞減', 'Todas las obras': '所有作品', 'Obras': '作品', 'Trabajos': '作品',
    'Proyecto actual': '目前專案', 'Cargando imagen…': '正在載入圖片…', 'Sin conexión': '離線',
    'Conexión': '連線', 'Internet': '網際網路', 'Local': '本機', 'Almacenamiento': '儲存空間',
    'Espacio': '空間', 'Usado': '已使用', 'Disponible': '可用', 'Guardado local': '本機儲存',
    '100 % local': '100% 本機', '100% local': '100% 本機', 'Ilustración local': '本機插畫', 'Mis dibujos': '我的畫作',
    'Ver todos': '檢視全部', 'Novedades de esta Alpha': '此 Alpha 新功能', 'local': '本機',
    'Modo de creación': '建立模式', 'MODO DE CREACIÓN': '建立模式',
    'Sprite fijo · sin línea de tiempo · PNG escalado, GIF y spritesheet': '固定 Sprite · 無時間軸 · PNG 縮放、GIF 與 Sprite 表',
    'Animación de sprites': 'Sprite 動畫', 'ANIMACIÓN DE SPRITES': 'Sprite 動畫',
    'Frames/cels + onion skinning': '影格／賽璐璐 + 洋蔥皮',
    'Máximo 4096 px por lado. Los proyectos se guardan solo en este navegador; nada sale de tu dispositivo.': '每邊最大 4096 px。專案只會儲存在此瀏覽器；任何內容都不會離開你的裝置。',
    'Nada sale de tu dispositivo.': '任何內容都不會離開你的裝置。',
    'Proyectos recientes': '最近的專案', 'Proyecto nuevo': '新專案', 'Crear': '建立',
    'Básico': '基本', 'básico': '基本', 'pincel': '筆刷', 'color': '顏色', 'error': '錯誤', 'modo': '模式',
    'Deslizadores': '滑桿', 'Subir capa': '上移圖層', 'Bajar capa': '下移圖層', 'Diferencia': '差異',
    'Luz fuerte': '強光', 'Luz suave': '柔光', 'Superponer': '疊加', 'Exclusión': '排除', 'Continuar': '繼續',
    'Sello Chat': '對話貼圖', 'Keyframes': '關鍵影格', 'Keyframe': '關鍵影格', 'Modo clip': '片段模式',
    'Muestrear': '取樣', 'Ver todos': '檢視全部', 'Adelante': '向前', 'Fijar BG': '固定背景', 'Papelera': '垃圾桶',
    'Audio': '音訊', 'Marco': '畫框', 'Nueva': '新增', 'Rueda': '色輪', 'Dureza': '硬度', 'Restar': '扣除',
    'Desfase': '偏移', 'Desde': '從', 'Hasta': '至', 'Fin vídeo': '影片結束', 'Desde F': '從影格', 'Hasta F': '至影格',
    'Pista de audio': '音軌', 'Edición': '編輯', 'Mi paleta': '我的調色盤', 'Distorsión': '扭曲',
    'Selecciona al menos un pincel': '請至少選取一支筆刷', 'No se pudo guardar la imagen': '無法儲存圖片',
    'Añade al menos un cuadro': '請至少新增一個影格', 'Rango de cuadros no válido': '影格範圍無效',
    'No se pudo importar la imagen': '無法匯入圖片', 'Reducir grosor': '減少粗細', 'Aumentar grosor': '增加粗細',
    'Clip anterior': '上一個片段', 'Clip siguiente': '下一個片段', 'Botón tableta': '繪圖板按鍵',
    'Maniquíes': '人偶', 'Pluma de contorno': '輪廓筆', 'Acuarela húmeda': '濕水彩',
    'Soporte 3D no disponible': '3D 支援不可用', 'Viñeta': '暗角', 'Viñetas': '分鏡',
    'Ya existe una carpeta con ese nombre': '已有相同名稱的資料夾', 'Ese pincel no se puede eliminar': '無法刪除該筆刷',
    'No hay lienzo abierto': '沒有開啟的畫布', 'No se pudo leer el lienzo': '無法讀取畫布',
    'Cómo utilizar': '使用方式', 'Cómo crear un patrón de pincel': '如何建立筆刷圖案',
    'Dibuja algo en el patrón antes de regresar': '返回前請先在圖案上繪製一些內容',
    'Curva de presión restablecida': '壓力曲線已重設',
    'Conecta una tableta gráfica para editar la curva de presión': '連接繪圖板以編輯壓力曲線',
    'Acceso a cámara concedido': '已授權使用相機', 'Acceso a micrófono concedido': '已授權使用麥克風',
    'RePág': 'Page Up', 'AvPág': 'Page Down', 'La capa está vacía': '圖層是空的',
    'El panel de pinceles aún no está listo': '筆刷面板尚未就緒', 'Código del pincel copiado': '已複製筆刷代碼',
    'No hay capas visibles': '沒有可見的圖層', 'Línea': '直線', 'Rectángulo': '矩形', 'Círculo': '圓形',
    'Elipse': '橢圓', 'Polígono': '多邊形', 'Polilínea': '折線', 'Curva': '曲線', 'Flecha': '箭頭',
    'Óvalo': '橢圓', 'Hexágono': '六邊形', 'Rectángulo redondeado': '圓角矩形', 'Forma inteligente': '智慧形狀',
    'Globo de diálogo': '對話氣泡', 'Regla recta': '直尺', 'Regla circular': '圓形尺', 'Regla elíptica': '橢圓尺',
    'Regla radial': '放射尺', 'Simetría espejo': '鏡像對稱', 'Multieje': '多軸', 'Caleidoscopio': '萬花筒',
    'Perspectiva': '透視', 'Isométrica': '等角', 'Cubo': '立方體', 'Sin regla': '無尺規',
    'Espejo 4 vías': '四向鏡像', 'Lado húmedo': '濕邊', 'Viñetas 2×2': '2×2 分鏡', 'Viñeta diagonal': '斜向分鏡',
    'Cielo con nubes': '多雲天空', 'Líneas de velocidad': '速度線', 'Cubo isométrico 3D': '等角 3D 立方體',
    'Degradado neón': '霓虹漸層', 'Océano': '海洋', 'Cálidos': '暖色', 'Fríos': '冷色', 'Krea básica': 'Krea 基本',
    'QR no disponible': 'QR 無法使用', 'QR no disponible; copia el código.': 'QR 無法使用；請複製代碼。',
    'Pega un código de paleta': '貼上調色盤代碼', 'sin colores': '無顏色', 'Código de paleta no válido': '調色盤代碼無效',
    'El color ya está en la paleta': '顏色已在調色盤中', 'Código copiado': '已複製代碼',
    'Selecciona y copia el código': '選取並複製代碼', 'KreaUI no disponible': 'KreaUI 無法使用',
    'No se pudo exportar la imagen': '無法匯出圖片', 'No se pudo guardar el respaldo': '無法儲存備份',
    'Archivo .ipv no válido': '.ipv 檔案無效', 'Aún no hay pasos grabados': '尚無錄製的步驟',
    'Tu navegador no permite exportar vídeo local': '你的瀏覽器不支援本機匯出影片',
    'Cambiado al modo de referencia.': '已切換到參考模式。', 'No hay selección activa': '目前沒有選取範圍',
    'La capa no tiene contenido opaco': '圖層沒有不透明內容', 'No hay materiales que coincidan con «${matState.query.trim()}».': '沒有符合「${matState.query.trim()}」的素材。',
    'Aún no has usado materiales. Los que añadas aparecerán aquí.': '你尚未使用任何素材。新增的素材會顯示在這裡。',
    'No hay materiales en esta categoría.': '此分類中沒有素材。', 'No se pudo leer el modelo 3D (.obj)': '無法讀取 3D 模型（.obj）',
    'No se pudo añadir el material 3D': '無法新增 3D 素材', 'No se pudo leer la imagen': '無法讀取圖片',
    'Ajusta la luminosidad general.': '調整整體亮度。',
    'Aumenta o reduce la diferencia entre luces y sombras.': '增加或減少明暗對比。',
    'Ajusta matiz, saturación y luminosidad.': '調整色相、飽和度與亮度。', 'Balance de color': '色彩平衡',
    'Desplaza los canales rojo, verde y azul.': '移動紅、綠、藍色版。', 'Invierte los canales de color.': '反轉色彩色版。',
    'Ajusta el punto negro, el blanco y la gamma por canales.': '依色版調整黑點、白點與伽瑪。',
    'Ajusta sombras, medios y luces con una curva suave.': '以平滑曲線調整陰影、中間調與亮部。',
    'Reduce el número de niveles por canal.': '減少每個色版的色階數。', 'Mapa de degradado': '漸層對應',
    'Lleva las luces hacia el color actual sobre sombras azuladas.': '將亮部轉為目前顏色，陰影帶藍色調。',
    'Suaviza toda la capa con un radio ajustable.': '以可調半徑柔化整個圖層。',
    'Estela direccional con ángulo y longitud configurables.': '可調整角度與長度的方向性拖影。',
    'Convierte la imagen en bloques.': '將圖片轉為方塊。', 'Píxeles nítidos de gran tamaño.': '銳利的大像素。',
    'Píxel': '像素', 'Semitono / trama de puntos': '半色調／點狀網點', 'Convierte la capa en puntos de trama.': '將圖層轉為網點。',
    'Aumenta la nitidez de bordes y detalles.': '增加邊緣與細節銳利度。', 'Añade grano aleatorio monocromo o de color.': '新增單色或彩色隨機顆粒。',
    'Solo escala de grises': '僅灰階', 'Pintura al óleo': '油畫', 'Aproximación local con posterizado y suavizado.': '以海報化與平滑進行局部近似。',
    'Relieve por convolución 3×3.': '3×3 卷積浮雕。', 'Relieve con iluminación direccional, ángulo, profundidad y suavizado.': '具方向光、角度、深度與平滑的浮雕。',
    'Añade un contorno alrededor del contenido (color actual o elegido).': '在內容周圍新增外框（目前或選擇的顏色）。',
    'Relieve con contraste suave.': '柔和對比浮雕。', 'Brillo': '亮度', 'Contraste': '對比', 'Matiz': '色相',
    'Escala de grises': '灰階', 'Invertir colores': '反轉顏色', 'Posterizar': '海報化', 'Umbral': '閾值',
    'Curvas': '曲線', 'Niveles': '色階', 'Vibración': '自然飽和度', 'Exposición': '曝光',
    'Temperatura': '色溫', 'Tinte': '色調', 'Sombra': '陰影', 'Luces': '亮部', 'Medios': '中間調',
    'Pluma': '筆', 'Rotulador': '馬克筆', 'Brocha': '畫筆', 'Crayón': '蠟筆', 'Acuarela': '水彩',
    'Pastel': '粉彩', 'Óleo': '油畫', 'Lápiz': '鉛筆', 'Marcador': '馬克筆', 'Plumilla': '沾水筆',
    'Plumín': '沾水筆', 'Espátula': '畫刀', 'Tinta': '墨水', 'Gel': '中性筆', 'Bolígrafo': '原子筆',
    'Boceto': '草稿', 'Rápido': '快速', 'Artístico': '藝術', 'Clásico': '經典', 'clásico': '經典',
    'nítido': '銳利', 'artístico': '藝術', 'rápido': '快速', 'de detalle': '細節', 'Detalle': '細節',
    'Contorno': '輪廓', 'Translúcida': '半透明', 'Fondo': '背景', 'Paisaje': '風景', 'Retrato': '人像',
    'Dibujo': '繪圖', 'Boceto rápido': '快速草稿', 'Crayón de boceto': '草稿蠟筆', 'Pluma de gel': '中性筆',
    'Pluma de tinta': '墨水筆', 'Pluma de línea': '線稿筆', 'Pluma de detalle': '細節筆', 'Pluma caligráfica': '書法筆',
    'Pluma geométrica': '幾何筆', 'Pluma de precisión': '精準筆', 'Pluma cónica': '錐形筆', 'Pluma gótica': '哥德筆',
    'Rotulador técnico': '技術馬克筆', 'Rotulador de tinta': '墨水馬克筆', 'Rotulador de línea': '線條馬克筆',
    'Rotulador caligráfico': '書法馬克筆', 'Marcador de viñeta': '分鏡馬克筆', 'Pluma de trama': '網點筆',
    'Brocha de óleo': '油畫筆', 'Brocha de óleo ancha': '寬油畫筆', 'Brocha de abanico': '扇形筆',
    'Brocha de pelo': '毛筆', 'Brocha áspera': '粗糙筆', 'Espátula de óleo': '油畫刀', 'Pastel de retrato': '人像粉彩',
    'Pastel de paisaje': '風景粉彩', 'Pastel de contorno': '輪廓粉彩', 'Cera de color': '彩色蠟筆',
    'Cera de contorno': '輪廓蠟筆', 'Pintura de cera': '蠟畫', 'Crayón pastel': '粉彩蠟筆',
    'Acuarela de contorno': '輪廓水彩', 'Acuarela translúcida': '透明水彩', 'Mancha de acuarela': '水彩暈染',
    'Acuarela de fondo': '背景水彩', 'Acuarela de paisaje': '風景水彩', 'Acuarela de retrato': '人像水彩',
    'Acuarela de detalle': '細節水彩', 'Pluma de brush lettering': '手寫字筆', 'Pluma de vidrio': '玻璃筆',
    'Pluma de sangrado': '暈染筆', 'Pluma de pluma': '羽毛筆', 'Círculos': '圓形', 'Destellos mágicos': '魔法閃光',
    'Partículas': '粒子', 'Texturas del lienzo': '畫布紋理', 'Textura del lienzo': '畫布紋理',
    'Animación personalizada · abre el diálogo de tamaño': '自訂動畫 · 開啟尺寸對話框',
    'Animación 3:4 (LD) · 640 × 480 (proporción real 4:3)': '動畫 3:4（LD）· 640 × 480（實際比例 4:3）',
    'Animación 1:1 (Low Definition) · 640 × 640': '動畫 1:1（低畫質）· 640 × 640',
    'Animación 9:16 (SD) · 1280 × 720': '動畫 9:16（SD）· 1280 × 720',
    'Crear un pincel con un patrón original': '建立原創圖案筆刷',
    'Free Canvas: dibujar fuera del lienzo': '自由畫布：在畫布外繪圖',
    'Subir o bajar la línea de tiempo': '上移或下移時間軸',
    'Clips de dibujo de la animación': '動畫繪圖片段', 'Copiar fotogramas seleccionados': '複製選取的影格',
    'Menú de la flecha izquierda': '左箭頭選單', 'Carpeta del nuevo proyecto': '新專案資料夾',
    'Incorporar a la sig. capa': '併入下一圖層', 'Barra inferior principal': '主要底部工具列',
    'Selector de herramientas': '工具選擇器', 'Añade una Capa Especial': '新增特殊圖層',
    'Rehacer (Ctrl+Shift+Z)': '重做 (Ctrl+Shift+Z)', 'Más ajustes de pincel': '更多筆刷設定',
    'Filtrar por carpeta': '依資料夾篩選', 'Fotograma siguiente': '下一個影格', 'Fotograma anterior': '上一個影格',
    'Quitar la selección': '取消選取範圍', 'Barra de animación': '動畫工具列',
    'Salir de modo clip': '退出片段模式', 'Tira de fotogramas': '影格列',
    'Aumentar opacidad': '增加不透明度', 'Reducir opacidad': '減少不透明度',
    'Deshacer (Ctrl+Z)': '復原 (Ctrl+Z)', 'Grosor del pincel': '筆刷粗細',
    'Área de selección': '選取範圍', 'Acciones de capa': '圖層動作', 'Ancho en píxeles': '寬度（像素）',
    'Alto en píxeles': '高度（像素）', 'Color del lienzo': '畫布顏色', 'Editar selección': '編輯選取範圍',
    'Opacidad de capa': '圖層不透明度', 'Reducir opacidad': '減少不透明度', 'Ventana de color': '顏色視窗',
    'Aumentar tamaño': '增加尺寸', 'Ver todos': '檢視全部', 'Nuevo': '新增',
    'Rueda': '色輪', 'Modo': '模式', 'Nueva': '新增', 'Marco': '畫框', 'Audio': '音訊',
    'Continuar': '繼續', 'Reciente': '最近', 'Recientes': '最近', 'Sin conexión': '離線',
    'Mostrar todo': '顯示全部', 'Ocultar todo': '隱藏全部', 'Capas visibles': '可見圖層',
    'Capas ocultas': '隱藏圖層', 'Activar': '啟用', 'Desactivar': '停用', 'Activa': '啟用',
    'Desactivada': '已停用', 'Activada': '已啟用', 'Bloquear': '鎖定', 'Desbloquear': '解鎖',
    'Bloqueada': '已鎖定', 'Desbloqueada': '已解鎖', 'Visible': '可見', 'Oculta': '隱藏',
    'Eliminar capa': '刪除圖層', 'Mover arriba': '上移', 'Mover abajo': '下移',
    'Fondo transparente': '透明背景', 'Exportar PNG': '匯出 PNG', 'Exportar JPEG': '匯出 JPEG',
    'Exportar WebP': '匯出 WebP', 'Exportar PSD': '匯出 PSD', 'Exportar GIF': '匯出 GIF',
    'Exportar WebM': '匯出 WebM', 'Exportar ZIP': '匯出 ZIP', 'Exportar QR': '匯出 QR',
    'Cargar imagen': '載入圖片', 'Seleccionar imagen': '選取圖片', 'Seleccionar archivo': '選取檔案',
    'Elige un archivo': '選擇檔案', 'Arrastra un archivo aquí': '將檔案拖曳至此', 'Formatos admitidos': '支援格式',
    'Tamaño máximo': '最大尺寸', 'Sin límite': '無限制', 'Opcional': '選填', 'Requerido': '必填',
    'Obligatorio': '必填', 'Nuevo nombre': '新名稱', 'Escribe un nombre': '輸入名稱',
    'Introduce un nombre': '輸入名稱', 'Nombre inválido': '名稱無效', 'Máximo': '最大', 'Mínimo': '最小',
    'Por defecto': '預設', 'Personalizar': '自訂', 'Restablecer valores': '重設數值',
    'Valores predeterminados': '預設值', 'Avanzado': '進階', 'Opciones avanzadas': '進階選項',
    'Básico': '基本', 'Sencillo': '簡單', 'Complejo': '複雜', 'Rápido': '快速', 'Lento': '慢速',
    'Suave': '柔和', 'Fuerte': '強烈', 'Débil': '弱', 'Alto': '高', 'Bajo': '低',
    'Medio': '中', 'Grande': '大', 'Pequeño': '小', 'Mediano': '中', 'Ancho': '寬', 'Estrecho': '窄',
    'Derecha': '右', 'Izquierda': '左', 'Superior': '上', 'Inferior': '下', 'Central': '中央'
  };

  // Ajustes de vocabulario para Hong Kong / cantonés (chino tradicional).
  var HK_REPL = [
    ['專案', '項目'], ['網路', '網絡'], ['網際網路', '互聯網'], ['軟體', '軟件'], ['硬體', '硬件'],
    ['程式', '程式'], ['螢幕', '螢幕'], ['使用者', '用家'], ['帳號', '帳戶'], ['帳戶', '帳戶'],
    ['筆刷', '畫筆'], ['橡皮擦', '擦膠'], ['選單', '選單'], ['預設', '預設'], ['支援', '支援'],
    ['資訊', '資訊'], ['品質', '品質'], ['檔案', '檔案'], ['資料夾', '資料夾'], ['儲存', '儲存'],
    ['載入', '載入'], ['匯入', '匯入'], ['匯出', '匯出'], ['設定', '設定'], ['套用', '套用'],
    ['重設', '重設'], ['復原', '復原'], ['重做', '重做'], ['選取', '選取'], ['取消', '取消'],
    ['確定', '確定'], ['關閉', '關閉'], ['開啟', '開啟'], ['圖片', '圖片'], ['影像', '影像'],
    ['影片', '影片'], ['音訊', '音訊'], ['動畫', '動畫'], ['圖層', '圖層'], ['畫布', '畫布'],
    ['畫廊', '畫廊'], ['調色盤', '調色盤'], ['濾鏡', '濾鏡'], ['變形', '變形'], ['鏡射', '鏡像'],
    ['影片', '影片'], ['相機', '相機'], ['麥克風', '麥克風'], ['列印', '列印'], ['像素', '像素'],
    ['範圍', '範圍'], ['尺寸', '尺寸'], ['解析度', '解析度'], ['比例', '比例'], ['邊框', '邊框']
  ];

  // Patrones con números o contenido dinámico
  var REGEX = [
    [/(\d+)\s*capas?\b/gi, '$1 個圖層'],
    [/(\d+)\s*pinceles?\b/gi, '$1 支筆刷'],
    [/(\d+)\s*colores?\b/gi, '$1 種顏色'],
    [/Capa\s+(\d+)/g, '圖層 $1'],
    [/Pincel\s+(\d+)/g, '筆刷 $1'],
    [/(\d+)\s*archivos?\b/gi, '$1 個檔案'],
    [/(\d+)\s*elementos?\b/gi, '$1 個項目'],
    [/^(\d+)\s*seleccionados?$/i, '已選取 $1 個'],
    [/(\d+)\s*seleccionados?\b/gi, '已選取 $1 個'],
    [/(\d+)\s*fotogramas?\b/gi, '$1 個影格'],
    [/(\d+)\s*%/, '$1 %'],
    [/Dibujo\s+(\d+)/g, '繪圖 $1'],
    [/(\d+)\s*d[ií]as?\b/gi, '$1 天']
  ];

  try { if (window.localStorage && !localStorage.getItem('krea:changelogSeen')) localStorage.setItem('krea:changelogSeen', '0.4.54-alpha'); } catch (e) {}

  Object.assign(W, {
    'Color y paletas': '顏色與調色盤', 'Ocultar sliders': '隱藏滑桿', 'Opacidad rápida': '快速不透明度',
    'Zoom del lienzo': '畫布縮放', 'Aumentar ancho': '增加寬度', 'Cerrar ventana': '關閉視窗',
    'Lista de capas': '圖層列表', 'Panel de capas': '圖層面板', 'Reducir tamaño': '縮小尺寸',
    'Aumentar alto': '增加高度', 'Grosor actual': '目前粗細', 'Menú de vista': '檢視選單',
    'Paleta rápida': '快速調色盤', 'Reducir ancho': '減少寬度', 'Acercar zoom': '放大',
    'Alejar zoom': '縮小', 'Aumentar FPS': '增加 FPS', 'Reducir FPS': '減少 FPS',
    'Bloqueo alfa': '透明度鎖定', 'Cambiar tema': '變更主題', 'Confirmación': '確認',
    'Elegir color': '選擇顏色', 'Limpiar capa': '清除圖層', 'Más acciones': '更多動作',
    'Más opciones': '更多選項', 'Reducir alto': '減少高度', 'Reducir': '減少', 'Aumentar': '增加',
    'Dibujar fuera del lienzo (Free Canvas)': '在畫布外繪圖（自由畫布）',
    'Convertir a modo vídeo (60 fps)': '轉換為影片模式（60 幀/秒）',
    'Iniciar Modo Solo': '開始單獨模式', 'Modo Solo': '單獨模式',
    'Capa o máscara de recorte (clipping)': '剪裁圖層或遮色片',
    'Galería local guardada en IndexedDB dentro de este navegador.': '本機畫廊儲存在此瀏覽器的本機資料庫中。',
    'Subexposición lineal': '線性加深', 'Sobreexposición lineal': '線性加亮', 'toBlob falló': '影像匯出失敗',
    'Archivo ': '檔案 ', ' · capa 3D': ' · 3D 圖層', 'Rayos de luz': '光束',
    'Añade un resplandor radial direccional.': '新增具方向性的放射光暈。',
    'Detecta bordes y devuelve líneas oscuras sobre blanco.': '偵測邊緣並在白底上傳回深色線條。',
    'Transformación (inclinar)': '變形（傾斜）',
    'Inclina la capa horizontal o verticalmente.': '水平或垂直傾斜圖層。',
    'Desenfoca toda la capa con un radio ajustable.': '以可調整半徑模糊整個圖層。',
    'Difumina desde el punto central hacia fuera, como zoom en movimiento.': '從中心向外模糊，像動態縮放。',
    'Aberración cromática': '色差', 'Separa los canales rojo y azul para un efecto de lente.': '分離紅藍色版以產生鏡頭效果。',
    'Separación': '分離', 'Añade un halo luminoso alrededor del dibujo.': '在繪圖周圍新增光暈。',
    'Oscurece las esquinas de la capa con un degradado radial.': '以放射漸層加深圖層四角。',
    'Extensión': '延伸', 'Mezcla la capa con una copia desenfocada para un brillo suave.': '將圖層與模糊副本混合以產生柔和光澤。',
    'Ondula la imagen con un desplazamiento senoidal.': '以正弦位移使圖片波動。',
    'Gira los píxeles alrededor del centro con intensidad ajustable.': '以可調強度繞中心旋轉像素。',
    'Deforma la capa en perspectiva vertical u horizontal.': '以垂直或水平透視使圖層變形。',
    'Ajusta brillo y contraste a la vez.': '同時調整亮度與對比。',
    'Detecta los bordes de la capa.': '偵測圖層邊緣。',
    'Gira y mezcla copias alrededor del centro.': '繞中心旋轉並混合副本。',
    'Bloques suavizados como cristal esmerilado.': '如磨砂玻璃般的柔和方塊。',
    'Ilumina los bordes interiores del dibujo.': '照亮繪圖的內側邊緣。',
    'Añade una sombra desplazada detrás del contenido.': '在內容後方新增偏移陰影。',
    'Relieve direccional sobre los bordes.': '在邊緣產生方向性浮雕。',
    'Amplía o reduce el centro como una lente de agua.': '如水滴鏡頭般放大或縮小中心。',
    'Oscurece los bordes del contenido como acuarela húmeda.': '如水彩濕邊般加深內容邊緣。',
    'Resplandor luminoso en las zonas claras.': '在明亮區域產生光暈。',
    'Separación RGB': 'RGB 分離', 'Convierte la imagen en facetas irregulares.': '將圖片轉為不規則切面。',
    'Variación': '變化', 'Lente ojo de pez': '魚眼鏡頭', 'Distorsiona como una lente ojo de pez.': '像魚眼鏡頭般扭曲。',
    'Ondulación': '波動', 'Ondas circulares desde el centro.': '從中心擴散的圓形波紋。',
    'Expansión': '擴張', 'Expande o contrae desde el centro.': '從中心擴張或收縮。',
    'Gradación paralela': '平行漸層', 'Gradación concéntrica': '同心漸層',
    'Los filtros que apliques aparecerán aquí.': '你套用的濾鏡會顯示在這裡。',
    'No hay filtros en esta categoría.': '此分類中沒有濾鏡。', 'No se pudo aplicar el filtro': '無法套用濾鏡',
    'Desplegar parámetros': '展開參數', 'Plegar parámetros': '收合參數', 'Historial de animación:': '動畫歷史：',
    'Una vez': '一次', 'No se pudo insertar el fondo': '無法插入背景', 'No se pudo leer el fondo elegido': '無法讀取所選背景',
    'No se pudieron exportar los sprites': '無法匯出 Sprite', 'No se pudo exportar el GIF': '無法匯出 GIF',
    'No se pudo exportar la secuencia PNG': '無法匯出 PNG 序列', 'No hay keyframe en este fotograma': '此影格沒有關鍵影格',
    'Ajuste en vivo:': '即時調整：', 'No se pudo importar la foto': '無法匯入照片',
    'Convirtiendo a imagen de boceto…': '正在轉換為草稿圖片…', 'No se pudo convertir a boceto': '無法轉換為草稿',
    'Mi carpeta': '我的資料夾', ' · arrastra para ordenar': ' · 拖曳以排序', ' como favorito': ' 設為最愛',
    ' de favoritos': ' 從最愛移除', ' de su carpeta': ' 從其資料夾', 'vacío': '空白', 'Dinámico': '動態',
    'Grado de desenfoque': '模糊程度', 'Temblor de desenfoque': '模糊抖動', 'Plana (caligráfica)': '平筆（書法）',
    'Aspecto de la punta': '筆尖外觀', 'Dispersión': '分散', 'Distancia de sombra': '陰影距離',
    'Usar sensibilidad a la presión del lápiz': '使用觸控筆壓力感應',
    'Usar inclinación del lápiz (tiltX / tiltY)': '使用觸控筆傾斜（tiltX / tiltY）', 'Corazón': '愛心',
    'Sin plantillas que coincidan.': '沒有符合的範本。',
    'Dibuja algo en el patrón antes de aplicarlo': '套用前請先在圖案上繪製一些內容',
    'Dibuja algo en el patrón antes de guardarlo': '儲存前請先在圖案上繪製一些內容',
    'Dibuja algo en el patrón antes de volver': '返回前請先在圖案上繪製一些內容',
    'Dibuja algo en el patrón antes de registrarlo': '登錄前請先在圖案上繪製一些內容',
    'No se pudo guardar el patrón en la galería': '無法將圖案儲存至畫廊',
    'Prueba de trazo limpia': '乾淨筆觸測試', 'No hay un lienzo anterior disponible': '沒有可用的上一個畫布',
    'Prueba de dibujo limpia': '乾淨繪圖測試', 'Prueba de patrón': '圖案測試', 'patrón': '圖案', 'actual': '目前', 'nuevo': '新增',
    'Crea un patrón propio con el editor estilo ibisPaint: plantilla, tipo,': '使用 ibisPaint 風格編輯器建立自己的圖案：範本、類型、',
    'El patrón está vacío': '圖案是空的', 'PSD con capas': '分層 PSD',
    'Acerca el lápiz al lienzo y toca para probar…': '將觸控筆靠近畫布並輕觸以測試…',
    'No se detectó lápiz; seguirá funcionando con táctil y ratón.': '未偵測到觸控筆；仍可使用觸控與滑鼠。',
    'Detección: PointerEvent': '偵測：PointerEvent',
    'Bloqueado: conecta una tableta gráfica externa (lápiz) y toca el lienzo': '已鎖定：連接外部繪圖板（觸控筆）並輕觸畫布',
    'Conecta una tableta gráfica (lápiz) para editar la curva de presión.': '連接繪圖板（觸控筆）以編輯壓力曲線。',
    'No hay fuentes importadas; las fuentes del sistema no se modifican': '沒有匯入的字型；系統字型不會被修改',
    'Denegado · pulsa para volver a solicitar': '已拒絕 · 點擊以再次請求', 'Sin solicitar todavía': '尚未請求',
    'Se concede al elegir archivos con el selector del sistema (sin permiso': '透過系統選擇器選擇檔案時授予（無需權限',
    'Elegir archivo…': '選擇檔案…', 'Permitir cámara': '允許相機', 'Permitir micrófono': '允許麥克風',
    'No se eligió ningún archivo': '未選擇任何檔案', 'No se pudo abrir el selector de archivos': '無法開啟檔案選擇器',
    'Acepta el acceso a la cámara en el diálogo de Android': '請在 Android 對話框中允許相機存取',
    'Acepta el acceso al micrófono en el diálogo de Android': '請在 Android 對話框中允許麥克風存取',
    'sin mediaDevices': '沒有媒體裝置支援', 'No se concedió el permiso; puedes intentarlo de nuevo': '未授予權限；你可以再試一次',
    'No se pudo abrir la configuración de manga': '無法開啟漫畫設定', 'Triángulo': '三角形',
    'No se pudo mover el título al menú:': '無法將標題移至選單：', 'Paño': '布料', 'Placa de acero': '鋼板',
    'Papel japonés': '日本紙', 'Papel de acuarela': '水彩紙', 'Papel de dibujo': '畫紙', 'Mármol': '大理石',
    'No se pudieron importar las fotos': '無法匯入照片', 'Sección transversal': '橫截面',
    'Sección transversal: une inicio y fin': '橫截面：連接起點與終點',
    'Desplazamiento del marco interior X': '內框位移 X', 'Desplazamiento del marco interior Y': '內框位移 Y',
    'Forzar atenuación activado': '強制淡化已啟用', 'Forzar atenuación desactivado': '強制淡化已停用',
    'Botón 1 del lápiz': '觸控筆按鈕 1', 'Botón 2 del lápiz': '觸控筆按鈕 2', 'Goma del lápiz': '觸控筆橡皮擦',
    'Abre la lista de teclas/atajos o captura una tecla para': '開啟按鍵／快捷鍵列表，或擷取按鍵以',
    'añadida': '已新增', 'pulsa': '點擊', 'para importar o': '以匯入或', 'para grabar': '以錄製',
    'repetición en bucle activada': '已啟用循環播放', 'sin bucle': '不循環',
    'fotogramas movidos a': '個影格已移至', 'fotogramas →': '個影格 →', 'fotograma': '影格', 'cuadrícula': '格線',
    'Sprites exportados: hoja PNG + atlas XML': '已匯出 Sprite：PNG 圖集 + XML 座標表',
    'Atlas XML exportado': '已匯出 XML 座標表', 'Secuencia PNG exportada': '已匯出 PNG 序列'
  });

  Object.assign(W, {
    'Archivo': '檔案', '· capa 3D': '· 3D 圖層', 'arrastra para ordenar': '拖曳以排序',
    'como favorito': '設為最愛', 'de favoritos': '從最愛移除', 'de su carpeta': '從其資料夾',
    'Sin tecla…': '未設定按鍵…', 'Botón del lápiz': '觸控筆按鍵', 'Detectar tecla física…': '偵測實體按鍵…',
    'Asigna la tecla que emite el botón físico de tu tableta o elige una de': '指定繪圖板實體按鍵送出的按鍵，或從中選擇一個',
    'Puedes personalizar los botones aunque aún no conectes el lápiz.': '即使尚未連接觸控筆，也可以自訂按鍵。',
    'Configura hasta 8 botones de tu tableta: elige un comando y luego su t': '最多可設定 8 個繪圖板按鍵：選擇指令，然後選擇其按鍵',
    'Presiona ahora una tecla del teclado o el botón físico de la tableta (': '請立即按下鍵盤按鍵或繪圖板實體按鍵（',
    ' (elige también su comando)': '（也請選擇其指令）',
    'Sin teclado físico: elige abajo un signo, letra o comando (Ctrl+Z, E,': '沒有實體鍵盤時：請在下方選擇符號、字母或指令（Ctrl+Z、E、',
    '. Los botones del lápiz se mapean abajo.': '。觸控筆按鍵會在下方對應。',
    'Botones de la tableta restablecidos': '繪圖板按鍵已重設', 'Botones del lápiz restablecidos': '觸控筆按鍵已重設',
    'No hay capas de texto.': '沒有文字圖層。', 'Bajar': '下移', 'Selecciona una carpeta': '請選擇資料夾',
    'La carpeta está vacía': '資料夾是空的', 'Selecciona una capa para combinar hacia abajo': '請選擇圖層以向下合併',
    'No hay una capa inferior para combinar': '沒有可向下合併的圖層', 'Desbloquea las capas para combinarlas': '請解鎖圖層以合併',
    'No se puede combinar sobre ese tipo de capa': '無法合併至該類型圖層', 'Selecciona una capa': '請選擇圖層',
    'Esta capa no se puede rasterizar': '此圖層無法點陣化', 'No había zonas blancas que convertir': '沒有可轉換的白色區域',
    'Sin parámetros: se aplica directamente.': '無參數：直接套用。', 'Clonar carpeta': '複製資料夾',
    'Selector de fusión no disponible': '混合模式選擇器無法使用',
    'Este navegador no puede descomprimir datos IPBZ': '此瀏覽器無法解壓縮 IPBZ 資料',
    'Leyendo el código QR de la imagen…': '正在讀取圖片中的 QR 碼…', 'No se pudo leer el QR': '無法讀取 QR 碼',
    'Código no válido': '代碼無效',
    'La cámara no está disponible en este navegador. Usa «Elegir imagen».': '此瀏覽器無法使用相機。請使用「選擇圖片」。',
    'Abriendo la cámara…': '正在開啟相機…', 'Apunta el código QR dentro del recuadro…': '請將 QR 碼對準框內…',
    'No se pudo abrir la cámara. Revisa el permiso del navegador o elige una imagen.': '無法開啟相機。請檢查瀏覽器權限或選擇圖片。',
    'No se pudo generar el QR': '無法產生 QR 碼', 'No se pudo generar el PNG del QR': '無法產生 QR 的 PNG',
    'QR guardado como PNG': 'QR 已儲存為 PNG', 'No se pudo descargar el QR': '無法下載 QR',
    'Empuja, pellizca, expande, gira o restaura los píxeles de la capa activa.': '推擠、捏合、擴張、旋轉或還原使用中圖層的像素。',
    'Borra el interior del lazo dibujado a mano alzada.': '清除手繪套索內部。',
    'Clona desde una zona desplazada que acompaña al puntero.': '從跟隨游標的偏移區域複製。',
    'Clona siempre desde el mismo punto de origen fijado al empezar.': '一律從開始時固定的原點複製。',
    'Desplaza el origen de copia con el trazo.': '隨筆觸移動複製來源。', 'Objetivo: lienzo completo': '目標：完整畫布',
    'Transformación aplicada': '已套用變形', 'Transformación cancelada': '已取消變形',
    'Maniquí': '人偶', 'Maniquí (corriendo)': '人偶（跑步）', 'Maniquí (saltando)': '人偶（跳躍）',
    'OBJ sin geometría': 'OBJ 沒有幾何資料', 'La pose solo está disponible para maniquíes.': '姿勢僅適用於人偶。',
    'Sin objetos': '沒有物件', 'Selecciona una capa 3D': '請選擇 3D 圖層', 'Objeto añadido:': '已新增物件：',
    'Cálida': '暖色', 'Fría': '冷色', 'Acción no disponible': '動作無法使用',
    'PNG exportado sin desenfoque:': '已匯出無模糊 PNG：', 'No se pudo exportar PNG': '無法匯出 PNG',
    'Sin tableta seleccionada': '未選擇繪圖板', 'motor no listo': '引擎尚未就緒',
    'WebHID no disponible en este navegador': '此瀏覽器不支援 WebHID', 'Dispositivo HID': 'HID 裝置',
    'No se pudo consultar WebHID': '無法查詢 WebHID', 'Aplicación móvil Krea': 'Krea 行動應用程式',
    'Teléfono': '手機', 'Táctil (': '觸控（', 'Sin lápiz/HID detectado aún': '尚未偵測到觸控筆／HID',
    'No se pudo crear el archivo en Descargas': '無法在「下載」資料夾建立檔案', 'No se pudo guardar ': '無法儲存 ',
    'No se pudo leer el archivo para guardarlo': '無法讀取檔案以儲存',
    'días hasta la primera versión': '天至首個版本', 'días invertidos hasta la última Alfa-estable': '天投入至最新穩定測試版',
    'Creada el': '建立於', 'Primera versión:': '首個版本：', 'Última Alfa-estable:': '最新穩定測試版：',
    'días': '天', 'invertidos': '投入', 'Alpha': '測試版', 'alpha': '測試版'
  });

  // Contenido de novedades en chino para la variante china
  try {
    if (window.KreaChangelog && Array.isArray(window.KreaChangelog.items)) {
      window.KreaChangelog.items.splice.apply(window.KreaChangelog.items, [0, window.KreaChangelog.items.length].concat([
        ['主要介面與繪圖工具', 'Krea 是 100% 本機的繪圖與插畫應用程式，支援 Windows、Linux、Android、macOS 與 iOS，無廣告、無遙測、無強制帳號。'],
        ['筆刷與圖層', '提供多種筆刷、橡皮擦、填色、套索、選取、圖層、混合模式、遮色片、調整圖層與向量圖層。'],
        ['動畫與像素藝術', '支援影格動畫、洋蔥皮、時間軸、Sprite 動畫、像素藝術、GIF 與 Sprite 表匯出。'],
        ['文字、變形與濾鏡', '包含可編輯文字、變形、透視、濾鏡、色彩調整、材質與 3D 圖層。'],
        ['Google Drive 備份', '可選用 Google Drive 備份，透過 drive.file 權限只存取 Krea 建立的備份檔案。'],
        ['繁體中文版', '本版本提供台灣繁體中文（zh-TW）與香港繁體中文／粵語（zh-HK）介面。']
      ]));
    }
  } catch (e) {}

  // Diccionario de respaldo palabra por palabra (para etiquetas compuestas,
  // nombres de pinceles, filtros y textos generados dinámicamente).
  var WORD_PAIRS = (
    'del=的|px=像素|ms=毫秒|bg=背景|ld=低畫質|sd=標準畫質|de=|la=|el=|los=|las=|un=|una=|al=|lo=|se=|le=|les=|su=|tu=你的|mi=我的|es=是|son=是|en=於|y=與|o=或|a=|para=用於|por=依|con=與|sin=無|no=不|sí=是|si=如果|ni=也不|ya=已|este=此|esta=此|ese=該|esa=該|otro=其他|otra=其他|estab=穩定|clic=點擊|suave=柔和|cambiar=變更|borrador=橡皮擦|animación=動畫|para=用於|galería=畫廊|lápiz=觸控筆|pausar=暫停|temblor=抖動|con=與|inicio=起始|lienzo=畫布|opacidad=不透明度|selector=選擇器|tecla=按鍵|tableta=繪圖板|botón=按鈕|usar=使用|lista=列表|grosor=粗細|final=結束|los=的|acción=動作|fino=細|sin=無|trazo=筆觸|mayús=Shift|primario=主要|sombra=陰影|vectorial=向量|elegir=選擇|código=代碼|una=一個|derecho=右側|secundario=次要|tamaño=尺寸|presión=壓力|tipo=類型|personalizado=自訂|color=顏色|doble=雙重|textura=紋理|selección=選取範圍|referencia=參考|resolución=解析度|paleta=調色盤|atajo=快捷鍵|transformación=變形|luz=光線|las=的|puntos=點|difuminado=柔邊|repetir=重複|agua=水|ajuste=調整|fina=細|cera=蠟|capa=圖層|vista=檢視|sprites=精靈圖|este=此|punto=點|arrastra=拖曳|carpeta=資料夾|desenfoque=模糊|centro=中心|fortaleza=強度|fondo=背景|borde=邊緣|por=依|ajustes=設定|punta=筆尖|velocidad=速度|ancho=寬度|seca=乾|usa=使用|lazo=套索|forma=形狀|curva=曲線|cámara=相機|objeto=物件|que=的|sistema=系統|cursor=游標|botones=按鈕|restablecer=重設|duración=長度|lineal=線性|estilo=風格|rayas=條紋|marco=畫框|licuar=液化|fase=相位|base=基礎|dispositivo=裝置|barra=工具列|teclado=鍵盤|asignar=指派|veces=次|longitud=長度|fin=結束|mezcla=混合|arrastre=拖曳|plano=平頭|transparente=透明|ruido=雜訊|manuscrito=原稿|pixelado=像素化|hasta=至|vídeo=影片|pluma=筆|nombre=名稱|desde=從|columnas=欄|cruz=十字|cada=每個|puedes=可以|interior=內部|previa=預覽|pincel=筆刷|mínimo=最小|máximo=最大|fijo=固定|pastel=粉彩|plana=平筆|tiza=粉筆|grano=顆粒|papel=紙張|estrellas=星星|valor=數值|dedos=手指|estabilizador=穩定器|inteligente=智慧|simetría=對稱|gradación=漸層|píxeles=像素|huecos=空隙|sans=無襯線|new=新|importar=匯入|como=如|desplazamiento=位移|prueba=測試|buscar=搜尋|espaciado=間距|anchura=寬度|desvanecer=淡化|inicial=初始|humedad=濕度|inclinación=傾斜|contorno=輪廓|seleccionado=已選取|rueda=色輪|inferior=下|girar=旋轉|capas=圖層|tiempo=時間|constante=固定|toca=輕觸|exportar=匯出|imagen=圖片|relativo=相對|mover=移動|movimiento=移動|más=更多|dibujo=繪圖|dentro=內部|menú=選單|cielo=天空|nodos=節點|cierra=關閉|absoluto=絕對|ffffff=FFFFFF|vertical=直向|herramientas=工具|todo=全部|atajos=快捷鍵|táctil=觸控|guarda=儲存|comando=指令|audio=音訊|aquí=這裡|proyecto=專案|texto=文字|ocultar=隱藏|antialias=平滑邊緣|duro=硬|obra=作品|ondeado=波浪|onda=波浪|cuadrada=方形|bordes=邊緣|grafito=石墨|blando=軟|vectores=向量|intenso=強烈|granular=顆粒狀|acuarelable=可水彩化|brillante=明亮|cremoso=奶油狀|seco=乾|corazones=愛心|semitono=半色調|letras=字母|ajusta=調整|piel=皮膚|superior=上|manga=漫畫|activa=啟用|real=真實|bézier=貝茲|regla=尺規|animado=動畫|speedpaint=速繪|posición=位置|interpolación=插值|objetivo=目標|división=分割|deshacer=復原|nodo=節點|reconocimiento=辨識|perfil=設定檔|imétrico=等角|negro=黑色|horizontal=水平|ver=檢視|herramienta=工具|interfaz=介面|normal=正常|detectar=偵測|expresskeys=ExpressKeys|configura=設定|físicos=實體|elige=選擇|emite=送出|archivos=檔案|filtros=濾鏡|acciones=動作|último=最後|trazos=筆觸|cebolla=洋蔥皮|pasado=過去|futuro=未來|lote=批次|hoja=圖集|claro=淺色|partícula=粒子|acelerar=加速|lunares=圓點|ángulo=角度|empujar=推擠|pellizcar=捏合|expandir=擴張|remolino=漩渦|intensidad=強度|rectangular=矩形|margen=邊距|entre=之間|altura=高度|teclas=按鍵|cuadrado=方形|historia=歷史|ignorar=忽略|grueso=粗|redondo=圓頭|tinta=墨水|china=中國|intensa=強烈|azul=藍色|tono=色相|hacer=製作|ampliar=放大|área=區域|contraer=收縮|completa=完整|método=方法|tarde=延遲|anterior=上一個|desvanecido=淡化|sobre=在|cuadro=畫框|ventana=視窗|paralela=平行|concéntrica=同心|warp=扭曲|orden=順序|círculo=圓形|suelo=地面|límite=限制|archivo=檔案|georgia=Georgia|times=Times|roman=Roman|courier=Courier|verdana=Verdana|impact=Impact|comic=Comic|contenido=內容|guardan=儲存|historial=歷史|gesto=手勢|segundos=秒|cuentagotas=滴管|muestra=顯示|izquierda=左|marca=標記|emergente=彈出|ibispaint=ibisPaint|después=之後|fila=列|puntero=游標|gráfica=繪圖板|mientras=同時|abrir=開啟|permisos=權限|micrófono=麥克風|imágenes=圖片|personalizados=自訂|navegador=瀏覽器|blanco=白色|carpetas=資料夾|reproducir=播放|mostrar=顯示|derecha=右|bloqueo=鎖定|pestañas=分頁|categorías=分類|editor=編輯器|edición=編輯|reproducción=播放|pieles=材質|primera=第一|última=最後|convertir=轉換|puede=可以|ping=Ping|pong=Pong|conteo=計數|líneas=線條|automática=自動|sangrado=出血|plantilla=範本|indexada=索引|partículas=粒子|dispersión=分散|diamante=菱形|fotogramas=影格|goma=橡皮擦|fotograma=影格|dibujar=繪圖|perfect=完美|coordenadas=座標|píxel=像素|favorito=最愛|flujo=流量|suaves=柔和|impasto=厚塗|carboncillo=炭筆|boceto=草稿|pen=筆|cómic=漫畫|entintador=勾線|escolar=學生|flexible=彈性|difuso=柔焦|ligero=輕盈|degradada=漸層|densa=濃密|ligera=輕盈|húmedo=濕潤|difuminada=柔邊|lavada=水洗|empaste=厚塗|paisaje=風景|espeso=濃稠|cerda=鬃毛|óleo=油畫|retrato=人像|arena=沙紋|madera=木紋|pared=牆面|piedra=石紋|metálica=金屬|orgánica=有機|punteada=點狀|rayada=線狀|damero=棋盤|destellos=閃光|flores=花朵|cruzada=交叉|aura=光環|bruma=薄霧|chispas=火花|fugaces=瞬逝|fuego=火焰|humo=煙霧|lluvia=雨滴|nieve=雪花|arcoíris=彩虹|eléctrico=電光|gruesa=粗|inglesa=英式|grasa=油性|pastosa=膏狀|texturizada=有紋理|marrón=棕色|rojo=紅色|sepia=復古|verde=綠色|rombo=菱形|saturación=飽和度|esmeralda=祖母綠|pizarra=石板|anime=動漫|atardecer=日落|sakura=櫻花|retro=復古|tierra=大地|joyas=寶石|bosque=森林|cyberpunk=賽博龐克|dulce=甜美|recuadro=方框|cromática=色彩|está=是|varita=魔法棒|copia=複製|forzar=強制|atenuación=淡化|cerrar=關閉|crea=建立|recta=直線|repeticiones=重複|reglas=尺規|obras=作品|secuencia=序列|regresar=返回|guardar=儲存|ventanas=視窗|trabajo=工作|captura=擷取|promedio=平均|bilineal=雙線性|vecino=鄰近|cercano=最近|alrededor=周圍|interno=內部|completo=完整|suavidad=平滑|ese=該|lado=側|exterior=外部|paso=步驟|fuente=字型|ambiental=環境|pintar=繪製|dilatación=擴張|hueco=空隙|debajo=下方|específica=特定|intención=意圖|renderizado=渲染|perceptual=感知|compensación=補償|guardará=會儲存|serif=襯線|esta=此|otro=其他|importación=匯入|servidores=伺服器|transparentes=透明|conserva=保留|fuera=外部|rotación=旋轉|gestos=手勢|funcionan=運作|pantallas=螢幕|táctiles=觸控|fija=固定|externo=外部|abajo=下方|columna=欄|flotante=浮動|izquierdo=左|reordenar=重新排序|contenidos=內容|exportación=匯出|aplica=套用|sensibilidad=靈敏度|dedo=手指|celda=儲存格|ratón=滑鼠|según=依|externa=外部|desbloquear=解鎖|probar=測試|asigna=指派|signos=符號|comandos=指令|física=實體|elegirla=選擇它|dejarlo=保留它|asígnale=指派給它|detectándola=偵測它|normalmente=通常|hace=做|falta=缺少|usas=使用|grabar=錄製|usan=使用|acceso=存取|comprobando=檢查中|almacenamiento=儲存空間|profesionales=專業|añade=新增|paletas=調色盤|intercambiar=交換|clip=片段|pantalla=螢幕|importa=匯入|editable=可編輯|ppp=PPP|tiene=有|navegación=導覽|alfa=Alpha|combinación=組合|semitonos=半色調|visualización=視覺化|lotes=批次|vez=次|unidad=單位|monocromo=單色|personalizada=自訂|ayuda=說明|salida=輸出|pinta=繪製|aspecto=外觀|sellos=印章|matriz=矩陣|perspectiva=透視|extremo=端點|sello=印章|categoría=分類|simple=簡單|bosquejo=草稿|efectos=效果|estrella=星星|pentagrama=五角星|hexagrama=六角星|parámetros=參數|rápida=快速|tablero=面板|ondas=波紋|aros=圓環|patrón=圖案|eab=EAB|exacto=精確|selecciona=選取|rango=範圍|bucle=循環|alternar=切換|siguiente=下一個|especial=特殊|cambio=變更|objetos=物件|elemento=元素|mangos=控制點|llenar=填滿|relleno=填色|degradado=漸層|configurar=設定|alto=高度|material=材質|escribe=輸入|deslizar=滑動|filtro=濾鏡|cuenta=帳戶|ffd=FFD|guardados=已儲存|empezar=開始|mantén=按住|cambian=變更|único=唯一|suavizado=平滑|fav=最愛|ondo=圓頭|firme=穩固|digital=數位|carbón=碳筆|graso=油性|maru=丸|saji=匙|media=中|artística=藝術|naranja=橘色|violeta=紫色|hex=十六進位|deslizador=滑桿|usarlo=使用它|añadir=新增|nueva=新增|espacios=空間|pellizca=捏合|dos=兩|tablet=繪圖板|despejar=清除|gama=範圍|crear=建立|selecciones=選取範圍|rect=矩形|redondeado=圓角|varios=多個|intro=Enter|primero=第一|cúbica=立方|trabaja=運作|circular=圓形|radial=放射|espejo=鏡像|cubo=立方體|divisiones=分割|multiplican=倍增|guía=參考線|empaquetar=封裝|atlas=圖集|película=影片|respaldo=備份|original=原始|malla=網格|operación=操作|horizonte=地平線|anclar=固定|manijas=把手|esquinas=角落|medios=中間|rectángulos=矩形|mueven=移動|uniforme=均勻|paralelogramo=平行四邊形|gira=旋轉|candado=鎖|ancla=錨點|cambios=變更|mantienen=保持|pueden=可以|seleccionar=選取|pose=姿勢|zonas=區域|antes=之前|inundar=填滿|rellena=填滿|internos=內部|llenado=填滿|continuo=連續|seleccionadas=已選取|materiales=材質|añaden=新增|escanea=掃描|copiar=複製|pegar=貼上|rotar=旋轉|centrado=置中|reduces=減少|recorta=裁切|quede=留下|transformaciones=變形|ción=動作|indicador=指示器|mantiene=保持|tomar=擷取|lateral=側邊|desplazable=可捲動|teléfono=手機|tema=主題|principal=主要|rápido=快速|rápidos=快速|cancelar=取消|aplicar=套用|confirmar=確認|plegar=收合|vectoriales=向量|segmento=線段|mantener=保持|manejadores=控制點|simétricos=對稱|terminar=完成|mágica=魔法|segundo=第二|ordenar=排序|tocar=輕觸|frente=前方|cruceta=十字|centrar=置中|todas=全部|divide=分割|cuadrícula=格線|número=編號|desactivar=停用|menús=選單|bloquear=鎖定|editas=編輯|origen=來源|secciones=區段|actual=目前|pueden=可以|usarse=使用|quieres=想要|registrar=登錄|estado=狀態|usando=使用中|predeterminado=預設|triángulo=三角形|disco=圓盤|campo=場|ranking=排行榜|dibujos=畫作|subidos=已上傳|múltiple=多重|marcar=標記|activo=啟用|grado=程度|dureza=硬度|brillo=亮度|distancia=距離|renombrar=重新命名|suéltala=放開它|meterla=放入|confirmar=確認|filtro=濾鏡|elemento=元素|material=材質|texturas=紋理|contraste=對比|saturación=飽和度|temperatura=色溫|exposición=曝光|vibración=自然飽和度|claridad=清晰度|sombras=陰影|luces=亮部|medios=中間調|curvas=曲線|niveles=色階|umbral=閾值|posterizar=海報化|invertir=反轉|desenfocar=模糊|enfocar=銳利化|nitidez=銳利度|relieve=浮雕|bajorrelieve=淺浮雕|contorno=輪廓|bruma=薄霧|destello=閃光|resplandor=光暈|halo=光環|viñeta=暗角|grano=顆粒|ruido=雜訊|pixelar=像素化|mosaico=馬賽克|facetas=切面|ondulación=波動|expansión=擴張|separación=分離|gradación=漸層|paralela=平行|concéntrica=同心|enfoque=對焦|desenfoque=模糊|movimiento=移動|radial=放射|giro=旋轉|satinado=緞面|relieves=浮雕|contornos=輪廓|bordes=邊緣|extensión=延伸|erosión=侵蝕|difusión=擴散|textura=紋理|acuarela=水彩|pincelada=筆觸|óleo=油畫|pastel=粉彩|tiza=粉筆|carbón=碳筆|lápiz=鉛筆|rotulador=馬克筆|plumilla=沾水筆|pluma=筆|marcador=馬克筆|pincel=筆刷|brocha=畫筆|espátula=畫刀|aerógrafo=噴槍|caligrafía=書法|neón=霓虹|trama=網點|cómic=漫畫|manga=漫畫|anime=動漫|retrato=人像|paisaje=風景|acuarela=水彩|tinta=墨水|goma=橡皮擦|crema=乳霜|arena=沙紋|madera=木紋|mármol=大理石|papel=紙張|lienzo=畫布|piedra=石紋|metal=金屬|plástico=塑膠|vidrio=玻璃|agua=水|fuego=火焰|humo=煙霧|nube=雲|cielo=天空|lluvia=雨滴|nieve=雪花|flor=花朵|flores=花朵|hoja=葉子|hojas=葉子|bosque=森林|montaña=山|mar=海洋|océano=海洋|río=河流|desierto=沙漠|arena=沙|noche=夜晚|día=白天|atardecer=日落|amanecer=日出|sakura=櫻花|esmeralda=祖母綠|azul=藍色|rojo=紅色|verde=綠色|amarillo=黃色|naranja=橘色|morado=紫色|violeta=紫色|rosa=粉紅色|marrón=棕色|negro=黑色|blanco=白色|gris=灰色|dorado=金色|plateado=銀色|cálido=暖色|frío=冷色|cálida=暖色|fría=冷色|oscuro=深色|claro=淺色|zoom=縮放|sprite=精靈圖|sprites=精靈圖|pixel=像素|art=藝術|expresskeys=繪圖板按鍵|ibispaint=繪圖軟體|línea=線條|lineas=線條|linea=線條|cromo=色度|personalización=個人化|visual=視覺|pequeños=小|sugerir=建議|procesamiento=處理|etiqueta=標籤|mensaje=訊息|sonido=聲音|miniatura=縮圖|afecta=影響|canvas=畫布|elijas=選擇|exportados=已匯出|ayudas=說明|deshabilitar=停用|corrige=修正|donde=其中|aparece=顯示|respecto=關於|suma=總和|demás=其他|situación=情況|conecta=連接|ella=它|rechazo=拒絕|palma=手掌|lápices=觸控筆|compatibles=相容|tacto=觸控|etc=等|necesitas=需要|físico=實體|escáner=掃描器|cuando=當|tú=你|eliges=選擇|acepta=接受|revisa=檢查|concede=授予|requiere=需要|peligrosos=危險|piden=要求|diálogo=對話框|abren=開啟|seguro=安全|libre=自由|agregada=已新增|desactiva=停用|arriba=上方|depende=取決於|redimensionar=調整尺寸|automático=自動|memoria=記憶體|abierto=已開啟|abre=開啟|aclara=提亮|activada=已啟用|adelgaza=變細|admite=支援|afectan=影響|aleatorio=隨機|alineación=對齊|ambos=兩者|aporta=提供|app=應用程式|apunta=對準|arcos=弧線|arrastrando=拖曳中|ase=|automáticamente=自動地|basado=基於|bloqueable=可鎖定|buscador=搜尋器|cabecera=標題列|calidad=品質|cantidad=數量|capturar=擷取|cargado=已載入|cartel=海報|combinar=合併|comparten=分享|compatible=相容|completado=已完成|conexión=連線|configuración=設定|continú=繼續|conversión=轉換|convertirá=會轉換|convierte=轉換|copias=副本|cualquier=任何|cuentas=帳戶|cuerpo=主體|datos=資料|descargan=下載|desea=想要|desinstalar=解除安裝|desviación=偏差|detectada=已偵測|detectarla=偵測它|dibujes=繪製|directamente=直接|discretas=離散|disminuir=減少|dividir=分割|durante=期間|edito=編輯|efecto=效果|elíptica=橢圓|engrosa=加粗|ensancha=加寬|entrada=輸入|escanear=掃描|espacio=空間|estas=這些|exportarlos=匯出它們|foto=照片|fuentes=字型|fuerza=強制|función=功能|fusión=混合|graba=錄製|ha=已|hacia=朝向|has=已|importadas=已匯入|importado=已匯入|importarlos=匯入它們|inch=英吋|incluir=包含|incluye=包含|incrustado=內嵌|independiente=獨立|indexeddb=本機資料庫|información=資訊|insertar=插入|intelectual=智慧|intensifica=增強|largo=長|lee=讀取|levantar=抬起|listo=完成|límites=限制|menos=較少|mide=測量|miniaturas=縮圖|mueve=移動|necesario=必要|numeradas=編號|ofrece=提供|opac=不透明度|opcional=選用|opciones=選項|orienta=定向|papelera=垃圾桶|pega=貼上|pegado=已貼上|pestañ=分頁|plegables=可收合|polígonos=多邊形|porcentaje=百分比|posiciones=位置|predicción=預測|preferida=偏好|preferido=偏好|presets=預設|propiedad=財產|propios=自有|publicidad=廣告|rasterizar=點陣化|realizada=已完成|reconoce=辨識|recorte=裁切|recuperable=可復原|recursos=資源|red=網路|redondez=圓度|referencias=參考|reintentar=重試|reparten=分配|repetición=重複|repintar=重繪|repite=重複|rodea=環繞|ruta=路徑|sale=離開|seguridad=安全|separar=分離|signo=符號|siguiendo=跟隨|sobrepasar=超過|suaviza=平滑|suelta=放開|suman=合計|tasa=速率|tienes=你有|tiñ=染色|todaví=尚|tolerancia=容差|tomando=取用|transición=過渡|transparentar=透明化|tumbar=放倒|tutoriales=教學|usará=會使用|utilizar=使用|vincular=綁定|viñetas=分鏡|volver=返回|óvalos=橢圓|fotograma=影格|fotogramas=影格|keyframe=關鍵影格|keyframes=關鍵影格|exportar=匯出|importar=匯入|ajustar=調整|aplicar=套用|cancelar=取消|confirmar=確認|seleccionar=選取|dibujar=繪圖|guardar=儲存|eliminar=刪除|duplicar=複製|mover=移動|rotar=旋轉|voltear=翻轉|recortar=裁切|redimensionar=調整尺寸|restablecer=重設|deshacer=復原|rehacer=重做|reproducir=播放|pausar=暫停|detener=停止|grabar=錄製|compartir=分享|descargar=下載|exportar=匯出|importar=匯入|imprimir=列印|cerrar=關閉|abrir=開啟'
  );
  var WORDS = {};
  WORD_PAIRS.split('|').forEach(function (p) { var i = p.indexOf('='); if (i > 0) WORDS[p.slice(0, i)] = p.slice(i + 1); });

  // Palabras que se conservan por ser marcas, formatos o términos técnicos universales
  var KEEP = { krea: 1, google: 1, drive: 1, gmail: 1, png: 1, jpeg: 1, jpg: 1, webp: 1, dpi: 1, fps: 1, rgb: 1, rgba: 1, hsl: 1, hsv: 1, lld: 1, ld: 1, sd: 1, '2k': 1, hd: 1, psd: 1, gif: 1, svg: 1, xml: 1, html: 1, css: 1, js: 1, json: 1, zip: 1, pdf: 1, android: 1, ios: 1, macos: 1, windows: 1, linux: 1, webhid: 1, pointerevent: 1, tiltx: 1, tilty: 1, ctrl: 1, shift: 1, alt: 1, esc: 1, enter: 1, shift: 1, expresskeys: 1, ibispaint: 1, flipaclip: 1, a4: 1, a5: 1, b4: 1, b5: 1, ppp: 1, exr: 1, hdr: 1, icc: 1, srgb: 1, ai: 1, on: 1, off: 1, ok: 1, url: 1, usb: 1, hid: 1, qr: 1, gpu: 1, cpu: 1, fx: 1, dx: 1, msaa: 1, ldl: 1 };
  function applyWords(str) {
    str = str.replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}/g, function (w) {
      var lw = w.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(WORDS, lw)) return WORDS[lw];
      if (KEEP[lw]) return w;
      var alt = lw.replace(/es$/, '').replace(/s$/, '').replace(/a$/, 'o');
      if (Object.prototype.hasOwnProperty.call(WORDS, alt)) return WORDS[alt];
      return w;
    });
    str = str.replace(/\b(y|o|a|e|u)\b/gi, function (m) {
      var l = m.toLowerCase();
      if (l === 'y') return '與';
      if (l === 'o') return '或';
      return '';
    });
    return str;
  }

  Object.assign(W, {
    'Aún no hay proyectos guardados. Toca «Nuevo lienzo» para empezar a dibujar.': '尚無儲存的專案。輕觸「新畫布」開始繪圖。',
    'Pincel: mantén pulsado y arrastra. Las teclas [ y ] cambian el tamaño.': '筆刷：按住並拖曳。按 [ 和 ] 鍵可變更尺寸。',
    'Pincel Pixel': '像素筆刷', 'Único pincel del modo Pixel Art': '像素藝術模式的唯一筆刷',
    'Pixel-perfect (sin antialias ni suavizado)': '像素完美（無反鋸齒與平滑）',
    'Lápiz duro cuadrado · coordenadas a píxel · sin presión, temblor ni patrón': '方形硬鉛筆 · 像素座標 · 無壓力、抖動與圖案',
    'En línea': '線上', 'Historia': '歷史', 'Favorito': '最愛', 'Quitar fav.': '移除最愛', 'Quitar carpeta': '移除資料夾',
    'Ajustes del pincel': '筆刷設定', 'Desvanecer': '淡化', 'Temblor': '抖動', 'Tipo': '類型',
    'Ajuste de presión': '壓力調整', 'Ajuste de velocidad': '速度調整', 'Ajuste de inclinación': '傾斜調整',
    'Estabilizador y flujo': '穩定器與流量', 'Antialias (bordes suaves)': '反鋸齒（平滑邊緣）',
    'Grosor fijo (ignorar presión)': '固定粗細（忽略壓力）', 'Importar código QR del pincel': '匯入筆刷 QR 碼',
    'Exportar código QR del pincel': '匯出筆刷 QR 碼', 'Mezcla de color': '顏色混合', 'Estilo de pincel': '筆刷風格',
    'Tipo de pincel': '筆刷類型', 'Forma del desenfoque': '模糊形狀', 'Forma de la punta': '筆尖形狀',
    'Presión del lápiz': '觸控筆壓力', 'Presión - Difuminado': '壓力－柔邊', 'Inclinación del lápiz': '觸控筆傾斜',
    'Opacidad del patrón': '圖案不透明度', 'Grosor del inicio': '起始粗細', 'Grosor del final': '結束粗細',
    'Opacidad de inicio': '起始不透明度', 'Opacidad de fin': '結束不透明度', 'Longitud del inicio': '起始長度',
    'Longitud de inicio': '起始長度', 'Longitud del final': '結束長度', 'Posición del temblor': '抖動位置',
    'Grosor del temblor': '抖動粗細', 'Opacidad del temblor': '抖動不透明度', 'Espaciado del temblor': '抖動間距',
    'Ángulo del temblor': '抖動角度', 'Tono del temblor': '抖動色相', 'Brillo del temblor': '抖動亮度',
    'Tamaño de sombra': '陰影尺寸', 'Ángulo de sombra': '陰影角度', 'Lineal': '線性', 'Ondeado': '波浪',
    'Redonda': '圓形', 'Cuadrada': '方形', 'Puntos': '點', 'Agua': '水', 'Doble': '雙重', 'Mono': '單色',
    'Humedad': '濕度', 'Arrastre': '拖曳', 'Grosor mínimo': '最小粗細', 'Grosor máximo': '最大粗細',
    'Ajuste de sombra': '陰影調整', 'Ajuste de ángulo': '角度調整', 'Ángulo inicial': '初始角度'
  });

  Object.assign(W, {
    'Capa de selección': '選取範圍圖層',
    'Capa de selección activa (toca para quitar la selección)': '使用中的選取範圍圖層（輕觸以取消選取）',
    'Capa de selección: no seleccionado': '選取範圍圖層：未選取',
    'Capa de selección: usa Marco, Lazo o Varita para seleccionar': '選取範圍圖層：使用畫框、套索或魔法棒選取',
    'Quitar selección': '取消選取', 'Selección eliminada': '已清除選取範圍',
    'Mostrar al hacer zoom': '縮放時顯示',
    'Pellizca con dos dedos para ampliar hasta el píxel y girar. En PC: rueda para zoom y Mayús + rueda para girar.': '雙指捏合可放大至像素並旋轉。在電腦上：滾輪縮放，Shift + 滾輪旋轉。',
    'Arrastra para dibujar. En Curva Bézier y Polilínea, toca varios puntos y pulsa Intro o toca el primero para cerrar. Con 4 puntos, Curva Bézier crea una curva cúbica; Pluma vectorial trabaja en una capa vectorial.': '拖曳即可繪圖。在貝茲曲線與折線中，輕觸多個點並按 Enter 或輕觸第一個點以閉合。4 個點時，貝茲曲線會建立三次曲線；向量筆會在使用中的向量圖層上運作。',
    'Toca un color de la rueda para usarlo. Toca un recuadro vacío para añadir el color actual. La rueda cromática está en RVA y HSB.': '輕觸色輪上的顏色即可使用。輕觸空白方框可新增目前顏色。色輪使用 RVA 與 HSB。',
    'Usa la varita mágica, el lazo o el marco para crear una selección. Copiar sin selección copia la capa activa completa (Ctrl+C / Ctrl+V / Ctrl+X).': '使用魔法棒、套索或畫框建立選取範圍。未選取時複製會複製整個使用中圖層（Ctrl+C / Ctrl+V / Ctrl+X）。',
    'La regla de simetría duplica el trazo; la regla recta lo guía en una línea.': '對稱尺規會鏡像筆觸；直尺會讓筆觸沿直線移動。',
    'Deshabilitar la selección de capa con el cuentagotas': '停用滴管選取圖層',
    'Capa 1': '圖層 1', 'Capa 2': '圖層 2', 'Capa 3': '圖層 3'
  });

  Object.assign(W, { 'FX': '濾鏡', 'BG': '背景', 'HD': '高畫質', 'FHD': '全高畫質', 'UHD': '超高畫質' });

  var terms = Object.keys(W).sort(function (a, b) { return b.length - a.length; });
  function hasCJK(s) { return /[\u3400-\u9fff]/.test(s); }
  function applyHK(s) {
    if (!IS_HK) return s;
    for (var i = 0; i < HK_REPL.length; i++) {
      if (s.indexOf(HK_REPL[i][0]) >= 0) s = s.split(HK_REPL[i][0]).join(HK_REPL[i][1]);
    }
    return s;
  }
  function translate(s) {
    if (!s || typeof s !== 'string') return s;
    if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]/.test(s)) return s;
    if (/^\s*$/.test(s)) return s;
    var lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    var core = s.trim();
    if (!core) return s;
    var out = W[core];
    if (!out) {
      // No alterar URLs, correos ni nombres de archivo obvios
      if (/^(https?:\/\/|mailto:|www\.)/i.test(core) || /^[\w.+-]+@[\w.-]+$/.test(core)) return s;
      out = core;
      // frases/patrones primero
      for (var r = 0; r < REGEX.length; r++) out = out.replace(REGEX[r][0], REGEX[r][1]);
      // coincidencia exacta de términos largos primero
      for (var i = 0; i < terms.length; i++) {
        var es = terms[i];
        if (es.length < 3) continue;
        if (out.indexOf(es) >= 0) out = out.split(es).join(W[es]);
      }
      // Traducir palabras restantes (etiquetas compuestas, nombres de pinceles, etc.)
      out = applyWords(out);
      // si no se tradujo nada, dejar original
      if (out === core) return s;
    }
    out = applyHK(out);
    return lead + out + trail;
  }

  // Exponer para pruebas/consola
  window.KreaZh = { translate: translate, lang: IS_HK ? 'zh-HK' : 'zh-TW' };

  // Evitar traducir contenido editable, código, nombres de usuario o canvas
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, CODE: 1, PRE: 1, TEXTAREA: 1, INPUT: 1, CANVAS: 1, SVG: 1 };
  function shouldSkip(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS[el.tagName]) return true;
    if (el.isContentEditable && !(el.classList && el.classList.contains('layer-name'))) return true;
    if (el.closest && el.closest('.notranslate, [data-no-translate]')) return true;
    var ce = el.closest && el.closest('[contenteditable="true"]');
    if (ce && !(ce.classList && ce.classList.contains('layer-name'))) return true;
    return false;
  }
  function translateTextNode(node) {
    try {
      var p = node.parentElement;
      if (p && shouldSkip(p)) return;
      var v = node.nodeValue;
      if (!v || !/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]/.test(v)) return;
      var t = translate(v);
      if (t !== v) node.nodeValue = t;
    } catch (e) {}
  }
  function translateAttr(el, attr) {
    try {
      if (el.closest && el.closest('.notranslate, [data-no-translate]')) return;
      var v = el.getAttribute(attr);
      if (!v || !/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]/.test(v)) return;
      var t = translate(v);
      if (t !== v) el.setAttribute(attr, t);
    } catch (e) {}
  }
  function translateElement(el) {
    if (!el || el.nodeType !== 1) return;
    if (el.closest && el.closest('.notranslate, [data-no-translate]')) return;
    if (el.hasAttribute('placeholder')) translateAttr(el, 'placeholder');
    if (el.hasAttribute('title')) translateAttr(el, 'title');
    if (el.hasAttribute('aria-label')) translateAttr(el, 'aria-label');
    if (el.hasAttribute('alt')) translateAttr(el, 'alt');
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit' || el.type === 'reset') && el.value) {
      var tv = translate(el.value); if (tv !== el.value) el.value = tv;
    }
    if (el.shadowRoot) translateTree(el.shadowRoot);
  }
  function translateTree(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) translateTextNode(n);
      else translateElement(n);
    }
  }

  // Traducir también los diálogos nativos (alert/confirm/prompt) y mensajes nuevos
  try {
    var _alert = window.alert, _confirm = window.confirm, _prompt = window.prompt;
    window.alert = function (msg) { return _alert.call(window, translate(String(msg == null ? '' : msg))); };
    window.confirm = function (msg) { return _confirm.call(window, translate(String(msg == null ? '' : msg))); };
    window.prompt = function (msg, def) {
      var r = _prompt.call(window, translate(String(msg == null ? '' : msg)), def);
      return r;
    };
  } catch (e) {}

  function translateDocument() {
    try { translateTree(document.documentElement); } catch (e) {}
  }

  // Inyectar fuente adecuada para chino tradicional
  try {
    var st = document.createElement('style');
    st.id = 'krea-zh-style';
    st.textContent = 'html[lang^="zh"] body, html[lang^="zh"] button, html[lang^="zh"] input, html[lang^="zh"] select, html[lang^="zh"] textarea { font-family: "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Heiti TC", system-ui, sans-serif; }';
    document.head.appendChild(st);
  } catch (e) {}

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', translateDocument, { once: true });
  } else {
    translateDocument();
  }
  // Traducir también en el siguiente ciclo (apps que renderizan tras DOMContentLoaded)
  setTimeout(translateDocument, 0);
  setTimeout(translateDocument, 300);
  setTimeout(translateDocument, 1200);

  var mo = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === 'childList') {
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if (n.nodeType === 3) translateTextNode(n);
          else if (n.nodeType === 1) { translateElement(n); translateTree(n); }
        }
      } else if (m.type === 'characterData') {
        translateTextNode(m.target);
      } else if (m.type === 'attributes') {
        if (m.attributeName === 'placeholder' || m.attributeName === 'title' || m.attributeName === 'aria-label' || m.attributeName === 'alt') {
          translateAttr(m.target, m.attributeName);
        }
      }
    }
  });
  try {
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'] });
  } catch (e) {}
})();
