#!/bin/bash
# Started as the desktop user by the user service, after labwc creates its Wayland session.
set -euo pipefail
command -v chromium >/dev/null
: "${WAYLAND_DISPLAY:?Start this from the Raspberry Pi desktop session}"
until curl --fail --silent --max-time 2 http://127.0.0.1:8000/api/v1/health >/dev/null; do
  sleep 2
done
exec chromium --ozone-platform=wayland \
  --user-data-dir="${XDG_CONFIG_HOME:-$HOME/.config}/room-os-kiosk" \
  --kiosk --no-first-run --noerrdialogs \
  http://127.0.0.1:8000/
