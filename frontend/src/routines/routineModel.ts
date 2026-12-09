/**
 * Pure helpers for routines: plain-language summaries, status, defaults and
 * validation. Scheduling itself lives in the simulator (sim/scheduler.ts) and, from
 * Phase 5, in the backend.
 */
import type {
  Condition,
  Device,
  Routine,
  RoutineAction,
  Scene,
  SystemStatus,
  Trigger,
} from '../contracts/schemas'
import type { ClockFormat, TempUnit } from '../lib/format'
import { formatClock, formatTemp } from '../lib/format'
import { actionText } from '../scenes/sceneModel'
import { nextOccurrence, type SunTimes } from '../sim/scheduler'

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function daysText(days: number[]): string {
  const set = [...new Set(days)].sort()
  if (set.length === 7) return 'Every day'
  if (set.join() === '1,2,3,4,5') return 'Weekdays'
  if (set.join() === '0,6') return 'Weekends'
  // Monday first.
  return [...set]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((d) => SHORT_DAYS[d])
    .join(', ')
}

/** "07:00" → "07:00" or "7:00 AM" by the clock setting. */
export function hhmmText(hhmm: string, clock: ClockFormat): string {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return formatClock(new Date(2000, 0, 1, h, m), clock)
}

export function triggerText(t: Trigger, clock: ClockFormat = '12h', unit: TempUnit = 'F'): string {
  switch (t.type) {
    case 'time':
      return `${daysText(t.days)} · ${hhmmText(t.time, clock)}`
    case 'sun': {
      const ev = t.event === 'sunset' ? 'Sunset' : 'Sunrise'
      const off =
        t.offsetMin === 0 ? '' : ` ${t.offsetMin < 0 ? '−' : '+'} ${Math.abs(t.offsetMin)} min`
      return `${daysText(t.days)} · ${ev}${off}`
    }
    case 'sensor':
      return t.metric === 'temperature'
        ? `When the temperature rises ${t.op} ${formatTemp(t.value, unit)}`.replace(
            'rises below',
            'falls below',
          )
        : `When humidity ${t.op === 'above' ? 'rises above' : 'falls below'} ${t.value} %`
    case 'manual':
      return 'Only when started by hand'
  }
}

export function conditionText(c: Condition, clock: ClockFormat = '12h', unit: TempUnit = 'F') {
  switch (c.type) {
    case 'timeWindow':
      return `Between ${hhmmText(c.from, clock)} and ${hhmmText(c.to, clock)}`
    case 'anyLightOn':
      return c.value ? 'Any light is on' : 'All lights are off'
    case 'temperature':
      return `Temperature ${c.op} ${formatTemp(c.value, unit)}`
  }
}

export function routineActionText(a: RoutineAction, scenes: Scene[], devices: Device[]): string {
  switch (a.type) {
    case 'scene':
      return `Scene “${scenes.find((s) => s.id === a.sceneId)?.name ?? 'missing scene'}”`
    case 'allOff':
      return 'All lights off'
    case 'allOn':
      return 'All lights on'
    case 'device': {
      const d = devices.find((x) => x.id === a.deviceId)
      return d ? `${d.name}: ${actionText(d, a.patch)}` : 'A light that no longer exists'
    }
  }
}

export function actionsSummary(actions: RoutineAction[], scenes: Scene[], devices: Device[]) {
  const parts = actions.map((a) => routineActionText(a, scenes, devices))
  return parts.length > 2
    ? `${parts.slice(0, 2).join(' · ')} · +${parts.length - 2}`
    : parts.join(' · ')
}

export const isTimed = (r: Pick<Routine, 'trigger'>) =>
  r.trigger.type === 'time' || r.trigger.type === 'sun'

export type RoutineStatus = {
  key: 'active' | 'off' | 'clock' | 'paused' | 'skip' | 'manual' | 'sensor'
  label: string
  tone: 'ok' | 'neutral' | 'warn' | 'info'
}

export function routineStatus(
  r: Routine,
  system: SystemStatus | null,
  nowMs: number,
  clock: ClockFormat = '12h',
  sensorOnline = true,
): RoutineStatus {
  if (!r.enabled) return { key: 'off', label: 'Off', tone: 'neutral' }
  if (r.trigger.type === 'manual') return { key: 'manual', label: 'Manual', tone: 'neutral' }
  if (r.trigger.type === 'sensor' && !sensorOnline)
    return { key: 'sensor', label: 'Needs sensor', tone: 'warn' }
  if (isTimed(r) && system && !system.clock.trusted)
    return { key: 'clock', label: 'Paused · clock', tone: 'warn' }
  if (r.options.pausedUntil && Date.parse(r.options.pausedUntil) > nowMs)
    return {
      key: 'paused',
      label: `Paused until ${formatClock(new Date(r.options.pausedUntil), clock)}`,
      tone: 'warn',
    }
  if (r.options.skipNext) return { key: 'skip', label: 'Skips next', tone: 'info' }
  return { key: 'active', label: 'Active', tone: 'ok' }
}

export function blankRoutine(id: string, at: string): Routine {
  return {
    id,
    name: '',
    enabled: true,
    trigger: { type: 'time', time: '22:00', days: [0, 1, 2, 3, 4, 5, 6] },
    conditions: [],
    actions: [{ type: 'allOff' }],
    options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
    createdAt: at,
    updatedAt: at,
  }
}

/** A default trigger of each kind, for switching kinds in the editor. */
export function triggerOfType(type: Trigger['type'], prev: Trigger): Trigger {
  const days = 'days' in prev ? prev.days : [0, 1, 2, 3, 4, 5, 6]
  switch (type) {
    case 'time':
      return { type, time: prev.type === 'time' ? prev.time : '22:00', days }
    case 'sun':
      return { type, event: 'sunset', offsetMin: 0, days }
    case 'sensor':
      return { type, metric: 'temperature', op: 'above', value: 26 }
    case 'manual':
      return { type }
  }
}

export function validateRoutine(r: Routine, others: Routine[], scenes: Scene[]): string | null {
  const name = r.name.trim()
  if (!name) return 'Give the routine a name.'
  if (name.length > 40) return 'Use a shorter name (40 characters at most).'
  if (others.some((x) => x.id !== r.id && x.name.trim().toLowerCase() === name.toLowerCase()))
    return `A routine called “${name}” already exists.`
  if (r.actions.length === 0) return 'Add at least one action under “Then”.'
  for (const a of r.actions)
    if (a.type === 'scene' && !scenes.some((s) => s.id === a.sceneId))
      return 'Choose a scene for each “Run a scene” action.'
  return null
}

/** The routine that runs next, and when (null when none is scheduled). */
export function nextRoutine(
  routines: Routine[],
  nowMs: number,
  sun: SunTimes,
): { routine: Routine; at: number } | null {
  let best: { routine: Routine; at: number } | null = null
  for (const r of routines) {
    const at = nextOccurrence(r, nowMs, sun)
    if (at !== null && (!best || at < best.at)) best = { routine: r, at }
  }
  return best
}
