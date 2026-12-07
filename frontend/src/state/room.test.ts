import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SimApi } from '../sim/SimApi'
import { useRoom } from './room'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 7, 12, 0) })
  useRoom.getState().reset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('room store', () => {
  it('loads the snapshot and follows events from the RoomApi', async () => {
    const api = new SimApi({ persist: false, timers: false, seed: 3 })
    const unsubscribe = await useRoom.getState().connect(api)
    let s = useRoom.getState()
    expect(s.status).toBe('ready')
    expect(s.devices).toHaveLength(7)
    expect(s.states['L-04']?.power).toBe(false)

    await api.sendCommand({ deviceId: 'L-04', patch: { power: true }, source: 'panel' })
    expect(useRoom.getState().states['L-04']?.pending).not.toBeNull()
    await vi.advanceTimersByTimeAsync(3000)
    s = useRoom.getState()
    expect(s.states['L-04']).toMatchObject({ power: true, confidence: 'assumed', pending: null })
    expect(s.results['L-04']?.status).toBe('assumed')
    expect(s.activity[0]?.event.type).toBe('command')

    await api.updateDevice('L-04', { name: 'Big light' })
    expect(useRoom.getState().devices.find((d) => d.id === 'L-04')?.name).toBe('Big light')

    unsubscribe()
    await api.updateDevice('L-04', { name: 'Other' })
    expect(useRoom.getState().devices.find((d) => d.id === 'L-04')?.name).toBe('Big light')
  })

  it('records a start-up failure as an error state', async () => {
    const api = new SimApi({ persist: false, timers: false })
    vi.spyOn(api, 'connect').mockRejectedValue(new Error('Backend unreachable'))
    await useRoom.getState().connect(api)
    expect(useRoom.getState()).toMatchObject({ status: 'error', error: 'Backend unreachable' })
  })
})
