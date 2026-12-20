# deploy/ — Raspberry Pi deployment (drafts)

**Nothing here is installed or deployed.** These are Phase 5 preparation drafts for Phase 6, which needs the owner's approval before it starts. None of them has run on a Raspberry Pi. `[NEEDS-TEST]`

The owner requested preparation on 2026-12-19 and approved software verification and the feature freeze on 2026-12-20. Start with
**[PI_INSTALL.md](PI_INSTALL.md)** for the reviewed first-install procedure, private artwork
transfer, backend automatic startup and fullscreen kiosk. The two shell scripts have been
syntax-checked on the Mac; Pi execution remains untested. Preparation does not authorize deployment.

| File | What it is |
| --- | --- |
| `systemd/room-os.service` | Draft unit for the backend: runs as the `roomos` user, restarts on failure, hardened, home network only (kernel address filter), memory guard. |
| `room-os.env.example` | Example `/etc/room-os/room-os.env`. Placeholders only; ROOM OS needs no secrets, PIN or accounts. |
| `install-pi.sh` | Proposed first-install script; guards Raspberry Pi/ARM64, simulated adapters and existing installations. |
| `kiosk.sh`, `systemd/room-os-kiosk.service` | Proposed desktop-user Chromium kiosk, started from labwc after the graphical session exists. |

Still to come in Phase 6 (see `../docs/RASPBERRY_PI_DEPLOYMENT_PLAN.md`): actual Pi verification of
these drafts, upgrade/rollback automation, backlight/input integration, and host firewall setup.
The first-install script deliberately refuses to overwrite an existing installation.

## What a Phase 6 install will do with these (outline, not a script)

1. Create the `roomos` system user and `/opt/room-os/releases/<version>/` holding `backend/`, `config/`, `frontend/dist-pi/` and a virtual environment built from `backend/uv.lock` (ARM64 wheels to be confirmed, `[NEEDS-TEST]`).
2. Point `/opt/room-os/current` at that release.
3. Install `room-os.env.example` as `/etc/room-os/room-os.env` (root:roomos, 0640) and edit it.
4. Install the unit, then `systemctl enable --now room-os`.
5. Open the kiosk browser at `http://127.0.0.1:8000/`. It opens straight on Home: there is no setup, PIN or sign-in.
6. From a phone or computer on the home Wi-Fi, open `http://<pi-name>.local:8000/` (or the Pi's address). Check that the same address from outside the home network does not answer.

## Network rules for the Pi `[PROPOSED]`

- The service listens on `0.0.0.0:8000` and itself refuses clients outside `ROOMOS_ALLOWED_NETWORKS`, unknown Host names (DNS rebinding) and changes from other websites (Origin). See `backend/README.md`, "Who can use it".
- The unit's `IPAddressAllow` repeats the address rule in the kernel. A host firewall (nftables) allowing port 8000 from the home subnet only is part of the Phase 6 firewall step.
- **No port forwarding** on the router, ever. No UPnP. Tailscale Funnel stays disabled. Remote access from outside the home is a separate decision (Tailscale proposed).
- Plain HTTP on the home network is an accepted limitation `[ASSUMPTION]`: there is no password or token to steal, and the Wi-Fi's own encryption (WPA2/WPA3) protects traffic from outsiders.

**Never place secrets in this folder.** Real configuration lives on the Pi under `/etc/room-os/`.
