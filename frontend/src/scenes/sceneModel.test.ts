import { describe, expect, it } from 'vitest'
import type { DeviceState, Scene } from '../contracts/schemas'
import { DEFAULT_SCENES } from '../sim/defaults'
import { DEVICES } from '../sim/profiles'
import {
  actionText,
  captureActions,
  mergePatch,
  sceneColors,
  sceneIsActive,
  sceneSummary,
  stateForAction,
  validateScene,
} from './sceneModel'

const dev = (id: string) => DEVICES.find((d) => d.id === id)!
const AT = '2026-12-07T21:00:00.000Z'
const scene = (id: string) => DEFAULT_SCENES.find((s) => s.id === id)!

/** Believed states that show exactly what a scene asks for. */
function statesFor(s: Scene): Record<string, DeviceState> {
  const out: Record<string, DeviceState> = {}
  for (const d of DEVICES) {
    const a = s.actions.find((x) => x.deviceId === d.id)
    out[d.id] = { ...stateForAction(d, a?.patch ?? { power: false }, AT), confidence: 'assumed' }
  }
  return out
}

describe('scene model', () => {
  it('summarizes scenes in plain words', () => {
    expect(sceneSummary(scene('scene-study'))).toBe('3 on · 3 off')
    expect(actionText(dev('L-04'), { power: true, brightness: 80, colorTemp: 4000 })).toBe(
      'On · 80% · 4000 K',
    )
    expect(
      actionText(dev('L-03'), { power: true, brightness: 25, color: { r: 30, g: 50, b: 200 } }),
    ).toBe('On · deep blue · 25%')
    expect(actionText(dev('L-05'), { power: false })).toBe('Off')
  })

  it('takes tile colours from the lights a scene turns on, brightest first', () => {
    const c = sceneColors(scene('scene-gaming'), DEVICES)
    expect(c.length).toBeGreaterThanOrEqual(2)
    // Accent A (red, 80%) is the brightest light in Gaming.
    expect(c[0]).toEqual(DEFAULT_SCENES[0]!.actions.find((a) => a.deviceId === 'L-01')!.patch.color)
    expect(
      sceneColors(
        { ...scene('scene-study'), actions: [{ deviceId: 'L-04', patch: { power: false } }] },
        DEVICES,
      ),
    ).toEqual([])
  })

  it('is active only when every online light matches', () => {
    const s = scene('scene-movie')
    const states = statesFor(s)
    expect(sceneIsActive(s, DEVICES, states)).toBe(true)
    // A different colour on the strip: no longer active.
    const other = { ...states, 'L-03': { ...states['L-03']!, color: { r: 255, g: 0, b: 0 } } }
    expect(sceneIsActive(s, DEVICES, other)).toBe(false)
    // An unknown light cannot be said to match.
    const unknown = { ...states, 'L-02': { ...states['L-02']!, power: null } }
    expect(sceneIsActive(s, DEVICES, unknown)).toBe(false)
    // An offline light is ignored.
    const offline = { ...states, 'L-02': { ...states['L-02']!, online: false, power: null } }
    expect(sceneIsActive(s, DEVICES, offline)).toBe(true)
    // A stepped light within one step still matches.
    const step = { ...states, 'L-02': { ...states['L-02']!, brightness: 28 } }
    expect(sceneIsActive(s, DEVICES, step)).toBe(true)
  })

  it('a command in flight counts as what the light will show', () => {
    const s = scene('scene-study')
    const states = statesFor(s)
    states['L-06'] = {
      ...states['L-06']!,
      power: false,
      pending: {
        commandId: 'c',
        requested: { power: true, brightness: 100, colorTemp: 4000 },
        stage: 'sending',
        since: AT,
      },
    }
    expect(sceneIsActive(s, DEVICES, states)).toBe(true)
  })

  it('captures the room, skipping lights in an unknown state or offline', () => {
    const states = statesFor(scene('scene-gaming'))
    states['L-02'] = { ...states['L-02']!, power: null, confidence: 'unknown' }
    states['L-07'] = { ...states['L-07']!, online: false }
    const { actions, skipped } = captureActions(DEVICES, states)
    expect(skipped.map((d) => d.id).sort()).toEqual(['L-02', 'L-07'])
    expect(actions.find((a) => a.deviceId === 'L-03')!.patch).toEqual({
      power: true,
      brightness: 70,
      color: { r: 0, g: 200, b: 180 },
    })
    expect(actions.find((a) => a.deviceId === 'L-04')!.patch).toEqual({ power: false })
  })

  it('never captures an effect the light does not declare', () => {
    const strip = dev('L-03')
    const on = { ...stateForAction(strip, { power: true, brightness: 50 }, AT) }
    const odd = { ...on, mode: 'effect' as const, effect: 'not-a-govee-effect' }
    const { actions } = captureActions([strip], { 'L-03': odd })
    expect(actions[0]!.patch).toEqual({ power: true, brightness: 50 })
    const real = { ...on, mode: 'effect' as const, effect: 'rainbow' }
    expect(captureActions([strip], { 'L-03': real }).actions[0]!.patch).toMatchObject({
      effect: 'rainbow',
    })
  })

  it('keeps colour, white and effect exclusive and snaps to the device', () => {
    const strip = dev('L-03')
    let p = mergePatch(
      strip,
      { power: true, brightness: 50, colorTemp: 3000 },
      { color: { r: 0, g: 0, b: 255 } },
    )
    expect(p).toEqual({ power: true, brightness: 50, color: { r: 0, g: 0, b: 255 } })
    p = mergePatch(strip, p, { effect: 'rainbow' })
    expect(p.color).toBeUndefined()
    expect(p.effect).toBe('rainbow')
    expect(mergePatch(strip, p, { power: false })).toEqual({ power: false })
    // Stepped brightness snaps to the remote's steps.
    expect(mergePatch(dev('L-01'), { power: true }, { brightness: 55 }).brightness).toBe(60)
  })

  it('validates names and contents', () => {
    const s = scene('scene-relax')
    expect(validateScene({ ...s, name: '  ' }, DEFAULT_SCENES)).toBe('Give the scene a name.')
    expect(validateScene({ ...s, id: 'new', name: 'movie' }, DEFAULT_SCENES)).toMatch(
      /already exists/,
    )
    expect(validateScene({ ...s, actions: [] }, DEFAULT_SCENES)).toBe('Include at least one light.')
    expect(validateScene(s, DEFAULT_SCENES)).toBeNull()
  })
})
