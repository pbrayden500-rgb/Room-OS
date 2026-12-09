# ROOM OS — Open Questions and Unresolved Decisions

| | |
|---|---|
| Document version | 1.2 (Phase 5) |
| Last updated | 2026-12-08 |

**Resolved in Phase 3B** (owner directive): Q-01 (count Christmas items conservatively), Q-02 (architecture approved), Q-03 (stack approved; 3D removed from core), Q-04 partly (identity direction approved; fonts and tokens still to approve). See §E. New design questions Q-23 to Q-28 are in §A.

**Resolved by the Phase 4 directive:** Q-04 (fonts and colours), Q-09 (editable location-based names), Q-17 (private Claude preview), Q-26 (long-press toggles, with protection), Q-28 (first touch while asleep only wakes), Q-29 (rule-based simulated assistant in Phase 4). **New in Phase 4:** Q-30, Q-31.

**Resolved by the Phase 5 authorization (owner, 2026-12-08):** Q-13 (°F and 12-hour clock by default, configurable), Q-30 (All Lights On restores each light's previous settings), Q-31 (66–75 °F and 40–60 % humidity), Q-32 (5-minute settings unlock). **Decided in Phase 5, open to the owner's override:** Q-11 (panel controls lights without a PIN; other browsers sign in once), Q-14 (one-way lights are unknown after a restart, AD-16). **New in Phase 5:** Q-33.

**Resolved by the owner's local-network approval (2026-12-09):** Q-11 and Q-33 (no PIN or accounts; phones and computers on the trusted home Wi-Fi use ROOM OS directly; nothing is exposed publicly). Q-10 (HTTPS) stays open.

**Blocks** is the earliest phase that needs an answer. **Owner** marks questions only the owner can answer. **Recommendation** is the proposed default if the owner has no preference.

---

## A. Needed before or during Phase 3B / Phase 4

| ID | Question | Blocks | Owner? | Recommendation |
|---|---|---|---|---|
| ~~Q-01~~ | ~~Do the Christmas-requested items count against the $300 budget?~~ | — | — | **Resolved:** count them conservatively until the owner confirms otherwise; keep separate value and out-of-pocket ledgers (`BUDGET.md` §1, §6) |
| ~~Q-02~~ | ~~Approve the proposed architecture?~~ | — | — | **Resolved: approved** (AD-01, AD-02; HA optional) |
| ~~Q-03~~ | ~~Approve the frontend stack?~~ | — | — | **Resolved:** React + TypeScript + Vite approved; React Three Fiber dropped from the core because the hybrid image visualization is primary (AD-03 amended, AD-10) |
| ~~Q-04~~ | ~~Approve the design system and tokens (`DESIGN_SYSTEM.md`)? Font preference (Fraunces + Inter proposed)?~~ | — | — | **Resolved (Phase 4):** Fraunces and Inter, self-hosted; Obsidian #10100F, Charcoal #1C1C1A, Amber #E89A42, Ivory #F1EFEA (Phase 4 directive) |
| Q-05 | Room survey: dimensions, ceiling height, beams, doors, closet, **windows (if any)**, furniture positions | Final hotspot positions and artwork | Owner | Use `ROOM_SURVEY_GUIDE.md` |
| Q-06 | Physical location of each light, and **which ceiling fixture is L-04, L-05, L-06 and L-07** | Room hotspots | Owner | Label during the survey (`ROOM_SURVEY_GUIDE.md` §5) |
| Q-07 | Which shelves in the reference photos **actually exist**? Do LED strips exist under any of them? | Room artwork | Owner | — |
| Q-08 | Where are L-01, L-02 (IR) and L-03 (Govee strip) installed? | Room artwork; IR blaster placement | Owner | — |
| ~~Q-09~~ | ~~Preferred names for the seven lights (e.g. "Desk Ceiling", "Bed Strip")~~ | — | — | **Resolved (Phase 4):** Location-based names, editable in the app (device sheet → Name and location). Placeholder names until the owner sets them |
| ~~Q-17~~ | ~~How should the Phase 4 prototype be reviewed on the iPhone? Phase 3B previews: private repo + this conversation (no approval needed). Phase 4: LAN dev server, private Claude artifact or Codespaces private port~~ | — | — | **Resolved (Phase 4):** Private Claude preview with placeholder art; no public hosting, no personal images |
| Q-18 | Which iPhone model? Does it have **LiDAR**? (Optional faster room capture, local processing only) | Room survey method | Owner | Tape-measure survey is fine |
| Q-23 | Which viewpoint should the final room artwork use (bed, door or desk)? | Owner artwork | Owner | Decide from the survey viewpoint photos |
| Q-24 | Day variant of the artwork, or night only? | Owner artwork | Owner | Night first; day optional |
| Q-25 | Show the fish tank glow in the artwork (not a controlled light)? | Owner artwork | Owner | Yes, subtle and static |
| ~~Q-26~~ | ~~Should long-press on a hotspot toggle power, or only open the sheet?~~ | — | — | **Resolved (Phase 4):** Long-press toggles, with accident protection (550 ms hold, cancelled by movement; never toggles an unknown state) and a setting to turn it off |
| Q-27 | May the final room artwork be committed to the private repository, or only live on the Pi and in backups? | Phase 4/5 | Owner | Pi + backups only; local git-ignored folder for development |
| ~~Q-28~~ | ~~Allow direct taps while the screen is dimmed (skip the wake-shield in Dimmed)?~~ | — | — | **Resolved (Phase 4):** The first touch while asleep only wakes the screen (Phase 4 directive). The prototype keeps the shield in Dimmed too; revisit after review |
| ~~Q-29~~ | ~~Include the AI assistant screen shell (canned simulated replies) in Phase 4, or defer to Phase 9?~~ | — | — | **Resolved (Phase 4):** Included in Phase 4 as a rule-based, simulated assistant. **Superseded 2026-12-08:** the owner removed the assistant (and music sync) permanently |
| ~~Q-30~~ | ~~Should **All lights → On** restore the last scene, or simply turn every light on at its own last level?~~ | — | — | **Resolved (Phase 5):** each light turns on with its previous brightness and colour or white, where it supports them (backend and simulator) |
| ~~Q-31~~ | ~~What **comfort ranges** should the Climate screen use?~~ | — | — | **Resolved (Phase 5):** 66–75 °F (about 18.9–23.9 °C) and 40–60 % humidity. Editing them in Settings is not built yet |
| ~~Q-32~~ | ~~How long should Settings stay **unlocked** after the owner PIN?~~ | — | — | **Resolved (Phase 5):** 5 minutes, extended by each owner action, enforced by the server per session (AD-13). **Moot since 2026-12-09:** there is no PIN or unlock |

## B. Needed before Phase 5/6

| ID | Question | Blocks | Owner? | Recommendation |
|---|---|---|---|---|
| Q-10 | HTTPS strategy: plain HTTP on the LAN + Tailscale HTTPS, a local CA, or Tailscale for all clients (`SECURITY_PLAN.md` §6.2) | Phase 6 (PWA install) | Owner | Tailscale for phones; localhost HTTP for the kiosk |
| ~~Q-11~~ | ~~Who besides the owner uses the room or screen? Should guests control lights without a PIN?~~ | — | — | **Resolved (owner, 2026-12-09):** no PIN or accounts anywhere; anyone on the trusted home Wi-Fi can use ROOM OS, and the service refuses everything outside the local network (`SECURITY_PLAN.md` §3) |
| Q-12 | Location for sunrise/sunset and weather: the city or coarse coordinates. **Stored on the Pi only**, never in git | Phase 5 | Owner | Provide at install time |
| Q-13 | Is the weather widget wanted? ~~Fahrenheit or Celsius? 12 h or 24 h clock?~~ | Later | Owner | Units **resolved (Phase 5):** °F and 12-hour by default, configurable. Weather is still undecided and not built |
| Q-14 | Default behaviour after a power cut for one-way lights: show the last assumed state (flagged stale) or "unknown"? | — | Owner | **Built as "unknown" (Phase 5, AD-16)**, following the approved contract (§3), because a light may have changed while ROOM OS was off. The earlier recommendation was "last assumed, flagged stale"; say if you prefer it |
| Q-15 | Build the frontend on the Pi during updates, or use CI-built artifacts (AD-09)? | Phase 6 | Shared | Build on the Pi first (simplest); revisit |
| Q-16 | Should built-in scenes (Gaming, Movie and the rest) have specific looks in mind? | Phase 4 | Owner | Proposed defaults are shown in `design/previews/viz-02-states.png` and P-04 (Gaming = strip teal + Accent A red + dim ceiling; Movie = strip blue + Accent B low; Study = ceiling 4000 K + desk accent; Sleep = strip ember 20 %) |
| Q-19 | Kiosk device scale factor (1.25 versus 1.5) | Phase 6 | Shared | Designed at 1.25, checked at 1.5 (P-17); decide on hardware |
| Q-20 | Desktop edition (labwc) versus Lite + `cage` kiosk | Phase 6 | Shared | Desktop edition first |
| Q-21 | Unattended security updates (security-only, auto) versus manual OS updates | Phase 6 | Owner | Security-only automatic, with a reboot window at night |
| ~~Q-33~~ | ~~Should phones on the home network reach the Pi directly?~~ | — | — | **Resolved (owner, 2026-12-09):** yes, without a PIN or account. The service listens on the LAN (`ROOMOS_HOST=0.0.0.0` on the Pi), refuses clients outside the private ranges, unknown Host names and cross-site requests, and the firewall limits the port to the home subnet. No port forwarding. Away-from-home access stays a later decision (Tailscale proposed) |
| Q-22 | Git LFS for large binary assets (preview PNGs now; 3D sources only if 3D is ever built)? | Later | Shared | Not needed yet: design previews total about 10 MB; revisit above ~50 MB |

## C. Hardware and protocol unknowns (answered by investigation)

| ID | Unknown | How to resolve | Phase |
|---|---|---|---|
| U-01 | Do L-01 and L-02 share IR codes? | Capture + cross-tests (`DEVICE_PROTOCOLS.md` §2.3) | 7 |
| U-02 | Do the IR remotes have discrete ON/OFF or a toggle? | Inspect the remotes now (owner) or capture in Phase 7 | 3B / 7 |
| U-03 | H617A exact packet format, segment support, state read-back, single-connection behaviour | BLE testing on the Pi | 7 |
| U-04 | Do any RF remotes emit **BLE advertisements**? | iPhone nRF Connect scan (free; owner can do it now), then Pi `btmon` | Now / 7 |
| U-05 | Do any lights or remotes carry an **FCC ID** or app QR code? | Owner inspects the labels (no tools) | Now |
| U-06 | Do L-06/L-07 pair with LampSmart Pro / Zhi Jia / FanLamp Pro-type apps? | App trial (owner, free) | Now / 7 |
| U-07 | Radio protocol of L-04, L-05, L-06 and L-07 | Staged investigation (`DEVICE_PROTOCOLS.md` §4.3) | 7 |
| U-08 | Touch Display 2 backlight sysfs path; does touch work with the panel or backlight off? | Test on hardware | 6 |
| U-09 | Active Cooler clearance and airflow inside the SmartiPi Touch Pro 3 Large | Physical fit + thermal test | 8 |
| U-10 | Compositing performance of the hybrid room view (CSS `plus-lighter` layers; WebGL2 only if used) in kiosk Chromium on the Pi 5 | Benchmark | 6 |
| U-16 | `mix-blend-mode: plus-lighter` rendering on the owner's iPhone Safari | Owner review of the Phase 4 prototype | 4 |
| U-11 | BroadLink RM4 Mini firmware behaviour (cloud check-in, lock setting) for the specific unit | Setup and monitoring | 7 |
| U-12 | HTS2 reading reliability and accuracy | 24 h comparison | 7 |
| U-13 | Real power draw (Pi + display), idle and active | USB-C power meter | 6 |
| U-14 | Which certified UPS board (if any) fits, supplies the Pi 5 properly and keeps cooling intact | Research + physical verification | 9 |
| U-15 | BLE controller contention (Govee GATT + scanning + BLE-adv TX) | Concurrent load test | 7 |

## D. Things the owner can check now (free, optional, no hardware needed)

These can speed up Phase 7 considerably:

1. **Look for FCC IDs** or QR codes on each ceiling light (if visible without opening anything mains-powered), each remote (battery compartment), and the boxes and manuals (U-05).
2. **Install a BLE scanner app** (e.g. Nordic *nRF Connect*) on the iPhone, sort by signal strength, and press buttons on each RF remote held next to the phone. Note whether new devices or advertisements appear only while pressing (U-04).
3. **Check whether each IR remote has separate ON and OFF buttons** or one power toggle (U-02).
4. Note whether the remotes for L-04/L-05 also have colour-temperature or night-light buttons; a photo of each remote's button layout is fine. **Keep photos private.**

## E. Resolved and changed in Phase 3B

| Item | Resolution |
|---|---|
| Q-01 | Conservative counting; two ledgers (`BUDGET.md`) |
| Q-02, Q-03 | Stack approved; AD-03 amended (no R3F in the core); AD-10 hybrid visualization |
| Q-04 | Visual identity direction approved (cinematic minimalism; near-black, charcoal, amber, ivory); token values and fonts still need sign-off |
| Room model | 3D is now optional future; image-based hybrid visualization is primary |
| Battery | ~18 Wh battery approved as a future feature; **no purchase approved** |
| RF hardware | **No RF purchases authorized** |
| RTC battery | Under consideration; routines must handle invalid time safely regardless (RTN-12) |

