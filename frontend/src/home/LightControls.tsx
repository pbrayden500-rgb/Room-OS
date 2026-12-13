/**
 * Home's light controls: one row per light with its name, a brightness slider and a power
 * switch. Tapping the name (or the light in the room view) opens the light's sheet with
 * colour and white. Rows carry only the state that matters: in flight, unknown, offline,
 * failed, or an effect. Per-row confidence and SIM tags live in the sheet and on Devices;
 * one footnote says what "assumed" means and that the lights are simulated.
 */
import { useEffect, useRef, type CSSProperties } from 'react'
import { Tag } from '../components/Badges'
import { PowerSwitch } from '../components/controls/PowerSwitch'
import type { Device, DeviceState } from '../contracts/schemas'
import { BrightnessSlider } from '../devices/BrightnessSlider'
import { usePatchSender } from '../devices/usePatchSender'
import { rgbCss } from '../lib/color'
import { deviceLook, describeLook, type DeviceLook } from '../room/lightModel'
import { stateNote } from '../room/RoomList'
import { togglePower, useCommandSource } from '../state/actions'
import { useRoom } from '../state/room'
import { orderLights, usePosterOrder } from './lightOrder'

type Tone = 'muted' | 'warn' | 'danger'

/** The one line under a light's name, or null when the slider and switch say it all. */
export function rowNote(
  device: Device,
  state: DeviceState | undefined,
  look: DeviceLook,
): { text: string; tone: Tone } | null {
  const pending = stateNote(state)
  if (pending) return { text: pending, tone: 'muted' }
  if (look.status === 'offline') return { text: 'Offline', tone: 'danger' }
  if (look.status === 'unknown') return { text: 'Unknown', tone: 'warn' }
  if (state?.lastError) return { text: 'Last command failed', tone: 'warn' }
  if (look.status === 'on' && look.effect) {
    const name = device.capabilities.effects?.list.find((e) => e.id === look.effect)?.name
    return { text: name ?? look.effect, tone: 'muted' }
  }
  return null
}

function LightRow({
  device,
  state,
  selected,
  onOpen,
}: {
  device: Device
  state: DeviceState | undefined
  selected: boolean
  onOpen: (id: string) => void
}) {
  const { send } = usePatchSender(device.id)
  const source = useCommandSource()
  const look = deviceLook(device, state)
  const note = rowNote(device, state, look)
  const swatch = { '--swatch': rgbCss(look.color) } as CSSProperties
  return (
    <li className={`lc-row${selected ? ' is-selected' : ''}`} data-device={device.id}>
      <button
        type="button"
        className="lc-row__name"
        onClick={() => onOpen(device.id)}
        aria-current={selected ? 'true' : undefined}
      >
        <span
          className={`lc-row__swatch lc-row__swatch--${look.status}`}
          style={swatch}
          aria-hidden="true"
        />
        <span className="lc-row__text">
          <span className="lc-row__title">{device.name}</span>
          {note ? (
            <span className={`lc-row__note lc-row__note--${note.tone}`}>{note.text}</span>
          ) : null}
          {/* The name stays first so the spoken name starts with the visible text (WCAG 2.5.3). */}
          <span className="sr-only">{describeLook('', look)}. More controls</span>
        </span>
      </button>
      <div className="lc-row__slider">
        {state && device.capabilities.brightness ? (
          <BrightnessSlider device={device} state={state} send={send} />
        ) : null}
      </div>
      <PowerSwitch
        name={device.name}
        look={look}
        onToggle={() => void togglePower(device.id, source)}
        onUnknown={() => onOpen(device.id)}
      />
    </li>
  )
}

export function LightControls({
  selectedId,
  onOpen,
  className = '',
}: {
  selectedId: string | null
  onOpen: (deviceId: string) => void
  className?: string
}) {
  const all = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  const devices = orderLights(all, usePosterOrder())
  const listRef = useRef<HTMLUListElement>(null)
  // A light picked in the room scrolls its row into view (the list scrolls; the room does not).
  useEffect(() => {
    if (!selectedId) return
    const row = listRef.current?.querySelector<HTMLElement>(`[data-device="${selectedId}"]`)
    row?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId])
  // Marks the list while rows remain below the fold (a fade at the bottom edge says "scroll").
  useEffect(() => {
    const ul = listRef.current
    if (!ul) return
    const check = () => {
      const more = ul.scrollTop + ul.clientHeight < ul.scrollHeight - 2
      ul.dataset.more = String(more)
    }
    check()
    ul.addEventListener('scroll', check, { passive: true })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check)
    ro?.observe(ul)
    return () => {
      ul.removeEventListener('scroll', check)
      ro?.disconnect()
    }
  }, [devices.length])
  if (devices.length === 0)
    return (
      <div className={`empty ${className}`}>
        <p className="empty__title">No lights yet</p>
      </div>
    )
  const allSimulated = devices.every((d) => d.simulated)
  const oneWay = devices.some((d) => d.transport === 'ir' || d.transport === 'rf')
  return (
    <div className={`lc ${className}`}>
      <ul className="lc__list" aria-label="Lights" ref={listRef}>
        {devices.map((d) => (
          <LightRow
            key={d.id}
            device={d}
            state={states[d.id]}
            selected={selectedId === d.id}
            onOpen={onOpen}
          />
        ))}
      </ul>
      {allSimulated || oneWay ? (
        <p
          className="lc__foot"
          title={[
            allSimulated ? 'Every light here is simulated: no real lights are controlled.' : '',
            oneWay
              ? 'Infrared and RF lights cannot report back, so ROOM OS shows the state it last sent (assumed).'
              : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {allSimulated ? <Tag tone="sim">SIM</Tag> : null}
          <span>
            {[allSimulated ? 'All simulated' : '', oneWay ? 'IR/RF state assumed' : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>
      ) : null}
    </div>
  )
}
