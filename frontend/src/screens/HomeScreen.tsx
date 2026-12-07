/**
 * Home (interim, M3): the room view in its final position with the list of lights.
 * The balanced dashboard (greeting, master power, scenes, widget, assistant shortcut)
 * replaces the left column in M5. Tapping a light opens its sheet.
 */
import { Screen } from '../app/Screen'
import { RoomList } from '../room/RoomList'
import { RoomView } from '../room/RoomView'
import { useOpenDeviceId, useUi } from '../state/ui'

export function HomeScreen() {
  const selected = useOpenDeviceId()
  const open = useUi((s) => s.openDevice)
  return (
    <Screen title="Home" className="home">
      <div className="home__grid">
        <RoomList selectedId={selected} onOpen={open} className="home__side" />
        <RoomView selectedId={selected} onOpen={open} className="home__room" />
      </div>
    </Screen>
  )
}
