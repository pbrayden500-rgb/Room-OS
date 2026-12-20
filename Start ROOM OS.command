#!/bin/bash
set -euo pipefail
ROOMOS_PREVIEW_ROOT="$(cd -- "$(dirname -- "$0")" && pwd)"
cd "$ROOMOS_PREVIEW_ROOT"

if [ ! -x backend/.venv/bin/python ] || [ ! -f frontend/dist-pi/index.html ]; then
  echo 'ROOM OS needs its local setup first. See LOCAL_PREVIEW.md.'
  exit 1
fi

# This launcher always uses the simulated inventory, even if the parent shell
# contains settings for another ROOM OS installation.
backend/.venv/bin/python - <<'PY'
import json
from pathlib import Path
inventory = json.loads(Path('config/inventory/simulated-bedroom.json').read_text())
if not inventory.get('hubs') or any(h.get('adapter') != 'simulated' for h in inventory['hubs']):
    raise SystemExit('Preview refused: all hubs must use the simulated adapter.')
PY

export ROOMOS_HOST=127.0.0.1
export ROOMOS_PORT=8780
export ROOMOS_ALLOWED_NETWORKS='127.0.0.0/8,::1/128'
export ROOMOS_ALLOWED_HOSTS=''
export ROOMOS_ALLOWED_ORIGINS=''
export ROOMOS_DATA_DIR="$ROOMOS_PREVIEW_ROOT/backend/var/local-preview"
export ROOMOS_INVENTORY="$ROOMOS_PREVIEW_ROOT/config/inventory/simulated-bedroom.json"
export ROOMOS_ROOM="$ROOMOS_PREVIEW_ROOT/config/room/bedroom.json"
export ROOMOS_ROOM_ASSETS_DIR="$ROOMOS_PREVIEW_ROOT/frontend/room-private"
export ROOMOS_STATIC_DIR="$ROOMOS_PREVIEW_ROOT/frontend/dist-pi"
export ROOMOS_CLOCK_TRUST=host
export ROOMOS_TIMEZONE=America/New_York
export ROOMOS_LOG_LEVEL=WARNING
echo 'ROOM OS local preview: http://127.0.0.1:8780/'
echo 'All lights are simulated. Press Control-C in this window to stop.'
exec backend/.venv/bin/python -m roomos
