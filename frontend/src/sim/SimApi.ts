/**
 * SimApi — the in-browser simulated ROOM OS backend (Phase 4 only).
 *
 * It implements RoomApi exactly as the Phase 5 HttpApi will, plus a `sim` control
 * surface for Diagnostics → Simulator. Everything it controls is simulated and labelled.
 *
 * Model: each light has a *believed* state (what ROOM OS shows, with confidence) and a
 * hidden physical *truth*. One-way devices (IR, RF) only ever reach "assumed"; the
 * Bluetooth strip reaches "confirmed" only after a successful read-back, never from a
 * write acknowledgement alone. Physical-remote presses change the truth only, which
 * creates drift that one-way devices cannot detect.
 */
import {
  ApiError,
  type ApiEvent,
  type LinkState,
  type RoomApi,
  type RoomVersionInfo,
  type Snapshot,
} from '../contracts/api'
import {
  AssistantRequest,
  type AssistantAction,
  type AssistantActionResult,
  type AssistantReply,
} from '../contracts/assistant'
import { RoomManifest } from '../contracts/room'
import {
  CONTRACT_VERSION,
  CommandRequest,
  Group,
  Routine,
  Scene,
  SetupData,
  Settings,
  StateCorrection,
  type ApiErrorBody,
  type ClimateReading,
  type CommandAck,
  type CommandResult,
  type CommandSource,
  type Device,
  type DeviceState,
  type DeviceUpdate,
  type ErrorCode,
  type Hub,
  type LogEntry,
  type RoutineRun,
  type SceneActivation,
  type Sensor,
  type StatePatch,
  type StateSource,
  type SystemStatus,
  type UpdateInfo,
} from '../contracts/schemas'
import { APP_VERSION, newId } from '../lib/env'
import { sha256Sync } from '../lib/sha256'
import { readJson, removeKey, writeJson } from '../lib/storage'
import { placeholderManifest } from '../room/placeholderManifest'
import { parseIntent, proposalText } from './assistant'
import { climateAt, climateSeries, type ClimateOffset } from './climate'
import {
  DEFAULT_ROUTINES,
  DEFAULT_SCENES,
  DEFAULT_SETTINGS,
  INITIAL_TRUTH,
  UNKNOWN_AT_START,
} from './defaults'
import {
  applyToState,
  applyToValues,
  differs,
  normalizePatch,
  valuesToStateFields,
  type LightValues,
} from './lightLogic'
import { DEVICES, GROUPS, HUBS, SENSORS, SIM_LATENCY } from './profiles'
import { createRng, randomSeed, type Rng } from './rng'
import { conditionsMet, dueRoutines, localKey, sensorCrossed, type DueItem } from './scheduler'

export interface SimFault {
  /** Device unreachable (Bluetooth out of range, controller unplugged…). */
  offline: boolean
  /** Probability that a command times out. */
  failureRate: number
  /** Probability that an IR/RF command is sent but never reaches the light. */
  missRate: number
  /** Probability that a Bluetooth read-back fails. */
  readbackFailRate: number
  latencyFactor: number
}

export const NO_FAULT: SimFault = {
  offline: false,
  failureRate: 0,
  missRate: 0,
  readbackFailRate: 0,
  latencyFactor: 1,
}

interface SimData {
  v: 1
  devices: Device[]
  sensors: Sensor[]
  hubs: Hub[]
  states: Record<string, DeviceState>
  truth: Record<string, LightValues>
  faults: Record<string, SimFault>
  groups: Group[]
  scenes: Scene[]
  routines: Routine[]
  room: RoomManifest
  roomVersions: RoomManifest[]
  settings: Settings
  clock: {
    trusted: boolean
    source: 'ntp' | 'rtc' | 'manual' | 'none'
    offsetMs: number
    ntpAvailable: boolean
  }
  power: {
    provider: 'wall' | 'simulated_battery'
    source: 'wall' | 'battery'
    batteryPercent: number
    drainPerMin: number
  }
  climateOffset: ClimateOffset
  log: LogEntry[]
  runs: RoutineRun[]
  pin: { salt: string; hash: string } | null
  setupComplete: boolean
  sched: {
    lastTick: number
    ranKeys: string[]
    lastTemp: number | null
    lastHumidity: number | null
  }
  update: { available: string | null }
  startedAt: string
}

export interface SimApiOptions {
  seed?: number
  /** Save simulator data in browser storage (default true). */
  persist?: boolean
  storageKey?: string
  /** Multiplies every simulated delay (tests use small values). */
  latencyScale?: number
  /** Start the scheduler, climate, read-back and battery timers on connect (default true). */
  timers?: boolean
}

interface QueueItem {
  commandId: string
  deviceId: string
  patch: StatePatch
  notes: string[]
  source: CommandSource
  enqueuedAt: number
  started: boolean
  superseded: boolean
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

function freshData(nowMs: number): SimData {
  const iso = new Date(nowMs).toISOString()
  const states: Record<string, DeviceState> = {}
  const truth: Record<string, LightValues> = {}
  for (const d of DEVICES) {
    const t = INITIAL_TRUTH[d.id]!
    truth[d.id] = clone(t)
    const unknown = UNKNOWN_AT_START.has(d.id)
    states[d.id] = {
      deviceId: d.id,
      online: true,
      ...(unknown
        ? { power: null, brightness: null, mode: null, color: null, colorTemp: null, effect: null }
        : valuesToStateFields(t)),
      confidence: unknown ? 'unknown' : d.feedback === 'readback' ? 'confirmed' : 'assumed',
      source: 'initial',
      updatedAt: iso,
      pending: null,
      lastError: null,
    }
  }
  return {
    v: 1,
    devices: clone(DEVICES),
    sensors: clone(SENSORS),
    hubs: clone(HUBS),
    states,
    truth,
    faults: {},
    groups: clone(GROUPS),
    scenes: clone(DEFAULT_SCENES),
    routines: clone(DEFAULT_ROUTINES),
    room: placeholderManifest(),
    roomVersions: [],
    settings: clone(DEFAULT_SETTINGS),
    clock: { trusted: true, source: 'ntp', offsetMs: 0, ntpAvailable: true },
    power: { provider: 'wall', source: 'wall', batteryPercent: 100, drainPerMin: 1 },
    climateOffset: { temperatureC: 0, humidity: 0 },
    log: [],
    runs: [],
    pin: null,
    setupComplete: false,
    sched: { lastTick: nowMs, ranKeys: [], lastTemp: null, lastHumidity: null },
    update: { available: '0.4.1-sim' },
    startedAt: iso,
  }
}

function err(code: ErrorCode, message: string): ApiError {
  return new ApiError({ code, message })
}

export class SimApi implements RoomApi {
  readonly info = {
    kind: 'simulated' as const,
    version: APP_VERSION,
    contractVersion: CONTRACT_VERSION,
  }
  readonly sim: SimControls

  private data: SimData
  private listeners = new Set<(e: ApiEvent) => void>()
  private simListeners = new Set<() => void>()
  private rng: Rng
  private readonly persist: boolean
  private readonly storageKey: string
  private readonly latencyScale: number
  private readonly useTimers: boolean
  private timeouts = new Set<ReturnType<typeof setTimeout>>()
  private intervals = new Set<ReturnType<typeof setInterval>>()
  private lanes = new Map<string, Promise<unknown>>()
  private queued = new Map<string, QueueItem>()
  private saveTimer: ReturnType<typeof setTimeout> | null = null
  private pinFailures = 0
  private pinLockedUntil = 0
  private heldNotified = false
  private connected = false
  private linkUp = true
  private linkListeners = new Set<(link: LinkState) => void>()

