import type { PlaywrightTestConfig } from '@playwright/test'

/**
 * Supported layouts (Phase 4 directive §11). Sizes are CSS pixels.
 * The panel runs Chromium at a device scale factor of 1.25 (1280 × 720 physical),
 * with 1.5 (853 × 480) as the fallback.
 */
export const VIEWPORTS = {
  panel: { viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1.25, hasTouch: true },
  'panel-fallback': {
    viewport: { width: 853, height: 480 },
    deviceScaleFactor: 1.5,
    hasTouch: true,
  },
  phone: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  'phone-landscape': {
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  tablet: {
    viewport: { width: 820, height: 1180 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  'tablet-landscape': {
    viewport: { width: 1180, height: 820 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
} as const

export type ViewportName = keyof typeof VIEWPORTS

export const EXPECTED_MODE: Record<ViewportName, string> = {
  panel: 'panel',
  'panel-fallback': 'panel',
  phone: 'phone',
  'phone-landscape': 'phone',
  tablet: 'tablet',
  'tablet-landscape': 'tablet',
  desktop: 'desktop',
}

export const MIN_TARGET: Record<string, number> = { panel: 60, phone: 44, tablet: 48, desktop: 40 }

export const webServer: PlaywrightTestConfig['webServer'] = {
  command: 'npm run build && npx vite preview --port 4173 --strictPort',
  url: 'http://localhost:4173',
  reuseExistingServer: !process.env.CI,
  timeout: 180_000,
}
