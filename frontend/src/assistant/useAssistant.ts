/**
 * Assistant conversation (session only; not persisted). Every request goes through
 * `RoomApi.assistant`, which returns validated whitelisted actions and their results.
 */
import { create } from 'zustand'
import type { AssistantReply } from '../contracts/assistant'
import { newId } from '../lib/env'
import { getApi } from '../state/api'

export type ChatItem =
  | { id: string; role: 'user'; text: string }
  | {
      id: string
      role: 'assistant'
      reply: AssistantReply
      proposal: 'open' | 'ran' | 'cancelled' | null
    }
  | { id: string; role: 'error'; text: string }

interface AssistantStore {
  items: ChatItem[]
  busy: boolean
  send: (text: string) => Promise<void>
  runProposal: (id: string) => Promise<void>
  cancelProposal: (id: string) => void
  clear: () => void
}

const UNAVAILABLE = 'Assistant unavailable right now. The lights still work from the other screens.'

export const useAssistant = create<AssistantStore>((set, get) => ({
  items: [],
  busy: false,

  send: async (raw) => {
    const text = raw.trim().slice(0, 500)
    if (!text || get().busy) return
    set((s) => ({ items: [...s.items, { id: newId('msg'), role: 'user', text }], busy: true }))
    try {
      const reply = await getApi().assistant({ text })
      const proposal = reply.results.some((r) => r.status === 'proposed') ? 'open' : null
      set((s) => ({ items: [...s.items, { id: reply.id, role: 'assistant', reply, proposal }] }))
    } catch {
      set((s) => ({ items: [...s.items, { id: newId('msg'), role: 'error', text: UNAVAILABLE }] }))
    } finally {
      set({ busy: false })
    }
  },

  runProposal: async (id) => {
    const item = get().items.find((i) => i.id === id)
    if (!item || item.role !== 'assistant' || item.proposal !== 'open' || get().busy) return
    const run = item.reply.results.filter((r) => r.status === 'proposed').map((r) => r.action)
    set((s) => ({
      busy: true,
      items: s.items.map((i) =>
        i.id === id && i.role === 'assistant' ? { ...i, proposal: 'ran' } : i,
      ),
    }))
    try {
      const reply = await getApi().assistant({ text: 'Run', run })
      set((s) => ({
        items: [...s.items, { id: reply.id, role: 'assistant', reply, proposal: null }],
      }))
    } catch {
      set((s) => ({ items: [...s.items, { id: newId('msg'), role: 'error', text: UNAVAILABLE }] }))
    } finally {
      set({ busy: false })
    }
  },

  cancelProposal: (id) =>
    set((s) => ({
      items: s.items.map((i) =>
        i.id === id && i.role === 'assistant' && i.proposal === 'open'
          ? { ...i, proposal: 'cancelled' }
          : i,
      ),
    })),

  clear: () => set({ items: [], busy: false }),
}))
