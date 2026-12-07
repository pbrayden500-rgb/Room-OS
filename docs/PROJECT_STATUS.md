# ROOM OS — Project Status

| | |
|---|---|
| Last updated | 2026-12-07 |
| Current phase | **Phase 4 — Interactive prototype: in progress** (authorized 2026-12-07; milestones in `docs/phases/PHASE-04-DEVLOG.md`) |
| Next phase | Phase 5 — Software implementation (**not started**; needs explicit approval) |
| Working branch | `phase-4/prototype` (from the approved 3B commit `d138498`) |
| `main` branch | Exists, created from the approved 3A commit `37d8e3b`. Nothing from 3B is merged into it |
| GitHub default branch | **Still `claude/room-os-init-2agltn`.** Changing it was refused from this environment (HTTP 403: repository settings writes are not permitted through the session proxy). The owner needs to switch it manually (§6) |
| Application code | Frontend prototype in `frontend/` (simulation only); no backend |
| Deployed | No. Nothing published anywhere |

---

## 1. Phase overview

| Phase | Name | Status |
|---|---|---|
| 1 | Product planning | ✅ Complete |
| 2 | Hardware selection | ✅ Core selected · battery approved as a **future feature** (no purchase) · RF purchases **not authorized** |
| 3 | Architecture and design | ✅ 3A approved · ✅ 3B approved (with Phase 4 refinements) |
| 4 | Interactive prototype | 🟡 **In progress** on `phase-4/prototype` |
| 5 | Software implementation | ⬜ Not started |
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
| `phase-4/prototype` | `d138498` + Phase 4 milestone commits | Phase 4 work. **Not merged** |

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
| Any performance number | 🎯 Target only, none measured |

## 6. Known issues and owner actions

1. **Default branch (owner action):** on GitHub (web), open the repository → **Settings** → **General** → **Default branch** → click the switch icon → choose **`main`** → **Update** → confirm. Afterwards, `claude/room-os-init-2agltn` can be kept as history (recommended) or deleted.
2. **Primary-source access:** some primary pages could not be fetched from the development environment in 3A; `[REPORTED]` facts still need re-checking before implementation.
3. **Fonts are not bundled:** the wireframes render with system fallback fonts. Real-font samples (Fraunces + Inter proposed) are compared at the start of Phase 4.
4. **Room geometry, light positions and artwork are placeholders.** Nothing is final until the room survey and the owner's artwork.
5. **Prices** in `BUDGET.md` are estimates, not verified against live retailers.
6. Not done from the 3A proposal for 3B, by decision: the OpenAPI outline (→ Phase 5) and device profile drafts (→ Phase 4 simulator). See `docs/phases/PHASE-03B-DESIGN.md`.

## 7. Budget snapshot (conservative counting)

- Cap: $300 (excluding the Pi).
- **Total hardware value committed:** about $162–203 (Christmas items counted), leaving about $97–138. `[ESTIMATE]`
- **Out-of-pocket spent:** $0.
- No purchases are approved. Details: `BUDGET.md` §6.

## 8. Immediate next steps (after owner approval)

1. Owner reviews the 3B previews (on the iPhone: `PROTOTYPE_REVIEW_PLAN.md` §4) and approves, amends or rejects 3B.
2. Owner switches GitHub's default branch to `main` (§6.1).
3. Owner answers the Phase 4 decisions: Q-04 (fonts), Q-09 (light names), Q-17 (review method), Q-26, Q-28, Q-29.
4. When convenient: the room survey (`ROOM_SURVEY_GUIDE.md`), and final artwork created by the owner (`ROOM_VISUALIZATION_PLAN.md` §9).
5. Only after explicit approval: begin Phase 4.

## 9. History

| Date | Event |
|---|---|
| 2026-12-07 | Phase 3A initialization: repository structure, 16 planning documents, private references preserved, initial research. Branch `claude/room-os-init-2agltn` |
| 2026-12-07 | Phase 3A approved. `main` created from `37d8e3b`; `phase-3b/design` created |
| 2026-12-07 | Phase 3B design delivered on `phase-3b/design`: design system and tokens, 36 wireframe previews, 12 specifications, earlier docs updated. Awaiting approval |
| 2026-12-07 | Phase 3B approved with refinements; Phase 4 authorized. `phase-4/prototype` created from `d138498`. M1 (shell, routing, CI) committed. M2 (contract, simulator, room store) committed. M3 (room visualization, placeholder room package, `ROOM_ARTWORK_INTEGRATION.md`) committed |
