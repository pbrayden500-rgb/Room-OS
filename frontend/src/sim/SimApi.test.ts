import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiEvent, Snapshot, type ApiEvent as Ev } from '../contracts/api'
import { Settings, type CommandResult, type DeviceState } from '../contracts/schemas'
import { readJson, resetStorageForTests, writeJson } from '../lib/storage'
import { SimApi, type SimApiOptions } from './SimApi'

const MON_NOON = new Date(2026, 11, 7, 12, 0) // Monday 7 Dec 2026, local time

function make(opts: SimApiOptions = {}) {
  const api = new SimApi({ persist: false, timers: false, seed: 7, ...opts })
  const events: Ev[] = []
  api.subscribe((e) => events.push(e))
  return { api, events }
}

const results = (events: Ev[]): CommandResult[] =>
  events.flatMap((e) => (e.type === 'command' ? [e.result] : []))

const stateOf = (api: SimApi, id: string): DeviceState =>
  api.snapshot().states.find((s) => s.deviceId === id)!

/** Every event must match the published contract. */
function expectValid(events: Ev[]) {
  for (const e of events) {
    const r = ApiEvent.safeParse(e)
    if (!r.success) throw new Error(`Invalid ${e.type} event: ${r.error.issues[0]?.message}`)
  }
}

const settle = (ms = 5000) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers({ now: MON_NOON })
  resetStorageForTests()
  window.localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('SimApi snapshot', () => {
  it('matches the contract and labels everything simulated', async () => {
    const { api } = make()
    const snap = await api.connect()
    expect(() => Snapshot.parse(snap)).not.toThrow()
    expect(snap.system.mode).toBe('simulation')
    expect(snap.devices).toHaveLength(7)
    expect(snap.devices.every((d) => d.simulated)).toBe(true)
    expect(snap.sensors.every((s) => s.simulated)).toBe(true)
    expect(snap.climate?.simulated).toBe(true)
    expect(api.info.kind).toBe('simulated')
  })

  it('starts with honest confidence: assumed for one-way, confirmed for read-back, one unknown', async () => {
    const { api } = make()
    await api.connect()
    expect(stateOf(api, 'L-04').confidence).toBe('assumed')
    expect(stateOf(api, 'L-03').confidence).toBe('confirmed')
    expect(stateOf(api, 'L-02')).toMatchObject({ confidence: 'unknown', power: null })
  })
})

