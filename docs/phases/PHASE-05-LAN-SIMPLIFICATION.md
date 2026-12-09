# Phase 5 follow-up — Local-network simplification: Implementation Record

| | |
|---|---|
| Requested | 2026-12-09, by the owner, approving the refined layout ("I approve the refined ROOM OS layout and simplified feature set…") |
| Branch | `phase-5/lan-simplification` (from `phase-5/ui-refinement` at `1d35f8e`). Not merged into `main` |
| Status | **Complete, awaiting owner review.** Nothing is installed on a Raspberry Pi; physical deployment (Phase 6) has not started |
| Scope | Minor UI refinements; PIN, sign-in, sessions and setup removed from the backend; local-network access protections; Pi installation drafts; regression and integrated verification |

---

## 1. What the owner asked for, and what was done

| Request | Result |
|---|---|
| Keep the horizontal navigation with icons **and** text at the standard touchscreen resolution | Kept unchanged. A new end-to-end check asserts that every tab shows its icon and its label on the standard panel (1280 × 720). Icons only remain on the compact panel and with larger text, as approved |
| Shorter light names where appropriate | Ceiling 1, Ceiling 2, Desk, Fish tank (were Central ceiling 1/2, Desk ceiling, Fish tank ceiling). Bed strip, Accent A and Accent B were already short. The location line still says where each light is. Names stay editable. Changed in the backend inventory (`config/inventory/simulated-bedroom.json`) and the simulator; existing saved data keeps its names |
| Subtle visible handle on brightness sliders | A thin ivory grip with a dark ring sits at the edge of the fill (`frontend/src/styles/controls.css`). It stays inside the track at 0 % and 100 %, dims when the value is not in use, and is hidden when the level is unknown. Colours come from the design tokens |
| Technical device information in a collapsed details section | The light sheet's header now shows only the confidence (Confirmed / Assumed / Unknown), the state and the **SIM** tag. Link type, hub, model, controller, feedback, profile status (Provisional), ID, capabilities and last command are in **Technical details**, collapsed by default. Light cards on the Lights screen no longer show the link type. Diagnostics (in Settings) still lists links and hubs |
| Only expose effects the light supports | The sheet, scene editor and routine editor already listed only the light's own effects. Now a light with an empty effect list shows no Effects section, and capturing a scene from the room never records an effect the light does not declare. The backend rejects unsupported effects (`unsupported`, verified below) |
| Preserve the current bedroom visualization | Not touched: no change under `frontend/src/room/` other than a code comment, and the placeholder room package is unchanged |
| Remove the remaining PIN and sign-in implementation from the backend | Done (§2) |
| Phones and computers on the home Wi-Fi without a PIN or account | Done, with network protections in place of sign-in (§3) |
| Keep protections, validation and error handling; no public exposure, no port forwarding | §3. Input validation, rate limits and `{code, message}` errors are unchanged. Nothing listens publicly or forwards ports; the Pi drafts say so explicitly |
| No new dependencies, no redesign | No dependency added; four removed (§2). No screen redesigned |
| Prepare for Raspberry Pi installation and eventual lighting integration | §4 (drafts only) |
| Commit, push, report, stop before physical deployment | Done; nothing deployed |

## 2. Backend simplification (API contract 0.4.0)

Removed:

- `services/auth.py` (owner PIN, Argon2id hashing, sessions, owner unlock, lockouts) and the `argon2-cffi` dependency with its three transitive packages (`argon2-cffi-bindings`, `cffi`, `pycparser`). The backend now has no compiled dependency of its own for auth.
- Endpoints: `/auth/status`, `/auth/session`, `/auth/sessions`, `/auth/pin`, `/auth/lock`, `POST /setup`, `POST /system/update` (apply; it was a placeholder) and `POST /system/reset` (destructive, with no screen).
- `pin` fields on clock, restart, shutdown and configuration import; schemas `SetupData`, `PinRequest`, `PinResult`, `ChangePinRequest`, `SignInRequest`, `AuthStatus`, `SessionInfo`; error code `unauthenticated` (401); `Settings.pinOnPanel`; `SystemStatus.setupComplete` and `pinSet`; WebSocket close codes 4401 and 4403.

