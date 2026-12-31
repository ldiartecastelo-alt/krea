#!/usr/bin/env python3
"""Genera traducciones exactas es->zh-TW con Argos Translate + OpenCC
y las inserta en lang-zh.js entre los marcadores ARGOS_MAP_START/END.

Uso:
  .venv/bin/pip install argostranslate opencc-python-reimplemented
  .venv/bin/python tools/argos_zh.py
"""
import json
import os
import re
import sys
import time
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_PATH = Path('/tmp/opencode/argos_zh_cache.json')
HTML_LIST = Path('/tmp/opencode/html-strings.txt')
JS_LIST = Path('/tmp/opencode/js-strings.json')
LANG_JS = ROOT / 'lang-zh.js'

SP_WORDS = re.compile(r'\b(el|la|los|las|de|del|en|con|sin|por|para|que|una|un|no|sí|se|al|lo|su|más|como|pero|si|ya|es|son|este|esta|estos|estas|tu|tus|mi|mis|nuevo|nueva|abrir|cerrar|guardar|cancelar|aceptar|eliminar|añadir|editar|seleccionar|capa|capas|pincel|pinceles|color|herramienta|herramientas|ajustes|imagen|archivo|proyecto|proyectos|copiar|pegar|cortar|deshacer|rehacer|vista|zoom|texto|fondo|opacidad|grosor|tamaño|modo|error|aviso|ninguno|ninguna|todos|todas|actual|activo|inactivo|activar|desactivar|conectado|desconectado|sincronizar|respaldo|respaldos|cuenta|carpeta|dispositivo|pantalla|lienzo|selección|fotograma|fotogramas|animación|guardado|cargando|listo|hecho|toca|pulsa|arrastra|elige|escribe|mantén|usa|mostrar|ocultar|restablecer|aplicar|confirmar|volver|atrás|siguiente|anterior|continuar|hacia|desde|hasta|entre|sobre|donde|cuando|puedes|usar|nuevo|nueva)\b', re.I)
ACCENT = re.compile(r'[áéíóúñüÁÉÍÓÚÑÜ¿¡]')
SKIP_CODE = re.compile(r'^(?:https?://|mailto:|www\.|krea:|color-|[.#>]|function\s*\(|\(\)|\{|\}|\[|//|/\*)')
CODE_FRAG = re.compile(r'document\.|window\.|addEventListener|querySelector|localStorage|JSON\.|Math\.|=>|\bconst\b|\bvar\b|\blet\b|\breturn\b|\.js\b|rgba?\(|#[0-9a-fA-F]{3,8}\b')
TOKEN_RE = re.compile(r'(\$\{[^}]*\}|<[^>]+>|%[sd]|\{[0-9A-Za-z_]+\}|\n|\r|\t)')

