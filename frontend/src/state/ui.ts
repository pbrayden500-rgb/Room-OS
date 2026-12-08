import { create } from 'zustand'

/**
 * Transient UI state shared across screens: the open sheet and the confirmation
 * dialog. One sheet at a time (INTERACTION_SPECIFICATION §9).
 */
export type SheetState =
  { kind: 'device'; id: string } | { kind: 'group'; id: string | null } | null

export interface ConfirmRequest {
  title: string
  body: string
  confirmLabel: string
  /** Label for the safe choice; defaults to "Cancel". */
  cancelLabel?: string
  danger?: boolean
}

interface UiStore {
  sheet: SheetState
  openDevice: (id: string) => void
  openGroup: (id: string | null) => void
  closeSheet: () => void
  confirm: (ConfirmRequest & { resolve: (ok: boolean) => void }) | null
  setConfirm: (c: UiStore['confirm']) => void
}

export const useUi = create<UiStore>((set) => ({
  sheet: null,
  openDevice: (id) => set({ sheet: { kind: 'device', id } }),
  openGroup: (id) => set({ sheet: { kind: 'group', id } }),
  closeSheet: () => set({ sheet: null }),
  confirm: null,
  setConfirm: (confirm) => set({ confirm }),
}))

/** Asks the user to confirm (destructive actions only). Resolves false on cancel. */
export function confirmAction(req: ConfirmRequest): Promise<boolean> {
  return new Promise((resolve) => {
    useUi.getState().confirm?.resolve(false)
    useUi.getState().setConfirm({ ...req, resolve })
  })
}

/** The device whose sheet is open, if any (for highlighting it in the room). */
export function useOpenDeviceId(): string | null {
  return useUi((s) => (s.sheet?.kind === 'device' ? s.sheet.id : null))
}