Kept: room control, groups, scenes, routines, settings, room versions, climate, log, clock, restart, shutdown (logged only in simulation), the update check, configuration export and import, rate limits and every input validation.

Upgrades: database migration 2 drops the `auth` and `sessions` tables and the `setupComplete` flag. Settings saved with the retired keys (`pinOnPanel`, `assistant`) load and are re-saved without them, and configuration files exported before 0.4.0 import (`tests/test_persistence.py`, `tests/test_api.py`). The simulator drops the same keys from data saved in a browser.

Frontend: `RoomApi` loses `verifyPin`, `changePin`, `completeSetup`, `applyUpdate`, `resetAll`, `signIn` and `onAuthRequired`; types are regenerated from the OpenAPI file and checked at compile time against the Zod schemas. If the service refuses a screen, the start screen says **"ROOM OS did not accept this screen"** with the reason and a hint about the home Wi-Fi, instead of retrying.

## 3. Local-network protections (replacing sign-in)

`backend/src/roomos/api/security.py` checks every HTTP request and WebSocket upgrade before any route runs:

| Check | Rule | Why |
|---|---|---|
| Client address | In `ROOMOS_ALLOWED_NETWORKS`: `127.0.0.0/8`, `::1`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `fc00::/7`, `fe80::/10` by default. IPv4-mapped IPv6 is checked as IPv4. `X-Forwarded-For` is ignored | Only the home network. Even a mistaken port forward would be refused |
| Host header | IP literal, `localhost`, the Pi's own name or `<name>.local`, or `ROOMOS_ALLOWED_HOSTS` | Stops DNS-rebinding attacks from web pages |
| Origin | POST, PUT, PATCH, DELETE and WebSocket upgrades: same origin or `ROOMOS_ALLOWED_ORIGINS`. `Origin: null` refused; no Origin only if the browser does not mark the request cross-site | A web page on a phone cannot work the lights |
| Content type | Bodies must be `application/json` | HTML forms cannot reach a handler |
| Rate limit | Commands per client address | Unchanged |

Refusals are `403 {code: "forbidden", message}`; a refused WebSocket is closed (1008) before it is accepted. Security headers (CSP, `nosniff`, `frame-ancestors 'none'`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) are unchanged, except that `Cross-Origin-Opener-Policy` is no longer sent: browsers ignore it on plain-HTTP home-network addresses and log a console error on every page load, and ROOM OS opens no pop-ups.

Accepted by the owner: anyone on the trusted Wi-Fi can use ROOM OS, as with a wall switch. Plain HTTP on the LAN until Q-10 (HTTPS) is decided. Remote access from outside the home is not enabled (Tailscale stays a later, separate approval). See `docs/SECURITY_PLAN.md` §3.

## 4. Raspberry Pi installation preparation (drafts; nothing installed)

- `deploy/room-os.env.example`: `ROOMOS_HOST=0.0.0.0`, `ROOMOS_PORT=8000`, empty `ROOMOS_ALLOWED_NETWORKS` (defaults) with an example narrowed to one subnet, `ROOMOS_ALLOWED_HOSTS`, and a warning never to forward the port.
- `deploy/systemd/room-os.service`: `IPAddressAllow=localhost link-local 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 fc00::/7` (was loopback only), which repeats the address rule in the kernel and also covers the BroadLink hub on the LAN for Phase 7.
- `deploy/README.md`: install outline updated (no setup step; phone check), network rules for the Pi.
- Lighting integration readiness: unchanged architecture. Real adapters (BroadLink IR, Govee BLE, RF bridge) plug in behind the adapter interface in Phase 7; capabilities, effects and names come from the inventory file, so the real lights' profiles replace the provisional ones without UI changes. `[NEEDS-TEST]` on hardware.

