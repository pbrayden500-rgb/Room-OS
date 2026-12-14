/**
 * The room view: artwork, light overlays and hotspots, or the list of lights
 * (ROOM_VISUALIZATION_PLAN.md). Renderer-independent: it computes one DeviceLook per
 * device and the fit, then hands them to the chosen renderer and the hotspot layer.
 */
import { Image as ImageIcon, List, RotateCcw } from 'lucide-react'
import { useCallback, useMemo, useState, type CSSProperties } from 'react'
import { useLayout } from '../app/LayoutContext'
import { Tag } from '../components/Badges'
import type { RoomManifest, Viewpoint } from '../contracts/room'
import type { DeviceState } from '../contracts/schemas'
import { useElementSize } from '../lib/useElementSize'
import { useNow } from '../lib/useNow'
import { togglePower, useCommandSource } from '../state/actions'
import { usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { chooseFitMode, computeFit } from './fit'
import { HotspotLayer } from './HotspotLayer'
import { LitRoomPanel } from './lit/LitRoomPanel'
import { deviceLook, isDaytime, type DeviceLook } from './lightModel'
import { RENDERERS, pickRenderer } from './renderers'
import type { Variant } from './renderers/types'
import { RoomList } from './RoomList'

export function activeViewpoint(room: RoomManifest, preferred: string | null): Viewpoint {
  return (
    room.viewpoints.find((v) => v.id === preferred) ??
    room.viewpoints.find((v) => v.id === room.defaultViewpointId) ??
    room.viewpoints[0]!
  )
}

/** Touch target of a hotspot per layout mode (RESPONSIVE_LAYOUTS.md §2–4). */
export function hotspotTarget(mode: string): number {
  return mode === 'panel' ? 60 : mode === 'tablet' ? 48 : 44
}

/** Whether the day artwork and day light strength apply now. */
export function useVariant(viewpoint: Viewpoint | null): Variant {
  const dayNight = usePrefs((s) => s.dayNight)
  const sun = useRoom((s) => s.settings?.sun)
  const offset = useRoom((s) => s.system?.clock.offsetMs ?? 0)
  const now = useNow(60_000, offset)
  if (!viewpoint?.artwork.variants.day) return 'night'
  if (dayNight !== 'auto') return dayNight
  return sun && isDaytime(now.getTime(), sun) ? 'day' : 'night'
}

export function useLooks(
  daylight: boolean,
  override?: Record<string, DeviceState>,
): Record<string, DeviceLook> {
  const devices = useRoom((s) => s.devices)
  const live = useRoom((s) => s.states)
  const states = override ?? live
  return useMemo(
    () => Object.fromEntries(devices.map((d) => [d.id, deviceLook(d, states[d.id], { daylight })])),
    [devices, states, daylight],
  )
}

export function RoomView({
  selectedId,
  onOpen,
  className = '',
  label = 'Room view',
  previewStates,
  displayOnly = false,
}: {
  selectedId: string | null
  onOpen: (deviceId: string) => void
  className?: string
  label?: string
  /**
   * Shows these states instead of the room's (the scene editor's preview). Nothing is
   * sent: long-press toggling and the list view are off in preview.
   */
  previewStates?: Record<string, DeviceState>
  /**
   * A picture only (Home): nothing in the room can be tapped, and there is no list toggle,
   * because the lights are controlled from the list beside it.
   */
  displayOnly?: boolean
}) {
  const room = useRoom((s) => s.room)
  const devices = useRoom((s) => s.devices)
  const prefs = usePrefs()
  const { mode } = useLayout()
  const source = useCommandSource()
  const [sizeRef, size] = useElementSize<HTMLDivElement>()
  const [failed, setFailed] = useState<string | null>(null)
  const viewpoint = room ? activeViewpoint(room, prefs.viewpointId) : null
  const variant = useVariant(viewpoint)
  const looks = useLooks(variant === 'day', previewStates)
  const preview = previewStates !== undefined
  const names = useMemo(() => Object.fromEntries(devices.map((d) => [d.id, d.name])), [devices])
  const onError = useCallback((what: string) => {
    console.warn('[room] artwork failed to load:', what)
    setFailed(what)
  }, [])
  const onToggle = useCallback(
    (id: string) => {
      void togglePower(id, source)
    },
    [source],
  )

  if (!room || !viewpoint) return null
  const art = viewpoint.artwork
  const showList = (!preview && !displayOnly && prefs.roomView === 'list') || failed !== null
  const fit = computeFit({
    containerW: size.width,
    containerH: size.height,
    artW: art.aspect.w,
    artH: art.aspect.h,
    focal: art.focal,
    mode: chooseFitMode(size.width, size.height),
  })
  const clip = {
    x0: Math.max(0, fit.offX),
    y0: Math.max(0, fit.offY),
    x1: Math.min(fit.containerW, fit.offX + fit.stageW),
    y1: Math.min(fit.containerH, fit.offY + fit.stageH),
  }
  const clipW = clip.x1 - clip.x0
  const clipH = clip.y1 - clip.y0
  const fade = Math.round(art.edgeFade * Math.min(clipW, clipH))
  const Renderer = RENDERERS[pickRenderer(prefs.roomQuality)]
  const placeholder = room.placeholder || art.kind === 'placeholder'
  const lit = Boolean(room.lighting) && !showList

  return (
    <section
      className={`room-view ${className}`}
      aria-label={label}
      data-view={showList ? 'list' : 'room'}
    >
      {showList ? (
        <div className="room-view__list scroll">
          {failed !== null ? (
            <div className="room-view__failed" role="status">
              <span>
                {failed === 'missing'
                  ? 'The room artwork is not installed on this device. Showing the list instead.'
                  : 'The room image could not be loaded. Showing the list instead.'}
              </span>
              <button
                type="button"
                className="btn btn--sm btn--outline"
                onClick={() => setFailed(null)}
              >
                <RotateCcw aria-hidden="true" />
                Try again
              </button>
            </div>
          ) : null}
          <RoomList
            selectedId={selectedId}
            onOpen={onOpen}
            daylight={variant === 'day'}
            title="Lights in this room"
          />
        </div>
      ) : room.lighting ? (
        <div className="room-view__canvas room-view__canvas--lit">
          <LitRoomPanel
            room={room}
            viewId={viewpoint.id}
            selectedId={selectedId}
            onOpen={onOpen}
            onError={onError}
            onViewChange={(id) => prefs.set({ viewpointId: id })}
            previewStates={previewStates}
            targetSize={hotspotTarget(mode)}
            displayOnly={displayOnly}
          />
        </div>
      ) : (
        <div className="room-view__canvas" ref={sizeRef}>
          {size.width > 0 && size.height > 0 ? (
            <>
              <div
                className="room-view__clip"
                style={
                  {
                    left: clip.x0,
                    top: clip.y0,
                    width: clipW,
                    height: clipH,
                    '--fade': `${fade}px`,
                  } as CSSProperties
                }
              >
                <div
                  className="room-view__stage"
                  style={{
                    left: fit.offX - clip.x0,
                    top: fit.offY - clip.y0,
                    width: fit.stageW,
                    height: fit.stageH,
                  }}
                >
                  <Renderer
                    viewpoint={viewpoint}
                    elements={room.elements}
                    variant={variant}
                    looks={looks}
                    fit={fit}
                    onError={onError}
                  />
                </div>
              </div>
              {displayOnly ? null : (
                <HotspotLayer
                  viewpoint={viewpoint}
                  fit={fit}
                  looks={looks}
                  names={names}
                  selectedId={selectedId}
                  mode={prefs.hotspotMode}
                  targetSize={hotspotTarget(mode)}
                  onOpen={onOpen}
                  onToggle={prefs.longPressToggle && !preview ? onToggle : undefined}
                />
              )}
            </>
          ) : null}
        </div>
      )}
      <div
        className="room-view__toolbar"
        style={
          showList || lit || clipW <= 0
            ? undefined
            : {
                left: clip.x0,
                width: clipW,
                top: clip.y1,
                bottom: 'auto',
                transform: 'translateY(-100%)',
              }
        }
      >
        {lit && room.lighting?.synthetic ? (
          <Tag dashed title="Synthetic test artwork, not the real room.">
            Synthetic art
          </Tag>
        ) : null}
        {placeholder && !showList && !lit ? (
          <Tag dashed title="Generic placeholder artwork, not the real room and not to scale.">
            Placeholder art
          </Tag>
        ) : null}
        {preview && !showList ? (
          <Tag tone="accent" title="Shows the scene being edited. Nothing is sent to the lights.">
            Preview
          </Tag>
        ) : null}
        <span className="room-view__spacer" />
        {room.viewpoints.length > 1 && !showList ? (
          <div className="segmented segmented--glass" role="group" aria-label="Viewpoint">
            {room.viewpoints.map((v) => (
              <button
                key={v.id}
                type="button"
                className="segmented__item"
                aria-pressed={v.id === viewpoint.id}
                onClick={() => prefs.set({ viewpointId: v.id })}
              >
                {v.name}
              </button>
            ))}
          </div>
        ) : null}
        {preview || (displayOnly && failed === null) ? null : (
          <button
            type="button"
            className="btn btn--icon btn--glass"
            aria-label={showList ? 'Show room image' : 'Show list of lights'}
            disabled={failed !== null}
            onClick={() => prefs.set({ roomView: showList ? 'room' : 'list' })}
          >
            {showList ? <ImageIcon aria-hidden="true" /> : <List aria-hidden="true" />}
          </button>
        )}
      </div>
    </section>
  )
}
