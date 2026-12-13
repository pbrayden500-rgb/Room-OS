import { describe, expect, it } from 'vitest'
import { DEVICES } from '../sim/profiles'
import { orderLights } from './lightOrder'

describe('Home light order', () => {
  it('lists the poster lights left to right, where the first one stood', () => {
    const ids = orderLights(DEVICES, ['L09', 'L08', 'L07']).map((d) => d.id)
    expect(ids).toEqual(['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L09', 'L08', 'L07'])
  })

  it('keeps the inventory order without a poster group', () => {
    expect(orderLights(DEVICES, []).map((d) => d.id)).toEqual(DEVICES.map((d) => d.id))
  })

  it('ignores poster ids that are not lights here', () => {
    const some = DEVICES.filter((d) => d.id !== 'L08')
    const ids = orderLights(some, ['L09', 'L08', 'L07']).map((d) => d.id)
    expect(ids.slice(-2)).toEqual(['L09', 'L07'])
    expect(ids).toHaveLength(8)
  })
})
