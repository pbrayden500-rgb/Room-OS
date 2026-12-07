/**
 * Side sheet (panel, tablet, desktop) or bottom sheet (phone portrait)
 * (COMPONENT_SPECIFICATION §5). Modal: focus moves in and is trapped, Escape and the
 * scrim close it, focus returns to the opener. On phones the grab handle can be dragged
 * down to close.
 */
import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useLayout } from '../app/LayoutContext'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function useFocusTrap(ref: React.RefObject<HTMLElement | null>, onEscape: () => void) {
  const escape = useRef(onEscape)
  useEffect(() => {
    escape.current = onEscape
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const opener = document.activeElement as HTMLElement | null
    const first =
      el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? el).focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        escape.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (x) => x.offsetParent !== null || x === document.activeElement,
      )
      if (items.length === 0) return
      const a = items[0]!
      const b = items[items.length - 1]!
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault()
        b.focus()
      } else if (!e.shiftKey && document.activeElement === b) {
        e.preventDefault()
        a.focus()
      }
    }
    el.addEventListener('keydown', onKey)
    return () => {
      el.removeEventListener('keydown', onKey)
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true })
    }
  }, [ref])
}

export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  side = 'right',
  light = false,
  headerExtra,
  footer,
}: {
  title: ReactNode
  subtitle?: ReactNode
  onClose: () => void
  children: ReactNode
  side?: 'left' | 'right'
  /** A lighter scrim keeps the room image readable behind the sheet. */
  light?: boolean
  headerExtra?: ReactNode
  footer?: ReactNode
}) {
  const { mode, orientation } = useLayout()
  const bottom = mode === 'phone' && orientation === 'portrait'
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const [drag, setDrag] = useState(0)
  const start = useRef<number | null>(null)
  useFocusTrap(ref, onClose)

  return (
    <div className={`sheet-root${light ? ' sheet-root--light' : ''}`}>
      <div className="sheet-scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        className={`sheet sheet--${bottom ? 'bottom' : side}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
      >
        {bottom ? (
          <div
            className="sheet__grab"
            onPointerDown={(e) => {
              start.current = e.clientY
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current))
            }}
            onPointerUp={() => {
              if (drag > 90) onClose()
              start.current = null
              setDrag(0)
            }}
            onPointerCancel={() => {
              start.current = null
              setDrag(0)
            }}
            aria-hidden="true"
          >
            <span />
          </div>
        ) : null}
        <header className="sheet__header">
          <div className="sheet__titles">
            <h2 className="sheet__title" id={titleId}>
              {title}
            </h2>
            {subtitle ? <div className="sheet__subtitle">{subtitle}</div> : null}
          </div>
          {headerExtra}
          <button
            type="button"
            className="btn btn--icon btn--ghost sheet__close"
            aria-label="Close"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="sheet__body scroll">{children}</div>
        {footer ? <footer className="sheet__footer">{footer}</footer> : null}
      </div>
    </div>
  )
}
