import { defineConfig } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { VIEWPORTS } from './e2e/viewports.ts'

/**
 * End-to-end tests against the real ROOM OS service (Phase 5): the `pi` build served by the
 * backend on a fresh database, all devices simulated. Run `npm run build:pi` first.
 */
const port = 8766
const data = join(tmpdir(), `room-os-e2e-${process.pid}`)
// The synthetic room package (shipped in the build), never the owner's private artwork:
// the private assets directory is an empty folder for these tests.
const room = join(import.meta.dirname, 'src', 'room', 'bedroom-room.json')
const noPrivateArt = join(data, 'no-private-art')

export default defineConfig({
  testDir: './e2e-backend',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'off',
    screenshot: 'only-on-failure',
    locale: 'en-US',
    timezoneId: 'America/New_York',
    browserName: 'chromium',
    ...VIEWPORTS.panel,
  },
  webServer: {
    command: `rm -rf "${data}" && uv run --frozen --project ../backend room-os`,
    url: `http://127.0.0.1:${port}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ROOMOS_PORT: String(port),
      ROOMOS_DATA_DIR: data,
      ROOMOS_STATIC_DIR: join(import.meta.dirname, 'dist-pi'),
      ROOMOS_TIMEZONE: 'America/New_York',
      ROOMOS_ROOM: room,
      ROOMOS_ROOM_ASSETS_DIR: noPrivateArt,
      ROOMOS_LOG_LEVEL: 'WARNING',
    },
  },
})
