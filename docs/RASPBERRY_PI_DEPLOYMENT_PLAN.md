# ROOM OS — Raspberry Pi Deployment Plan

| | |
|---|---|
| Document version | 1.1 (Phase 3B: room artwork storage, clock rule, kiosk scale) |
| Status | **Plan only (Phase 6).** Nothing is deployed. Commands are illustrative and must be verified on the actual OS release at install time |
| Last updated | 2026-12-07 |

---

## 1. Target platform

| Item | Plan | Label |
|---|---|---|
| Board | Raspberry Pi 5, 4 GB | — |
| OS | **Raspberry Pi OS 64-bit, Desktop edition**, using the current Debian-based release at install time (the labwc Wayland desktop is the default on recent releases; Wayfire is no longer supported) | `[REPORTED]`; confirm the release at install |
| Python | The OS-provided Python 3 (≥ 3.11) in a **virtualenv** per release | `[ASSUMPTION]` about version |
| Browser | Raspberry Pi OS–packaged Chromium | — |
| Storage | 64 GB microSD (A2 class recommended) | — |
| Alternative | Pi OS **Lite** + `cage` single-app Wayland compositor + Chromium (smaller footprint, no desktop at all). Evaluate if the Desktop edition is too heavy or the desktop leaks into view | `[PROPOSED]` evaluation |

## 2. Installation overview

```text
1. Flash OS with Raspberry Pi Imager (customisation: hostname, user, SSH key, Wi-Fi, locale, timezone)
2. First boot → update OS → enable SSH key-only auth
3. Clone the private repo using a read-only deploy key
4. Run deploy/install.sh (idempotent) → users, dirs, packages, venv, build, systemd, kiosk
5. Configure /etc/room-os/room-os.env (secrets; never in git)
6. Configure display rotation + touch mapping, verify touch
7. Reboot → ROOM OS appears in kiosk mode
8. Run post-install verification checklist (§12)
```

### 2.1 Imaging (Raspberry Pi Imager customisation)

- **Hostname:** a non-identifying name, e.g. `roomos`, which also becomes `roomos.local` through mDNS.
- **User:** a named admin user (not the legacy default), **SSH public-key authentication only**.
- **Wi-Fi:** entered in Imager at flash time. **Never stored in the repository.**
- **Locale and timezone:** set correctly, because routines depend on it.

### 2.2 System users and directories `[PROPOSED]`

| Path / user | Purpose | Permissions |
|---|---|---|
| user `roomos` (system, no login shell) | Runs the backend | Groups: `bluetooth`, `video` (backlight), `input` (touch wake fallback), `gpio`/`i2c` later for a UPS |
| user `kiosk` (desktop autologin) | Runs labwc + Chromium | No sudo |
| `/opt/room-os/releases/<version>/` | Immutable release directories | root-owned, read-only to `roomos` |
| `/opt/room-os/current` → symlink | Active release | Atomic switch |
| `/var/lib/room-os/` | SQLite DB, backups, caches | `roomos:roomos 0750` |
| `/var/lib/room-os/room/` | Room artwork, masks and layout versions (private; included in backups) | `roomos:roomos 0750` |
| `/etc/room-os/room-os.env` | Secrets and configuration | `root:roomos 0640` |
| `/etc/room-os/deploy_key` | Read-only GitHub deploy key | `root:root 0600` (used only by the update script) |

## 3. Dependencies (initial list, to be finalised in Phase 5/6)

