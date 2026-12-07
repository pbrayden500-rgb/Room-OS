/**
 * Room renderer interface (ROOM_VISUALIZATION_PLAN.md §4).
 *
 * A renderer draws the artwork and the light overlays for one viewpoint inside a stage
 * box of `fit.stageW × fit.stageH` CSS pixels. It never handles input and never reads
 * device state directly: it receives a DeviceLook per device. Controls, hotspots and the
 * list view stay the same whichever renderer is used, including a future 3D renderer
 * (docs/ROOM_ARTWORK_INTEGRATION.md §8).
 */
import type { LightElement, Overlay, Viewpoint } from '../../contracts/room'
import type { Fit } from '../fit'
import type { DeviceLook } from '../lightModel'

export type Variant = 'night' | 'day'

export interface RoomRenderProps {
  viewpoint: Viewpoint
  elements: LightElement[]
  variant: Variant
  looks: Record<string, DeviceLook>
  fit: Fit
  /** Called when the artwork cannot be loaded; the room view falls back to the list. */
  onError: (what: string) => void
}

export type RendererId = 'css' | 'canvas'

/** One light element ready to draw: its overlays, colour and strength. */
export interface ElementPaint {
  elementId: string
  overlays: Overlay[]
  color: string
  /** 0…1 before overlay weights. */
  intensity: number
}

export function elementPaints(
  p: Pick<RoomRenderProps, 'viewpoint' | 'elements' | 'looks'>,
): ElementPaint[] {
  const deviceOf = new Map(p.elements.map((e) => [e.id, e.deviceId]))
  return p.viewpoint.layers.flatMap((layer) => {
    const deviceId = deviceOf.get(layer.elementId)
    const look = deviceId ? p.looks[deviceId] : undefined
    if (!look) return []
    const { r, g, b } = look.color
    return [
      {
        elementId: layer.elementId,
        overlays: layer.overlays,
        color: `rgb(${r}, ${g}, ${b})`,
        intensity: look.intensity,
      },
    ]
  })
}
