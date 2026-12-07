import type { ComponentType } from 'react'
import type { RoomQuality } from '../../state/prefs'
import { CanvasRoomRenderer } from './CanvasRoomRenderer'
import { CssRoomRenderer } from './CssRoomRenderer'
import type { RendererId, RoomRenderProps } from './types'

export const RENDERERS: Record<RendererId, ComponentType<RoomRenderProps>> = {
  css: CssRoomRenderer,
  canvas: CanvasRoomRenderer,
}

/**
 * auto and live use the CSS compositor (smooth light transitions). static draws one
 * canvas per change for weak GPUs. A future 3D renderer would be added here as an
 * optional third choice, never as the default (ROOM_ARTWORK_INTEGRATION.md §8).
 */
export function pickRenderer(quality: RoomQuality): RendererId {
  return quality === 'static' ? 'canvas' : 'css'
}

export type { RendererId, RoomRenderProps } from './types'
