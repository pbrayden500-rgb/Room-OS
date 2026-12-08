import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { framePanelFlag, kioskFlag, prefersReducedMotion } from '../lib/env'
import { usePrefs } from '../state/prefs'
import { LayoutContext } from './LayoutContext'
import { PANEL_FRAME, detectLayout, readViewport, type LayoutInfo } from './layout'

/**
 * Applies the layout mode, accent, motion and text-size preferences to <html> and
 * optionally renders the app inside a scaled 1024 × 576 "touchscreen" frame for review
 * on other devices.
 */
export function Viewport({ children }: { children: ReactNode }) {
  const forcedMode = usePrefs((s) => s.forcedMode)
  const framePref = usePrefs((s) => s.framePanel)
  const accent = usePrefs((s) => s.accent)
  const motion = usePrefs((s) => s.motion)
  const largeText = usePrefs((s) => s.largeText)
  const highContrast = usePrefs((s) => s.highContrast)
  const framed = framePref || framePanelFlag()
  const kiosk = useMemo(() => kioskFlag(), [])

  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

  const layout: LayoutInfo = useMemo(() => {
    if (framed) return { mode: 'panel', orientation: 'landscape', compact: false }
    const v = readViewport(forcedMode, kiosk)
    return detectLayout({ ...v, width: size.w, height: size.h })
  }, [framed, forcedMode, kiosk, size])

  const effectiveMotion =
    motion === 'system' ? (prefersReducedMotion() ? 'reduced' : 'full') : motion

  useLayoutEffect(() => {
    const el = document.documentElement
    el.dataset.mode = layout.mode
    el.dataset.orient = layout.orientation
    el.dataset.compact = String(layout.compact)
    el.dataset.accent = accent
    el.dataset.motion = effectiveMotion
    el.dataset.text = largeText ? 'large' : 'normal'
    el.dataset.contrast = highContrast ? 'high' : 'normal'
    el.dataset.kiosk = String(kiosk)
  }, [layout, accent, effectiveMotion, largeText, highContrast, kiosk])

  const content = <LayoutContext.Provider value={layout}>{children}</LayoutContext.Provider>
  if (!framed) return content

  const scale = Math.min((size.w - 24) / PANEL_FRAME.width, (size.h - 48) / PANEL_FRAME.height, 1.5)
  return (
    <div className="panel-frame-stage">
      <div
        className="panel-frame"
        style={{
          width: PANEL_FRAME.width,
          height: PANEL_FRAME.height,
          transform: `scale(${scale})`,
        }}
      >
        {content}
      </div>
      <p className="panel-frame__caption">
        Touchscreen preview · 1024 × 576 CSS px (1280 × 720 panel at 125 %) · scaled{' '}
        {Math.round(scale * 100)}%
      </p>
    </div>
  )
}
