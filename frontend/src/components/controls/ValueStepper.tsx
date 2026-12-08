/**
 * A − value + control for numbers (times, offsets, thresholds). Large touch targets
 * instead of native pickers, which are small and inconsistent on the kiosk.
 */
import { Minus, Plus } from 'lucide-react'

export function ValueStepper({
  label,
  value,
  min,
  max,
  step = 1,
  wrap = false,
  format = (v) => String(v),
  onChange,
  disabled,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  /** Wraps around at the ends (hours, minutes). */
  wrap?: boolean
  format?: (v: number) => string
  onChange: (v: number) => void
  disabled?: boolean
}) {
  const move = (dir: 1 | -1) => {
    let v = value + dir * step
    if (wrap) {
      const span = max - min + step
      v = ((((v - min) % span) + span) % span) + min
    } else v = Math.min(max, Math.max(min, v))
    onChange(v)
  }
  return (
    <div className="stepper stepper--value" role="group" aria-label={label}>
      <button
        type="button"
        className="stepper__btn"
        aria-label={`${label} down`}
        disabled={disabled || (!wrap && value <= min)}
        onClick={() => move(-1)}
      >
        <Minus aria-hidden="true" />
      </button>
      <span className="stepper__value" aria-live="polite">
        {format(value)}
      </span>
      <button
        type="button"
        className="stepper__btn"
        aria-label={`${label} up`}
        disabled={disabled || (!wrap && value >= max)}
        onClick={() => move(1)}
      >
        <Plus aria-hidden="true" />
      </button>
    </div>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Hours and minutes as two steppers; the value is "HH:MM" (24 h, as stored). */
export function TimeStepper({
  label,
  value,
  minuteStep = 5,
  onChange,
}: {
  label: string
  value: string
  minuteStep?: number
  onChange: (v: string) => void
}) {
  const [h, m] = value.split(':').map(Number) as [number, number]
  return (
    <div className="time-stepper" role="group" aria-label={label}>
      <ValueStepper
        label={`${label} hour`}
        value={h}
        min={0}
        max={23}
        wrap
        format={pad}
        onChange={(v) => onChange(`${pad(v)}:${pad(m)}`)}
      />
      <span className="time-stepper__colon" aria-hidden="true">
        :
      </span>
      <ValueStepper
        label={`${label} minute`}
        value={m - (m % minuteStep)}
        min={0}
        max={60 - minuteStep}
        step={minuteStep}
        wrap
        format={pad}
        onChange={(v) => onChange(`${pad(h)}:${pad(v)}`)}
      />
    </div>
  )
}

/** Monday first. Stored as 0 = Sunday … 6 = Saturday. */
export const WEEK: Array<{ day: number; short: string; long: string }> = [
  { day: 1, short: 'M', long: 'Monday' },
  { day: 2, short: 'T', long: 'Tuesday' },
  { day: 3, short: 'W', long: 'Wednesday' },
  { day: 4, short: 'T', long: 'Thursday' },
  { day: 5, short: 'F', long: 'Friday' },
  { day: 6, short: 'S', long: 'Saturday' },
  { day: 0, short: 'S', long: 'Sunday' },
]

export function DayChips({
  value,
  onChange,
}: {
  value: number[]
  onChange: (days: number[]) => void
}) {
  return (
    <div className="day-chips" role="group" aria-label="Days">
      {WEEK.map((d) => {
        const on = value.includes(d.day)
        return (
          <button
            key={d.day}
            type="button"
            className="day-chip"
            aria-pressed={on}
            aria-label={d.long}
            // At least one day stays selected.
            onClick={() =>
              on
                ? value.length > 1 && onChange(value.filter((x) => x !== d.day))
                : onChange([...value, d.day].sort())
            }
          >
            {d.short}
          </button>
        )
      })}
    </div>
  )
}
