/**
 * Devices (SCREEN_INVENTORY D-01, D-05): master power, groups and every light.
 * Filters: all, on, needs attention (unknown, offline or last command failed).
 */
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import type { Device, DeviceState } from '../contracts/schemas'
import { DeviceCard } from '../devices/DeviceCard'
import { GroupCard, MasterPower } from '../devices/MasterPower'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'

type Filter = 'all' | 'on' | 'attention'

export function needsAttention(st: DeviceState | undefined, failed: boolean): boolean {
  return !st || !st.online || st.power === null || failed || st.lastError !== null
}

export function DevicesScreen() {
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  const groups = useRoom((s) => s.groups)
  const results = useRoom((s) => s.results)
  const openGroup = useUi((s) => s.openGroup)
  const [filter, setFilter] = useState<Filter>('all')
  const attention = (d: Device) => needsAttention(states[d.id], results[d.id]?.status === 'failed')
  const counts = {
    all: devices.length,
    on: devices.filter((d) => states[d.id]?.online && states[d.id]?.power === true).length,
    attention: devices.filter(attention).length,
  }
  const shown = devices.filter((d) =>
    filter === 'all'
      ? true
      : filter === 'on'
        ? states[d.id]?.online && states[d.id]?.power === true
        : attention(d),
  )
  const allSimulated = devices.length > 0 && devices.every((d) => d.simulated)
  return (
    <Screen title="Devices" className="devices">
      <div className="devices__top">
        <MasterPower />
        {groups.map((g) => (
          <GroupCard key={g.id} group={g} />
        ))}
      </div>
      <div className="screen__toolbar devices__toolbar">
        <div className="segmented" role="group" aria-label="Show">
          {(['all', 'on', 'attention'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className="segmented__item"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? 'All' : f === 'on' ? 'On' : 'Needs attention'}{' '}
              <span className="segmented__count">{counts[f]}</span>
            </button>
          ))}
        </div>
        <span className="screen__toolbar-spacer" />
        <button type="button" className="btn btn--outline" onClick={() => openGroup(null)}>
          <Plus aria-hidden="true" />
          New group
        </button>
        {allSimulated ? (
          <Tag tone="sim" title="Every light here is simulated. No real lights are controlled.">
            SIM · all simulated
          </Tag>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <div className="empty empty--small">
          <p className="empty__title">
            {filter === 'on' ? 'No lights are on' : 'Nothing needs attention'}
          </p>
        </div>
      ) : (
        <div className="device-grid">
          {shown.map((d) => (
            <DeviceCard key={d.id} device={d} state={states[d.id]} showSim={!allSimulated} />
          ))}
        </div>
      )}
    </Screen>
  )
}
