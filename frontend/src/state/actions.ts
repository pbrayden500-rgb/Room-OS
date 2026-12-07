/**
 * UI intents that go through the RoomApi, with honest, user-facing error handling.
 * Screens call these; nothing here changes device state locally.
 */
import { ApiError } from '../contracts/api'
import type { CommandSource, StatePatch } from '../contracts/schemas'
import { useLayout } from '../app/LayoutContext'
import { getApi } from './api'
import { notify } from './notices'
import { useRoom } from './room'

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
    notify('warn', `${d.name}: state unknown. Open it to choose on or off.`)
    return 'unknown'
  }
  return (await sendPatch(deviceId, { power: !current }, source)) ? 'sent' : 'failed'
}
