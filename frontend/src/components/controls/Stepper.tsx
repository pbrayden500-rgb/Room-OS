/**
 * Stepper for step-only controls such as infrared or RF brightness
 * (INTERACTION_SPECIFICATION §4). Each tap sends one step; the label shows the level
 * ROOM OS believes, with "~" when it is only assumed.
 */
import { Minus, Plus } from 'lucide-react'

export function Stepper({
  label,
  values,
  value,
  assumed,
  disabled,
  onStep,
}: {
  label: string
  values: number[]
  value: number | null
  assumed: boolean
  disabled?: boolean
  onStep: (next: number) => void
}) {
  const idx =
    value === null
      ? -1
      : values.reduce(
          (best, v, i) => (Math.abs(v - value) < Math.abs(values[best]! - value) ? i : best),
          0,
        )
  const known = idx >= 0
  const text = known
    ? `${assumed ? '~' : ''}${idx + 1} of ${values.length} · ${values[idx]}%`
    : 'Level unknown'
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button
        type="button"
        className="stepper__btn"
        aria-label={`${label} down`}
        disabled={disabled || (known && idx === 0)}
        onClick={() => onStep(values[Math.max(0, known ? idx - 1 : 0)]!)}
      >
        <Minus aria-hidden="true" />
      </button>
      <span className="stepper__value" aria-live="polite">
        {text}
      </span>
      <button
        type="button"
        className="stepper__btn"
        aria-label={`${label} up`}
        disabled={disabled || (known && idx === values.length - 1)}
        onClick={() =>
          onStep(values[known ? Math.min(values.length - 1, idx + 1) : values.length - 1]!)
        }
      >
        <Plus aria-hidden="true" />
      </button>
    </div>
  )
}
