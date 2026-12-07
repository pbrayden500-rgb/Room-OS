/**
 * Device sheet (SCREEN_INVENTORY D-02, D-03, D-04). Renders only the capabilities the
 * device declares; lists the rest as not supported. Shows how ROOM OS knows the state
 * and the result of the last command, and never claims a light physically changed.
 */
import { ChevronDown, Pencil, RotateCcw } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Tag } from '../components/Badges'
import { ColorDisc } from '../components/controls/ColorDisc'
import { ConfidenceChip, TransportBadge } from '../components/controls/ConfidenceChip'
import { FillSlider } from '../components/controls/FillSlider'
import { PowerSwitch } from '../components/controls/PowerSwitch'
import { Stepper } from '../components/controls/Stepper'
import { SwatchGrid } from '../components/controls/SwatchGrid'
import { Sheet } from '../components/Sheet'
import type { CommandResult, Device, DeviceState, StatePatch } from '../contracts/schemas'
import { COLOR_NAMES, kelvinToRgb, rgbCss } from '../lib/color'
import { DeviceIcon } from '../lib/icons'
import { useNow } from '../lib/useNow'
import { formatAgo } from '../lib/format'
import { deviceLook } from '../room/lightModel'
import { steppedValues } from '../sim/lightLogic'
import {
  correctShownState,
  togglePower,
  updateDeviceInfo,
  useCommandSource,
} from '../state/actions'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'
import { usePatchSender } from './usePatchSender'

/** Nine quick colours beside the disc (3 × 3, about the height of the disc). */
const QUICK = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'violet', 'pink', 'warm white']
const RGB_SWATCHES = QUICK.map((n) => COLOR_NAMES.find((c) => c.name === n)!).map((c) => ({
  name: c.name[0]!.toUpperCase() + c.name.slice(1),
  rgb: c.rgb,
}))

const TRANSPORT_WORDS: Record<string, string> = {
  rf: 'RF',
  ir: 'infrared',
  ble: 'Bluetooth',
  wifi: 'Wi-Fi',
  wired: 'wire',
}

/** One sentence about the last command, in plain words. Exported for tests. */
export function resultText(d: Device, r: CommandResult): string {
  const how = TRANSPORT_WORDS[d.transport] ?? d.transport
  const secs = `${(r.latencyMs / 1000).toFixed(1)} s, simulated`
  switch (r.status) {
    case 'confirmed':
      return `Confirmed: the light reported the new state (${secs}).`
    case 'assumed':
      return d.feedback === 'readback'
        ? `Sent over ${how}, but not read back, so the state is assumed (${secs}).`
        : `Sent by ${how}. One-way: ROOM OS cannot see the light, so the state is assumed (${secs}).`
    case 'failed':
      return `Not done: ${r.error?.message ?? 'the command failed.'}`
    case 'superseded':
      return 'Replaced by a newer command.'
  }
}

