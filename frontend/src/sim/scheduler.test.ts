import { describe, expect, it } from 'vitest'
import type { Routine } from '../contracts/schemas'
import {
  conditionsMet,
  dueRoutines,
  localKey,
  nextOccurrence,
  occurrencesBetween,
  sensorCrossed,
} from './scheduler'

const SUN = { sunrise: '07:15', sunset: '17:20' }
const at = (y: number, mo: number, d: number, h: number, mi = 0) =>
  new Date(y, mo - 1, d, h, mi).getTime()

function routine(over: Partial<Routine> = {}): Routine {
  return {
    id: 'r1',
    name: 'Test',
    enabled: true,
    trigger: { type: 'time', time: '07:00', days: [0, 1, 2, 3, 4, 5, 6] },
    conditions: [],
    actions: [{ type: 'allOff' }],
    options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  }
}

const due = (
  r: Routine,
  from: number,
  to: number,
  opts: { trusted?: boolean; ran?: string[] } = {},
) =>
  dueRoutines({
    routines: [r],
    fromMs: from,
    toMs: to,
    clockTrusted: opts.trusted ?? true,
    sun: SUN,
    ranKeys: new Set(opts.ran ?? []),
  })

describe('scheduler', () => {
  it('finds occurrences on selected days only', () => {
    const weekdays = routine({ trigger: { type: 'time', time: '07:00', days: [1, 2, 3, 4, 5] } })
    // Sat 5 Dec 2026 → Tue 8 Dec 2026: Mon 7 and Tue 8 at 07:00.
    const occ = occurrencesBetween(weekdays.trigger, at(2026, 12, 5, 0), at(2026, 12, 8, 23), SUN)
    expect(occ).toEqual([at(2026, 12, 7, 7), at(2026, 12, 8, 7)])
  })

  it('applies sun offsets', () => {
    const r = routine({
      trigger: { type: 'sun', event: 'sunset', offsetMin: -15, days: [0, 1, 2, 3, 4, 5, 6] },
    })
    expect(occurrencesBetween(r.trigger, at(2026, 12, 7, 12), at(2026, 12, 7, 20), SUN)).toEqual([
      at(2026, 12, 7, 17, 5),
    ])
  })

  it('runs a routine that is due in this tick', () => {
    const items = due(routine(), at(2026, 12, 7, 6, 59), at(2026, 12, 7, 7, 0))
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      kind: 'run',
      reason: null,
      key: `r1@${localKey(at(2026, 12, 7, 7))}`,
    })
  })

  it('never runs while the clock is untrusted', () => {
    expect(due(routine(), at(2026, 12, 7, 6), at(2026, 12, 7, 8), { trusted: false })).toEqual([])
  })

  it('catches up once within the window and records older runs as missed', () => {
    const late = due(routine(), at(2026, 12, 7, 6, 50), at(2026, 12, 7, 7, 8))
    expect(late[0]).toMatchObject({ kind: 'catch-up' })
    const missed = due(routine(), at(2026, 12, 7, 6, 50), at(2026, 12, 7, 9, 0))
    expect(missed).toHaveLength(1)
    expect(missed[0]).toMatchObject({ kind: 'missed' })
    expect(missed[0]!.reason).toMatch(/Missed by 120 min/)
  })

  it('reports only the latest missed occurrence after a long outage', () => {
    const items = due(routine(), at(2026, 12, 1, 8), at(2026, 12, 7, 12))
    expect(items).toHaveLength(1)
    expect(items[0]!.occurrence).toBe(at(2026, 12, 7, 7))
  })

  it('does not run the same occurrence twice', () => {
    const key = `r1@${localKey(at(2026, 12, 7, 7))}`
    expect(due(routine(), at(2026, 12, 7, 6, 59), at(2026, 12, 7, 7, 1), { ran: [key] })).toEqual(
      [],
    )
  })

  it('honours skip-next and pause', () => {
    const skip = routine({ options: { catchUpMin: 10, skipNext: true, pausedUntil: null } })
    expect(due(skip, at(2026, 12, 7, 6, 59), at(2026, 12, 7, 7))[0]).toMatchObject({
      kind: 'skipped',
    })
    const paused = routine({
      options: {
        catchUpMin: 10,
        skipNext: false,
        pausedUntil: new Date(at(2026, 12, 9, 0)).toISOString(),
      },
    })
    expect(due(paused, at(2026, 12, 7, 6, 59), at(2026, 12, 7, 7))[0]).toMatchObject({
      kind: 'paused',
    })
  })

  it('ignores disabled and manual routines', () => {
    expect(due(routine({ enabled: false }), at(2026, 12, 7, 6), at(2026, 12, 7, 7, 1))).toEqual([])
    expect(
      due(routine({ trigger: { type: 'manual' } }), at(2026, 12, 7, 6), at(2026, 12, 7, 7, 1)),
    ).toEqual([])
  })

  it('finds the next occurrence for display', () => {
    expect(nextOccurrence(routine(), at(2026, 12, 7, 8), SUN)).toBe(at(2026, 12, 8, 7))
    expect(nextOccurrence(routine({ enabled: false }), at(2026, 12, 7, 8), SUN)).toBeNull()
  })

  it('detects sensor threshold crossings in one direction', () => {
    const t = {
      type: 'sensor' as const,
      metric: 'temperature' as const,
      op: 'above' as const,
      value: 24,
    }
    expect(sensorCrossed(t, 23.9, 24.1)).toBe(true)
    expect(sensorCrossed(t, 24.1, 24.3)).toBe(false)
    expect(sensorCrossed(t, null, 30)).toBe(false)
    expect(sensorCrossed({ ...t, op: 'below' }, 24.1, 23.9)).toBe(true)
  })

  it('evaluates conditions, including windows across midnight', () => {
    const ctx = { now: new Date(2026, 11, 7, 23, 30), anyLightOn: true, temperatureC: 21 }
    expect(conditionsMet([{ type: 'timeWindow', from: '22:00', to: '06:00' }], ctx)).toEqual({
      ok: true,
    })
    expect(conditionsMet([{ type: 'timeWindow', from: '06:00', to: '22:00' }], ctx).ok).toBe(false)
    expect(conditionsMet([{ type: 'anyLightOn', value: false }], ctx).ok).toBe(false)
    expect(conditionsMet([{ type: 'temperature', op: 'above', value: 20 }], ctx).ok).toBe(true)
    expect(
      conditionsMet([{ type: 'temperature', op: 'above', value: 20 }], {
        ...ctx,
        temperatureC: null,
      }).ok,
    ).toBe(false)
  })
})
