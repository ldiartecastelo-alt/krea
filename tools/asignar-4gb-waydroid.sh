#!/usr/bin/env bash
# Asigna 4 GB de RAM al contenedor Waydroid (límite real de memoria) y lo aplica
# en caliente al contenedor actual, sin cerrar la app ni reiniciar Waydroid.
# Uso: sudo bash asignar-4gb-waydroid.sh
set -euo pipefail
if [ "$(id -u)" -ne 0 ]; then
  echo "Ejecuta este script con sudo: sudo bash \"$0\"" >&2
  exit 1
fi
LIMIT=4294967296   # 4 GiB
CFG=/var/lib/waydroid/lxc/waydroid/config
BASE=/usr/lib/waydroid/data/configs/config_base
CGROUP=/sys/fs/cgroup/lxc.payload.waydroid

apply_cfg() {
  local f="$1"
  [ -f "$f" ] || return 0
  cp -a "$f" "$f.bak.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
  sed -i '/^lxc\.cgroup2\.memory\.max[[:space:]]*=/d; /^lxc\.cgroup2\.memory\.swap\.max[[:space:]]*=/d' "$f"
  printf '\nlxc.cgroup2.memory.max = %s\nlxc.cgroup2.memory.swap.max = 0\n' "$LIMIT" >> "$f"
  echo "Configurado: $f"
}
apply_cfg "$CFG"
apply_cfg "$BASE"

if [ -d "$CGROUP" ]; then
  if [ -w "$CGROUP/memory.max" ]; then
    echo "$LIMIT" > "$CGROUP/memory.max" 2>/dev/null || true
    echo 0 > "$CGROUP/memory.swap.max" 2>/dev/null || true
  fi
  echo "Límite actual: $(cat "$CGROUP/memory.max" 2>/dev/null || echo '?') bytes"
  echo "Uso actual:   $(cat "$CGROUP/memory.current" 2>/dev/null || echo '?') bytes"
fi
echo "Listo. Waydroid queda limitado a 4 GB de RAM; se mantendrá en futuros reinicios."
