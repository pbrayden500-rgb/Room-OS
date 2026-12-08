import type { CSSProperties } from 'react'
import { Tag } from '../components/Badges'
import { ConfidenceChip, TransportBadge } from '../components/controls/ConfidenceChip'
import { PowerSwitch } from '../components/controls/PowerSwitch'
import type { Device, DeviceState } from '../contracts/schemas'
import { rgbCss } from '../lib/color'
import { DeviceIcon } from '../lib/icons'
import { deviceLook } from '../room/lightModel'
import { togglePower, useCommandSource } from '../state/actions'
import { useUi } from '../state/ui'

/** Device overview tile (COMPONENT_SPECIFICATION §3 DeviceCard). Tap opens the sheet. */
export function DeviceCard({
  device,
  state,
  showSim,
}: {
  device: Device
  state: DeviceState | undefined
  showSim: boolean
}) {
  const openDevice = useUi((s) => s.openDevice)
  const source = useCommandSource()
  const look = deviceLook(device, state)
  const style = { '--glow': rgbCss(look.color) } as CSSProperties
  return (
    <article
      className={`device-card device-card--${look.status}`}
      style={style}
      data-device={device.id}
    >
      <button type="button" className="device-card__main" onClick={() => openDevice(device.id)}>
        <span className="device-card__icon" aria-hidden="true">
          <DeviceIcon device={device} />
        </span>
        <span className="device-card__name">
          {device.name}
          <span className="sr-only">,</span>{' '}
        </span>
        <span className="device-card__state">
          {look.text}
          <span className="sr-only">.</span> <span className="sr-only">Open controls</span>
        </span>
      </button>
      <div className="device-card__switch">
        <PowerSwitch
          name={device.name}
          look={look}
          onToggle={() => void togglePower(device.id, source)}
          onUnknown={() => openDevice(device.id)}
        />
      </div>
      <div className="device-card__foot">
        <ConfidenceChip look={look} stage={state?.pending?.stage} />
        <TransportBadge transport={device.transport} />
        {showSim && device.simulated ? <Tag tone="sim">SIM</Tag> : null}
      </div>
    </article>
  )
}
