/**
 * Customize (CU-01): accent, motion, accessibility, Home and room-view preferences for
 * this screen, plus the room-wide units and clock format. Every choice applies at once.
 * The room artwork editor waits for the owner's Blender model (M7 note in the devlog).
 */
import { ArrowDown, ArrowUp, Check, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import { saveSettings } from '../state/actions'
import {
  DEFAULT_PREFS,
  usePrefs,
  type Accent,
  type DayNight,
  type HomeWidget,
  type HotspotMode,
  type MotionPref,
  type RoomQuality,
  type RoomViewMode,
} from '../state/prefs'
import { useRoom } from '../state/room'
import { confirmAction } from '../state/ui'
import { pickHomeScenes } from '../scenes/useScenes'

/** Swatch colours come from the tokens: each swatch sets its own data-accent scope. */
export const ACCENTS: Array<{ id: Accent; name: string }> = [
  { id: 'amber', name: 'Amber' },
  { id: 'ivory', name: 'Ivory gold' },
  { id: 'copper', name: 'Copper' },
  { id: 'sage', name: 'Sage' },
  { id: 'steel', name: 'Steel' },
  { id: 'brass', name: 'Brass' },
]

const HOME_SCENES_MAX = 4

function Section({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  const id = `cu-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <section className="cu-section" aria-labelledby={id}>
      <div className="cu-section__head">
        <h2 className="cu-section__title" id={id}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="cu-row">
      <div className="cu-row__text">
        <span className="cu-row__label">{label}</span>
        {hint ? <span className="t-xs t-muted">{hint}</span> : null}
      </div>
      <div className="cu-row__control">{children}</div>
    </div>
  )
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  wrap = false,
}: {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (v: T) => void
  /** Chips that wrap, for choices with more options than fit in one row. */
  wrap?: boolean
}) {
  return (
    <div className={wrap ? 'chips' : 'segmented cu-choice'} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={wrap ? 'chip' : 'segmented__item'}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Toggle({
  label,
  on,
  onChange,
}: {
  label: string
  on: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`switch${on ? ' is-on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span className="switch__knob" />
    </button>
  )
}

function HomeScenesEditor() {
  const scenes = useRoom((s) => s.scenes)
  const chosen = usePrefs((s) => s.homeSceneIds)
  const set = usePrefs((s) => s.set)
  const auto = chosen.length === 0
  const shown = pickHomeScenes(scenes, chosen, HOME_SCENES_MAX)
  const ids = shown.map((s) => s.id)
  const save = (next: string[]) => set({ homeSceneIds: next })
  const move = (i: number, d: -1 | 1) => {
    const next = [...ids]
    const [x] = next.splice(i, 1)
    next.splice(i + d, 0, x!)
    save(next)
  }
  return (
    <div className="cu-scenes">
      <Row
        label="Choose scenes"
        hint={
          auto
            ? 'Automatic: favourites first, then the most recently used'
            : 'Your choice, in this order'
        }
      >
        <Toggle
          label="Choose Home scenes myself"
          on={!auto}
          onChange={(on) => save(on ? ids : [])}
        />
      </Row>
      <ol className="cu-scenes__list" aria-label="Scenes on Home">
        {shown.map((s, i) => (
          <li key={s.id} className="cu-scenes__item">
            <span className="cu-scenes__name">
              {i + 1}. {s.name}
            </span>
            {!auto ? (
              <span className="cu-scenes__actions">
                <button
                  type="button"
                  className="btn btn--icon btn--ghost"
                  aria-label={`Move ${s.name} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn--icon btn--ghost"
                  aria-label={`Move ${s.name} down`}
                  disabled={i === shown.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn--icon btn--ghost"
                  aria-label={`Remove ${s.name} from Home`}
                  disabled={shown.length === 1}
                  onClick={() => save(ids.filter((x) => x !== s.id))}
                >
                  <X aria-hidden="true" />
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {!auto && shown.length < HOME_SCENES_MAX ? (
        <div className="chips" role="group" aria-label="Add a scene to Home">
          {scenes
            .filter((s) => !ids.includes(s.id))
            .map((s) => (
              <button
                key={s.id}
                type="button"
                className="chip"
                onClick={() => save([...ids, s.id])}
              >
                + {s.name}
              </button>
            ))}
        </div>
      ) : null}
    </div>
  )
}

export function CustomizeScreen() {
  const prefs = usePrefs()
  const set = prefs.set
  const isDefault = (Object.keys(DEFAULT_PREFS) as Array<keyof typeof DEFAULT_PREFS>).every(
    (k) => JSON.stringify(prefs[k]) === JSON.stringify(DEFAULT_PREFS[k]),
  )
  const settings = useRoom((s) => s.settings)

  const resetPrefs = async () => {
    const ok = await confirmAction({
      title: 'Reset this screen’s preferences?',
      body: 'Accent, motion, text size, Home and room-view choices on this screen go back to their defaults. Scenes, routines and lights are not changed.',
      confirmLabel: 'Reset preferences',
      danger: true,
    })
    if (ok) prefs.reset()
  }

  return (
    <Screen title="Customize" className="customize">
      <p className="cu-intro t-sm t-muted">
        Changes apply at once. Most choices are kept on this screen only; units and clock format
        apply to the whole room.
      </p>
      <div className="cu-grid">
        <div className="cu-col">
          <Section title="Look">
            <div className="cu-accents" role="radiogroup" aria-label="Accent colour">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={prefs.accent === a.id}
                  className="cu-accent"
                  onClick={() => set({ accent: a.id })}
                >
                  <span className="cu-accent__swatch" data-accent={a.id} aria-hidden="true">
                    {prefs.accent === a.id ? <Check /> : null}
                  </span>
                  <span className="cu-accent__name">{a.name}</span>
                </button>
              ))}
            </div>
            <p className="t-xs t-muted">
              Each accent passes contrast checks on every surface. The theme is dark; a light theme
              is planned for later.
            </p>
            <Row label="Motion" hint="System follows the device’s reduced-motion setting">
              <Choice<MotionPref>
                label="Motion"
                value={prefs.motion}
                options={[
                  { value: 'system', label: 'System' },
                  { value: 'full', label: 'Full' },
                  { value: 'reduced', label: 'Reduced' },
                  { value: 'off', label: 'Off' },
                ]}
                onChange={(motion) => set({ motion })}
              />
            </Row>
          </Section>

          <Section title="Accessibility">
            <Row label="Larger text" hint="About 20 % larger everywhere">
              <Toggle
                label="Larger text"
                on={prefs.largeText}
                onChange={(largeText) => set({ largeText })}
              />
            </Row>
            <Row label="High-contrast outlines" hint="Stronger borders and secondary text">
              <Toggle
                label="High-contrast outlines"
                on={prefs.highContrast}
                onChange={(highContrast) => set({ highContrast })}
              />
            </Row>
            <Row label="Light markers on the room" hint="The touch areas always work">
              <Choice<HotspotMode>
                label="Light markers"
                value={prefs.hotspotMode}
                options={[
                  { value: 'always', label: 'Always' },
                  { value: 'selected', label: 'Selected' },
                  { value: 'hidden', label: 'Hidden' },
                ]}
                onChange={(hotspotMode) => set({ hotspotMode })}
              />
            </Row>
          </Section>

          <Section title="Room view">
            <Row label="Start with">
              <Choice<RoomViewMode>
                label="Start with"
                value={prefs.roomView}
                options={[
                  { value: 'room', label: 'Room image' },
                  { value: 'list', label: 'List' },
                ]}
                onChange={(roomView) => set({ roomView })}
              />
            </Row>
            <Row label="Day or night image" hint="Auto follows sunrise and sunset">
              <Choice<DayNight>
                label="Day or night image"
                value={prefs.dayNight}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'day', label: 'Day' },
                  { value: 'night', label: 'Night' },
                ]}
                onChange={(dayNight) => set({ dayNight })}
              />
            </Row>
            <Row
              label="Press and hold a light to switch it"
              hint="A short tap always opens its controls"
            >
              <Toggle
                label="Press and hold to switch"
                on={prefs.longPressToggle}
                onChange={(longPressToggle) => set({ longPressToggle })}
              />
            </Row>
            <Row label="Drawing" hint="Static redraws only on changes (lightest on the Pi)">
              <Choice<RoomQuality>
                label="Room drawing"
                value={prefs.roomQuality}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'live', label: 'Live' },
                  { value: 'static', label: 'Static' },
                ]}
                onChange={(roomQuality) => set({ roomQuality })}
              />
            </Row>
            <p className="t-xs t-muted">
              Room artwork and light placement: the room editor waits for the room model being made
              in Blender. The placeholder room stays until then.{' '}
              <Tag tone="warn">Placeholder art</Tag>
            </p>
          </Section>
        </div>
        <div className="cu-col">
          <Section title="Home">
            <Row label="Greeting" hint="Off shows the room’s name instead">
              <Toggle
                label="Greeting"
                on={prefs.showGreeting}
                onChange={(showGreeting) => set({ showGreeting })}
              />
            </Row>
            <Row label="Widget below the scenes">
              <Choice<HomeWidget>
                label="Home widget"
                wrap
                value={prefs.homeWidget}
                options={[
                  { value: 'next-routine', label: 'Next routine' },
                  { value: 'climate', label: 'Climate' },
                  { value: 'music', label: 'Music' },
                  { value: 'activity', label: 'Activity' },
                  { value: 'none', label: 'None' },
                ]}
                onChange={(homeWidget) => set({ homeWidget })}
              />
            </Row>
            <HomeScenesEditor />
          </Section>

          <Section title="Units" aside={<span className="t-xs t-muted">Whole room</span>}>
            <Row label="Temperature">
              <Choice<'C' | 'F'>
                label="Temperature unit"
                value={settings?.units.temperature ?? 'C'}
                options={[
                  { value: 'C', label: '°C' },
                  { value: 'F', label: '°F' },
                ]}
                onChange={(temperature) =>
                  settings &&
                  void saveSettings({ ...settings, units: { ...settings.units, temperature } })
                }
              />
            </Row>
            <Row label="Clock">
              <Choice<'24h' | '12h'>
                label="Clock format"
                value={settings?.units.clock ?? '24h'}
                options={[
                  { value: '24h', label: '24-hour' },
                  { value: '12h', label: '12-hour' },
                ]}
                onChange={(clock) =>
                  settings &&
                  void saveSettings({ ...settings, units: { ...settings.units, clock } })
                }
              />
            </Row>
          </Section>
        </div>
      </div>
      <div className="cu-reset">
        <button
          type="button"
          className="btn btn--outline"
          disabled={isDefault}
          onClick={() => void resetPrefs()}
        >
          Reset this screen’s preferences
        </button>
      </div>
    </Screen>
  )
}
