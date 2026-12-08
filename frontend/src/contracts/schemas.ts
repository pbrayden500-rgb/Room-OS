/**
 * ROOM OS shared data schemas — the API contract (version 0.3.0, Phase 5).
 *
 * These Zod schemas define every object that crosses the RoomApi boundary. The simulator
 * and the HTTP client validate against them. The FastAPI backend mirrors them as Pydantic
 * models, and its OpenAPI document (docs/api/openapi.json) is the source of truth
 * (CLAUDE.md §7): `src/api/openapi.d.ts` is generated from it, and a type-level test keeps
 * the two in step. JSON Schema exports of these Zod schemas live in docs/api/.
 * Rules: every object is strict (unknown keys rejected) and every number is bounded.
 */
import { z } from 'zod'

export const CONTRACT_VERSION = '0.3.0'

// ---- Primitives -------------------------------------------------------------
export const DeviceId = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/)
export const EntityId = z.string().regex(/^[A-Za-z0-9_.:-]{1,64}$/)
export const IsoTime = z.iso.datetime({ offset: true })
export const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const Percent = z.int().min(0).max(100)
export const Kelvin = z.int().min(1500).max(9000)
export const Name = z.string().trim().min(1).max(40)
export const Rgb = z.strictObject({
  r: z.int().min(0).max(255),
  g: z.int().min(0).max(255),
  b: z.int().min(0).max(255),
})

export const Transport = z.enum(['ir', 'ble', 'rf', 'wifi', 'wired'])
/** `none`: one-way (IR, RF). `readback`: the adapter can read the device's state back. */
export const StateFeedback = z.enum(['none', 'readback'])
export const Confidence = z.enum(['confirmed', 'assumed', 'unknown'])
export const CommandSource = z.enum([
  'panel',
  'phone',
  'tablet',
  'desktop',
  'scene',
  'routine',
  'master',
  'system',
])
export const StateSource = z.enum([
  ...CommandSource.options,
  'initial',
  'restart',
  'readback',
  'correction',
])
export const ProfileStatus = z.enum(['provisional', 'verified'])
export const ErrorCode = z.enum([
  'offline',
  'hub_offline',
  'timeout',
  'rejected',
  'unsupported',
  'invalid',
  'state_unknown',
  'not_found',
  'forbidden',
  'conflict',
  /** Not signed in (HTTP 401): this browser needs the owner PIN once. */
  'unauthenticated',
  /** Too many requests or PIN attempts (HTTP 429); try again shortly. */
  'rate_limited',
])

export const ApiErrorBody = z.strictObject({
  code: ErrorCode,
  message: z.string().max(240),
})

// ---- Devices ------------------------------------------------------------------
export const NamedColor = z.strictObject({ name: z.string().min(1).max(24), rgb: Rgb })
export const Effect = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,32}$/),
  name: z.string().min(1).max(32),
  animated: z.boolean(),
})

export const Capabilities = z.strictObject({
  power: z.strictObject({ mode: z.enum(['discrete', 'toggle']) }),
  brightness: z
    .strictObject({
      mode: z.enum(['continuous', 'stepped']),
      min: Percent,
      max: Percent,
      steps: z.int().min(2).max(100).optional(),
    })
    .optional(),
  color: z
    .strictObject({
      mode: z.enum(['rgb', 'presets']),
      presets: z.array(NamedColor).max(32).optional(),
    })
    .optional(),
  colorTemp: z
    .strictObject({
      mode: z.enum(['continuous', 'presets']),
      minK: Kelvin,
      maxK: Kelvin,
      presets: z.array(Kelvin).max(8).optional(),
    })
    .optional(),
  effects: z.strictObject({ list: z.array(Effect).min(1).max(64) }).optional(),
})

export const Device = z.strictObject({
  id: DeviceId,
  /** Editable, location-based display name, e.g. "Desk ceiling". */
  name: Name,
  location: z.string().max(40),
  kind: z.literal('light'),
  /** The controller this logical device drives, e.g. "Govee H617A", "Infrared device A". */
  controller: z.string().min(1).max(60),
  model: z.string().max(80),
  transport: Transport,
  hubId: z.string().max(40).nullable(),
  feedback: StateFeedback,
  capabilities: Capabilities,
  profileStatus: ProfileStatus,
  aliases: z.array(z.string().min(1).max(40)).max(8),
  groupIds: z.array(EntityId).max(16),
  simulated: z.boolean(),
  notes: z.string().max(280),
})

