/**
 * Generates the PLACEHOLDER room package used by the prototype's room view:
 *
 *   public/room/placeholder/<viewpoint>-<night|day>.webp     unlit backgrounds
 *   public/room/placeholder/masks/<viewpoint>/<element>-<surface>.webp
 *                                                           light masks (alpha = light)
 *   src/room/placeholder-room.json                          room manifest (schema 2)
 *
 * A tiny CPU ray caster renders a generic box room (tools/placeholder-room/scene.ts) from
 * each camera. Backgrounds get soft ambient occlusion and window light; each light
 * element gets per-surface masks (ceiling, wall, floor, furniture) computed from its
 * own light points with shadows, so overlays follow the room's surfaces instead of
 * being circular blobs. Backgrounds and masks come from the same geometry and camera,
 * so they line up exactly, and hotspots are the projected fixture positions.
 *
 * This is placeholder art only. It is not the owner's room and must be replaced by the
 * owner's own artwork (docs/ROOM_ARTWORK_INTEGRATION.md).
 *
 * Usage (development machine with the Playwright Chromium, used only to encode WebP):
 *   npm run room:placeholder
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { chromium } from '@playwright/test'
import {
  ANCHORS,
  BOXES,
  CAMERAS,
  DOOR,
  LIGHTS,
  MATERIALS,
  ROOM,
  WINDOW,
  type CameraDef,
  type LightDef,
  type Surface,
  type Vec3,
} from './scene.ts'

const ART_W = 1536
const ART_H = 1024
const MASK_W = 768
const MASK_H = 512
const SURFACES: Surface[] = ['ceiling', 'wall', 'floor', 'furniture']
const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '../..')
const PUBLIC_DIR = join(ROOT, 'public/room/placeholder')
const MANIFEST_FILE = join(ROOT, 'src/room/placeholder-room.json')

// ---- Geometry -------------------------------------------------------------------
interface Box {
  x0: number
  y0: number
  z0: number
  x1: number
  y1: number
  z1: number
  cx: number
  cy: number
  cz: number
  hx: number
  hy: number
  hz: number
  name: string
  albedo: Vec3
  surface: Surface
  ao: boolean
}

const boxes: Box[] = BOXES.map((b) => {
  const m = MATERIALS[b.mat]
  return {
    x0: b.min[0],
    y0: b.min[1],
    z0: b.min[2],
    x1: b.max[0],
    y1: b.max[1],
    z1: b.max[2],
    cx: (b.min[0] + b.max[0]) / 2,
    cy: (b.min[1] + b.max[1]) / 2,
    cz: (b.min[2] + b.max[2]) / 2,
    hx: (b.max[0] - b.min[0]) / 2,
    hy: (b.max[1] - b.min[1]) / 2,
    hz: (b.max[2] - b.min[2]) / 2,
    name: b.name,
    albedo: m.albedo as Vec3,
    surface: m.surface as Surface,
    ao: b.ao !== false,
  }
})
const aoBoxes = boxes.filter((b) => b.ao)
const boxIndex = new Map(boxes.map((b, i) => [b.name, i]))

const { w: RW, h: RH, d: RD } = ROOM
// Room planes are objects 1000…1005: floor, ceiling, left, right, front (door), far.
const FLOOR = 1000
const CEIL = 1001
const LEFT = 1002
const RIGHT = 1003
const FRONT = 1004
const FAR = 1005

// Scratch hit record (avoids allocations in hot loops).
let hitT = 0
let hitObj = -1
let hitNx = 0
let hitNy = 0
let hitNz = 0

const safeInv = (d: number) => 1 / (Math.abs(d) < 1e-9 ? (d < 0 ? -1e-9 : 1e-9) : d)

function trace(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): boolean {
  const ix = safeInv(dx)
  const iy = safeInv(dy)
  const iz = safeInv(dz)
  // Room shell: exit distance from inside the box.
  const tx = dx > 0 ? (RW - ox) * ix : -ox * ix
  const ty = dy > 0 ? (RH - oy) * iy : -oy * iy
  const tz = dz > 0 ? (RD - oz) * iz : -oz * iz
  hitT = tx
  hitObj = dx > 0 ? RIGHT : LEFT
  hitNx = dx > 0 ? -1 : 1
  hitNy = 0
  hitNz = 0
  if (ty < hitT) {
    hitT = ty
    hitObj = dy > 0 ? CEIL : FLOOR
    hitNx = 0
    hitNy = dy > 0 ? -1 : 1
    hitNz = 0
  }
  if (tz < hitT) {
    hitT = tz
    hitObj = dz > 0 ? FAR : FRONT
    hitNx = 0
    hitNy = 0
    hitNz = dz > 0 ? -1 : 1
  }
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]!
    let t1 = (b.x0 - ox) * ix
    let t2 = (b.x1 - ox) * ix
    let tmin = Math.min(t1, t2)
    let tmax = Math.max(t1, t2)
    let axis = 0
    t1 = (b.y0 - oy) * iy
    t2 = (b.y1 - oy) * iy
    const ymin = Math.min(t1, t2)
    if (ymin > tmin) {
      tmin = ymin
      axis = 1
    }
    tmax = Math.min(tmax, Math.max(t1, t2))
    t1 = (b.z0 - oz) * iz
    t2 = (b.z1 - oz) * iz
    const zmin = Math.min(t1, t2)
    if (zmin > tmin) {
      tmin = zmin
      axis = 2
    }
    tmax = Math.min(tmax, Math.max(t1, t2))
    if (tmax >= tmin && tmin > 1e-6 && tmin < hitT) {
      hitT = tmin
      hitObj = i
      hitNx = axis === 0 ? (dx > 0 ? -1 : 1) : 0
      hitNy = axis === 1 ? (dy > 0 ? -1 : 1) : 0
      hitNz = axis === 2 ? (dz > 0 ? -1 : 1) : 0
    }
  }
  return true
}

/** True if any box blocks the segment from o towards o + d·maxT. */
function occluded(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxT: number,
  skip: Set<number> | null,
): boolean {
  const ix = safeInv(dx)
  const iy = safeInv(dy)
  const iz = safeInv(dz)
  for (let i = 0; i < boxes.length; i++) {
    if (skip?.has(i)) continue
    const b = boxes[i]!
    let t1 = (b.x0 - ox) * ix
    let t2 = (b.x1 - ox) * ix
    let tmin = Math.min(t1, t2)
    let tmax = Math.max(t1, t2)
    t1 = (b.y0 - oy) * iy
    t2 = (b.y1 - oy) * iy
    tmin = Math.max(tmin, Math.min(t1, t2))
    tmax = Math.min(tmax, Math.max(t1, t2))
    t1 = (b.z0 - oz) * iz
    t2 = (b.z1 - oz) * iz
    tmin = Math.max(tmin, Math.min(t1, t2))
    tmax = Math.min(tmax, Math.max(t1, t2))
    if (tmax >= tmin && tmax > 1e-5 && tmin < maxT) return true
  }
  return false
}

