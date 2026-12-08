import type { ComponentType } from 'react'
import { createHashRouter, createMemoryRouter, type RouteObject } from 'react-router'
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
  {
    path: '/setup',
    lazy: screen(() => import('../screens/SetupScreen'), 'SetupScreen'),
    hydrateFallbackElement: <RouteLoading />,
    errorElement: <RouteError />,
  },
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
            path: 'assistant',
            lazy: screen(() => import('../screens/AssistantScreen'), 'AssistantScreen'),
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
          { path: 'music', lazy: screen(() => import('../screens/MusicScreen'), 'MusicScreen') },
          {
            path: 'customize',
            lazy: screen(() => import('../screens/CustomizeScreen'), 'CustomizeScreen'),
          },
          { path: 'more', lazy: screen(() => import('../screens/MoreScreen'), 'MoreScreen') },
          {
            path: 'settings',
            lazy: screen(() => import('../screens/SettingsScreen'), 'SettingsScreen'),
          },
          {
            path: 'diagnostics',
            lazy: screen(() => import('../screens/DiagnosticsScreen'), 'DiagnosticsScreen'),
          },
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
