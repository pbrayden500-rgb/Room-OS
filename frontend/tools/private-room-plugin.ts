import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import type { Plugin } from 'vite'

/**
 * Dev-server-only access to the owner's private room artwork.
 *
 * Personal artwork lives in `frontend/room-private/` (git-ignored, never bundled).
 * During `npm run dev` it is served at `/room-private/…` so a local manifest can be
 * previewed. Production builds never include this folder (it is not in `public/`).
 */
export function privateRoomPlugin(): Plugin {
  const root = resolve(process.cwd(), 'room-private')
  const types: Record<string, string> = {
    '.json': 'application/json',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
  }
  return {
    name: 'room-os-private-room',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/room-private', (req, res) => {
        const rel = normalize(decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/'))
        const file = join(root, rel)
        const type = types[extname(file).toLowerCase()]
        if (!file.startsWith(root) || !type || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', type)
        res.setHeader('Cache-Control', 'no-store')
        res.end(readFileSync(file))
      })
    },
  }
}