/** Signed distance to the nearest surface (positive inside the room, outside boxes). */
function sdf(px: number, py: number, pz: number): number {
  let d = Math.min(px, RW - px, py, RH - py, pz, RD - pz)
  for (let i = 0; i < aoBoxes.length; i++) {
    const b = aoBoxes[i]!
    const qx = Math.abs(px - b.cx) - b.hx
    const qy = Math.abs(py - b.cy) - b.hy
    const qz = Math.abs(pz - b.cz) - b.hz
    const ox = Math.max(qx, 0)
    const oy = Math.max(qy, 0)
    const oz = Math.max(qz, 0)
    const bd = Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0)
    if (bd < d) d = bd
  }
  return d
}

function ambientOcclusion(
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
): number {
  let occ = 0
  let sca = 1
  for (let i = 0; i < 5; i++) {
    const h = 0.03 + 0.09 * i
    const d = sdf(px + nx * h, py + ny * h, pz + nz * h)
    occ += Math.max(0, h - d) * sca
    sca *= 0.72
  }
  return Math.min(1, Math.max(0, 1 - 1.5 * occ))
}

// ---- Materials and decals ----------------------------------------------------------
const hash = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

interface Surf {
  albedo: Vec3
  surface: Surface
  /** Seen-through glass: shows the sky, not a lit surface. */
  glass: boolean
  /** Region id for anti-aliasing edge detection. */
  region: number
}

