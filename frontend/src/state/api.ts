/**
 * Chooses the RoomApi implementation by build mode:
 * - `backend` (npm run dev:backend) and `pi` (npm run build:pi): HttpApi, the real service.
 * - everything else (dev, tests, the default build and the private preview): the simulator.
 */
import { HttpApi } from '../api/HttpApi'
import type { RoomApi } from '../contracts/api'
import { placeholderRoomFlag, seedFlag, USES_BACKEND } from '../lib/env'
import { SimApi, isSimApi } from '../sim/SimApi'
import { withSimLink } from '../sim/simLink'

let current: RoomApi | null = null

export function createDefaultApi(): RoomApi {
  if (USES_BACKEND) return new HttpApi()
  const api = new SimApi({
    seed: seedFlag() ?? undefined,
    room: placeholderRoomFlag() ? 'placeholder' : 'bedroom',
  })
  return withSimLink(api)
}

export function getApi(): RoomApi {
  current ??= createDefaultApi()
  return current
}

/** The simulator, when the current API is simulated (Diagnostics → Simulator). */
export function getSim(): SimApi | null {
  const api = getApi()
  return isSimApi(api) ? api : null
}

/** Tests and resets: replace the API instance. */
export function setApi(api: RoomApi | null): void {
  current?.disconnect()
  current = api
}
