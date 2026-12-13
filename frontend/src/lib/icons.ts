import { createElement, type CSSProperties } from 'react'
import {
  Bed,
  BookOpen,
  Coffee,
  Film,
  Flame,
  Gamepad2,
  Heart,
  Moon,
  Music,
  Sun,
  Sunrise,
  Fish,
  Frame,
  Lamp,
  LampCeiling,
  LampDesk,
  Layers,
  Lightbulb,
  Monitor,
  Palette,
  Sofa,
  Sparkles,
  Sunset,
  type LucideIcon,
} from 'lucide-react'
import type { Device } from '../contracts/schemas'

/** Icons a group or scene can use (names are stored in the configuration). */
export const ICONS: Record<string, LucideIcon> = {
  'lamp-ceiling': LampCeiling,
  sparkles: Sparkles,
  bed: Bed,
  monitor: Monitor,
  lightbulb: Lightbulb,
  lamp: Lamp,
  'lamp-desk': LampDesk,
  sofa: Sofa,
  fish: Fish,
  frame: Frame,
  layers: Layers,
  'gamepad-2': Gamepad2,
  film: Film,
  'book-open': BookOpen,
  coffee: Coffee,
  moon: Moon,
  sunrise: Sunrise,
  sun: Sun,
  flame: Flame,
  heart: Heart,
  music: Music,
  sunset: Sunset,
  palette: Palette,
}

export const SCENE_ICON_NAMES = [
  'sparkles',
  'gamepad-2',
  'film',
  'book-open',
  'coffee',
  'moon',
  'sunrise',
  'sun',
  'flame',
  'heart',
  'music',
  'bed',
  'sunset',
  'frame',
  'palette',
]

export const GROUP_ICON_NAMES = [
  'lamp-ceiling',
  'sparkles',
  'bed',
  'monitor',
  'lamp-desk',
  'fish',
  'sofa',
  'layers',
  'frame',
]

export function iconFor(name: string): LucideIcon {
  return ICONS[name] ?? Lightbulb
}

/** A generic icon from what the device is, not from its (editable) name. */
export function deviceIcon(d: Device): LucideIcon {
  if (d.transport === 'rf') return LampCeiling
  if (d.capabilities.color?.mode === 'rgb') return Sparkles
  return Lightbulb
}

type IconProps = { className?: string; style?: CSSProperties; 'aria-hidden'?: boolean | 'true' }

/** Renders an icon by stored name (createElement keeps the component type stable). */
export function NamedIcon({ name, ...rest }: IconProps & { name: string }) {
  return createElement(iconFor(name), rest)
}

export function DeviceIcon({ device, ...rest }: IconProps & { device: Device }) {
  return createElement(deviceIcon(device), rest)
}
