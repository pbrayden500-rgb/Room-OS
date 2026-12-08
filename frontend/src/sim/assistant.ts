/**
 * Rule-based simulated assistant (Phase 4). It turns a short request into validated
 * application actions from the whitelist in `contracts/assistant.ts`, and nothing else:
 * no shell, files, network or settings (CLAUDE.md §4). There is no AI service; the
 * matching below is plain text rules, so the reply is always labelled simulated.
 */
import type { AssistantAction } from '../contracts/assistant'
import type {
  ClimateReading,
  Device,
  DeviceState,
  Group,
  Rgb,
  Routine,
  RoutineAction,
  Scene,
} from '../contracts/schemas'
import { formatAgo, formatClock, formatTemp, type ClockFormat, type TempUnit } from '../lib/format'

export interface AssistantContext {
  devices: Device[]
  groups: Group[]
  scenes: Scene[]
  states: Record<string, DeviceState>
  climate: ClimateReading | null
  sensorOnline: boolean
  unit: TempUnit
  clock: ClockFormat
  nowMs: number
  newId: (prefix: string) => string
}

export interface ParsedIntent {
  actions: AssistantAction[]
  text: string
  suggestions: string[]
  /** True when the actions change more than one light by name or group (AI-04). */
  needsRun: boolean
}

export const SUGGESTIONS = [
  'Turn off all lights',
  'Turn on gaming mode',
  'Set my bed lights to blue',
  'Dim the room',
  'What is the room temperature?',
  'Create a nighttime routine',
]

export const CAN_DO =
  'I can turn lights on or off, run a scene, change a light’s colour or brightness, dim or brighten the room, tell you the room climate and which lights are on, and draft a routine for you to review. I can’t run commands, change settings or reach the network.'

const COLOURS: Array<{ words: string[]; rgb: Rgb; white?: number }> = [
  { words: ['warm white'], rgb: { r: 255, g: 180, b: 110 }, white: 2700 },
  { words: ['cool white', 'daylight'], rgb: { r: 255, g: 255, b: 255 }, white: 6000 },
  { words: ['white'], rgb: { r: 255, g: 255, b: 255 }, white: 4000 },
  { words: ['red'], rgb: { r: 255, g: 0, b: 0 } },
  { words: ['orange'], rgb: { r: 255, g: 96, b: 0 } },
  { words: ['amber'], rgb: { r: 255, g: 150, b: 20 } },
  { words: ['yellow'], rgb: { r: 255, g: 220, b: 0 } },
  { words: ['green'], rgb: { r: 0, g: 255, b: 0 } },
  { words: ['mint'], rgb: { r: 0, g: 255, b: 140 } },
  { words: ['teal', 'cyan'], rgb: { r: 0, g: 255, b: 255 } },
  { words: ['sky blue', 'light blue'], rgb: { r: 0, g: 140, b: 255 } },
  { words: ['blue'], rgb: { r: 0, g: 0, b: 255 } },
  { words: ['violet'], rgb: { r: 130, g: 0, b: 255 } },
  { words: ['purple', 'magenta'], rgb: { r: 200, g: 0, b: 255 } },
  { words: ['pink'], rgb: { r: 255, g: 0, b: 140 } },
]

/** Requests outside the whitelist are refused outright, before any matching. */
const OUT_OF_SCOPE =
  /\b(shell|terminal|command line|sudo|bash|script|exec|execute|eval|ssh|password|passcode|pin|wi-?fi|network|port|router|install|update|reboot|restart|shut ?down|factory|reset|delete|remove|erase|settings?|file|files|download|upload|camera|unlock)\b|rm -/

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9%:' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(hey |ok |okay )?(room ?os )?/, '')
    .replace(/^(please |can you |could you |would you |will you )+/, '')
    .replace(/ please$/, '')
    .trim()
}

const has = (t: string, phrase: string) =>
  new RegExp(`(^|[^a-z])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`).test(t)

function findColour(t: string) {
  for (const c of COLOURS) for (const w of c.words) if (has(t, w)) return { ...c, word: w }
  return null
}

function percentIn(t: string): number | null {
  const m = /(\d{1,3}) ?(%|percent)/.exec(t)
  if (!m) return null
  return Math.max(1, Math.min(100, Number(m[1])))
}

function powerIn(t: string): boolean | null {
  if (/\b(off|out)\b/.test(t)) return false
  if (/\bon\b/.test(t)) return true
  return null
}

interface Match {
  start: number
  end: number
  deviceIds: string[]
  label: string
  group: boolean
}

