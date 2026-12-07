import { useState } from 'react'
import { RouterProvider } from 'react-router'
import { Boot } from './Boot'
import { createAppRouter } from './router'
import { Viewport } from './Viewport'

export function App() {
  const [router] = useState(() => createAppRouter())
  return (
    <Viewport>
      <Boot>
        <RouterProvider router={router} />
      </Boot>
    </Viewport>
  )
}
