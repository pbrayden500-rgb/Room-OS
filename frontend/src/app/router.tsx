import { createHashRouter, createMemoryRouter, type RouteObject } from 'react-router'
import { BUILD_TARGET } from '../lib/env'
import { DevicesScreen } from '../screens/DevicesScreen'
import { HomeScreen } from '../screens/HomeScreen'
import { AppShell } from './AppShell'
import { Planned } from './Planned'

const p = (title: string, milestone: string) => <Planned title={title} milestone={milestone} />

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'devices', element: <DevicesScreen /> },
      { path: 'scenes', element: p('Scenes', 'M5') },
      { path: 'routines', element: p('Routines', 'M6') },
      { path: 'climate', element: p('Climate', 'M6') },
      { path: 'more', element: p('More', 'M8') },
      { path: '*', element: p('Not found', '—') },
    ],
  },
]

/**
 * Hash routing works from a LAN dev server, a file and the Pi kiosk. The private
 * Claude preview only passes plain `#name` hashes, so artifact builds route in memory.
 */
export function createAppRouter() {
  return BUILD_TARGET === 'artifact' ? createMemoryRouter(routes) : createHashRouter(routes)
}
