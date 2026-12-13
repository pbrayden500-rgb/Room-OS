import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import type { Connect, Plugin } from 'vite'

/**
 * Local-only access to the owner's private room artwork (development and preview servers).
 *
 * Personal artwork lives in `frontend/room-private/` (git-ignored, never bundled).
 * During `npm run dev` and `npm run preview` it is served at `/room-private/…` so the private
 * bedroom package (tools/room-package/install_room_package.py) can be reviewed locally.
 * Builds never include this folder (it is not in `public/`); on the Pi the service serves it
 * from ROOMOS_ROOM_ASSETS_DIR.
 */
export function privateRoomPlugin(): Plugin {
  const root = resolve(process.cwd(), 'room-private')
  const types: Record<string, string> = {
    '.json': 'application/json',
    '.webp': 'image/webp',
    '.png': 'image/png',
  }
  const serve: Connect.NextHandleFunction = (req, res) => {
    const rel = normalize(decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/'))
    const file = join(root, rel)
    const type = types[extname(file).toLowerCase()]
    if (!file.startsWith(root + sep) || !type || !existsSync(file) || !statSync(file).isFile()) {
      res.statusCode = 404
      res.end()
      return
    }
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', 'no-cache')
    res.end(readFileSync(file))
  }
  return {
    name: 'room-os-private-room',
    configureServer(server) {
      server.middlewares.use('/room-private', serve)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/room-private', serve)
    },
  }
}
