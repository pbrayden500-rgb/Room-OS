import { create } from 'zustand'
import type { ForcedMode } from '../app/layout'
import { readJson, writeJson } from '../lib/storage'

/**
 * Per-client preferences (this screen or browser only). They are UI conveniences,
 * not room configuration, so each client keeps its own copy. Room-wide settings
 * (display timers, PIN, units) live behind the RoomApi.
 */
export type Accent = 'amber' | 'ivory' | 'copper' | 'sage' | 'steel' | 'brass'
export type MotionPref = 'system' | 'full' | 'reduced' | 'off'
export type HotspotMode = 'always' | 'selected' | 'hidden'
export type RoomViewMode = 'room' | 'list'
export type DayNight = 'auto' | 'day' | 'night'
export type HomeWidget = 'next-routine' | 'climate' | 'activity' | 'none'
export type RoomQuality = 'auto' | 'live' | 'static'

export interface Prefs {
  accent: Accent
  motion: MotionPref
  largeText: boolean
  /** Stronger outlines and secondary text (Customize → Accessibility). */
  highContrast: boolean
  forcedMode: ForcedMode
  framePanel: boolean
  hotspotMode: HotspotMode
  longPressToggle: boolean
  roomView: RoomViewMode
  viewpointId: string | null
  dayNight: DayNight
  roomQuality: RoomQuality
  homeWidget: HomeWidget
  /** Scene ids shown on the Home tiles, in order (max 6). Empty = favourites. */
  homeSceneIds: string[]
  showGreeting: boolean
  /** Simulate panel idle sleep on phones and desktops too (review aid). */
  sleepEverywhere: boolean
}

export const DEFAULT_PREFS: Prefs = {
  accent: 'amber',
  motion: 'system',
  largeText: false,
  highContrast: false,
  forcedMode: 'auto',
  framePanel: false,
  hotspotMode: 'always',
  longPressToggle: true,
  roomView: 'room',
  viewpointId: null,
  dayNight: 'auto',
  roomQuality: 'auto',
  homeWidget: 'next-routine',
  homeSceneIds: [],
  showGreeting: true,
  sleepEverywhere: false,
}

const KEY = 'prefs.v1'

interface PrefsStore extends Prefs {
  set: (patch: Partial<Prefs>) => void
  reset: () => void
}

function load(): Prefs {
  const saved = readJson<Partial<Prefs>>(KEY, {})
  // Music sync was removed (2026-12-08): a Home widget saved as 'music' falls back.
  if ((saved.homeWidget as string | undefined) === 'music') delete saved.homeWidget
  return { ...DEFAULT_PREFS, ...saved }
}

export const usePrefs = create<PrefsStore>((set, get) => ({
  ...load(),
  set: (patch) => {
    set(patch)
    const { set: _s, reset: _r, ...prefs } = { ...get(), ...patch }
    writeJson(KEY, prefs)
  },
  reset: () => {
    set(DEFAULT_PREFS)
    writeJson(KEY, DEFAULT_PREFS)
  },
}))
