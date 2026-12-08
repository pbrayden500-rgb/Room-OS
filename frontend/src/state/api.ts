/**
 * Chooses the RoomApi implementation. Phase 4 always uses the in-browser simulator;
 * Phase 5 adds an HttpApi (REST + WebSocket) selected here, and nothing else changes.
 */
import type { RoomApi } from '../contracts/api'
import { seedFlag, skipSetupFlag } from '../lib/env'
import { SimApi, isSimApi } from '../sim/SimApi'
import { withSimLink } from '../sim/simLink'

let current: RoomApi | null = null

export function createDefaultApi(): RoomApi {
  const api = new SimApi({ seed: seedFlag() ?? undefined })
  if (skipSetupFlag()) api.sim.completeDemoSetup()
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
