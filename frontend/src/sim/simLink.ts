/**
 * Simulated network link between this screen and the ROOM OS service.
 *
 * The simulator plays both the service and the room, so its own routines keep running
 * whatever the link does. This wrapper is the client side of the link: while the
 * simulator reports the link down (Diagnostics → Simulator controls), every call made
 * by the UI fails with `offline`, exactly as the Phase 5 HTTP client will when the Pi
 * cannot be reached. Calls the simulator makes internally are not affected.
 */
import { ApiError, type RoomApi } from '../contracts/api'
import type { SimApi } from './SimApi'

/** RoomApi requests that travel over the link (everything except local listeners). */
const REQUESTS = new Set<string>([
  'connect',
  'sendCommand',
  'setAllLights',
  'correctState',
  'updateDevice',
  'saveGroup',
  'deleteGroup',
  'saveScene',
  'deleteScene',
  'activateScene',
  'saveRoutine',
  'deleteRoutine',
  'runRoutine',
  'listRoutineRuns',
  'getClimateHistory',
  'saveRoom',
  'listRoomVersions',
  'restoreRoomVersion',
  'saveSettings',
  'verifyPin',
  'changePin',
  'completeSetup',
  'setClock',
  'getLog',
  'checkForUpdates',
  'applyUpdate',
  'restart',
  'shutdown',
  'exportConfig',
  'importConfig',
  'resetAll',
  'assistant',
] satisfies (keyof RoomApi)[])

/** How long a failed request takes before it reports `offline` (a short connect timeout). */
export const OFFLINE_FAIL_MS = 400

export const OFFLINE_MESSAGE = 'Not connected to ROOM OS, so nothing was sent.'

export function withSimLink(api: SimApi): SimApi {
  return new Proxy(api, {
    get(target, prop) {
      const value: unknown = Reflect.get(target, prop, target)
      if (typeof value !== 'function') return value
      const fn = value as (...args: unknown[]) => unknown
      if (typeof prop === 'string' && REQUESTS.has(prop))
        return async (...args: unknown[]) => {
          if (target.link !== 'online') {
            await new Promise((r) => setTimeout(r, OFFLINE_FAIL_MS))
            throw new ApiError({ code: 'offline', message: OFFLINE_MESSAGE })
          }
          return fn.apply(target, args)
        }
      return fn.bind(target)
    },
  })
}