## 5. Verification

All results are from the development container (x86-64 Linux, Chromium from Playwright), 2026-12-09, **not** a Raspberry Pi.

| Check | Result |
|---|---|
| Backend `uv run pytest -q` | ✅ 154 passed, 1 skipped (not applicable), 1 hardware test deselected |
| Backend `ruff check`, `ruff format --check`, `mypy --strict` | ✅ clean (36 source files) |
| Frontend `tsc -b`, ESLint, Prettier | ✅ clean |
| Frontend unit tests (Vitest) | ✅ 247 / 247 (new: refused first connection, technical details collapsed, effects only as declared, scenes never capture an undeclared effect, old saved data with a PIN still loads) |
| End-to-end against the simulator (Playwright, 7 viewports, includes axe accessibility sweep) | ✅ 477 passed, 13 skipped (conditional, as before), 0 failed. First run: 7 failures of one test whose text selector also matched the new name "Desk" in two location labels; the selector was fixed to the checkbox and that test passes on all 7 viewports |
| End-to-end against the real service (`npm run e2e:backend`, Pi build served by the backend) | ✅ 6 / 6 (new: another website's request, a text body and an unknown Host name are refused) |
| Screenshot gallery | ✅ 30 / 30 regenerated in `design/previews/prototype/` (20 changed) |
| Integrated service on `0.0.0.0` with the Pi build, requests over the container's non-loopback address (192.0.2.2, a documentation range, so outside the default networks) | ✅ default networks: loopback 200, non-loopback client **403** "ROOM OS answers only on the local network"; with that range configured as home: app page, snapshot and same-origin command 200/202; Origin `evil.example` 403; Origin `null` 403; `text/plain` body 403; Host `rebind.example` 403; Host `vm.local` 200; spoofed `X-Forwarded-For` from an outside client 403; `/auth/status` 404; `/setup` and `/system/reset` 405; brightness 900 → `invalid`; effect on an RF ceiling light → `unsupported`; seven lights, all `simulated: true`; no PIN fields in the status |
| WebSocket over the LAN address (Python client) | ✅ same origin and no Origin: snapshot received; other-site Origin: 403; client outside the networks: 403 |
| Private preview | ✅ republished (owner-only), version `1796858228-cd08` |

## 6. Not verified, assumptions and limitations

- Nothing ran on a Raspberry Pi, the Touch Display 2 or a real phone. The phone checks used a phone-sized Chromium and a Python WebSocket client. `[NEEDS-TEST]` in Phase 6: a phone on the Wi-Fi controls lights; the same address from outside the home does not answer; a page from another site cannot send commands.
- In this container, Chromium's WebSocket connections to non-loopback addresses are intercepted by the environment's network layer (a raw listener received nothing and the browser got 403), so the browser test over a LAN address could not complete here. The same upgrade from `curl` and from a Python client reaches ROOM OS and gets the snapshot; browser tests over loopback pass.
- The systemd `IPAddressAllow` line and the firewall are drafts; they have not run.
- Anyone on the home Wi-Fi, including guests on the main network, can control the lights. A router guest network isolated from the LAN keeps guests out `[ASSUMPTION: router-dependent]`.
- Plain HTTP on the LAN (Q-10 open). iPhone "Add to Home Screen" works over HTTP, but a full offline PWA needs HTTPS.
- Every light is still simulated; profiles, effects and brightness steps are provisional until Phase 7.

## 7. Next steps (each needs owner approval)

1. Review this work (screenshots in `design/previews/prototype/`, the private preview).
2. Approve Phase 5 as a whole and Phase 6 (Pi deployment) once the hardware has arrived.
3. Decide Q-10 (HTTPS on the LAN) before installing the app on phones as a PWA.
