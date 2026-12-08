/**
 * The simulator (used by `npm run dev`, the unit tests and the private preview) and the backend's
 * simulated inventory (`config/inventory/simulated-bedroom.json`) describe the same provisional
 * bedroom. This test keeps them from drifting apart: a change to one must be made to the other.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_ROUTINES, DEFAULT_SCENES, INITIAL_TRUTH, UNKNOWN_AT_START } from './defaults'
import { DEVICES, GROUPS, HUBS, SENSORS } from './profiles'

interface InventoryDevice {
  id: string
  name: string
  location: string
  controller: string
  model: string
  transport: string
  hubId: string
  feedback: string
  profile: string
  profileStatus: string
  aliases: string[]
  adapter: string
  notes?: string
  simulation?: { initial: unknown; unknownAtStart?: boolean }
}

interface Inventory {
  hubs: { id: string; name: string; transport: string; adapter: string; note?: string }[]
  profiles: Record<string, unknown>
  devices: InventoryDevice[]
  sensors: { id: string; name: string; model: string; hubId: string; metrics: string[] }[]
  defaults: { groups: unknown[]; scenes: unknown[]; routines: unknown[] }
}

// Vitest runs from the frontend folder.
const file = resolve(process.cwd(), '../config/inventory/simulated-bedroom.json')
const inventory = JSON.parse(readFileSync(file, 'utf8')) as Inventory

describe('simulator and backend inventory parity', () => {
  it('has the same hubs', () => {
    expect(
      inventory.hubs.map(({ id, name, transport, note }) => ({ id, name, transport, note })),
    ).toEqual(HUBS.map(({ id, name, transport, note }) => ({ id, name, transport, note })))
  })

  it('has the same devices, in the same order, with the same capabilities', () => {
    expect(inventory.devices.map((d) => d.id)).toEqual(DEVICES.map((d) => d.id))
    for (const sim of DEVICES) {
      const inv = inventory.devices.find((d) => d.id === sim.id)!
      expect(inv.adapter, sim.id).toBe('simulated')
      expect(
        {
          name: inv.name,
          location: inv.location,
          controller: inv.controller,
          model: inv.model,
          transport: inv.transport,
          hubId: inv.hubId,
          feedback: inv.feedback,
          profileStatus: inv.profileStatus,
          aliases: inv.aliases,
          notes: inv.notes,
          capabilities: inventory.profiles[inv.profile],
        },
        sim.id,
      ).toEqual({
        name: sim.name,
        location: sim.location,
        controller: sim.controller,
        model: sim.model,
        transport: sim.transport,
        hubId: sim.hubId,
        feedback: sim.feedback,
        profileStatus: sim.profileStatus,
        aliases: sim.aliases,
        notes: sim.notes,
        capabilities: sim.capabilities,
      })
    }
  })

  it('starts each simulated light from the same values', () => {
    for (const d of inventory.devices) {
      expect(d.simulation?.initial, d.id).toEqual(INITIAL_TRUTH[d.id])
      expect(Boolean(d.simulation?.unknownAtStart), d.id).toBe(UNKNOWN_AT_START.has(d.id))
    }
  })

  it('has the same sensors', () => {
    expect(
      inventory.sensors.map(({ id, name, model, hubId, metrics }) => ({
        id,
        name,
        model,
        hubId,
        metrics,
      })),
    ).toEqual(
      SENSORS.map(({ id, name, model, hubId, metrics }) => ({ id, name, model, hubId, metrics })),
    )
  })

  it('has the same default groups, scenes and routines', () => {
    expect(inventory.defaults.groups).toEqual(GROUPS)
    expect(inventory.defaults.scenes).toEqual(DEFAULT_SCENES)
    expect(inventory.defaults.routines).toEqual(DEFAULT_ROUTINES)
  })
})
