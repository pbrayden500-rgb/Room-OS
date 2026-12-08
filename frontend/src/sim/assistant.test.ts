import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AssistantReply } from '../contracts/assistant'
import { findTargets, normalize, parseIntent, type AssistantContext } from './assistant'
import { DEFAULT_SCENES } from './defaults'
import { DEVICES, GROUPS } from './profiles'
import { SimApi } from './SimApi'

const ctx = (over: Partial<AssistantContext> = {}): AssistantContext => ({
  devices: DEVICES,
  groups: GROUPS,
  scenes: DEFAULT_SCENES,
  states: {},
  climate: {
    sensorId: 'S-01',
    at: new Date(2026, 11, 7, 20, 59).toISOString(),
    temperatureC: 20.4,
    humidity: 47,
    simulated: true,
  },
  sensorOnline: true,
  unit: 'C',
  clock: '24h',
  nowMs: new Date(2026, 11, 7, 21, 0).getTime(),
  newId: (p) => `${p}-test`,
  ...over,
})

describe('assistant rules', () => {
  it('understands the six example requests', () => {
    expect(parseIntent('Turn off all lights', ctx()).actions).toEqual([
      { type: 'allLights', power: false },
    ])
    expect(parseIntent('Turn on gaming mode', ctx()).actions).toEqual([
      { type: 'activateScene', sceneId: 'scene-gaming' },
    ])
    const blue = parseIntent('Set my bed lights to blue', ctx())
    expect(blue.actions).toEqual([
      { type: 'setDevice', deviceId: 'L-03', patch: { color: { r: 0, g: 0, b: 255 } } },
    ])
    expect(blue.needsRun).toBe(false)
    expect(parseIntent('Dim the room', ctx()).actions).toEqual([
      { type: 'setRoomBrightness', brightness: 30 },
    ])
    const temp = parseIntent('What is the room temperature?', ctx())
    expect(temp.actions).toEqual([{ type: 'queryClimate' }])
    expect(temp.text).toBe('The room is 20.4 °C with 47 % humidity (simulated sensor, 1 min ago).')
    const night = parseIntent('Create a nighttime routine', ctx())
    expect(night.actions[0]).toMatchObject({
      type: 'draftRoutine',
      routine: {
        name: 'Nighttime',
        enabled: true,
        trigger: { type: 'time', time: '22:30', days: [0, 1, 2, 3, 4, 5, 6] },
        actions: [{ type: 'scene', sceneId: 'scene-sleep' }],
      },
    })
    expect(night.text).toMatch(/Nothing is saved until you review and save it/)
  })

  it('refuses anything outside the whitelist', () => {
    for (const text of [
      'run sudo rm -rf /',
      'open a shell',
      'what is the wifi password',
      'delete the gaming scene',
      'change the settings',
      'factory reset',
    ]) {
      const r = parseIntent(text, ctx())
      expect(r.actions, text).toEqual([])
      expect(r.text, text).toMatch(/^I can’t do that here/)
    }
  })

  it('proposes changes to several named lights instead of running them', () => {
    const r = parseIntent('Turn the ceiling lights off', ctx())
    expect(r.needsRun).toBe(true)
    expect(r.actions).toHaveLength(4)
    expect(r.text).toMatch(/waits for Run/)
  })

  it('respects capabilities', () => {
    const r = parseIntent('Make the desk light red', ctx())
    expect(r.actions).toEqual([])
    expect(r.text).toMatch(/Desk ceiling cannot show colours/)
    expect(parseIntent('Set the desk light to 40%', ctx()).actions).toEqual([
      { type: 'setDevice', deviceId: 'L-06', patch: { brightness: 40 } },
    ])
  })

  it('matches the longest name and normalizes polite phrasing', () => {
    expect(normalize('Hey ROOM OS, could you please dim the room?')).toBe('dim the room')
    const m = findTargets('turn the desk ceiling on', DEVICES, GROUPS)
    expect(m.map((x) => x.label)).toEqual(['Desk ceiling'])
    expect(
      parseIntent('Make a bedtime routine at 10 pm on weekdays', ctx()).actions[0],
    ).toMatchObject({
      routine: { name: 'Bedtime', trigger: { time: '22:00', days: [1, 2, 3, 4, 5] } },
    })
  })

  it('says when it does not understand, with suggestions', () => {
    const r = parseIntent('sing me a song', ctx())
    expect(r.actions).toEqual([])
    expect(r.suggestions.length).toBeGreaterThan(3)
  })
})

describe('assistant in the simulator', () => {
  let api: SimApi
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
    api = new SimApi({ persist: false, timers: false, seed: 5 })
    await api.connect()
  })
  afterEach(() => {
    api.disconnect()
    vi.useRealTimers()
  })

  it('runs a request and reports what was sent, labelled simulated', async () => {
    const reply = AssistantReply.parse(await api.assistant({ text: 'Turn on gaming mode' }))
    expect(reply.simulated).toBe(true)
    expect(reply.results[0]).toMatchObject({ status: 'partial' })
    expect(reply.results[0]!.summary).toMatch(/^Gaming: sent to 6 · 1 not sent\.$/)
    expect(reply.results[0]!.commandIds.length).toBe(6)
  })

  it('runs proposed actions only when they are sent back with run', async () => {
    const proposal = await api.assistant({ text: 'Turn the ceiling lights on' })
    expect(proposal.results.every((r) => r.status === 'proposed')).toBe(true)
    expect(proposal.results.every((r) => r.commandIds.length === 0)).toBe(true)
    const ran = await api.assistant({
      text: 'Run',
      run: proposal.results.map((r) => r.action),
    })
    expect(ran.results).toHaveLength(4)
    expect(ran.results.every((r) => r.status === 'done')).toBe(true)
  })

  it('never saves a routine', async () => {
    const before = (await api.connect()).routines.length
    const reply = await api.assistant({ text: 'Create a nighttime routine' })
    expect(reply.results[0]!.status).toBe('draft')
    expect((await api.connect()).routines.length).toBe(before)
    const draft = reply.results[0]!.action
    await expect(api.assistant({ text: 'Run', run: [draft] })).rejects.toThrow(/cannot save/)
  })
})
