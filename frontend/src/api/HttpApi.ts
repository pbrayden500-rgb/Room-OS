/**
 * HttpApi — the RoomApi for the real ROOM OS service (REST + WebSocket, Phase 5).
 *
 * - `connect()` opens the WebSocket and resolves with its first message, a full snapshot.
 *   Every later message is `{seq, event}`; a gap in `seq` or a dropped connection
 *   reconnects and the service sends a fresh snapshot (automatic resynchronisation).
 * - Events that arrive while a snapshot is being handed to the UI are held back and
 *   delivered right after it, so an older snapshot never overwrites a newer event.
 * - While the link is not `online`, requests fail at once with `offline`, as in the
 *   simulator; nothing is queued in the browser to run later.
 * - Sign-in uses an HttpOnly session cookie set by the service; this code never sees it.
 * - Every snapshot and event is validated against the Zod contract before the UI sees it.
 */
import {
  ApiError,
  ApiEvent,
  CONTRACT_VERSION,
  Snapshot,
  type LinkState,
  type RoomApi,
  type RoomVersionInfo,
} from '../contracts/api'
import type { RoomManifest } from '../contracts/room'
import {
  ApiErrorBody,
  type ClimateReading,
  type CommandAck,
  type CommandRequest,
  type CommandSource,
  type Device,
  type DeviceState,
  type DeviceUpdate,
  type Group,
  type LogEntry,
  type Routine,
  type RoutineRun,
  type Scene,
  type SceneActivation,
  type Settings,
  type SetupData,
  type StateCorrection,
  type SystemStatus,
  type UpdateInfo,
} from '../contracts/schemas'
import type { components } from './openapi'

type Schemas = components['schemas']
export type ClientKind = Schemas['SignInRequest']['kind']

export const OFFLINE_MESSAGE = 'Not connected to ROOM OS, so nothing was sent.'
/** WebSocket close codes used by the service (backend/src/roomos/api/ws.py). */
export const CLOSE = { unauthenticated: 4401, forbidden: 4403, tooSlow: 4408, restart: 4503 }
/** Reconnect delays in ms: quick at first (a service restart takes about a second). */
const BACKOFF_MS = [300, 700, 1500, 3000, 5000, 10_000]
/** The first connection gives up after this long so the start screen can say why. */
const FIRST_CONNECT_GIVE_UP_MS = 15_000
const PING_EVERY_MS = 15_000
/** No message (not even a pong) for this long: the connection is dead; reconnect. */
const SILENT_LIMIT_MS = 45_000
const REQUEST_TIMEOUT_MS = 10_000

export interface HttpApiOptions {
  /** REST base path (default `/api/v1`, same origin). */
  base?: string
  /** WebSocket URL (default: same host, `/api/v1/ws`). */
  wsUrl?: string
  fetch?: typeof fetch
  WebSocket?: typeof WebSocket
}

interface Waiter {
  resolve: (s: Snapshot) => void
  reject: (e: unknown) => void
}

type WsMessage =
  | { type: 'snapshot'; seq: number; serverTime: number; snapshot: unknown }
  | { type: 'pong'; serverTime: number }
  | { seq: number; event: unknown }

function apiError(code: ApiErrorBody['code'], message: string): ApiError {
  return new ApiError({ code, message })
}

export class HttpApi implements RoomApi {
  readonly info: RoomApi['info'] = {
    kind: 'http',
    version: '',
    contractVersion: CONTRACT_VERSION,
  }
  link: LinkState = 'offline'

  private readonly base: string
  private readonly wsUrl: string
  private readonly fetchFn: typeof fetch
  private readonly WS: typeof WebSocket
  private readonly listeners = new Set<(e: ApiEvent) => void>()
  private readonly linkListeners = new Set<(l: LinkState) => void>()
  private readonly authListeners = new Set<(message: string) => void>()

