# ROOM OS — Interaction Specification

| | |
|---|---|
| Document version | 1.0 (Phase 3B) |
| Status | **PROPOSED, pending owner approval.** Timings are targets until measured on the Pi |
| Related | `COMPONENT_SPECIFICATION.md`, `POWER_MANAGEMENT_UI.md`, `SYSTEM_ARCHITECTURE.md` §5–6 (state model, command bus) |
| Last updated | 2026-12-07 |

---

## 1. Input model

| Surface | Primary input | Notes |
|---|---|---|
| 7-inch panel (kiosk) | Touch | No hover, no right-click, no keyboard except the on-screen keyboard |
| iPhone | Touch | Safari or home-screen web app (PWA, Phase 6) |
| Desktop | Mouse + keyboard | Full keyboard operation; hover may add hints but never hides functions |

Kiosk page settings (Phase 4/6): disable pinch-zoom, double-tap zoom, pull-to-refresh, text selection outside fields, the long-press context menu and overscroll bounce. `touch-action: manipulation` everywhere; `none` on sliders, the colour wheel and the editor canvas.

## 2. Gestures

| Gesture | Where | Result |
|---|---|---|
| Tap | Everywhere | Primary action. Fires on release (pointer up inside the target) so a finger can slide off to cancel |
| Long-press (550 ms) | Scene tile | Edit menu (Edit, Duplicate, Favourite, Delete) |
| Long-press (550 ms) | Hotspot | Toggle power directly. **Approved in the Phase 4 directive** (Q-26). Protection against accidents: a progress ring fills while held; moving more than 10 px cancels; a long-press never also counts as a tap; lights in an unknown state are not toggled. Can be turned off per screen |
| Drag | Sliders, colour wheel, editor | Continuous adjustment; the value follows the finger |
| Swipe down | Phone bottom sheet | Close |
| Tap scrim | Any sheet | Close (never loses unsaved editor data; asks first) |
| Pinch / Ctrl + scroll | Room editor only | Zoom the canvas |

No horizontal swipe navigation between sections on the panel: it is too easy to trigger by accident on a wall-mounted screen.

## 3. Command lifecycle in the UI

Every device change follows the backend's attribute state model (`requested`, `value`, `confidence`, `source`, `pending`).

```mermaid
stateDiagram-v2
  [*] --> Pending: user changes a control
  Pending --> Confirmed: device reports the new state (e.g. BLE read-back)
  Pending --> Assumed: one-way command sent OK (IR, RF)
  Pending --> Failed: adapter error or timeout
  Failed --> [*]: UI reverts to the last known value + toast with Retry
  Confirmed --> [*]
  Assumed --> [*]
```

| Phase | What the user sees | Timing target |
|---|---|---|
| Press | Pressed style | ≤ 50 ms `[TARGET]` |
| Pending | The control shows the requested value at once; a thin pulsing ring on the hotspot, switch or chip | Immediately |
| Confirmed | Chip "Confirmed"; glow at full strength | When the device reports |
| Assumed | Chip "Assumed"; dashed ring | When the adapter reports "sent" |
| Failed | Control reverts; red ring flash; toast "Couldn't reach Ceiling 3 · Retry" | Adapter timeout (per transport, default 3 s) |

The UI never shows "Confirmed" for a device that cannot report state.

## 4. Continuous controls

- Sliders and the colour wheel update the screen every frame, locally.
- Commands are **throttled** while dragging: at most one every 150 ms per device for BLE `[PROPOSED; NEEDS-TEST]`, and the final value is always sent on release. The backend command bus also coalesces queued values (`SYSTEM_ARCHITECTURE.md` §5).
- IR and RF devices that only accept steps use a **Stepper**, never a slider: each tap sends one step and the label shows the assumed level ("~3 of 5").
- Tap on a slider track jumps to that value (one command).

## 5. Power, scenes and undo

| Action | Behaviour |
|---|---|
| Single light on/off | Immediate; no confirmation |
| **Master power off** | Immediate; toast "All lights off · Undo" for 6 s. Undo restores each light's previous state (assumed for IR/RF) |
| **Master power on** | Immediate, no confirmation (Phase 4 directive: the "more than 4 lights" confirmation is removed) |
| Scene tile | Activates the scene; the tile shows a progress ring for the fade time; partial failures toast "Relax applied to 4 of 5 lights · Ceiling 3 offline" |
| Group switch | Same as master power, for the group |
| Undo | Available for master power, group power and scene activation; not after the toast closes |

## 6. Confirmation rules

Ask before:

- deleting a scene, routine, group or layout version;
- restoring a backup, changing the PIN, enabling remote access, factory reset;
- any assistant action that changes more than one device or any routine (AI-04).

Never ask before a single light toggle, All on, All off, a scene activation or a brightness change (Phase 4 directive).

Dialogs name exactly what will happen ("Turn on 7 lights?"), use verbs on buttons ("Turn on", "Delete scene"), and put the destructive action on the right in danger style.

## 7. Unknown and one-way state

