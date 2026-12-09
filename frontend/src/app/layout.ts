/**
 * Layout-mode detection (RESPONSIVE_LAYOUTS.md §1).
 *
 * The touchscreen is the primary experience. Modes:
 *   panel    – Raspberry Pi kiosk (1024 × 576 CSS at scale 1.25; 853 × 480 at 1.5) and
 *              similar small landscape screens
 *   phone    – iPhone portrait, and iPhone landscape (orientation = landscape)
 *   tablet   – iPad-class screens in either orientation
 *   desktop  – large windows with a fine pointer
 */
export type LayoutMode = 'panel' | 'phone' | 'tablet' | 'desktop'
export type Orientation = 'portrait' | 'landscape'
export type ForcedMode = 'auto' | LayoutMode

export interface ViewportInfo {
  width: number
  height: number
  coarsePointer: boolean
  kiosk: boolean
  forced?: ForcedMode
}

export interface LayoutInfo {
  mode: LayoutMode
  orientation: Orientation
  /** True for the 853 × 480 class of panel (scale 1.5) and other short panels. */
  compact: boolean
}

export function detectLayout(v: ViewportInfo): LayoutInfo {
  const landscape = v.width >= v.height
  const orientation: Orientation = landscape ? 'landscape' : 'portrait'
  const forced = v.forced && v.forced !== 'auto' ? v.forced : undefined
  let mode: LayoutMode
  if (forced) mode = forced
  // The kiosk panel is landscape. The panel layout (room beside the light list, top bar)
  // needs a landscape screen, so a portrait kiosk window falls back to normal detection.
  else if (v.kiosk && landscape) mode = 'panel'
  else if (!landscape) mode = v.width < 600 ? 'phone' : 'tablet'
  else if (v.height <= 450) mode = 'phone'
  else if (v.coarsePointer && v.width >= 1000 && v.height >= 700) mode = 'tablet'
  else if (!v.coarsePointer && v.width >= 1100 && v.height >= 640) mode = 'desktop'
  else mode = 'panel'
  const compact = mode === 'panel' && v.height < 540
  return { mode, orientation, compact }
}

export function readViewport(forced: ForcedMode, kiosk: boolean): ViewportInfo {
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    coarsePointer: coarse,
    kiosk,
    forced,
  }
}

/** Fixed CSS size of the kiosk viewport used by the "preview as touchscreen" frame. */
export const PANEL_FRAME = { width: 1024, height: 576 } as const
