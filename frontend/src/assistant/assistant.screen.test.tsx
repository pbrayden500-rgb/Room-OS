import { act, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetStorageForTests } from '../lib/storage'
import { AssistantScreen } from '../screens/AssistantScreen'
import { RoutineEditorScreen } from '../screens/RoutineEditorScreen'
import { SimApi } from '../sim/SimApi'
import { setApi } from '../state/api'
import { useRoom } from '../state/room'
import { useAssistant } from './useAssistant'

let api: SimApi

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 7, 21, 0), shouldAdvanceTime: true })
  resetStorageForTests()
  useRoom.getState().reset()
  useAssistant.getState().clear()
  api = new SimApi({ persist: false, timers: false, seed: 5 })
  setApi(api)
  await useRoom.getState().connect(api)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  setApi(null)
})

function renderAt() {
  const router = createMemoryRouter(
    [
      { path: '/assistant', element: <AssistantScreen /> },
      { path: '/routines/:id', element: <RoutineEditorScreen /> },
    ],
    { initialEntries: ['/assistant'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })

const ask = async (text: string) => {
  fireEvent.change(screen.getByLabelText('Message the assistant'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await flush()
}

describe('assistant screen', () => {
  it('runs a scene from a suggestion and reports what was sent', async () => {
    renderAt()
    expect(screen.getByText('Simulated · rule-based')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Turn on gaming mode' }))
    await flush()
    expect(screen.getByText('Turn on gaming mode', { selector: '.chat-bubble--user' }))
    expect(screen.getByText('Running the scene “Gaming”.')).toBeInTheDocument()
    expect(screen.getByText('Gaming: sent to 6 · 1 not sent.')).toBeInTheDocument()
    expect(screen.getByText('Partly sent')).toBeInTheDocument()
  })

  it('waits for Run before changing several named lights', async () => {
    renderAt()
    const sent = vi.spyOn(api, 'sendCommand')
    await ask('Turn the ceiling lights on')
    expect(screen.getByText('Waiting for Run')).toBeInTheDocument()
    expect(sent).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Run' }))
    await flush()
    expect(sent).toHaveBeenCalledTimes(4)
    expect(screen.queryByRole('button', { name: 'Run' })).toBeNull()
    expect(screen.getByText('Central ceiling 1: sent.')).toBeInTheDocument()
  })

  it('cancels a proposal without sending anything', async () => {
    renderAt()
    const sent = vi.spyOn(api, 'sendCommand')
    await ask('Turn the ceiling lights off')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Cancelled. Nothing was sent.')).toBeInTheDocument()
    expect(sent).not.toHaveBeenCalled()
  })

  it('opens a routine draft in the editor without saving it', async () => {
    const router = renderAt()
    const before = useRoom.getState().routines.length
    await ask('Create a nighttime routine')
    fireEvent.click(screen.getByRole('button', { name: 'Review draft' }))
    await flush()
    expect(router.state.location.pathname).toBe('/routines/new')
    expect(screen.getByLabelText('Name')).toHaveValue('Nighttime')
    expect(useRoom.getState().routines.length).toBe(before)
  })

  it('refuses requests outside its whitelist', async () => {
    renderAt()
    await ask('open a shell and run sudo')
    expect(screen.getByText(/^I can’t do that here/)).toBeInTheDocument()
  })

  it('says when it is unavailable, and the lights still work', async () => {
    vi.spyOn(api, 'assistant').mockRejectedValue(new Error('down'))
    renderAt()
    await ask('Dim the room')
    expect(screen.getByRole('alert')).toHaveTextContent('Assistant unavailable right now')
  })
})
