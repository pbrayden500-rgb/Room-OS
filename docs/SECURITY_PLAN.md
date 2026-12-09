# ROOM OS — Security and Privacy Plan

| | |
|---|---|
| Document version | 1.1 (Phase 3B: artwork uploads, review plan) |
| Status | **PROPOSED.** Controls are implemented in the phases noted |
| Last updated | 2026-12-09 (local-network access replaces PIN and sessions, §3) |

> **Local-network access, no PIN (owner approval, 2026-12-09; record `docs/phases/PHASE-05-LAN-SIMPLIFICATION.md`).** The owner approved removing the **owner PIN, sign-in, sessions and first-run setup** from the backend as well as the app, and approved PIN-free use from the wall panel and from phones and computers on the **trusted home Wi-Fi**. Access is now controlled by the network rules in §3, not by accounts. The service is never exposed publicly and no port is forwarded. §3 replaces the earlier account design; other sections that mention roles, the PIN or sessions describe that earlier design, which is not implemented.

---

## 1. Assets

| Asset | Why it matters |
|---|---|
| Control of the room's lights and future devices | Nuisance or safety (e.g. lights off at night); privacy (occupancy patterns) |
| Bedroom photographs, room survey photos and **room artwork derived from them** (and any future 3D model) | Highly personal; reveal the home's interior |
| Location (latitude/longitude, timezone) | Personal data used for sun calculations and weather |
| Credentials: deploy key, Tailscale identity (ROOM OS itself has no passwords, PIN or sessions) | Account takeover |
| Wi-Fi credentials | Network access |
| Routine and usage history | Reveals daily patterns (sleep and wake times) |
| The Pi itself | A foothold on the home network |

## 2. Threat model

| Actor | Vector | Likelihood | Primary controls |
|---|---|---|---|
| Guest or other device on the home Wi-Fi | Opens the ROOM OS web UI; API calls | Medium | **Accepted by the owner:** anyone on the trusted Wi-Fi can control the lights, as with a wall switch. Rate limits, input validation and whitelisted actions only; no destructive endpoints (reset, update apply) exist |
| Compromised IoT device on the LAN | Scans and attacks the Pi | Low–Medium | Firewall, minimal open ports, hardened services, patched OS |
| Internet attacker | Direct exposure | **Eliminated by design** | No port forwarding; VPN-only remote access; Tailscale Funnel disabled |
| Person physically in the room | Uses the touchscreen | Expected (by design) | Can use everything the panel offers; there is no administrative screen to misuse |
| Malicious web page in the user's browser | Cross-site requests or DNS rebinding against ROOM OS | Low | Origin verification (also on WebSocket upgrades), Host-name allowlist, JSON-only bodies, CSP, no CORS |
| Supply chain (npm/PyPI packages) | Malicious or compromised dependency | Low–Medium | Minimal dependencies, lockfiles, pinned hashes, audit tooling, review of new dependencies |
| Repository exposure | Repository accidentally made public; secrets committed | Low | `.gitignore`, secret scanning, no secrets in git, history purge procedure |
| Nearby attacker over BLE/IR/RF | Sends commands directly to the lights | Low | **Inherent to the devices; can't be fixed by ROOM OS.** Documented limitation |

## 3. Access control: the trusted local network `[IMPLEMENTED in simulation; Phase 5]`

There are no accounts, passwords, PIN or sessions (owner decision, 2026-12-09). The backend (`backend/src/roomos/api/security.py`) checks every request and WebSocket upgrade before any handler runs:

| Check | Rule | Refusal |
|---|---|---|
| Client address | Must be in `ROOMOS_ALLOWED_NETWORKS`: by default loopback, `10/8`, `172.16/12`, `192.168/16`, link-local and IPv6 unique-local/link-local. IPv4-mapped IPv6 is checked as IPv4. `X-Forwarded-For` is ignored (`proxy_headers` off) | 403 `forbidden`; WebSocket closed with 1008 before it is accepted |
| Host header (DNS rebinding) | An IP literal, `localhost`, the Pi's own name (`<hostname>`, `<hostname>.local`) or `ROOMOS_ALLOWED_HOSTS` | 403 |
| Origin (cross-site requests) | POST/PUT/PATCH/DELETE and WebSocket upgrades need the same origin or `ROOMOS_ALLOWED_ORIGINS`. `Origin: null` is refused; no Origin is accepted only when the browser does not mark the request cross-site (`Sec-Fetch-Site`) | 403 |
| Content type | Bodies must be `application/json` (HTML forms cannot reach a handler) | 403 |
| Rate limit | Commands are limited per client address | 429 `rate_limited` with `Retry-After` |

Consequences, accepted by the owner:

- **Anyone on the home Wi-Fi can use ROOM OS**, like a light switch in the room. Guests on the main Wi-Fi are included; a guest network isolated from the LAN, if the router offers one, keeps them out `[ASSUMPTION: router-dependent]`.
- Destructive or administrative actions without a screen were removed (`/system/reset`, applying updates, setup). What remains is room control, scenes, routines, settings, clock, restart and shutdown (logged only in simulation), the update *check*, and configuration export and import, all validated.
- Plain HTTP on the LAN (Q-10 still open). With no credentials to steal, the remaining risk is someone on the Wi-Fi watching or replaying light commands, which they could also send directly.
- Remote access from outside the home is **not** enabled. Tailscale (Phase 9) would add `100.64.0.0/10` to `ROOMOS_ALLOWED_NETWORKS` only with owner approval; Tailscale Funnel stays disabled.
- The systemd unit repeats the address rule in the kernel (`IPAddressAllow`), and a host firewall limits port 8000 to the home subnet in Phase 6 (§6.1).

## 4. Web application controls

| Area | Control |
|---|---|
| CSRF and DNS rebinding | `Origin` and `Host` verification for state-changing requests and **WebSocket upgrades**; JSON-only bodies (§3) |
| CORS | Disabled by default (same-origin app). Explicit allowlist only for development |
| Input validation | Pydantic models with explicit bounds (brightness 0–100, Kelvin range per device, string lengths, ID formats); device IDs checked against the registry; unknown fields rejected |
| Output encoding | React escapes by default. `dangerouslySetInnerHTML` is prohibited |
| Headers | Strict `Content-Security-Policy` (no inline scripts, `connect-src 'self'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `frame-ancestors 'none'`, `Permissions-Policy` minimal |
| Errors | No stack traces to clients in production |
| **No command execution** | No endpoint runs shell commands or arbitrary code. Narrow system actions (reboot, exit kiosk, start update) go through **fixed, parameter-validated helpers** with a sudoers rule limited to those exact commands |
| File uploads | None planned. If needed later (e.g. room textures): size limits, type allowlist, stored outside the web root |

## 5. Secrets management

| Secret | Location | Never |
|---|---|---|
| `ROOMOS_SECRET_KEY` | `/etc/room-os/room-os.env` (`root:roomos 0640`) | In git, logs or the frontend bundle |
| GitHub deploy key | `/etc/room-os/deploy_key` (`0600`), read-only, single repository | Write access; reuse elsewhere |
| Wi-Fi credentials | Set by Raspberry Pi Imager / NetworkManager on the Pi | In the repository |
| Tailscale auth | Interactive login on the Pi; no auth keys in the repository | In git |
| Location | `.env` / settings DB on the Pi | In git |

**Repository hygiene:**

- `.gitignore` covers env files, keys, databases and logs (see the root `.gitignore`).
- Only `.env.example` with placeholders is committed.
- Recommended from Phase 4: pre-commit secret scanning (e.g. `gitleaks`) locally and in CI.
- If a secret is ever committed: **rotate it immediately**, then purge it from history (`git filter-repo`) and force-push only with owner approval.

## 6. Network and remote access

### 6.1 Local network

- Firewall: inbound allowed only for the app port and SSH, from the LAN subnet and the tailnet.
- SSH: key-only, no root login, optional `fail2ban` or equivalent rate limiting.
- mDNS name: `roomos.local`, which is non-identifying.

### 6.2 HTTPS on the LAN (open decision Q-10)

| Option | Pros | Cons |
|---|---|---|
| A. Plain HTTP on the LAN, HTTPS through Tailscale | Simple; valid certificates through Tailscale | LAN traffic unencrypted; iPhone PWA/service worker needs HTTPS, so install via the Tailscale URL |
| B. Local CA (e.g. Caddy internal CA) + install the root certificate on devices | HTTPS everywhere on the LAN | Certificate install on each device; CA key management |
| C. Tailscale for everything (phones always on the tailnet) | Valid HTTPS everywhere; one URL at home and away | Requires the Tailscale app on every client device |

Recommendation: **C, with A as a fallback for the kiosk (localhost) and guests.** Decide in Phase 6 or 9.

### 6.3 Remote access (Phase 9)

- **Tailscale** (WireGuard-based private network). The Pi joins the owner's tailnet; access is limited by tailnet ACLs to the owner's devices.
- **Funnel stays disabled** (it would expose the service to the public internet).
- **Privacy note:** Tailscale HTTPS certificates are publicly logged in Certificate Transparency logs, revealing the machine and tailnet names. Use non-identifying names.
- No router port forwarding, ever.

## 7. Device-level security limits (documented, not fixable)

| Device | Limitation |
|---|---|
| IR lights | Anyone with a compatible remote can control them |
| Govee BLE strip | BLE commands are unauthenticated; anyone nearby with the app or a script can control it `[ASSUMPTION based on reported protocol]` |
| RF ceiling lights | Anyone with a paired or cloned remote can control them |
| BroadLink RM4 | Vendor cloud check-in reportedly required; local API protection is limited. Keep it on a trusted network; consider an IoT VLAN if the router supports it |

## 8. (Removed) AI assistant safeguards

The AI assistant was removed permanently on 2026-12-08, so ROOM OS has no language-model provider, no AI API key and no prompt-injection surface. The rule that outlives it: no endpoint or feature may ever run shell commands, `eval` or arbitrary code (§11 checklist).

## 9. Privacy

- Bedroom references (`docs/references/`) stay in this **private** repository. They are **not uploaded** to public or third-party services (image hosts, cloud photogrammetry, online AI tools) without explicit owner approval.
- **Git history is permanent:** if the repository ever had to become public or be shared, the images would need purging from history first (`git filter-repo`), not just deleting from the latest commit.
- Image metadata was checked during initialization: no GPS data was present. `[VERIFIED]`
- Usage history is retained only as long as useful (configurable retention), stays on the Pi, and is never sent anywhere.
- Weather (Open-Meteo, proposed) receives only coarse coordinates. Round them (e.g. to 2 decimal places, about 1 km) to reduce precision.
- No analytics or telemetry.

## 10. Operating system hardening (Phase 6)

- Regular `apt` security updates (owner-triggered or unattended security-only, decided in Phase 6).
- A non-default admin username; SSH keys only.
- Services run as dedicated unprivileged users with systemd sandboxing (see `RASPBERRY_PI_DEPLOYMENT_PLAN.md` §4.1).
- Least-privilege device access through group membership and udev rules rather than root.
- Disable unused services (e.g. VNC, unless deliberately enabled for maintenance).

## 11. Security review checklist (Phase 10 gate)

- [ ] No secrets in the repository or its history (scan clean)
- [x] Requests from outside the allowed networks, unknown Host names and cross-site Origins are refused (tested in simulation, `backend/tests/test_api.py`, `test_ws.py`)
- [ ] The same refusals verified on the Pi from a phone on the Wi-Fi and from outside the home network `[NEEDS-TEST]`
- [ ] CSRF/Origin checks enforced, including WebSocket (tested)
- [ ] Input validation fuzz-tested on command endpoints
- [ ] No endpoint can execute arbitrary commands (code review + tests)
- [ ] CSP and security headers present
- [ ] Firewall verified from another LAN host (only the expected ports)
- [ ] SSH password authentication disabled
- [ ] Dependencies audited (`pip-audit`, `npm audit`); no known critical vulnerabilities
- [ ] Backups contain no plaintext secrets, or are encrypted
- [ ] Tailscale Funnel disabled; no port forwarding on the router
- [ ] Artwork uploads re-encoded and metadata-stripped (tested); upload size and type limits enforced
- [ ] No prototype or preview was ever published publicly without approval (`PROTOTYPE_REVIEW_PLAN.md`)

## 12. Room artwork uploads and design previews (added in Phase 3B)

The room editor lets the owner replace the room artwork and masks (`ROOM_VISUALIZATION_PLAN.md` §8). Uploads are an attack surface and a privacy risk.

| Control | Detail |
|---|---|
| Who | Anyone on the trusted home network (no roles since 2026-12-09); the uploader is not built yet |
| Types | PNG, JPEG, WebP, AVIF; detected by content, not by file name; SVG **not accepted** (it can carry scripts) |
| Size limits | ≤ 20 MB per file, ≤ 8192 px per side; decompression-bomb guard (pixel-count limit before decoding) |
| Re-encoding | The server decodes and re-encodes to WebP in sRGB; the original bytes are discarded |
| Metadata | All metadata (EXIF, GPS, XMP, ICC beyond sRGB, comments) stripped by the re-encode; verified by a test |
| Storage | `/var/lib/room-os/room/` (owner-only permissions), included in backups; not served from a public path |
| Serving | Same-origin, authenticated, `Content-Type` set explicitly, `X-Content-Type-Options: nosniff` |
| Decoder safety | A maintained image library (e.g. Pillow) kept updated; decoding runs with resource limits |
| Git | Final artwork is not committed to the repository without explicit owner approval (Q-27). Phase 4 keeps private art in a git-ignored folder |

Design previews: the Phase 3B wireframes and previews contain **placeholder art only** and no bedroom imagery. They live in the private repository. Reviewing them on the iPhone uses private channels only (`PROTOTYPE_REVIEW_PLAN.md`); GitHub Pages and other public hosting are not used.