| Category | Packages (indicative) |
|---|---|
| System | `python3-venv`, `sqlite3`, `chromium` (Pi OS package name to verify), `bluez`, `avahi-daemon`, `nftables` or `ufw`, `git` |
| Display tools | `wlr-randr` and/or `wlopm` (if compositor-level DPMS is used), a cursor-hiding approach for labwc (labwc doesn't hide the pointer on its own) `[REPORTED]` |
| Build (if building on the Pi) | Node.js LTS (ARM64) |
| Python (venv) | `fastapi`, `uvicorn`, `pydantic`, `aiosqlite`, `astral`, `argon2-cffi`, `python-broadlink`, `bleak`, `evdev`, `httpx`; all must have ARM64 wheels or build cleanly `[NEEDS-TEST]` |

Lockfiles pin exact versions. Python dependencies are installed with hash checking where practical.

## 4. systemd services `[PROPOSED]`

### 4.1 `room-os.service` (backend)

```ini
[Unit]
Description=ROOM OS core
After=network-online.target bluetooth.target
Wants=network-online.target

[Service]
Type=notify
User=roomos
Group=roomos
SupplementaryGroups=bluetooth video input
EnvironmentFile=/etc/room-os/room-os.env
WorkingDirectory=/opt/room-os/current/backend
ExecStart=/opt/room-os/current/venv/bin/python -m roomos
Restart=on-failure
RestartSec=2
WatchdogSec=30
# Hardening
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=/var/lib/room-os
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
LockPersonality=yes
# BLE advertising may need extra capabilities (CAP_NET_RAW / CAP_NET_ADMIN) — add ONLY if
# RF-H1 is confirmed and the Pi's controller is used; prefer offloading to ESP32.

[Install]
WantedBy=multi-user.target
```

Backlight sysfs permissions come from a **udev rule** that grants the `video` group write access to the specific backlight device. The device name is verified on hardware.

### 4.2 Kiosk

- Desktop autologin as `kiosk`.
- labwc autostart launches a small `room-os-kiosk` script that waits for the backend health endpoint, then runs Chromium:

```text
chromium --kiosk --ozone-platform=wayland --noerrdialogs --disable-infobars \
  --disable-session-crashed-bubble --disable-pinch --overscroll-history-navigation=0 \
  --force-device-scale-factor=<1.25–1.5, tuned> --check-for-update-interval=31536000 \
  --app=http://localhost:<port>/?mode=kiosk
```

Every flag must be verified against the installed Chromium version. `[NEEDS-TEST]`

- A wrapper relaunches Chromium if it exits.
- The OS panel, desktop icons and notifications are disabled for the kiosk user, so **the desktop isn't visible in normal use**.
- An **on-screen keyboard** is needed for text entry such as scene names. Preferred: ROOM OS's own in-app keyboard component, which is consistent and independent of the OS. Alternative: the OS on-screen keyboard if it is reliable.

### 4.3 Maintenance exit from kiosk (documented path)

1. **Preferred:** SSH in from another computer (`ssh <admin>@roomos.local`) and run `sudo systemctl stop room-os-kiosk`, or the equivalent for the chosen session mechanism.
2. **In-app:** Settings → System → "Exit kiosk for maintenance" (to be designed; there is no PIN since 2026-12-09, so it needs a confirmation step and must not be reachable from phones). The backend calls a narrowly scoped, whitelisted helper to stop the kiosk. **No general command execution.**
3. **Keyboard fallback:** plug in a USB keyboard and use the documented key combination for the session, verified in Phase 6.

### 4.4 Other units

| Unit | Purpose |
|---|---|
| `room-os-backup.timer/.service` | Nightly backup (§8) |
| `room-os-update.service` | Run on demand only; never automatic (§9) |
| journald drop-in | `SystemMaxUse=` cap (e.g. 100–200 MB) to protect the SD card |

## 5. Display configuration

| Task | Plan | Label |
|---|---|---|
| Rotation to landscape | Use the desktop **Screen Configuration** tool (orientation), which reportedly rotates display **and** touch together. Avoid the kernel `cmdline.txt` rotation, which reportedly rotates only the display | `[REPORTED]`, `[NEEDS-TEST]` |
| Touch mapping | Verify all four corners register correctly after rotation | `[NEEDS-TEST]` |
| Backlight path | Find it under `/sys/class/backlight/` and record it in `HARDWARE_INVENTORY.md` | `[NEEDS-TEST]` |
| Sleep and wake | Per `SYSTEM_ARCHITECTURE.md` §8. **Test early**: does touch work while the panel or backlight is off? | `[NEEDS-TEST]` |
| OS screen blanking | Disable the OS-level blanking so ROOM OS's display manager is the only controller (avoids conflicting timers) | `[PROPOSED]` |
| Scale factor | Start at `--force-device-scale-factor=1.25` (layouts designed at 1024 × 576 CSS) and compare with 1.5 (853 × 480) using real fingers; keep the labwc output scale at 1 (`RESPONSIVE_LAYOUTS.md` §2) | `[NEEDS-TEST]` |

## 6. Networking

- **mDNS:** `roomos.local` through Avahi (iPhone and macOS resolve `.local` natively).
- **DHCP reservation** on the home router for the Pi and the BroadLink RM4 Mini.
- **Firewall** (nftables or ufw): allow the app port and SSH **from the LAN subnet and the tailnet interface only**; deny everything else inbound.
- **Bind addresses:** the backend listens on `0.0.0.0:8000` (`ROOMOS_HOST`) and itself refuses clients outside `ROOMOS_ALLOWED_NETWORKS`; the systemd unit's `IPAddressAllow` repeats the rule (`deploy/`). The tailnet only when approved. Never port-forwarded.
- Remote access (Phase 9): see `SECURITY_PLAN.md` §6.

## 7. Time

- NTP via systemd-timesyncd when internet is available.
- **RTC:** the Pi 5 has an onboard RTC that keeps time through power loss **only with the optional RTC battery** installed. Recommended (see `BUDGET.md`), because routines depend on correct time after a power cut without internet.
- ROOM OS shows a "time not synchronised" warning and **always** holds time- and sun-based routines while the time can't be trusted (not configurable; see `POWER_MANAGEMENT_UI.md` §7). A manual "Set time" marks the clock as trusted until the next reboot.

## 8. Backups

| What | How | Where | Retention |
|---|---|---|---|
| SQLite DB | SQLite online backup API or `VACUUM INTO` (consistent while running) | `/var/lib/room-os/backups/` | 7 daily + 4 weekly |
| Config (`/etc/room-os/`) | Tarball, **excluding** secrets unless the backup is encrypted | Same | Same |
| Off-device copy (optional) | Owner's computer through `scp`/`rsync` over SSH, or a USB stick | Owner-controlled | Owner-defined |

Restoring is documented and rehearsed in Phase 6.

## 9. Updates and rollback

**Principles:** updates are never automatic; they are triggered manually by the owner. They are atomic and reversible, and the Pi never depends on GitHub to *run*, only to *fetch an update*.

```text
room-os-update <tag>
 1. git fetch (read-only deploy key, this repo only) and verify the tag exists
 2. Build into /opt/room-os/releases/<tag>/  (venv + frontend build) — current release untouched
 3. Back up the database
 4. Run DB migrations (forward-only; backup is the rollback path)
 5. Switch /opt/room-os/current → releases/<tag> (atomic symlink swap)
 6. Restart room-os.service; wait for /api/health = ok (timeout e.g. 60 s)
 7. On failure: switch symlink back, restore DB backup, restart, report error
 8. Keep the last 3 releases; prune older
```

- **Private repository access:** a **read-only deploy key** scoped to this single repository, rather than a personal access token. It can be revoked from GitHub at any time.
- **Build location (open question AD-09 / Q-15):** build on the Pi (simple; needs Node on the Pi) versus download CI-built artifacts (faster and lighter on the Pi, but needs a token to fetch release assets from a private repository).
- **Rollback command:** `room-os-rollback` switches to the previous release and restores the matching DB backup.

## 10. Recovery and resilience

| Scenario | Mechanism |
|---|---|
| Backend crash or hang | `Restart=on-failure` + `WatchdogSec` (sd_notify heartbeat) |
| Chromium crash | Kiosk wrapper relaunch; backend unaffected |
| Unexpected power loss | SQLite WAL + `synchronous=NORMAL`; ext4 journal; services start at boot; missed-routine policy |
| Full system hang | Optional hardware watchdog (`RuntimeWatchdogSec` in systemd) `[NEEDS-TEST]` |
| Corrupted SD card | Restore from the off-device backup onto a fresh card (documented). A second "golden" card is optional |
| Read-only root (overlay filesystem) | **Considered, not adopted by default:** it improves power-loss resilience but complicates updates. Revisit after the Phase 6 power-pull tests |

## 11. Logging and health monitoring

- Structured JSON logs to journald (`journalctl -u room-os`), with no secrets or tokens.
- `/api/health`: liveness. `/api/health/details` (authenticated): adapters, DB, disk, temperature, throttling, time sync and memory.
- The diagnostics screen in Settings shows this data, plus recent errors and command failure rates.
- Throttling and under-voltage are surfaced from the firmware status (`vcgencmd get_throttled`, or the equivalent sysfs or mailbox interface).

## 12. Post-install verification checklist (Phase 6)

- [ ] Boots to ROOM OS with no visible desktop; time from power-on to interactive recorded
- [ ] Touch works in all four corners in landscape
- [ ] `chrome://gpu` shows WebGL hardware-accelerated (checked once during setup)
- [ ] Screen sleeps at the configured timeout; touch wakes it; the wake touch triggers nothing (50/50)
- [ ] Brightness control works; night dimming works
- [ ] Phone on the home Wi-Fi opens `http://<pi-name>.local:8000/` and controls lights with no PIN or sign-in
- [ ] The same address is unreachable or refused (403) from outside the home network, and a page from another site cannot send commands
- [ ] Backend restarts automatically when killed
- [ ] 20 power-pull cycles recover cleanly; DB integrity check passes
- [ ] Backup created and restore rehearsed
- [ ] Update to a test tag and rollback both succeed
- [ ] Firewall rules verified from another LAN device
- [ ] Performance budget measured and recorded in `PERFORMANCE_BUDGET.md`
