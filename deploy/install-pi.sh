#!/bin/bash
# PROPOSED: first installation only; not run on a Pi. See PI_INSTALL.md.
set -euo pipefail
if [[ $(uname -s) != Linux || $(uname -m) != aarch64 ]] ||
   ! grep -q 'Raspberry Pi' /proc/device-tree/model 2>/dev/null; then
  echo 'Run this on a Raspberry Pi with 64-bit Raspberry Pi OS.' >&2; exit 1
fi
if [[ $EUID != 0 ]]; then echo 'Run with sudo after reviewing PI_INSTALL.md.' >&2; exit 1; fi
ROOMOS_UV=${1:?Pass the absolute path to the uv executable}
[[ "$ROOMOS_UV" = /* && -x "$ROOMOS_UV" ]] || { echo 'uv must be an absolute executable path.' >&2; exit 1; }
ROOMOS_SOURCE=$(cd -- "$(dirname -- "$0")/.." && pwd)
[[ ! -e /opt/room-os/current && ! -L /opt/room-os/current && ! -e /etc/room-os/room-os.env ]] || {
  echo 'An installation already exists. Stop here; this script does not overwrite it.' >&2; exit 1;
}
test -f "$ROOMOS_SOURCE/frontend/dist-pi/index.html"
test -f "$ROOMOS_SOURCE/backend/uv.lock"
python3 - "$ROOMOS_SOURCE/config/inventory/simulated-bedroom.json" <<'PY'
import json, sys
inventory = json.load(open(sys.argv[1]))
if not inventory['hubs'] or any(h['adapter'] != 'simulated' for h in inventory['hubs']):
    raise SystemExit('This installation supports simulated adapters only.')
PY
id roomos >/dev/null 2>&1 || useradd --system --user-group --home-dir /var/lib/room-os --shell /usr/sbin/nologin roomos
ROOMOS_RELEASE="/opt/room-os/releases/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$ROOMOS_RELEASE/backend" "$ROOMOS_RELEASE/frontend"
cp -R "$ROOMOS_SOURCE/backend/src" "$ROOMOS_RELEASE/backend/"
cp "$ROOMOS_SOURCE/backend/pyproject.toml" "$ROOMOS_SOURCE/backend/uv.lock" "$ROOMOS_SOURCE/backend/README.md" "$ROOMOS_RELEASE/backend/"
mkdir -p "$ROOMOS_RELEASE/config"
cp -R "$ROOMOS_SOURCE/config/inventory" "$ROOMOS_SOURCE/config/room" "$ROOMOS_RELEASE/config/"
cp -R "$ROOMOS_SOURCE/frontend/dist-pi" "$ROOMOS_RELEASE/frontend/"
UV_PROJECT_ENVIRONMENT="$ROOMOS_RELEASE/venv" "$ROOMOS_UV" sync --frozen --no-dev --no-editable --python /usr/bin/python3 --project "$ROOMOS_RELEASE/backend"
chmod -R a+rX "$ROOMOS_RELEASE"
ln -s "$ROOMOS_RELEASE" /opt/room-os/current
install -d -o roomos -g roomos -m 0750 /var/lib/room-os /var/lib/room-os/room-private
install -d -o root -g roomos -m 0750 /etc/room-os
install -o root -g roomos -m 0640 "$ROOMOS_SOURCE/deploy/room-os.env.example" /etc/room-os/room-os.env
install -m 0644 "$ROOMOS_SOURCE/deploy/systemd/room-os.service" /etc/systemd/system/room-os.service
install -m 0755 "$ROOMOS_SOURCE/deploy/kiosk.sh" /usr/local/bin/room-os-kiosk
systemctl daemon-reload
systemctl enable --now room-os.service
for attempt in {1..30}; do
  if curl --fail --silent --max-time 2 http://127.0.0.1:8000/api/v1/health; then
    echo; echo 'ROOM OS simulation is running. Continue with the private artwork and kiosk steps in PI_INSTALL.md.'; exit 0
  fi
  sleep 1
done
echo 'Service did not become ready. Inspect: sudo journalctl -u room-os -n 80' >&2
exit 1
