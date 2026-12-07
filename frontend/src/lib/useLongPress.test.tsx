import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LONG_PRESS_MS, useLongPress } from './useLongPress'

function Probe(props: { onTap: () => void; onLongPress?: () => void }) {
  const { handlers, pressing } = useLongPress(props)
  return (
    <button type="button" {...handlers} data-pressing={pressing}>
      target
    </button>
  )
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useLongPress', () => {
  it('a short press is a tap', () => {
    const onTap = vi.fn()
    const onLongPress = vi.fn()
    render(<Probe onTap={onTap} onLongPress={onLongPress} />)
    const b = screen.getByRole('button')
    fireEvent.pointerDown(b, { clientX: 10, clientY: 10, pointerType: 'touch' })
    vi.advanceTimersByTime(200)
    fireEvent.pointerUp(b)
    fireEvent.click(b)
    expect(onTap).toHaveBeenCalledTimes(1)
    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('holding for 550 ms fires the long press and suppresses the click', () => {
    const onTap = vi.fn()
    const onLongPress = vi.fn()
    render(<Probe onTap={onTap} onLongPress={onLongPress} />)
    const b = screen.getByRole('button')
    fireEvent.pointerDown(b, { clientX: 10, clientY: 10, pointerType: 'touch' })
    expect(b).toHaveAttribute('data-pressing', 'true')
    vi.advanceTimersByTime(LONG_PRESS_MS - 1)
    expect(onLongPress).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onLongPress).toHaveBeenCalledTimes(1)
    fireEvent.pointerUp(b)
    fireEvent.click(b)
    expect(onTap).not.toHaveBeenCalled()
  })

  it('moving more than 10 px cancels the long press (scrolling, dragging)', () => {
    const onLongPress = vi.fn()
    render(<Probe onTap={vi.fn()} onLongPress={onLongPress} />)
    const b = screen.getByRole('button')
    fireEvent.pointerDown(b, { clientX: 10, clientY: 10, pointerType: 'touch' })
    fireEvent.pointerMove(b, { clientX: 10, clientY: 25 })
    vi.advanceTimersByTime(1000)
    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('keyboard activation is always a tap', () => {
    const onTap = vi.fn()
    render(<Probe onTap={onTap} onLongPress={vi.fn()} />)
    fireEvent.click(screen.getByRole('button'))
    expect(onTap).toHaveBeenCalledTimes(1)
  })

  it('without a long-press action a hold is just a tap', () => {
    const onTap = vi.fn()
    render(<Probe onTap={onTap} />)
    const b = screen.getByRole('button')
    fireEvent.pointerDown(b, { clientX: 10, clientY: 10, pointerType: 'touch' })
    vi.advanceTimersByTime(1000)
    fireEvent.pointerUp(b)
    fireEvent.click(b)
    expect(onTap).toHaveBeenCalledTimes(1)
  })
})
