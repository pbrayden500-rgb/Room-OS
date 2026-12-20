# ROOM OS — Project Status

| | |
|---|---|
| Last updated | 2026-12-20 (owner-approved software freeze) |
| Current phase | **Phase 5 — Production backend.** The UI refinement was **approved** (2026-12-09). The **local-network simplification** is complete (record `docs/phases/PHASE-05-LAN-SIMPLIFICATION.md`). The **bedroom visualization integration** (B13 Blender package + the Dashboard's WebGL compositor, nine zones L01–L09) was **approved by the owner on 2026-12-13** (record `docs/phases/PHASE-05-ROOM-INTEGRATION.md`) and **merged into `main` on 2026-12-14** (fast-forward, owner approval). Physical deployment has **not** started |
| Next phase | Phase 6 — Raspberry Pi deployment (**not started**; needs explicit approval and the hardware) |
| Working branch | `codex/pre-deployment-verification`, based on upstream `phase-5/room-integration` at `20d99d5` |
| `main` branch | Holds all approved work through the bedroom visualization integration (fast-forwarded to `phase-5/room-integration` on 2026-12-14). GitHub's default branch is still `claude/room-os-init-2agltn` |
| GitHub default branch | **Still `claude/room-os-init-2agltn`.** Changing it was refused from this environment (HTTP 403: repository settings writes are not permitted through the session proxy). The owner needs to switch it manually (§6) |
| Application code | Backend service in `backend/` and frontend in `frontend/`. **Simulation only:** no real light is controlled. The bedroom artwork is a **private** package installed outside Git (`docs/ROOM_ARTWORK_INTEGRATION.md` §0) |
| Deployed | Nothing is deployed, on the Pi or publicly. A **private, owner-only Claude preview** (in-browser simulator, placeholder art) exists for the iPhone review |

---

## Local continuation — 2026-12-19

**2026-12-20 finalization:** The owner approved the software results and authorized committing
and pushing the development branch. The feature list is frozen. Two older tracked bedroom
photos are removed from this branch and preserved as verified, ignored local copies. They remain
in older history and unchanged branches. The installation bundle excludes all private artwork.
See `docs/phases/SOFTWARE-FREEZE.md` for final regression/privacy checks and `deploy/PI_INSTALL.md`
for exact beginner installation commands. Physical Pi installation, kiosk performance and actual
lights remain untested. No main merge or public deployment. The existing preview database is preserved.

The publication uses the authenticated GitHub connector to create a development commit with
parent `20d99d5`; it does not replace upstream history with the independent local snapshot.
All unrelated upstream files and existing branch heads are retained. Local snapshot commits are
also retained. The publication receipt and final remote commit are supplied with the delivery.

[VERIFIED] The authorized private GitHub repository contains `phase-5/room-integration` at `20d99d5ac785807a90cbb4e22d84351ddc21910b`. `main` is `6c1d4175a3d2ed928d1d449b0a25998201962136`, one commit behind it; the extra integration commit makes Home's room display-only. The default branch remains `claude/room-os-init-2agltn`. These source-head observations predate the owner-authorized development-branch publication; no main merge or deployment is included.

The local source snapshot is tracked independently on `codex/local-preview`, without upstream Git history or a configured remote. `SOURCE_SNAPSHOT.json` records the source and file verification. The private B13/Dashboard package is installed locally. `Start ROOM OS.command` runs the existing React/FastAPI prototype on this Mac at `http://127.0.0.1:8780/`, with simulated lights, loopback-only access and a dedicated database. Home's display-only image and right-side controls are preserved.

Instructions: `LOCAL_PREVIEW.md`. Current local validation: `docs/phases/LOCAL-PREVIEW-VERIFICATION.md`. Phase 6 and real hardware work remain unstarted.

## 1. Phase overview

| Phase | Name | Status |
|---|---|---|
| 1 | Product planning | ✅ Complete |
| 2 | Hardware selection | ✅ Core selected · battery approved as a **future feature** (no purchase) · RF purchases **not authorized** |
| 3 | Architecture and design | ✅ 3A approved · ✅ 3B approved (with Phase 4 refinements) |
| 4 | Interactive prototype | ✅ Approved at `a50b04f` (2026-12-08). Room editor and artwork import on hold for the Blender model |
| 5 | Software implementation (production backend) | 🟡 Backend complete; UI refinement ✅ approved; local-network simplification complete; bedroom visualization integration ✅ approved (2026-12-13) on `phase-5/room-integration` |
| 6 | Raspberry Pi deployment | ⬜ Blocked on hardware arrival + approval |
| 7 | Physical lighting integration | ⬜ Blocked on hardware arrival + approval |
| 8 | Physical assembly | ⬜ Blocked on hardware arrival + approval |
| 9 | Advanced features | ⬜ Not started (optional 3D view now lives here) |
| 10 | Final testing | ⬜ Not started |

## 2. Branches

| Branch | Points at | Purpose |
|---|---|---|
| `main` | `phase-5/room-integration` (merged 2026-12-14) | Stable. Merges need explicit owner approval |
| `claude/room-os-init-2agltn` | `37d8e3b` | Original 3A branch, preserved unchanged (currently GitHub's default) |
| `phase-3b/design` | `d138498` | Approved Phase 3B work. **In `main`** since the 2026-12-14 merge |
| `phase-4/prototype` | `a50b04f` | Approved Phase 4 work. **In `main`** since the 2026-12-14 merge |
| `phase-5/backend` | `0efc58c` | Phase 5 work. **In `main`** since the 2026-12-14 merge |
| `phase-5/ui-refinement` | `1d35f8e` | Owner's targeted UI refinement (approved 2026-12-09). **In `main`** since the 2026-12-14 merge |
| `phase-5/lan-simplification` | `5f544c2` | PIN and sign-in removed from the backend, local-network access, minor UI refinements, Pi prep. **In `main`** since the 2026-12-14 merge |
| `phase-5/room-integration` | `5f544c2` + this work | B13 bedroom visualization, WebGL compositor, nine zones, Settings → Room view. **Merged into `main` 2026-12-14** (fast-forward; includes `phase-5/lan-simplification` and `phase-5/ui-refinement`) |

## 3. Approved decisions (Phase 3B directive)

| Decision | Where recorded |
|---|---|
| Stack: Python/FastAPI, React/TypeScript/Vite, SQLite, WebSockets, direct modular adapters, Chromium kiosk, ARM64 Raspberry Pi OS; Home Assistant optional; Tailscale later | `SYSTEM_ARCHITECTURE.md` AD-01…AD-06 |
| **Image-based hybrid room visualization is primary**; 3D is optional future | `SYSTEM_ARCHITECTURE.md` AD-10, `ROOM_VISUALIZATION_PLAN.md` |
| Visual identity: ROOM OS, cinematic minimalism; near-black, charcoal, amber, ivory | `DESIGN_SYSTEM.md` |
| Christmas items counted against the $300 cap until confirmed; two ledgers | `BUDGET.md` §1, §6 |
| ~18 Wh battery approved as a future feature; **no purchase approved** | `BUDGET.md`, `POWER_MANAGEMENT_UI.md` §6 |
| **No RF hardware purchases authorized** | `BUDGET.md` §4 |

Still awaiting approval: the 3B design system, wireframes and specifications as a whole, and the decisions listed in `PHASE_4_IMPLEMENTATION_PLAN.md` §9.

## 4. Hardware status

| Item | Status |
|---|---|
| Raspberry Pi 5 (4 GB) | Ordered, not received |
| Touch Display 2, SmartiPi Touch Pro 3 Large, Active Cooler, 27 W PSU, 64 GB microSD, BroadLink RM4 Mini, HTS2 | Requested (Christmas) |
| Seven existing lights | Owned and installed; **locations not yet documented** (use `ROOM_SURVEY_GUIDE.md`) |
| RTC battery | Under consideration; routines handle an untrusted clock safely regardless |
| RF tooling | **Not authorized** |
| Battery / UPS | Future feature; not approved for purchase |

## 5. Verification status of key facts

| Topic | Status |
|---|---|
| Repository private | ✅ Verified (GitHub API, 2026-12-07) |
| `main` created from `37d8e3b`; init branch preserved | ✅ Verified (GitHub API branch list) |
| Reference images preserved; no GPS metadata | ✅ Verified in 3A |
| Wireframes rendered at exact panel pixels (1280 × 720) | ✅ Verified (image dimensions checked) |
| CSS `plus-lighter`, container query units, WebGL2 in Chromium | ✅ Verified in this environment's Chromium build only; ❓ Pi kiosk Chromium and iPhone Safari unknown |
| Token contrast ratios | ✅ Calculated (`DESIGN_SYSTEM.md` §2.3) |
| Physical touch-target sizes | 🧮 Calculated from an assumed pixel pitch (≈ 0.121 mm) · 🧪 needs measurement |
| Touch Display 2 resolution / touch / power | 📄 Reported |
| Govee H617A / BroadLink protocols | 📄 Reported · 🧪 needs test |
| RF ceiling light protocols | ❓ Unknown |
| Touch-to-wake, wake-shield on hardware | ❓ Unknown · 🧪 needs test (Phase 6) |
| Room view performance on the Pi | ❓ Unknown · 🧪 needs test (Phase 6) |
| Backend tests | ✅ 154 passed, 1 skipped (not applicable), 1 hardware test deselected; ruff and mypy `--strict` clean (development container, 2026-12-09, local-network simplification) |
| Frontend tests | ✅ Unit 247/247; end-to-end against the simulator 477 passed, 13 skipped (conditional), 0 failed, axe no violations; end-to-end against the real backend 6/6; local-network refusals checked against the running service (development container, 2026-12-09) |
| CI | ✅ Backend and frontend workflows green on `phase-5/backend` (GitHub Actions); `phase-5/lan-simplification` not yet checked in CI at the time of writing |
| Performance | 🖥️ Development-container figures only (`PERFORMANCE_BUDGET.md` §11a frontend, §11b backend); every Pi number is still a 🎯 target |
| Hardware adapters | ❌ Not built (Phase 7). Devices configured for real adapters show offline and nothing is sent |

## 6. Known issues and owner actions

1. **Default branch (owner action):** on GitHub (web), open the repository → **Settings** → **General** → **Default branch** → click the switch icon → choose **`main`** → **Update** → confirm. Afterwards, `claude/room-os-init-2agltn` can be kept as history (recommended) or deleted.
2. **Primary-source access:** some primary pages could not be fetched from the development environment in 3A; `[REPORTED]` facts still need re-checking before implementation.
3. **Fonts:** Fraunces and Inter are self-hosted in the Phase 4 app (pinned `@fontsource-variable` packages, bundled by Vite; no font CDN; `frontend/src/styles/fonts.css`). The Phase 3B wireframes still render with system fallback fonts.
4. **Room geometry, light positions and artwork are placeholders.** Nothing is final until the room survey and the owner's artwork.
5. **Prices** in `BUDGET.md` are estimates, not verified against live retailers.
6. The OpenAPI contract deferred from 3A now exists (`docs/api/openapi.json`, Phase 5).
7. **Local-network access (2026-12-09, owner approval):** there is no PIN, sign-in, session or setup anywhere. Anyone on the trusted home Wi-Fi can use ROOM OS; the service refuses clients outside the private ranges, unknown Host names and cross-site requests (`SECURITY_PLAN.md` §3). Plain HTTP on the LAN until Q-10 is decided. The refusals have been tested in the development container, not yet on the Pi from a real phone `[NEEDS-TEST]`.
8. **Phase 5 known limitations** (details in `docs/phases/PHASE-05-BACKEND.md` §6): every device is simulated; sun times are fixed simulated values until a location is set (Q-12); **Shut down** is logged but does not power off the Pi, and **Updates** report "not available", until Phase 6; the longest soak run was 15 minutes in a container, not the roadmap's 24 hours on a Pi. Battery and administrative features have no UI for now.

## 7. Budget snapshot (conservative counting)

- Cap: $300 (excluding the Pi).
- **Total hardware value committed:** about $162–203 (Christmas items counted), leaving about $97–138. `[ESTIMATE]`
- **Out-of-pocket spent:** $0.
- No purchases are approved. Details: `BUDGET.md` §6.

## 8. Immediate next steps

1. **Owner:** review the local-network simplification (`docs/phases/PHASE-05-LAN-SIMPLIFICATION.md`, screenshots in `design/previews/prototype/`, the private preview), then approve or list changes.
2. **Owner:** approve Phase 5 as a whole, and Phase 6 (Raspberry Pi deployment) when the hardware has arrived. Nothing is installed on a Pi before that.
3. **Owner decisions when convenient:** Q-10 (HTTPS on the LAN) before installing the app on phones as a PWA; Q-12 (location for sun times) before sun routines use real times; confirm or change Q-14 (one-way lights unknown after a restart).
4. Owner switches GitHub's default branch to `main` (§6.1). Nothing is merged into `main` without approval.
5. Owner: the Blender room model (in progress). Its renders go into the room package as described in `ROOM_ARTWORK_INTEGRATION.md`; the files stay out of Git by default (Q-27).

## 9. History

| Date | Event |
|---|---|
| 2026-12-07 | Phase 3A initialization: repository structure, 16 planning documents, private references preserved, initial research. Branch `claude/room-os-init-2agltn` |
| 2026-12-07 | Phase 3A approved. `main` created from `37d8e3b`; `phase-3b/design` created |
| 2026-12-07 | Phase 3B design delivered on `phase-3b/design`: design system and tokens, 36 wireframe previews, 12 specifications, earlier docs updated. Awaiting approval |
| 2026-12-07 | Phase 3B approved with refinements; Phase 4 authorized. `phase-4/prototype` created from `d138498`. M1 (shell, routing, CI) committed. M2 (contract, simulator, room store) committed. M3 (room visualization, placeholder room package, `ROOM_ARTWORK_INTEGRATION.md`) committed. M4 (device sheet, master power, groups, Devices screen) committed. M5 (Home dashboard, scenes library and editor) committed. Owner is building a Blender room model: room-model work paused, M7 room editor and artwork import on hold |
| 2026-12-08 | M6 part 1 (routines list and editor, Climate screen and chart) committed |
| 2026-12-08 | M6 part 2 (simulated assistant and music sync) committed. M6 complete |
| 2026-12-08 | M7 (Customize: theme, accessibility, Home and room-view preferences, units) committed. Room editor and artwork import still on hold for the Blender model |
| 2026-12-08 | M8 part 1 (screen sleep and wake-shield, simulated battery, owner PIN, Settings, More) committed |
| 2026-12-08 | M8 part 2 (first-run setup, kiosk on-screen keyboard, Diagnostics and simulator controls) committed. M8 complete |
| 2026-12-08 | M9 (code splitting, accessibility sweep, link-lost and error states, layout fixes, screenshot gallery, private preview, development-machine measurements) committed. **Phase 4 complete; awaiting approval** |
| 2026-12-08 | **Phase 4 scope refinement** (owner): AI assistant and music sync removed permanently from the app, contract (0.2.0), requirements, architecture (AD-12) and roadmap; Home rebalanced; private preview updated. Awaiting approval |
| 2026-12-08 | **Phase 4 approved** at `a50b04f`; Phase 5 authorized with the owner's product decisions (°F and 12-hour defaults, All Lights On restores previous settings, comfort 66–75 °F and 40–60 %, 5-minute unlock). `phase-5/backend` created |
| 2026-12-08 | Phase 5 milestones committed: service skeleton and SQLite store; device inventory, capabilities and command lanes; routines, clock trust, climate and restart recovery; REST and WebSocket API with auth; frontend HTTP client, sign-in and generated types; real-backend end-to-end tests; adapter contract and state-machine tests; measurements, deployment drafts and docs. **Phase 5 complete; awaiting approval** |
| 2026-12-09 | **Targeted UI refinement** (owner request) on `phase-5/ui-refinement`: Home reduced to a larger room view, master power and light rows with brightness sliders; climate in the top bar; PIN, sign-in, setup and More removed; diagnostics and appearance moved into Settings; battery and admin features deferred. Backend paused. **Awaiting review** |
| 2026-12-09 | **UI refinement approved.** **Local-network simplification** on `phase-5/lan-simplification`: PIN, sign-in, sessions, setup, reset and update-apply removed from the backend (contract 0.4.0, Argon2 dependency dropped); local-network checks (client address, Host, Origin, JSON) replace sign-in; shorter light names; slider grip; technical details collapsed; effects only where declared; Pi env and systemd drafts for home-network access. **Awaiting review**; physical deployment not started |
| 2026-12-13 | **Bedroom visualization integration** on `phase-5/room-integration`: B13 package drawn by the ported Dashboard WebGL compositor (Room and Posters views), nine zones L01–L09 (L10/L11 retired), Settings → Room view, private package installer and local preview, picture check 16/16 against the Blender references, backend shutdown-hang fix. **Approved by the owner (2026-12-13)**; not merged; physical deployment not started |
| 2026-12-14 | Owner approved merging: `main` fast-forwarded to `phase-5/room-integration` (`3ad9703`), which also brings in the UI refinement and local-network simplification. Physical deployment not started |
| 2026-12-14 | **Home's room is a picture only** (owner request) on `phase-5/room-integration`: no taps or focus targets in the room, controls only in the list; Room/Posters switch kept; three Appearance options that only affected tapping the room removed; static-mode note no longer covers the poster group. **Awaiting review**; not merged |
