/**
 * Hotspots over the room image (ROOM_VISUALIZATION_PLAN.md §6, INTERACTION_SPECIFICATION).
 *
 * - A small visible marker inside a large invisible touch target (60 px on the panel).
 * - Modes: always (all markers), selected (only the selected marker), hidden (none). The
 *   touch targets stay active in every mode, and keyboard focus always shows the marker.
 * - Tap selects/opens a light. Long-press (550 ms, cancelled by movement) toggles it.
 * - Hotspots closer than one touch target merge into a cluster with a picker.
 * - Hotspots cropped out of view are pinned to the nearest edge.
 * The image is never the only way to reach a light: RoomList offers the same controls.
 */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Viewpoint } from '../contracts/room'
import { rgbCss } from '../lib/color'
import { useLongPress } from '../lib/useLongPress'
import type { HotspotMode } from '../state/prefs'
import { toScreen, type Fit } from './fit'
import { clusterHotspots, pinInside, type PlacedHotspot } from './hotspots'
import { describeLook, type DeviceLook } from './lightModel'

export interface HotspotLayerProps {
  viewpoint: Viewpoint
  fit: Fit
  looks: Record<string, DeviceLook>
  names: Record<string, string>
  selectedId: string | null
  mode: HotspotMode
  targetSize: number
  onOpen: (deviceId: string) => void
  /** Long-press action; omitted when long-press toggling is turned off. */
  onToggle?: (deviceId: string) => void
}

export function placeHotspots(
  viewpoint: Viewpoint,
  fit: Fit,
  known: (deviceId: string) => boolean,
  targetSize: number,
): PlacedHotspot[] {
  const spots = viewpoint.hotspots
    .filter((h) => known(h.deviceId))
    .map((h) => ({ id: h.id, deviceId: h.deviceId, ...toScreen(fit, h.x, h.y) }))
  return clusterHotspots(spots, targetSize).map((p) =>
    pinInside(p, fit.containerW, fit.containerH, targetSize / 2),
  )
}

function Marker({ look }: { look: DeviceLook | undefined }) {
  const status = look?.status ?? 'unknown'
  const style = { '--hs-color': look ? rgbCss(look.color) : undefined } as CSSProperties
  return (
    <span
      className={`hotspot__dot hotspot__dot--${status}${look?.confidence === 'assumed' ? ' is-assumed' : ''}${look?.pending ? ' is-pending' : ''}`}
      style={style}
    >
      {status === 'unknown' ? '?' : null}
    </span>
  )
}

function SingleHotspot(props: {
  placed: PlacedHotspot
  look: DeviceLook | undefined
  name: string
  selected: boolean
  size: number
  hintId: string
  onOpen: (id: string) => void
  onToggle?: (id: string) => void
}) {
  const { placed, look, name, selected, size, hintId, onOpen, onToggle } = props
  const deviceId = placed.members[0]!.deviceId
  const { pressing, handlers } = useLongPress({
    onTap: () => onOpen(deviceId),
    onLongPress: onToggle ? () => onToggle(deviceId) : undefined,
  })
  const label = look ? describeLook(name, look) : name
  return (
    <button
      type="button"
      className={`hotspot${selected ? ' is-selected' : ''}${placed.pinned ? ' is-pinned' : ''}${pressing ? ' is-pressing' : ''}`}
      style={{ left: placed.x, top: placed.y, width: size, height: size }}
      aria-label={label}
      aria-describedby={onToggle ? hintId : undefined}
      aria-current={selected ? 'true' : undefined}
      data-device={deviceId}
      {...handlers}
    >
      <Marker look={look} />
      {pressing ? (
        <svg className="hotspot__ring" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="17" />
        </svg>
      ) : null}
      {selected ? <span className="hotspot__label">{name}</span> : null}
    </button>
  )
}

function ClusterHotspot(props: {
  placed: PlacedHotspot
  looks: Record<string, DeviceLook>
  names: Record<string, string>
  selectedId: string | null
  size: number
  open: boolean
  setOpen: (open: boolean) => void
  onOpen: (id: string) => void
}) {
  const { placed, looks, names, selectedId, size, open, setOpen, onOpen } = props
  const ids = placed.members.map((m) => m.deviceId)
  const containsSelected = selectedId !== null && ids.includes(selectedId)
  const onCount = ids.filter((id) => looks[id]?.status === 'on').length
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector('button')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])
  return (
    <>
      <button
        type="button"
        className={`hotspot hotspot--cluster${containsSelected ? ' is-selected' : ''}${placed.pinned ? ' is-pinned' : ''}`}
        style={{ left: placed.x, top: placed.y, width: size, height: size }}
        aria-label={`${ids.length} lights here: ${ids.map((id) => names[id] ?? id).join(', ')}. ${onCount} on.`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
      >
        <span className="hotspot__dot hotspot__dot--cluster">{ids.length}</span>
      </button>
      {open ? (
        <div
          ref={panelRef}
          className="hotspot-picker"
          role="group"
          aria-label="Choose a light"
          style={{ left: placed.x, top: placed.y + size / 2 }}
        >
          {ids.map((id) => {
            const look = looks[id]
            return (
              <button
                key={id}
                type="button"
                className="hotspot-picker__item"
                onClick={() => {
                  setOpen(false)
                  onOpen(id)
                }}
              >
                <Marker look={look} />
                <span className="hotspot-picker__name">{names[id] ?? id}</span>
                <span className="hotspot-picker__state">{look?.text ?? 'Unknown'}</span>
              </button>
            )
          })}
        </div>
      ) : null}
    </>
  )
}

export function HotspotLayer(p: HotspotLayerProps) {
  const [openCluster, setOpenCluster] = useState<string | null>(null)
  const hintId = useId()
  const placed = useMemo(
    () => placeHotspots(p.viewpoint, p.fit, (id) => id in p.names, p.targetSize),
    [p.viewpoint, p.fit, p.names, p.targetSize],
  )
  const openKey = placed.some((h) => h.key === openCluster) ? openCluster : null
  return (
    <div
      className="hotspots"
      data-hotspots={p.mode}
      onPointerDown={(e) => {
        if (openKey && e.target === e.currentTarget) setOpenCluster(null)
      }}
    >
      {placed.map((h) =>
        h.members.length === 1 ? (
          <SingleHotspot
            key={h.key}
            placed={h}
            look={p.looks[h.members[0]!.deviceId]}
            name={p.names[h.members[0]!.deviceId] ?? h.members[0]!.deviceId}
            selected={p.selectedId === h.members[0]!.deviceId}
            size={p.targetSize}
            hintId={hintId}
            onOpen={p.onOpen}
            onToggle={p.onToggle}
          />
        ) : (
          <ClusterHotspot
            key={h.key}
            placed={h}
            looks={p.looks}
            names={p.names}
            selectedId={p.selectedId}
            size={p.targetSize}
            open={openKey === h.key}
            setOpen={(o) => setOpenCluster(o ? h.key : null)}
            onOpen={p.onOpen}
          />
        ),
      )}
      <span id={hintId} hidden>
        Press and hold to switch on or off.
      </span>
    </div>
  )
}
