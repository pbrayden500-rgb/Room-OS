/**
 * Pure helpers for scenes: tile colours, plain-language summaries, whether a scene is
 * what the room currently shows, capturing the room as a scene, and the synthetic
 * state the scene editor previews. No React, no API calls.
 */
import type { Device, DeviceState, Rgb, Scene, SceneAction, StatePatch } from '../contracts/schemas'
import { colorDistance, kelvinToRgb, nearestColorName } from '../lib/color'
import { applyToState, displayColor, normalizePatch } from '../sim/lightLogic'

/** Colours for a scene tile's gradient, brightest first (at most three). */
export function sceneColors(scene: Scene, devices: Device[]): Rgb[] {
  const lit: Array<{ c: Rgb; b: number }> = []
  for (const a of scene.actions) {
    if (!a.patch.power) continue
    const d = devices.find((x) => x.id === a.deviceId)
    if (!d) continue
    const c =
      a.patch.color ?? (a.patch.colorTemp ? kelvinToRgb(a.patch.colorTemp) : kelvinToRgb(2700))
    lit.push({ c, b: a.patch.brightness ?? 70 })
  }
  lit.sort((x, y) => y.b - x.b)
  const out: Rgb[] = []
  for (const { c } of lit) {
    if (out.every((o) => colorDistance(o, c) > 12)) out.push(c)
    if (out.length === 3) break
  }
  return out
}

/** Short summary of one action, e.g. "Off", "On · 80% · 4000 K", "On · blue · 25%". */
export function actionText(device: Device, patch: StatePatch): string {
  if (patch.power === false) return 'Off'
  const parts = ['On']
  if (patch.effect) {
    const e = device.capabilities.effects?.list.find((x) => x.id === patch.effect)
    parts.push(e?.name ?? patch.effect)
  } else if (patch.color) parts.push(nearestColorName(patch.color).toLowerCase())
  if (patch.brightness !== undefined) parts.push(`${patch.brightness}%`)
  if (patch.colorTemp !== undefined && !patch.effect) parts.push(`${patch.colorTemp} K`)
  return parts.join(' · ')
}

/** Summary for a tile: "All off", "3 on · 4 off", "5 lights on". */
export function sceneSummary(scene: Scene): string {
  const on = scene.actions.filter((a) => a.patch.power !== false).length
  const off = scene.actions.length - on
  if (on === 0) return 'All off'
  if (off === 0) return `${on} ${on === 1 ? 'light' : 'lights'} on`
  return `${on} on · ${off} off`
}

/** What ROOM OS believes the light shows, including a command still in flight. */
function shownState(s: DeviceState): DeviceState {
  return s.pending ? applyToState(s, s.pending.requested) : s
}

/** True when the believed state of a light matches one scene action. */
export function actionMatches(device: Device, state: DeviceState, patch: StatePatch): boolean {
  const s = shownState(state)
  if (s.power === null) return false
  if (patch.power !== undefined && s.power !== patch.power) return false
  if (patch.power === false) return true
  const stepped = device.capabilities.brightness?.mode === 'stepped'
  if (patch.brightness !== undefined) {
    if (s.brightness === null) return false
    if (Math.abs(s.brightness - patch.brightness) > (stepped ? 10 : 3)) return false
  }
  if (patch.effect) return s.mode === 'effect' && s.effect === patch.effect
  if (patch.color) {
    if (s.mode !== 'color' || !s.color) return false
    if (colorDistance(s.color, patch.color) > 8) return false
  }
  if (patch.colorTemp !== undefined) {
    if (s.mode !== 'white' || s.colorTemp === null) return false
    if (Math.abs(s.colorTemp - patch.colorTemp) > 150) return false
  }
  return true
}

/**
 * A scene is active when every online light it includes matches it. Offline lights
 * are ignored (they cannot be checked); at least one light must match.
 */
export function sceneIsActive(
  scene: Scene,
  devices: Device[],
  states: Record<string, DeviceState>,
): boolean {
  let checked = 0
  for (const a of scene.actions) {
    const d = devices.find((x) => x.id === a.deviceId)
    const s = states[a.deviceId]
    if (!d || !s || !s.online) continue
    if (!actionMatches(d, s, a.patch)) return false
    checked++
  }
  return checked > 0
}

