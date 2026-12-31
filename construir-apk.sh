#!/usr/bin/env bash
# Atajo desde la carpeta krea: construye el APK alpha con el empaquetador propio.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
exec bash android-apk/construir-apk.sh "$@"
