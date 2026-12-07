/**
 * Colour helpers shared by the simulator and the room visualization
 * (ROOM_VISUALIZATION_PLAN.md §5).
 */
import type { Rgb } from '../contracts/schemas'

/** Kelvin → RGB anchor table from the visualization plan; values in between are interpolated. */
const KELVIN_TABLE: Array<[number, Rgb]> = [
  [1800, { r: 255, g: 130, b: 50 }],
  [2200, { r: 255, g: 150, b: 70 }],
  [2700, { r: 255, g: 167, b: 87 }],
  [3000, { r: 255, g: 180, b: 107 }],
  [4000, { r: 255, g: 209, b: 163 }],
  [5000, { r: 255, g: 228, b: 206 }],
  [6500, { r: 255, g: 249, b: 253 }],
]

export function kelvinToRgb(k: number): Rgb {
  const first = KELVIN_TABLE[0]!
  const last = KELVIN_TABLE[KELVIN_TABLE.length - 1]!
  if (k <= first[0]) return { ...first[1] }
  if (k >= last[0]) return { ...last[1] }
  for (let i = 1; i < KELVIN_TABLE.length; i++) {
    const [k1, c1] = KELVIN_TABLE[i]!
    const [k0, c0] = KELVIN_TABLE[i - 1]!
    if (k <= k1) {
      const t = (k - k0) / (k1 - k0)
      return {
        r: Math.round(c0.r + (c1.r - c0.r) * t),
        g: Math.round(c0.g + (c1.g - c0.g) * t),
        b: Math.round(c0.b + (c1.b - c0.b) * t),
      }
    }
  }
  return { ...last[1] }
}

/** Perceptual brightness → overlay intensity: 0.15 + 0.85 × (b/100)^0.75 (0 when off). */
export function intensityFor(brightness: number): number {
  if (brightness <= 0) return 0
  return 0.15 + 0.85 * Math.pow(Math.min(100, brightness) / 100, 0.75)
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1]!, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function rgbCss({ r, g, b }: Rgb, alpha = 1): string {
  return alpha >= 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${alpha})`
}

/** HSV with h in [0, 360), s and v in [0, 1]. */
export function rgbToHsv({ r, g, b }: Rgb): { h: number; s: number; v: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

export function hsvToRgb(h: number, s: number, v: number): Rgb {
  const c = v * s
  const hh = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hh % 2) - 1))
  const sector: Array<[number, number, number]> = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ]
  const [r, g, b] = sector[Math.min(5, Math.floor(hh))]!
  const m = v - c
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  }
}

export function colorDistance(a: Rgb, b: Rgb): number {
  // Weighted Euclidean ("redmean") approximation of perceived difference.
  const rm = (a.r + b.r) / 2
  const dr = a.r - b.r
  const dg = a.g - b.g
  const db = a.b - b.b
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db)
}

/** Fixed name table used for spoken/assistant colour names (ACCESSIBILITY_SPECIFICATION §1.3). */
export const COLOR_NAMES: Array<{ name: string; rgb: Rgb }> = [
  { name: 'red', rgb: { r: 255, g: 30, b: 30 } },
  { name: 'orange', rgb: { r: 255, g: 120, b: 20 } },
  { name: 'amber', rgb: { r: 255, g: 160, b: 40 } },
  { name: 'yellow', rgb: { r: 255, g: 220, b: 40 } },
  { name: 'lime', rgb: { r: 160, g: 255, b: 40 } },
  { name: 'green', rgb: { r: 30, g: 220, b: 70 } },
  { name: 'mint', rgb: { r: 60, g: 255, b: 170 } },
  { name: 'teal', rgb: { r: 0, g: 190, b: 170 } },
  { name: 'cyan', rgb: { r: 0, g: 230, b: 255 } },
  { name: 'sky blue', rgb: { r: 60, g: 160, b: 255 } },
  { name: 'blue', rgb: { r: 30, g: 70, b: 255 } },
  { name: 'deep blue', rgb: { r: 20, g: 30, b: 160 } },
  { name: 'violet', rgb: { r: 140, g: 60, b: 255 } },
  { name: 'purple', rgb: { r: 170, g: 40, b: 220 } },
  { name: 'magenta', rgb: { r: 255, g: 30, b: 200 } },
  { name: 'pink', rgb: { r: 255, g: 110, b: 170 } },
  { name: 'warm white', rgb: { r: 255, g: 190, b: 120 } },
  { name: 'white', rgb: { r: 255, g: 250, b: 245 } },
]

export function nearestColorName(rgb: Rgb): string {
  let best = COLOR_NAMES[0]!
  let bestD = Infinity
  for (const c of COLOR_NAMES) {
    const d = colorDistance(rgb, c.rgb)
    if (d < bestD) {
      best = c
      bestD = d
    }
  }
  return best.name
}

export function colorByName(name: string): Rgb | null {
  const n = name.trim().toLowerCase()
  return COLOR_NAMES.find((c) => c.name === n)?.rgb ?? null
}
