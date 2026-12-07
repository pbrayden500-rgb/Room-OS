import { defineConfig } from '@playwright/test'
import { VIEWPORTS, webServer, type ViewportName } from './e2e/viewports.ts'

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    screenshot: 'only-on-failure',
    locale: 'en-US',
    timezoneId: 'America/New_York',
  },
  projects: (Object.keys(VIEWPORTS) as ViewportName[]).map((name) => ({
    name,
    use: { browserName: 'chromium' as const, ...VIEWPORTS[name] },
  })),
  webServer,
})
