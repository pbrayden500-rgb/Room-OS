import { act, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClimateReading } from '../contracts/schemas'
import { resetStorageForTests } from '../lib/storage'
import { cToF } from '../lib/format'
import { ClimateScreen } from '../screens/ClimateScreen'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useRoom } from '../state/room'
import { bandText, comfortIn, comfortOf, niceTicks, tableRows, timeTicks } from './climateModel'

describe('climate model', () => {
  it('makes clean ticks that cover the data', () => {
    expect(niceTicks(19.1, 24, 4)).toEqual({ domain: [18, 24], ticks: [18, 20, 22, 24] })
    expect(niceTicks(38, 60, 4).ticks).toEqual([30, 40, 50, 60])
    expect(niceTicks(5, 5).ticks.length).toBeGreaterThan(1)
  })

  it('places time ticks on local boundaries', () => {
    const end = new Date(2026, 11, 7, 21, 0).getTime()
    const day = timeTicks(end - 24 * 3_600_000, end, '24h', '24h')
    expect(day.map((t) => t.label)).toEqual(['00:00', '06:00', '12:00', '18:00'])
    const week = timeTicks(end - 7 * 24 * 3_600_000, end, '7d', '24h')
    expect(week).toHaveLength(7)
    expect(timeTicks(end - 30 * 24 * 3_600_000, end, '30d', '24h')[0]!.label).toMatch(/^\d+ [A-Z]/)
  })

  it('judges comfort and converts the range for °F', () => {
    expect(comfortOf('temperature', 18.5)).toBe('low')
    expect(comfortOf('temperature', 21)).toBe('ok')
    expect(comfortOf('humidity', 65)).toBe('high')
    expect(bandText('temperature', comfortIn('temperature', 'C'), 'C')).toBe('18.9–23.9 °C')
    expect(bandText('temperature', comfortIn('temperature', 'F'), 'F')).toBe('66–75 °F')
    expect(bandText('humidity', comfortIn('humidity', 'C'), 'C')).toBe('40–60 %')
  })

  it('samples one table row per hour, 6 h block or day', () => {
    const base = new Date(2026, 11, 7, 0, 0).getTime()
    const readings: ClimateReading[] = Array.from({ length: 144 }, (_, i) => ({
      sensorId: 'S-01',
      at: new Date(base + i * 10 * 60_000).toISOString(),
      temperatureC: 20,
      humidity: 45,
      simulated: true,
    }))
    expect(tableRows(readings, '24h')).toHaveLength(24)
    expect(tableRows(readings, '7d')).toHaveLength(4)
    expect(tableRows(readings, '30d')).toHaveLength(1)
  })
})

describe('climate screen', () => {
  let api: SimApi

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
    resetStorageForTests()
    useRoom.getState().reset()
    api = new SimApi({ persist: false, timers: false, seed: 5 })
    setApi(api)
    await useRoom.getState().connect(api)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    setApi(null)
  })

  const renderScreen = () => {
    const router = createMemoryRouter([{ path: '/climate', element: <ClimateScreen /> }], {
      initialEntries: ['/climate'],
    })
    render(<RouterProvider router={router} />)
  }
  const flush = () =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })

  it('shows the current values, the comfort state and that the data is simulated', async () => {
    renderScreen()
    await flush()
    const reading = useRoom.getState().climate!
    expect(screen.getByText(`${cToF(reading.temperatureC).toFixed(1)} °F`)).toBeInTheDocument()
    expect(screen.getAllByText('In comfort range').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Simulated').length).toBeGreaterThan(0)
    expect(screen.getByText(/^Over the last 24 hours, temperature ranged/)).toBeInTheDocument()
  })

  it('reads values from the keyboard and switches period and table view', async () => {
    renderScreen()
    await flush()
    const slider = screen.getByRole('slider', { name: /Climate history/ })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Latest · /))
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(slider).toHaveAttribute('aria-valuenow', '0')
    expect(slider.getAttribute('aria-valuetext')).toMatch(/^\d{1,2}:\d\d [AP]M · /)
    fireEvent.click(screen.getByRole('button', { name: '7 days' }))
    await flush()
    expect(screen.getByText(/^Over the last 7 days/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Table' }))
    const rows = screen.getAllByRole('row')
    expect(rows.length).toBeGreaterThan(20)
    expect(screen.getByRole('columnheader', { name: 'Humidity' })).toBeInTheDocument()
  })

  it('keeps the last reading when the sensor goes offline', async () => {
    renderScreen()
    await flush()
    const before = useRoom.getState().climate!
    act(() => api.sim.setSensorOnline(false))
    await flush()
    expect(screen.getByText(/Sensor offline\. Showing the last reading/)).toBeInTheDocument()
    expect(screen.getByText(`${cToF(before.temperatureC).toFixed(1)} °F`)).toBeInTheDocument()
    expect(screen.getByText('Offline')).toBeInTheDocument()
  })

  it('offers a retry when the history cannot load', async () => {
    const spy = vi.spyOn(api, 'getClimateHistory').mockRejectedValue(new Error('Timed out.'))
    renderScreen()
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('History unavailable')
    expect(screen.getByRole('alert')).toHaveTextContent('Timed out.')
    spy.mockRestore()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await flush()
    expect(screen.getByRole('slider', { name: /Climate history/ })).toBeInTheDocument()
  })
})