function surfaceAt(obj: number, px: number, py: number, pz: number): Surf {
  if (obj < 1000) {
    const b = boxes[obj]!
    return { albedo: b.albedo, surface: b.surface, glass: false, region: obj }
  }
  if (obj === FLOOR) {
    const bw = 0.16
    const bi = Math.floor(px / bw)
    const off = hash(bi) * 1.4
    const seg = Math.floor((pz + off) / 1.4)
    const tone = 0.84 + 0.28 * hash(bi * 131 + seg * 7)
    const fx = px / bw - bi
    const fz = (pz + off) / 1.4 - seg
    const seam = Math.min(smooth(0, 0.025, fx), smooth(0, 0.025, 1 - fx), smooth(0, 0.004, fz))
    const k = tone * (0.6 + 0.4 * seam)
    const a = MATERIALS.floor.albedo
    return { albedo: [a[0] * k, a[1] * k, a[2] * k], surface: 'floor', glass: false, region: FLOOR }
  }
  if (obj === CEIL)
    return {
      albedo: MATERIALS.ceiling.albedo as Vec3,
      surface: 'ceiling',
      glass: false,
      region: CEIL,
    }
  if (obj === RIGHT && py > WINDOW.y0 && py < WINDOW.y1 && pz > WINDOW.z0 && pz < WINDOW.z1) {
    const f = WINDOW.frame
    const mid = (WINDOW.z0 + WINDOW.z1) / 2
    const frame =
      py < WINDOW.y0 + f ||
      py > WINDOW.y1 - f ||
      pz < WINDOW.z0 + f ||
      pz > WINDOW.z1 - f ||
      Math.abs(pz - mid) < f / 2
    if (frame) return { albedo: [0.12, 0.12, 0.12], surface: 'wall', glass: false, region: 2000 }
    return { albedo: [0, 0, 0], surface: 'wall', glass: true, region: 2001 }
  }
  if (obj === FRONT && px > DOOR.x0 && px < DOOR.x1 && py < DOOR.y1) {
    const f = DOOR.frame
    const frame = px < DOOR.x0 + f || px > DOOR.x1 - f || py > DOOR.y1 - f
    const handle = Math.abs(px - (DOOR.x1 - 0.12)) < 0.05 && Math.abs(py - 1.02) < 0.015
    if (frame || handle)
      return { albedo: [0.3, 0.29, 0.27], surface: 'wall', glass: false, region: 2002 }
    return { albedo: MATERIALS.door.albedo as Vec3, surface: 'wall', glass: false, region: 2003 }
  }
  return { albedo: MATERIALS.wall.albedo as Vec3, surface: 'wall', glass: false, region: obj }
}

// ---- Window and sun light (backgrounds only) ------------------------------------------
const WIN_CORNERS: Vec3[] = [
  [RW, WINDOW.y0, WINDOW.z0],
  [RW, WINDOW.y1, WINDOW.z0],
  [RW, WINDOW.y1, WINDOW.z1],
  [RW, WINDOW.y0, WINDOW.z1],
]
const WIN_SAMPLES: Vec3[] = []
for (let i = 0; i < 3; i++)
  for (let j = 0; j < 3; j++)
    WIN_SAMPLES.push([
      RW - 0.002,
      WINDOW.y0 + ((i + 0.5) / 3) * (WINDOW.y1 - WINDOW.y0),
      WINDOW.z0 + ((j + 0.5) / 3) * (WINDOW.z1 - WINDOW.z0),
    ])

/** Lambert's formula: form factor from a point to the window polygon (0 … 1). */
function windowFormFactor(
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
): number {
  if (px > RW - 1e-3) return 0
  // Window entirely behind the surface: no light.
  if (WIN_CORNERS.every((c) => (c[0] - px) * nx + (c[1] - py) * ny + (c[2] - pz) * nz <= 0))
    return 0
  let sum = 0
  for (let i = 0; i < 4; i++) {
    const a = WIN_CORNERS[i]!
    const b = WIN_CORNERS[(i + 1) % 4]!
    let ax = a[0] - px
    let ay = a[1] - py
    let az = a[2] - pz
    let bx = b[0] - px
    let by = b[1] - py
    let bz = b[2] - pz
    const la = Math.hypot(ax, ay, az)
    const lb = Math.hypot(bx, by, bz)
    ax /= la
    ay /= la
    az /= la
    bx /= lb
    by /= lb
    bz /= lb
    const theta = Math.acos(Math.min(1, Math.max(-1, ax * bx + ay * by + az * bz)))
    let cx = ay * bz - az * by
    let cy = az * bx - ax * bz
    let cz = ax * by - ay * bx
    const lc = Math.hypot(cx, cy, cz) || 1
    cx /= lc
    cy /= lc
    cz /= lc
    sum += theta * (cx * nx + cy * ny + cz * nz)
  }
  return Math.min(1, Math.abs(sum) / (2 * Math.PI))
}