export const DeviceUpdate = z.strictObject({
  name: Name.optional(),
  location: z.string().max(40).optional(),
  aliases: z.array(z.string().min(1).max(40)).max(8).optional(),
})

export const Sensor = z.strictObject({
  id: DeviceId,
  name: Name,
  model: z.string().max(80),
  hubId: z.string().max(40).nullable(),
  metrics: z.array(z.enum(['temperature', 'humidity'])).min(1),
  online: z.boolean(),
  simulated: z.boolean(),
})

export const LightMode = z.enum(['white', 'color', 'effect'])

/** A requested change. Setting brightness, colour, white or an effect implies power on. */
export const StatePatch = z
  .strictObject({
    power: z.boolean().optional(),
    brightness: Percent.optional(),
    color: Rgb.optional(),
    colorTemp: Kelvin.optional(),
    effect: z.string().max(32).nullable().optional(),
  })
  .refine((p) => Object.keys(p).length > 0, { message: 'A patch must change something' })

export const PendingCommand = z.strictObject({
  commandId: EntityId,
  requested: StatePatch,
  stage: z.enum(['queued', 'sending', 'verifying']),
  since: IsoTime,
})

/**
 * What ROOM OS believes about a light. `confidence` says how it knows:
 * confirmed (read back from the device), assumed (sent, one-way or not read back),
 * unknown (no information, e.g. after a restart). `power: null` means unknown.
 */
export const DeviceState = z.strictObject({
  deviceId: DeviceId,
  online: z.boolean(),
  power: z.boolean().nullable(),
  brightness: Percent.nullable(),
  mode: LightMode.nullable(),
  color: Rgb.nullable(),
  colorTemp: Kelvin.nullable(),
  effect: z.string().max(32).nullable(),
  confidence: Confidence,
  source: StateSource,
  updatedAt: IsoTime,
  pending: PendingCommand.nullable(),
  lastError: z
    .strictObject({ code: ErrorCode, message: z.string().max(240), at: IsoTime })
    .nullable(),
})

// ---- Commands -----------------------------------------------------------------
export const CommandRequest = z.strictObject({
  deviceId: DeviceId,
  patch: StatePatch,
  source: CommandSource,
})

export const CommandAck = z.strictObject({
  commandId: EntityId,
  deviceId: DeviceId,
  status: z.literal('pending'),
})

export const CommandStatus = z.enum(['confirmed', 'assumed', 'failed', 'superseded'])

export const CommandResult = z.strictObject({
  commandId: EntityId,
  deviceId: DeviceId,
  source: CommandSource,
  status: CommandStatus,
  error: ApiErrorBody.nullable(),
  /** e.g. "Snapped to the nearest remote colour", "Read-back failed". */
  note: z.string().max(240).nullable(),
  latencyMs: z.int().min(0).max(120_000),
  at: IsoTime,
})

/** "Set state" for one-way devices: corrects what ROOM OS believes without sending anything. */
export const StateCorrection = z.strictObject({
  power: z.boolean(),
  brightness: Percent.optional(),
  color: Rgb.optional(),
  colorTemp: Kelvin.optional(),
})

// ---- Groups and scenes ----------------------------------------------------------
export const IconName = z.string().regex(/^[a-z0-9-]{1,32}$/)

export const Group = z.strictObject({
  id: EntityId,
  name: Name,
  icon: IconName,
  deviceIds: z.array(DeviceId).min(1).max(32),
})

export const SceneAction = z.strictObject({ deviceId: DeviceId, patch: StatePatch })

export const Scene = z.strictObject({
  id: EntityId,
  name: Name,
  icon: IconName,
  builtIn: z.boolean(),
  favorite: z.boolean(),
  actions: z.array(SceneAction).min(1).max(32),
  updatedAt: IsoTime,
  lastUsedAt: IsoTime.nullable(),
})

