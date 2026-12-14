/**
 * Home (H-01): the room and its lights, nothing else. The room view is the dominant
 * element; the right column holds master power and one row per light (name, brightness
 * slider, power). The room is a picture only (owner request 2026-12-14): it shows the lights'
 * state, and every control is in the list; tapping a light's name opens its sheet with colour
 * and white. Scenes live on the Scenes tab. No scrolling on the panel at standard
 * text size; phones in portrait stack the room above the list and scroll.
 */
import { useLayout } from '../app/LayoutContext'
import { Screen } from '../app/Screen'
import { ClimateChip } from '../app/StatusStrip'
import { SimBadge } from '../components/Badges'
import { MasterPower } from '../devices/MasterPower'
import { LightControls } from '../home/LightControls'
import { RoomView } from '../room/RoomView'
import { useOpenDeviceId, useUi } from '../state/ui'

export function HomeScreen() {
  const selected = useOpenDeviceId()
  const open = useUi((s) => s.openDevice)
  const { mode, orientation } = useLayout()
  const phonePortrait = mode === 'phone' && orientation === 'portrait'
  return (
    <Screen title="Home" className="home" header={false}>
      {phonePortrait ? (
        <div className="home__top">
          <h1 className="home__title">Home</h1>
          <SimBadge compact />
          <ClimateChip />
        </div>
      ) : (
        <h1 className="sr-only">Home</h1>
      )}
      <div className="home__grid">
        <RoomView selectedId={selected} onOpen={open} className="home__room" displayOnly />
        <div className="home__side">
          <MasterPower bar className="home__master" />
          <LightControls selectedId={selected} onOpen={open} className="home__lights" />
        </div>
      </div>
    </Screen>
  )
}
