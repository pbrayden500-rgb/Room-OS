/**
 * Scenes library (SC-01): run a scene with one tap, mark favourites, edit, create, or
 * capture the room as it is now.
 */
import { Camera, Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Screen } from '../app/Screen'
import { SceneTile } from '../scenes/SceneTile'
import { useActiveSceneIds } from '../scenes/useScenes'
import { useRoom } from '../state/room'

type Filter = 'all' | 'favorites' | 'mine' | 'builtin'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Favourites' },
  { id: 'mine', label: 'Mine' },
  { id: 'builtin', label: 'Built-in' },
]

export function ScenesScreen() {
  const scenes = useRoom((s) => s.scenes)
  const active = useActiveSceneIds()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const shown = scenes.filter((s) =>
    filter === 'favorites'
      ? s.favorite
      : filter === 'mine'
        ? !s.builtIn
        : filter === 'builtin'
          ? s.builtIn
          : true,
  )
  const activeNames = scenes.filter((s) => active.has(s.id)).map((s) => s.name)
  return (
    <Screen title="Scenes" className="scenes">
      <div className="screen__toolbar">
        <div className="segmented" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="segmented__item"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="screen__toolbar-spacer" />
        <p className="scenes__status t-sm t-muted" aria-live="polite">
          {scenes.length} scenes{activeNames.length ? ` · ${activeNames.join(', ')} active` : ''}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => navigate('/scenes/new')}>
          <Plus aria-hidden="true" />
          New scene
        </button>
      </div>
      {shown.length === 0 ? (
        <div className="empty empty--small">
          <p className="empty__title">
            {filter === 'favorites' ? 'No favourites yet' : 'No scenes of your own yet'}
          </p>
          <p className="t-sm t-muted">
            {filter === 'favorites'
              ? 'Tap the star on a scene to show it here and on Home.'
              : 'Create a scene, or capture the room as it is now.'}
          </p>
        </div>
      ) : null}
      <div className="scene-grid">
        {shown.map((s) => (
          <SceneTile
            key={s.id}
            scene={s}
            active={active.has(s.id)}
            library
            onEdit={() => navigate(`/scenes/${s.id}`)}
          />
        ))}
        <button
          type="button"
          className="scene-capture"
          onClick={() => navigate('/scenes/new?capture=1')}
        >
          <Camera aria-hidden="true" />
          <span>Capture current room</span>
        </button>
      </div>
      <p className="scenes__hint t-sm t-muted">
        Tap a scene to run it. Scenes only include settings each light can perform. Lights that
        cannot report back (IR, RF) show their state as assumed after a scene.
      </p>
    </Screen>
  )
}
