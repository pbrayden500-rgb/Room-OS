/**
 * UI intents that go through the RoomApi, with honest, user-facing error handling.
 * Screens call these; nothing here changes device state locally.
 */
import { ApiError } from '../contracts/api'
import type {
  CommandSource,
  DeviceState,
  DeviceUpdate,
  Group,
  StateCorrection,
  StatePatch,
} from '../contracts/schemas'
import { useLayout } from '../app/LayoutContext'
import { getApi } from './api'
import { notify } from './notices'
import { useRoom } from './room'
import { confirmAction, useUi } from './ui'

/** The command source for this screen: panel, phone, tablet or desktop. */
export function useCommandSource(): CommandSource {
  return useLayout().mode
}

function report(e: unknown) {
  notify('error', e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong.')
}

export async function sendPatch(
  deviceId: string,
  patch: StatePatch,
  source: CommandSource,
): Promise<boolean> {
  try {
    await getApi().sendCommand({ deviceId, patch, source })
    return true
  } catch (e) {
    report(e)
    return false
  }
}

export type ToggleOutcome = 'sent' | 'unknown' | 'offline' | 'failed'

/**
 * Toggles a light's power from its believed state (or the state it is changing to).
 * Refuses when the state is unknown, because ROOM OS cannot know which way to go.
 */
export async function togglePower(deviceId: string, source: CommandSource): Promise<ToggleOutcome> {
  const { states, devices } = useRoom.getState()
  const st = states[deviceId]
  const d = devices.find((x) => x.id === deviceId)
  if (!st || !d) return 'failed'
  if (!st.online) {
    notify('warn', `${d.name} is offline (simulated).`)
    return 'offline'
  }
  const current = st.pending?.requested.power ?? st.power
  if (current === null || current === undefined) {
    // ROOM OS cannot know which way to switch: open the light so the user chooses.
    useUi.getState().openDevice(deviceId)
    notify('warn', `${d.name}: state unknown. Choose on or off.`)
    return 'unknown'
  }
  return (await sendPatch(deviceId, { power: !current }, source)) ? 'sent' : 'failed'
}

/** A patch that brings a light back to a previously believed state (for undo). */
export function restorePatch(prev: DeviceState): StatePatch | null {
  if (prev.power === null) return null
  if (!prev.power) return { power: false }
  const patch: StatePatch = { power: true }
  if (prev.brightness !== null) patch.brightness = prev.brightness
  if (prev.mode === 'effect' && prev.effect) patch.effect = prev.effect
  else if (prev.mode === 'color' && prev.color) patch.color = { ...prev.color }
  else if (prev.mode === 'white' && prev.colorTemp !== null) patch.colorTemp = prev.colorTemp
  return patch
}

/** Sends power to several lights, skipping offline lights and toggle remotes in an unknown state. */
async function powerMany(ids: string[], power: boolean, source: CommandSource) {
  const { devices, states } = useRoom.getState()
  let sent = 0
  let skipped = 0
  for (const id of ids) {
    const d = devices.find((x) => x.id === id)
    const st = states[id]
    if (!d || !st || !st.online || (d.capabilities.power.mode === 'toggle' && st.power === null)) {
      skipped++
      continue
    }
    try {
      await getApi().sendCommand({ deviceId: id, patch: { power }, source })
      sent++
    } catch {
      skipped++
    }
  }
  return { sent, skipped }
}

function undoFor(before: Record<string, DeviceState>, ids: string[], source: CommandSource) {
  return () => {
    void (async () => {
      for (const id of ids) {
        const prev = before[id]
        const patch = prev ? restorePatch(prev) : null
        const now = useRoom.getState().states[id]
        if (!patch || !now?.online) continue
        try {
          await getApi().sendCommand({ deviceId: id, patch, source })
        } catch {
          // Reported through the command result; undo continues with the other lights.
        }
      }
    })()
  }
}

const skippedText = (n: number) => (n ? ` · ${n} skipped (offline or state unknown)` : '')

/**
 * All lights on or off: immediate, no confirmation (Phase 4 directive), with an Undo
 * toast. "Sent" never claims the lights physically changed.
 */
export async function setAllPower(power: boolean, source: CommandSource): Promise<void> {
  const { devices, states } = useRoom.getState()
  const before = structuredClone(states) as Record<string, DeviceState>
  try {
    const acks = await getApi().setAllLights(power, source)
    const skipped = devices.length - acks.length
    notify(
      'info',
      `All lights ${power ? 'on' : 'off'}: sent to ${acks.length}${skippedText(skipped)}`,
      6000,
      {
        label: 'Undo',
        run: undoFor(
          before,
          acks.map((a) => a.deviceId),
          source,
        ),
      },
    )
  } catch (e) {
    report(e)
  }
}

export async function setGroupPower(
  group: Group,
  power: boolean,
  source: CommandSource,
): Promise<void> {
  const before = structuredClone(useRoom.getState().states) as Record<string, DeviceState>
  const { sent, skipped } = await powerMany(group.deviceIds, power, source)
  notify(
    'info',
    `${group.name} ${power ? 'on' : 'off'}: sent to ${sent}${skippedText(skipped)}`,
    6000,
    {
      label: 'Undo',
      run: undoFor(before, group.deviceIds, source),
    },
  )
}

/** "Fix shown state": corrects belief for a one-way light without sending anything. */
export async function correctShownState(
  deviceId: string,
  correction: StateCorrection,
): Promise<boolean> {
  try {
    await getApi().correctState(deviceId, correction)
    return true
  } catch (e) {
    report(e)
    return false
  }
}

/** Returns an error message for the form, or null when saved. */
export async function updateDeviceInfo(
  deviceId: string,
  update: DeviceUpdate,
): Promise<string | null> {
  try {
    await getApi().updateDevice(deviceId, update)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Could not save.'
  }
}

export async function saveGroup(group: Group): Promise<string | null> {
  try {
    await getApi().saveGroup(group)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Could not save the group.'
  }
}

export async function deleteGroup(group: Group): Promise<boolean> {
  const ok = await confirmAction({
    title: `Delete the group “${group.name}”?`,
    body: 'The lights stay as they are. Scenes and routines that use these lights directly are not changed.',
    confirmLabel: 'Delete group',
    danger: true,
  })
  if (!ok) return false
  try {
    await getApi().deleteGroup(group.id)
    notify('ok', `Group “${group.name}” deleted.`)
    return true
  } catch (e) {
    report(e)
    return false
  }
}
