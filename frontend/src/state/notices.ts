import { create } from 'zustand'

export type NoticeTone = 'info' | 'ok' | 'warn' | 'error'

export interface NoticeAction {
  label: string
  run: () => void
}

export interface Notice {
  id: number
  tone: NoticeTone
  text: string
  action?: NoticeAction
}

interface NoticeStore {
  items: Notice[]
  push: (tone: NoticeTone, text: string, ms?: number, action?: NoticeAction) => void
  dismiss: (id: number) => void
}

let seq = 0

/** Short-lived messages (toasts). Errors stay longer than information. */
export const useNotices = create<NoticeStore>((set, get) => ({
  items: [],
  push: (tone, text, ms, action) => {
    seq += 1
    const id = seq
    set((s) => ({
      items: [...s.items.filter((n) => n.text !== text), { id, tone, text, action }].slice(-3),
    }))
    const wait = ms ?? (action || tone === 'error' || tone === 'warn' ? 6000 : 3500)
    setTimeout(() => get().dismiss(id), wait)
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((n) => n.id !== id) })),
}))

export const notify = (tone: NoticeTone, text: string, ms?: number, action?: NoticeAction) =>
  useNotices.getState().push(tone, text, ms, action)
