/**
 * The bedroom room manifest for the simulator: nine zones (L01–L09) mapped one-to-one to the
 * simulated lights, the two B13 views, and a lighting package. The service uses
 * config/room/bedroom.json instead (the private package).
 *
 * Package: the synthetic test package by default (tests and the hosted preview). For a local
 * review of the owner's private artwork in simulation, start the dev or preview server with
 * VITE_ROOM_PACKAGE=room-private/b13 (never in the artifact build; vite.config.ts refuses it).
 */
import { RoomManifest } from '../contracts/room'
import data from './bedroom-room.json'

const PACKAGE = (import.meta.env.VITE_ROOM_PACKAGE as string | undefined)?.trim() || null

export function bedroomManifest(): RoomManifest {
  const m = RoomManifest.parse(structuredClone(data))
  if (PACKAGE && m.lighting && PACKAGE !== m.lighting.package) {
    m.lighting = {
      ...m.lighting,
      package: PACKAGE,
      synthetic: !PACKAGE.startsWith('room-private/'),
    }
    for (const v of m.viewpoints) v.artwork.variants.night.src = `${PACKAGE}/${v.id}/static.png`
    return RoomManifest.parse(m)
  }
  return m
}
