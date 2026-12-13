/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { privateRoomPlugin } from './tools/private-room-plugin.ts'

// Build modes:
//   default   → simulator app for the LAN dev server and the end-to-end tests (hash routing)
//   backend   → `npm run dev:backend`: HttpApi against the local service, proxied on :8000
//   pi        → `npm run build:pi`: HttpApi build served by the service (ROOMOS_STATIC_DIR)
//   artifact  → self-contained simulator build for the private Claude preview (memory routing,
//               no private room folder, relative asset paths)
export default defineConfig(({ mode }) => {
  // The hosted preview must never reference the owner's private room artwork.
  if (mode === 'artifact' && /room-private/.test(process.env.VITE_ROOM_PACKAGE ?? ''))
    throw new Error('VITE_ROOM_PACKAGE must not name the private package in the artifact build')
  return {
    base: './',
    plugins: [react(), privateRoomPlugin()],
    build: {
      outDir: mode === 'artifact' ? 'dist-artifact' : mode === 'pi' ? 'dist-pi' : 'dist',
      target: 'es2022',
      sourcemap: false,
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 350,
      // room-verify.html: the room picture check (not linked from the app; not in the preview).
      rollupOptions:
        mode === 'artifact'
          ? undefined
          : { input: { main: 'index.html', verify: 'room-verify.html' } },
    },
    server: {
      port: 5173,
      // Same-origin requests in development: the session cookie and Origin checks work as on the Pi.
      proxy:
        mode === 'backend'
          ? { '/api': { target: 'http://127.0.0.1:8000', ws: true, changeOrigin: false } }
          : undefined,
    },
    preview: { port: 4173 },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      restoreMocks: true,
    },
  }
})
