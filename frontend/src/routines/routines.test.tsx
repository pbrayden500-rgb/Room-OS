import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmHost } from '../components/ConfirmHost'
import { Toaster } from '../components/Toaster'
import type { Routine } from '../contracts/schemas'
import { resetStorageForTests } from '../lib/storage'
import { RoutineEditorScreen } from '../screens/RoutineEditorScreen'
import { RoutinesScreen } from '../screens/RoutinesScreen'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useNotices } from '../state/notices'
import { DEFAULT_PREFS, usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'
import { useUi } from '../state/ui'

let api: SimApi

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
  resetStorageForTests()
  usePrefs.setState({ ...DEFAULT_PREFS })
  useRoom.getState().reset()
  useUi.setState({ sheet: null, confirm: null })
  useNotices.setState({ items: [] })
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  setApi(api)
  await useRoom.getState().connect(api)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  setApi(null)
})

type Entry = string | { pathname: string; state: unknown }

function renderAt(entry: Entry) {
  const router = createMemoryRouter(
    [
      { path: '/routines', element: <RoutinesScreen /> },
      { path: '/routines/:id', element: <RoutineEditorScreen /> },
    ],
    { initialEntries: [entry] },
  )
  render(
    <>
      <RouterProvider router={router} />
      <ConfirmHost />
      <Toaster />
    </>,
  )
  return router
}

const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(10)
  })

const row = (id: string) => document.querySelector<HTMLElement>(`[data-routine="${id}"]`)!
const routine = (id: string) => useRoom.getState().routines.find((r) => r.id === id)

describe('routine list', () => {
  it('lists every routine with its trigger and status', () => {
    renderAt('/routines')
    expect(within(row('routine-wake')).getByText('Weekdays · 07:00')).toBeInTheDocument()
    expect(within(row('routine-lights-out')).getByText('All lights off')).toBeInTheDocument()
    expect(within(row('routine-sunset')).getByText('Off')).toBeInTheDocument()
    expect(screen.getByText(/Lights out · Today 23:30/)).toBeInTheDocument()
  })

  it('turns a routine on and off with its switch', async () => {
    renderAt('/routines')
    const sw = screen.getByRole('switch', { name: 'Sunset glow enabled' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sw)
    await flush()
    expect(routine('routine-sunset')?.enabled).toBe(true)
    expect(screen.getByRole('switch', { name: 'Sunset glow enabled' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it('skips the next run from the next-up card and can undo it', async () => {
    renderAt('/routines')
    fireEvent.click(screen.getByRole('button', { name: 'Skip this time' }))
    await flush()
    expect(routine('routine-lights-out')?.options.skipNext).toBe(true)
    expect(within(row('routine-lights-out')).getByText('Skips next')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Don’t skip' }))
    await flush()
    expect(routine('routine-lights-out')?.options.skipNext).toBe(false)
  })

  it('pauses all routines for an hour and resumes them', async () => {
    renderAt('/routines')
    fireEvent.click(screen.getByRole('button', { name: 'Pause all 1 h' }))
    await flush()
    expect(routine('routine-wake')?.options.pausedUntil).not.toBeNull()
    expect(within(row('routine-wake')).getAllByText(/^Paused until/)[0]).toBeInTheDocument()
    expect(screen.getByText('All routines paused for 1 hour.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Resume all' }))
    await flush()
    expect(routine('routine-wake')?.options.pausedUntil).toBeNull()
  })

  it('warns that timed routines are held while the clock is not set', async () => {
    renderAt('/routines')
    act(() => api.sim.setClockTrusted(false))
    await flush()
    expect(screen.getByText(/clock is not set/i)).toBeInTheDocument()
    expect(within(row('routine-wake')).getByText('Paused · clock')).toBeInTheDocument()
  })

  it('shows the run history after a test run', async () => {
    renderAt('/routines/routine-lights-out')
    fireEvent.click(screen.getByRole('button', { name: 'Test run' }))
    await flush()
    expect(screen.getByText(/^Test run of “Lights out”/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await flush()
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    await flush()
    expect(document.querySelector('.run-row')).toHaveTextContent('Lights out')
  })
})

describe('routine editor', () => {
  it('refuses to save without a name, then saves a new routine', async () => {
    const router = renderAt('/routines/new')
    expect(screen.getByRole('heading', { name: 'New routine' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save routine' }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent(/name/i)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Reading time' } })
    fireEvent.click(screen.getByRole('button', { name: 'Time hour up' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sunday' }))
    fireEvent.click(screen.getByRole('button', { name: 'Run a scene' }))
    await flush()
    fireEvent.click(screen.getByRole('button', { name: 'Save routine' }))
    await flush()
    const made = useRoom.getState().routines.find((r) => r.name === 'Reading time')
    expect(made).toBeDefined()
    expect(made?.actions.some((a) => a.type === 'scene')).toBe(true)
    expect(router.state.location.pathname).toBe('/routines')
  })

  it('cannot test-run unsaved changes', async () => {
    renderAt('/routines/routine-lights-out')
    const test = screen.getByRole('button', { name: 'Test run' })
    expect(test).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Lights out later' } })
    expect(screen.getByRole('button', { name: 'Test run' })).toBeDisabled()
  })

  it('asks before discarding changes', async () => {
    const router = renderAt('/routines/routine-wake')
    fireEvent.click(screen.getByRole('button', { name: 'Time minute up' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await flush()
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Discard changes to this routine?')
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard' }),
    )
    await flush()
    expect(router.state.location.pathname).toBe('/routines')
    expect(routine('routine-wake')?.trigger).toEqual({
      type: 'time',
      time: '07:00',
      days: [1, 2, 3, 4, 5],
    })
  })

  it('deletes a routine only after confirmation', async () => {
    const router = renderAt('/routines/routine-sunset')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await flush()
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    await flush()
    expect(routine('routine-sunset')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await flush()
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete routine' }),
    )
    await flush()
    expect(routine('routine-sunset')).toBeUndefined()
    expect(router.state.location.pathname).toBe('/routines')
  })

  it('opens a draft handed over by the assistant', () => {
    const draft: Routine = {
      id: 'routine-assistant-draft',
      name: 'Nighttime',
      enabled: true,
      trigger: { type: 'time', time: '22:30', days: [0, 1, 2, 3, 4, 5, 6] },
      conditions: [],
      actions: [{ type: 'scene', sceneId: 'scene-night' }],
      options: { catchUpMin: 10, skipNext: false, pausedUntil: null },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    renderAt({ pathname: '/routines/new', state: { draft } })
    expect(screen.getByLabelText('Name')).toHaveValue('Nighttime')
    expect(screen.getByRole('group', { name: 'Time hour' })).toHaveTextContent('22')
  })
})
