/** Display formatting that follows the owner's unit settings. */

export type TempUnit = 'C' | 'F'
export type ClockFormat = '12h' | '24h'

export function cToF(c: number): number {
  return (c * 9) / 5 + 32
}

/** °F to °C, rounded to one decimal. */
export function fToC(f: number): number {
  return Math.round((((f - 32) * 5) / 9) * 10) / 10
}

export function formatTemp(
  c: number | null | undefined,
  unit: TempUnit = 'F',
  withUnit = true,
): string {
  if (c === null || c === undefined || !Number.isFinite(c)) return '—'
  const v = unit === 'F' ? cToF(c) : c
  return `${v.toFixed(1)}${withUnit ? ` °${unit}` : '°'}`
}

export function formatClock(d: Date, clock: ClockFormat = '12h'): string {
  if (clock === '24h') {
    const p = (n: number) => String(n).padStart(2, '0')
    return `${p(d.getHours())}:${p(d.getMinutes())}`
  }
  const h = d.getHours() % 12 || 12
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "Today 07:00", "Tomorrow 07:00" or "Mon 07:00". */
export function formatWhen(ms: number, now: number, clock: ClockFormat = '12h'): string {
  const d = new Date(ms)
  const n = new Date(now)
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOf(d) - startOf(n)) / 86_400_000)
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : DAYS[d.getDay()]
  return `${day} ${formatClock(d, clock)}`
}

/** "just now", "5 min ago", "2 h ago", "3 d ago". */
export function formatAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 45) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86_400)} d ago`
}
