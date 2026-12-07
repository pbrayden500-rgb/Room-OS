import { create } from 'zustand'

export type NoticeTone = 'info' | 'ok' | 'warn' | 'error'

export interface Notice {
  id: number
  tone: NoticeTone
  text: string
}

interface NoticeStore {
  items: Notice[]
  push: (tone: NoticeTone, text: string, ms?: number) => void
  dismiss: (id: number) => void
}

let seq = 0

/** Short-lived messages (toasts). Errors stay longer than information. */
export const useNotices = create<NoticeStore>((set, get) => ({
  items: [],
  push: (tone, text, ms) => {
    seq += 1
    const id = seq
    set((s) => ({
      items: [...s.items.filter((n) => n.text !== text), { id, tone, text }].slice(-3),
    }))
    setTimeout(() => get().dismiss(id), ms ?? (tone === 'error' || tone === 'warn' ? 6000 : 3500))
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((n) => n.id !== id) })),
}))

export const notify = (tone: NoticeTone, text: string, ms?: number) =>
  useNotices.getState().push(tone, text, ms)
