/**
 * Brightness as a horizontal slider for every dimmable light (Home rows and the light's
 * sheet). It only offers what the light's capabilities say:
 * - stepped lights (infrared remotes, RF ceiling lights) snap to their supported levels and
 *   send once, on release, so dragging never queues a burst of one-way commands;
 * - continuous lights (the Bluetooth strip) follow the finger, throttled by usePatchSender
 *   (one command per 150 ms at most), and the final value is always sent.
 * An unknown brightness shows a dash, never a guessed number. Setting brightness on a light
 * that is off turns it on (StatePatch rule), so the slider stays usable while off.
 */
import { useRef } from 'react'
import { FillSlider } from '../components/controls/FillSlider'
import type { Device, DeviceState, StatePatch } from '../contracts/schemas'
import { steppedValues } from '../sim/lightLogic'

type Send = (patch: StatePatch, final?: boolean) => void

/** A toggle remote in an unknown state cannot be driven safely: every command implies "on". */
export function controlsBlocked(device: Device, state: DeviceState): boolean {
  return device.capabilities.power.mode === 'toggle' && state.power === null && !state.pending
}

export function brightnessLevels(device: Device): number[] | undefined {
  const b = device.capabilities.brightness
  if (!b || b.mode !== 'stepped') return undefined
  return steppedValues(b.min, b.max, b.steps ?? 5)
}

export function BrightnessSlider({
  device,
  state,
  send,
  label,
}: {
  device: Device
  state: DeviceState
  send: Send
  label?: string
}) {
  const dirty = useRef(false)
  const caps = device.capabilities.brightness
  if (!caps) return null
  const levels = brightnessLevels(device)
  const shown = state.pending ? { ...state, ...state.pending.requested } : state
  const known = shown.brightness ?? null
  const on = shown.power === true
  const disabled = !state.online || controlsBlocked(device, state)
  const unchanged = (v: number) => on && v === known
  return (
    <FillSlider
      label={label ?? `${device.name} brightness`}
      value={known ?? caps.max}
      empty={known === null}
      min={caps.min}
      max={caps.max}
      values={levels}
      format={(v) => `${v}%`}
      disabled={disabled}
      inactive={!on}
      onInput={
        levels
          ? undefined
          : (v) => {
              if (!dirty.current && unchanged(v)) return
              dirty.current = true
              send({ brightness: v }, false)
            }
      }
      onCommit={(v) => {
        const sent = dirty.current
        dirty.current = false
        if (!sent && unchanged(v)) return
        send({ brightness: v })
      }}
    />
  )
}