function windowVisibility(px: number, py: number, pz: number): number {
  let vis = 0
  for (const s of WIN_SAMPLES) {
    const dx = s[0] - px
    const dy = s[1] - py
    const dz = s[2] - pz
    const l = Math.hypot(dx, dy, dz)
    if (!occluded(px, py, pz, dx / l, dy / l, dz / l, l, null)) vis++
  }
  return vis / WIN_SAMPLES.length
}

const SUN: Vec3 = (() => {
  const v: Vec3 = [0.72, 0.52, 0.46]
  const l = Math.hypot(...v)
  return [v[0] / l, v[1] / l, v[2] / l]
})()

/** Sun through the window (day only), with soft edges and the mullion shadow. */
function sunLight(px: number, py: number, pz: number, nx: number, ny: number, nz: number): number {
  const cos = nx * SUN[0] + ny * SUN[1] + nz * SUN[2]
  if (cos <= 0 || px >= RW - 1e-3) return 0
  const t = (RW - px) / SUN[0]
  const y = py + SUN[1] * t
  const z = pz + SUN[2] * t
  const f = WINDOW.frame
  const mid = (WINDOW.z0 + WINDOW.z1) / 2
  const soft = 0.02 + 0.01 * t
  let k =
    smooth(WINDOW.y0 + f - soft, WINDOW.y0 + f + soft, y) *
    smooth(WINDOW.y1 - f + soft, WINDOW.y1 - f - soft, y) *
    smooth(WINDOW.z0 + f - soft, WINDOW.z0 + f + soft, z) *
    smooth(WINDOW.z1 - f + soft, WINDOW.z1 - f - soft, z)
  k *= smooth(f / 2 - soft, f / 2 + soft, Math.abs(z - mid))
  if (k <= 0) return 0
  if (occluded(px, py, pz, SUN[0], SUN[1], SUN[2], t, null)) return 0
  return k * cos
}

// ---- Camera ------------------------------------------------------------------------
interface Cam {
  def: CameraDef
  px: number
  py: number
  pz: number
  f: Vec3
  r: Vec3
  u: Vec3
  tanX: number
  tanY: number
}

function makeCam(def: CameraDef): Cam {
  const f0: Vec3 = [
    def.target[0] - def.pos[0],
    def.target[1] - def.pos[1],
    def.target[2] - def.pos[2],
  ]
  const lf = Math.hypot(...f0)
  const f: Vec3 = [f0[0] / lf, f0[1] / lf, f0[2] / lf]
  // Left-handed axes (x right, y up, z away): right = up × forward.
  const r0: Vec3 = [f[2], 0, -f[0]]
  const lr = Math.hypot(...r0)
  const r: Vec3 = [r0[0] / lr, r0[1] / lr, r0[2] / lr]
  const u: Vec3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]
  const tanX = Math.tan((def.fovX * Math.PI) / 360)
  return {
    def,
    px: def.pos[0],
    py: def.pos[1],
    pz: def.pos[2],
    f,
    r,
    u,
    tanX,
    tanY: (tanX * ART_H) / ART_W,
  }
}

/** Primary ray for normalized image coordinates; returns false if it misses the room. */
function cameraRay(cam: Cam, nx: number, ny: number, out: number[]): boolean {
  const sx = (2 * nx - 1) * cam.tanX
  const sy = (1 - 2 * ny) * cam.tanY
  let dx = cam.f[0] + cam.r[0] * sx + cam.u[0] * sy
  let dy = cam.f[1] + cam.r[1] * sx + cam.u[1] * sy
  let dz = cam.f[2] + cam.r[2] * sx + cam.u[2] * sy
  const l = Math.hypot(dx, dy, dz)
  dx /= l
  dy /= l
  dz /= l
  let ox = cam.px
  let oy = cam.py
  let oz = cam.pz
  if (oz < 0) {
    // Cut-away view from just outside the door wall: start the ray at the wall plane.
    if (dz <= 0) return false
    const t = (1e-4 - oz) / dz
    ox += dx * t
    oy += dy * t
    oz += dz * t
    if (ox < 0 || ox > RW || oy < 0 || oy > RH) return false
  }
  out[0] = ox
  out[1] = oy
  out[2] = oz
  out[3] = dx
  out[4] = dy
  out[5] = dz
  return true
}

