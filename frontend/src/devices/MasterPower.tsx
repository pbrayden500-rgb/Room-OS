/**
 * Master power for all lights (COMPONENT_SPECIFICATION §3 MasterPower). Both buttons are
 * always offered: re-sending "off" to one-way lights is a legitimate way to make sure.
 * Runs immediately, without confirmation, with Undo in the toast (Phase 4 directive).
 */
import { CircleHelp, Loader, Power, PowerOff, WifiOff } from 'lucide-react'
import { setAllPower, setGroupPower, useCommandSource } from '../state/actions'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import type { Group } from '../contracts/schemas'
import { NamedIcon } from '../lib/icons'
import { powerSummary, type PowerSummaryKind } from './powerSummary'

const KIND_ICON: Record<PowerSummaryKind, typeof Power> = {
  'all-on': Power,
  'some-on': Power,
  'all-off': PowerOff,
  unknown: CircleHelp,
  offline: WifiOff,
  pending: Loader,
}

const KIND_LABEL: Record<PowerSummaryKind, string> = {
  'all-on': 'All on',
  'some-on': 'Some on',
  'all-off': 'All off',
  unknown: 'Unknown',
  offline: 'Offline',
  pending: 'Updating',
}

function PowerButtons({
  label,
  disabled,
  onPower,
}: {
  label: string
  disabled: boolean
  onPower: (p: boolean) => void
}) {
  return (
    <div className="power-pair" role="group" aria-label={label}>
      <button
        type="button"
        className="btn btn--outline"
        disabled={disabled}
        onClick={() => onPower(false)}
      >
        Off
      </button>
      <button
        type="button"
        className="btn btn--primary"
        disabled={disabled}
        onClick={() => onPower(true)}
      >
        On
      </button>
    </div>
  )
}

/** `bar`: one slim row without the card and ring (Home's light column). */
export function MasterPower({
  className = '',
  bar = false,
}: {
  className?: string
  bar?: boolean
}) {
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  const source = useCommandSource()
  const sum = powerSummary(devices, states)
  const Icon = KIND_ICON[sum.kind]
  return (
    <section
      className={`power-card power-card--${sum.kind}${bar ? ' power-card--bar' : ''} ${className}`}
      aria-labelledby="master-title"
    >
      <span className="power-card__ring" aria-hidden="true">
        <Icon />
      </span>
      <div className="power-card__text">
        <h2 className="power-card__title" id="master-title">
          All lights
        </h2>
        <p className="power-card__summary" aria-live="polite">
          <span className="sr-only">{KIND_LABEL[sum.kind]}: </span>
          <SummaryText text={sum.text} />
        </p>
      </div>
      <PowerButtons
        label="All lights"
        disabled={sum.kind === 'offline'}
        onPower={(p) => void setAllPower(p, source)}
      />
    </section>
  )
}

/** Summary text that wraps only between its parts ("3 of 7 on · 1 unknown"). */
function SummaryText({ text }: { text: string }) {
  const parts = text.split(' · ')
  return (
    <>
      {parts.map((part, i) => (
        <span key={i} className="power-card__part">
          {part}
          {i < parts.length - 1 ? ' ·' : ''}
        </span>
      ))}
    </>
  )
}

export function GroupCard({ group }: { group: Group }) {
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  const openGroup = useUi((s) => s.openGroup)
  const source = useCommandSource()
  const members = devices.filter((d) => group.deviceIds.includes(d.id))
  const sum = powerSummary(members, states)
  return (
    <section
      className={`power-card power-card--group power-card--${sum.kind}`}
      aria-label={`Group ${group.name}`}
    >
      <button type="button" className="power-card__open" onClick={() => openGroup(group.id)}>
        <span className="power-card__ring" aria-hidden="true">
          <NamedIcon name={group.icon} />
        </span>
        <span className="power-card__text">
          <span className="power-card__title">
            <span className="sr-only">Edit group</span> {group.name}
            <span className="sr-only">.</span>{' '}
          </span>
          <span className="power-card__summary">
            <SummaryText text={sum.text} />
          </span>
        </span>
      </button>
      <PowerButtons
        label={`Group ${group.name}`}
        disabled={sum.kind === 'offline'}
        onPower={(p) => void setGroupPower(group, p, source)}
      />
    </section>
  )
}