- **Unknown** (e.g. after a restart, before any command): hotspot "?", chip "Unknown", card action **Set state**.
  - If the device has discrete ON/OFF commands, Set state offers "Send On" / "Send Off" (becomes Assumed).
  - If its remote only has a toggle, it offers "Mark as on / Mark as off" (no command) and "Send toggle". (U-02)
- **Fix shown state** (D-04) corrects what the UI believes without sending anything. It is recorded in history with origin "manual correction".
- **Stale assumed** (after a power cut or a long time without commands, Q-14): chip "Assumed · stale" in warn colour.

## 8. Multiple clients

- All clients receive state over the WebSocket and update within the sync target (≤ 300 ms on the LAN `[TARGET]`).
- Commands are last-write-wins per attribute.
- Editors (scene, routine, room layout) save with a version number. If another client saved first: "Changed on another device · Reload · Keep mine (overwrite)".
- A toast on the panel shows when a phone changes a light only if the panel is awake and on Home ("LED Strip changed from iPhone"). `[PROPOSED]`

## 9. Navigation and idle behaviour

| Rule | Value |
|---|---|
| Section change | Instant content swap with a 150 ms cross-fade (none with reduced motion) |
| Sheets | Slide in over `--dur-base`; one sheet at a time |
| Back | Header back button on second-level screens; Escape on desktop; swipe-down on phone sheets |
| Panel return-to-Home | After 3 min without touch, close sheets and return to Home (not from editors with unsaved changes) `[PROPOSED]` |
| Idle timers | Every touch, key or pointer move resets the dim/sleep timers (`POWER_MANAGEMENT_UI.md`) |

## 10. Text entry

- **Kiosk:** the on-screen keyboard docks at the bottom when a text field gets focus; the field scrolls above it; **Next** moves to the next field, **Done** closes. PIN fields use the number pad.
- **Phone/desktop:** native keyboards; correct `inputmode` and `autocomplete="off"` for PINs.
- PIN: 5 wrong attempts → 60 s lockout with a countdown; never reveals which digit was wrong.

## 11. Errors and offline

- Errors use plain language and say what still works: "Ceiling 3 isn't responding. Other lights work normally."
- The client never queues commands while disconnected; controls are disabled under the "Reconnecting…" banner and re-enable after the resync snapshot.
- Technical details live in Diagnostics, never in a toast.

## 12. Routines

- Enabling or disabling a routine is immediate.
- **Invalid clock:** time-based routines show "Paused · clock" and never fire until the clock is valid (NTP or RTC). Sensor and manual triggers still work. The "Never with invalid clock" option is locked on.
- **Missed runs:** if the Pi was off or the clock was invalid, a run is caught up only if it is at most 10 minutes late and "Catch up if missed" is on.
- **Respect manual changes:** a routine skips its action if any target light was changed manually within the last 15 minutes (configurable), and history records "skipped: manual change".
- **Test run (simulated)** executes the routine against the simulator only, never real lights.
- **Skip tonight / Pause all for 1 h** create overrides with a visible expiry.

## 13. Assistant

1. The user types (or, in future, speaks) a request.
2. The assistant replies with a **ProposedActions** card listing every change.
3. Single-device, reversible actions may run immediately if the owner enabled that; everything else waits for **Run**.
   **Phase 4 (as built, reconciling this with the Phase 4 directive):** requests the directive says never to confirm run at once: All lights on or off, a scene, a room brightness change, and a change to one light. A change to **several named lights** (for example a group) is shown first and waits for **Run** or **Cancel** (AI-04). A routine is never saved by the assistant: it opens as a draft in the routine editor. Questions (climate, which lights are on) are answered without any action.
4. After Run, results appear as normal command feedback, and history records origin "assistant".
5. The assistant cannot reach settings, the room editor, remote access or anything outside the whitelisted action set.

## 14. Music sync

- Start: participating lights switch to music mode; non-participating lights keep their state.
- Stop: participating lights return to their state from before Start.
- Strobe is capped at 3 flashes per second (WCAG 2.3.1) and is disabled when reduced motion is on.
- Strobe is never sent to lights whose flash speed ROOM OS does not control (the infrared remotes' own Strobe and Flash effects); the on-screen preview never strobes.
- **Phase 4 (as built):** no audio is captured; a labelled simulated signal (a steady 112 BPM beat) drives the session. Beat-following lights get a colour update once a second in the simulator; infrared lights run their remote's own Fade or Smooth effect once; RF ceiling lights cannot take part. The session keeps running on every screen until Stop.

## 15. Room editor

- Drag hotspots and handles; snap to 0.5 % steps (hold the "Fine" toggle to disable snapping).
- NudgePad and, on desktop, arrow keys (1 px; Shift for 10 px).
- Undo/redo within the editing session (Ctrl/Cmd + Z on desktop; Undo button on the panel).
- Leaving with unsaved changes asks "Save changes to the room layout?".

## 16. Feedback channels

- No sounds. No haptics: the panel has none, and Safari on iPhone does not expose the Vibration API `[REPORTED]`.
- Visual feedback only, always paired with text for state changes.
