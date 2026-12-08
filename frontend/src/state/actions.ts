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
  Routine,
  Scene,
  SceneAction,
  StateCorrection,
  StatePatch,
  Settings,
} from '../contracts/schemas'
import { useLayout } from '../app/LayoutContext'
import { getApi } from './api'
import { notify } from './notices'
import { ownerPin, useOwner } from './owner'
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

// ---- Scenes ---------------------------------------------------------------------

/** "Movie: sent to 5 · 2 not sent (Accent B: …)" — never claims the lights changed. */
export function activationText(
  sceneName: string,
  results: Array<{ deviceId: string; outcome: string; reason: string | null }>,
): { tone: 'info' | 'warn'; text: string } {
  const sent = results.filter((r) => r.outcome === 'sent').length
  const notSent = results.filter((r) => r.outcome !== 'sent')
  if (notSent.length === 0) return { tone: 'info', text: `${sceneName}: sent to ${sent}` }
  const reasons = notSent
    .slice(0, 2)
    .map((r) => r.reason ?? r.deviceId)
    .join(' ')
  const more = notSent.length > 2 ? ` (+${notSent.length - 2} more)` : ''
  return {
    tone: 'warn',
    text: `${sceneName}: sent to ${sent} · ${notSent.length} not sent. ${reasons}${more}`,
  }
}

/**
 * Runs a scene at once (no confirmation, Phase 4 directive) and offers Undo, which
 * restores each light that was sent a command to what ROOM OS believed before.
 */
export async function runScene(scene: Scene, source: CommandSource): Promise<boolean> {
  const before = structuredClone(useRoom.getState().states) as Record<string, DeviceState>
  try {
    const activation = await getApi().activateScene(scene.id, source)
    const { tone, text } = activationText(scene.name, activation.results)
    const sentIds = activation.results.filter((r) => r.outcome === 'sent').map((r) => r.deviceId)
    notify(
      tone,
      text,
      6000,
      sentIds.length ? { label: 'Undo', run: undoFor(before, sentIds, source) } : undefined,
    )
    return true
  } catch (e) {
    report(e)
    return false
  }
}

/** Sends a scene's actions without saving it ("Try on lights" in the editor). */
export async function tryActions(
  name: string,
  actions: SceneAction[],
  source: CommandSource,
): Promise<void> {
  const before = structuredClone(useRoom.getState().states) as Record<string, DeviceState>
  const results: Array<{ deviceId: string; outcome: string; reason: string | null }> = []
  for (const a of actions) {
    const st = useRoom.getState().states[a.deviceId]
    const d = useRoom.getState().devices.find((x) => x.id === a.deviceId)
    if (!st?.online) {
      results.push({
        deviceId: a.deviceId,
        outcome: 'skipped',
        reason: `${d?.name ?? a.deviceId} is offline.`,
      })
      continue
    }
    try {
      await getApi().sendCommand({ deviceId: a.deviceId, patch: a.patch, source })
      results.push({ deviceId: a.deviceId, outcome: 'sent', reason: null })
    } catch (e) {
      results.push({
        deviceId: a.deviceId,
        outcome: 'failed',
        reason: e instanceof Error ? e.message : 'Failed.',
      })
    }
  }
  const { tone, text } = activationText(`Trying “${name || 'New scene'}”`, results)
  const sentIds = results.filter((r) => r.outcome === 'sent').map((r) => r.deviceId)
  notify(
    tone,
    text,
    6000,
    sentIds.length ? { label: 'Undo', run: undoFor(before, sentIds, source) } : undefined,
  )
}

export async function saveScene(scene: Scene): Promise<string | null> {
  try {
    await getApi().saveScene(scene)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Could not save the scene.'
  }
}

export async function toggleFavorite(scene: Scene): Promise<void> {
  const err = await saveScene({ ...scene, favorite: !scene.favorite })
  if (err) notify('error', err)
}

export async function deleteScene(scene: Scene): Promise<boolean> {
  const ok = await confirmAction({
    title: `Delete the scene “${scene.name}”?`,
    body: 'The lights stay as they are. This cannot be undone.',
    confirmLabel: 'Delete scene',
    danger: true,
  })
  if (!ok) return false
  try {
    await getApi().deleteScene(scene.id)
    notify('ok', `Scene “${scene.name}” deleted.`)
    return true
  } catch (e) {
    report(e)
    return false
  }
}

// ---- Routines -------------------------------------------------------------------

export async function saveRoutine(routine: Routine): Promise<string | null> {
  try {
    await getApi().saveRoutine(routine)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Could not save the routine.'
  }
}

async function patchRoutine(routine: Routine, change: Partial<Routine>) {
  const err = await saveRoutine({ ...routine, ...change })
  if (err) notify('error', err)
}

export const setRoutineEnabled = (r: Routine, enabled: boolean) => patchRoutine(r, { enabled })

export const setSkipNext = (r: Routine, skipNext: boolean) =>
  patchRoutine(r, { options: { ...r.options, skipNext } })

/** Pauses every enabled routine until `until` (ISO), or resumes them all (null). */
export async function pauseAllRoutines(until: string | null): Promise<void> {
  const routines = useRoom.getState().routines.filter((r) => r.enabled)
  for (const r of routines) {
    const err = await saveRoutine({ ...r, options: { ...r.options, pausedUntil: until } })
    if (err) {
      notify('error', err)
      return
    }
  }
  notify('info', until ? 'All routines paused for 1 hour.' : 'Routines resumed.')
}

export async function deleteRoutine(routine: Routine): Promise<boolean> {
  const ok = await confirmAction({
    title: `Delete the routine “${routine.name}”?`,
    body: 'It will no longer run. Its history is kept. This cannot be undone.',
    confirmLabel: 'Delete routine',
    danger: true,
  })
  if (!ok) return false
  try {
    await getApi().deleteRoutine(routine.id)
    notify('ok', `Routine “${routine.name}” deleted.`)
    return true
  } catch (e) {
    report(e)
    return false
  }
}

/** Runs a saved routine now (its conditions are not checked for a test run). */
export async function testRunRoutine(routine: Routine): Promise<void> {
  try {
    const run = await getApi().runRoutine(routine.id)
    notify(
      run.status === 'failed' ? 'error' : run.reason ? 'warn' : 'info',
      `Test run of “${routine.name}”: ${run.status}${run.reason ? `. ${run.reason}` : ''}`,
    )
  } catch (e) {
    report(e)
  }
}

// ---- Settings ---------------------------------------------------------------------

export async function saveSettings(settings: Settings): Promise<boolean> {
  try {
    await getApi().saveSettings(settings)
    return true
  } catch (e) {
    // Room-wide settings need the owner on the real service. If its unlock has ended (or was
    // never given on this screen), ask for the PIN once and try again.
    if (e instanceof ApiError && e.code === 'forbidden') {
      useOwner.getState().lock()
      const pin = await ownerPin('Changing room-wide settings needs the owner PIN.')
      if (!pin) return false
      try {
        await getApi().saveSettings(settings)
        return true
      } catch (e2) {
        report(e2)
        return false
      }
    }
    report(e)
    return false
  }
}
