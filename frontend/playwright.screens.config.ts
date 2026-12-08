import { defineConfig } from '@playwright/test'
import { webServer } from './e2e/viewports.ts'

/**
 * Screenshot gallery (`npm run screenshots`), not a test suite. Writes PNGs and a README
 * to design/previews/prototype/. Placeholder artwork and simulated data only.
 */
export default defineConfig({
  testDir: './e2e/gallery',
  testMatch: /.*\.screens\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    locale: 'en-US',
    timezoneId: 'America/New_York',
    browserName: 'chromium',
  },
  webServer,
})
