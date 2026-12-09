import type { ComponentType } from 'react'
import { createHashRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router'
import { BUILD_TARGET } from '../lib/env'
import { DevicesScreen } from '../screens/DevicesScreen'
import { HomeScreen } from '../screens/HomeScreen'
import { ScenesScreen } from '../screens/ScenesScreen'
import { AppShell } from './AppShell'
import { NotFound } from './NotFound'
import { RouteError } from './RouteError'
import { RouteLoading } from './RouteLoading'

/**
 * Core room control (Home, Lights, Scenes) is in the first bundle so it never waits on
 * another download. Every other screen loads on first visit and is then cached.
 */
function screen<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return async () => ({ Component: (await load())[name] })
}

export const routes: RouteObject[] = [
  // First-run setup was removed (UI refinement): old links land on Home.
  { path: '/setup', element: <Navigate to="/" replace /> },
  {
    path: '/',
    element: <AppShell />,
    hydrateFallbackElement: <RouteLoading />,
    children: [
      {
        // Pathless layer: a screen that fails to load or crashes keeps the navigation.
        errorElement: <RouteError />,
        children: [
          { index: true, element: <HomeScreen /> },
          { path: 'devices', element: <DevicesScreen /> },
          { path: 'scenes', element: <ScenesScreen /> },
          {
            path: 'scenes/:id',
            lazy: screen(() => import('../screens/SceneEditorScreen'), 'SceneEditorScreen'),
          },
          {
            path: 'routines',
            lazy: screen(() => import('../screens/RoutinesScreen'), 'RoutinesScreen'),
          },
          {
            path: 'routines/:id',
            lazy: screen(() => import('../screens/RoutineEditorScreen'), 'RoutineEditorScreen'),
          },
          {
            path: 'climate',
            lazy: screen(() => import('../screens/ClimateScreen'), 'ClimateScreen'),
          },
          {
            path: 'settings',
            lazy: screen(() => import('../screens/SettingsScreen'), 'SettingsScreen'),
          },
          // Customize, More and Diagnostics now live in Settings: old links still work.
          { path: 'customize', element: <Navigate to="/settings?tab=appearance" replace /> },
          { path: 'diagnostics', element: <Navigate to="/settings?tab=diagnostics" replace /> },
          { path: 'more', element: <Navigate to="/settings" replace /> },
          { path: '*', element: <NotFound /> },
        ],
      },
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