function project(cam: Cam, p: Vec3): { x: number; y: number; z: number } {
  const vx = p[0] - cam.px
  const vy = p[1] - cam.py
  const vz = p[2] - cam.pz
  const xc = vx * cam.r[0] + vy * cam.r[1] + vz * cam.r[2]
  const yc = vx * cam.u[0] + vy * cam.u[1] + vz * cam.u[2]
  const zc = vx * cam.f[0] + vy * cam.f[1] + vz * cam.f[2]
  return { x: 0.5 + xc / zc / cam.tanX / 2, y: 0.5 - yc / zc / cam.tanY / 2, z: zc }
}

// ---- Sampling with adaptive anti-aliasing -------------------------------------------
/**
 * Renders `channels` values per pixel. `shade` writes into `acc` (length = channels)
 * for one primary ray and returns a region id; pixels whose neighbours belong to a
 * different region are re-sampled 3 × 3.
 */
function renderBuffer(
  cam: Cam,
  w: number,
  h: number,
  channels: number,
  shade: (ray: number[], acc: Float32Array) => number,
): Float32Array {
  const out = new Float32Array(w * h * channels)
  const regions = new Int32Array(w * h)
  const ray = [0, 0, 0, 0, 0, 0]
  const acc = new Float32Array(channels)
  const sample = (x: number, y: number) => {
    acc.fill(0)
    if (!cameraRay(cam, x / w, y / h, ray)) return -1
    return shade(ray, acc)
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      regions[y * w + x] = sample(x + 0.5, y + 0.5)
      out.set(acc, (y * w + x) * channels)
    }
  const sum = new Float32Array(channels)
  let resampled = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = regions[y * w + x]!
      const edge =
        (x > 0 && regions[y * w + x - 1] !== r) ||
        (x < w - 1 && regions[y * w + x + 1] !== r) ||
        (y > 0 && regions[(y - 1) * w + x] !== r) ||
        (y < h - 1 && regions[(y + 1) * w + x] !== r)
      if (!edge) continue
      resampled++
      sum.fill(0)
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          sample(x + (i + 0.5) / 3, y + (j + 0.5) / 3)
          for (let c = 0; c < channels; c++) sum[c]! += acc[c]! / 9
        }
      out.set(sum, (y * w + x) * channels)
    }
  console.log(`    ${w}×${h}: ${((resampled / (w * h)) * 100).toFixed(1)} % of pixels anti-aliased`)
  return out
}

// ---- Backgrounds ---------------------------------------------------------------------
interface Variant {
  id: 'night' | 'day'
  ambient: Vec3
  sky: Vec3
  sun: Vec3
  exposure: number
}

const VARIANTS: Variant[] = [
  {
    id: 'night',
    ambient: [0.058, 0.06, 0.07],
    sky: [0.05, 0.065, 0.11],
    sun: [0, 0, 0],
    exposure: 1.0,
  },
  {
    id: 'day',
    ambient: [0.42, 0.405, 0.385],
    sky: [2.4, 2.6, 2.95],
    sun: [3.4, 3.1, 2.7],
    exposure: 0.95,
  },
]

function renderBackground(cam: Cam, v: Variant): Float32Array {
  return renderBuffer(cam, ART_W, ART_H, 3, (ray, acc) => {
    trace(ray[0]!, ray[1]!, ray[2]!, ray[3]!, ray[4]!, ray[5]!)
    const px = ray[0]! + ray[3]! * hitT
    const py = ray[1]! + ray[4]! * hitT
    const pz = ray[2]! + ray[5]! * hitT
    const s = surfaceAt(hitObj, px, py, pz)
    if (s.glass) {
      // Sky seen through the glass: brighter towards the top.
      const g = 0.75 + 0.35 * ((py - WINDOW.y0) / (WINDOW.y1 - WINDOW.y0))
      acc[0] = v.sky[0] * g * 0.45
      acc[1] = v.sky[1] * g * 0.45
      acc[2] = v.sky[2] * g * 0.45
      return s.region
    }
    const ex = px + hitNx * 1e-3
    const ey = py + hitNy * 1e-3
    const ez = pz + hitNz * 1e-3
    const ao = ambientOcclusion(px, py, pz, hitNx, hitNy, hitNz)
    const ff = windowFormFactor(ex, ey, ez, hitNx, hitNy, hitNz)
    const vis = ff > 1e-4 ? windowVisibility(ex, ey, ez) : 0
    const sun = v.sun[0] > 0 ? sunLight(ex, ey, ez, hitNx, hitNy, hitNz) : 0
    for (let c = 0; c < 3; c++)
      acc[c] =
        s.albedo[c]! *
        (v.ambient[c]! * ao + v.sky[c]! * ff * vis * (0.55 + 0.45 * ao) + v.sun[c]! * sun)
    return s.region
  })
}