  private ws: WebSocket | null = null
  private lastSeq = 0
  private waiters: Waiter[] = []
  /** A snapshot received on reconnect, waiting for the UI to ask for it (`connect()`). */
  private pendingSnapshot: Snapshot | null = null
  private holding = false
  private held: Array<{ seq: number; event: ApiEvent }> = []
  private holdTimer: ReturnType<typeof setTimeout> | undefined
  private attempt = 0
  private firstConnectStarted = 0
  private everConnected = false
  private stopped = true
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private pingTimer: ReturnType<typeof setInterval> | undefined
  private lastHeard = 0

  constructor(opts: HttpApiOptions = {}) {
    this.base = opts.base ?? '/api/v1'
    this.fetchFn = opts.fetch ?? ((...a) => fetch(...a))
    this.WS = opts.WebSocket ?? WebSocket
    this.wsUrl =
      opts.wsUrl ??
      `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}${this.base}/ws`
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.wake)
      document.addEventListener('visibilitychange', this.onVisible)
    }
  }

  // ---- link ---------------------------------------------------------------------------------
  onLinkChange(listener: (link: LinkState) => void): () => void {
    this.linkListeners.add(listener)
    return () => this.linkListeners.delete(listener)
  }

  /** Called when this browser is (or becomes) signed out; the UI shows the sign-in screen. */
  onAuthRequired(listener: (message: string) => void): () => void {
    this.authListeners.add(listener)
    return () => this.authListeners.delete(listener)
  }

  private setLink(link: LinkState) {
    if (this.link === link) return
    this.link = link
    this.linkListeners.forEach((l) => l(link))
  }

  subscribe(listener: (event: ApiEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async connect(): Promise<Snapshot> {
    this.stopped = false
    if (this.pendingSnapshot) {
      const snap = this.pendingSnapshot
      this.pendingSnapshot = null
      this.releaseHeldSoon(this.lastSeqOfPending)
      return snap
    }
    if (this.ws && this.ws.readyState === this.WS.OPEN && this.link === 'online') {
      // Already live: load a fresh snapshot over REST, holding events until it is applied.
      this.holding = true
      try {
        const res = await this.raw('GET', '/snapshot')
        const seq = Number(res.headers.get('X-RoomOS-Seq') ?? '0')
        const snap = Snapshot.parse(await res.json())
        this.releaseHeldSoon(seq)
        return snap
      } catch (e) {
        this.releaseHeldSoon(0)
        throw e
      }
    }
    return new Promise<Snapshot>((resolve, reject) => {
      this.waiters.push({ resolve, reject })
      if (!this.ws) {
        this.firstConnectStarted ||= Date.now()
        this.open()
      }
    })
  }

  disconnect(): void {
    this.stopped = true
    clearTimeout(this.retryTimer)
    this.stopPing()
    const ws = this.ws
    this.ws = null
    ws?.close(1000, 'Client closed')
    this.setLink('offline')
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.wake)
      document.removeEventListener('visibilitychange', this.onVisible)
    }
  }

  // ---- WebSocket ----------------------------------------------------------------------------
  private lastSeqOfPending = 0

  private open() {
    clearTimeout(this.retryTimer)
    let ws: WebSocket
    try {
      ws = new this.WS(this.wsUrl)
    } catch {
      this.scheduleReconnect()
      return
    }
    this.ws = ws
    ws.onmessage = (m) => this.onMessage(ws, m.data)
    ws.onclose = (e) => this.onClose(ws, e.code, e.reason)
    ws.onerror = () => {
      // onclose follows and decides what to do.
    }
  }

  private onMessage(ws: WebSocket, data: unknown) {
    if (ws !== this.ws || typeof data !== 'string') return
    this.lastHeard = Date.now()
    let msg: WsMessage
    try {
      msg = JSON.parse(data) as WsMessage
    } catch {
      return
    }
    if ('type' in msg && msg.type === 'pong') return
    if ('type' in msg && msg.type === 'snapshot') {
      const parsed = Snapshot.safeParse(msg.snapshot)
      if (!parsed.success) {
        console.error('ROOM OS sent a snapshot that does not match the contract', parsed.error)
        this.failWaiters(apiError('rejected', 'ROOM OS sent data this screen cannot read.'))
        ws.close(1000, 'Contract mismatch')
        return
      }
      this.lastSeq = msg.seq
      this.attempt = 0
      this.everConnected = true
      this.firstConnectStarted = 0
      this.info.version = parsed.data.system.version
      this.startPing(ws)
      this.holding = true
      if (this.waiters.length) {
        const waiters = this.waiters
        this.waiters = []
        waiters.forEach((w) => w.resolve(parsed.data))
        this.releaseHeldSoon(msg.seq)
        this.setLink('online')
      } else {
        // A reconnect: hand the snapshot over when the UI asks for it (on `online`).
        this.pendingSnapshot = parsed.data
        this.lastSeqOfPending = msg.seq
        clearTimeout(this.holdTimer)
        this.holdTimer = setTimeout(() => this.releaseHeld(msg.seq), 3000)
        this.setLink('online')
      }
      return
    }
    if (!('seq' in msg) || typeof msg.seq !== 'number') return
    if (msg.seq !== this.lastSeq + 1) {
      // Missed events: reconnect for a fresh snapshot.
      ws.close(4000, 'Sequence gap')
      return
    }
    this.lastSeq = msg.seq
    const parsed = ApiEvent.safeParse(msg.event)
    if (!parsed.success) {
      console.error('ROOM OS sent an event that does not match the contract', parsed.error)
      return
    }
    if (this.holding) this.held.push({ seq: msg.seq, event: parsed.data })
    else this.deliver(parsed.data)
  }

  private onClose(ws: WebSocket, code: number, reason: string) {
    if (ws !== this.ws) return
    this.ws = null
    this.stopPing()
    this.pendingSnapshot = null
    this.releaseHeld(Number.MAX_SAFE_INTEGER) // drop held events: a fresh snapshot follows
    if (this.stopped) return
    if (code === CLOSE.unauthenticated || code === CLOSE.forbidden) {
      const err = apiError(
        code === CLOSE.unauthenticated ? 'unauthenticated' : 'forbidden',
        reason || (code === CLOSE.unauthenticated ? 'Sign in to ROOM OS.' : 'Not allowed.'),
      )
      this.setLink('offline')
      if (this.waiters.length) this.failWaiters(err)
      else if (code === CLOSE.unauthenticated) this.authListeners.forEach((l) => l(err.message))
      if (!this.waiters.length && code === CLOSE.forbidden)
        this.authListeners.forEach((l) => l(err.message))
      return
    }
    if (
      this.waiters.length &&
      !this.everConnected &&
      Date.now() - this.firstConnectStarted > FIRST_CONNECT_GIVE_UP_MS
    ) {
      this.firstConnectStarted = 0
      this.setLink('offline')
      this.failWaiters(apiError('offline', 'Cannot reach the ROOM OS service.'))
      return
    }
    this.scheduleReconnect()
  }

  private scheduleReconnect() {
    if (this.stopped) return
    this.setLink(this.attempt < BACKOFF_MS.length ? 'reconnecting' : 'offline')
    const delay = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)]!
    this.attempt += 1
    clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => this.open(), delay)
  }

  /** The network came back or the screen woke: try at once instead of waiting. */
  private readonly wake = () => {
    if (this.stopped || this.ws) return
    this.attempt = 0
    this.open()
  }

  private readonly onVisible = () => {
    if (document.visibilityState === 'visible') this.wake()
  }

  private startPing(ws: WebSocket) {
    this.stopPing()
    this.lastHeard = Date.now()
    this.pingTimer = setInterval(() => {
      if (ws !== this.ws) return
      if (Date.now() - this.lastHeard > SILENT_LIMIT_MS) {
        ws.close(4000, 'No response')
        return
      }
      try {
        ws.send(JSON.stringify({ type: 'ping' }))
      } catch {
        // the close handler reconnects
      }
    }, PING_EVERY_MS)
  }

  private stopPing() {
    clearInterval(this.pingTimer)
    this.pingTimer = undefined
  }

  private failWaiters(e: unknown) {
    const waiters = this.waiters
    this.waiters = []
    waiters.forEach((w) => w.reject(e))
  }

  private deliver(e: ApiEvent) {
    this.listeners.forEach((l) => l(e))
  }

  /** Delivers held events newer than `seq` after the snapshot has been applied. */
  private releaseHeldSoon(seq: number) {
    clearTimeout(this.holdTimer)
    this.holdTimer = setTimeout(() => this.releaseHeld(seq), 0)
  }

  private releaseHeld(seq: number) {
    clearTimeout(this.holdTimer)
    const held = this.held
    this.held = []
    this.holding = false
    for (const h of held) if (h.seq > seq) this.deliver(h.event)
  }

  // ---- REST ---------------------------------------------------------------------------------
  private async raw(method: string, path: string, body?: unknown): Promise<Response> {
    let res: Response
    try {
      res = await this.fetchFn(this.base + path, {
        method,
        credentials: 'same-origin',
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'TimeoutError')
        throw apiError('timeout', 'ROOM OS did not answer in time. The change may still happen.')
      throw apiError('offline', OFFLINE_MESSAGE)
    }
    if (res.ok) return res
    let err: ApiError
    try {
      const parsed = ApiErrorBody.safeParse(await res.json())
      err = parsed.success
        ? new ApiError(parsed.data)
        : apiError('rejected', `ROOM OS refused the request (HTTP ${res.status}).`)
    } catch {
      err = apiError('rejected', `ROOM OS refused the request (HTTP ${res.status}).`)
    }
    if (err.code === 'unauthenticated') this.authListeners.forEach((l) => l(err.message))
    throw err
  }

  /** A request from the UI: refused at once while the link is down (nothing is queued). */
  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (this.link !== 'online') throw apiError('offline', OFFLINE_MESSAGE)
    const res = await this.raw(method, path, body)
    if (res.status === 204 || res.status === 202) {
      const text = await res.text()
      return (text ? JSON.parse(text) : undefined) as T
    }
    return (await res.json()) as T
  }

  private static id(s: string): string {
    return encodeURIComponent(s)
  }

  // ---- access -------------------------------------------------------------------------------
  /** Makes this browser a trusted ROOM OS screen (owner PIN once; cookie kept by the browser). */
  async signIn(pin: string, kind: ClientKind = 'personal'): Promise<void> {
    const body: Schemas['SignInRequest'] = { pin, kind }
    await this.raw('POST', '/auth/session', body)
  }

  async signOut(): Promise<void> {
    await this.raw('DELETE', '/auth/session')
  }

  async authStatus(): Promise<Schemas['AuthStatus']> {
    return (await (await this.raw('GET', '/auth/status')).json()) as Schemas['AuthStatus']
  }

  /** Ends the owner unlock on the service (the UI locked, or the timer ran out). */
  async lockOwner(): Promise<void> {
    if (this.link !== 'online') return
    await this.raw('POST', '/auth/lock').catch(() => undefined)
  }

  // ---- RoomApi ------------------------------------------------------------------------------
  sendCommand(request: CommandRequest): Promise<CommandAck> {
    return this.call('POST', '/commands', request)
  }

  setAllLights(power: boolean, source: CommandSource): Promise<CommandAck[]> {
    const body: Schemas['AllLightsRequest'] = { power, source }
    return this.call('POST', '/commands/all', body)
  }

  correctState(deviceId: string, correction: StateCorrection): Promise<DeviceState> {
    return this.call('PUT', `/devices/${HttpApi.id(deviceId)}/state`, correction)
  }

  updateDevice(deviceId: string, update: DeviceUpdate): Promise<Device> {
    return this.call('PATCH', `/devices/${HttpApi.id(deviceId)}`, update)
  }

  saveGroup(group: Group): Promise<Group> {
    return this.call('PUT', `/groups/${HttpApi.id(group.id)}`, group)
  }

  async deleteGroup(groupId: string): Promise<void> {
    await this.call('DELETE', `/groups/${HttpApi.id(groupId)}`)
  }

  saveScene(scene: Scene): Promise<Scene> {
    return this.call('PUT', `/scenes/${HttpApi.id(scene.id)}`, scene)
  }

  async deleteScene(sceneId: string): Promise<void> {
    await this.call('DELETE', `/scenes/${HttpApi.id(sceneId)}`)
  }

  activateScene(sceneId: string, source: CommandSource): Promise<SceneActivation> {
    const body: Schemas['SourceRequest'] = { source }
    return this.call('POST', `/scenes/${HttpApi.id(sceneId)}/activate`, body)
  }

  saveRoutine(routine: Routine): Promise<Routine> {
    return this.call('PUT', `/routines/${HttpApi.id(routine.id)}`, routine)
  }

  async deleteRoutine(routineId: string): Promise<void> {
    await this.call('DELETE', `/routines/${HttpApi.id(routineId)}`)
  }

  runRoutine(routineId: string): Promise<RoutineRun> {
    return this.call('POST', `/routines/${HttpApi.id(routineId)}/run`)
  }

  listRoutineRuns(limit: number): Promise<RoutineRun[]> {
    return this.call('GET', `/routines/runs?limit=${Math.max(1, Math.min(200, limit))}`)
  }

  getClimateHistory(hours: number): Promise<ClimateReading[]> {
    return this.call('GET', `/climate/history?hours=${Math.max(1, Math.min(720, hours))}`)
  }

  saveRoom(room: RoomManifest): Promise<RoomManifest> {
    return this.call('PUT', '/room', room)
  }

  listRoomVersions(): Promise<RoomVersionInfo[]> {
    return this.call('GET', '/room/versions')
  }

  restoreRoomVersion(n: number): Promise<RoomManifest> {
    return this.call('POST', `/room/versions/${Math.trunc(n)}/restore`)
  }

  saveSettings(settings: Settings): Promise<Settings> {
    return this.call('PUT', '/settings', settings)
  }

  async verifyPin(pin: string): Promise<boolean> {
    const body: Schemas['PinRequest'] = { pin }
    const r = await this.call<Schemas['PinResult']>('POST', '/auth/pin', body)
    return r.ok
  }

  async changePin(currentPin: string, newPin: string): Promise<void> {
    const body: Schemas['ChangePinRequest'] = { currentPin, newPin }
    await this.call('PUT', '/auth/pin', body)
  }

  async completeSetup(data: SetupData): Promise<void> {
    await this.call('POST', '/setup', data)
  }

  setClock(isoTime: string, pin: string): Promise<SystemStatus> {
    const body: Schemas['ClockRequest'] = { pin, time: isoTime }
    return this.call('PUT', '/system/clock', body)
  }

  getLog(limit: number): Promise<LogEntry[]> {
    return this.call('GET', `/system/log?limit=${Math.max(1, Math.min(300, limit))}`)
  }

  checkForUpdates(): Promise<UpdateInfo> {
    return this.call('GET', '/system/update')
  }

  applyUpdate(pin: string): Promise<UpdateInfo> {
    return this.call('POST', '/system/update', { pin })
  }

  async restart(pin: string): Promise<void> {
    await this.call('POST', '/system/restart', { pin })
  }

  async shutdown(pin: string): Promise<void> {
    await this.call('POST', '/system/shutdown', { pin })
  }

  async exportConfig(): Promise<string> {
    const data = await this.call<unknown>('GET', '/config')
    return JSON.stringify(data, null, 2)
  }

  async importConfig(json: string, pin: string): Promise<void> {
    let config: unknown
    try {
      config = JSON.parse(json)
    } catch {
      throw apiError('invalid', 'That file is not a ROOM OS configuration (not JSON).')
    }
    if (typeof config !== 'object' || config === null || Array.isArray(config))
      throw apiError('invalid', 'That file is not a ROOM OS configuration.')
    await this.call('PUT', '/config', { pin, config })
  }

  async resetAll(pin: string): Promise<void> {
    await this.call('POST', '/system/reset', { pin })
  }
}

export function isHttpApi(api: RoomApi): api is HttpApi {
  return api.info.kind === 'http'
}
