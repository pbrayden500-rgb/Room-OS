import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetStorageForTests } from '../lib/storage'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { placeholderManifest } from './placeholderManifest'
import { RoomView } from './RoomView'

let api: SimApi

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
  resetStorageForTests()
  usePrefs.setState({ ...DEFAULT_PREFS })
  useRoom.getState().reset()
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  setApi(api)
  await useRoom.getState().connect(api)
  // These tests cover the legacy placeholder room and its CSS compositor; the bedroom's WebGL
  // compositor is covered by room/lit tests and the browser tests.
  useRoom.setState({ room: placeholderManifest() })
  // jsdom has no layout: give the room view a 900 × 600 box.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 900,
    bottom: 600,
    width: 900,
    height: 600,
    toJSON: () => ({}),
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  setApi(null)
})

async function renderRoom(onOpen = vi.fn()) {
  render(<RoomView selectedId={null} onOpen={onOpen} />)
  await act(async () => {
    await Promise.resolve()
  })
  return onOpen
}

describe('RoomView', () => {
  it('renders the artwork, one light layer per element and labelled hotspots', async () => {
    await renderRoom()
    const view = screen.getByRole('region', { name: 'Room view' })
    expect(view.querySelector('img.room-css__bg')).toHaveAttribute(
      'src',
      expect.stringContaining('front-night.webp'),
    )
    expect(view.querySelectorAll('.room-light')).toHaveLength(10)
    expect(
      screen.getByRole('button', { name: /^Under-bed LED strip, on, 55%, confirmed/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('Placeholder art')).toBeInTheDocument()
  })

  it('opens a light with a tap and toggles it with a long press', async () => {
    const onOpen = await renderRoom()
    const bed = screen.getByRole('button', { name: /^Under-bed LED strip/ })
    fireEvent.click(bed)
    expect(onOpen).toHaveBeenCalledWith('L06')

    const send = vi.spyOn(api, 'sendCommand')
    fireEvent.pointerDown(bed, { clientX: 5, clientY: 5, pointerType: 'touch' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })
    expect(send).toHaveBeenCalledWith({
      deviceId: 'L06',
      patch: { power: false },
      source: 'panel',
    })
  })

  it('does not toggle on long press when that option is off', async () => {
    usePrefs.setState({ longPressToggle: false })
    await renderRoom()
    const send = vi.spyOn(api, 'sendCommand')
    const bed = screen.getByRole('button', { name: /^Under-bed LED strip/ })
    fireEvent.pointerDown(bed, { clientX: 5, clientY: 5, pointerType: 'touch' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800)
    })
    expect(send).not.toHaveBeenCalled()
  })

  it('keeps touch targets in every hotspot mode', async () => {
    usePrefs.setState({ hotspotMode: 'hidden' })
    await renderRoom()
    expect(document.querySelector('[data-hotspots="hidden"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: /^Under-bed LED strip/ })).toBeInTheDocument()
  })

  it('switches to the list and back', async () => {
    await renderRoom()
    fireEvent.click(screen.getByRole('button', { name: 'Show list of lights' }))
    expect(screen.getByRole('list', { name: 'Lights in this room' })).toBeInTheDocument()
    expect(usePrefs.getState().roomView).toBe('list')
    fireEvent.click(screen.getByRole('button', { name: 'Show room image' }))
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('falls back to the list when the artwork cannot be loaded', async () => {
    await renderRoom()
    const img = document.querySelector('img.room-css__bg')!
    fireEvent.error(img)
    expect(screen.getByRole('status')).toHaveTextContent('could not be loaded')
    const list = screen.getByRole('list', { name: 'Lights in this room' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(9)
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }))
    expect(document.querySelector('img.room-css__bg')).not.toBeNull()
  })

  it('switches viewpoints', async () => {
    await renderRoom()
    fireEvent.click(screen.getByRole('button', { name: 'Corner' }))
    expect(usePrefs.getState().viewpointId).toBe('corner')
    expect(document.querySelector('img.room-css__bg')).toHaveAttribute(
      'src',
      expect.stringContaining('corner-night.webp'),
    )
  })
})
