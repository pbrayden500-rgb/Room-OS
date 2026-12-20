# ROOM OS — approved software freeze and Pi preparation

Owner approval: 2026-12-20. The software feature list is frozen. No interface redesign, new
functionality, hardware adapter, dependency upgrade, main merge or public deployment is included.
Physical installation has not begun.

## Private photograph cleanup

| File retained locally, removed from development-branch tracking | Verified SHA-256 |
| --- | --- |
| `docs/references/02-bedroom-bed-side.png` | `405585dba28a39b25239cc2e8c0ee97a5b85ebc12904efa868d03ef800be8b54` |
| `docs/references/03-bedroom-desk-side.png` | `82595de3c8a712f08edbb755c3cae1d407fd7961b5fe3c787714bf7e22384d81` |

The exact files were recovered from upstream `20d99d5` before removal; their Git blob IDs and
SHA-256 values match the originals. Local files have owner-only read/write permissions. Ignore
rules cover the reference directory, copies bearing either photograph name, private runtime
folders, ZIPs, EXRs, Blender sources and local release bundles. Git ignore rules do not prevent
intentional force-add operations.

**Historical limitation:** the photos remain in earlier commits and unchanged branches, including
main. The repository must remain private. No history was rewritten. Removing the current branch
copies is not a claim that all historical GitHub copies have been purged. The third-party dashboard
inspiration image is unchanged and is excluded from the installation bundle.

## Final checks

| Check | Result | Evidence |
| --- | --- | --- |
| Backend regressions | PASS | 164 passed, 1 skipped, 1 hardware test deselected; Ruff lint/format and strict mypy clean |
| Frontend regressions | PASS | 272 tests in 38 files; ESLint and TypeScript clean |
| Backend-connected browser regressions | PASS | 7 existing tests plus 7 expanded functional tests; expanded suite completed in 2.2 minutes |
| Private Blender visualization | PASS | 16/16 reference comparisons, both views at 480/960; max channel error 8/255, worst mean 0.178/255 |
| Scenes, routines, restart and two-client state | PASS | Actual FastAPI process, UI actions, SQLite restart, real-clock schedule with browsers closed and simulated outage/recovery |
| Production frontend build | PASS | Existing chunk-size warning only; performance on the Pi is not measured |
| Local photo preservation and ignore rules | PASS | Both byte-identical photos retained locally, ignored even under their basenames elsewhere |
| Code-only transfer privacy | PASS | 158-file bundle checked against 36 private files; no bedroom pixels or runtime database included |
| Pi instructions/configuration review | PASS | Command-block/script syntax, repeatable kiosk startup-file update, platform guard and network access regression checked |
| Historical photographs absent from all of GitHub | FAIL | Deliberately retained in older commits and unchanged branches to preserve history |
| Actual Raspberry Pi / touchscreen / physical lighting | NOT TESTED | No physical installation or hardware commands performed |

The original requirement-by-requirement functional evidence remains in
[PRE-DEPLOYMENT-VERIFICATION.md](PRE-DEPLOYMENT-VERIFICATION.md). Tests use isolated databases and
simulated devices. The owner's existing preview and its saved Normal scene are preserved.
Screenshots, video and traces are disabled for tests using private bedroom art.

## Code-only installation bundle

[VERIFIED] `room-os-pi-code.tar.gz` contains 158 files (about 1.3 MB), assembled from an explicit
allowlist: backend source/locked dependency metadata, simulated inventory, room configuration,
built frontend and deployment files. Its contents were compared by SHA-256 with 36 private
runtime/reference files, including both recovered photographs. No matching private file is in
the bundle, frontend build or locally tracked files. Path checks exclude private-art directories,
reference photos, database files, Git metadata, virtual environments and original artwork archives.
Bundled images are the existing generated placeholder/synthetic test assets, not the bedroom.
The accompanying `.sha256` file checks transfer integrity; `room-os-bundle-audit.json` records the
exact bundle hash, size and file count. Private artwork is copied separately by the owner.

## Beginner installation process

Use [deploy/PI_INSTALL.md](../../deploy/PI_INSTALL.md), in order. It contains exact commands to:

1. Verify and extract the already built bundle on Raspberry Pi OS 64-bit Desktop.
2. Install Python/Chromium prerequisites and locked backend dependencies.
3. Start the dedicated backend service automatically at boot and check its health.
4. Transfer the private B13 runtime folder separately from the code.
5. Preserve desktop startup commands while adding the fullscreen Chromium user service.
6. Reboot, verify both clients, and stop services for maintenance if needed.

Nine shell command blocks pass syntax checks. The kiosk startup-file append was tested in a
temporary directory: it retains existing content, creates a backup and adds only one startup line
when repeated. Both shell scripts pass syntax checks; the installer refuses this Mac before making
system changes. The network environment regression verifies kiosk/LAN access and rejects public
clients. Systemd execution, ARM64 packages and kiosk startup still require the actual Pi.

## Git publication and preserved history

The local working folder began as an independently tracked source snapshot; it is not a clone of
upstream history. Its commits remain intact. The authorized development-branch publication uses
the GitHub connector to create a commit with upstream `20d99d5ac785807a90cbb4e22d84351ddc21910b`
as its parent, preserving all unrelated upstream files and deleting only the two identified photos.
It includes the previously verified local preview/deployment work and this approved cleanup.
The branch is `codex/pre-deployment-verification`. The final remote commit and verification receipt
are supplied with the delivery. No existing upstream branch is replaced or force-pushed.

## Remaining limitations

- Physical Pi, touchscreen, Wi-Fi clients, boot/kiosk, ARM64 dependency installation and long-running
  performance: **NOT TESTED**. No hardware was received or exercised.
- All devices remain simulated. Physical IR/RF/BLE control needs separately approved integration.
- Backlight control, physical touch-to-wake and actual shutdown remain unimplemented/unverified.
- One-way light state becomes unknown after a restart by design; settings, scenes and routines persist.
- Sunrise/sunset values remain simulated defaults until configured from real data.
- Existing frontend chunk-size warning remains; no Pi performance claim is made.
- The installer is for a first installation and refuses to overwrite one. Upgrade/rollback automation
  is outside this frozen software scope.

Stop after development-branch publication. Installation and any main merge need separate approval.