/** The patch that reproduces what a light shows now, or null if its state is not known. */
export function patchFromState(device: Device, state: DeviceState): StatePatch | null {
  const s = shownState(state)
  if (!s.online || s.power === null) return null
  if (!s.power) return { power: false }
  const caps = device.capabilities
  const patch: StatePatch = { power: true }
  if (caps.brightness && s.brightness !== null) patch.brightness = s.brightness
  if (s.mode === 'effect' && caps.effects?.list.some((e) => e.id === s.effect))
    patch.effect = s.effect!
  else if (s.mode === 'color' && s.color && caps.color) patch.color = { ...s.color }
  else if (s.mode === 'white' && s.colorTemp !== null && caps.colorTemp)
    patch.colorTemp = s.colorTemp
  return patch
}

/** "Capture current room": every light whose state is known, as it is now. */
export function captureActions(
  devices: Device[],
  states: Record<string, DeviceState>,
): { actions: SceneAction[]; skipped: Device[] } {
  const actions: SceneAction[] = []
  const skipped: Device[] = []
  for (const d of devices) {
    const s = states[d.id]
    const patch = s ? patchFromState(d, s) : null
    if (patch) actions.push({ deviceId: d.id, patch })
    else skipped.push(d)
  }
  return { actions, skipped }
}

/** Default settings when a light is added to a scene: what it shows now, or simply on. */
export function defaultPatch(device: Device, state: DeviceState | undefined): StatePatch {
  const now = state ? patchFromState(device, state) : null
  if (now?.power) return now
  const b = device.capabilities.brightness
  return b ? { power: true, brightness: b.max } : { power: true }
}

/**
 * Merges a control change into a scene action, keeping colour, white and effect
 * exclusive (as the light does) and snapping to what the device supports.
 */
export function mergePatch(device: Device, current: StatePatch, change: StatePatch): StatePatch {
  const next: StatePatch = { ...current, ...change }
  if (change.color) {
    delete next.colorTemp
    delete next.effect
  }
  if (change.colorTemp !== undefined) {
    delete next.color
    delete next.effect
  }
  if (change.effect) {
    delete next.color
    delete next.colorTemp
  }
  if (change.effect === null) delete next.effect
  if (change.power === false) return { power: false }
  if (change.power === undefined && next.power !== false) next.power = true
  const n = normalizePatch(device, next)
  return n.ok ? { ...n.patch, ...(next.power === false ? { power: false } : {}) } : next
}

/** A believed state that shows one scene action, for the editor's controls and preview. */
export function stateForAction(device: Device, patch: StatePatch | null, at: string): DeviceState {
  const caps = device.capabilities
  const base: DeviceState = {
    deviceId: device.id,
    online: true,
    power: false,
    brightness: caps.brightness?.max ?? null,
    mode: caps.colorTemp ? 'white' : caps.color ? 'color' : null,
    color: caps.color ? { r: 255, g: 180, b: 110 } : null,
    colorTemp: caps.colorTemp ? (caps.colorTemp.presets?.[0] ?? caps.colorTemp.minK) : null,
    effect: null,
    confidence: 'confirmed',
    source: 'panel',
    updatedAt: at,
    pending: null,
    lastError: null,
  }
  return patch ? applyToState(base, patch) : base
}

/** The colour an action shows (for row swatches). */
export function actionColor(device: Device, patch: StatePatch): Rgb {
  return displayColor(stateForAction(device, patch, new Date(0).toISOString()))
}

/** Validates a scene before saving: returns a message, or null if it can be saved. */
export function validateScene(scene: Scene, others: Scene[]): string | null {
  const name = scene.name.trim()
  if (!name) return 'Give the scene a name.'
  if (name.length > 40) return 'Use a shorter name (40 characters at most).'
  if (others.some((s) => s.id !== scene.id && s.name.trim().toLowerCase() === name.toLowerCase()))
    return `A scene called “${name}” already exists.`
  if (scene.actions.length === 0) return 'Include at least one light.'
  return null
}
