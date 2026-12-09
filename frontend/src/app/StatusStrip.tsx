import { Droplets, Thermometer } from 'lucide-react'
import { Link } from 'react-router'
import { SimBadge } from '../components/Badges'
import { formatClock, formatTemp } from '../lib/format'
import { useNow } from '../lib/useNow'
import { useChrome } from '../state/chrome'
import { useRoom } from '../state/room'

/**
 * Room temperature and humidity, linking to Climate. The sensor is simulated until the
 * real one is connected, and the title says so.
 */
export function ClimateChip({ className = '' }: { className?: string }) {
  const climate = useRoom((s) => s.climate)
  const unit = useRoom((s) => s.settings?.units.temperature ?? 'F')
  const simulated = useRoom((s) => s.system?.mode !== 'hardware')
  if (!climate) return null
  const temp = formatTemp(climate.temperatureC, unit)
  const hum = `${Math.round(climate.humidity)} %`
  return (
    <Link
      to="/climate"
      className={`climate-chip ${className}`}
      title={simulated ? 'Room climate (simulated sensor)' : 'Room climate'}
    >
      {/* Spoken as "Climate: 66.0 °F, humidity 51 %"; visible text in the same order (WCAG 2.5.3). */}
      <Thermometer aria-hidden="true" />
      <span className="climate-chip__value">
        <span className="sr-only">Climate: </span>
        {temp}
      </span>
      <Droplets aria-hidden="true" className="climate-chip__hum-icon" />
      <span className="climate-chip__value">
        <span className="sr-only">, humidity </span>
        {hum}
      </span>
      {simulated ? <span className="sr-only"> (simulated sensor)</span> : null}
    </Link>
  )
}

/** The clock shows --:-- while the system time is not trusted (POWER_MANAGEMENT_UI.md §7). */
function Clock() {
  const now = useNow()
  const trusted = useRoom((s) => s.system?.clock.trusted ?? true)
  const offset = useRoom((s) => s.system?.clock.offsetMs ?? 0)
  const clock = useRoom((s) => s.settings?.units.clock ?? '12h')
  if (!trusted)
    return (
      <span
        className="strip__time strip__time--invalid"
        aria-label="Time not set"
        title="Clock not yet synchronised"
      >
        --:--
      </span>
    )
  const text = formatClock(new Date(now.getTime() + offset), clock)
  return (
    <span className="strip__time" aria-label={`Time ${text}`}>
      {text}
    </span>
  )
}

/**
 * Status items: the global simulation indicator, room climate and the clock. `inline`
 * renders only the items (the top bar); otherwise a strip with the screen title (phone
 * landscape, beside the rail).
 */
export function StatusStrip({ inline = false }: { inline?: boolean }) {
  const title = useChrome((s) => s.title)
  const items = (
    <>
      <SimBadge />
      <ClimateChip />
      <Clock />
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
