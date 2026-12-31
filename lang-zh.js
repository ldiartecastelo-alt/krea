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
    'Novedades de la Alpha': 'Alpha 新功能', '¡Bienvenido a la Alpha de Krea': '歡迎使用 Krea Alpha',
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
    if (hasCJK(s)) return s;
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
    if (el.isContentEditable || el.closest('[contenteditable="true"], .notranslate, [data-no-translate], .project-name, .layer-name')) return true;
    if (el.classList && (el.classList.contains('notranslate') || el.classList.contains('project-name') || el.classList.contains('layer-name'))) return true;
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
      if (shouldSkip(el)) return;
      var v = el.getAttribute(attr);
      if (!v || !/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]/.test(v)) return;
      var t = translate(v);
      if (t !== v) el.setAttribute(attr, t);
    } catch (e) {}
  }
  function translateElement(el) {
    if (!el || el.nodeType !== 1) return;
    if (shouldSkip(el)) return;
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
