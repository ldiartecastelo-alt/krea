#!/usr/bin/env bash
# Abre Krea en localhost usando un servidor estático de Python.
set -u
cd "$(dirname "$0")"
PORT="${KREA_PORT:-8765}"
URL="http://127.0.0.1:${PORT}/"
if ! command -v python3 >/dev/null 2>&1; then
  echo "Krea necesita Python 3 para servirse en localhost (o usa cualquier servidor estático)." >&2
  exit 1
fi
python3 -m http.server "${PORT}" --bind 127.0.0.1 --directory "$PWD" >/dev/null 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT INT TERM
sleep 1
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 &
else
  echo "Abre esta dirección en tu navegador: $URL"
fi
echo "Krea está disponible en $URL (Ctrl+C para detener el servidor local)."
wait "$SERVER_PID"
