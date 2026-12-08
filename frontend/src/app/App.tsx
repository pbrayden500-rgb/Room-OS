import { useState } from 'react'
import { RouterProvider } from 'react-router'
import { OnScreenKeyboard } from '../components/OnScreenKeyboard'
import { PinHost } from '../components/PinHost'
import { BatteryWatcher } from '../power/BatteryWatcher'
import { DisplayManager } from '../power/DisplayManager'
import { Boot } from './Boot'
import { createAppRouter } from './router'
import { Viewport } from './Viewport'

export function App() {
  const [router] = useState(() => createAppRouter())
  return (
    <Viewport>
      <Boot>
        <RouterProvider router={router} />
        <PinHost />
        <OnScreenKeyboard />
        <BatteryWatcher />
        <DisplayManager />
      </Boot>
    </Viewport>
  )
}
