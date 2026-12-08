/**
 * The widget slot below the scenes on Home (chosen in customization, M7). Each widget
 * opens the screen it summarizes. No decorative content: every value is live.
 */
import { Activity, CalendarClock, ChevronRight, Music, Thermometer } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import type { Routine } from '../contracts/schemas'
import { formatAgo, formatTemp, formatWhen } from '../lib/format'
import { useNow } from '../lib/useNow'
import { MUSIC_EFFECTS } from '../music/musicModel'
import { useMusic } from '../music/useMusic'
import { nextOccurrence, type SunTimes } from '../sim/scheduler'
import { usePrefs } from '../state/prefs'
import { useRoom, type ActivityItem } from '../state/room'

export function nextRoutine(
  routines: Routine[],
  nowMs: number,
  sun: SunTimes,
): { routine: Routine; at: number } | null {
  let best: { routine: Routine; at: number } | null = null
  for (const r of routines) {
    const at = nextOccurrence(r, nowMs, sun)
    if (at !== null && (!best || at < best.at)) best = { routine: r, at }
  }
  return best
}

function WidgetCard({
  icon,
  label,
  value,
  tone,
  to,
  className,
}: {
  icon: ReactNode
  label: string
  value: string
  tone?: 'warn'
  to: string
  className: string
}) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      className={`home-widget${tone ? ` home-widget--${tone}` : ''} ${className}`}
      onClick={() => navigate(to)}
    >
      <span className="home-widget__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="home-widget__text">
        <span className="home-widget__label">{label}</span>
        <span className="home-widget__value">{value}</span>
      </span>
      <ChevronRight aria-hidden="true" className="home-widget__chev" />
    </button>
  )
}

function NextRoutineWidget({ className }: { className: string }) {
  const routines = useRoom((s) => s.routines)
  const system = useRoom((s) => s.system)
  const settings = useRoom((s) => s.settings)
  const now = useNow(60_000, system?.clock.offsetMs ?? 0)
  const clock = settings?.units.clock ?? '24h'
  if (system && !system.clock.trusted)
    return (
      <WidgetCard
        className={className}
        icon={<CalendarClock />}
        label="Routines"
        value="Timed routines paused: clock not set"
        tone="warn"
        to="/routines"
      />
    )
  const next = settings ? nextRoutine(routines, now.getTime(), settings.sun) : null
  return (
    <WidgetCard
      className={className}
      icon={<CalendarClock />}
      label="Next routine"
      value={
        next
          ? `${next.routine.name} · ${formatWhen(next.at, now.getTime(), clock)}`
          : 'Nothing scheduled'
      }
      to="/routines"
    />
  )
}

function ClimateWidget({ className }: { className: string }) {
  const climate = useRoom((s) => s.climate)
  const unit = useRoom((s) => s.settings?.units.temperature ?? 'C')
  return (
    <WidgetCard
      className={className}
      icon={<Thermometer />}
      label={climate?.simulated ? 'Room climate (simulated)' : 'Room climate'}
      value={
        climate
          ? `${formatTemp(climate.temperatureC, unit)} · ${Math.round(climate.humidity)} % humidity`
          : 'No reading'
      }
      to="/climate"
    />
  )
}

export function activityText(item: ActivityItem, names: Record<string, string>): string {
  const e = item.event
  if (e.type === 'scene.activated') {
    const n = e.activation.results.filter((r) => r.outcome === 'sent').length
    return `Scene sent to ${n} ${n === 1 ? 'light' : 'lights'}`
  }
  if (e.type === 'routine.run') return `${e.run.routineName}: ${e.run.status}`
  const name = names[e.result.deviceId] ?? e.result.deviceId
  return `${name}: ${e.result.status === 'failed' ? 'not done' : e.result.status}`
}

function ActivityWidget({ className }: { className: string }) {
  const activity = useRoom((s) => s.activity)
  const devices = useRoom((s) => s.devices)
  const now = useNow(60_000)
  const last = activity[0]
  const names = Object.fromEntries(devices.map((d) => [d.id, d.name]))
  return (
    <WidgetCard
      className={className}
      icon={<Activity />}
      label="Latest activity"
      value={
        last ? `${activityText(last, names)} · ${formatAgo(last.at, now.getTime())}` : 'Nothing yet'
      }
      to="/more"
    />
  )
}

function MusicWidget({ className }: { className: string }) {
  const running = useMusic((s) => s.running)
  const effect = useMusic((s) => s.effect)
  const n = useMusic((s) => Object.keys(s.session).length)
  const name = MUSIC_EFFECTS.find((e) => e.id === effect)?.name ?? effect
  return (
    <WidgetCard
      className={className}
      icon={<Music />}
      label="Music sync (simulated)"
      value={running ? `Running · ${name} · ${n} ${n === 1 ? 'light' : 'lights'}` : 'Off'}
      to="/music"
    />
  )
}

export function HomeWidget({ className = '' }: { className?: string }) {
  const kind = usePrefs((s) => s.homeWidget)
  switch (kind) {
    case 'none':
      return null
    case 'climate':
      return <ClimateWidget className={className} />
    case 'activity':
      return <ActivityWidget className={className} />
    case 'music':
      return <MusicWidget className={className} />
    case 'next-routine':
    default:
      return <NextRoutineWidget className={className} />
  }
}

/** Desktop: the widgets not chosen for the slot, in a row below the room. */
export function HomeCards({ className = '' }: { className?: string }) {
  const kind = usePrefs((s) => s.homeWidget)
  const slot = kind
  return (
    <div className={className}>
      {slot !== 'next-routine' ? <NextRoutineWidget className="" /> : null}
      {slot !== 'climate' ? <ClimateWidget className="" /> : null}
      {slot !== 'activity' ? <ActivityWidget className="" /> : null}
    </div>
  )
}
