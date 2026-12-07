import { create } from 'zustand'

/** Shell chrome state: the title shown in the panel status strip. */
interface ChromeStore {
  title: string
  setTitle: (title: string) => void
}

export const useChrome = create<ChromeStore>((set) => ({
  title: 'Home',
  setTitle: (title) => set({ title }),
}))
