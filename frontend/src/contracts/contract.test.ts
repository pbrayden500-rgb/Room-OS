/**
 * Contract tests: every default and simulated object matches the published schemas,
 * and the JSON Schema files in docs/api/ are up to date.
 * Regenerate them with `npm run schemas` after an intentional contract change.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { DEFAULT_ROUTINES, DEFAULT_SCENES, DEFAULT_SETTINGS } from '../sim/defaults'
import { DEVICES, GROUPS, HUBS, SENSORS } from '../sim/profiles'
import { placeholderManifest } from '../room/placeholderManifest'
import { ApiEvent, Snapshot } from './api'
import { AssistantAction, AssistantReply, AssistantRequest } from './assistant'
import { RoomManifest } from './room'
import * as S from './schemas'

const EXPORTED = {
  Snapshot,
  ApiEvent,
  ApiErrorBody: S.ApiErrorBody,
  Device: S.Device,
  DeviceUpdate: S.DeviceUpdate,
  DeviceState: S.DeviceState,
  Sensor: S.Sensor,
  Hub: S.Hub,
  StatePatch: S.StatePatch,
  CommandRequest: S.CommandRequest,
  CommandAck: S.CommandAck,
  CommandResult: S.CommandResult,
  StateCorrection: S.StateCorrection,
  Group: S.Group,
  Scene: S.Scene,
  SceneActivation: S.SceneActivation,
  Routine: S.Routine,
  RoutineRun: S.RoutineRun,
  Settings: S.Settings,
  SystemStatus: S.SystemStatus,
  ClimateReading: S.ClimateReading,
  LogEntry: S.LogEntry,
  UpdateInfo: S.UpdateInfo,
  SetupData: S.SetupData,
  RoomManifest,
  AssistantRequest,
  AssistantAction,
  AssistantReply,
} as const

const OUT_DIR = path.resolve(process.cwd(), '../docs/api')

function generate(): Record<string, string> {
  const registry = z.registry<{ id: string }>()
  for (const [id, schema] of Object.entries(EXPORTED)) registry.add(schema, { id })
  const { schemas } = z.toJSONSchema(registry, { uri: (id) => `./${id}.schema.json` })
  const files: Record<string, string> = {}
  for (const [id, json] of Object.entries(schemas)) {
    // Refinements are not representable; StatePatch's "must change something" becomes minProperties.
    const extra = id === 'StatePatch' ? { minProperties: 1 } : {}
    const doc = {
      ...json,
      ...extra,
      title: id,
      $comment: `ROOM OS contract ${S.CONTRACT_VERSION}. Generated from frontend/src/contracts; do not edit.`,
    }
    files[`${id}.schema.json`] = `${JSON.stringify(doc, null, 2)}\n`
  }
  return files
}

describe('contract', () => {
  it('uses a semantic version', () => {
    expect(S.CONTRACT_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it('validates every default object', () => {
    for (const d of DEVICES) S.Device.parse(d)
    for (const s of SENSORS) S.Sensor.parse(s)
    for (const h of HUBS) S.Hub.parse(h)
    for (const g of GROUPS) S.Group.parse(g)
    for (const s of DEFAULT_SCENES) S.Scene.parse(s)
    for (const r of DEFAULT_ROUTINES) S.Routine.parse(r)
    S.Settings.parse(DEFAULT_SETTINGS)
    RoomManifest.parse(placeholderManifest())
  })

  it('keeps defaults consistent with the registry', () => {
    const ids = new Set(DEVICES.map((d) => d.id))
    expect(ids.size).toBe(DEVICES.length)
    for (const g of GROUPS) for (const id of g.deviceIds) expect(ids).toContain(id)
    for (const s of DEFAULT_SCENES) for (const a of s.actions) expect(ids).toContain(a.deviceId)
    const sceneIds = new Set(DEFAULT_SCENES.map((s) => s.id))
    for (const r of DEFAULT_ROUTINES)
      for (const a of r.actions) if (a.type === 'scene') expect(sceneIds).toContain(a.sceneId)
    expect(DEVICES.every((d) => d.simulated && d.profileStatus === 'provisional')).toBe(true)
  })

  it('rejects unknown keys and out-of-range values', () => {
    expect(S.StatePatch.safeParse({ power: true, extra: 1 }).success).toBe(false)
    expect(S.StatePatch.safeParse({}).success).toBe(false)
    expect(S.StatePatch.safeParse({ brightness: 101 }).success).toBe(false)
    expect(S.StatePatch.safeParse({ colorTemp: 20_000 }).success).toBe(false)
    expect(
      S.CommandRequest.safeParse({ deviceId: '../etc', patch: { power: true }, source: 'panel' })
        .success,
    ).toBe(false)
    expect(RoomManifest.safeParse({ ...placeholderManifest(), viewpoints: [] }).success).toBe(false)
  })

  it('accepts only local artwork paths', () => {
    const vp = placeholderManifest().viewpoints[0]!
    const withSrc = (s: string) => ({
      ...placeholderManifest(),
      viewpoints: [
        {
          ...vp,
          artwork: { ...vp.artwork, variants: { night: { src: s, width: 10, height: 10 } } },
        },
      ],
    })
    expect(RoomManifest.safeParse(withSrc('room/private/night.webp')).success).toBe(true)
    expect(RoomManifest.safeParse(withSrc('local:abc123')).success).toBe(true)
    for (const bad of [
      'https://example.com/a.png',
      'data:image/png;base64,AAAA',
      '../secret.png',
      '/etc/passwd',
    ])
      expect(RoomManifest.safeParse(withSrc(bad)).success).toBe(false)
  })

  it('assistant actions are a closed list (no shell, no free-form commands)', () => {
    const types = AssistantAction.options.map((o) => o.shape.type.value).sort()
    expect(types).toEqual(
      [
        'activateScene',
        'allLights',
        'draftRoutine',
        'queryClimate',
        'queryLights',
        'setDevice',
        'setRoomBrightness',
      ].sort(),
    )
    expect(AssistantAction.safeParse({ type: 'shell', command: 'ls' }).success).toBe(false)
  })

  it('event union covers every event type', () => {
    expect(ApiEvent.options.map((o) => o.shape.type.value).sort()).toEqual(
      [
        'climate',
        'command',
        'devices',
        'groups',
        'log',
        'room',
        'routine.run',
        'routines',
        'scene.activated',
        'scenes',
        'sensors',
        'settings',
        'state',
        'system',
      ].sort(),
    )
  })

  it('JSON Schema files in docs/api are up to date', () => {
    const files = generate()
    if (process.env.UPDATE_SCHEMAS === '1') {
      fs.mkdirSync(OUT_DIR, { recursive: true })
      for (const f of fs.readdirSync(OUT_DIR))
        if (f.endsWith('.schema.json')) fs.unlinkSync(path.join(OUT_DIR, f))
      for (const [name, text] of Object.entries(files))
        fs.writeFileSync(path.join(OUT_DIR, name), text)
    }
    for (const [name, text] of Object.entries(files)) {
      const file = path.join(OUT_DIR, name)
      expect(fs.existsSync(file), `${name} missing: run npm run schemas`).toBe(true)
      expect(fs.readFileSync(file, 'utf8'), `${name} is stale: run npm run schemas`).toBe(text)
    }
  })
})
