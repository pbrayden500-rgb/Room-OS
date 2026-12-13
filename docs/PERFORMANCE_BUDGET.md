# ROOM OS — Performance Budget

| | |
|---|---|
| Document version | 1.2 (Phase 5: backend development-machine measurements, §11b) |
| Status | **Targets only on the Pi.** Development-machine measurements exist (§11a frontend, §11b backend); nothing has been measured on a Raspberry Pi yet |
| Last updated | 2026-12-08 |

Every number below is a **target or initial budget**. They are verified (or revised with justification) on the physical Raspberry Pi 5 in Phase 6. "Measured" columns stay empty until then.

---

## 1. Platform context

| Item | Value | Label |
|---|---|---|
| CPU | Raspberry Pi 5, 4× Cortex-A76 | `[VERIFIED]` product spec |
| RAM | 4 GB, shared by the OS, desktop, Chromium (with GPU memory) and the backend | — |
| GPU | VideoCore VII, used by Chromium WebGL through Mesa | WebGL acceleration in kiosk Chromium is `[NEEDS-TEST]` |
| Display | 1280 × 720 physical, about 60 Hz `[ASSUMPTION]` | — |
| Storage | microSD (wear-sensitive, moderate random I/O) | — |
| Power | Pi 5 idle reported at about 3–5 W; heavy load up to about 9–12 W; display extra (unknown) | `[REPORTED]` |

## 2. Memory budget

| Component | Budget (steady state) | Measured |
|---|---|---|
| OS + labwc desktop session | ≤ 600 MB | — |
| Chromium (browser + GPU + renderer, with the hybrid room view) | ≤ 1.0 GB (≤ 1.2 GB if the optional 3D view is ever enabled) | — |
| ROOM OS backend (Python) | ≤ 150 MB RSS | — |
| Other services (bluetoothd, avahi, tailscaled later) | ≤ 150 MB | — |
| **Headroom** | **≥ 1.5 GB free / available** | — |
| Memory growth over a 72 h soak | ≤ 50 MB (no leaks) | — |

## 3. CPU and GPU budget

| Scenario | Target | Measured |
|---|---|---|
| Idle, screen on, Home visible, room view **at rest** (no animation) | Total CPU ≤ 10% averaged over 1 min | — |
| Idle, screen asleep | Total CPU ≤ 5% | — |
| Backend alone, idle (routines scheduled, adapters connected) | ≤ 2% CPU | — |
| Room lighting transition (overlay cross-fade, 7 lights) | ≥ 30 FPS; **goal 60 FPS**; no frame > 50 ms | — |
| Standard UI interactions (sheets, sliders, navigation) | 60 FPS; no frame > 50 ms | — |
| Room compositor fallback trigger | Median frame time > 40 ms during transitions, so switch to the pre-composited bitmap mode (`ROOM_VISUALIZATION_PLAN.md` §4.2) | — |

## 4. Responsiveness

| Metric | Target | Notes |
|---|---|---|
| Touch to visual acknowledgement | ≤ 100 ms | Optimistic UI |
| UI command to backend accepted (LAN) | ≤ 50 ms p95 | Local network |
| State change broadcast to other clients | ≤ 250 ms p95 | WebSocket |
| IR command: accepted to emitted | ≤ 300 ms p95 (excluding queueing behind other IR commands) | `[NEEDS-TEST]` BroadLink round trip |
| BLE command (connected) | ≤ 500 ms p95 | `[NEEDS-TEST]` |
| BLE command (needs reconnect) | ≤ 5 s, with a visible pending state | `[NEEDS-TEST]` |
| RF command (bridge) | ≤ 500 ms p95 | Depends on the eventual RF path |
| Scene applied (7 lights) | All commands sent ≤ 3 s | Ordering and rate limits |
| Wake from screen sleep | Visible ≤ 500 ms after touch | `[NEEDS-TEST]` |

## 5. Startup