function Section({
  title,
  children,
  aside,
}: {
  title: string
  children: ReactNode
  aside?: ReactNode
}) {
  const id = useId()
  return (
    <section className="dsheet__section" aria-labelledby={id}>
      <div className="dsheet__section-head">
        <h3 className="t-eyebrow" id={id}>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Disclosure({
  label,
  children,
  icon,
}: {
  label: string
  children: ReactNode
  icon?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="disclosure">
      <button
        type="button"
        className="disclosure__btn"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {icon}
        <span>{label}</span>
        <ChevronDown aria-hidden="true" className="disclosure__chev" />
      </button>
      {open ? (
        <div className="disclosure__body" id={id}>
          {children}
        </div>
      ) : null}
    </div>
  )
}

function StatusLine({
  device,
  state,
  result,
  onRetry,
}: {
  device: Device
  state: DeviceState
  result: CommandResult | undefined
  onRetry: (() => void) | null
}) {
  let text: string | null = null
  let tone = 'muted'
  if (state.pending) {
    const how = TRANSPORT_WORDS[device.transport] ?? device.transport
    text =
      state.pending.stage === 'verifying'
        ? 'Sent. Reading the state back from the light…'
        : `${state.pending.stage === 'queued' ? 'Queued' : 'Sending'} by ${how} (simulated)…`
  } else if (result) {
    text = resultText(device, result)
    tone = result.status === 'failed' ? 'danger' : result.status === 'confirmed' ? 'ok' : 'muted'
  }
  if (!text) return <p className="dsheet__status" aria-live="polite" />
  return (
    <div className={`dsheet__status dsheet__status--${tone}`} aria-live="polite">
      <span>
        {text}
        {result?.note && !state.pending ? ` ${result.note}` : ''}
      </span>
      {result?.status === 'failed' && !state.pending && onRetry ? (
        <button type="button" className="btn btn--sm btn--outline" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  )
}

type Send = (patch: StatePatch, final?: boolean) => void

function UnknownPanel({ device, send }: { device: Device; send: Send }) {
  const toggle = device.capabilities.power.mode === 'toggle'
  return (
    <div className="dsheet__unknown" role="group" aria-label="Unknown state">
      <p>
        {toggle
          ? `ROOM OS does not know whether ${device.name} is on. Its remote has a single power toggle, so sending it could switch the light either way. Look at the light and tell ROOM OS what it is doing. Nothing is sent.`
          : `ROOM OS does not know whether ${device.name} is on. Choose what to send.`}
      </p>
      <div className="dsheet__unknown-actions">
        {toggle ? (
          <>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => void correctShownState(device.id, { power: true })}
            >
              It is on
            </button>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => void correctShownState(device.id, { power: false })}
            >
              It is off
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => send({ power: true })}
            >
              Send On
            </button>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => send({ power: false })}
            >
              Send Off
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function FixState({ device }: { device: Device }) {
  return (
    <Disclosure label="Fix shown state">
      <p className="t-sm t-muted">
        If the light is not doing what ROOM OS shows (for example after someone used the remote),
        correct it here. Nothing is sent to the light.
      </p>
      <div className="dsheet__unknown-actions">
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => void correctShownState(device.id, { power: true })}
        >
          It is actually on
        </button>
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => void correctShownState(device.id, { power: false })}
        >
          It is actually off
        </button>
      </div>
    </Disclosure>
  )
}

function RenameForm({ device }: { device: Device }) {
  const [name, setName] = useState(device.name)
  const [location, setLocation] = useState(device.location)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const nameId = useId()
  const locId = useId()
  const errId = useId()
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        setSaved(false)
        void updateDeviceInfo(device.id, { name: name.trim(), location: location.trim() }).then(
          (err) => {
            setError(err)
            setSaved(err === null)
          },
        )
      }}
    >
      <label className="field" htmlFor={nameId}>
        <span className="field__label">Name (by location, e.g. “Desk ceiling”)</span>
        <input
          id={nameId}
          className="input"
          value={name}
          maxLength={40}
          required
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="field" htmlFor={locId}>
        <span className="field__label">Where it is</span>
        <input
          id={locId}
          className="input"
          value={location}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => setLocation(e.target.value)}
        />
      </label>
      {error ? (
        <p className="field__error" id={errId} role="alert">
          {error}
        </p>
      ) : null}
      <div className="form__actions">
        {saved ? (
          <span className="t-sm t-muted" role="status">
            Saved.
          </span>
        ) : null}
        <button type="submit" className="btn btn--primary" disabled={!name.trim()}>
          Save name
        </button>
      </div>
    </form>
  )
}

