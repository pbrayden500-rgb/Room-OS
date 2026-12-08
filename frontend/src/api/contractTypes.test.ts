/**
 * The backend's OpenAPI contract (generated `openapi.d.ts`) and the frontend's Zod schemas must
 * describe the same objects. These checks run at compile time (`tsc -b`): a field added,
 * removed, renamed or retyped on either side fails the type check.
 */
import { describe, expect, it } from 'vitest'
import type { ApiEvent, Snapshot } from '../contracts/api'
import type { RoomManifest } from '../contracts/room'
import type * as Z from '../contracts/schemas'
import type { components } from './openapi'

type S = components['schemas']

/** True only when A and B are mutually assignable. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

/** Compiles only when its argument type is exactly `true`. */
function same<T extends true>(): T {
  return true as T
}

const checks = {
  Device: same<Same<S['Device'], Z.Device>>(),
  DeviceState: same<Same<S['DeviceState'], Z.DeviceState>>(),
  StatePatch: same<Same<S['StatePatch'], Z.StatePatch>>(),
  CommandRequest: same<Same<S['CommandRequest'], Z.CommandRequest>>(),
  CommandAck: same<Same<S['CommandAck'], Z.CommandAck>>(),
  CommandResult: same<Same<S['CommandResult'], Z.CommandResult>>(),
  StateCorrection: same<Same<S['StateCorrection'], Z.StateCorrection>>(),
  DeviceUpdate: same<Same<S['DeviceUpdate'], Z.DeviceUpdate>>(),
  Sensor: same<Same<S['Sensor'], Z.Sensor>>(),
  Hub: same<Same<S['Hub'], Z.Hub>>(),
  Group: same<Same<S['Group'], Z.Group>>(),
  Scene: same<Same<S['Scene'], Z.Scene>>(),
  SceneActivation: same<Same<S['SceneActivation'], Z.SceneActivation>>(),
  Routine: same<Same<S['Routine'], Z.Routine>>(),
  RoutineRun: same<Same<S['RoutineRun'], Z.RoutineRun>>(),
  Settings: same<Same<S['Settings'], Z.Settings>>(),
  SystemStatus: same<Same<S['SystemStatus'], Z.SystemStatus>>(),
  ClimateReading: same<Same<S['ClimateReading'], Z.ClimateReading>>(),
  LogEntry: same<Same<S['LogEntry'], Z.LogEntry>>(),
  UpdateInfo: same<Same<S['UpdateInfo'], Z.UpdateInfo>>(),
  SetupData: same<Same<S['SetupData'], Z.SetupData>>(),
  ApiErrorBody: same<Same<S['ApiErrorBody'], Z.ApiErrorBody>>(),
  RoomManifest: same<Same<S['RoomManifest'], RoomManifest>>(),
  Snapshot: same<Same<S['Snapshot'], Snapshot>>(),
  ApiEvent: same<Same<S['ApiEvent'], ApiEvent>>(),
}

describe('contract types', () => {
  it('match between the backend OpenAPI document and the Zod schemas', () => {
    expect(Object.values(checks).every(Boolean)).toBe(true)
  })
})