| Metric | Target |
|---|---|
| Power-on to backend healthy | ≤ 30 s |
| Power-on to ROOM OS interactive on the touchscreen | ≤ 60 s |
| Backend restart to healthy | ≤ 5 s |
| Phone page load (LAN, cold) | ≤ 2 s to interactive; room artwork loads progressively (phone-sized variant) |

## 6. Frontend asset budget

| Asset | Budget |
|---|---|
| Initial JS (gzip) | ≤ 250 KB |
| Room background per variant (WebP, 2400 × 1600) | ≤ 600 KB file; phone variant (≈ 1200 × 800) ≤ 200 KB |
| Light masks (all lights, cropped, WebP alpha) | ≤ 1 MB total |
| Decoded room images in memory (backgrounds + masks) | ≤ 64 MB (`ROOM_VISUALIZATION_PLAN.md` §4.3) |
| Composited overlay layers on screen | ≤ 28 (7 lights × up to 4 overlays) |
| Fonts (self-hosted, subsetted WOFF2) | ≤ 200 KB |
| Optional future 3D chunk (Three.js + R3F, gzip), GLB and textures | Kept from the 3A plan for reference: ≤ 350 KB JS, ≤ 3 MB GLB, ≤ 6 MB textures; not loaded unless 3D is enabled |

## 7. Thermal

| Metric | Target | Notes |
|---|---|---|
| SoC temperature, idle in enclosure | ≤ 55 °C at a typical room temperature | `[ASSUMPTION]` target |
| SoC temperature, 60 min sustained UI + backend load in enclosure | ≤ 75 °C; **no throttling** | Pi firmware is reported to begin throttling at about 80 °C; verify with `vcgencmd get_throttled` |
| Under-voltage events | 0 | Official 27 W PSU |

## 8. Storage and database

| Metric | Budget |
|---|---|
| SQLite DB size after 1 year | ≤ 100 MB (retention policies) |
| Steady-state write rate (DB + logs) | Low; target ≤ 1 MB/hour average | 
| Sensor storage | 5-min averages; raw samples not persisted |
| State snapshot writes | Debounced (e.g. ≥ 5 s after last change) |
| journald | Capped (e.g. 100–200 MB) |
| Backups | ≤ 7 daily + 4 weekly retained |

## 9. Network

| Metric | Budget |
|---|---|
| WebSocket idle traffic per client | ≤ 1 KB/min (heartbeat) |
| Event burst per state change | ≤ 2 KB |
| Weather requests | ≤ 1 per 30 min, cached |

## 10. Power (future battery)

| Metric | Target |
|---|---|
| Average draw, screen on, idle | Measure (needed for battery sizing) |
| Average draw, screen asleep | Measure. Goal: noticeably lower than screen on |
| Battery runtime with about 18 Wh | Estimated about 2–3 h `[ASSUMPTION]`; measure |

## 11. Room view quality modes

| Mode | Settings | Trigger |
|---|---|---|
| Live layers | CSS overlays with additive blending, animated transitions | Default if the budget is met |
| Pre-composited | One bitmap rendered per state change (Canvas 2D "lighter"); instant swap or short cross-fade | Frame-time trigger, battery saver |
| Static | Pre-composited, no transitions | Reduced motion "Off", persistent low frame rate |
| List | No image | User choice, artwork failure |

The 3A tiers for a 3D room (DPR scaling, bloom, quality tiers) apply only if the optional 3D view is built later.

## 11a. Phase 4 development-machine measurements (not Raspberry Pi results)

Measured on 2026-12-08 with `npm run perf` (`frontend/tools/measure-performance.mjs`) against the production build of app version 0.4.0-prototype, in headless Chromium 158 with software rendering on a 4-core Intel Xeon (2.3 GHz) cloud container with 16.9 GB of RAM, at the panel's 1024 × 576 layout. The "4× CPU" runs slow the page's processor with Chromium's throttling: a rough stress hint, **not** a Pi simulation (the Pi 5's real speed, GPU and display path differ). **None of these numbers fills a "Measured" column above**; those wait for the Pi in Phase 6.

