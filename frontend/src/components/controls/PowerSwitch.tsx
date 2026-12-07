/**
 * Power switch for one light. Large target, small visual. It never switches a light
 * whose state is unknown or that is offline: those show a different control.
 */
import { CircleHelp, Power, WifiOff } from 'lucide-react'
import type { DeviceLook } from '../../room/lightModel'

export function PowerSwitch({
  name,
  look,
  onToggle,
  onUnknown,
  disabled,
}: {
  name: string
  look: DeviceLook
  onToggle: () => void
  /** Unknown state: ROOM OS cannot know which way to switch, so the light opens instead. */
  onUnknown: () => void
  disabled?: boolean
}) {
  if (look.status === 'offline')
    return (
      <span className="switch switch--offline" role="img" aria-label={`${name} is offline`}>
        <WifiOff aria-hidden="true" />
      </span>
    )
  if (look.status === 'unknown')
    return (
      <button
        type="button"
        className="switch switch--unknown"
        aria-label={`${name}: state unknown. Choose on or off`}
        onClick={onUnknown}
        disabled={disabled}
      >
        <CircleHelp aria-hidden="true" />
      </button>
    )
  const on = look.status === 'on'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${name} power`}
      className={`switch${on ? ' is-on' : ''}${look.pending ? ' is-pending' : ''}`}
      onClick={onToggle}
      disabled={disabled}
    >
      <span className="switch__knob">
        <Power aria-hidden="true" />
      </span>
    </button>
  )
}