describe('SimApi commands', () => {
  it('one-way RF commands end as assumed, never confirmed', async () => {
    const { api, events } = make()
    const stages: string[] = []
    api.subscribe((e) => {
      if (e.type === 'state' && e.state.deviceId === 'L-04' && e.state.pending)
        stages.push(e.state.pending.stage)
    })
    const ack = await api.sendCommand({ deviceId: 'L-04', patch: { power: true }, source: 'panel' })
    expect(ack.status).toBe('pending')
    await settle()
    expect(stages).toEqual(['queued', 'sending'])
    const [r] = results(events)
    expect(r).toMatchObject({ commandId: ack.commandId, status: 'assumed', error: null })
    expect(r!.note).toMatch(/cannot report back/)
    expect(stateOf(api, 'L-04')).toMatchObject({
      power: true,
      confidence: 'assumed',
      pending: null,
      source: 'panel',
    })
    expect(api.sim.truth()['L-04']!.power).toBe(true)
    expectValid(events)
  })

  it('Bluetooth writes are confirmed only after a read-back', async () => {
    const { api, events } = make()
    const stages: string[] = []
    api.subscribe((e) => {
      if (e.type === 'state' && e.state.deviceId === 'L-03' && e.state.pending)
        stages.push(e.state.pending.stage)
    })
    await api.sendCommand({
      deviceId: 'L-03',
      patch: { color: { r: 0, g: 0, b: 255 } },
      source: 'phone',
    })
    await settle()
    expect(stages).toEqual(['queued', 'sending', 'verifying'])
    expect(results(events)[0]).toMatchObject({ status: 'confirmed' })
    expect(stateOf(api, 'L-03')).toMatchObject({
      confidence: 'confirmed',
      mode: 'color',
      color: { r: 0, g: 0, b: 255 },
    })
    expectValid(events)
  })

  it('a successful write with a failed read-back stays assumed', async () => {
    const { api, events } = make()
    api.sim.setFault('L-03', { readbackFailRate: 1 })
    await api.sendCommand({ deviceId: 'L-03', patch: { brightness: 30 }, source: 'panel' })
    await settle()
    const r = results(events)[0]!
    expect(r.status).toBe('assumed')
    expect(r.note).toMatch(/not confirmed/)
    expect(stateOf(api, 'L-03').confidence).toBe('assumed')
  })

  it('fails fast for offline devices and hubs', async () => {
    const { api, events } = make()
    api.sim.setFault('L-03', { offline: true })
    api.sim.setHubOnline('broadlink-rm4', false)
    await api.sendCommand({ deviceId: 'L-03', patch: { power: false }, source: 'panel' })
    await api.sendCommand({ deviceId: 'L-01', patch: { power: false }, source: 'panel' })
    await settle()
    const rs = results(events)
    expect(rs.find((r) => r.deviceId === 'L-03')?.error?.code).toBe('offline')
    expect(rs.find((r) => r.deviceId === 'L-01')?.error?.code).toBe('hub_offline')
    expect(stateOf(api, 'L-01').online).toBe(false)
    expect(api.snapshot().climate).toBeNull()
    expectValid(events)
  })

  it('times out when the simulated link drops commands', async () => {
    const { api, events } = make()
    api.sim.setFault('L-06', { failureRate: 1 })
    await api.sendCommand({ deviceId: 'L-06', patch: { power: false }, source: 'panel' })
    await settle(1000)
    expect(results(events)).toHaveLength(0)
    await settle(3000)
    expect(results(events)[0]).toMatchObject({ status: 'failed', error: { code: 'timeout' } })
    expect(stateOf(api, 'L-06').lastError?.code).toBe('timeout')
  })

  it('a missed IR command leaves the light unchanged while ROOM OS assumes success', async () => {
    const { api, events } = make()
    api.sim.setFault('L-01', { missRate: 1 })
    await api.sendCommand({ deviceId: 'L-01', patch: { power: false }, source: 'panel' })
    await settle()
    expect(results(events)[0]!.status).toBe('assumed')
    expect(stateOf(api, 'L-01').power).toBe(false)
    expect(api.sim.truth()['L-01']!.power).toBe(true)
  })

  it('rejects unsupported features with a clear error', async () => {
    const { api } = make()
    await expect(
      api.sendCommand({
        deviceId: 'L-04',
        patch: { color: { r: 1, g: 2, b: 3 } },
        source: 'panel',
      }),
    ).rejects.toMatchObject({ code: 'unsupported' })
    await expect(
      api.sendCommand({ deviceId: 'nope', patch: { power: true }, source: 'panel' }),
    ).rejects.toMatchObject({
      code: 'not_found',
    })
    await expect(
      api.sendCommand({ deviceId: 'L-04', patch: { brightness: 500 }, source: 'panel' } as never),
    ).rejects.toMatchObject({ code: 'invalid' })
  })

  it('supersedes a queued command with a newer one and merges the changes', async () => {
    const { api, events } = make()
    await api.sendCommand({ deviceId: 'L-05', patch: { power: true }, source: 'panel' })
    const first = await api.sendCommand({
      deviceId: 'L-04',
      patch: { brightness: 30 },
      source: 'panel',
    })
    await api.sendCommand({ deviceId: 'L-04', patch: { colorTemp: 6000 }, source: 'panel' })
    await settle()
    const rs = results(events)
    expect(rs.find((r) => r.commandId === first.commandId)?.status).toBe('superseded')
    expect(stateOf(api, 'L-04')).toMatchObject({ brightness: 30, colorTemp: 6000, power: true })
    expectValid(events)
  })
})