const aces = (x: number) => (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
const srgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)

function toRgba(buf: Float32Array, w: number, h: number, exposure: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const dither = (hash(i * 2654435761) - 0.5) / 255
    for (let c = 0; c < 3; c++) {
      const v = srgb(Math.min(1, Math.max(0, aces(buf[i * 3 + c]! * exposure))))
      out[i * 4 + c] = Math.round((v + dither) * 255)
    }
    out[i * 4 + 3] = 255
  }
  return out
}

// ---- Light masks -----------------------------------------------------------------------
interface PreparedLight {
  def: LightDef
  glow: Set<number>
  dir: Vec3
}

function prepare(def: LightDef): PreparedLight {
  const l = Math.hypot(...def.dir)
  const glow = new Set(def.glow.map((n) => boxIndex.get(n)!))
  return { def, glow, dir: [def.dir[0] / l, def.dir[1] / l, def.dir[2] / l] }
}

/** Channels: element × surface. Values are linear "added radiance" before exposure. */
function renderMasks(cam: Cam, lights: PreparedLight[]): Float32Array {
  const nS = SURFACES.length
  const covBase = lights.length * nS
  // Channels: element × surface radiance, then one coverage channel per surface.
  return renderBuffer(cam, MASK_W, MASK_H, covBase + nS, (ray, acc) => {
    trace(ray[0]!, ray[1]!, ray[2]!, ray[3]!, ray[4]!, ray[5]!)
    const obj = hitObj
    const nx = hitNx
    const ny = hitNy
    const nz = hitNz
    const px = ray[0]! + ray[3]! * hitT
    const py = ray[1]! + ray[4]! * hitT
    const pz = ray[2]! + ray[5]! * hitT
    const s = surfaceAt(obj, px, py, pz)
    if (s.glass) return s.region
    acc[covBase + SURFACES.indexOf(s.surface)] = 1
    const lum = 0.2126 * s.albedo[0] + 0.7152 * s.albedo[1] + 0.0722 * s.albedo[2]
    const ex = px + nx * 1e-3
    const ey = py + ny * 1e-3
    const ez = pz + nz * 1e-3
    const ao = ambientOcclusion(px, py, pz, nx, ny, nz)
    for (let li = 0; li < lights.length; li++) {
      const L = lights[li]!
      if (L.glow.has(obj)) {
        acc[li * nS + SURFACES.indexOf(L.def.mount)] = 12
        continue
      }
      let e = 0
      const pts = L.def.points
      for (const q of pts) {
        let lx = q[0] - ex
        let ly = q[1] - ey
        let lz = q[2] - ez
        const d2 = lx * lx + ly * ly + lz * lz
        const d = Math.sqrt(d2)
        lx /= d
        ly /= d
        lz /= d
        const cosS = nx * lx + ny * ly + nz * lz
        if (cosS <= 0) continue
        const pat = Math.max(0, -(lx * L.dir[0] + ly * L.dir[1] + lz * L.dir[2])) ** L.def.k
        if (pat <= 0) continue
        if (occluded(ex, ey, ez, lx, ly, lz, d, L.glow)) continue
        e += (cosS * pat) / (d2 + 0.02)
      }
      e = (e * L.def.power) / pts.length
      acc[li * nS + SURFACES.indexOf(s.surface)] = lum * (e + L.def.fill * ao)
    }
    return s.region
  })
}

interface MaskImage {
  surface: Surface
  rgba: Uint8ClampedArray
  w: number
  h: number
  box: { x: number; y: number; w: number; h: number }
  energy: number
}

/** Separable 5-tap Gaussian blur (σ ≈ 1 px). */
function blur(src: Float32Array, w: number, h: number): Float32Array {
  const k = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16]
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0
      for (let i = -2; i <= 2; i++)
        a += k[i + 2]! * src[y * w + Math.min(w - 1, Math.max(0, x + i))]!
      tmp[y * w + x] = a
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0
      for (let i = -2; i <= 2; i++)
        a += k[i + 2]! * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x]!
      out[y * w + x] = a
    }
  return out
}

