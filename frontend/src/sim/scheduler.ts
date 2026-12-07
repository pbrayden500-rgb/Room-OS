/**
 * Routine scheduling rules (pure functions, no timers).
 *
 * Rules (POWER_MANAGEMENT_UI.md §7, RTN-12):
 *  - Time- and sun-based routines never run while the system clock is untrusted.
 *  - A run missed by at most `catchUpMin` minutes (restart, clock jump, sleeping tab)
 *    runs once, marked as catch-up; older ones are recorded as missed, never replayed.
 *  - Each scheduled occurrence runs at most once (no double runs after clock jumps).
 *  - Days use local time. A time skipped by a daylight-saving jump runs once, shifted
 *    by the browser's normalization; a time repeated in autumn runs once.
 */
import type { Condition, Routine, Trigger } from '../contracts/schemas'

export const TICK_SLACK_MS = 90_000
const DAY_MS = 86_400_000
const MAX_LOOKBACK_DAYS = 8

export interface SunTimes {
  sunrise: string
  sunset: string
}

export type DueKind = 'run' | 'catch-up' | 'missed' | 'skipped' | 'paused'

export interface DueItem {
  routine: Routine
  occurrence: number
  key: string
  kind: DueKind
  reason: string | null
}

export function parseHHMM(s: string): { h: number; m: number } {
  const [h, m] = s.split(':').map(Number)
  return { h: h ?? 0, m: m ?? 0 }
}

export function localKey(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function triggerTimeOfDay(trigger: Trigger, sun: SunTimes): { h: number; m: number } | null {
  if (trigger.type === 'time') return parseHHMM(trigger.time)
  if (trigger.type === 'sun') {
    const base = parseHHMM(trigger.event === 'sunrise' ? sun.sunrise : sun.sunset)
    const total = Math.min(23 * 60 + 59, Math.max(0, base.h * 60 + base.m + trigger.offsetMin))
    return { h: Math.floor(total / 60), m: total % 60 }
  }
  return null
}

/** Scheduled occurrences in (startMs, endMs]. */
export function occurrencesBetween(
  trigger: Trigger,
  startMs: number,
  endMs: number,
  sun: SunTimes,
): number[] {
  if (trigger.type !== 'time' && trigger.type !== 'sun') return []
  const tod = triggerTimeOfDay(trigger, sun)
  if (!tod) return []
  const out: number[] = []
  const first = new Date(startMs)
  const day = new Date(first.getFullYear(), first.getMonth(), first.getDate())
  for (let i = 0; i <= MAX_LOOKBACK_DAYS + 1; i++) {
    const d = new Date(day.getFullYear(), day.getMonth(), day.getDate() + i)
    if (d.getTime() > endMs) break
    if (!trigger.days.includes(d.getDay())) continue
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), tod.h, tod.m).getTime()
    if (t > startMs && t <= endMs) out.push(t)
  }
  return out
}

export interface DueInput {
  routines: Routine[]
  fromMs: number
  toMs: number
  clockTrusted: boolean
  sun: SunTimes
  ranKeys: ReadonlySet<string>
}

export function dueRoutines(input: DueInput): DueItem[] {
  const { routines, toMs, clockTrusted, sun, ranKeys } = input
  if (!clockTrusted || toMs <= input.fromMs) return []
  const fromMs = Math.max(input.fromMs, toMs - MAX_LOOKBACK_DAYS * DAY_MS)
  const due: DueItem[] = []
  for (const r of routines) {
    if (!r.enabled) continue
    const occ = occurrencesBetween(r.trigger, fromMs, toMs, sun)
    let latestMissed: DueItem | null = null
    let skipUsed = false
    for (const t of occ) {
      const key = `${r.id}@${localKey(t)}`
      if (ranKeys.has(key)) continue
      const age = toMs - t
      if (age > r.options.catchUpMin * 60_000 + TICK_SLACK_MS) {
        latestMissed = {
          routine: r,
          occurrence: t,
          key,
          kind: 'missed',
          reason: `Missed by ${Math.round(age / 60_000)} min (catch-up window ${r.options.catchUpMin} min).`,
        }
        continue
      }
      let kind: DueKind = age > TICK_SLACK_MS ? 'catch-up' : 'run'
      let reason: string | null =
        kind === 'catch-up' ? `Ran ${Math.round(age / 60_000)} min late (catch-up).` : null
      if (r.options.pausedUntil && Date.parse(r.options.pausedUntil) > t) {
        kind = 'paused'
        reason = 'Paused by the owner.'
      } else if (r.options.skipNext && !skipUsed) {
        kind = 'skipped'
        reason = 'Skipped once by the owner.'
        skipUsed = true
      }
      due.push({ routine: r, occurrence: t, key, kind, reason })
    }
    if (latestMissed) due.push(latestMissed)
  }
  return due.sort((a, b) => a.occurrence - b.occurrence)
}

/** Next scheduled time for display ("Next: Mon 07:00"), or null. */
export function nextOccurrence(r: Routine, nowMs: number, sun: SunTimes): number | null {
  if (!r.enabled) return null
  const occ = occurrencesBetween(r.trigger, nowMs, nowMs + 8 * DAY_MS, sun)
  return occ[0] ?? null
}

export function sensorCrossed(trigger: Trigger, prev: number | null, curr: number): boolean {
  if (trigger.type !== 'sensor' || prev === null) return false
  return trigger.op === 'above'
    ? prev <= trigger.value && curr > trigger.value
    : prev >= trigger.value && curr < trigger.value
}

export interface ConditionContext {
  now: Date
  anyLightOn: boolean
  temperatureC: number | null
}

export function conditionsMet(
  conditions: Condition[],
  ctx: ConditionContext,
): { ok: true } | { ok: false; reason: string } {
  for (const c of conditions) {
    if (c.type === 'timeWindow') {
      const m = ctx.now.getHours() * 60 + ctx.now.getMinutes()
      const f = parseHHMM(c.from)
      const t = parseHHMM(c.to)
      const from = f.h * 60 + f.m
      const to = t.h * 60 + t.m
      const inside = from <= to ? m >= from && m < to : m >= from || m < to
      if (!inside) return { ok: false, reason: `Outside ${c.from}–${c.to}.` }
    } else if (c.type === 'anyLightOn') {
      if (ctx.anyLightOn !== c.value)
        return {
          ok: false,
          reason: c.value ? 'No lights were on.' : 'Some lights were already on.',
        }
    } else if (c.type === 'temperature') {
      if (ctx.temperatureC === null) return { ok: false, reason: 'No temperature reading.' }
      const pass = c.op === 'above' ? ctx.temperatureC > c.value : ctx.temperatureC < c.value
      if (!pass) return { ok: false, reason: `Temperature not ${c.op} ${c.value} °C.` }
    }
  }
  return { ok: true }
}
