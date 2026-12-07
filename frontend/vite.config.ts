/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { privateRoomPlugin } from './tools/private-room-plugin.ts'

// Build modes:
//   default   → app for the LAN dev server / future Pi kiosk (hash routing)
//   artifact  → self-contained build for the private Claude preview (memory routing,
//               no private room folder, relative asset paths)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), privateRoomPlugin()],
  build: {
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 350,
  },
  server: { port: 5173 },
  preview: { port: 4173 },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
}))