describe('power-toggle remotes and state correction', () => {
  it('refuses a toggle while the state is unknown', async () => {
    const { api } = make()
    await expect(
      api.sendCommand({ deviceId: 'L-02', patch: { power: false }, source: 'panel' }),
    ).rejects.toMatchObject({
      code: 'state_unknown',
    })
  })

  it('after "Set state", a toggle goes the right way and a repeat sends nothing', async () => {
    const { api } = make()
    await api.correctState('L-02', { power: true })
    expect(stateOf(api, 'L-02')).toMatchObject({
      power: true,
      confidence: 'assumed',
      source: 'correction',
    })
    await api.sendCommand({ deviceId: 'L-02', patch: { power: false }, source: 'panel' })
    await settle()
    expect(api.sim.truth()['L-02']!.power).toBe(false)
    await api.sendCommand({ deviceId: 'L-02', patch: { power: false }, source: 'panel' })
    await settle()
    expect(api.sim.truth()['L-02']!.power).toBe(false)
  })

  it('a wrong correction makes the toggle drift (why toggles are flagged)', async () => {
    const { api } = make()
    await api.correctState('L-02', { power: false }) // the light is actually on
    await api.sendCommand({ deviceId: 'L-02', patch: { power: true }, source: 'panel' })
    await settle()
    expect(stateOf(api, 'L-02').power).toBe(true)
    expect(api.sim.truth()['L-02']!.power).toBe(false)
  })

  it('read-back devices cannot be corrected by hand', async () => {
    const { api } = make()
    await expect(api.correctState('L-03', { power: false })).rejects.toMatchObject({
      code: 'invalid',
    })
  })
})

describe('drift from physical remotes', () => {
  it('read-back detects a remote change; one-way devices cannot', async () => {
    const { api, events } = make()
    api.sim.physicalRemote('L-03', { power: false })
    api.sim.physicalRemote('L-04', { power: true })
    await settle(2000)
    expect(stateOf(api, 'L-03')).toMatchObject({
      power: false,
      confidence: 'confirmed',
      source: 'readback',
    })
    expect(stateOf(api, 'L-04').power).toBe(false)
    expect(api.sim.truth()['L-04']!.power).toBe(true)
    expect(
      events.some(
        (e) => e.type === 'log' && e.entry.category === 'drift' && e.entry.deviceId === 'L-03',
      ),
    ).toBe(true)
  })
})

