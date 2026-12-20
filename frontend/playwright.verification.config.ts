import { defineConfig } from '@playwright/test'

// The spec owns its backend process so it can really stop and restart it on the same DB.
export default defineConfig({
  testDir: './e2e-verification',
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 120_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8781',
    viewport: { width: 1280, height: 720 },
    locale: 'en-US',
    timezoneId: 'America/New_York',
    // This suite may use private art: never write traces, video or screenshots to disk.
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
})
