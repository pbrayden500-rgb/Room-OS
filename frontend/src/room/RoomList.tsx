/**
 * The list view of the room: every light with its state and a power control. Always
 * available, with or without artwork (CLAUDE.md §4: the list view must always work).
 */
import { CircleHelp, Power, WifiOff } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Tag } from '../components/Badges'
import type { Confidence, DeviceState } from '../contracts/schemas'
import { rgbCss } from '../lib/color'
import { togglePower, useCommandSource } from '../state/actions'
import { useRoom } from '../state/room'
import { deviceLook, type DeviceLook } from './lightModel'

const CONFIDENCE: Record<
  Confidence,
  { text: string; tone: 'ok' | 'neutral' | 'warn'; title: string }
> = {
  confirmed: {
    text: 'Confirmed',
    tone: 'ok',
    title: 'The light reported this state back (simulated read-back).',
  },
  assumed: {
    text: 'Assumed',
    tone: 'neutral',
    title: 'One-way control: ROOM OS sent the command but cannot see the light.',
  },
  unknown: {
    text: 'Unknown',
    tone: 'warn',
    title: 'ROOM OS does not know whether this light is on.',
  },
}

const STAGE_TEXT = { queued: 'Queued…', sending: 'Sending…', verifying: 'Checking…' } as const

export function stateNote(state: DeviceState | undefined): string | null {
  if (!state?.pending) return null
  return STAGE_TEXT[state.pending.stage]
}

function PowerSwitch({
  name,
  look,
  onToggle,
}: {
  name: string
  look: DeviceLook
  onToggle: () => void
}) {
  if (look.status === 'offline')
    return (
      <span className="switch switch--offline" aria-hidden="true">
        <WifiOff />
      </span>
    )
  if (look.status === 'unknown')
    return (
      <button
        type="button"
        className="switch switch--unknown"
        aria-label={`${name}: state unknown`}
        onClick={onToggle}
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
    >
      <span className="switch__knob">
        <Power aria-hidden="true" />
      </span>
    </button>
  )
}

/**
 * When every light in the list is simulated, one SIM tag in the list header labels them
 * all (narrow columns cannot fit a tag per row); in a mixed list each simulated row has
 * its own tag. The global SIMULATION indicator is always visible as well.
 */
export function RoomList({
  selectedId,
  onOpen,
  daylight = false,
  className = '',
  title = 'Lights',
}: {
  selectedId: string | null
  onOpen: (deviceId: string) => void
  daylight?: boolean
  className?: string
  title?: string
}) {
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  const source = useCommandSource()
  if (devices.length === 0)
    return (
      <div className="empty">
        <p className="empty__title">No lights yet</p>
        <p className="t-muted">Add lights in Settings › Devices.</p>
      </div>
    )
  const allSimulated = devices.every((d) => d.simulated)
  const headId = `${title.toLowerCase().replace(/\W+/g, '-')}-list`
  return (
    <div className={`light-list-wrap ${className}`}>
      <div className="light-list__head">
        <h2 className="t-eyebrow" id={headId}>
          {title}
        </h2>
        {allSimulated ? (
          <Tag
            tone="sim"
            title={`All ${devices.length} lights are simulated. No real lights are controlled.`}
          >
            SIM · all simulated
          </Tag>
        ) : null}
      </div>
      <ul className="light-list" aria-labelledby={headId}>
        {devices.map((d) => {
          const st = states[d.id]
          const look = deviceLook(d, st, { daylight })
          const conf = CONFIDENCE[look.confidence]
          const note = stateNote(st)
          const swatch = { '--swatch': rgbCss(look.color) } as CSSProperties
          return (
            <li
              key={d.id}
              className={`light-row${selectedId === d.id ? ' is-selected' : ''}`}
              data-device={d.id}
            >
              <button
                type="button"
                className="light-row__main"
                onClick={() => onOpen(d.id)}
                aria-current={selectedId === d.id ? 'true' : undefined}
              >
                <span
                  className={`light-row__swatch light-row__swatch--${look.status}`}
                  style={swatch}
                  aria-hidden="true"
                />
                <span className="light-row__text">
                  <span className="light-row__name">{d.name}</span>
                  <span className="light-row__state">
                    {note ?? look.text}
                    {look.status === 'on' || look.status === 'off' ? (
                      <Tag tone={conf.tone} title={conf.title}>
                        {conf.text}
                      </Tag>
                    ) : null}
                    {d.simulated && !allSimulated ? <Tag tone="sim">SIM</Tag> : null}
                  </span>
                </span>
              </button>
              <PowerSwitch
                name={d.name}
                look={look}
                onToggle={() => void togglePower(d.id, source)}
              />
            </li>
          )
        })}
      </ul>
    </div>
  )
}
