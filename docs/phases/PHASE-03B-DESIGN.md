# Phase 3B — Design: Implementation Record

| | |
|---|---|
| Date | 2026-12-07 |
| Branch | `phase-3b/design` (from `37d8e3b`, the approved 3A commit) |
| Scope | Design system, information architecture, wireframes, interface specifications, room visualization plan, survey guide, review plan and the Phase 4 plan. **No application code, no production backend, no hardware integration, no deployment, no final artwork** |
| Status | Complete. **Awaiting owner approval** |

## Objectives

Carry out the Phase 3B Authorization and Design Directive: set up `main` and a 3B branch, design the complete interface (touchscreen first, plus iPhone and desktop), define the image-based hybrid room visualization, specify sleep and power states, update the budget rules, propose a secure iPhone review method, and plan Phase 4.

## What was done

| Directive item | Result |
|---|---|
| 1. GitHub | `main` created from `37d8e3b` and pushed; `phase-3b/design` created from the same commit; `claude/room-os-init-2agltn` preserved unchanged. **Setting `main` as the default branch was refused** from this environment (HTTP 403, repository settings writes not permitted through the session proxy); owner instructions are in `PROJECT_STATUS.md` §6 |
| 2. Approved stack | Recorded as approved (AD-01…AD-06); AD-03 amended (no React Three Fiber in the core) |
| 3. Hybrid visualization | `ROOM_VISUALIZATION_PLAN.md`; demonstrated with a pure-CSS compositor in `design/wireframes/visualization.html` (V-01 layers, V-02 lighting states, V-03 responsive crop). Placeholder art is generated geometry, clearly labelled, with no lights baked in |
| 4. Visual identity | `DESIGN_SYSTEM.md` and `design/tokens/tokens.css` |
| 5. Touchscreen first | Panel boards rendered at exactly 1280 × 720 device pixels (1024 × 576 CSS at scale 1.25), plus one check at scale 1.5 (853 × 480 CSS); `RESPONSIVE_LAYOUTS.md` covers panel, iPhone and desktop separately |
| 6. IA and wireframes | `INFORMATION_ARCHITECTURE.md`, `SCREEN_INVENTORY.md` (57 screens and states); wireframes for Home, Devices, Scenes, Routines, Assistant, Music sync, Climate, Room editor, Customize, Settings, Diagnostics and Setup |
| 7. Sleep and ambient states | `POWER_MANAGEMENT_UI.md`; previews S-01…S-08; wake-shield specified (first touch never triggers a command) |
| 8. Budget | `BUDGET.md` v1.1: conservative counting, two ledgers, battery future-only, no RF purchases, RTC battery under consideration; routines hold on an untrusted clock (RTN-12, AD-11) |
| 9. iPhone review | `PROTOTYPE_REVIEW_PLAN.md`: private repository gallery plus images in the Claude conversation for 3B; LAN dev server (or, with approval, a private Claude artifact or Codespaces private port) for Phase 4; GitHub Pages, Funnel and port forwarding rejected |
| 10. Deliverables | 12 new specifications, `design/` directory with 36 previews, earlier docs updated |

## Deviations from the 3A roadmap's proposed 3B list

| Proposed in 3A | Outcome | Reason |
|---|---|---|
| API contract draft (OpenAPI outline) | Deferred to Phase 5 | The Phase 4 `RoomApi` TypeScript interface (with the simulator) will settle the shape first; the OpenAPI schema is generated from the FastAPI backend |
| Device profile drafts for L-01…L-07 | Deferred to Phase 4 milestone M2 | They are needed by the simulator, and Q-06/Q-09 (locations, names) and several capability unknowns are still open |
| Moodboard and type samples | Replaced by the design system and wireframes; real-font samples deferred to the start of Phase 4 | Fonts are not bundled yet; the wireframes use system fallback fonts |

## How the wireframes were produced

- HTML/CSS boards in `design/wireframes/` using the tokens; rendered with the Chromium build pre-installed in the development container through Playwright (`design/scripts/render-previews.cjs`), at device-scale factors 1.25 (panel), 1.5 (one panel check), 2 (iPhone) and 1 (desktop).
- PNGs were losslessly optimized with Pillow (`design/scripts/optimize_previews.py`; pixel-identical check), reducing 16.0 MB to about 10 MB.
- Every preview was reviewed by eye on a contact sheet and individually; layout faults found and fixed are listed below.

## Calculations performed

- WCAG contrast ratios for all text and UI tokens on all surfaces (`DESIGN_SYSTEM.md` §2.3). Correction: danger on Obsidian is 5.8 : 1, not 5.9 : 1.
- Physical target sizes at scale 1.25 and 1.5 from an assumed pixel pitch of about 0.121 mm `[ASSUMPTION; NEEDS-TEST]`.
- Cover-fit mapping, safe area and the room-container aspect rule (1.05–2.0) (`ROOM_VISUALIZATION_PLAN.md`).
- Brightness-to-intensity curve and Kelvin-to-RGB table used by overlays.
- Mask memory estimate (≤ 64 MB decoded).

## Tests and checks

No application code exists, so no unit tests were run. Checks performed:

| Check | Result |
|---|---|
| Preview dimensions (panel 1280 × 720, etc.) | Pass after fixing an off-by-one clip (1280 × 721) |
| Lossless optimization | Pixel-identical for all 36 images |
| Chromium feature support (`plus-lighter`, container query units, CSS trig functions, WebGL2) | Supported in the container's Chromium build only; Pi kiosk and iPhone Safari not tested |
| Relative markdown links | Checked by script before commit |
| Secret and personal-data scan of the diff | Checked by script before commit |
| Private references | No file in `design/` is derived from `docs/references/` |

## Issues found during review and fixed

- Segmented control label wrapping ("Attention · 2").
- P-03 side sheet overflow; P-05 chip overlapping a hotspot; P-07 action buttons cut off; P-11 label collisions; P-12 overflow; P-14 empty space; P-16 numeric PIN field showing a QWERTY keyboard.
- Desktop Home: a tall hero crop hid the LED strip → fixed by a 3:2 room view and documented as the aspect rule.
- Visualization board cropping; wake ripple position; informative timestamps using the faint text colour (changed to muted).

## Known issues and limitations

1. Default branch still the init branch (owner action).
2. Fonts not bundled; final typography unverified visually.
3. All room geometry, hotspot coordinates and art are placeholders.
4. Physical sizes and all display behaviour (sleep, wake, backlight) are unverified on hardware.
5. Research sources for the review plan were read through search results, not opened in full; labelled `[REPORTED]`.

## Approval gate

The owner reviews the 3B report, the previews and the specifications. On approval, and only then: Phase 4 (interactive prototype) per `PHASE_4_IMPLEMENTATION_PLAN.md`, after the decisions in its §9. Merging 3B into `main` needs separate explicit approval.
