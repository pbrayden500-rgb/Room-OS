import { describe, expect, it } from 'vitest'
import { formatAgo, formatClock, formatTemp, formatWhen } from './format'

describe('format', () => {
  it('formats temperatures in the chosen unit', () => {
    expect(formatTemp(21.04, 'C')).toBe('21.0 °C')
    expect(formatTemp(20, 'F')).toBe('68.0 °F')
    expect(formatTemp(null)).toBe('—')
    expect(formatTemp(21.5, 'C', false)).toBe('21.5°')
  })

  it('formats 24 h and 12 h clocks', () => {
    const d = new Date(2026, 11, 7, 0, 5)
    expect(formatClock(d, '24h')).toBe('00:05')
    expect(formatClock(d, '12h')).toBe('12:05 AM')
    expect(formatClock(new Date(2026, 11, 7, 13, 30), '12h')).toBe('1:30 PM')
  })

  it('describes upcoming times and elapsed time', () => {
    const now = new Date(2026, 11, 7, 22, 0).getTime()
    expect(formatWhen(new Date(2026, 11, 7, 23, 30).getTime(), now)).toBe('Today 11:30 PM')
    expect(formatWhen(new Date(2026, 11, 8, 7, 0).getTime(), now, '24h')).toBe('Tomorrow 07:00')
    expect(formatWhen(new Date(2026, 11, 10, 7, 0).getTime(), now, '24h')).toBe('Thu 07:00')
    expect(formatAgo(new Date(now - 10_000).toISOString(), now)).toBe('just now')
    expect(formatAgo(new Date(now - 5 * 60_000).toISOString(), now)).toBe('5 min ago')
    expect(formatAgo(new Date(now - 3 * 3_600_000).toISOString(), now)).toBe('3 h ago')
  })
})
