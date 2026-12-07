/**
 * Summary of several lights for the master control and group cards
 * (COMPONENT_SPECIFICATION §3 MasterPower). States: all on, all off, some on, unknown,
 * offline and pending. Uses believed state only, so "on" means "believed on".
 */
import type { Device, DeviceState } from '../contracts/schemas'

export type PowerSummaryKind = 'all-on' | 'all-off' | 'some-on' | 'unknown' | 'offline' | 'pending'

export interface PowerSummary {
  kind: PowerSummaryKind
  total: number
  on: number
  off: number
  unknown: number
  offline: number
  pending: number
  /** Lights whose believed on/off comes only from one-way commands. */
  assumed: number
  /** Short text, e.g. "4 of 7 on · 1 unknown". */
  text: string
}

export function powerSummary(
  devices: Device[],
  states: Record<string, DeviceState | undefined>,
): PowerSummary {
  let on = 0
  let off = 0
  let unknown = 0
  let offline = 0
  let pending = 0
  let assumed = 0
  for (const d of devices) {
    const st = states[d.id]
    if (!st || !st.online) {
      offline++
      continue
    }
    if (st.pending) pending++
    const power = st.pending?.requested.power ?? st.power
    if (power === null) unknown++
    else if (power) on++
    else off++
    if (power !== null && st.confidence === 'assumed') assumed++
  }
  const total = devices.length
  const reachable = total - offline
  let kind: PowerSummaryKind
  if (total === 0 || reachable === 0) kind = 'offline'
  else if (pending > 0) kind = 'pending'
  else if (on === 0 && off === 0) kind = 'unknown'
  else if (on === reachable) kind = 'all-on'
  else if (on === 0 && unknown === 0) kind = 'all-off'
  else if (on === 0) kind = 'unknown'
  else kind = 'some-on'

  const parts: string[] = []
  if (kind === 'offline')
    parts.push(total === 0 ? 'No lights' : total === 1 ? 'Offline' : 'All offline')
  else if (kind === 'all-on') parts.push(total === 1 ? 'On' : `All ${on} on`)
  else if (kind === 'all-off' && offline === 0) parts.push(total === 1 ? 'Off' : 'All off')
  else parts.push(`${on} of ${total} on`)
  if (kind !== 'offline') {
    if (unknown) parts.push(`${unknown} unknown`)
    if (offline) parts.push(`${offline} offline`)
    if (pending) parts.push('updating…')
  }
  return { kind, total, on, off, unknown, offline, pending, assumed, text: parts.join(' · ') }
}
