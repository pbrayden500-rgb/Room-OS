/**
 * Home (H-01): a balanced dashboard with no scrolling on the panel, built around lighting
 * control: greeting, the Home scenes, one widget, master power, and the room view.
 * On the panel the scene tiles grow to fill the left column, so it has no empty gap.
 * Desktop and phone portrait add the light list. Tapping a light opens its sheet.
 */
import { Link } from 'react-router'
import { useLayout } from '../app/LayoutContext'
import { Screen } from '../app/Screen'
import { MasterPower } from '../devices/MasterPower'
import { Greeting } from '../home/Greeting'
import { HomeCards, HomeWidget } from '../home/HomeWidget'
import { RoomList } from '../room/RoomList'
import { RoomView } from '../room/RoomView'
import { SceneTile } from '../scenes/SceneTile'
import { useActiveSceneIds, useHomeScenes } from '../scenes/useScenes'
import { useOpenDeviceId, useUi } from '../state/ui'

function HomeScenes({ className }: { className: string }) {
  const scenes = useHomeScenes(4)
  const active = useActiveSceneIds()
  return (
    <section className={`home-scenes ${className}`} aria-labelledby="home-scenes-title">
      <div className="home-scenes__head">
        <h2 className="t-eyebrow" id="home-scenes-title">
          Scenes
        </h2>
        <Link className="btn btn--ghost btn--sm home-scenes__all" to="/scenes">
          All scenes
        </Link>
      </div>
      {scenes.length ? (
        <div className="home-scenes__grid">
          {scenes.map((s) => (
            <SceneTile key={s.id} scene={s} active={active.has(s.id)} />
          ))}
        </div>
      ) : (
        <p className="t-sm t-muted">
          No scenes yet. <Link to="/scenes/new">Create one</Link>.
        </p>
      )}
    </section>
  )
}

export function HomeScreen() {
  const selected = useOpenDeviceId()
  const open = useUi((s) => s.openDevice)
  const { mode, orientation } = useLayout()
  const withList = mode === 'desktop' || (mode === 'phone' && orientation === 'portrait')
  return (
    <Screen title="Home" className="home" header={false}>
      <div className="home__grid">
        <Greeting className="home__greet" />
        <HomeScenes className="home__scenes" />
        <HomeWidget className="home__widget" />
        <MasterPower className="home__master" />
        <RoomView selectedId={selected} onOpen={open} className="home__room" />
        {withList ? <RoomList selectedId={selected} onOpen={open} className="home__list" /> : null}
        {mode === 'desktop' || (mode === 'tablet' && orientation === 'portrait') ? (
          <HomeCards className="home__cards" />
        ) : null}
      </div>
    </Screen>
  )
}
