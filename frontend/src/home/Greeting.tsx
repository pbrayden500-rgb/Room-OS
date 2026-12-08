import { SimBadge } from '../components/Badges'
import { useNow } from '../lib/useNow'
import { usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'

export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning.'
  if (hour >= 12 && hour < 17) return 'Good afternoon.'
  if (hour >= 17 && hour < 22) return 'Good evening.'
  return 'Good night.'
}

/** Greeting and date (or the room's name and a clock warning). The page's main heading on Home. */
export function Greeting({ className = '' }: { className?: string }) {
  const system = useRoom((s) => s.system)
  const homeName = useRoom((s) => s.settings?.homeName ?? 'Room')
  const show = usePrefs((s) => s.showGreeting)
  const now = useNow(60_000, system?.clock.offsetMs ?? 0)
  const trusted = system?.clock.trusted ?? true
  const title = show && trusted ? greetingFor(now.getHours()) : homeName
  const sub = trusted
    ? now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
    : 'Clock not set'
  return (
    <div className={`greet ${className}`}>
      <div className="greet__text">
        <h1 className="greet__title">{title}</h1>
        <p className={`greet__sub${trusted ? '' : ' is-warn'}`}>{sub}</p>
      </div>
      <span className="greet__sim">
        <SimBadge compact />
      </span>
    </div>
  )
}
