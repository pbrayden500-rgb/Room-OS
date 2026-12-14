/**
 * Connects the WebGL room (LitRoom) to ROOM OS state: the room manifest maps each zone
 * (element L01…L09) to a device, and every contribution, marker and tag is derived from that
 * device's state in the one store fed by RoomApi (simulator or service). Phone, routine and
 * scene changes therefore show up here like any other state change.
 */
import { useEffect, useMemo } from 'react'
import type { RoomManifest } from '../../contracts/room'
import type { DeviceState } from '../../contracts/schemas'
import { prefersReducedMotion } from '../../lib/env'
import { usePrefs } from '../../state/prefs'
import { useRoom } from '../../state/room'
import { resolveAsset } from '../assets'
import { describeLook } from '../lightModel'
import { useLooks } from '../RoomView'
import { zoneLightFromLook, type ZoneLight } from './gains'
import { LitRoom, type LitRenderStatus, type ZoneMark } from './LitRoom'
import { ZONE_IDS, type ViewId, type ZoneId } from './package'
import { useLightingPackage } from './usePackage'

/** Zone → device id from the manifest's elements (unmapped zones are absent). */
export function zoneDevices(room: RoomManifest): Partial<Record<ZoneId, string>> {
  const out: Partial<Record<ZoneId, string>> = {}
  for (const e of room.elements)
    if ((ZONE_IDS as readonly string[]).includes(e.id)) out[e.id as ZoneId] = e.deviceId
  return out
}

export function asViewId(id: string): ViewId {
  return id === 'poster_wall' ? 'poster_wall' : 'main_iso'
}

/** Last render status, for Settings → Room diagnostics. */
export let lastLitStatus: LitRenderStatus | null = null

export function LitRoomPanel({
  room,
  viewId,
  selectedId,
  onOpen,
  onError,
  onViewChange,
  previewStates,
  targetSize,
  displayOnly = false,
}: {
  room: RoomManifest
  viewId: string
  selectedId: string | null
  onOpen: (deviceId: string) => void
  onError: (what: string) => void
  onViewChange: (id: ViewId) => void
  previewStates?: Record<string, DeviceState>
  targetSize: number
  displayOnly?: boolean
}) {
  const base = room.lighting ? resolveAsset(room.lighting.package) : null
  const load = useLightingPackage(base)
  const looks = useLooks(false, previewStates)
  const devices = useRoom((s) => s.devices)
  const quality = usePrefs((s) => s.roomQuality)
  const ceilingGuide = usePrefs((s) => s.ceilingGuide)
  const motion = usePrefs((s) => s.motion)
  const reducedMotion =
    motion === 'reduced' || motion === 'off' || (motion === 'system' && prefersReducedMotion())

  useEffect(() => {
    if (load && load.status !== 'ready') {
      console.warn(`[room] lighting package ${load.status}:`, load.errors.join('; '))
      onError(load.status === 'missing' ? 'missing' : 'invalid')
    }
  }, [load, onError])

  const map = useMemo(() => zoneDevices(room), [room])
  const names = useMemo(
    () => Object.fromEntries(room.elements.map((e) => [e.id, e.name])),
    [room.elements],
  )
  const known = useMemo(() => new Set(devices.map((d) => d.id)), [devices])

  const { lights, marks } = useMemo(() => {
    const lights = {} as Record<ZoneId, ZoneLight>
    const marks = {} as Record<ZoneId, ZoneMark>
    for (const z of ZONE_IDS) {
      const id = map[z]
      const look = id ? looks[id] : undefined
      lights[z] = zoneLightFromLook(look)
      const name = names[z] ?? z
      marks[z] = {
        name,
        status: look?.status ?? 'unknown',
        color: look?.color ?? { r: 255, g: 200, b: 150 },
        brightness: look?.brightness == null ? 1 : look.brightness / 100,
        text: look ? describeLook('', look).replace(/^, /, '') : 'not connected to a light',
        mapped: Boolean(id && known.has(id)),
      }
    }
    return { lights, marks }
  }, [map, looks, names, known])

  const selected = useMemo(
    () => new Set(ZONE_IDS.filter((z) => selectedId !== null && map[z] === selectedId)),
    [map, selectedId],
  )

  if (!load || load.status !== 'ready') return null
  return (
    <LitRoom
      pkg={load.pkg}
      base={load.base}
      view={asViewId(viewId)}
      lights={lights}
      marks={marks}
      selected={selected}
      onSelect={(z) => {
        const id = map[z]
        if (id) onOpen(id)
      }}
      onOpenView={onViewChange}
      ceilingGuide={ceilingGuide}
      targetSize={targetSize}
      displayOnly={displayOnly}
      animate={quality !== 'static' && !reducedMotion}
      onStatus={(s) => {
        lastLitStatus = s
      }}
    />
  )
}
