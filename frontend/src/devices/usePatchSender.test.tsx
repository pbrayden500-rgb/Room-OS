import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as actions from '../state/actions'
import { THROTTLE_MS, usePatchSender } from './usePatchSender'

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('usePatchSender', () => {
  it('throttles values while dragging and always sends the final value', () => {
    const send = vi.spyOn(actions, 'sendPatch').mockResolvedValue(true)
    const { result } = renderHook(() => usePatchSender('L-03'))
    result.current.send({ brightness: 10 }, false) // leading edge: sent
    result.current.send({ brightness: 20 }, false) // throttled
    result.current.send({ brightness: 30 }, false) // replaces 20
    expect(send).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(THROTTLE_MS)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[1]![1]).toEqual({ brightness: 30 })
    result.current.send({ brightness: 31 }, false)
    result.current.send({ brightness: 40 }) // release: sent at once
    expect(send.mock.calls.at(-1)![1]).toEqual({ brightness: 40 })
    vi.advanceTimersByTime(1000)
    expect(send.mock.calls.at(-1)![1]).toEqual({ brightness: 40 })
  })
})
