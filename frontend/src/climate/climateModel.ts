/**
 * Pure helpers for the Climate screen (EN-01): comfort ranges, unit conversion, clean
 * axis ticks, time ticks and the table view's sampling.
 */
import type { ClimateReading } from '../contracts/schemas'
import { cToF, fToC, formatClock, type ClockFormat, type TempUnit } from '../lib/format'

/**
 * Default comfort ranges, decided by the owner (Q-31, 2026-12-08): 66–75 °F and 40–60 %
 * humidity. Temperature limits are kept in °F, the unit they were chosen in.
 */
export const COMFORT = {
  temperatureF: [66, 75] as const,
  humidity: [40, 60] as const,
}

export type Metric = 'temperature' | 'humidity'
export type RangeKey = '24h' | '7d' | '30d'

export const RANGES: Array<{ key: RangeKey; label: string; long: string; hours: number }> = [
  { key: '24h', label: '24 h', long: 'last 24 hours', hours: 24 },
  { key: '7d', label: '7 days', long: 'last 7 days', hours: 24 * 7 },
  { key: '30d', label: '30 days', long: 'last 30 days', hours: 24 * 30 },
]

export interface Point {
  t: number
  v: number
}

export function seriesOf(readings: ClimateReading[], metric: Metric, unit: TempUnit): Point[] {
  return readings.map((r) => ({
    t: Date.parse(r.at),
    v: metric === 'humidity' ? r.humidity : unit === 'F' ? cToF(r.temperatureC) : r.temperatureC,
  }))
}

export function comfortIn(metric: Metric, unit: TempUnit): readonly [number, number] {
  if (metric === 'humidity') return COMFORT.humidity
  const [lo, hi] = COMFORT.temperatureF
  return unit === 'F' ? [lo, hi] : [fToC(lo), fToC(hi)]
}

export type ComfortState = 'low' | 'ok' | 'high'

export function comfortOf(metric: Metric, valueC: number): ComfortState {
  const [lo, hi] = metric === 'humidity' ? COMFORT.humidity : COMFORT.temperatureF
  const v = metric === 'humidity' ? valueC : cToF(valueC)
  return v < lo ? 'low' : v > hi ? 'high' : 'ok'
}

export function comfortText(metric: Metric, state: ComfortState): string {
  if (state === 'ok') return 'In comfort range'
  if (metric === 'humidity') return state === 'low' ? 'Dry' : 'Humid'
  return state === 'low' ? 'Cool' : 'Warm'
}

export function formatValue(metric: Metric, v: number, unit: TempUnit, withUnit = true): string {
  if (metric === 'humidity') return `${Math.round(v)}${withUnit ? ' %' : ''}`
  return `${v.toFixed(1)}${withUnit ? ` °${unit}` : '°'}`
}

/** Whole numbers without decimals (axis ticks, comfort limits); others to one decimal. */
export function formatRound(metric: Metric, v: number, unit: TempUnit, withUnit = true): string {
  if (metric === 'humidity' || !Number.isInteger(Math.round(v * 10) / 10))
    return formatValue(metric, v, unit, withUnit)
  const n = String(Math.round(v))
  return withUnit ? `${n} °${unit}` : `${n}°`
}

/** "19–24 °C", "40–60 %". */
export function bandText(metric: Metric, band: readonly [number, number], unit: TempUnit): string {
  return `${formatRound(metric, band[0], unit, false).replace('°', '')}–${formatRound(metric, band[1], unit)}`
}

/**
 * A clean domain and ticks covering `lo..hi` with about `count` intervals, using steps
 * of 1, 2, 2.5 or 5 × 10^n.
 */
export function niceTicks(
  lo: number,
  hi: number,
  count = 4,
): { domain: [number, number]; ticks: number[] } {
  if (!(hi > lo)) {
    lo -= 1
    hi += 1
  }
  const raw = (hi - lo) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag) as number
  const start = Math.floor(lo / step) * step
  const end = Math.ceil(hi / step) * step
  const ticks: number[] = []
  for (let v = start; v <= end + step / 1e6; v += step) ticks.push(Math.round(v * 1e6) / 1e6)
  return { domain: [start, end], ticks }
}

/** The plotted domain: the data and the comfort band, so the band always shows. */
export function domainFor(points: Point[], band: readonly [number, number]) {
  const vs = points.map((p) => p.v)
  return niceTicks(Math.min(band[0], ...vs), Math.max(band[1], ...vs), 4)
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function dayMonth(d: Date): string {
  return `${d.getDate()} ${MONTH[d.getMonth()]}`
}

/** Time ticks at local boundaries: every 6 h (24 h), each midnight (7 d), each week (30 d). */
export function timeTicks(
  start: number,
  end: number,
  range: RangeKey,
  clock: ClockFormat,
): Array<{ t: number; label: string }> {
  const out: Array<{ t: number; label: string }> = []
  const d = new Date(start)
  if (range === '24h') {
    d.setMinutes(0, 0, 0)
    d.setHours(Math.ceil(d.getHours() / 6) * 6)
    if (d.getTime() < start) d.setHours(d.getHours() + 6)
    for (; d.getTime() <= end; d.setHours(d.getHours() + 6))
      out.push({ t: d.getTime(), label: formatClock(d, clock) })
    return out
  }
  d.setHours(24, 0, 0, 0)
  const stepDays = range === '7d' ? 1 : 7
  for (; d.getTime() <= end; d.setDate(d.getDate() + stepDays))
    out.push({ t: d.getTime(), label: range === '7d' ? DAY[d.getDay()]! : dayMonth(d) })
  return out
}

/** A reading's time as the tooltip and table show it. */
export function pointTime(t: number, range: RangeKey, clock: ClockFormat): string {
  const d = new Date(t)
  return range === '24h'
    ? formatClock(d, clock)
    : `${DAY[d.getDay()]} ${dayMonth(d)} ${formatClock(d, clock)}`
}

/** Readings for the table view: the first of each hour (24 h), 6 h block (7 d) or day (30 d). */
export function tableRows(readings: ClimateReading[], range: RangeKey): ClimateReading[] {
  const seen = new Set<string>()
  return readings.filter((r) => {
    const d = new Date(r.at)
    const day = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    const key =
      range === '24h'
        ? `${day}-${d.getHours()}`
        : range === '7d'
          ? `${day}-${Math.floor(d.getHours() / 6)}`
          : day
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function summaryOf(points: Point[]): { min: number; max: number; last: number } | null {
  if (points.length === 0) return null
  const vs = points.map((p) => p.v)
  return { min: Math.min(...vs), max: Math.max(...vs), last: vs[vs.length - 1]! }
}
