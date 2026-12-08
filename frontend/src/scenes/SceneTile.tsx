/**
 * A scene tile. Tapping it runs the scene at once (no confirmation). The library
 * variant adds a favourite toggle and an edit button beside the main button (never
 * nested inside it).
 */
import { Pencil, Star } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import type { Scene } from '../contracts/schemas'
import { rgbCss } from '../lib/color'
import { NamedIcon } from '../lib/icons'
import { runScene, toggleFavorite, useCommandSource } from '../state/actions'
import { useRoom } from '../state/room'
import { sceneColors, sceneSummary } from './sceneModel'

export function SceneTile({
  scene,
  active,
  library = false,
  onEdit,
}: {
  scene: Scene
  active: boolean
  library?: boolean
  onEdit?: () => void
}) {
  const devices = useRoom((s) => s.devices)
  const source = useCommandSource()
  const [busy, setBusy] = useState(false)
  const colors = sceneColors(scene, devices)
  const style = {
    '--c1': colors[0] ? rgbCss(colors[0], 0.55) : 'transparent',
    '--c2': colors[1]
      ? rgbCss(colors[1], 0.42)
      : colors[0]
        ? rgbCss(colors[0], 0.2)
        : 'transparent',
    '--c3': colors[2] ? rgbCss(colors[2], 0.32) : 'transparent',
  } as CSSProperties
  const summary = sceneSummary(scene)
  const run = async () => {
    if (busy) return
    setBusy(true)
    await runScene(scene, source)
    setBusy(false)
  }
  return (
    <div
      className={`scene-tile${active ? ' is-active' : ''}${library ? ' scene-tile--library' : ''}${colors.length ? '' : ' is-dark'}`}
      style={style}
      data-scene={scene.id}
    >
      <button
        type="button"
        className="scene-tile__main"
        aria-busy={busy}
        onClick={() => void run()}
      >
        <NamedIcon name={scene.icon} aria-hidden="true" className="scene-tile__icon" />
        <span className="scene-tile__name">
          <span className="sr-only">Run</span> {scene.name}
          <span className="sr-only">.</span>{' '}
        </span>
        <span className="scene-tile__sub">
          {busy ? 'Sending…' : active ? `Active · ${summary}` : summary}
        </span>
      </button>
      {library ? (
        <div className="scene-tile__actions">
          <button
            type="button"
            className="scene-tile__action"
            aria-pressed={scene.favorite}
            aria-label={`Favourite: ${scene.name}`}
            onClick={() => void toggleFavorite(scene)}
          >
            <Star aria-hidden="true" fill={scene.favorite ? 'currentColor' : 'none'} />
          </button>
          {onEdit ? (
            <button
              type="button"
              className="scene-tile__action"
              aria-label={`Edit ${scene.name}`}
              onClick={onEdit}
            >
              <Pencil aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
