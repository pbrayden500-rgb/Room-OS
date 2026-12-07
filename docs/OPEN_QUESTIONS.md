# ROOM OS — Open Questions and Unresolved Decisions

| | |
|---|---|
| Document version | 1.0 (initialization) |
| Last updated | 2026-12-07 |

**Blocks** is the earliest phase that needs an answer. **Owner** marks questions only the owner can answer. **Recommendation** is the proposed default if the owner has no preference.

---

## A. Needed before or during Phase 3B / Phase 4

| ID | Question | Blocks | Owner? | Recommendation |
|---|---|---|---|---|
| Q-01 | Do the Christmas-requested items count against the $300 budget? | Budget planning | Owner | — |
| Q-02 | Approve the proposed architecture: single Python service with direct adapters, **no Home Assistant core** (AD-01, AD-02)? | Phase 4/5 | Owner | Approve |
| Q-03 | Approve React + TypeScript + Vite + React Three Fiber for the frontend (AD-03)? | Phase 4 | Owner | Approve |
| Q-04 | Approve the design direction and initial tokens (`DESIGN_DIRECTION.md`)? Any font preference? | Phase 4 | Owner | Approve; choose fonts from samples in 3B |
| Q-05 | Room survey: dimensions, ceiling height, beams, doors, closet, **windows (if any)**, furniture positions | Final room geometry (Phase 5); blockout uses estimates | Owner | Measure in one session with the checklist (3B) |
| Q-06 | Physical location of each light, and **which ceiling fixture is L-04, L-05, L-06 and L-07** | Room hotspots | Owner | Label during the survey |
| Q-07 | Which shelves in the reference photos **actually exist**? Do LED strips exist under any of them? | Room model | Owner | — |
| Q-08 | Where are L-01, L-02 (IR) and L-03 (Govee strip) installed? | Room model; IR blaster placement | Owner | — |
| Q-09 | Preferred names for the seven lights (e.g. "Desk Ceiling", "Bed Strip") | Phase 4 UI | Owner | Placeholder names until answered |
| Q-17 | How should the Phase 4 prototype be reviewed on the iPhone before the Pi arrives? Options: (a) run it on the owner's computer and open it from the iPhone over home Wi-Fi; (b) a private preview link (third-party hosting needs approval, and must exclude room-derived assets unless approved); (c) wait for the Pi | Phase 4 | Owner | (a) if the owner's computer can run Node/Python; otherwise discuss (b) |
| Q-18 | Which iPhone model? Does it have **LiDAR**? (Optional faster room capture, local processing only) | Room survey method | Owner | Tape-measure survey is fine |

## B. Needed before Phase 5/6

| ID | Question | Blocks | Owner? | Recommendation |
|---|---|---|---|---|
| Q-10 | HTTPS strategy: plain HTTP on the LAN + Tailscale HTTPS, a local CA, or Tailscale for all clients (`SECURITY_PLAN.md` §6.2) | Phase 6 (PWA install) | Owner | Tailscale for phones; localhost HTTP for the kiosk |
| Q-11 | Who besides the owner uses the room or screen? Should guests control lights without a PIN? | Auth roles (Phase 5) | Owner | Kiosk controls lights; settings need the PIN |
| Q-12 | Location for sunrise/sunset and weather: the city or coarse coordinates. **Stored on the Pi only**, never in git | Phase 5 | Owner | Provide at install time |
| Q-13 | Is the weather widget wanted, and in Fahrenheit or Celsius? 12 h or 24 h clock? | Phase 4/5 | Owner | °F and 12 h (US), configurable |
| Q-14 | Default behaviour after a power cut for one-way lights: show the last assumed state (flagged stale) or "unknown"? | Phase 5 | Owner | Last assumed, flagged stale |
| Q-15 | Build the frontend on the Pi during updates, or use CI-built artifacts (AD-09)? | Phase 6 | Shared | Build on the Pi first (simplest); revisit |
| Q-16 | Should built-in scenes (Gaming, Movie and the rest) have specific looks in mind? E.g. Gaming = RGB accent strip + dim ceiling | Phase 4 | Owner | Propose defaults in 3B for approval |
| Q-19 | Kiosk device scale factor (1.25 versus 1.5) | Phase 6 | Shared | Prototype at both; decide on hardware |
| Q-20 | Desktop edition (labwc) versus Lite + `cage` kiosk | Phase 6 | Shared | Desktop edition first |
| Q-21 | Unattended security updates (security-only, auto) versus manual OS updates | Phase 6 | Owner | Security-only automatic, with a reboot window at night |
| Q-22 | Git LFS for Blender sources and large textures? | Phase 5 (3D assets) | Shared | Avoid at first; keep only optimized GLB in git; revisit if sources exceed ~50 MB |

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
| U-10 | WebGL performance of the room model in kiosk Chromium on the Pi 5 | Benchmark | 6 |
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
