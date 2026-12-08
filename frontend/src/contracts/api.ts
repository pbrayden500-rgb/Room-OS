/**
 * RoomApi — the only way the UI talks to ROOM OS.
 *
 * `SimApi` (in-browser simulator: development, tests and the private preview) and `HttpApi`
 * (REST + WebSocket to the FastAPI backend, src/api/HttpApi.ts) implement the same
 * interface, so screens do not change.
 * REST/WebSocket mapping: docs/API_CONTRACT.md.
 */
import { z } from 'zod'
import { RoomManifest } from './room'
import {
  ClimateReading,
  CommandResult,
  CONTRACT_VERSION,
  Device,
  DeviceState,
  Group,
  LogEntry,
  Routine,
  RoutineRun,
  Scene,
  SceneActivation,
  Sensor,
  Settings,
  SystemStatus,
  type ApiErrorBody,
  type CommandAck,
  type CommandRequest,
  type CommandSource,
  type DeviceUpdate,
  type ErrorCode,
  type SetupData,
  type StateCorrection,
  type UpdateInfo,
} from './schemas'

export const Snapshot = z.strictObject({
  contractVersion: z.string(),
  devices: z.array(Device),
  states: z.array(DeviceState),
  sensors: z.array(Sensor),
  groups: z.array(Group),
  scenes: z.array(Scene),
  routines: z.array(Routine),
  room: RoomManifest,
  settings: Settings,
  system: SystemStatus,
  climate: ClimateReading.nullable(),
})
export type Snapshot = z.infer<typeof Snapshot>

/** Server → client events (Phase 5: WebSocket messages with the same shapes). */
export const ApiEvent = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('state'), state: DeviceState }),
  z.strictObject({ type: z.literal('command'), result: CommandResult }),
  z.strictObject({ type: z.literal('devices'), devices: z.array(Device) }),
  z.strictObject({ type: z.literal('sensors'), sensors: z.array(Sensor) }),
  z.strictObject({ type: z.literal('groups'), groups: z.array(Group) }),
  z.strictObject({ type: z.literal('scenes'), scenes: z.array(Scene) }),
  z.strictObject({ type: z.literal('scene.activated'), activation: SceneActivation }),
  z.strictObject({ type: z.literal('routines'), routines: z.array(Routine) }),
  z.strictObject({ type: z.literal('routine.run'), run: RoutineRun }),
  z.strictObject({ type: z.literal('room'), room: RoomManifest }),
  z.strictObject({ type: z.literal('settings'), settings: Settings }),
  z.strictObject({ type: z.literal('system'), system: SystemStatus }),
  z.strictObject({ type: z.literal('climate'), reading: ClimateReading.nullable() }),
  z.strictObject({ type: z.literal('log'), entry: LogEntry }),
])
export type ApiEvent = z.infer<typeof ApiEvent>

export class ApiError extends Error {
  readonly code: ErrorCode
  constructor(body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.code = body.code
  }
}

export interface RoomVersionInfo {
  n: number
  savedAt: string
  by: string
}

/**
 * The link between this screen and the ROOM OS service. `reconnecting` is for the Phase 5
 * WebSocket client while it retries; the simulator only drops and restores the link.
 */
export type LinkState = 'online' | 'reconnecting' | 'offline'

export interface RoomApi {
  readonly info: { kind: 'simulated' | 'http'; version: string; contractVersion: string }

  /** Current link state. While it is not `online`, calls fail with code `offline`. */
  readonly link: LinkState
  /** Called on every link change. After `online` returns, load a fresh snapshot. */
  onLinkChange(listener: (link: LinkState) => void): () => void

  /** Loads everything the UI needs and starts event delivery. */
  connect(): Promise<Snapshot>
  subscribe(listener: (event: ApiEvent) => void): () => void
  disconnect(): void

  // Devices
  sendCommand(request: CommandRequest): Promise<CommandAck>
  setAllLights(power: boolean, source: CommandSource): Promise<CommandAck[]>
  correctState(deviceId: string, correction: StateCorrection): Promise<DeviceState>
  updateDevice(deviceId: string, update: DeviceUpdate): Promise<Device>

  // Groups
  saveGroup(group: Group): Promise<Group>
  deleteGroup(groupId: string): Promise<void>

  // Scenes
  saveScene(scene: Scene): Promise<Scene>
  deleteScene(sceneId: string): Promise<void>
  activateScene(sceneId: string, source: CommandSource): Promise<SceneActivation>

  // Routines
  saveRoutine(routine: Routine): Promise<Routine>
  deleteRoutine(routineId: string): Promise<void>
  runRoutine(routineId: string): Promise<RoutineRun>
  listRoutineRuns(limit: number): Promise<RoutineRun[]>

  // Climate
  /** `hours` is clamped to 1–720 (30 days). Oldest first. */
  getClimateHistory(hours: number): Promise<ClimateReading[]>

  // Room
  saveRoom(room: RoomManifest): Promise<RoomManifest>
  listRoomVersions(): Promise<RoomVersionInfo[]>
  restoreRoomVersion(n: number): Promise<RoomManifest>

  // Settings, system, access
  saveSettings(settings: Settings): Promise<Settings>
  verifyPin(pin: string): Promise<boolean>
  changePin(currentPin: string, newPin: string): Promise<void>
  completeSetup(data: SetupData): Promise<void>
  setClock(isoTime: string, pin: string): Promise<SystemStatus>
  getLog(limit: number): Promise<LogEntry[]>
  checkForUpdates(): Promise<UpdateInfo>
  applyUpdate(pin: string): Promise<UpdateInfo>
  restart(pin: string): Promise<void>
  shutdown(pin: string): Promise<void>
  exportConfig(): Promise<string>
  importConfig(json: string, pin: string): Promise<void>
  resetAll(pin: string): Promise<void>

  // Access to the real service (HTTP only; the simulator has no sessions)
  /** Makes this browser a trusted ROOM OS screen with the owner PIN (a session cookie). */
  signIn?(pin: string): Promise<void>
  /** Ends the owner unlock on the service when the screen locks. */
  lockOwner?(): Promise<void>
  /** Called when this browser is signed out (or was never signed in). */
  onAuthRequired?(listener: (message: string) => void): () => void
}

export { CONTRACT_VERSION }
