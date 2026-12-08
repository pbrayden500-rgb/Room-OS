/**
 * Room store: the UI's copy of ROOM OS state, fed only by RoomApi snapshots and events.
 * Screens read from here and send intents through the RoomApi; they never change device
 * state locally. The renderer (room view) reads the same store, so replacing artwork or
 * the renderer never touches device logic.
 */
import { create } from 'zustand'
import {
  ApiError,
  type ApiEvent,
  type LinkState,
  type RoomApi,
  type Snapshot,
} from '../contracts/api'
import type { RoomManifest } from '../contracts/room'
import type {
  ClimateReading,
  CommandResult,
  Device,
  DeviceState,
  Group,
  Routine,
  Scene,
  Sensor,
  Settings,
  SystemStatus,
} from '../contracts/schemas'

/** `signin`: this browser is not signed in to the ROOM OS service (HTTP only). */
export type ConnStatus = 'idle' | 'connecting' | 'ready' | 'error' | 'signin'

export type ActivityEvent = Extract<
  ApiEvent,
  { type: 'command' | 'scene.activated' | 'routine.run' }
>

export interface ActivityItem {
  key: string
  at: string
  event: ActivityEvent
}

export interface RoomData {
  status: ConnStatus
  error: string | null
  /** The error code behind `status: 'error'` (`offline` retries by itself). */
  errorCode: string | null
  /** Link to the ROOM OS service. While it is down, everything shown is the last known state. */
  link: LinkState
  /** When the link last went down (ISO), for "last updated" text. */
  linkLostAt: string | null
  devices: Device[]
  states: Record<string, DeviceState>
  sensors: Sensor[]
  groups: Group[]
  scenes: Scene[]
  routines: Routine[]
  room: RoomManifest | null
  settings: Settings | null
  system: SystemStatus | null
  climate: ClimateReading | null
  /** The last non-null reading, kept while the sensor is offline. */
  lastClimate: ClimateReading | null
  /** Latest command result per device. */
  results: Record<string, CommandResult>
  /** Recent commands, scene activations and routine runs (newest first, max 40). */
  activity: ActivityItem[]
}

interface RoomStore extends RoomData {
  /** Subscribes, loads the snapshot and returns an unsubscribe function. */
  connect: (api: RoomApi) => Promise<() => void>
  /** Reloads the snapshot after the link returns. Resolves false if ROOM OS is unreachable. */
  resync: (api: RoomApi) => Promise<boolean>
  applySnapshot: (snapshot: Snapshot) => void
  /** Shows the start screen for a failed connection (error, or sign-in when signed out). */
  fail: (error: unknown) => void
  apply: (event: ApiEvent) => void
  reset: () => void
}

const EMPTY: RoomData = {
  status: 'idle',
  error: null,
  errorCode: null,
  link: 'online',
  linkLostAt: null,
  devices: [],
  states: {},
  sensors: [],
  groups: [],
  scenes: [],
  routines: [],
  room: null,
  settings: null,
  system: null,
  climate: null,
  lastClimate: null,
  results: {},
  activity: [],
}

const ACTIVITY_MAX = 40
let activitySeq = 0

function pushActivity(list: ActivityItem[], event: ActivityEvent, at: string): ActivityItem[] {
  activitySeq += 1
  return [{ key: `a${activitySeq}`, at, event }, ...list].slice(0, ACTIVITY_MAX)
}

export const useRoom = create<RoomStore>((set, get) => ({
  ...EMPTY,

  connect: async (api) => {
    set({ status: 'connecting', error: null, link: api.link })
    const unsubscribe = api.subscribe((e) => get().apply(e))
    const unlink = api.onLinkChange((link) => {
      set((s) => ({
        link,
        linkLostAt: link === 'online' ? null : (s.linkLostAt ?? new Date().toISOString()),
      }))
      // Events were missed while the link was down: reload everything.
      if (link === 'online') void get().resync(api)
    })
    // Signed out on the service (session revoked or expired): show the sign-in screen.
    const unauth = api.onAuthRequired?.((message) =>
      set({ status: 'signin', error: message, errorCode: 'unauthenticated' }),
    )
    try {
      get().applySnapshot(await api.connect())
    } catch (e) {
      get().fail(e)
    }
    return () => {
      unsubscribe()
      unlink()
      unauth?.()
    }
  },

  resync: async (api) => {
    try {
      get().applySnapshot(await api.connect())
      return true
    } catch (e) {
      // Only the start screens change; a running UI keeps its last known state.
      if (get().status !== 'ready' || (e instanceof ApiError && e.code === 'unauthenticated'))
        get().fail(e)
      return false
    }
  },

  fail: (e) => {
    const code = e instanceof ApiError ? e.code : null
    set({
      status: code === 'unauthenticated' ? 'signin' : 'error',
      error: e instanceof Error ? e.message : 'Could not reach ROOM OS.',
      errorCode: code,
    })
  },

  applySnapshot: (s) =>
    set({
      status: 'ready',
      error: null,
      errorCode: null,
      devices: s.devices,
      states: Object.fromEntries(s.states.map((st) => [st.deviceId, st])),
      sensors: s.sensors,
      groups: s.groups,
      scenes: s.scenes,
      routines: s.routines,
      room: s.room,
      settings: s.settings,
      system: s.system,
      climate: s.climate,
      lastClimate: s.climate ?? get().lastClimate,
    }),

  apply: (e) => {
    switch (e.type) {
      case 'state':
        set((s) => ({ states: { ...s.states, [e.state.deviceId]: e.state } }))
        return
      case 'command':
        set((s) => ({
          results: { ...s.results, [e.result.deviceId]: e.result },
          activity:
            e.result.status === 'superseded'
              ? s.activity
              : pushActivity(s.activity, e, e.result.at),
        }))
        return
      case 'scene.activated':
        set((s) => ({ activity: pushActivity(s.activity, e, e.activation.at) }))
        return
      case 'routine.run':
        set((s) => ({ activity: pushActivity(s.activity, e, e.run.at) }))
        return
      case 'devices':
        set({ devices: e.devices })
        return
      case 'sensors':
        set({ sensors: e.sensors })
        return
      case 'groups':
        set({ groups: e.groups })
        return
      case 'scenes':
        set({ scenes: e.scenes })
        return
      case 'routines':
        set({ routines: e.routines })
        return
      case 'room':
        set({ room: e.room })
        return
      case 'settings':
        set({ settings: e.settings })
        return
      case 'system':
        set({ system: e.system })
        return
      case 'climate':
        set((st) => ({ climate: e.reading, lastClimate: e.reading ?? st.lastClimate }))
        return
      case 'log':
        return
    }
  },

  reset: () => set(EMPTY),
}))

export function useDevice(id: string): Device | undefined {
  return useRoom((s) => s.devices.find((d) => d.id === id))
}

export function useDeviceState(id: string): DeviceState | undefined {
  return useRoom((s) => s.states[id])
}
