/**
 * Home (interim, M3): the room view in its final position with the list of lights.
 * The balanced dashboard (greeting, master power, scenes, widget, assistant shortcut)
 * replaces the left column in M5; the device sheet opens from a selection in M4.
 */
import { useState } from 'react'
import { Screen } from '../app/Screen'
import { RoomList } from '../room/RoomList'
import { RoomView } from '../room/RoomView'

export function HomeScreen() {
  const [selected, setSelected] = useState<string | null>(null)
  const open = (id: string) => setSelected((s) => (s === id ? null : id))
  return (
    <Screen title="Home" className="home">
      <div className="home__grid">
        <RoomList selectedId={selected} onOpen={open} className="home__side" />
        <RoomView selectedId={selected} onOpen={open} className="home__room" />
      </div>
    </Screen>
  )
}
