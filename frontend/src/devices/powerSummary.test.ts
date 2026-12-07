import { describe, expect, it } from 'vitest'
import type { DeviceState } from '../contracts/schemas'
import { DEVICES } from '../sim/profiles'
import { powerSummary } from './powerSummary'

const base: Omit<DeviceState, 'deviceId'> = {
  online: true,
  power: false,
  brightness: 50,
  mode: 'white',
  color: null,
  colorTemp: 3000,
  effect: null,
  confidence: 'assumed',
  source: 'panel',
  updatedAt: '2026-12-07T20:00:00.000Z',
  pending: null,
  lastError: null,
}

function states(over: Record<string, Partial<DeviceState>> = {}) {
  return Object.fromEntries(DEVICES.map((d) => [d.id, { ...base, deviceId: d.id, ...over[d.id] }]))
}

const allOn = Object.fromEntries(DEVICES.map((d) => [d.id, { power: true }]))

describe('powerSummary', () => {
  it('all off', () => {
    expect(powerSummary(DEVICES, states())).toMatchObject({
      kind: 'all-off',
      on: 0,
      text: 'All off',
    })
  })

  it('all on', () => {
    expect(powerSummary(DEVICES, states(allOn))).toMatchObject({
      kind: 'all-on',
      on: 7,
      text: 'All 7 on',
    })
  })

  it('some on, with unknown and offline lights named', () => {
    const s = powerSummary(
      DEVICES,
      states({
        'L-03': { power: true },
        'L-01': { power: true },
        'L-02': { power: null },
        'L-04': { online: false },
      }),
    )
    expect(s).toMatchObject({ kind: 'some-on', on: 2, unknown: 1, offline: 1 })
    expect(s.text).toBe('2 of 7 on · 1 unknown · 1 offline')
  })

  it('nothing on and some unknown is unknown, not "all off"', () => {
    const s = powerSummary(DEVICES, states({ 'L-02': { power: null } }))
    expect(s.kind).toBe('unknown')
    expect(s.text).toBe('0 of 7 on · 1 unknown')
  })

  it('every light unknown (after a restart)', () => {
    const unknown = Object.fromEntries(
      DEVICES.map((d) => [d.id, { power: null, confidence: 'unknown' as const }]),
    )
    expect(powerSummary(DEVICES, states(unknown)).kind).toBe('unknown')
  })

  it('all offline', () => {
    const offline = Object.fromEntries(DEVICES.map((d) => [d.id, { online: false }]))
    expect(powerSummary(DEVICES, states(offline))).toMatchObject({
      kind: 'offline',
      text: 'All offline',
    })
  })

  it('pending while commands are in flight, counting the requested power', () => {
    const s = powerSummary(
      DEVICES,
      states({
        'L-04': {
          pending: {
            commandId: 'c1',
            requested: { power: true },
            stage: 'sending',
            since: base.updatedAt,
          },
        },
      }),
    )
    expect(s).toMatchObject({ kind: 'pending', on: 1, pending: 1 })
    expect(s.text).toBe('1 of 7 on · updating…')
  })

  it('offline lights do not stop the rest from being "all on"', () => {
    const s = powerSummary(DEVICES, states({ ...allOn, 'L-05': { online: false } }))
    expect(s).toMatchObject({ kind: 'all-on', text: 'All 6 on · 1 offline' })
  })

  it('counts assumed states (one-way lights)', () => {
    expect(powerSummary(DEVICES, states({ 'L-03': { confidence: 'confirmed' } })).assumed).toBe(6)
  })
})