class HtmlStrings(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = 0
        self.items = []
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.skip += 1
        for k, v in attrs:
            if k in ('placeholder', 'title', 'aria-label', 'alt') and v:
                self._add(v)
    def handle_endtag(self, tag):
        if tag in ('script', 'style') and self.skip:
            self.skip -= 1
    def handle_data(self, data):
        if self.skip:
            return
        self._add(data)
    def _add(self, value):
        t = ' '.join(value.split())
        if len(t) >= 2:
            self.items.append(t)

def collect_strings():
    items = set()
    # HTML actual
    p = HtmlStrings()
    p.feed((ROOT / 'index.html').read_text(encoding='utf-8', errors='ignore'))
    items.update(p.items)
    # Listas extraídas en pruebas anteriores
    if HTML_LIST.exists():
        raw = HTML_LIST.read_text(encoding='utf-8')
        part = raw.split('=== ATTRS ===')[0].split('=== TEXTS ===')[-1]
        for line in part.splitlines():
            line = line.strip()
            if line and not line.startswith('==='):
                items.add(line)
        if '=== ATTRS ===' in raw:
            for line in raw.split('=== ATTRS ===')[1].splitlines():
                line = line.strip()
                if line:
                    items.add(line)
    if JS_LIST.exists():
        for _, s in json.loads(JS_LIST.read_text(encoding='utf-8')):
            if isinstance(s, str):
                items.add(s.strip())
    # Cadenas limpias adicionales de los JS (frases completas, sin HTML/CSS)
    files = ['app.js','features.js','features-io.js','reskin.js','parity-tools.js','parity-text.js','parity-layers.js','parity-canvas.js','parity-brush-qr.js','features-special.js','features-transform.js','features-3d.js','pixel-art.js','drive-backup.js','changelog.js','adaptive-engine.js','native-engine.js','tablet-detect.js','android-bridge.js','sw.js']
    bad = re.compile(r'[<>{}\[\]#;\\]|^\s*(?:\$\{|var\(|--|[a-z-]+\s*:|\.|#|\(|\)|[+\-*/=])')
    for f in files:
        fp = ROOT / f
        if not fp.exists():
            continue
        src = fp.read_text(encoding='utf-8', errors='ignore')
        for m in re.finditer(r"(?:'((?:\\.|[^'\\])*)'|\"((?:\\.|[^\"\\])*)\"|`((?:\\.|[^`\\])*)`)", src):
            lit = next(g for g in m.groups() if g is not None).strip()
            if 2 <= len(lit) <= 400 and not CODE_FRAG.search(lit) and not bad.search(lit):
                items.add(lit)

    # Limpiar y filtrar probables textos en español
    existing = set()
    try:
        existing = set(json.loads(Path('/tmp/opencode/w_keys.json').read_text(encoding='utf-8')))
    except Exception:
        pass
    out = []
    for s in sorted(items, key=lambda x: -len(x)):
        if s in existing:
            continue
        if not s or len(s) > 600:
            continue
        if SKIP_CODE.match(s) or CODE_FRAG.search(s):
            continue
        if re.search(r'[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]{2,}', s) and (ACCENT.search(s) or SP_WORDS.search(s)):
            out.append(s)
    return out

def load_engine():
    try:
        from argostranslate import package, translate
        from opencc import OpenCC
    except Exception as e:
        print('ERROR: faltan dependencias en .venv:', e)
        raise
    # Asegurar paquete es -> zh
    installed = package.get_installed_packages()
    direct = any(p.from_code == 'es' and p.to_code in ('zh', 'zh-CN', 'zh-Hans') for p in installed)
    pivot = any(p.from_code == 'es' and p.to_code == 'en' for p in installed) and any(p.from_code == 'en' and p.to_code in ('zh', 'zh-CN', 'zh-Hans') for p in installed)
    has = direct or pivot
    if not has:
        print('Actualizando índice de paquetes Argos...', flush=True)
        package.update_package_index()
        avail = package.get_available_packages()
        cand = [p for p in avail if p.from_code == 'es' and p.to_code in ('zh', 'zh-CN', 'zh-Hans')]
        if not cand:
            cand = [p for p in avail if p.from_code == 'es' and 'zh' in p.to_code.lower()]
        if not cand:
            print('No hay paquete es->zh. Paquetes es disponibles:', [p.to_code for p in avail if p.from_code == 'es'])
            raise SystemExit(1)
        pkg = cand[0]
        print('Descargando modelo', pkg.from_code, '->', pkg.to_code, flush=True)
        path = pkg.download()
        package.install_from_path(path)
        translate = __import__('argostranslate.translate', fromlist=['translate'])
    cc = OpenCC('s2twp')
    return translate, cc

def translate_segments(text, translate_fn, cc, cache):
    def tr_seg(seg):
        if not seg or not re.search(r'[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]', seg):
            return seg
        key = seg
        if key in cache:
            return cache[key]
        try:
            # Argos usa 'es' -> 'zh' (simplificado); OpenCC lo pasa a tradicional Taiwán
            out = translate_fn(seg, 'es', 'zh')
        except Exception as e:
            out = seg
            print('WARN traducción:', e, file=sys.stderr)
        out = cc.convert(out).strip()
        cache[key] = out
        return out

    parts = TOKEN_RE.split(text)
    res = []
    for part in parts:
        if not part:
            continue
        if TOKEN_RE.fullmatch(part):
            res.append(part)
        else:
            # conservar espacios extremos del segmento
            lead = part[:len(part) - len(part.lstrip())]
            trail = part[len(part.rstrip()):]
            core = part.strip()
            res.append(lead + tr_seg(core) + trail)
    return ''.join(res)

def main():
    strings = collect_strings()
    print('Cadenas candidatas:', len(strings), flush=True)
    translate_mod, cc = load_engine()
    translate_fn = translate_mod.translate
    cache = {}
    if CACHE_PATH.exists():
        try:
            cache = json.loads(CACHE_PATH.read_text(encoding='utf-8'))
        except Exception:
            cache = {}
    result = {}
    unmapped = []
    t0 = time.time()
    for i, s in enumerate(strings, 1):
        out = translate_segments(s, translate_fn, cc, cache)
        if out and out != s:
            result[s] = out
        if i % 25 == 0:
            print(f'{i}/{len(strings)} ({time.time()-t0:.1f}s)', flush=True)
            CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False), encoding='utf-8')
    CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False), encoding='utf-8')
    # Actualizar lang-zh.js
    js = LANG_JS.read_text(encoding='utf-8')
    start = '/* ARGOS_MAP_START */'
    end = '/* ARGOS_MAP_END */'
    block = start + '\n  var ARGOS = ' + json.dumps(result, ensure_ascii=False, indent=0) + ';\n  ' + end
    if start in js and end in js:
        a = js.index(start)
        b = js.index(end) + len(end)
        js = js[:a] + block + js[b:]
    else:
        marker = '  // Diccionario de respaldo palabra por palabra'
        if marker not in js:
            print('No se encontró el marcador en lang-zh.js')
            sys.exit(1)
        js = js.replace(marker, '  ' + block + '\n\n' + marker, 1)
    LANG_JS.write_text(js, encoding='utf-8')
    print('Traducciones insertadas:', len(result), 'en', LANG_JS, flush=True)

if __name__ == '__main__':
    main()