function extractMasks(
  buf: Float32Array,
  li: number,
  nLights: number,
  exposure: number,
): MaskImage[] {
  const nS = SURFACES.length
  const C = nLights * nS + nS
  const N = MASK_W * MASK_H
  const out: MaskImage[] = []
  const energies: number[] = []
  const alphas = SURFACES.map((_, si) => {
    const v = new Float32Array(N)
    const c = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      v[i] = buf[i * C + li * nS + si]!
      c[i] = buf[i * C + nLights * nS + si]!
    }
    // Edge-aware smoothing: average only over pixels of the same surface, apply the
    // exposure curve to that radiance, then scale by this pixel's coverage so
    // anti-aliased edges stay soft even where the light saturates.
    const bv = blur(v, MASK_W, MASK_H)
    const bc = blur(c, MASK_W, MASK_H)
    const a = new Uint8ClampedArray(N)
    let energy = 0
    for (let i = 0; i < N; i++) {
      if (c[i]! <= 0) continue
      const radiance = bv[i]! / Math.max(bc[i]!, 1e-4)
      const value = c[i]! * (1 - Math.exp(-radiance * exposure))
      a[i] = Math.round(value * 255)
      energy += value
    }
    energies.push(energy)
    return a
  })
  const total = energies.reduce((x, y) => x + y, 0) || 1
  SURFACES.forEach((surface, si) => {
    const a = alphas[si]!
    if (energies[si]! / total < 0.015) return
    let x0 = MASK_W
    let y0 = MASK_H
    let x1 = -1
    let y1 = -1
    for (let y = 0; y < MASK_H; y++)
      for (let x = 0; x < MASK_W; x++)
        if (a[y * MASK_W + x]! > 2) {
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
    if (x1 < 0) return
    const pad = 3
    x0 = Math.max(0, x0 - pad)
    y0 = Math.max(0, y0 - pad)
    x1 = Math.min(MASK_W - 1, x1 + pad)
    y1 = Math.min(MASK_H - 1, y1 + pad)
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    const rgba = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4
        rgba[o] = 255
        rgba[o + 1] = 255
        rgba[o + 2] = 255
        rgba[o + 3] = a[(y + y0) * MASK_W + x + x0]!
      }
    const r4 = (n: number) => Math.round(n * 10000) / 10000
    out.push({
      surface,
      rgba,
      w,
      h,
      box: { x: r4(x0 / MASK_W), y: r4(y0 / MASK_H), w: r4(w / MASK_W), h: r4(h / MASK_H) },
      energy: energies[si]! / total,
    })
  })
  return out
}

// ---- Encoding (Chromium canvas → WebP) ---------------------------------------------------
type Encoder = (
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  quality: number,
  label?: string,
) => Promise<Buffer>

async function makeEncoder(): Promise<{ encode: Encoder; close: () => Promise<void> }> {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const encode: Encoder = async (rgba, w, h, quality, label) => {
    const b64 = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength).toString('base64')
    const out = await page.evaluate(
      ({ b64, w, h, quality, label }) => {
        const bin = atob(b64)
        const arr = new Uint8ClampedArray(bin.length)
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')!
        ctx.putImageData(new ImageData(arr, w, h), 0, 0)
        if (label) {
          ctx.font = '600 15px sans-serif'
          ctx.fillStyle = 'rgba(255,255,255,0.32)'
          ctx.fillText(label, Math.round(w * 0.16), Math.round(h * 0.885))
        }
        return canvas.toDataURL('image/webp', quality).split(',')[1]!
      },
      { b64, w, h, quality, label },
    )
    return Buffer.from(out, 'base64')
  }
  return { encode, close: () => browser.close() }
}

// ---- Main ------------------------------------------------------------------------------------
function checkCameras() {
  for (const def of CAMERAS) {
    const cam = makeCam(def)
    for (const [deviceId, anchor] of Object.entries(ANCHORS)) {
      const p = project(cam, anchor)
      const ok = p.z > 0 && p.x >= 0.15 && p.x <= 0.85 && p.y >= 0.1 && p.y <= 0.9
      console.log(
        `${def.id} ${deviceId}: ${p.x.toFixed(3)}, ${p.y.toFixed(3)} ${ok ? 'ok' : 'OUTSIDE SAFE AREA'}`,
      )
    }
  }
}

