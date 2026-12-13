/**
 * Home's light order: the inventory order, except that the poster lights run left to right as
 * they hang on the wall (the lighting package's poster group, e.g. L09, L08, L07), so the
 * list, the poster group and the poster view read the same way.
 */
import type { Device } from '../contracts/schemas'
import type { RoomManifest } from '../contracts/room'
import { resolveAsset } from '../room/assets'
import { zoneDevices } from '../room/lit/LitRoomPanel'
import { useLightingPackage } from '../room/lit/usePackage'
import { useRoom } from '../state/room'

export function orderLights(devices: Device[], leftToRight: string[]): Device[] {
  const wall = leftToRight.filter((id) => devices.some((d) => d.id === id))
  if (wall.length < 2) return devices
  const first = devices.findIndex((d) => wall.includes(d.id))
  const rest = devices.filter((d) => !wall.includes(d.id))
  const ordered = wall.map((id) => devices.find((d) => d.id === id)!)
  const before = devices.slice(0, first).filter((d) => !wall.includes(d.id)).length
  return [...rest.slice(0, before), ...ordered, ...rest.slice(before)]
}

/** Device ids of the poster wall, left to right; [] without a lighting package. */
export function usePosterOrder(): string[] {
  const room: RoomManifest | null = useRoom((s) => s.room)
  const base = room?.lighting ? resolveAsset(room.lighting.package) : null
  const load = useLightingPackage(base)
  if (!room || load?.status !== 'ready') return []
  const map = zoneDevices(room)
  return load.pkg.poster_group.order_left_to_right
    .map((z) => map[z])
    .filter((id): id is string => Boolean(id))
}
