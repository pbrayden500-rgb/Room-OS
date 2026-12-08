# deploy/ — Raspberry Pi deployment (drafts)

**Nothing here is installed or deployed.** These are Phase 5 preparation drafts for Phase 6, which needs the owner's approval before it starts. None of them has run on a Raspberry Pi. `[NEEDS-TEST]`

| File | What it is |
| --- | --- |
| `systemd/room-os.service` | Draft unit for the backend: runs as the `roomos` user, restarts on failure, hardened, loopback only, memory guard. |
| `room-os.env.example` | Example `/etc/room-os/room-os.env`. Placeholders only; ROOM OS needs no secrets in it. |

Still to come in Phase 6 (see `../docs/RASPBERRY_PI_DEPLOYMENT_PLAN.md`): an idempotent install script, the kiosk session (labwc + Chromium), udev rules for the backlight and input, backup, update and rollback scripts, and the firewall configuration.

## What a Phase 6 install will do with these (outline, not a script)

1. Create the `roomos` system user and `/opt/room-os/releases/<version>/` holding `backend/`, `config/`, `frontend/dist-pi/` and a virtual environment built from `backend/uv.lock` (ARM64 wheels to be confirmed, `[NEEDS-TEST]`).
2. Point `/opt/room-os/current` at that release.
3. Install `room-os.env.example` as `/etc/room-os/room-os.env` (root:roomos, 0640) and edit it.
4. Install the unit, then `systemctl enable --now room-os`.
5. Open the kiosk browser at `http://127.0.0.1:8000/` and complete first-run setup on the panel.

**Never place secrets in this folder.** Real configuration lives on the Pi under `/etc/room-os/`.