  constructor(opts: SimApiOptions = {}) {
    this.persist = opts.persist ?? true
    this.storageKey = opts.storageKey ?? 'sim.v1'
    this.latencyScale = opts.latencyScale ?? 1
    this.useTimers = opts.timers ?? true
    this.rng = createRng(opts.seed ?? randomSeed())
    const saved = this.persist ? readJson<SimData | null>(this.storageKey, null) : null
    this.data = saved && saved.v === 1 && this.isUsable(saved) ? saved : freshData(Date.now())
    this.sim = new SimControls(this)
  }

  private isUsable(d: SimData): boolean {
    return (
      Array.isArray(d.devices) &&
      d.devices.length > 0 &&
      RoomManifest.safeParse(d.room).success &&
      Settings.safeParse(d.settings).success
    )
  }

  // ---- Infrastructure ---------------------------------------------------------
  now(): number {
    return Date.now() + this.data.clock.offsetMs
  }

  private iso(): string {
    return new Date(this.now()).toISOString()
  }

  private timeout(fn: () => void, ms: number) {
    const id = setTimeout(() => {
      this.timeouts.delete(id)
      fn()
    }, ms)
    this.timeouts.add(id)
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => this.timeout(resolve, Math.max(0, ms * this.latencyScale)))
  }

  private emit(e: ApiEvent) {
    const copy = clone(e)
    // With the link down the room keeps running, but this screen hears nothing.
    if (this.linkUp) this.listeners.forEach((l) => l(copy))
    this.simListeners.forEach((l) => l())
    this.scheduleSave()
  }

