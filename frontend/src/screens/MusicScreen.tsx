/**
 * Music sync (MU-01), simulated. No audio is captured: a steady test beat stands in for
 * the music, and every claim about the lights is limited to what each can really do.
 * The on-screen preview never flashes; Strobe is capped at 3 flashes per second on the
 * lights and is unavailable while motion is reduced.
 */
import { Info, Music, Play, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Screen } from '../app/Screen'
import { Tag } from '../components/Badges'
import { FillSlider } from '../components/controls/FillSlider'
import { useReducedMotion } from '../lib/useReducedMotion'
import {
  canJoin,
  drive,
  frameFor,
  MUSIC_EFFECTS,
  simLevel,
  STROBE_MAX_HZ,
  supportOf,
} from '../music/musicModel'
import { isIncluded, useMusic } from '../music/useMusic'
import { useRoom } from '../state/room'

const SUPPORT_TONE = { beat: 'ok', slow: 'info', none: 'neutral' } as const

/** A clock for the meter and preview: 10 updates a second, or 1 with reduced motion. */
function useTicker(reduced: boolean): number {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setT(Date.now()), reduced ? 1000 : 100)
    return () => window.clearInterval(id)
  }, [reduced])
  return t
}

export function MusicScreen() {
  const devices = useRoom((s) => s.devices)
  const states = useRoom((s) => s.states)
  const running = useMusic((s) => s.running)
  const busy = useMusic((s) => s.busy)
  const effect = useMusic((s) => s.effect)
  const sensitivity = useMusic((s) => s.sensitivity)
  const include = useMusic((s) => s.include)
  const session = useMusic((s) => s.session)
  const { setEffect, setSensitivity, setInclude, start, stop } = useMusic.getState()
  const reduced = useReducedMotion()
  const t = useTicker(reduced)
  const level = drive(simLevel(t), sensitivity)
  const frame = frameFor(effect === 'strobe' ? 'pulse' : effect, t, sensitivity)
  const name = MUSIC_EFFECTS.find((e) => e.id === effect)?.name ?? effect
  const count = Object.keys(session).length
  const willJoin = devices.filter(
    (d) => isIncluded(include, d.id) && canJoin(d, effect).ok && states[d.id]?.online,
  ).length

  return (
    <Screen title="Music sync" className="music">
      <p className="banner banner--info" role="note">
        <Info aria-hidden="true" />
        <span>
          <strong>Simulated.</strong> No audio is captured: a steady test beat (112 BPM) drives the
          lights. Real music sync, from a microphone or the strip’s own music mode, is not tested
          yet (NEEDS-TEST, Phase 9).
        </span>
      </p>

      <div className="music__grid">
        <section className="music-card music__control" aria-labelledby="music-control">
          <h2 className="music-card__title" id="music-control">
            <Music aria-hidden="true" />
            {running ? `Running · ${name}` : 'Stopped'}
          </h2>
          <p className="t-sm t-muted music__status">
            {running
              ? `${count} ${count === 1 ? 'light follows' : 'lights follow'} the simulated signal. Stop returns them to how they were.`
              : willJoin
                ? `${willJoin} ${willJoin === 1 ? 'light' : 'lights'} will take part.`
                : 'No light that can take part is included.'}
          </p>
          <button
            type="button"
            className={`btn ${running ? 'btn--outline' : 'btn--primary'} music__start`}
            disabled={busy || (!running && willJoin === 0)}
            onClick={() => void (running ? stop() : start())}
          >
            {running ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
            {running ? 'Stop' : 'Start'}
          </button>

          <div className="music-meter">
            <span className="music-meter__label t-sm">Simulated signal</span>
            <div
              className="music-meter__track"
              role="meter"
              aria-label="Simulated signal level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(level * 100)}
            >
              <span
                className="music-meter__fill"
                style={{ transform: `scaleX(${level.toFixed(3)})` }}
              />
            </div>
          </div>

          <span className="t-sm music__label" aria-hidden="true">
            Sensitivity
          </span>
          <FillSlider
            label="Sensitivity"
            value={sensitivity}
            min={0}
            max={100}
            step={5}
            format={(v) => `${v} %`}
            onInput={setSensitivity}
            onCommit={setSensitivity}
          />

          <div className="music__effects">
            <span className="t-sm t-muted" id="music-effect-label">
              Effect
            </span>
            <div className="chips" role="group" aria-labelledby="music-effect-label">
              {MUSIC_EFFECTS.map((e) => {
                const off = e.id === 'strobe' && reduced
                return (
                  <button
                    key={e.id}
                    type="button"
                    className="chip"
                    aria-pressed={effect === e.id}
                    disabled={off}
                    title={off ? 'Strobe is off while motion is reduced' : e.text}
                    onClick={() => setEffect(e.id)}
                  >
                    {e.name}
                  </button>
                )
              })}
            </div>
            <p className="t-xs t-muted">
              {reduced
                ? 'Strobe is off while motion is reduced (Settings → Motion).'
                : `${MUSIC_EFFECTS.find((e) => e.id === effect)?.text}. Strobe never exceeds ${STROBE_MAX_HZ} flashes per second.`}
            </p>
          </div>
        </section>

        <section className="music-card music__lights" aria-labelledby="music-lights">
          <h2 className="music-card__title" id="music-lights">
            Lights
          </h2>
          <ul className="music-lights">
            {devices.map((d) => {
              const s = supportOf(d)
              const join = canJoin(d, effect)
              const on = isIncluded(include, d.id)
              const offline = states[d.id]?.online === false
              return (
                <li key={d.id} className="music-light" data-device={d.id}>
                  <div className="music-light__text">
                    <span className="music-light__name">{d.name}</span>
                    <span className="t-xs t-muted">
                      {offline
                        ? 'Offline'
                        : join.ok || s.level === 'none'
                          ? s.note
                          : (join.why ?? s.note)}
                    </span>
                  </div>
                  <Tag tone={SUPPORT_TONE[s.level]}>{s.label}</Tag>
                  {join.ok ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`Include ${d.name}`}
                      className={`switch${on ? ' is-on' : ''}`}
                      disabled={running}
                      onClick={() => setInclude(d.id, !on)}
                    >
                      <span className="switch__knob" />
                    </button>
                  ) : (
                    <span className="music-light__none" aria-hidden="true" />
                  )}
                </li>
              )
            })}
          </ul>
        </section>

        <section className="music-card music__preview" aria-labelledby="music-preview">
          <h2 className="music-card__title" id="music-preview">
            Preview
          </h2>
          {effect === 'strobe' ? (
            <p className="t-sm t-muted">
              Strobe is not shown on screen. On the lights it flashes white on loud beats, at most{' '}
              {STROBE_MAX_HZ} times a second.
            </p>
          ) : (
            <>
              <div
                className="music-preview__swatch"
                aria-hidden="true"
                style={{
                  background: `rgb(${frame.color.r} ${frame.color.g} ${frame.color.b} / ${(0.55 + (frame.brightness / 100) * 0.45).toFixed(2)})`,
                }}
              />
              <p className="t-xs t-muted">
                What a light that follows the beat shows. It changes smoothly and never flashes.
              </p>
            </>
          )}
        </section>
      </div>
    </Screen>
  )
}