function Details({ device, result }: { device: Device; result: CommandResult | undefined }) {
  const now = useNow(30_000)
  const caps = device.capabilities
  const supported = [
    `Power (${caps.power.mode === 'toggle' ? 'single toggle button' : 'separate on and off'})`,
    caps.brightness
      ? `Brightness ${caps.brightness.min}–${caps.brightness.max}%${caps.brightness.mode === 'stepped' ? ` in ${caps.brightness.steps ?? 5} steps` : ''}`
      : null,
    caps.color
      ? caps.color.mode === 'rgb'
        ? 'Any colour'
        : `${caps.color.presets?.length ?? 0} remote colours`
      : null,
    caps.colorTemp
      ? `White ${caps.colorTemp.minK}–${caps.colorTemp.maxK} K${caps.colorTemp.mode === 'presets' ? ' (presets)' : ''}`
      : null,
    caps.effects ? `${caps.effects.list.length} effects` : null,
  ].filter(Boolean)
  const missing = [
    caps.brightness ? null : 'Brightness',
    caps.color ? null : 'Colour',
    caps.colorTemp ? null : 'White temperature',
    caps.effects ? null : 'Effects',
    device.feedback === 'readback' ? null : 'Reporting its state (one-way control)',
  ].filter(Boolean)
  const rows: Array<[string, ReactNode]> = [
    ['ID', <span className="t-mono">{device.id}</span>],
    ['Controller', device.controller],
    ['Model', device.model],
    [
      'Link',
      `${TRANSPORT_WORDS[device.transport] ?? device.transport}${device.hubId ? ` via ${device.hubId}` : ''}`,
    ],
    [
      'State feedback',
      device.feedback === 'readback' ? 'Read-back (unverified on real hardware)' : 'None: one-way',
    ],
    [
      'Profile',
      device.profileStatus === 'provisional' ? 'Provisional (placeholder values)' : 'Verified',
    ],
    ['Simulated', device.simulated ? 'Yes: no real light is controlled' : 'No'],
    ['Supports', supported.join(' · ')],
    ['Not supported', missing.length ? missing.join(' · ') : '—'],
    [
      'Last command',
      result
        ? `${result.status} · ${formatAgo(result.at, now.getTime())} · from ${result.source}`
        : 'None yet',
    ],
  ]
  return (
    <>
      <dl className="kv">
        {rows.map(([k, v]) => (
          <div className="kv__row" key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {device.notes ? <p className="t-sm t-muted dsheet__notes">{device.notes}</p> : null}
    </>
  )
}

export function DeviceControls({
  device,
  state,
  send,
}: {
  device: Device
  state: DeviceState
  send: Send
}) {
  const caps = device.capabilities
  const shown = state.pending ? { ...state, ...state.pending.requested } : state
  // A toggle remote in an unknown state cannot be driven safely: every command implies "on".
  const blocked = caps.power.mode === 'toggle' && state.power === null && !state.pending
  const disabled = !state.online || blocked
  const assumed = state.confidence !== 'confirmed'
  const mode = state.pending
    ? state.pending.requested.effect
      ? 'effect'
      : state.pending.requested.color
        ? 'color'
        : state.pending.requested.colorTemp !== undefined
          ? 'white'
          : state.mode
    : state.mode
  return (
    <>
      {caps.brightness ? (
        <Section title="Brightness">
          {caps.brightness.mode === 'continuous' ? (
            <FillSlider
              label="Brightness"
              value={shown.brightness ?? caps.brightness.max}
              min={caps.brightness.min}
              max={caps.brightness.max}
              format={(v) => `${v}%`}
              disabled={disabled}
              onInput={(v) => send({ brightness: v }, false)}
              onCommit={(v) => send({ brightness: v })}
            />
          ) : (
            <Stepper
              label="Brightness"
              values={steppedValues(
                caps.brightness.min,
                caps.brightness.max,
                caps.brightness.steps ?? 5,
              )}
              value={shown.brightness}
              assumed={assumed}
              disabled={disabled}
              onStep={(v) => send({ brightness: v })}
            />
          )}
        </Section>
      ) : null}
      {caps.color ? (
        <Section title={caps.color.mode === 'rgb' ? 'Colour' : 'Remote colours'}>
          {caps.color.mode === 'rgb' ? (
            <div className="dsheet__color">
              <ColorDisc
                value={mode === 'color' ? shown.color : null}
                disabled={disabled}
                onInput={(c) => send({ color: c }, false)}
                onCommit={(c) => send({ color: c })}
              />
              <SwatchGrid
                label="Colours"
                swatches={RGB_SWATCHES}
                value={mode === 'color' ? shown.color : null}
                disabled={disabled}
                onPick={(c) => send({ color: c })}
              />
            </div>
          ) : (
            <SwatchGrid
              label="Remote colours"
              swatches={caps.color.presets ?? []}
              value={mode === 'color' ? shown.color : null}
              disabled={disabled}
              onPick={(c) => send({ color: c })}
            />
          )}
        </Section>
      ) : null}
      {caps.colorTemp ? (
        <Section title="White">
          {caps.colorTemp.mode === 'continuous' ? (
            <FillSlider
              label="White temperature"
              value={shown.colorTemp ?? caps.colorTemp.minK}
              min={caps.colorTemp.minK}
              max={caps.colorTemp.maxK}
              step={100}
              marker
              format={(v) => `${v} K`}
              inactive={mode !== 'white'}
              trackBackground={`linear-gradient(90deg, ${rgbCss(kelvinToRgb(caps.colorTemp.minK))}, ${rgbCss(kelvinToRgb(caps.colorTemp.maxK))})`}
              disabled={disabled}
              onInput={(v) => send({ colorTemp: v }, false)}
              onCommit={(v) => send({ colorTemp: v })}
            />
          ) : (
            <div className="chips" role="group" aria-label="White presets">
              {(caps.colorTemp.presets ?? [caps.colorTemp.minK, caps.colorTemp.maxK]).map((k) => {
                const on = mode === 'white' && shown.colorTemp === k
                return (
                  <button
                    key={k}
                    type="button"
                    className="chip"
                    aria-pressed={on}
                    disabled={disabled}
                    onClick={() => send({ colorTemp: k })}
                  >
                    <span
                      className="chip__dot"
                      style={{ background: rgbCss(kelvinToRgb(k)) }}
                      aria-hidden="true"
                    />
                    {k} K
                  </button>
                )
              })}
            </div>
          )}
        </Section>
      ) : null}
      {caps.effects ? (
        <Section title="Effects">
          <div className="chips" role="group" aria-label="Effects">
            {caps.effects.list.map((e) => (
              <button
                key={e.id}
                type="button"
                className="chip"
                aria-pressed={mode === 'effect' && shown.effect === e.id}
                disabled={disabled}
                onClick={() => send({ effect: e.id })}
              >
                {e.name}
              </button>
            ))}
            {mode === 'effect' ? (
              <button
                type="button"
                className="chip chip--quiet"
                disabled={disabled}
                onClick={() => send({ effect: null })}
              >
                Stop effect
              </button>
            ) : null}
          </div>
          {caps.effects.list.some((e) => e.animated) ? (
            <p className="t-xs t-muted dsheet__hint">
              Animated effects run on the light itself. The room image shows them as a still colour
              and never flashes.
            </p>
          ) : null}
        </Section>
      ) : null}
    </>
  )
}

export function DeviceSheet({ deviceId }: { deviceId: string }) {
  const device = useRoom((s) => s.devices.find((d) => d.id === deviceId))
  const state = useRoom((s) => s.states[deviceId])
  const result = useRoom((s) => s.results[deviceId])
  const close = useUi((s) => s.closeSheet)
  const source = useCommandSource()
  const onHome = useLocation().pathname === '/'
  const { send, retry, canRetry } = usePatchSender(deviceId)
  if (!device || !state) return null
  const look = deviceLook(device, state)
  return (
    <Sheet
      side={onHome ? 'left' : 'right'}
      light={onHome}
      onClose={close}
      title={
        <span className="dsheet__title">
          <DeviceIcon
            device={device}
            aria-hidden="true"
            className="dsheet__icon"
            style={{ color: look.status === 'on' ? rgbCss(look.color) : undefined }}
          />
          {device.name}
        </span>
      }
      subtitle={device.location}
      headerExtra={
        <PowerSwitch
          name={device.name}
          look={look}
          onToggle={() => void togglePower(device.id, source)}
          onUnknown={() => document.querySelector<HTMLElement>('.dsheet__unknown button')?.focus()}
        />
      }
    >
      <div className="dsheet__chips">
        <ConfidenceChip look={look} stage={state.pending?.stage} />
        <span className="dsheet__state">{look.text}</span>
        <TransportBadge transport={device.transport} />
        {device.simulated ? <Tag tone="sim">SIM</Tag> : null}
        {device.profileStatus === 'provisional' ? (
          <Tag dashed title="Capabilities are placeholders until the real light is tested.">
            Provisional
          </Tag>
        ) : null}
      </div>
      <StatusLine
        device={device}
        state={state}
        result={result}
        onRetry={canRetry() ? retry : null}
      />
      {!state.online ? (
        <div className="banner banner--danger" role="status">
          {device.name} is not responding (simulated). Controls are disabled. Other lights work
          normally.
        </div>
      ) : state.power === null && !state.pending ? (
        <UnknownPanel device={device} send={send} />
      ) : null}
      <DeviceControls device={device} state={state} send={send} />
      {device.capabilities.power.mode === 'toggle' && state.power === null && state.online ? (
        <p className="t-sm t-muted">Controls unlock once ROOM OS knows whether the light is on.</p>
      ) : null}
      <div className="dsheet__more">
        {device.feedback === 'none' && state.power !== null ? <FixState device={device} /> : null}
        <Disclosure label="Name and location" icon={<Pencil aria-hidden="true" />}>
          <RenameForm device={device} />
        </Disclosure>
        <Disclosure label="Details">
          <Details device={device} result={result} />
        </Disclosure>
      </div>
    </Sheet>
  )
}
