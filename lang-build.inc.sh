# Krea · Utilidades de compilación para variantes de idioma.
# Uso: KREA_LANG=zh-TW bash linux-app/construir-linux.sh
#      KREA_LANG=zh-HK bash windows-app/construir-windows.sh
# Sin KREA_LANG (o KREA_LANG=es) se construye la versión original en español.

krea_lang_tag() {
  case "${KREA_LANG:-es}" in
    zh-TW|zh-tw|zh_TW|zh_Hant_TW) echo "zh-TW" ;;
    zh-HK|zh-hk|zh_HK|zh_Hant_HK|zh-yue) echo "zh-HK" ;;
    *) echo "" ;;
  esac
}

krea_lang_suffix() {
  local tag
  tag="$(krea_lang_tag)"
  if [ -n "$tag" ]; then echo "-${tag}"; else echo ""; fi
}

krea_lang_patch_dir() {
  local dir="$1"
  local tag
  tag="$(krea_lang_tag)"
  if [ -n "$tag" ] && [ -f "$dir/index.html" ]; then
    python3 - "$dir/index.html" "$tag" <<'PYEOF_LANG'
import sys
p, tag = sys.argv[1], sys.argv[2]
s = open(p, encoding='utf-8').read()
s = s.replace('<html lang="es">', '<html lang="%s">' % tag, 1)
open(p, 'w', encoding='utf-8').write(s)
PYEOF_LANG
  fi
}
