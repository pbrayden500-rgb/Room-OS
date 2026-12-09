/**
 * Settings › Appearance (was Customize, CU-01): accent, motion, accessibility and
 * room-view preferences for this screen. Every choice applies at once. The room artwork
 * editor waits for the owner's Blender model (M7 note in the devlog).
 */
import { Check } from 'lucide-react'
import { Tag } from '../components/Badges'
import { Choice, Row, Section, Toggle } from '../components/Form'
import {
  DEFAULT_PREFS,
  usePrefs,
  type Accent,
  type DayNight,
  type HotspotMode,
  type MotionPref,
  type RoomQuality,
  type RoomViewMode,
} from '../state/prefs'
import { confirmAction } from '../state/ui'

/** Swatch colours come from the tokens: each swatch sets its own data-accent scope. */
export const ACCENTS: Array<{ id: Accent; name: string }> = [
  { id: 'amber', name: 'Amber' },
  { id: 'ivory', name: 'Ivory gold' },
  { id: 'copper', name: 'Copper' },
  { id: 'sage', name: 'Sage' },
  { id: 'steel', name: 'Steel' },
  { id: 'brass', name: 'Brass' },
]

export function AppearancePanel() {
  const prefs = usePrefs()
  const set = prefs.set
  const isDefault = (Object.keys(DEFAULT_PREFS) as Array<keyof typeof DEFAULT_PREFS>).every(
    (k) => JSON.stringify(prefs[k]) === JSON.stringify(DEFAULT_PREFS[k]),
  )

  const resetPrefs = async () => {
    const ok = await confirmAction({
      title: 'Reset this screen’s preferences?',
      body: 'Accent, motion, text size and room-view choices on this screen go back to their defaults. Scenes, routines and lights are not changed.',
      confirmLabel: 'Reset preferences',
      danger: true,
    })
    if (ok) prefs.reset()
  }

  return (
    <div className="customize">
      <p className="form-intro t-sm t-muted">
        Changes apply at once and are kept on this screen only.
      </p>
      <div className="form-grid">
        <div className="form-col">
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
        <div className="form-col">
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
    </div>
  )
}
