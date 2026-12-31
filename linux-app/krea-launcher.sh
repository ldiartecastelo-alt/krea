#!/usr/bin/env bash
# Krea para Linux · lanzador local (servidor 127.0.0.1 + navegador en modo app)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WWW="$HERE/www"
if [ ! -f "$WWW/index.html" ]; then
  echo "ERROR: no se encontró $WWW/index.html" >&2
  exit 1
fi

PY=""
for p in python3 python; do if command -v "$p" >/dev/null 2>&1; then PY="$p"; break; fi; done
if [ -z "$PY" ]; then
  echo "ERROR: Krea para Linux necesita Python 3 para su servidor local." >&2
  exit 1
fi

PORT=""
for p in $(seq 41737 41742); do
  if "$PY" - "$p" <<'PYEOF' 2>/dev/null
import socket, sys
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
try:
    s.bind(("127.0.0.1", int(sys.argv[1]))); s.close()
except OSError:
    sys.exit(1)
PYEOF
  then PORT="$p"; break; fi
done
if [ -z "$PORT" ]; then echo "ERROR: no hay puerto local libre (41737-41742)." >&2; exit 1; fi

"$PY" -m http.server "$PORT" --bind 127.0.0.1 --directory "$WWW" >/dev/null 2>&1 &
SRV_PID=$!
cleanup() { kill "$SRV_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

URL="http://127.0.0.1:$PORT/index.html?render=2d&t=$(date +%s)"
for i in $(seq 1 40); do
  if "$PY" - "$PORT" <<'PYEOF' 2>/dev/null
import socket, sys
s = socket.socket(); s.settimeout(0.3)
try: s.connect(("127.0.0.1", int(sys.argv[1]))); s.close()
except OSError: sys.exit(1)
PYEOF
  then break; fi
  sleep 0.1
done

PROFILE="${XDG_DATA_HOME:-$HOME/.local/share}/krea/perfil-navegador"
mkdir -p "$PROFILE"

BROWSER=""
for b in microsoft-edge microsoft-edge-stable google-chrome google-chrome-stable chromium chromium-browser brave-browser; do
  if command -v "$b" >/dev/null 2>&1; then BROWSER="$b"; break; fi
done

if [ -n "$BROWSER" ]; then
  "$BROWSER" --app="$URL" --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check \
    --disable-background-mode --disable-features=Translate --window-size=1440,900 >/dev/null 2>&1 &
  BPID=$!
  wait "$BPID" 2>/dev/null || true
else
  echo "Krea está disponible en: $URL"
  echo "Abriendo en el navegador predeterminado (se recomienda Chromium/Chrome/Edge para el modo app)."
  xdg-open "$URL" >/dev/null 2>&1 || true
  read -r -p "Pulsa Enter cuando termines de dibujar para cerrar Krea..." _ || true
fi
