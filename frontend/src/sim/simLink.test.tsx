import { act, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppShell } from '../app/AppShell'
import { ApiError } from '../contracts/api'
import { resetStorageForTests } from '../lib/storage'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { useRoom } from '../state/room'
import { SimApi } from './SimApi'
import { OFFLINE_MESSAGE, withSimLink } from './simLink'

let sim: SimApi
let api: SimApi

beforeEach(async () => {
  resetStorageForTests()
  useRoom.getState().reset()
  useNotices.setState({ items: [] })
  sim = new SimApi({ persist: false, timers: false, seed: 5, latencyScale: 0 })
  sim.sim.completeDemoSetup()
  api = withSimLink(sim)
  setApi(api)
  await useRoom.getState().connect(api)
})

afterEach(() => setApi(null))

describe('simulated link to ROOM OS', () => {
  it('fails requests with "offline" while the link is down, and works again after', async () => {
    api.sim.setLink(false)
    expect(api.link).toBe('offline')
    const failure = await api
      .sendCommand({ deviceId: 'L-03', patch: { power: true }, source: 'desktop' })
      .catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(ApiError)
    expect((failure as ApiError).code).toBe('offline')
    expect((failure as ApiError).message).toBe(OFFLINE_MESSAGE)
    api.sim.setLink(true)
    const ack = await api.sendCommand({
      deviceId: 'L-03',
      patch: { power: true },
      source: 'desktop',
    })
    expect(ack.deviceId).toBe('L-03')
  })

  it('stops delivering events while down and reloads everything when it returns', async () => {
    act(() => api.sim.setLink(false))
    expect(useRoom.getState().link).toBe('offline')
    expect(useRoom.getState().linkLostAt).not.toBeNull()
    // The room changes while this screen cannot hear about it.
    act(() => api.sim.setFault('L-05', { offline: true }))
    expect(useRoom.getState().states['L-05']?.online).toBe(true)
    await act(async () => {
      api.sim.setLink(true)
      await Promise.resolve()
    })
    expect(useRoom.getState().link).toBe('online')
    expect(useRoom.getState().states['L-05']?.online).toBe(false)
  })

  it('keeps the simulator itself usable: internal calls ignore the link', async () => {
    api.sim.setLink(false)
    // getSim() callers reach SimControls through the proxy; they model the physical room.
    expect(() => api.sim.setSensorOnline(false)).not.toThrow()
    expect(api.sim.link()).toBe(false)
    api.sim.clearFaults()
    expect(api.sim.link()).toBe(true)
  })
})

describe('link banner', () => {
  function renderShell() {
    const router = createMemoryRouter(
      [{ path: '/', element: <AppShell />, children: [{ index: true, element: <p>Home</p> }] }],
      { initialEntries: ['/'] },
    )
    render(<RouterProvider router={router} />)
  }

  it('explains the lost link, retries on request and confirms the reconnection', async () => {
    renderShell()
    expect(screen.queryByRole('alert')).toBeNull()
    act(() => api.sim.setLink(false))
    const banner = screen.getByRole('alert')
    expect(banner).toHaveTextContent('Not connected to ROOM OS')
    expect(banner).toHaveTextContent(/Showing the last known state from \d/)

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/Still not connected/, {}, { timeout: 2000 })).toBeVisible()

    await act(async () => {
      api.sim.setLink(true)
      await Promise.resolve()
    })
    expect(screen.queryByText('Not connected to ROOM OS')).toBeNull()
    expect(useNotices.getState().items.map((n) => n.text)).toContain(
      'Connected to ROOM OS again. Everything is up to date.',
    )
  })
})
