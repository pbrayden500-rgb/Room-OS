import { createHashRouter, createMemoryRouter, Link, type RouteObject } from 'react-router'
import { BUILD_TARGET } from '../lib/env'
import { DevicesScreen } from '../screens/DevicesScreen'
import { HomeScreen } from '../screens/HomeScreen'
import { RoutineEditorScreen } from '../screens/RoutineEditorScreen'
import { RoutinesScreen } from '../screens/RoutinesScreen'
import { SceneEditorScreen } from '../screens/SceneEditorScreen'
import { ScenesScreen } from '../screens/ScenesScreen'
import { AppShell } from './AppShell'
import { AssistantScreen } from '../screens/AssistantScreen'
import { ClimateScreen } from '../screens/ClimateScreen'
import { MusicScreen } from '../screens/MusicScreen'
import { CustomizeScreen } from '../screens/CustomizeScreen'
import { Planned } from './Planned'

const p = (title: string, milestone: string) => <Planned title={title} milestone={milestone} />

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'devices', element: <DevicesScreen /> },
      { path: 'scenes', element: <ScenesScreen /> },
      { path: 'scenes/:id', element: <SceneEditorScreen /> },
      { path: 'assistant', element: <AssistantScreen /> },
      { path: 'routines', element: <RoutinesScreen /> },
      { path: 'routines/:id', element: <RoutineEditorScreen /> },
      { path: 'climate', element: <ClimateScreen /> },
      { path: 'music', element: <MusicScreen /> },
      { path: 'customize', element: <CustomizeScreen /> },
      {
        path: 'more',
        element: (
          <Planned title="More" milestone="M8">
            <nav className="chips" aria-label="Available now">
              <Link className="chip" to="/assistant">
                Assistant
              </Link>
              <Link className="chip" to="/music">
                Music sync
              </Link>
              <Link className="chip" to="/customize">
                Customize
              </Link>
            </nav>
          </Planned>
        ),
      },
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