describe('master and scenes', () => {
  it('All off sends to every reachable light and skips unknown toggles and offline lights', async () => {
    const { api, events } = make()
    api.sim.setFault('L-07', { offline: true })
    const acks = await api.setAllLights(false, 'master')
    expect(acks.map((a) => a.deviceId).sort()).toEqual(['L-01', 'L-03', 'L-04', 'L-05', 'L-06'])
    await settle()
    expect(results(events).every((r) => r.status === 'assumed' || r.status === 'confirmed')).toBe(
      true,
    )
    expect(events.some((e) => e.type === 'log' && /2 skipped/.test(e.entry.message))).toBe(true)
  })

  it('All on restores each light’s previous brightness and colour or white (Q-30)', async () => {
    const { api, events } = make()
    await api.sendCommand({
      deviceId: 'L-03',
      patch: { brightness: 25, color: { r: 30, g: 50, b: 200 } },
      source: 'panel',
    })
    await api.sendCommand({
      deviceId: 'L-04',
      patch: { power: true, brightness: 30, colorTemp: 6000 },
      source: 'panel',
    })
    await settle()
    await api.setAllLights(false, 'master')
    await settle()
    expect(stateOf(api, 'L-03').power).toBe(false)
    events.length = 0
    await api.setAllLights(true, 'master')
    await settle()
    expect(stateOf(api, 'L-03')).toMatchObject({
      power: true,
      brightness: 25,
      mode: 'color',
      color: { r: 30, g: 50, b: 200 },
    })
    expect(stateOf(api, 'L-04')).toMatchObject({ power: true, brightness: 30, colorTemp: 6000 })
    expectValid(events)
  })

  it('a routine whose scene was only partly sent still counts as ran', async () => {
    const { api } = make()
    const run = await api.runRoutine('routine-sunset') // Relax includes L-02 (toggle, unknown)
    expect(run.status).toBe('ran')
    expect(run.reason).toMatch(/1 light\(s\) in the scene were not sent/)
  })

  it('activates a scene and reports each light honestly', async () => {
    const { api, events } = make()
    api.sim.setFault('L-01', { offline: true })
    const act = await api.activateScene('scene-gaming', 'panel')
    expect(act.results.find((r) => r.deviceId === 'L-01')).toMatchObject({ outcome: 'skipped' })
    // Accent B has a power toggle and starts unknown: it is not toggled blindly.
    expect(act.results.find((r) => r.deviceId === 'L-02')).toMatchObject({
      outcome: 'failed',
      reason: expect.stringMatching(/state is unknown/),
    })
    expect(act.results.filter((r) => r.outcome === 'sent')).toHaveLength(5)
    await settle()
    expect(stateOf(api, 'L-03')).toMatchObject({
      confidence: 'confirmed',
      color: { r: 0, g: 200, b: 180 },
    })
    expect(api.snapshot().scenes.find((s) => s.id === 'scene-gaming')?.lastUsedAt).not.toBeNull()
    expectValid(events)
  })

  it('validates scenes against device capabilities and protects scenes used by routines', async () => {
    const { api } = make()
    const scene = api.snapshot().scenes[0]!
    await expect(
      api.saveScene({
        ...scene,
        id: 'x',
        name: 'Bad',
        actions: [{ deviceId: 'L-04', patch: { color: { r: 1, g: 1, b: 1 } } }],
      }),
    ).rejects.toMatchObject({ code: 'unsupported' })
    await expect(api.saveScene({ ...scene, id: 'y', name: 'gaming' })).rejects.toMatchObject({
      code: 'conflict',
    })
    await expect(api.deleteScene('scene-morning')).rejects.toMatchObject({ code: 'conflict' })
  })
})

describe('routines and the clock', () => {
  it('runs a due routine on the scheduler tick', async () => {
    vi.setSystemTime(new Date(2026, 11, 7, 6, 59, 30))
    const { api, events } = make()
    await api.connect()
    vi.setSystemTime(new Date(2026, 11, 7, 7, 0, 10))
    api.tick()
    await settle()
    const run = events.find((e) => e.type === 'routine.run')
    expect(run).toMatchObject({
      run: { routineId: 'routine-wake', status: 'ran', trigger: 'schedule' },
    })
    expect(
      events.some((e) => e.type === 'scene.activated' && e.activation.source === 'routine'),
    ).toBe(true)
    expectValid(events)
  })

  it('holds routines while the clock is untrusted and does not catch up afterwards', async () => {
    vi.setSystemTime(new Date(2026, 11, 7, 6, 59, 30))
    const { api, events } = make()
    api.sim.setClockTrusted(false)
    expect(api.snapshot().system).toMatchObject({ routinesHeld: true, clock: { trusted: false } })
    vi.setSystemTime(new Date(2026, 11, 7, 7, 1))
    api.tick()
    api.sim.setClockTrusted(true)
    await settle()
    expect(events.some((e) => e.type === 'routine.run')).toBe(false)
    expect(events.some((e) => e.type === 'log' && /held/.test(e.entry.message))).toBe(true)
  })

  it('a restart makes one-way lights unknown until the read-back and clock recover', async () => {
    const { api } = make()
    api.simulateRestart()
    let snap = api.snapshot()
    expect(snap.states.every((s) => s.confidence === 'unknown' && s.power === null)).toBe(true)
    expect(snap.system.clock.trusted).toBe(false)
    await settle(2000)
    expect(stateOf(api, 'L-03').confidence).toBe('confirmed')
    expect(stateOf(api, 'L-04').confidence).toBe('unknown')
    await settle(8000)
    snap = api.snapshot()
    expect(snap.system.clock).toMatchObject({ trusted: true, source: 'ntp' })
  })

  it('without NTP the clock stays untrusted after a restart', async () => {
    const { api } = make()
    api.sim.setNtpAvailable(false)
    api.simulateRestart()
    await settle(20_000)
    expect(api.snapshot().system.routinesHeld).toBe(true)
  })

  it('runs a routine by hand and keeps a run history', async () => {
    const { api } = make()
    const run = await api.runRoutine('routine-lights-out')
    expect(run).toMatchObject({ status: 'ran', trigger: 'manual' })
    await settle()
    expect((await api.listRoutineRuns(10))[0]?.id).toBe(run.id)
  })
})

