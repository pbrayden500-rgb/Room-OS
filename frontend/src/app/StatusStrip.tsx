import { BatteryCharging, BatteryLow, BatteryMedium, Thermometer } from 'lucide-react'
import { SimBadge } from '../components/Badges'
import { formatClock, formatTemp } from '../lib/format'
import { useNow } from '../lib/useNow'
import { useChrome } from '../state/chrome'
import { LOW_BATTERY_PERCENT } from '../power/displayModel'
import { useRoom } from '../state/room'

function Battery() {
  const power = useRoom((s) => s.system?.power)
  if (!power || power.provider !== 'simulated_battery' || power.batteryPercent === null) return null
  const pct = power.batteryPercent
  const Icon = power.charging
    ? BatteryCharging
    : pct <= LOW_BATTERY_PERCENT
      ? BatteryLow
      : BatteryMedium
  const label = `Simulated battery ${pct}%${power.charging ? ', charging' : power.source === 'battery' ? ', on battery' : ''}`
  return (
    <span
      className={`strip__item${pct <= LOW_BATTERY_PERCENT && !power.charging ? ' strip__item--warn' : ''}`}
      title={label}
      aria-label={label}
    >
      <Icon aria-hidden="true" />
      {pct}%
    </span>
  )
}

function Climate() {
  const climate = useRoom((s) => s.climate)
  const unit = useRoom((s) => s.settings?.units.temperature ?? 'F')
  if (!climate) return null
  return (
    <span className="strip__item strip__hide-compact" title="Room temperature (simulated sensor)">
      <Thermometer aria-hidden="true" />
      {formatTemp(climate.temperatureC, unit)}
    </span>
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

/** Panel/tablet status strip (G-01). `inline` renders only the status items (desktop top bar). */
export function StatusStrip({ inline = false }: { inline?: boolean }) {
  const title = useChrome((s) => s.title)
  const items = (
    <>
      <SimBadge />
      <Climate />
      <Battery />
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