export const SceneActivation = z.strictObject({
  sceneId: EntityId,
  at: IsoTime,
  source: CommandSource,
  results: z.array(
    z.strictObject({
      deviceId: DeviceId,
      commandId: EntityId.nullable(),
      outcome: z.enum(['sent', 'skipped', 'failed']),
      reason: z.string().max(240).nullable(),
    }),
  ),
})

// ---- Routines -------------------------------------------------------------------
export const Weekday = z.int().min(0).max(6) // 0 = Sunday
export const Days = z.array(Weekday).min(1).max(7)

export const Trigger = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('time'), time: HHMM, days: Days }),
  z.strictObject({
    type: z.literal('sun'),
    event: z.enum(['sunrise', 'sunset']),
    offsetMin: z.int().min(-180).max(180),
    days: Days,
  }),
  z.strictObject({
    type: z.literal('sensor'),
    metric: z.enum(['temperature', 'humidity']),
    op: z.enum(['above', 'below']),
    value: z.number().min(-20).max(100),
  }),
  z.strictObject({ type: z.literal('manual') }),
])

export const Condition = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('timeWindow'), from: HHMM, to: HHMM }),
  z.strictObject({ type: z.literal('anyLightOn'), value: z.boolean() }),
  z.strictObject({
    type: z.literal('temperature'),
    op: z.enum(['above', 'below']),
    value: z.number().min(-20).max(60),
  }),
])

export const RoutineAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('scene'), sceneId: EntityId }),
  z.strictObject({ type: z.literal('device'), deviceId: DeviceId, patch: StatePatch }),
  z.strictObject({ type: z.literal('allOff') }),
  z.strictObject({ type: z.literal('allOn') }),
])

export const Routine = z.strictObject({
  id: EntityId,
  name: Name,
  enabled: z.boolean(),
  trigger: Trigger,
  conditions: z.array(Condition).max(8),
  actions: z.array(RoutineAction).min(1).max(20),
  options: z.strictObject({
    /** Runs missed by at most this many minutes still run once (clock jumps, restarts). */
    catchUpMin: z.int().min(0).max(60),
    skipNext: z.boolean(),
    pausedUntil: IsoTime.nullable(),
  }),
  createdAt: IsoTime,
  updatedAt: IsoTime,
})

export const RoutineRun = z.strictObject({
  id: EntityId,
  routineId: EntityId,
  routineName: Name,
  at: IsoTime,
  scheduledFor: IsoTime.nullable(),
  status: z.enum(['ran', 'skipped', 'missed', 'held', 'failed']),
  trigger: z.enum(['schedule', 'sensor', 'manual', 'catch-up']),
  reason: z.string().max(240).nullable(),
})

// ---- Settings and system ---------------------------------------------------------
export const DisplaySettings = z.strictObject({
  brightness: z.int().min(5).max(100),
  /** Seconds of inactivity before the panel sleeps; 0 = never. */
  sleepAfterWallSec: z.int().min(0).max(3600),
  sleepAfterBatterySec: z.int().min(0).max(600),
  dimBeforeSleep: z.boolean(),
  dimLevel: z.int().min(5).max(60),
  ambientClock: z.boolean(),
  ambientMinutes: z.int().min(0).max(60),
  nightDim: z.strictObject({
    enabled: z.boolean(),
    from: HHMM,
    to: HHMM,
    level: z.int().min(5).max(100),
  }),
})

export const Settings = z.strictObject({
  homeName: Name,
  display: DisplaySettings,
  units: z.strictObject({
    temperature: z.enum(['C', 'F']),
    clock: z.enum(['12h', '24h']),
  }),
  /** Ask for the owner PIN on the panel before editing and settings. */
  pinOnPanel: z.boolean(),
  sun: z.strictObject({
    sunrise: HHMM,
    sunset: HHMM,
    source: z.enum(['simulated', 'location']),
  }),
})

export const Hub = z.strictObject({
  id: z.string().max(40),
  name: z.string().max(60),
  transport: Transport,
  online: z.boolean(),
  simulated: z.boolean(),
  note: z.string().max(200),
})