describe('owner PIN and protected actions', () => {
  // The UI no longer sets or asks for a PIN (UI refinement); the contract keeps these
  // methods to match the paused backend, and with no PIN set they accept any value.
  it('sets no PIN for the demo room, so protected actions are open', async () => {
    const { api } = make()
    api.sim.completeDemoSetup()
    expect(api.snapshot().system).toMatchObject({ setupComplete: true, pinSet: false })
    expect(await api.verifyPin('0')).toBe(true)
  })

  it('locks PIN entry for 60 s after five wrong attempts', async () => {
    const { api } = make()
    api.setPin('1234')
    expect(await api.verifyPin('1234')).toBe(true)
    for (let i = 0; i < 5; i++) expect(await api.verifyPin('0000')).toBe(false)
    await expect(api.verifyPin('1234')).rejects.toMatchObject({ code: 'rate_limited' })
    vi.advanceTimersByTime(61_000)
    expect(await api.verifyPin('1234')).toBe(true)
  })

  it('protects restart, import and reset with the PIN', async () => {
    const { api } = make()
    await api.completeSetup({
      homeName: 'Bedroom',
      ownerName: '',
      pin: '4321',
      temperatureUnit: 'C',
      clock: '24h',
      sleepAfterWallSec: 120,
      ambientClock: true,
    })
    expect(api.snapshot().system).toMatchObject({ setupComplete: true, pinSet: true })
    await expect(api.restart('1111')).rejects.toMatchObject({ code: 'forbidden' })
    await expect(api.resetAll('1111')).rejects.toMatchObject({ code: 'forbidden' })
    await api.changePin('4321', '98765')
    expect(await api.verifyPin('98765')).toBe(true)
  })
})

