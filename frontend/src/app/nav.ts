import {
  CalendarClock,
  House,
  Lightbulb,
  Settings,
  Sparkles,
  Thermometer,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Shown in the phone tab bar. Climate is reached from the climate chip on phones. */
  phone: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: House, phone: true },
  { to: '/devices', label: 'Devices', icon: Lightbulb, phone: true },
  { to: '/scenes', label: 'Scenes', icon: Sparkles, phone: true },
  { to: '/routines', label: 'Routines', icon: CalendarClock, phone: true },
  { to: '/climate', label: 'Climate', icon: Thermometer, phone: false },
  { to: '/settings', label: 'Settings', icon: Settings, phone: true },
]
