/**
 * Daylight-saving behaviour. Runs in America/New_York (DST changes on 8 Mar and
 * 1 Nov 2026) so the result does not depend on the machine's own time zone.
 */
process.env.TZ = 'America/New_York'

import { describe, expect, it } from 'vitest'
import type { Routine } from '../contracts/schemas'
import { dueRoutines, occurrencesBetween } from './scheduler'

const SUN = { sunrise: '07:15', sunset: '17:20' }
const daily = (time: string): Routine['trigger'] => ({
  type: 'time',
  time,
  days: [0, 1, 2, 3, 4, 5, 6],
})

describe('scheduler across daylight-saving changes', () => {
  it('runs in the intended time zone', () => {
    // Premise check: winter is UTC−5 and summer UTC−4 here. Fails loudly if TZ was ignored.
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(300)
    expect(new Date(2026, 6, 15).getTimezoneOffset()).toBe(240)
  })

  it('runs a time skipped by spring-forward once, shifted forward', () => {
    const from = new Date(2026, 2, 8, 0, 0).getTime()
    const to = new Date(2026, 2, 8, 6, 0).getTime()
    const occ = occurrencesBetween(daily('02:30'), from, to, SUN)
    expect(occ).toHaveLength(1)
    const d = new Date(occ[0]!)
    expect([d.getHours(), d.getMinutes()]).toEqual([3, 30])
  })

  it('runs a time repeated by fall-back only once', () => {
    const from = new Date(2026, 10, 1, 0, 0).getTime()
    const to = from + 4 * 3_600_000 // 00:00 EDT → 03:00 EST covers both 01:30s
    const occ = occurrencesBetween(daily('01:30'), from, to, SUN)
    expect(occ).toHaveLength(1)
    const r: Routine = {
      id: 'r',
      name: 'Night',
      enabled: true,
      trigger: daily('01:30'),
      conditions: [],
      actions: [{ type: 'allOff' }],
      options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    }
    // Tick through the night minute by minute and count runs.
    const ran = new Set<string>()
    let runs = 0
    for (let t = from; t < to; t += 60_000) {
      for (const item of dueRoutines({
        routines: [r],
        fromMs: t,
        toMs: t + 60_000,
        clockTrusted: true,
        sun: SUN,
        ranKeys: ran,
      })) {
        ran.add(item.key)
        if (item.kind === 'run') runs++
      }
    }
    expect(runs).toBe(1)
  })

  it('keeps the wall-clock time after the change', () => {
    const from = new Date(2026, 2, 7, 12).getTime()
    const to = new Date(2026, 2, 10, 12).getTime()
    const hours = occurrencesBetween(daily('07:00'), from, to, SUN).map((t) =>
      new Date(t).getHours(),
    )
    expect(hours).toEqual([7, 7, 7])
  })
})