describe('configuration, room versions and persistence', () => {
  it('exports and imports configuration with validation', async () => {
    const { api } = make()
    api.sim.completeDemoSetup()
    const json = await api.exportConfig()
    const cfg = JSON.parse(json) as { scenes: Array<{ name: string }>; simulated: boolean }
    expect(cfg.simulated).toBe(true)
    cfg.scenes[0]!.name = 'Play'
    await api.importConfig(JSON.stringify(cfg), '1234')
    expect(api.snapshot().scenes[0]!.name).toBe('Play')
    await expect(api.importConfig('{nope', '1234')).rejects.toMatchObject({ code: 'invalid' })
    await expect(
      api.importConfig(JSON.stringify({ format: 'other' }), '1234'),
    ).rejects.toMatchObject({ code: 'invalid' })
    const bad = JSON.parse(json) as { groups: Array<{ deviceIds: string[] }> }
    bad.groups[0]!.deviceIds.push('L-99')
    await expect(api.importConfig(JSON.stringify(bad), '1234')).rejects.toMatchObject({
      code: 'invalid',
    })
  })

  it('versions the room layout and restores earlier versions', async () => {
    const { api } = make()
    const room = api.snapshot().room
    const saved = await api.saveRoom({ ...room, name: 'Renamed' })
    expect(saved.version.n).toBe(2)
    expect((await api.listRoomVersions()).map((v) => v.n)).toEqual([2, 1])
    const restored = await api.restoreRoomVersion(1)
    expect(restored).toMatchObject({ name: room.name, version: { n: 3 } })
    await expect(api.saveRoom({ ...room, defaultViewpointId: 'missing' })).rejects.toMatchObject({
      code: 'invalid',
    })
  })

  it('renames devices with unique, bounded names', async () => {
    const { api } = make()
    await api.updateDevice('L-06', { name: 'Desk light' })
    expect(api.snapshot().devices.find((d) => d.id === 'L-06')?.name).toBe('Desk light')
    await expect(api.updateDevice('L-07', { name: 'desk LIGHT' })).rejects.toMatchObject({
      code: 'conflict',
    })
  })

  it('persists simulator data between sessions (prototype storage only)', async () => {
    const a = new SimApi({ persist: true, timers: false, storageKey: 'sim.test', seed: 1 })
    await a.updateDevice('L-04', { name: 'Big light' })
    a.flush()
    expect(readJson<{ v: number } | null>('sim.test', null)?.v).toBe(1)
    const b = new SimApi({ persist: true, timers: false, storageKey: 'sim.test', seed: 1 })
    expect(b.snapshot().devices.find((d) => d.id === 'L-04')?.name).toBe('Big light')
  })

  it('keeps data saved before the assistant and music sync were removed', async () => {
    const a = new SimApi({ persist: true, timers: false, storageKey: 'sim.old', seed: 1 })
    await a.updateDevice('L-04', { name: 'Big light' })
    a.flush()
    type Old = {
      settings: Record<string, unknown>
      devices: Array<{ capabilities: Record<string, unknown> }>
      states: Record<string, { source: string }>
      log: Array<{ category: string }>
    }
    const old = readJson<Old | null>('sim.old', null)!
    old.settings.assistant = { enabled: true }
    for (const d of old.devices) d.capabilities.music = 'none'
    old.states['L-03']!.source = 'music'
    old.log.push({ ...old.log[0]!, category: 'assistant' })
    writeJson('sim.old', old)
    const b = new SimApi({ persist: true, timers: false, storageKey: 'sim.old', seed: 1 })
    const snap = b.snapshot()
    expect(Snapshot.safeParse(snap).success).toBe(true)
    expect(snap.devices.find((d) => d.id === 'L-04')?.name).toBe('Big light')
    expect('assistant' in snap.settings).toBe(false)
    expect(snap.devices.every((d) => !('music' in d.capabilities))).toBe(true)
  })

  it('imports a configuration file exported before the assistant was removed', async () => {
    const { api } = make()
    api.sim.completeDemoSetup()
    const cfg = JSON.parse(await api.exportConfig()) as { settings: Record<string, unknown> }
    cfg.settings.assistant = { enabled: false }
    await api.importConfig(JSON.stringify(cfg), '1234')
    expect(Settings.safeParse(api.snapshot().settings).success).toBe(true)
  })
})

describe('climate', () => {
  it('reports simulated readings and history, and goes away when the sensor is offline', async () => {
    const { api, events } = make()
    const hist = await api.getClimateHistory(24)
    expect(hist.length).toBeGreaterThan(100)
    expect(hist.every((h) => h.simulated && h.temperatureC > 10 && h.temperatureC < 35)).toBe(true)
    api.sim.setClimateOffset({ temperatureC: 3, humidity: 0 })
    api.sim.setSensorOnline(false)
    const last = events.filter((e) => e.type === 'climate').at(-1)
    expect(last).toMatchObject({ reading: null })
    expectValid(events)
  })
})
