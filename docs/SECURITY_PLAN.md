# ROOM OS — Security and Privacy Plan

| | |
|---|---|
| Document version | 1.1 (Phase 3B: artwork uploads, review plan) |
| Status | **PROPOSED.** Controls are implemented in the phases noted |
| Last updated | 2026-12-07 |

---

## 1. Assets

| Asset | Why it matters |
|---|---|
| Control of the room's lights and future devices | Nuisance or safety (e.g. lights off at night); privacy (occupancy patterns) |
| Bedroom photographs, room survey photos and **room artwork derived from them** (and any future 3D model) | Highly personal; reveal the home's interior |
| Location (latitude/longitude, timezone) | Personal data used for sun calculations and weather |
| Credentials: user passwords, sessions, deploy key, Tailscale identity, future AI API key | Account takeover; cost abuse (AI) |
| Wi-Fi credentials | Network access |
| Routine and usage history | Reveals daily patterns (sleep and wake times) |
| The Pi itself | A foothold on the home network |

## 2. Threat model

| Actor | Vector | Likelihood | Primary controls |
|---|---|---|---|
| Guest or other device on the home Wi-Fi | Opens the ROOM OS web UI; API calls | Medium | Authentication, roles, rate limiting, CSRF/Origin checks |
| Compromised IoT device on the LAN | Scans and attacks the Pi | Low–Medium | Firewall, minimal open ports, hardened services, patched OS |
| Internet attacker | Direct exposure | **Eliminated by design** | No port forwarding; VPN-only remote access; Tailscale Funnel disabled |
| Person physically in the room | Uses the touchscreen | Expected (by design) | Kiosk role can control lights; settings, users and updates need the owner PIN |
| Malicious web page in the user's browser | Cross-site requests to ROOM OS | Low | SameSite=Strict cookies, Origin verification, CSP, no CORS wildcard |
| Supply chain (npm/PyPI packages) | Malicious or compromised dependency | Low–Medium | Minimal dependencies, lockfiles, pinned hashes, audit tooling, review of new dependencies |
| Prompt injection (AI assistant, Phase 9) | Device or scene names, or user text, steering the AI | Medium (when enabled) | Whitelisted actions only, schema validation, confirmations, no shell, untrusted-text handling |
| Repository exposure | Repository accidentally made public; secrets committed | Low | `.gitignore`, secret scanning, no secrets in git, history purge procedure |
| Nearby attacker over BLE/IR/RF | Sends commands directly to the lights | Low | **Inherent to the devices; can't be fixed by ROOM OS.** Documented limitation |

## 3. Authentication and authorization `[PROPOSED; Phase 5]`

| Control | Design |
|---|---|
| Accounts | Local users only (no cloud accounts). Owner account created during first-run setup on the kiosk or over SSH |
| Password storage | **Argon2id** (`argon2-cffi`) with per-password salts |
| Sessions | Random opaque tokens (≥ 256 bits) stored **hashed** server-side; delivered in `HttpOnly`, `SameSite=Strict` cookies, plus `Secure` when served over HTTPS; idle and absolute expiry; revocable from Settings |
| Roles | `owner` (everything); `member` (lights, scenes, routines); `kiosk` (device role: lights and scenes; settings need the **owner PIN**) |
| Kiosk identity | The kiosk gets a long-lived **device token** provisioned once (stored in Chromium's profile), rather than blanket trust of `localhost`. Localhost trust is evaluated and documented if chosen |
| Owner PIN | A short numeric PIN for sensitive actions on the kiosk; rate-limited with increasing lockout |
| Login protection | Rate limiting per IP and per account; exponential backoff; generic error messages |
| Step-up | Changing passwords, users, network settings or updates, or exiting kiosk, requires re-authentication or the PIN |
| API tokens (optional) | Scoped, hashed and revocable, for future integrations |

## 4. Web application controls

| Area | Control |
|---|---|
| CSRF | `SameSite=Strict` cookies **and** `Origin`/`Host` verification for state-changing requests and **WebSocket upgrades** |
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
| `ROOMOS_SECRET_KEY`, AI API key | `/etc/room-os/room-os.env` (`root:roomos 0640`) | In git, logs or the frontend bundle |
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

## 8. AI assistant safeguards (Phase 9)

1. **Tool whitelist only:** `get_status`, `activate_scene`, `set_light`, `draft_routine` (drafts only, saved after user confirmation) and similar.
2. Every tool call is validated by the **same** schemas and command pipeline as the UI.
3. **No shell, filesystem, network, update or user-management tools. Ever.**
4. Device and scene names and any user-supplied text are passed as data and never treated as instructions.
5. Confirmation required for actions affecting more than N devices, routine changes and anything destructive.
6. Rate limits and a spending cap for cloud AI; the key is stored as in §5.
7. **Privacy:** before sending anything to a cloud AI provider, show what is shared. **Never send bedroom images, the room model or location** without explicit consent.
8. Every assistant action is logged with origin `assistant`.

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
- [ ] All endpoints require authentication except `/api/health` and login
- [ ] Role checks enforced server-side for every endpoint (tested)
- [ ] CSRF/Origin checks enforced, including WebSocket (tested)
- [ ] Input validation fuzz-tested on command endpoints
- [ ] No endpoint can execute arbitrary commands (code review + tests)
- [ ] CSP and security headers present
- [ ] Firewall verified from another LAN host (only the expected ports)
- [ ] SSH password authentication disabled
- [ ] Dependencies audited (`pip-audit`, `npm audit`); no known critical vulnerabilities
- [ ] Backups contain no plaintext secrets, or are encrypted
- [ ] AI assistant (if enabled) passes prompt-injection and permission tests
- [ ] Tailscale Funnel disabled; no port forwarding on the router
- [ ] Artwork uploads re-encoded and metadata-stripped (tested); upload size and type limits enforced
- [ ] No prototype or preview was ever published publicly without approval (`PROTOTYPE_REVIEW_PLAN.md`)

## 12. Room artwork uploads and design previews (added in Phase 3B)

The room editor lets the owner replace the room artwork and masks (`ROOM_VISUALIZATION_PLAN.md` §8). Uploads are an attack surface and a privacy risk.

| Control | Detail |
|---|---|
| Who | Owner role only (PIN on the kiosk, session elsewhere) |
| Types | PNG, JPEG, WebP, AVIF; detected by content, not by file name; SVG **not accepted** (it can carry scripts) |
| Size limits | ≤ 20 MB per file, ≤ 8192 px per side; decompression-bomb guard (pixel-count limit before decoding) |
| Re-encoding | The server decodes and re-encodes to WebP in sRGB; the original bytes are discarded |
| Metadata | All metadata (EXIF, GPS, XMP, ICC beyond sRGB, comments) stripped by the re-encode; verified by a test |
| Storage | `/var/lib/room-os/room/` (owner-only permissions), included in backups; not served from a public path |
| Serving | Same-origin, authenticated, `Content-Type` set explicitly, `X-Content-Type-Options: nosniff` |
| Decoder safety | A maintained image library (e.g. Pillow) kept updated; decoding runs with resource limits |
| Git | Final artwork is not committed to the repository without explicit owner approval (Q-27). Phase 4 keeps private art in a git-ignored folder |

Design previews: the Phase 3B wireframes and previews contain **placeholder art only** and no bedroom imagery. They live in the private repository. Reviewing them on the iPhone uses private channels only (`PROTOTYPE_REVIEW_PLAN.md`); GitHub Pages and other public hosting are not used.