/** Devices and groups named in the text; a match inside a longer match is dropped. */
export function findTargets(t: string, devices: Device[], groups: Group[]): Match[] {
  const found: Match[] = []
  const add = (phrase: string, ids: string[], label: string, group: boolean) => {
    const p = phrase.toLowerCase().trim()
    if (p.length < 3) return
    const re = new RegExp(`(^|[^a-z])(${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})($|[^a-z])`, 'g')
    for (const m of t.matchAll(re)) {
      const start = (m.index ?? 0) + m[1]!.length
      found.push({ start, end: start + p.length, deviceIds: ids, label, group })
    }
  }
  for (const d of devices) {
    add(d.name, [d.id], d.name, false)
    for (const a of d.aliases) add(a, [d.id], d.name, false)
  }
  for (const g of groups) {
    add(g.name, g.deviceIds, g.name, true)
    add(`${g.name} lights`, g.deviceIds, g.name, true)
  }
  const kept = found.filter(
    (m) =>
      !found.some(
        (o) => o !== m && o.start <= m.start && o.end >= m.end && o.end - o.start > m.end - m.start,
      ),
  )
  const seen = new Set<string>()
  return kept.filter((m) => {
    const key = `${m.label}:${m.deviceIds.join(',')}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function findScene(t: string, scenes: Scene[]): Scene | null {
  const byLength = [...scenes].sort((a, b) => b.name.length - a.name.length)
  return byLength.find((s) => has(t, s.name.toLowerCase())) ?? null
}

const DAYS_ALL = [0, 1, 2, 3, 4, 5, 6]

function timeIn(t: string): string | null {
  const m = /\bat (\d{1,2})(?::(\d{2}))? ?(am|pm)?\b/.exec(t)
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  if (m[3] === 'pm' && h < 12) h += 12
  if (m[3] === 'am' && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min - (min % 5)).padStart(2, '0')}`
}

function draftRoutine(t: string, ctx: AssistantContext): { routine: Routine; text: string } {
  const named = /(?:^|\s)(?:(?:a|an|my|the)\s)?([a-z-]+(?:\s[a-z-]+)?)\sroutine\b/.exec(t)?.[1]
  const word = named?.replace(/^(new|create|make|add|set up|setup|build)\s*/, '').trim()
  const name = word ? word.charAt(0).toUpperCase() + word.slice(1) : 'New routine'
  const night = /night|bed|sleep|evening/.test(t)
  const morning = /morning|wake|sunrise/.test(t)
  const time = timeIn(t) ?? (night ? '22:30' : morning ? '07:00' : '21:00')
  const days = /weekday/.test(t) ? [1, 2, 3, 4, 5] : /weekend/.test(t) ? [0, 6] : DAYS_ALL
  const want = night ? 'sleep' : morning ? 'morning' : null
  const scene = want ? ctx.scenes.find((s) => s.name.toLowerCase() === want) : undefined
  const actions: RoutineAction[] = scene
    ? [{ type: 'scene', sceneId: scene.id }]
    : [{ type: 'allOff' }]
  const at = new Date(ctx.nowMs).toISOString()
  const routine: Routine = {
    id: ctx.newId('routine'),
    name: name.slice(0, 40),
    enabled: true,
    trigger: { type: 'time', time, days },
    conditions: [],
    actions,
    options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
    createdAt: at,
    updatedAt: at,
  }
  const hh = formatClock(new Date(`2000-01-01T${time}:00`), ctx.clock)
  const what = scene ? `run the scene “${scene.name}”` : 'turn all lights off'
  const when = days.length === 7 ? 'every day' : days.length === 5 ? 'on weekdays' : 'at weekends'
  return {
    routine,
    text: `Here is a draft routine “${routine.name}”: ${when} at ${hh}, ${what}. Nothing is saved until you review and save it.`,
  }
}

function climateText(ctx: AssistantContext): string {
  const r = ctx.climate
  if (!r) return 'The climate sensor is offline, so I have no reading.'
  const age = formatAgo(r.at, ctx.nowMs)
  const src = r.simulated ? 'simulated sensor' : 'sensor'
  return `The room is ${formatTemp(r.temperatureC, ctx.unit)} with ${Math.round(r.humidity)} % humidity (${src}, ${age}).`
}

function lightsText(ctx: AssistantContext): string {
  const on = ctx.devices.filter((d) => ctx.states[d.id]?.power === true)
  const unknown = ctx.devices.filter((d) => ctx.states[d.id]?.power === null)
  const offline = ctx.devices.filter((d) => ctx.states[d.id]?.online === false)
  const parts = [
    on.length === 0
      ? 'No lights are on'
      : `${on.length} of ${ctx.devices.length} ${ctx.devices.length === 1 ? 'light is' : 'lights are'} on: ${on.map((d) => d.name).join(', ')}`,
  ]
  if (unknown.length)
    parts.push(`${unknown.length} unknown (${unknown.map((d) => d.name).join(', ')})`)
  if (offline.length) parts.push(`${offline.length} offline`)
  return `${parts.join('; ')}. Infrared and RF lights are assumed: they cannot report back.`
}

const reply = (
  text: string,
  actions: AssistantAction[] = [],
  needsRun = false,
  suggestions: string[] = [],
): ParsedIntent => ({ actions, text, suggestions, needsRun })

export function parseIntent(raw: string, ctx: AssistantContext): ParsedIntent {
  const t = normalize(raw)
  if (!t) return reply('Say something for me to do.', [], false, SUGGESTIONS)

  if (OUT_OF_SCOPE.test(t))
    return reply(`I can’t do that here. ${CAN_DO}`, [], false, SUGGESTIONS.slice(0, 4))

  if (/^(help|hi|hello|hey)$|what can you do|how do (i|you)/.test(t))
    return reply(CAN_DO, [], false, SUGGESTIONS)

  if (/\broutine\b/.test(t)) {
    const d = draftRoutine(t, ctx)
    return reply(d.text, [{ type: 'draftRoutine', routine: d.routine }])
  }

  const asks = /^(what|what's|whats|how|is|are|which|tell me)\b/.test(t) || raw.trim().endsWith('?')
  if (asks && /\b(temperature|temp|warm|hot|cold|humid|humidity|climate)\b/.test(t))
    return reply(climateText(ctx), [{ type: 'queryClimate' }])
  if (asks && /\blights?\b|\bon\b/.test(t)) return reply(lightsText(ctx), [{ type: 'queryLights' }])

  const targets = findTargets(t, ctx.devices, ctx.groups)
  const scene = findScene(t, ctx.scenes)
  const colour = findColour(t)
  const pct = percentIn(t)
  const dim = /\b(dim|dimmer|darker|lower)\b/.test(t)
  const bright = /\b(brighten|brighter|full brightness|max brightness|raise)\b/.test(t)
  const power = powerIn(t)

  if (scene && targets.length === 0 && !colour)
    return reply(`Running the scene “${scene.name}”.`, [
      { type: 'activateScene', sceneId: scene.id },
    ])

  if (targets.length > 0) {
    const ids = [...new Set(targets.flatMap((m) => m.deviceIds))]
    const names = targets.map((m) => m.label).join(' and ')
    const actions: AssistantAction[] = []
    const skipped: string[] = []
    for (const id of ids) {
      const d = ctx.devices.find((x) => x.id === id)!
      const caps = d.capabilities
      if (colour) {
        if (colour.white && caps.colorTemp)
          actions.push({ type: 'setDevice', deviceId: id, patch: { colorTemp: colour.white } })
        else if (caps.color)
          actions.push({ type: 'setDevice', deviceId: id, patch: { color: colour.rgb } })
        else skipped.push(`${d.name} cannot show colours`)
      } else if (pct !== null || dim || bright) {
        if (!caps.brightness) {
          skipped.push(`${d.name} has no brightness control`)
          continue
        }
        const level = pct ?? (dim ? 30 : 100)
        actions.push({ type: 'setDevice', deviceId: id, patch: { brightness: level } })
      } else if (power !== null) {
        actions.push({ type: 'setDevice', deviceId: id, patch: { power } })
      }
    }
    const note = skipped.length ? ` ${skipped.join('; ')}.` : ''
    if (actions.length === 0)
      return reply(
        skipped.length
          ? `I can’t do that:${note}`
          : `What should I do with ${names}? For example “turn ${names.toLowerCase()} off” or “set ${names.toLowerCase()} to 50 %”.`,
        [],
        false,
        [`Turn ${names.toLowerCase()} off`, `Set ${names.toLowerCase()} to 50 %`],
      )
    const what = colour
      ? colour.word
      : pct !== null
        ? `${pct} %`
        : dim
          ? '30 %'
          : bright
            ? 'full brightness'
            : power
              ? 'on'
              : 'off'
    const multi = actions.length > 1
    return reply(
      multi
        ? `${names}: ${what} (${actions.length} lights).${note} This changes more than one light, so it waits for Run.`
        : `Sending to ${names}: ${what}.${note}`,
      actions,
      multi,
    )
  }

  if (dim || bright || (pct !== null && /\b(room|lights|brightness|everything)\b/.test(t))) {
    const level = pct ?? (dim ? 30 : 100)
    return reply(`Setting every light that is on to ${level} %.`, [
      { type: 'setRoomBrightness', brightness: level },
    ])
  }

  if (power !== null && /\b(all|every|everything|lights?|room)\b/.test(t))
    return reply(`Sending “${power ? 'on' : 'off'}” to every light.`, [
      { type: 'allLights', power },
    ])

  if (scene)
    return reply(`Running the scene “${scene.name}”.`, [
      { type: 'activateScene', sceneId: scene.id },
    ])

  return reply('I didn’t understand that. Try one of these:', [], false, SUGGESTIONS)
}

/** One line describing a proposed action before it runs. */
export function proposalText(a: AssistantAction, devices: Device[]): string {
  const name = (id: string) => devices.find((d) => d.id === id)?.name ?? id
  switch (a.type) {
    case 'setDevice': {
      const p = a.patch
      const what = p.color
        ? 'colour'
        : p.colorTemp !== undefined
          ? `white ${p.colorTemp} K`
          : p.brightness !== undefined
            ? `brightness ${p.brightness} %`
            : p.power === false
              ? 'off'
              : 'on'
      return `${name(a.deviceId)}: ${what}`
    }
    case 'allLights':
      return `All lights ${a.power ? 'on' : 'off'}`
    case 'setRoomBrightness':
      return `Lights that are on: ${a.brightness} %`
    case 'activateScene':
      return 'Run a scene'
    default:
      return a.type
  }
}
