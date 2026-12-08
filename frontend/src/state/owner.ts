import { create } from 'zustand'

/**
 * Owner PIN prompts and the short unlock after a correct PIN (ST-03). The PIN is held in
 * memory only, for 5 minutes after the last owner action, so a series of settings changes
 * does not ask again. Leaving it unlocked never extends past that. Phase 5 replaces this
 * with signed sessions on the backend.
 */
export const OWNER_UNLOCK_MS = 5 * 60_000

export interface PinRequest {
  title: string
  body: string
  /** verify: check against the owner PIN. new: choose a new PIN (entered twice). */
  mode: 'verify' | 'new'
  confirmLabel: string
}

interface OwnerStore {
  request: (PinRequest & { resolve: (pin: string | null) => void }) | null
  pin: string | null
  unlock: (pin: string) => void
  lock: () => void
  touch: () => void
}

let lockTimer: ReturnType<typeof setTimeout> | undefined

export const useOwner = create<OwnerStore>((set, get) => ({
  request: null,
  pin: null,
  unlock: (pin) => {
    set({ pin })
    get().touch()
  },
  lock: () => {
    clearTimeout(lockTimer)
    set({ pin: null })
  },
  touch: () => {
    clearTimeout(lockTimer)
    if (get().pin) lockTimer = setTimeout(() => set({ pin: null }), OWNER_UNLOCK_MS)
  },
}))

/** Shows the PIN pad. Resolves the verified (or new) PIN, or null when cancelled. */
export function requestPin(req: PinRequest): Promise<string | null> {
  return new Promise((resolve) => {
    useOwner.getState().request?.resolve(null)
    useOwner.setState({ request: { ...req, resolve } })
  })
}

/** The owner PIN for a protected action: reuses a recent unlock, otherwise asks. */
export async function ownerPin(body: string): Promise<string | null> {
  const s = useOwner.getState()
  if (s.pin) {
    s.touch()
    return s.pin
  }
  const pin = await requestPin({ title: 'Owner PIN', body, mode: 'verify', confirmLabel: 'Unlock' })
  if (pin) useOwner.getState().unlock(pin)
  return pin
}
