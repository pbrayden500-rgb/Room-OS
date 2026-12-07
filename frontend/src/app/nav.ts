import {
  CalendarClock,
  House,
  LayoutGrid,
  Lightbulb,
  Sparkles,
  Thermometer,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Hidden in the phone tab bar (moved into More, INFORMATION_ARCHITECTURE §2). */
  phone: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: House, phone: true },
  { to: '/devices', label: 'Devices', icon: Lightbulb, phone: true },
  { to: '/scenes', label: 'Scenes', icon: Sparkles, phone: true },
  { to: '/routines', label: 'Routines', icon: CalendarClock, phone: true },
  { to: '/climate', label: 'Climate', icon: Thermometer, phone: false },
  { to: '/more', label: 'More', icon: LayoutGrid, phone: true },
]
