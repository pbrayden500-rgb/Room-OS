import { SimBadge } from '../components/Badges'
import { useNow } from '../lib/useNow'
import { useChrome } from '../state/chrome'

function formatClock(d: Date): string {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** Panel/tablet status strip (G-01). `inline` renders only the status items (desktop top bar). */
export function StatusStrip({ inline = false }: { inline?: boolean }) {
  const title = useChrome((s) => s.title)
  const now = useNow()
  const items = (
    <>
      <SimBadge />
      <span className="strip__time" aria-label={`Time ${formatClock(now)}`}>
        {formatClock(now)}
      </span>
    </>
  )
  if (inline) return items
  return (
    <header className="strip">
      <span className="strip__title">{title}</span>
      <span className="strip__spacer" />
      {items}
    </header>
  )
}
