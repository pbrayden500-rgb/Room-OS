import { useState } from 'react'
import { RouterProvider } from 'react-router'
import { createAppRouter } from './router'
import { Viewport } from './Viewport'

export function App() {
  const [router] = useState(() => createAppRouter())
  return (
    <Viewport>
      <RouterProvider router={router} />
    </Viewport>
  )
}