| What | 1× CPU | 4× CPU | Related target |
|---|---|---|---|
| First contentful paint | 68 ms | 208 ms | Phone page load ≤ 2 s (§5) |
| Navigation to Home with room hotspots shown (wall clock) | 155 ms | 625 ms | — |
| Long tasks while loading | 0 | 2 (341 ms in total) | — |
| Idle on Home, 10 s: main-thread busy | 0 % | 0 % | Idle CPU ≤ 10 % (§3) |
| Idle on Home, 10 s: layouts / style recalculations | 0 / 0 | 0 / 0 | No continuous rendering (directive §13) |
| Tap on a light's switch → changed card drawn (20 taps) | median 2.1 ms, p95 3.6 ms, max 6.9 ms | median 9.6 ms, p95 17.9 ms, max 27.1 ms | Touch to visual acknowledgement ≤ 100 ms (§4) |
| Frame intervals during three scene changes on Home (≈ 270 frames) | median 16.7 ms, max 16.8 ms, none > 50 ms | median 16.7 ms, max 66.7 ms, 1 > 50 ms | ≥ 30 FPS, no frame > 50 ms (§3) |
| JS heap after load → after visiting every screen three times (after garbage collection) | 5.9 MB → 6.8 MB | 6.0 MB → 6.9 MB | No leaks (§2) |

Build sizes (`npm run build`, gzip level 9 as measured by the script): first-load JS 609.3 KB (184.9 KB gzip; budget 250 KB), first-load CSS 77 KB (14.2 KB gzip), 20 lazily loaded chunks totalling 35.9 KB gzip (largest 4.4 KB), fonts 82.9 KB (budget 200 KB), placeholder room art 639.6 KB in 74 WebP files. Vite's own report gives 191.5 KB gzip for the same first-load script (it compresses at a different level).

After the scope refinement (2026-12-08, assistant and music sync removed) Vite reports a first-load script of 605.5 KB (184.8 KB gzip, was 191.5 KB) and CSS of 74.0 KB (13.8 KB gzip). The runtime measurements in the table above were not repeated; they were taken with both features present.

What these show: the prototype does no work while idle (timers only read the clock; nothing redraws), and the first bundle is within budget. What they do not show: real Pi CPU and GPU load, Chromium's memory on the Pi, the touchscreen's input latency, and the room view's cost at the panel's real 1280 × 720 pixels with hardware compositing. Those are Phase 6 tests.

## 11b. Phase 5 backend measurements (development container, not Raspberry Pi results)

Measured on 2026-12-08 with `backend/tools/measure.py` (raw results: `docs/performance/phase-5-backend-dev-machine.json` and `phase-5-backend-soak-15min.json`) on the same kind of 4-core x86-64 cloud container as §11a, Python 3.11, app 0.5.0, simulated inventory (7 lights, 1 sensor). The Pi 5's CPU is slower per core and its storage is a microSD card, so **none of these numbers fills a "Measured" column**; they show the design is light, not what the Pi will do.