async function main() {
  if (process.argv.includes('--check')) return checkCameras()
  const started = Date.now()
  rmSync(PUBLIC_DIR, { recursive: true, force: true })
  mkdirSync(PUBLIC_DIR, { recursive: true })
  const { encode, close } = await makeEncoder()
  const lights = LIGHTS.map(prepare)
  const r4 = (n: number) => Math.round(n * 10000) / 10000
  let bytes = 0

  const viewpoints = []
  for (const def of CAMERAS) {
    const cam = makeCam(def)
    console.log(`Viewpoint "${def.id}"`)
    const variants: Record<string, { src: string; width: number; height: number }> = {}
    for (const v of VARIANTS) {
      const buf = renderBackground(cam, v)
      const file = `${def.id}-${v.id}.webp`
      const data = await encode(
        toRgba(buf, ART_W, ART_H, v.exposure),
        ART_W,
        ART_H,
        0.86,
        'PLACEHOLDER ROOM · generic, not to scale',
      )
      writeFileSync(join(PUBLIC_DIR, file), data)
      bytes += data.length
      console.log(`  ${file}: ${(data.length / 1024).toFixed(1)} KB`)
      variants[v.id] = { src: `room/placeholder/${file}`, width: ART_W, height: ART_H }
    }

    console.log('  masks')
    const maskBuf = renderMasks(cam, lights)
    mkdirSync(join(PUBLIC_DIR, 'masks', def.id), { recursive: true })
    const layers = []
    for (let li = 0; li < lights.length; li++) {
      const L = lights[li]!.def
      const overlays = []
      for (const m of extractMasks(maskBuf, li, lights.length, L.exposure)) {
        const file = `masks/${def.id}/${L.elementId}-${m.surface}.webp`
        const data = await encode(m.rgba, m.w, m.h, 0.9)
        writeFileSync(join(PUBLIC_DIR, file), data)
        bytes += data.length
        overlays.push({
          type: 'mask',
          id: `${L.elementId}-${m.surface}`,
          src: `room/placeholder/${file}`,
          box: m.box,
          weight: 1,
          surface: m.surface,
          placeholder: true,
        })
      }
      if (overlays.length) layers.push({ elementId: L.elementId, overlays })
      console.log(
        `    ${L.elementId}: ${overlays.map((o) => o.surface).join(', ') || 'not visible'}`,
      )
    }

    const hotspots = []
    for (const [deviceId, anchor] of Object.entries(ANCHORS)) {
      const p = project(cam, anchor)
      const inFrame = p.z > 0 && p.x >= 0.02 && p.x <= 0.98 && p.y >= 0.02 && p.y <= 0.98
      const inSafe = p.x >= 0.15 && p.x <= 0.85 && p.y >= 0.1 && p.y <= 0.9
      if (!inFrame) {
        console.log(`    hotspot ${deviceId}: outside this view (left out)`)
        continue
      }
      if (!inSafe)
        console.warn(
          `    WARNING hotspot ${deviceId} outside the safe area: ${p.x.toFixed(3)}, ${p.y.toFixed(3)}`,
        )
      hotspots.push({
        id: `hs-${def.id}-${deviceId}`,
        deviceId,
        elementId: null,
        x: r4(p.x),
        y: r4(p.y),
        labelSide: 'auto',
      })
    }

    viewpoints.push({
      id: def.id,
      name: def.name,
      artwork: {
        kind: 'placeholder',
        aspect: { w: 3, h: 2 },
        focal: def.focal,
        safeArea: { x: 0.15, y: 0.1, w: 0.7, h: 0.8 },
        background: 'opaque',
        edgeFade: 0.06,
        variants: { night: variants.night, day: variants.day },
      },
      hotspots,
      layers,
    })
  }
  await close()

  const manifest = {
    schema: 2,
    id: 'placeholder-room',
    name: 'Placeholder room',
    placeholder: true,
    defaultViewpointId: CAMERAS[0]!.id,
    viewpoints,
    elements: LIGHTS.map((l) => ({
      id: l.elementId,
      deviceId: l.deviceId,
      name: l.name,
      kind: l.kind,
      placeholder: true,
    })),
    model3d: null,
    version: { n: 1, savedAt: '2026-12-07T00:00:00.000Z', by: 'placeholder' },
  }
  writeFileSync(MANIFEST_FILE, `${JSON.stringify(manifest, null, 2)}\n`)
  writeFileSync(
    join(PUBLIC_DIR, 'README.md'),
    [
      '# Placeholder room package',
      '',
      'Generated by `frontend/tools/placeholder-room/generate.ts` (`npm run room:placeholder`).',
      'Generic, not to scale and not based on the owner’s room. Replace it with the owner’s own',
      'artwork as described in `docs/ROOM_ARTWORK_INTEGRATION.md`; do not edit these files by hand.',
      '',
    ].join('\n'),
  )
  console.log(
    `Done in ${((Date.now() - started) / 1000).toFixed(1)} s, ${(bytes / 1024).toFixed(0)} KB of images.`,
  )
}

await main()
