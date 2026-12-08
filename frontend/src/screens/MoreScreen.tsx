/**
 * More (MO-01): the connection card and everything outside the main tabs. Climate is
 * listed on phones, where it is not a tab. The room editor waits for the owner's Blender
 * room model, so it is shown as not available yet rather than as a dead link.
 */
import {
  Activity,
  ChevronRight,
  Lock,
  MessageSquare,
  Moon,
  Music,
  Paintbrush,
  PenTool,
  Settings as SettingsIcon,
  Thermometer,
  type LucideIcon,
} from 'lucide-react'
import { createElement } from 'react'
import { Link } from 'react-router'
import { useLayout } from '../app/LayoutContext'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import { useMusic } from '../music/useMusic'
import { useDisplay } from '../power/useDisplay'
import { useOwner } from '../state/owner'
import { useRoom } from '../state/room'

interface Item {
  to: string
  label: string
  hint: string
  icon: LucideIcon
  tag?: string
}

function MenuLink({ item }: { item: Item }) {
  return (
    <li>
      <Link className="more__item" to={item.to}>
        <span className="more__icon" aria-hidden="true">
          {createElement(item.icon)}
        </span>
        <span className="more__text">
          <span className="more__label">{item.label}</span>
          <span className="t-xs t-muted">{item.hint}</span>
        </span>
        {item.tag ? <Tag tone="accent">{item.tag}</Tag> : null}
        <ChevronRight className="more__chevron" aria-hidden="true" />
      </Link>
    </li>
  )
}

function ConnectionCard() {
  const system = useRoom((s) => s.system)
  const lights = useRoom((s) => s.devices.length)
  const offline = useRoom((s) => Object.values(s.states).filter((x) => !x.online).length)
  const simulated = system?.mode !== 'hardware'
  return (
    <section className="more__card" aria-label="Connection">
      <div className="more__card-head">
        <span className="more__dot" data-ok={offline === 0} aria-hidden="true" />
        <span className="more__label">
          {simulated ? 'Connected to the simulator' : 'Connected to ROOM OS'}
        </span>
        {simulated ? <Tag tone="sim">Simulation</Tag> : null}
      </div>
      <p className="t-sm t-muted">
        {lights} {simulated ? 'simulated ' : ''}lights
        {offline ? ` · ${offline} offline` : ' · all reachable'} · version {system?.version}
      </p>
    </section>
  )
}

export function MoreScreen() {
  const { mode, orientation } = useLayout()
  const musicOn = useMusic((s) => s.running)
  const locked = useOwner((s) => s.pin === null)
  const assistantOn = useRoom((s) => s.settings?.assistant.enabled ?? true)
  const phonePortrait = mode === 'phone' && orientation === 'portrait'
  const items: Item[] = [
    ...(phonePortrait
      ? [
          {
            to: '/climate',
            label: 'Climate',
            hint: 'Temperature, humidity and history',
            icon: Thermometer,
          },
        ]
      : []),
    {
      to: '/assistant',
      label: 'Assistant',
      hint: assistantOn ? 'Ask in plain words (simulated)' : 'Turned off',
      icon: MessageSquare,
    },
    {
      to: '/music',
      label: 'Music sync',
      hint: 'Lights that follow music (simulated signal)',
      icon: Music,
      tag: musicOn ? 'Running' : undefined,
    },
    {
      to: '/customize',
      label: 'Customize',
      hint: 'Accent, text size, Home layout',
      icon: Paintbrush,
    },
    {
      to: '/settings',
      label: 'Settings',
      hint: locked
        ? 'Display, sleep, PIN and system · owner PIN'
        : 'Display, sleep, PIN and system',
      icon: locked ? Lock : SettingsIcon,
    },
    {
      to: '/diagnostics',
      label: 'Diagnostics',
      hint: 'Health, recent activity and simulator controls',
      icon: Activity,
    },
  ]
  return (
    <Screen title="More" className="more">
      <ConnectionCard />
      <ul className="more__list" aria-label="More">
        {items.map((item) => (
          <MenuLink key={item.to} item={item} />
        ))}
        <li className="more__item more__item--off" aria-disabled="true">
          <span className="more__icon" aria-hidden="true">
            <PenTool />
          </span>
          <span className="more__text">
            <span className="more__label">Room editor</span>
            <span className="t-xs t-muted">Waits for the room model being made in Blender</span>
          </span>
          <Tag dashed>Later</Tag>
        </li>
      </ul>
      {mode === 'panel' ? (
        <button
          type="button"
          className="btn btn--outline more__sleep"
          onClick={() => useDisplay.getState().sleepNow()}
        >
          <Moon aria-hidden="true" />
          Sleep now
        </button>
      ) : null}
    </Screen>
  )
}
