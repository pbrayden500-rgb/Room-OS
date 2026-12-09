import { useEffect, type ReactNode } from 'react'
import { SimBadge } from '../components/Badges'
import { useChrome } from '../state/chrome'

/**
 * Screen scaffold. Sets the document title (and the strip title on phones in landscape)
 * and renders a large header on phones in portrait, tablets and desktops.
 */
export function Screen({
  title,
  actions,
  children,
  flush = false,
  className = '',
  headerExtra,
  header = true,
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
  flush?: boolean
  className?: string
  headerExtra?: ReactNode
  /** False when the screen renders its own heading (Home). */
  header?: boolean
}) {
  const setTitle = useChrome((s) => s.setTitle)
  useEffect(() => {
    setTitle(title)
    document.title = title === 'Home' ? 'ROOM OS' : `${title} · ROOM OS`
  }, [title, setTitle])
  return (
    <div className={`screen${flush ? ' screen--flush' : ''} ${className}`}>
      {header ? (
        <header className="screen__header">
          {headerExtra}
          <h1 className="screen__title">{title}</h1>
          <SimBadge compact />
          {actions}
        </header>
      ) : null}
      {children}
    </div>
  )
}
