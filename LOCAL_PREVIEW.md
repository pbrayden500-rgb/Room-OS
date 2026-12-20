# ROOM OS on this Mac

Open **http://127.0.0.1:8780/** while the local preview is running. It uses the React app and FastAPI service together, with the actual B13 bedroom artwork. Every light and sensor remains simulated.

To start it again, double-click **Start ROOM OS.command** in this folder, or run it from Terminal. Keep that Terminal window open; Control-C stops the service. The launcher binds only to this Mac's loopback address and uses its own persistent database in `backend/var/local-preview/`. No Claude subscription is required.

## What to try

- Switch between Room and Posters. The picture on Home is display-only, as in the latest integration branch.
- Use the light list's power switches and brightness sliders; tap a light's name for its supported colour controls.
- Open Scenes, try Evening or Poster showcase, then return Home to see the lighting.
- Open the same address in another browser window; both screens share state through the backend.
- Use Settings → Room view to inspect the private package and zone mapping.

L01–L09 are active. L10 and L11 are retired. In the poster view, L09 is left, L08 middle and L07 right. One-way lights may show Unknown after restarting; their controls explain how to correct the assumed state. This is existing simulation behaviour.

## Source and privacy

**2026-12-20 continuation:** The approved verification and cleanup are on
`codex/pre-deployment-verification`. The local snapshot history remains separate from upstream;
the authorized GitHub publication is based on upstream `20d99d5` and preserves that ancestry.
See `docs/phases/SOFTWARE-FREEZE.md`. The retrieval details below describe the original import.


This is a local source snapshot of `pbrayden500-rgb/Room-OS`, branch `phase-5/room-integration`, commit `20d99d5ac785807a90cbb4e22d84351ddc21910b` (2026-12-14 UTC). All 467 downloaded files were checked against their GitHub blob hashes. Historical screenshot and reference-photo folders were omitted. This local repository has its own history on `codex/local-preview`, with no remote configured; it is not a Git clone of the upstream history. See `SOURCE_SNAPSHOT.json`.

The upstream default branch was still the old `claude/room-os-init-2agltn`. At retrieval, upstream `main` was `6c1d417`; the integration branch had one additional commit making Home's room display-only. No upstream branch, commit, setting or merge was changed here.

The existing installer validated and copied the local `Dashboard.zip` and `B13.zip` into `frontend/room-private/b13/`. That directory, the database, dependencies, and builds are Git-ignored. The artwork is served at runtime and is not inside the frontend build. Nothing is publicly hosted, and the launcher refuses an inventory with non-simulated hubs.

## Rebuild or reinstall

From the repository root:

```sh
(cd backend && uv sync --frozen --python 3.11)
(cd frontend && npm ci && npm run build:pi)
./'Start ROOM OS.command'
```

The first two steps need network access to install packages; normal use of the completed local preview does not.

The renderer comparison page uses the private Blender reference images:

<http://127.0.0.1:8780/room-verify.html?base=room-private/b13&refs=room-private/b13/reference&ceiling=1>

Validation results are recorded in `docs/phases/LOCAL-PREVIEW-VERIFICATION.md`. Raspberry Pi performance and real lighting hardware remain untested.
