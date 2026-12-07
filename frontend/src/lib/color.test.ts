import { describe, expect, it } from 'vitest'
import {
  colorByName,
  colorDistance,
  hexToRgb,
  hsvToRgb,
  intensityFor,
  kelvinToRgb,
  nearestColorName,
  rgbToHex,
  rgbToHsv,
} from './color'

describe('colour helpers', () => {
  it('maps Kelvin anchors exactly and interpolates between them', () => {
    expect(kelvinToRgb(2700)).toEqual({ r: 255, g: 167, b: 87 })
    expect(kelvinToRgb(1000)).toEqual({ r: 255, g: 130, b: 50 })
    expect(kelvinToRgb(9000)).toEqual({ r: 255, g: 249, b: 253 })
    const mid = kelvinToRgb(3500)
    expect(mid.g).toBeGreaterThan(180)
    expect(mid.g).toBeLessThan(209)
  })

  it('uses the perceptual brightness curve and is 0 when off', () => {
    expect(intensityFor(0)).toBe(0)
    expect(intensityFor(100)).toBeCloseTo(1, 5)
    expect(intensityFor(1)).toBeGreaterThan(0.15)
    expect(intensityFor(50)).toBeCloseTo(0.15 + 0.85 * Math.pow(0.5, 0.75), 6)
  })

  it('round-trips hex and HSV', () => {
    expect(rgbToHex({ r: 232, g: 154, b: 66 })).toBe('#e89a42')
    expect(hexToRgb('#E89A42')).toEqual({ r: 232, g: 154, b: 66 })
    expect(hexToRgb('nope')).toBeNull()
    for (const c of [
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 200, b: 180 },
      { r: 130, g: 0, b: 255 },
      { r: 12, g: 34, b: 56 },
    ]) {
      const { h, s, v } = rgbToHsv(c)
      const back = hsvToRgb(h, s, v)
      expect(colorDistance(back, c)).toBeLessThan(3)
    }
  })

  it('names colours for speech and assistant use', () => {
    expect(nearestColorName({ r: 0, g: 0, b: 255 })).toBe('blue')
    expect(nearestColorName({ r: 255, g: 0, b: 0 })).toBe('red')
    expect(colorByName(' Blue ')).toEqual({ r: 30, g: 70, b: 255 })
    expect(colorByName('chartreuse')).toBeNull()
  })
})
