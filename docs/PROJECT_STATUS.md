# ROOM OS — Project Status

| | |
|---|---|
| Last updated | 2026-12-09 |
| Current phase | **Phase 5 — Production backend: complete, awaiting owner approval** (record `docs/phases/PHASE-05-BACKEND.md`), followed by a **targeted UI refinement, awaiting owner review** (record `docs/phases/PHASE-05-UI-REFINEMENT.md`). **Backend development is paused** until the refinement is reviewed |
| Next phase | Phase 6 — Raspberry Pi deployment (**not started**; needs explicit approval and the hardware) |
| Working branch | `phase-5/ui-refinement` (from `phase-5/backend` at `0efc58c`) |
| `main` branch | Exists, created from the approved 3A commit `37d8e3b`. Nothing from 3B is merged into it |
| GitHub default branch | **Still `claude/room-os-init-2agltn`.** Changing it was refused from this environment (HTTP 403: repository settings writes are not permitted through the session proxy). The owner needs to switch it manually (§6) |
| Application code | Backend service in `backend/` and frontend in `frontend/`. **Simulation only:** no real light is controlled |
| Deployed | Nothing is deployed, on the Pi or publicly. A **private, owner-only Claude preview** (in-browser simulator, placeholder art) exists for the iPhone review |

---

## 1. Phase overview

| Phase | Name | Status |
|---|---|---|
| 1 | Product planning | ✅ Complete |
| 2 | Hardware selection | ✅ Core selected · battery approved as a **future feature** (no purchase) · RF purchases **not authorized** |
| 3 | Architecture and design | ✅ 3A approved · ✅ 3B approved (with Phase 4 refinements) |
| 4 | Interactive prototype | ✅ Approved at `a50b04f` (2026-12-08). Room editor and artwork import on hold for the Blender model |
| 5 | Software implementation (production backend) | 🟡 **Complete, awaiting approval** on `phase-5/backend`; UI refinement awaiting review on `phase-5/ui-refinement` |
| 6 | Raspberry Pi deployment | ⬜ Blocked on hardware arrival + approval |
| 7 | Physical lighting integration | ⬜ Blocked on hardware arrival + approval |
| 8 | Physical assembly | ⬜ Blocked on hardware arrival + approval |
| 9 | Advanced features | ⬜ Not started (optional 3D view now lives here) |
| 10 | Final testing | ⬜ Not started |

## 2. Branches

| Branch | Points at | Purpose |
|---|---|---|
| `main` | `37d8e3b` (approved 3A) | Stable. Merges need explicit owner approval |
| `claude/room-os-init-2agltn` | `37d8e3b` | Original 3A branch, preserved unchanged (currently GitHub's default) |
| `phase-3b/design` | `d138498` | Approved Phase 3B work. **Not merged** |
| `phase-4/prototype` | `a50b04f` | Approved Phase 4 work. **Not merged** |
| `phase-5/backend` | `0efc58c` | Phase 5 work. **Not merged** |
| `phase-5/ui-refinement` | `0efc58c` + refinement commits | Owner's targeted UI refinement. **Not merged** |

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
| Backend tests | ✅ 154 passed, 1 skipped (not applicable), 1 hardware test deselected; ruff and mypy `--strict` clean (development container, 2026-12-08) |
| Frontend tests | ✅ Unit 250/250; end-to-end against the simulator 477 passed, 13 skipped (conditional), 0 failed, axe no violations; end-to-end against the real backend 5/5 (development container, 2026-12-09, UI refinement) |
| CI | ✅ Backend and frontend workflows green on `phase-5/backend` (GitHub Actions); `phase-5/ui-refinement` not yet checked in CI at the time of writing |
| Performance | 🖥️ Development-container figures only (`PERFORMANCE_BUDGET.md` §11a frontend, §11b backend); every Pi number is still a 🎯 target |
| Hardware adapters | ❌ Not built (Phase 7). Devices configured for real adapters show offline and nothing is sent |

## 6. Known issues and owner actions

1. **Default branch (owner action):** on GitHub (web), open the repository → **Settings** → **General** → **Default branch** → click the switch icon → choose **`main`** → **Update** → confirm. Afterwards, `claude/room-os-init-2agltn` can be kept as history (recommended) or deleted.
2. **Primary-source access:** some primary pages could not be fetched from the development environment in 3A; `[REPORTED]` facts still need re-checking before implementation.
3. **Fonts:** Fraunces and Inter are self-hosted in the Phase 4 app (pinned `@fontsource-variable` packages, bundled by Vite; no font CDN; `frontend/src/styles/fonts.css`). The Phase 3B wireframes still render with system fallback fonts.
4. **Room geometry, light positions and artwork are placeholders.** Nothing is final until the room survey and the owner's artwork.
5. **Prices** in `BUDGET.md` are estimates, not verified against live retailers.
6. The OpenAPI contract deferred from 3A now exists (`docs/api/openapi.json`, Phase 5).
7. **UI refinement (2026-12-09):** the owner removed the PIN, sign-in and setup from the app, so ROOM OS is for the trusted local network only. The backend still contains its PIN and session code, unused; removing it, and letting phones on the home network reach the service (Q-33), are follow-ups that need backend work, paused until review. Battery and administrative features have no UI for now.
8. **Phase 5 known limitations** (details in `docs/phases/PHASE-05-BACKEND.md` §6): every device is simulated; the service listens on loopback only, so phones cannot reach it until Q-33 is decided in Phase 6; sun times are fixed simulated values until a location is set (Q-12); **Shut down** is logged but does not power off the Pi, and **Updates** report "not available", until Phase 6; the longest soak run was 15 minutes in a container, not the roadmap's 24 hours on a Pi.

## 7. Budget snapshot (conservative counting)

- Cap: $300 (excluding the Pi).
- **Total hardware value committed:** about $162–203 (Christmas items counted), leaving about $97–138. `[ESTIMATE]`
- **Out-of-pocket spent:** $0.
- No purchases are approved. Details: `BUDGET.md` §6.

## 8. Immediate next steps

1. **Owner:** review the UI refinement (`docs/phases/PHASE-05-UI-REFINEMENT.md`, screenshots in `design/previews/prototype/`, the private preview), then approve or list changes. Backend development resumes only after that.
2. **Owner:** review the Phase 5 report (`docs/phases/PHASE-05-BACKEND.md`), then approve, or list changes. Phase 6 (Pi deployment) starts only after explicit approval and when the hardware has arrived.
3. **Owner decisions when convenient:** confirm or change Q-14 (one-way lights unknown after a restart); Q-33 (phones on the home network, now without sign-in) and Q-10 (HTTPS) are needed for Phase 6; Q-11 is superseded by the PIN removal; Q-12 (location for sun times) before sun routines use real times.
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