| What | Result | Related target (Pi) |
|---|---|---|
| Start to healthy (`/api/v1/health`) | 0.55 s | Backend restart to healthy ≤ 5 s (§5) |
| Idle, one screen connected and pinging, 60 s | 0.2 % of one core | Backend idle ≤ 2 % CPU (§3) |
| Memory (RSS) idle / after load / peak | 66 MB / 72 MB / 84 MB | ≤ 150 MB RSS (§2) |
| Soak: 15 min, 1,103 commands, scenes and snapshots | 0.7 % of one core; RSS 66.5 → 66.8 MB, flat from minute 2 | No leaks (§2); the roadmap's 24 h soak is for the Pi |
| Full snapshot (`GET /snapshot`, 33.7 KB) | p50 3.4 ms, p95 4.4 ms | — |
| WebSocket ping round trip | p50 0.12 ms, p95 0.15 ms | — |
| Command accepted (POST → 202), one at a time | p50 3.5 ms, p95 4.3 ms | UI command accepted ≤ 50 ms p95 (§4) |
| Command result, **including the simulated radio delay** (IR ~180 ms, RF ~140 ms, BLE ~320 ms + read-back ~260 ms) | p50 185 ms, p95 750 ms | Says nothing about real hardware |
| 60 commands at once | 41 accepted (p95 54 ms), 19 refused with 429 by the rate limit, nothing else | Rate limit works under a burst |
| Fan-out: 20 screens, 85 events | Every screen got every event in the same order; first-to-last screen p95 0.95 ms, max 2.5 ms | Multi-client sync (roadmap Phase 5) |
| Graceful stop (SIGTERM) | 0.16 s, core stopped and database closed | — |

What these show: the service does almost nothing while idle (it sleeps until the next routine, reading or ping), its memory does not grow under a sustained mix of commands, it stays well inside its budgets with large margin, and every screen sees the same ordered events. What they do not show: the Pi's CPU and microSD timings, real radio latency, Bluetooth behaviour, or a 24-hour run. Those are Phase 6 and 7 tests.

## 11c. B13 room compositor (2026-12-13, development container, not Raspberry Pi results)

Measured with the app's own `AtlasRenderer` on the owner's private package (`room-verify.html`),
Chromium headless with **SwiftShader** (software WebGL through ANGLE/Vulkan, max texture 8192,
highp 23 bits). A software GPU is far slower at drawing than the Pi 5's VideoCore VII and
different in kind, so these numbers only show the work is bounded; **every Pi figure is
`[NEEDS-TEST]`** (after Christmas).

| View / size | Atlas fetch + decode + upload | One draw (incl. a `readPixels` stall) |
|---|---|---|
| main_iso 480 | 56 ms | 20.8 ms |
| main_iso 960 | 204 ms | 70.9 ms |
| poster_wall 480 | 74 ms | 20.0 ms |
| poster_wall 960 | 225 ms | 71.7 ms |

How the room view keeps the Pi's work down (checked by `e2e/lit-room.spec.ts`):

- **No idle redraw.** It draws only while the lights' gains move towards their targets (a short
  transition, or none with reduced motion) and stops; the draw counter is unchanged over 1.5 s
  idle.
- **No re-decode while a slider moves.** Each atlas is decoded and uploaded once; a brightness
  change only updates 33 shader uniforms. No `layers.png` request and no decode during a drag.
- **Size choice.** The smallest package size whose 1.25× covers the room's device pixels, limited
  by `MAX_TEXTURE_SIZE` (an atlas is 4× the tile width): 960 on the panel (720 device px), 480
  where 960 does not fit the GPU.
- **GPU memory.** At most one atlas at the largest size plus one at the smallest (a 960 atlas is
  3840 × 2880, about 44 MB as RGBA); never both views at 960. Switching views at 960 re-decodes
  (about 0.2 s here).
- **Context loss** shows the static picture and reloads after restore; everything is freed on
  unmount. Without WebGL (or high-precision shaders) the static unlit picture is shown with a note.

## 12. Measurement methods (Phase 6)

| Metric | Method |
|---|---|
| CPU and RAM | `pidstat` / `ps` sampling, `/proc/meminfo`, `systemd-cgtop` |
| FPS / frame time | In-app frame-time harness during lighting transitions (rolling median and p95) |
| Latency | Backend timestamps per command stage; client-side timing; high-speed phone video for physical response |
| Startup | Timestamps from journald (`systemd-analyze` + app log) |
| Thermal | `vcgencmd measure_temp` and `get_throttled`, logged every 10 s |
| Power | Inline USB-C power meter |

Results go into the "Measured" columns with the date, OS version and app version.
