/**
 * Synthetic climate readings for the simulated HTS2 sensor. Deterministic for a given
 * time so history and live values agree. Not a model of the real room.
 */
function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

/** Smooth noise in [-1, 1] by interpolating hourly random values. */
function smoothNoise(tMs: number, salt: number): number {
  const h = tMs / 3_600_000
  const i = Math.floor(h)
  const f = h - i
  const a = hash(i * 31 + salt) * 2 - 1
  const b = hash((i + 1) * 31 + salt) * 2 - 1
  const s = f * f * (3 - 2 * f)
  return a + (b - a) * s
}

export interface ClimateOffset {
  temperatureC: number
  humidity: number
}

export function climateAt(tMs: number, offset: ClimateOffset = { temperatureC: 0, humidity: 0 }) {
  const d = new Date(tMs)
  const hourOfDay = d.getHours() + d.getMinutes() / 60
  const daily = Math.sin(((hourOfDay - 9) / 24) * 2 * Math.PI)
  const temperatureC = 20.6 + 1.4 * daily + 0.4 * smoothNoise(tMs, 1) + offset.temperatureC
  const humidity = 46 - 5 * daily + 3 * smoothNoise(tMs, 2) + offset.humidity
  return {
    temperatureC: Math.round(Math.min(60, Math.max(-20, temperatureC)) * 10) / 10,
    humidity: Math.round(Math.min(100, Math.max(0, humidity))),
  }
}

export function climateSeries(
  endMs: number,
  hours: number,
  stepMin: number,
  offset?: ClimateOffset,
) {
  const out: Array<{ at: number; temperatureC: number; humidity: number }> = []
  const step = stepMin * 60_000
  const start = endMs - hours * 3_600_000
  for (let t = Math.ceil(start / step) * step; t <= endMs; t += step)
    out.push({ at: t, ...climateAt(t, offset) })
  return out
}
