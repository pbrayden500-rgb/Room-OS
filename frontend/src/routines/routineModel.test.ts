import { describe, expect, it } from 'vitest'
import type { SystemStatus } from '../contracts/schemas'
import { DEFAULT_ROUTINES, DEFAULT_SCENES } from '../sim/defaults'
import { DEVICES } from '../sim/profiles'
import {
  actionsSummary,
  blankRoutine,
  conditionText,
  daysText,
  routineStatus,
  triggerText,
  validateRoutine,
} from './routineModel'

const sys = (trusted: boolean) =>
  ({ clock: { trusted, source: trusted ? 'ntp' : 'none', offsetMs: 0 } }) as SystemStatus
const now = new Date(2026, 11, 7, 21, 0).getTime()

describe('routine model', () => {
  it('describes days and triggers in plain words', () => {
    expect(daysText([1, 2, 3, 4, 5])).toBe('Weekdays')
    expect(daysText([6, 0])).toBe('Weekends')
    expect(daysText([0, 1, 2, 3, 4, 5, 6])).toBe('Every day')
    expect(daysText([0, 1, 3])).toBe('Mon, Wed, Sun')
    expect(triggerText(DEFAULT_ROUTINES[0]!.trigger)).toBe('Weekdays · 7:00 AM')
    expect(triggerText(DEFAULT_ROUTINES[0]!.trigger, '24h')).toBe('Weekdays · 07:00')
    expect(triggerText(DEFAULT_ROUTINES[2]!.trigger)).toBe('Every day · Sunset − 15 min')
    expect(
      triggerText({ type: 'sensor', metric: 'temperature', op: 'below', value: 18 }, '24h', 'C'),
    ).toBe('When the temperature falls below 18.0 °C')
    expect(triggerText({ type: 'sensor', metric: 'temperature', op: 'below', value: 18 })).toBe(
      'When the temperature falls below 64.4 °F',
    )
    expect(triggerText({ type: 'manual' })).toBe('Only when started by hand')
    expect(conditionText({ type: 'anyLightOn', value: false })).toBe('All lights are off')
  })

  it('summarizes actions', () => {
    expect(actionsSummary(DEFAULT_ROUTINES[0]!.actions, DEFAULT_SCENES, DEVICES)).toBe(
      'Scene “Morning”',
    )
    expect(
      actionsSummary(
        [
          { type: 'allOff' },
          { type: 'device', deviceId: 'L06', patch: { power: true, brightness: 20 } },
        ],
        DEFAULT_SCENES,
        DEVICES,
      ),
    ).toBe('All lights off · Under-bed LED strip: On · 20%')
  })

  it('reports status, with an untrusted clock pausing only timed routines', () => {
    const r = DEFAULT_ROUTINES[1]!
    expect(routineStatus(r, sys(true), now).key).toBe('active')
    expect(routineStatus(r, sys(false), now)).toMatchObject({
      key: 'clock',
      label: 'Paused · clock',
    })
    expect(routineStatus({ ...r, trigger: { type: 'manual' } }, sys(false), now).key).toBe('manual')
    expect(routineStatus({ ...r, enabled: false }, sys(true), now).key).toBe('off')
    const climate = {
      ...r,
      trigger: {
        type: 'sensor' as const,
        metric: 'temperature' as const,
        op: 'above' as const,
        value: 24,
      },
    }
    expect(routineStatus(climate, sys(true), now, '24h', false)).toMatchObject({
      key: 'sensor',
      label: 'Needs sensor',
    })
    expect(
      routineStatus({ ...r, options: { ...r.options, skipNext: true } }, sys(true), now).key,
    ).toBe('skip')
    const until = new Date(now + 3600_000).toISOString()
    expect(
      routineStatus({ ...r, options: { ...r.options, pausedUntil: until } }, sys(true), now).label,
    ).toBe('Paused until 10:00 PM')
  })

  it('validates', () => {
    const b = blankRoutine('routine-x', '2026-12-07T00:00:00.000Z')
    expect(validateRoutine(b, DEFAULT_ROUTINES, DEFAULT_SCENES)).toBe('Give the routine a name.')
    expect(validateRoutine({ ...b, name: 'lights OUT' }, DEFAULT_ROUTINES, DEFAULT_SCENES)).toMatch(
      /already exists/,
    )
    expect(
      validateRoutine(
        { ...b, name: 'X', actions: [{ type: 'scene', sceneId: 'gone' }] },
        DEFAULT_ROUTINES,
        DEFAULT_SCENES,
      ),
    ).toMatch(/Choose a scene/)
    expect(validateRoutine({ ...b, name: 'Night' }, DEFAULT_ROUTINES, DEFAULT_SCENES)).toBeNull()
  })
})