  private scheduleSave() {
    if (!this.persist || this.saveTimer) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      writeJson(this.storageKey, this.data)
    }, 300)
  }

  flush() {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = null
    if (this.persist) writeJson(this.storageKey, this.data)
  }

  onSimChange(fn: () => void): () => void {
    this.simListeners.add(fn)
    return () => this.simListeners.delete(fn)
  }

  log(
    level: LogEntry['level'],
    category: LogEntry['category'],
    message: string,
    deviceId: string | null = null,
  ) {
    const entry: LogEntry = {
      id: newId('log'),
      at: this.iso(),
      level,
      category,
      message: message.slice(0, 240),
      deviceId,
    }
    this.data.log.push(entry)
    if (this.data.log.length > 300) this.data.log.splice(0, this.data.log.length - 300)
    this.emit({ type: 'log', entry })
  }

  private device(id: string): Device {
    const d = this.data.devices.find((x) => x.id === id)
    if (!d) throw err('not_found', `No device ${id}.`)
    return d
  }

  fault(id: string): SimFault {
    return { ...NO_FAULT, ...(this.data.faults[id] ?? {}) }
  }

  private hubOnline(d: Device): boolean {
    return d.hubId === null || (this.data.hubs.find((h) => h.id === d.hubId)?.online ?? true)
  }

  private emitState(id: string) {
    this.emit({ type: 'state', state: this.data.states[id]! })
  }

  systemStatus(): SystemStatus {
    const p = this.data.power
    const battery = p.provider === 'simulated_battery'
    return {
      mode: 'simulation',
      version: APP_VERSION,
      contractVersion: CONTRACT_VERSION,
      clock: {
        trusted: this.data.clock.trusted,
        source: this.data.clock.source,
        offsetMs: Math.round(this.data.clock.offsetMs),
      },
      power: {
        provider: p.provider,
        source: battery ? p.source : 'wall',
        batteryPercent: battery ? Math.round(p.batteryPercent) : null,
        charging: battery && p.source === 'wall' && p.batteryPercent < 100,
        minutesRemaining:
          battery && p.source === 'battery'
            ? Math.max(0, Math.round(p.batteryPercent / Math.max(0.05, p.drainPerMin)))
            : null,
      },
      hubs: clone(this.data.hubs),
      setupComplete: this.data.setupComplete,
      pinSet: this.data.pin !== null,
      routinesHeld: !this.data.clock.trusted,
      startedAt: this.data.startedAt,
    }
  }

  private emitSystem() {
    this.emit({ type: 'system', system: this.systemStatus() })
  }

  climateNow(): ClimateReading | null {
    const s = this.data.sensors[0]
    if (!s || !s.online) return null
    const c = climateAt(this.now(), this.data.climateOffset)
    return {
      sensorId: s.id,
      at: this.iso(),
      temperatureC: c.temperatureC,
      humidity: c.humidity,
      simulated: true,
    }
  }

  private anyLightOn(): boolean {
    return Object.values(this.data.states).some((s) => s.power === true)
  }

  // ---- Lifecycle ----------------------------------------------------------------
  get link(): LinkState {
    return this.linkUp ? 'online' : 'offline'
  }

  onLinkChange(listener: (link: LinkState) => void): () => void {
    this.linkListeners.add(listener)
    return () => this.linkListeners.delete(listener)
  }

  _setLink(up: boolean) {
    if (up === this.linkUp) return
    this.linkUp = up
    this.linkListeners.forEach((l) => l(this.link))
    this.simListeners.forEach((l) => l())
  }

  async connect(): Promise<Snapshot> {
    if (!this.connected) {
      this.connected = true
      this.log('info', 'system', 'Simulator started. All devices are simulated.')
      if (this.useTimers) {
        this.intervals.add(setInterval(() => this.tick(), 15_000))
        this.intervals.add(setInterval(() => this.climateTick(), 60_000))
        this.intervals.add(setInterval(() => this.pollReadback(), 30_000))
        this.intervals.add(setInterval(() => this.batteryTick(), 30_000))
        this.tick()
      }
    }
    return this.snapshot()
  }

  snapshot(): Snapshot {
    return clone({
      contractVersion: CONTRACT_VERSION,
      devices: this.data.devices,
      states: this.data.devices.map((d) => this.data.states[d.id]!),
      sensors: this.data.sensors,
      groups: this.data.groups,
      scenes: this.data.scenes,
      routines: this.data.routines,
      room: this.data.room,
      settings: this.data.settings,
      system: this.systemStatus(),
      climate: this.climateNow(),
    })
  }

  subscribe(listener: (event: ApiEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  disconnect(): void {
    this.timeouts.forEach((t) => clearTimeout(t))
    this.intervals.forEach((t) => clearInterval(t))
    this.timeouts.clear()
    this.intervals.clear()
    this.connected = false
    this.flush()
  }

  // ---- Commands -------------------------------------------------------------------
  async sendCommand(request: CommandRequest): Promise<CommandAck> {
    const parsed = CommandRequest.safeParse(request)
    if (!parsed.success) throw err('invalid', parsed.error.issues[0]?.message ?? 'Invalid command.')
    const { deviceId, source } = parsed.data
    const device = this.device(deviceId)
    const state = this.data.states[deviceId]!
    const norm = normalizePatch(device, parsed.data.patch)
    if (!norm.ok) throw new ApiError(norm.error)
    const patch = norm.patch
    if (
      device.capabilities.power.mode === 'toggle' &&
      patch.power !== undefined &&
      state.power === null
    )
      throw err(
        'state_unknown',
        `${device.name} only has a power toggle and its state is unknown. Use “Set state” first so the toggle goes the right way.`,
      )

    const commandId = newId('cmd')
    const prev = this.queued.get(deviceId)
    let merged = patch
    if (prev && !prev.started) {
      prev.superseded = true
      merged = { ...prev.patch, ...patch }
      this.emitResult(prev, 'superseded', null, 'Replaced by a newer command before it was sent.')
    }
    const item: QueueItem = {
      commandId,
      deviceId,
      patch: merged,
      notes: norm.notes,
      source,
      enqueuedAt: this.now(),
      started: false,
      superseded: false,
    }
    this.queued.set(deviceId, item)
    state.pending = { commandId, requested: merged, stage: 'queued', since: this.iso() }
    this.emitState(deviceId)

    const lane =
      device.transport === 'ble' ? `dev:${deviceId}` : `hub:${device.hubId ?? device.transport}`
    const prevLane = this.lanes.get(lane) ?? Promise.resolve()
    const next = prevLane
      .then(() => this.execute(item))
      .then(() => (device.transport === 'ble' ? undefined : this.delay(SIM_LATENCY.laneGap)))
      .catch(() => undefined)
    this.lanes.set(lane, next)
    return { commandId, deviceId, status: 'pending' }
  }

  private latency(d: Device): number {
    const l = SIM_LATENCY[d.transport === 'ble' ? 'ble' : d.transport === 'rf' ? 'rf' : 'ir']
    return l.base + (this.rng() - 0.5) * 2 * l.jitter
  }

  private emitResult(
    item: QueueItem,
    status: CommandResult['status'],
    error: ApiErrorBody | null,
    note: string | null,
  ) {
    const result: CommandResult = {
      commandId: item.commandId,
      deviceId: item.deviceId,
      source: item.source,
      status,
      error,
      note: note ? note.slice(0, 240) : null,
      latencyMs: Math.max(0, Math.round(this.now() - item.enqueuedAt)),
      at: this.iso(),
    }
    this.emit({ type: 'command', result })
  }

  private fail(item: QueueItem, code: ErrorCode, message: string) {
    const st = this.data.states[item.deviceId]!
    if (st.pending?.commandId === item.commandId) st.pending = null
    st.lastError = { code, message, at: this.iso() }
    if (code === 'offline' || code === 'hub_offline') st.online = false
    this.emitState(item.deviceId)
    this.emitResult(item, 'failed', { code, message }, null)
    this.log('error', 'command', `${this.device(item.deviceId).name}: ${message}`, item.deviceId)
  }

  private async execute(item: QueueItem): Promise<void> {
    if (item.superseded) return
    item.started = true
    if (this.queued.get(item.deviceId) === item) this.queued.delete(item.deviceId)
    const device = this.device(item.deviceId)
    const st = this.data.states[item.deviceId]!
    if (st.pending?.commandId === item.commandId) {
      st.pending = { ...st.pending, stage: 'sending' }
      this.emitState(item.deviceId)
    }
    const fault = this.fault(item.deviceId)
    const hubOk = this.hubOnline(device)
    if (!hubOk || fault.offline) {
      await this.delay(SIM_LATENCY.offlineFailFast)
      if (!hubOk) {
        const hub = this.data.hubs.find((h) => h.id === device.hubId)
        return this.fail(item, 'hub_offline', `${hub?.name ?? 'Hub'} is not connected (simulated).`)
      }
      return this.fail(item, 'offline', `${device.name} is offline (simulated).`)
    }
    await this.delay(this.latency(device) * fault.latencyFactor)
    if (this.rng() < fault.failureRate) {
      await this.delay(SIM_LATENCY.timeout)
      return this.fail(item, 'timeout', `${device.name} did not respond (simulated timeout).`)
    }

    // Physical effect. A power toggle flips the light whatever ROOM OS believes.
    const truth = this.data.truth[item.deviceId]!
    let physicalPatch: StatePatch = item.patch
    if (device.capabilities.power.mode === 'toggle' && item.patch.power !== undefined) {
      const { power, ...rest } = item.patch
      physicalPatch = st.power === power ? rest : { ...rest, power: !truth.power }
    }
    const reached = device.feedback === 'readback' || this.rng() >= fault.missRate
    if (reached && Object.keys(physicalPatch).length > 0)
      this.data.truth[item.deviceId] = applyToValues(truth, physicalPatch)

    const believed = applyToState(st, item.patch)
    Object.assign(st, believed, {
      confidence: 'assumed',
      source: item.source as StateSource,
      updatedAt: this.iso(),
      online: true,
      lastError: null,
    })
    const notes = [...item.notes]

    if (device.feedback === 'none') {
      if (st.pending?.commandId === item.commandId) st.pending = null
      notes.push(
        device.transport === 'ir'
          ? 'Sent by infrared. The light cannot report back, so the state is assumed.'
          : 'Sent by radio. The light cannot report back, so the state is assumed.',
      )
      this.emitState(item.deviceId)
      this.emitResult(item, 'assumed', null, notes.join(' '))
      return
    }

    // Read-back device: the write was acknowledged; confirm by reading the state back.
    if (st.pending?.commandId === item.commandId) st.pending = { ...st.pending, stage: 'verifying' }
    this.emitState(item.deviceId)
    await this.delay(
      SIM_LATENCY.readback.base + (this.rng() - 0.5) * 2 * SIM_LATENCY.readback.jitter,
    )
    const f2 = this.fault(item.deviceId)
    if (st.pending?.commandId === item.commandId) st.pending = null
    if (f2.offline || this.rng() < f2.readbackFailRate) {
      notes.push('Sent, but reading the state back failed, so it is not confirmed.')
      this.emitState(item.deviceId)
      this.emitResult(item, 'assumed', null, notes.join(' '))
      this.log('warn', 'command', `${device.name}: read-back failed; state assumed.`, device.id)
      return
    }
    Object.assign(st, valuesToStateFields(this.data.truth[item.deviceId]!), {
      confidence: 'confirmed',
      updatedAt: this.iso(),
    })
    this.emitState(item.deviceId)
    this.emitResult(
      item,
      'confirmed',
      null,
      notes.length ? notes.join(' ') : 'Confirmed by reading the state back.',
    )
  }

  async setAllLights(power: boolean, source: CommandSource): Promise<CommandAck[]> {
    const acks: CommandAck[] = []
    let skipped = 0
    for (const d of this.data.devices) {
      const st = this.data.states[d.id]!
      if (!st.online || !this.hubOnline(d) || this.fault(d.id).offline) {
        skipped++
        continue
      }
      if (d.capabilities.power.mode === 'toggle' && st.power === null) {
        skipped++
        continue
      }
      acks.push(await this.sendCommand({ deviceId: d.id, patch: { power }, source }))
    }
    this.log(
      'info',
      'command',
      `All lights ${power ? 'on' : 'off'} (${acks.length} sent${skipped ? `, ${skipped} skipped: offline or unknown` : ''}).`,
    )
    return acks
  }

  async correctState(deviceId: string, correction: StateCorrection): Promise<DeviceState> {
    const parsed = StateCorrection.safeParse(correction)
    if (!parsed.success) throw err('invalid', 'Invalid state correction.')
    const d = this.device(deviceId)
    if (d.feedback === 'readback')
      throw err('invalid', `${d.name} reports its own state; it cannot be corrected by hand.`)
    const st = this.data.states[deviceId]!
    const c = parsed.data
    st.power = c.power
    if (c.brightness !== undefined) st.brightness = c.brightness
    if (c.color) {
      st.color = c.color
      st.mode = 'color'
    }
    if (c.colorTemp !== undefined) {
      st.colorTemp = c.colorTemp
      st.mode = 'white'
    }
    if (st.power && st.brightness === null) st.brightness = d.capabilities.brightness?.max ?? 100
    if (st.power && st.mode === null) st.mode = d.capabilities.color ? 'color' : 'white'
    st.confidence = 'assumed'
    st.source = 'correction'
    st.updatedAt = this.iso()
    st.lastError = null
    this.emitState(deviceId)
    this.log('info', 'device', `${d.name}: shown state corrected by hand (nothing sent).`, deviceId)
    return clone(st)
  }

  async updateDevice(deviceId: string, update: DeviceUpdate): Promise<Device> {
    const d = this.device(deviceId)
    if (update.name !== undefined) {
      const name = update.name.trim()
      if (!name || name.length > 40) throw err('invalid', 'Names need 1–40 characters.')
      if (
        this.data.devices.some(
          (x) => x.id !== deviceId && x.name.toLowerCase() === name.toLowerCase(),
        )
      )
        throw err('conflict', `Another light is already called “${name}”.`)
      d.name = name
    }
    if (update.location !== undefined) d.location = update.location.slice(0, 40)
    if (update.aliases !== undefined) d.aliases = update.aliases.slice(0, 8)
    this.emit({ type: 'devices', devices: this.data.devices })
    this.log('info', 'device', `${deviceId} renamed or updated: ${d.name}.`, deviceId)
    return clone(d)
  }

  // ---- Groups ---------------------------------------------------------------------
  async saveGroup(group: Group): Promise<Group> {
    const parsed = Group.safeParse(group)
    if (!parsed.success) throw err('invalid', parsed.error.issues[0]?.message ?? 'Invalid group.')
    const g = parsed.data
    for (const id of g.deviceIds) this.device(id)
    const i = this.data.groups.findIndex((x) => x.id === g.id)
    if (i >= 0) this.data.groups[i] = g
    else this.data.groups.push(g)
    for (const d of this.data.devices) {
      const has = g.deviceIds.includes(d.id)
      d.groupIds = d.groupIds.filter((x) => x !== g.id)
      if (has) d.groupIds.push(g.id)
    }
    this.emit({ type: 'groups', groups: this.data.groups })
    this.emit({ type: 'devices', devices: this.data.devices })
    return clone(g)
  }

  async deleteGroup(groupId: string): Promise<void> {
    this.data.groups = this.data.groups.filter((g) => g.id !== groupId)
    for (const d of this.data.devices) d.groupIds = d.groupIds.filter((x) => x !== groupId)
    this.emit({ type: 'groups', groups: this.data.groups })
    this.emit({ type: 'devices', devices: this.data.devices })
  }

  // ---- Scenes ---------------------------------------------------------------------
  async saveScene(scene: Scene): Promise<Scene> {
    const parsed = Scene.safeParse({ ...scene, updatedAt: this.iso() })
    if (!parsed.success) throw err('invalid', parsed.error.issues[0]?.message ?? 'Invalid scene.')
    const s = parsed.data
    for (const a of s.actions) {
      const d = this.device(a.deviceId)
      const n = normalizePatch(d, a.patch)
      if (!n.ok) throw new ApiError(n.error)
    }
    if (
      this.data.scenes.some((x) => x.id !== s.id && x.name.toLowerCase() === s.name.toLowerCase())
    )
      throw err('conflict', `A scene called “${s.name}” already exists.`)
    const i = this.data.scenes.findIndex((x) => x.id === s.id)
    if (i >= 0) this.data.scenes[i] = s
    else this.data.scenes.push(s)
    this.emit({ type: 'scenes', scenes: this.data.scenes })
    this.log('info', 'scene', `Scene “${s.name}” saved.`)
    return clone(s)
  }

  async deleteScene(sceneId: string): Promise<void> {
    const s = this.data.scenes.find((x) => x.id === sceneId)
    if (!s) throw err('not_found', 'Scene not found.')
    const used = this.data.routines.filter((r) =>
      r.actions.some((a) => a.type === 'scene' && a.sceneId === sceneId),
    )
    if (used.length)
      throw err(
        'conflict',
        `“${s.name}” is used by ${used.map((r) => `“${r.name}”`).join(', ')}. Change those routines first.`,
      )
    this.data.scenes = this.data.scenes.filter((x) => x.id !== sceneId)
    this.emit({ type: 'scenes', scenes: this.data.scenes })
    this.log('info', 'scene', `Scene “${s.name}” deleted.`)
  }

  async activateScene(sceneId: string, source: CommandSource): Promise<SceneActivation> {
    const scene = this.data.scenes.find((x) => x.id === sceneId)
    if (!scene) throw err('not_found', 'Scene not found.')
    const results: SceneActivation['results'] = []
    for (const a of scene.actions) {
      const d = this.data.devices.find((x) => x.id === a.deviceId)
      if (!d) {
        results.push({
          deviceId: a.deviceId,
          commandId: null,
          outcome: 'skipped',
          reason: 'Device no longer exists.',
        })
        continue
      }
      const st = this.data.states[d.id]!
      if (!st.online || !this.hubOnline(d) || this.fault(d.id).offline) {
        results.push({
          deviceId: d.id,
          commandId: null,
          outcome: 'skipped',
          reason: `${d.name} is offline.`,
        })
        continue
      }
      try {
        const ack = await this.sendCommand({ deviceId: d.id, patch: a.patch, source })
        results.push({ deviceId: d.id, commandId: ack.commandId, outcome: 'sent', reason: null })
      } catch (e) {
        results.push({
          deviceId: d.id,
          commandId: null,
          outcome: 'failed',
          reason: e instanceof Error ? e.message.slice(0, 240) : 'Failed.',
        })
      }
    }
    scene.lastUsedAt = this.iso()
    const activation: SceneActivation = { sceneId, at: this.iso(), source, results }
    this.emit({ type: 'scenes', scenes: this.data.scenes })
    this.emit({ type: 'scene.activated', activation })
    const skipped = results.filter((r) => r.outcome !== 'sent').length
    this.log(
      skipped ? 'warn' : 'info',
      'scene',
      `Scene “${scene.name}” activated${skipped ? ` (${skipped} not sent)` : ''}.`,
    )
    return activation
  }

  // ---- Routines -------------------------------------------------------------------
  async saveRoutine(routine: Routine): Promise<Routine> {
    const parsed = Routine.safeParse({ ...routine, updatedAt: this.iso() })
    if (!parsed.success) throw err('invalid', parsed.error.issues[0]?.message ?? 'Invalid routine.')
    const r = parsed.data
    for (const a of r.actions) {
      if (a.type === 'scene' && !this.data.scenes.some((s) => s.id === a.sceneId))
        throw err('invalid', 'A routine action uses a scene that no longer exists.')
      if (a.type === 'device') {
        const n = normalizePatch(this.device(a.deviceId), a.patch)
        if (!n.ok) throw new ApiError(n.error)
      }
    }
    const i = this.data.routines.findIndex((x) => x.id === r.id)
    if (i >= 0) this.data.routines[i] = r
    else this.data.routines.push(r)
    this.emit({ type: 'routines', routines: this.data.routines })
    this.log('info', 'routine', `Routine “${r.name}” saved.`)
    return clone(r)
  }

  async deleteRoutine(routineId: string): Promise<void> {
    const r = this.data.routines.find((x) => x.id === routineId)
    this.data.routines = this.data.routines.filter((x) => x.id !== routineId)
    this.emit({ type: 'routines', routines: this.data.routines })
    if (r) this.log('info', 'routine', `Routine “${r.name}” deleted.`)
  }

  async runRoutine(routineId: string): Promise<RoutineRun> {
    const r = this.data.routines.find((x) => x.id === routineId)
    if (!r) throw err('not_found', 'Routine not found.')
    return this.performRoutine(r, 'manual', null, null)
  }

  async listRoutineRuns(limit: number): Promise<RoutineRun[]> {
    return clone(this.data.runs.slice(-Math.max(1, Math.min(200, limit))).reverse())
  }

  private recordRun(run: RoutineRun) {
    this.data.runs.push(run)
    if (this.data.runs.length > 200) this.data.runs.splice(0, this.data.runs.length - 200)
    this.emit({ type: 'routine.run', run })
    const level = run.status === 'failed' ? 'error' : run.status === 'ran' ? 'info' : 'warn'
    this.log(
      level,
      'routine',
      `“${run.routineName}”: ${run.status}${run.reason ? ` — ${run.reason}` : ''}`,
    )
  }

  private async performRoutine(
    r: Routine,
    trigger: RoutineRun['trigger'],
    scheduledFor: number | null,
    reason: string | null,
  ): Promise<RoutineRun> {
    const base = {
      id: newId('run'),
      routineId: r.id,
      routineName: r.name,
      at: this.iso(),
      scheduledFor: scheduledFor === null ? null : new Date(scheduledFor).toISOString(),
      trigger,
    }
    if (trigger !== 'manual') {
      const cond = conditionsMet(r.conditions, {
        now: new Date(this.now()),
        anyLightOn: this.anyLightOn(),
        temperatureC: this.climateNow()?.temperatureC ?? null,
      })
      if (!cond.ok) {
        const run: RoutineRun = {
          ...base,
          status: 'skipped',
          reason: `Conditions not met: ${cond.reason}`,
        }
        this.recordRun(run)
        return run
      }
    }
    const problems: string[] = []
    for (const a of r.actions) {
      try {
        if (a.type === 'scene') {
          const act = await this.activateScene(a.sceneId, 'routine')
          const n = act.results.filter((x) => x.outcome !== 'sent').length
          if (n) problems.push(`${n} light(s) in the scene were not sent`)
        } else if (a.type === 'device')
          await this.sendCommand({ deviceId: a.deviceId, patch: a.patch, source: 'routine' })
        else await this.setAllLights(a.type === 'allOn', 'routine')
      } catch (e) {
        problems.push(e instanceof Error ? e.message : 'Action failed')
      }
    }
    const run: RoutineRun = {
      ...base,
      status: problems.length === r.actions.length && problems.length > 0 ? 'failed' : 'ran',
      reason: [reason, problems.join('; ') || null].filter(Boolean).join(' ') || null,
    }
    this.recordRun(run)
    return run
  }

  /** Scheduler tick (every 15 s and on connect). */
  tick() {
    const now = this.now()
    const sched = this.data.sched
    if (!this.data.clock.trusted) {
      sched.lastTick = now
      if (!this.heldNotified) {
        this.heldNotified = true
        this.log('warn', 'routine', 'Time-based routines are held: the clock is not trusted.')
      }
      return
    }
    this.heldNotified = false
    if (now < sched.lastTick) {
      sched.lastTick = now
      return
    }
    const due = dueRoutines({
      routines: this.data.routines,
      fromMs: sched.lastTick,
      toMs: now,
      clockTrusted: true,
      sun: this.data.settings.sun,
      ranKeys: new Set(sched.ranKeys),
    })
    sched.lastTick = now
    for (const item of due) void this.handleDue(item)
    this.scheduleSave()
  }

  private async handleDue(item: DueItem) {
    const sched = this.data.sched
    sched.ranKeys.push(item.key)
    if (sched.ranKeys.length > 300) sched.ranKeys.splice(0, sched.ranKeys.length - 300)
    const r = item.routine
    const base = {
      id: newId('run'),
      routineId: r.id,
      routineName: r.name,
      at: this.iso(),
      scheduledFor: new Date(item.occurrence).toISOString(),
      trigger: (item.kind === 'catch-up' ? 'catch-up' : 'schedule') as RoutineRun['trigger'],
    }
    if (item.kind === 'missed')
      return this.recordRun({ ...base, status: 'missed', reason: item.reason })
    if (item.kind === 'skipped' || item.kind === 'paused') {
      if (item.kind === 'skipped') {
        const live = this.data.routines.find((x) => x.id === r.id)
        if (live) {
          live.options.skipNext = false
          this.emit({ type: 'routines', routines: this.data.routines })
        }
      }
      return this.recordRun({ ...base, status: 'skipped', reason: item.reason })
    }
    await this.performRoutine(r, base.trigger, item.occurrence, item.reason)
  }

  private climateTick() {
    const reading = this.climateNow()
    this.emit({ type: 'climate', reading })
    if (!reading) return
    const sched = this.data.sched
    for (const r of this.data.routines) {
      if (!r.enabled || r.trigger.type !== 'sensor') continue
      const prev = r.trigger.metric === 'temperature' ? sched.lastTemp : sched.lastHumidity
      const curr = r.trigger.metric === 'temperature' ? reading.temperatureC : reading.humidity
      if (sensorCrossed(r.trigger, prev, curr)) {
        sched.ranKeys.push(`${r.id}@sensor@${localKey(this.now())}`)
        void this.performRoutine(r, 'sensor', null, null)
      }
    }
    sched.lastTemp = reading.temperatureC
    sched.lastHumidity = reading.humidity
  }

  pollReadback() {
    for (const d of this.data.devices) {
      if (d.feedback !== 'readback') continue
      const st = this.data.states[d.id]!
      if (st.pending || !st.online || this.fault(d.id).offline || !this.hubOnline(d)) continue
      const truth = this.data.truth[d.id]!
      const drift = differs(st, truth)
      if (drift || st.confidence !== 'confirmed') {
        Object.assign(st, valuesToStateFields(truth), {
          confidence: 'confirmed',
          source: 'readback',
          updatedAt: this.iso(),
        })
        this.emitState(d.id)
        if (drift)
          this.log(
            'info',
            'drift',
            `${d.name} changed outside ROOM OS (detected by read-back).`,
            d.id,
          )
      }
    }
  }

  private batteryTick() {
    const p = this.data.power
    if (p.provider !== 'simulated_battery') return
    if (p.source === 'battery') p.batteryPercent = Math.max(0, p.batteryPercent - p.drainPerMin / 2)
    else p.batteryPercent = Math.min(100, p.batteryPercent + 1)
    this.emitSystem()
  }

  // ---- Climate --------------------------------------------------------------------
  async getClimateHistory(hours: number): Promise<ClimateReading[]> {
    const h = Math.max(1, Math.min(24 * 30, hours))
    // About 145–240 points whatever the range: 10 min (24 h), 1 h (7 d), 3 h (30 d).
    const step = h <= 24 ? 10 : h <= 24 * 7 ? 60 : 180
    const sensorId = this.data.sensors[0]?.id ?? 'S-01'
    return climateSeries(this.now(), h, step, this.data.climateOffset).map((p) => ({
      sensorId,
      at: new Date(p.at).toISOString(),
      temperatureC: p.temperatureC,
      humidity: p.humidity,
      simulated: true,
    }))
  }

  // ---- Room -----------------------------------------------------------------------
  async saveRoom(room: RoomManifest): Promise<RoomManifest> {
    const next = {
      ...room,
      version: { n: this.data.room.version.n + 1, savedAt: this.iso(), by: 'owner' },
    }
    const parsed = RoomManifest.safeParse(next)
    if (!parsed.success)
      throw err('invalid', parsed.error.issues[0]?.message ?? 'Invalid room layout.')
    this.data.roomVersions.push(this.data.room)
    if (this.data.roomVersions.length > 5) this.data.roomVersions.shift()
    this.data.room = parsed.data
    this.emit({ type: 'room', room: this.data.room })
    this.log('info', 'system', `Room layout saved (version ${this.data.room.version.n}).`)
    return clone(this.data.room)
  }

  async listRoomVersions(): Promise<RoomVersionInfo[]> {
    return [this.data.room, ...this.data.roomVersions.slice().reverse()].map((r) => ({
      ...r.version,
    }))
  }

  async restoreRoomVersion(n: number): Promise<RoomManifest> {
    const v = this.data.roomVersions.find((r) => r.version.n === n)
    if (!v) throw err('not_found', `Version ${n} is not available.`)
    return this.saveRoom(clone(v))
  }

  // ---- Settings, access and system ---------------------------------------------------
  async saveSettings(settings: Settings): Promise<Settings> {
    const parsed = Settings.safeParse(settings)
    if (!parsed.success)
      throw err('invalid', parsed.error.issues[0]?.message ?? 'Invalid settings.')
    this.data.settings = parsed.data
    this.emit({ type: 'settings', settings: this.data.settings })
    return clone(this.data.settings)
  }

  async verifyPin(pin: string): Promise<boolean> {
    const now = Date.now()
    if (now < this.pinLockedUntil)
      throw err(
        'forbidden',
        `Too many attempts. Try again in ${Math.ceil((this.pinLockedUntil - now) / 1000)} s.`,
      )
    if (!this.data.pin) return true
    const ok = sha256Sync(`${this.data.pin.salt}:${pin}`) === this.data.pin.hash
    if (ok) {
      this.pinFailures = 0
      return true
    }
    this.pinFailures++
    if (this.pinFailures >= 5) {
      this.pinFailures = 0
      this.pinLockedUntil = now + 60_000
      this.log('warn', 'security', 'PIN entry locked for 60 s after 5 wrong attempts.')
    }
    return false
  }

  private async requirePin(pin: string) {
    if (!(await this.verifyPin(pin))) throw err('forbidden', 'Incorrect PIN.')
  }

  setPin(pin: string) {
    const salt = newId('salt')
    this.data.pin = { salt, hash: sha256Sync(`${salt}:${pin}`) }
  }

  async changePin(currentPin: string, newPin: string): Promise<void> {
    await this.requirePin(currentPin)
    if (!/^\d{4,8}$/.test(newPin)) throw err('invalid', 'A PIN has 4 to 8 digits.')
    this.setPin(newPin)
    this.emitSystem()
    this.log('info', 'security', 'Owner PIN changed.')
  }

  async completeSetup(data: SetupData): Promise<void> {
    const parsed = SetupData.safeParse(data)
    if (!parsed.success)
      throw err('invalid', parsed.error.issues[0]?.message ?? 'Invalid setup data.')
    const d = parsed.data
    this.setPin(d.pin)
    const s = this.data.settings
    s.homeName = d.homeName
    s.units = { temperature: d.temperatureUnit, clock: d.clock }
    s.display.sleepAfterWallSec = d.sleepAfterWallSec
    s.display.ambientClock = d.ambientClock
    this.data.setupComplete = true
    this.emit({ type: 'settings', settings: s })
    this.emitSystem()
    this.log('info', 'system', 'First-run setup completed.')
  }

  async setClock(isoTime: string, pin: string): Promise<SystemStatus> {
    await this.requirePin(pin)
    const t = Date.parse(isoTime)
    if (!Number.isFinite(t)) throw err('invalid', 'Invalid time.')
    this.data.clock = {
      ...this.data.clock,
      trusted: true,
      source: 'manual',
      offsetMs: t - Date.now(),
    }
    this.data.sched.lastTick = this.now()
    this.emitSystem()
    this.log('info', 'system', 'Clock set by hand; time-based routines resumed (no catch-up).')
    return this.systemStatus()
  }

  async getLog(limit: number): Promise<LogEntry[]> {
    return clone(this.data.log.slice(-Math.max(1, Math.min(300, limit))).reverse())
  }

  async checkForUpdates(): Promise<UpdateInfo> {
    return {
      current: APP_VERSION,
      available: this.data.update.available,
      notes: this.data.update.available
        ? 'Simulated update. Nothing is downloaded or installed in the prototype.'
        : 'Up to date (simulated check).',
      simulated: true,
    }
  }

  async applyUpdate(pin: string): Promise<UpdateInfo> {
    await this.requirePin(pin)
    if (!this.data.update.available) return this.checkForUpdates()
    await this.delay(2500)
    this.log('info', 'system', `Simulated update to ${this.data.update.available} “installed”.`)
    this.data.update.available = null
    return this.checkForUpdates()
  }

  async restart(pin: string): Promise<void> {
    await this.requirePin(pin)
    this.simulateRestart()
  }

  async shutdown(pin: string): Promise<void> {
    await this.requirePin(pin)
    this.log('warn', 'system', 'Shutdown requested (simulated; nothing is powered off).')
  }

  simulateRestart() {
    this.queued.clear()
    this.lanes.clear()
    const iso = this.iso()
    for (const d of this.data.devices) {
      const st = this.data.states[d.id]!
      Object.assign(st, {
        power: null,
        brightness: null,
        mode: null,
        color: null,
        colorTemp: null,
        effect: null,
        confidence: 'unknown',
        source: 'restart',
        updatedAt: iso,
        pending: null,
      })
      this.emitState(d.id)
    }
    this.data.startedAt = iso
    this.data.clock = { ...this.data.clock, trusted: false, source: 'none' }
    this.emitSystem()
    this.log(
      'warn',
      'system',
      'Simulated restart: one-way lights are now unknown; clock not yet trusted.',
    )
    this.timeout(() => this.pollReadback(), 1200 * this.latencyScale)
    if (this.data.clock.ntpAvailable)
      this.timeout(() => {
        this.data.clock = { ...this.data.clock, trusted: true, source: 'ntp', offsetMs: 0 }
        this.data.sched.lastTick = this.now()
        this.emitSystem()
        this.log(
          'info',
          'system',
          'Clock synchronised (simulated NTP). Routines resume without catch-up.',
        )
      }, 8000 * this.latencyScale)
  }

  async exportConfig(): Promise<string> {
    return JSON.stringify(
      {
        format: 'room-os-config',
        formatVersion: 1,
        contractVersion: CONTRACT_VERSION,
        exportedAt: this.iso(),
        simulated: true,
        devices: this.data.devices.map(({ id, name, location, aliases }) => ({
          id,
          name,
          location,
          aliases,
        })),
        groups: this.data.groups,
        scenes: this.data.scenes,
        routines: this.data.routines,
        room: this.data.room,
        settings: this.data.settings,
      },
      null,
      2,
    )
  }

  async importConfig(json: string, pin: string): Promise<void> {
    await this.requirePin(pin)
    let raw: unknown
    try {
      raw = JSON.parse(json)
    } catch {
      throw err('invalid', 'That is not valid JSON.')
    }
    const o = raw as Record<string, unknown>
    if (!o || o.format !== 'room-os-config')
      throw err('invalid', 'Not a ROOM OS configuration file.')
    const groups = Group.array().safeParse(o.groups)
    const scenes = Scene.array().safeParse(o.scenes)
    const routines = Routine.array().safeParse(o.routines)
    const room = RoomManifest.safeParse(o.room)
    const settings = Settings.safeParse(o.settings)
    const bad = [groups, scenes, routines, room, settings].find((r) => !r.success)
    if (bad && !bad.success)
      throw err('invalid', `Import rejected: ${bad.error.issues[0]?.message ?? 'invalid data'}.`)
    const ids = new Set(this.data.devices.map((d) => d.id))
    if (groups.data!.some((g) => g.deviceIds.some((id) => !ids.has(id))))
      throw err('invalid', 'Import rejected: a group refers to an unknown device.')
    if (Array.isArray(o.devices))
      for (const meta of o.devices as Array<Record<string, unknown>>) {
        const d = this.data.devices.find((x) => x.id === meta.id)
        if (d && typeof meta.name === 'string' && meta.name.trim())
          d.name = meta.name.trim().slice(0, 40)
        if (d && typeof meta.location === 'string') d.location = meta.location.slice(0, 40)
      }
    this.data.groups = groups.data!
    this.data.scenes = scenes.data!
    this.data.routines = routines.data!
    this.data.roomVersions.push(this.data.room)
    this.data.room = room.data!
    this.data.settings = settings.data!
    this.emit({ type: 'devices', devices: this.data.devices })
    this.emit({ type: 'groups', groups: this.data.groups })
    this.emit({ type: 'scenes', scenes: this.data.scenes })
    this.emit({ type: 'routines', routines: this.data.routines })
    this.emit({ type: 'room', room: this.data.room })
    this.emit({ type: 'settings', settings: this.data.settings })
    this.log('info', 'system', 'Configuration imported.')
  }

  async resetAll(pin: string): Promise<void> {
    await this.requirePin(pin)
    this.disconnect()
    removeKey(this.storageKey)
    this.data = freshData(Date.now())
  }

  // ---- Assistant ----------------------------------------------------------------------
  async assistant(request: AssistantRequest): Promise<AssistantReply> {
    const parsed = AssistantRequest.safeParse(request)
    if (!parsed.success) throw err('invalid', 'Say something for the assistant to do.')
    const reply = (text: string, results: AssistantActionResult[], suggestions: string[]) => ({
      id: newId('reply'),
      at: this.iso(),
      text: text.slice(0, 1000),
      results,
      suggestions,
      simulated: true,
    })
    if (parsed.data.run) {
      // Previously proposed actions, confirmed by the owner. Routine drafts are never
      // accepted here: the assistant cannot save a routine.
      if (parsed.data.run.some((a) => a.type === 'draftRoutine'))
        throw err('invalid', 'The assistant cannot save routines.')
      const results: AssistantActionResult[] = []
      for (const a of parsed.data.run) results.push(await this.runAssistantAction(a))
      this.log('info', 'assistant', `Assistant ran ${results.length} confirmed action(s).`)
      return reply('Sent.', results, [])
    }
    const s0 = this.data.sensors[0]
    const intent = parseIntent(parsed.data.text, {
      devices: this.data.devices,
      groups: this.data.groups,
      scenes: this.data.scenes,
      states: this.data.states,
      climate: this.climateNow(),
      sensorOnline: !!s0?.online,
      unit: this.data.settings.units.temperature,
      clock: this.data.settings.units.clock,
      nowMs: this.now(),
      newId,
    })
    const results: AssistantActionResult[] = []
    for (const a of intent.actions) {
      if (intent.needsRun)
        results.push({
          action: a,
          status: 'proposed',
          summary: proposalText(a, this.data.devices),
          commandIds: [],
        })
      else results.push(await this.runAssistantAction(a, intent.text))
    }
    if (intent.actions.length)
      this.log(
        'info',
        'assistant',
        `Assistant: ${intent.actions.map((a) => a.type).join(', ')}${intent.needsRun ? ' (proposed)' : ''}.`,
      )
    return reply(intent.text, results, intent.suggestions)
  }

  /** Executes one whitelisted action through the same methods the UI uses. */
  private async runAssistantAction(
    a: AssistantAction,
    answer = '',
  ): Promise<AssistantActionResult> {
    const devName = (id: string) => this.data.devices.find((d) => d.id === id)?.name ?? id
    const result = (
      status: AssistantActionResult['status'],
      summary: string,
      commandIds: string[] = [],
    ): AssistantActionResult => ({ action: a, status, summary: summary.slice(0, 240), commandIds })
    try {
      switch (a.type) {
        case 'allLights': {
          const acks = await this.setAllLights(a.power, 'assistant')
          const skipped = this.data.devices.length - acks.length
          return result(
            acks.length === 0 ? 'failed' : skipped ? 'partial' : 'done',
            `All lights ${a.power ? 'on' : 'off'}: sent to ${acks.length}${skipped ? ` · ${skipped} skipped (offline or state unknown)` : ''}.`,
            acks.map((k) => k.commandId),
          )
        }
        case 'activateScene': {
          const act = await this.activateScene(a.sceneId, 'assistant')
          const sent = act.results.filter((r) => r.outcome === 'sent')
          const not = act.results.length - sent.length
          const name = this.data.scenes.find((x) => x.id === a.sceneId)?.name ?? 'Scene'
          return result(
            sent.length === 0 ? 'failed' : not ? 'partial' : 'done',
            `${name}: sent to ${sent.length}${not ? ` · ${not} not sent` : ''}.`,
            sent.flatMap((r) => (r.commandId ? [r.commandId] : [])),
          )
        }
        case 'setDevice': {
          const ack = await this.sendCommand({
            deviceId: a.deviceId,
            patch: a.patch,
            source: 'assistant',
          })
          return result('done', `${devName(a.deviceId)}: sent.`, [ack.commandId])
        }
        case 'setRoomBrightness': {
          const ids: string[] = []
          let skipped = 0
          for (const d of this.data.devices) {
            const st = this.data.states[d.id]!
            if (st.power !== true || !d.capabilities.brightness) continue
            if (!st.online || !this.hubOnline(d) || this.fault(d.id).offline) {
              skipped++
              continue
            }
            const ack = await this.sendCommand({
              deviceId: d.id,
              patch: { brightness: a.brightness },
              source: 'assistant',
            })
            ids.push(ack.commandId)
          }
          if (ids.length === 0 && skipped === 0)
            return result('answered', 'No lights are on, so there was nothing to dim or brighten.')
          return result(
            ids.length === 0 ? 'failed' : skipped ? 'partial' : 'done',
            `Brightness ${a.brightness} %: sent to ${ids.length}${skipped ? ` · ${skipped} offline` : ''}.`,
            ids,
          )
        }
        case 'queryClimate':
        case 'queryLights':
          return result('answered', answer)
        case 'draftRoutine':
          return result('draft', `Draft “${a.routine.name}” is ready to review. It is not saved.`)
      }
    } catch (e) {
      return result('failed', `Not done: ${e instanceof Error ? e.message : 'unknown error'}`)
    }
  }

  // ---- Internal access for SimControls -------------------------------------------------
  /** @internal */
  _data(): SimData {
    return this.data
  }
  /** @internal */
  _emitState(id: string) {
    this.emitState(id)
  }
  /** @internal */
  _emit(e: ApiEvent) {
    this.emit(e)
  }
  /** @internal */
  _emitSystem() {
    this.emitSystem()
  }
  /** @internal */
  _later(fn: () => void, ms: number) {
    this.timeout(fn, ms * this.latencyScale)
  }
}

/** Diagnostics → Simulator controls. Simulation only; never part of the production API. */
export class SimControls {
  constructor(private api: SimApi) {}

  private get d() {
    return this.api._data()
  }

  truth(): Record<string, LightValues> {
    return clone(this.d.truth)
  }

  faults(): Record<string, SimFault> {
    const out: Record<string, SimFault> = {}
    for (const dev of this.d.devices) out[dev.id] = this.api.fault(dev.id)
    return out
  }

  powerSim() {
    return clone(this.d.power)
  }

  clockSim() {
    return clone(this.d.clock)
  }

  climateOffset(): ClimateOffset {
    return clone(this.d.climateOffset)
  }

  onChange(fn: () => void) {
    return this.api.onSimChange(fn)
  }

  setFault(deviceId: string, patch: Partial<SimFault>) {
    const next = { ...this.api.fault(deviceId), ...patch }
    this.d.faults[deviceId] = next
    const st = this.d.states[deviceId]
    if (st && patch.offline !== undefined) {
      st.online = !patch.offline
      if (!patch.offline) st.lastError = null
      this.api._emitState(deviceId)
      this.api.log(
        patch.offline ? 'warn' : 'info',
        'device',
        `${deviceId} ${patch.offline ? 'went offline' : 'is back online'} (simulated).`,
        deviceId,
      )
      if (!patch.offline) this.api._later(() => this.api.pollReadback(), 600)
    } else this.api._emitSystem()
  }

  /** The link between this screen and ROOM OS (Wi-Fi drop, service restart). */
  link(): boolean {
    return this.api.link === 'online'
  }

  setLink(up: boolean) {
    this.api._setLink(up)
  }

  clearFaults() {
    this.setLink(true)
    for (const id of Object.keys(this.d.faults)) this.setFault(id, NO_FAULT)
    for (const h of this.d.hubs) if (!h.online) this.setHubOnline(h.id, true)
  }

  setHubOnline(hubId: string, online: boolean) {
    const hub = this.d.hubs.find((h) => h.id === hubId)
    if (!hub) return
    hub.online = online
    for (const dev of this.d.devices)
      if (dev.hubId === hubId) {
        const st = this.d.states[dev.id]!
        st.online = online && !this.api.fault(dev.id).offline
        this.api._emitState(dev.id)
      }
    if (hubId === 'broadlink-rm4')
      for (const s of this.d.sensors) {
        s.online = online
        this.api._emit({ type: 'sensors', sensors: this.d.sensors })
        this.api._emit({ type: 'climate', reading: this.api.climateNow() })
      }
    this.api._emitSystem()
    this.api.log(
      online ? 'info' : 'warn',
      'device',
      `${hub.name} ${online ? 'reconnected' : 'disconnected'} (simulated).`,
    )
  }

  /** Someone used the light's own remote: the physical light changes, ROOM OS is not told. */
  physicalRemote(deviceId: string, patch: StatePatch) {
    const dev = this.d.devices.find((x) => x.id === deviceId)
    if (!dev) return
    const truth = this.d.truth[deviceId]!
    const p: StatePatch =
      dev.capabilities.power.mode === 'toggle' && patch.power !== undefined
        ? { ...patch, power: !truth.power }
        : patch
    this.d.truth[deviceId] = applyToValues(truth, p)
    this.api.log(
      'info',
      'drift',
      `Simulated remote press on ${dev.name}. ROOM OS was not told.`,
      deviceId,
    )
    if (dev.feedback === 'readback') this.api._later(() => this.api.pollReadback(), 1500)
    else this.api._emitSystem()
  }

  pollNow() {
    this.api.pollReadback()
  }

  restart() {
    this.api.simulateRestart()
  }

  setClockTrusted(trusted: boolean) {
    const d = this.d
    d.clock = { ...d.clock, trusted, source: trusted ? 'ntp' : 'none' }
    if (trusted) d.sched.lastTick = this.api.now()
    this.api._emitSystem()
    this.api.log(
      trusted ? 'info' : 'warn',
      'system',
      trusted
        ? 'Clock synchronised (simulated).'
        : 'Clock lost (simulated, e.g. power cut without RTC battery).',
    )
    this.api.tick()
  }

  setNtpAvailable(available: boolean) {
    this.d.clock = { ...this.d.clock, ntpAvailable: available }
    this.api._emitSystem()
  }

  /** Shifts the simulated clock (tests routines). Does not change trust. */
  shiftClock(deltaMs: number) {
    this.d.clock = { ...this.d.clock, offsetMs: this.d.clock.offsetMs + deltaMs }
    this.api._emitSystem()
    this.api.tick()
  }

  setPower(patch: Partial<SimData['power']>) {
    this.d.power = { ...this.d.power, ...patch }
    this.api._emitSystem()
  }

  setClimateOffset(offset: ClimateOffset) {
    this.d.climateOffset = offset
    this.api._emit({ type: 'climate', reading: this.api.climateNow() })
  }

  setSensorOnline(online: boolean) {
    for (const s of this.d.sensors) s.online = online
    this.api._emit({ type: 'sensors', sensors: this.d.sensors })
    this.api._emit({ type: 'climate', reading: this.api.climateNow() })
  }

  /** Safe shutdown at critical battery (POWER_MANAGEMENT_UI.md §6). Nothing is powered off. */
  criticalShutdown() {
    this.api.log(
      'warn',
      'system',
      'Safe shutdown at critical battery (simulated; nothing was powered off).',
    )
  }

  /** Demo setup used by "Use demo setup" and `?setup=skip`. Demo PIN: 1234. */
  completeDemoSetup() {
    const d = this.d
    if (d.setupComplete) return
    this.api.setPin('1234')
    d.setupComplete = true
    this.api._emitSystem()
    this.api.log('info', 'system', 'Demo setup applied (prototype PIN 1234).')
  }
}

export function isSimApi(api: RoomApi): api is SimApi {
  return api.info.kind === 'simulated' && 'sim' in api
}