export const SystemStatus = z.strictObject({
  mode: z.enum(['simulation', 'hardware']),
  version: z.string().max(40),
  contractVersion: z.string().max(20),
  clock: z.strictObject({
    trusted: z.boolean(),
    /** `host`: the development computer's clock (trusted for development only). */
    source: z.enum(['ntp', 'rtc', 'manual', 'host', 'none']),
    /** Manual-time offset from the service's own clock, in ms (0 unless set by hand). */
    offsetMs: z.int(),
  }),
  power: z.strictObject({
    provider: z.enum(['wall', 'simulated_battery']),
    source: z.enum(['wall', 'battery']),
    batteryPercent: z.int().min(0).max(100).nullable(),
    charging: z.boolean(),
    minutesRemaining: z.int().min(0).nullable(),
  }),
  hubs: z.array(Hub),
  setupComplete: z.boolean(),
  pinSet: z.boolean(),
  routinesHeld: z.boolean(),
  startedAt: IsoTime,
})

export const ClimateReading = z.strictObject({
  sensorId: DeviceId,
  at: IsoTime,
  temperatureC: z.number().min(-20).max(60),
  humidity: z.number().min(0).max(100),
  simulated: z.boolean(),
})

export const LogEntry = z.strictObject({
  id: EntityId,
  at: IsoTime,
  level: z.enum(['info', 'warn', 'error']),
  category: z.enum(['command', 'scene', 'routine', 'system', 'drift', 'device', 'security']),
  message: z.string().max(240),
  deviceId: DeviceId.nullable(),
})

export const UpdateInfo = z.strictObject({
  current: z.string().max(40),
  available: z.string().max(40).nullable(),
  notes: z.string().max(500),
  simulated: z.boolean(),
})

export const SetupData = z.strictObject({
  homeName: Name,
  ownerName: z.string().trim().max(40),
  pin: z.string().regex(/^\d{4,8}$/),
  temperatureUnit: z.enum(['C', 'F']),
  clock: z.enum(['12h', '24h']),
  sleepAfterWallSec: z.int().min(0).max(3600),
  ambientClock: z.boolean(),
})

// ---- Inferred types ---------------------------------------------------------------
export type Rgb = z.infer<typeof Rgb>
export type Transport = z.infer<typeof Transport>
export type Confidence = z.infer<typeof Confidence>
export type CommandSource = z.infer<typeof CommandSource>
export type StateSource = z.infer<typeof StateSource>
export type ErrorCode = z.infer<typeof ErrorCode>
export type ApiErrorBody = z.infer<typeof ApiErrorBody>
export type NamedColor = z.infer<typeof NamedColor>
export type Effect = z.infer<typeof Effect>
export type Capabilities = z.infer<typeof Capabilities>
export type Device = z.infer<typeof Device>
export type DeviceUpdate = z.infer<typeof DeviceUpdate>
export type Sensor = z.infer<typeof Sensor>
export type LightMode = z.infer<typeof LightMode>
export type StatePatch = z.infer<typeof StatePatch>
export type DeviceState = z.infer<typeof DeviceState>
export type CommandRequest = z.infer<typeof CommandRequest>
export type CommandAck = z.infer<typeof CommandAck>
export type CommandStatus = z.infer<typeof CommandStatus>
export type CommandResult = z.infer<typeof CommandResult>
export type StateCorrection = z.infer<typeof StateCorrection>
export type Group = z.infer<typeof Group>
export type SceneAction = z.infer<typeof SceneAction>
export type Scene = z.infer<typeof Scene>
export type SceneActivation = z.infer<typeof SceneActivation>
export type Trigger = z.infer<typeof Trigger>
export type Condition = z.infer<typeof Condition>
export type RoutineAction = z.infer<typeof RoutineAction>
export type Routine = z.infer<typeof Routine>
export type RoutineRun = z.infer<typeof RoutineRun>
export type DisplaySettings = z.infer<typeof DisplaySettings>
export type Settings = z.infer<typeof Settings>
export type Hub = z.infer<typeof Hub>
export type SystemStatus = z.infer<typeof SystemStatus>
export type ClimateReading = z.infer<typeof ClimateReading>
export type LogEntry = z.infer<typeof LogEntry>
export type UpdateInfo = z.infer<typeof UpdateInfo>
export type SetupData = z.infer<typeof SetupData>
