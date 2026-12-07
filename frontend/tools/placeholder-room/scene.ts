/**
 * PLACEHOLDER room scene for the generator. A generic bedroom-like box with simple
 * furniture, used only to exercise the hybrid room view (backgrounds, surface masks,
 * hotspots, viewpoints). It is NOT the owner's room, NOT to scale and NOT based on the
 * private reference photographs. Units are metres purely for convenience.
 *
 * Axes: x = left → right (seen from the door), y = floor → ceiling, z = door wall → far wall.
 */
export type Vec3 = [number, number, number]
export type Surface = 'ceiling' | 'wall' | 'floor' | 'furniture'

export const ROOM = { w: 4.0, h: 2.5, d: 4.6 }

export interface Material {
  albedo: Vec3 // linear RGB
  surface: Surface
}

export const MATERIALS = {
  wall: { albedo: [0.6, 0.575, 0.54], surface: 'wall' },
  ceiling: { albedo: [0.66, 0.64, 0.6], surface: 'ceiling' },
  beam: { albedo: [0.36, 0.27, 0.19], surface: 'ceiling' },
  floor: { albedo: [0.34, 0.25, 0.17], surface: 'floor' },
  rug: { albedo: [0.27, 0.26, 0.245], surface: 'floor' },
  bedBase: { albedo: [0.2, 0.19, 0.18], surface: 'furniture' },
  duvet: { albedo: [0.62, 0.6, 0.56], surface: 'furniture' },
  pillow: { albedo: [0.7, 0.68, 0.64], surface: 'furniture' },
  headboard: { albedo: [0.3, 0.26, 0.23], surface: 'furniture' },
  wood: { albedo: [0.3, 0.22, 0.15], surface: 'furniture' },
  dark: { albedo: [0.05, 0.05, 0.05], surface: 'furniture' },
  screen: { albedo: [0.02, 0.022, 0.025], surface: 'furniture' },
  tank: { albedo: [0.05, 0.11, 0.12], surface: 'furniture' },
  frame: { albedo: [0.05, 0.045, 0.04], surface: 'wall' },
  art: { albedo: [0.42, 0.4, 0.37], surface: 'wall' },
  fixture: { albedo: [0.78, 0.77, 0.75], surface: 'ceiling' },
  fixtureWall: { albedo: [0.55, 0.53, 0.5], surface: 'wall' },
  fixtureDesk: { albedo: [0.12, 0.12, 0.12], surface: 'furniture' },
  chair: { albedo: [0.1, 0.1, 0.1], surface: 'furniture' },
  door: { albedo: [0.5, 0.48, 0.45], surface: 'wall' },
  sill: { albedo: [0.55, 0.53, 0.5], surface: 'wall' },
} satisfies Record<string, Material>

export type MaterialName = keyof typeof MATERIALS

export interface BoxDef {
  name: string
  min: Vec3
  max: Vec3
  mat: MaterialName
  /** Decorative boxes on walls do not contribute to ambient occlusion. */
  ao?: boolean
}

const box = (name: string, min: Vec3, max: Vec3, mat: MaterialName, ao = true): BoxDef => ({
  name,
  min,
  max,
  mat,
  ao,
})

const { w: W, h: H, d: D } = ROOM

export const BOXES: BoxDef[] = [
  // Ceiling beams
  ...[1.3, 2.95, 4.2].map((z, i) =>
    box(`beam-${i}`, [0, H - 0.13, z - 0.07], [W, H, z + 0.07], 'beam'),
  ),
  // Ceiling fixtures (flush mounts)
  box('fx-c1', [1.79, H - 0.06, 2.14], [2.21, H, 2.56], 'fixture', false),
  box('fx-c2', [1.79, H - 0.06, 3.39], [2.21, H, 3.81], 'fixture', false),
  box('fx-desk', [3.22, H - 0.06, 2.07], [3.58, H, 2.43], 'fixture', false),
  box('fx-tank', [0.44, H - 0.06, 2.32], [0.8, H, 2.68], 'fixture', false),
  // Bed against the far wall
  box('bed-base', [0.9, 0, 2.55], [2.5, 0.32, 4.42], 'bedBase'),
  box('duvet', [0.92, 0.32, 2.58], [2.48, 0.56, 4.4], 'duvet'),
  box('pillow-l', [1.0, 0.56, 3.95], [1.6, 0.7, 4.36], 'pillow'),
  box('pillow-r', [1.8, 0.56, 3.95], [2.4, 0.7, 4.36], 'pillow'),
  box('headboard', [0.85, 0, 4.42], [2.55, 1.1, 4.52], 'headboard'),
  box('nightstand', [2.65, 0, 4.12], [3.1, 0.5, 4.58], 'wood'),
  // Picture frames above the bed with picture lights
  ...[1.1, 1.7, 2.3].flatMap((x, i) => [
    box(`frame-${i}`, [x - 0.21, 1.4, D - 0.035], [x + 0.21, 1.85, D], 'frame', false),
    box(`art-${i}`, [x - 0.17, 1.44, D - 0.04], [x + 0.17, 1.81, D - 0.035], 'art', false),
    box(`fx-pic-${i}`, [x - 0.13, 1.93, D - 0.12], [x + 0.13, 1.96, D], 'fixtureWall', false),
  ]),
  // Desk on the right wall with two monitors and light bars
  box('desk-top', [3.3, 0.72, 1.6], [W, 0.76, 3.0], 'wood'),
  box('desk-drawers', [3.35, 0, 1.65], [3.95, 0.72, 2.1], 'wood'),
  box('desk-leg', [3.35, 0, 2.92], [3.95, 0.72, 2.97], 'wood'),
  box('monitor-l', [3.78, 0.95, 1.72], [3.81, 1.32, 2.27], 'screen'),
  box('monitor-r', [3.78, 0.95, 2.33], [3.81, 1.32, 2.88], 'screen'),
  box('stand-l', [3.8, 0.76, 1.97], [3.86, 0.95, 2.02], 'dark'),
  box('stand-r', [3.8, 0.76, 2.58], [3.86, 0.95, 2.63], 'dark'),
  box('fx-bar-l', [3.74, 1.32, 1.82], [3.8, 1.345, 2.17], 'fixtureDesk', false),
  box('fx-bar-r', [3.74, 1.32, 2.43], [3.8, 1.345, 2.78], 'fixtureDesk', false),
  box('chair-seat', [2.85, 0.44, 2.05], [3.3, 0.5, 2.5], 'chair'),
  box('chair-back', [2.8, 0.5, 2.07], [2.86, 1.0, 2.48], 'chair'),
  box('chair-post', [3.05, 0, 2.25], [3.1, 0.44, 2.3], 'chair'),
  // Fish tank on a stand against the left wall
  box('tank-stand', [0.04, 0, 2.0], [0.5, 0.72, 3.0], 'dark'),
  box('tank', [0.06, 0.72, 2.03], [0.48, 1.2, 2.97], 'tank'),
  // Rug and window sill
  box('rug', [0.7, 0, 1.0], [3.0, 0.012, 2.5], 'rug', false),
  box('sill', [W - 0.09, 0.9, 3.25], [W, 0.95, 4.4], 'sill', false),
]

/** Wall decals (flat regions on the room shell). */
export const WINDOW = { x: W, y0: 0.95, y1: 2.1, z0: 3.3, z1: 4.35, frame: 0.045 }
export const DOOR = { z: 0, x0: 2.9, x1: 3.75, y1: 2.05, frame: 0.05 }

export interface LightDef {
  elementId: string
  deviceId: string
  name: string
  kind: 'ceiling-fixture' | 'strip' | 'bar' | 'picture-light'
  /** Surface the fixture is mounted on (its own glow goes into that mask). */
  mount: Surface
  points: Vec3[]
  /** Main emission direction and its narrowness (cosine power). */
  dir: Vec3
  k: number
  power: number
  /** Uniform bounce fill as a fraction of power (lights up the room as a whole). */
  fill: number
  exposure: number
  /** Boxes that glow when this element is on. */
  glow: string[]
}

/** 3 × 3 grid of points across a flush-mount diffuser (soft shadows). */
const grid = (c: Vec3, r: number): Vec3[] =>
  [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j): Vec3 => [c[0] + i * r, c[1], c[2] + j * r]))

const line = (a: Vec3, b: Vec3, n: number): Vec3[] =>
  Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1)
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  })

const ceiling = (
  elementId: string,
  deviceId: string,
  name: string,
  fx: string,
  c: Vec3,
): LightDef => ({
  elementId,
  deviceId,
  name,
  kind: 'ceiling-fixture',
  mount: 'ceiling',
  points: grid(c, 0.13),
  dir: [0, -1, 0],
  k: 1,
  power: 2.6,
  fill: 0.06,
  exposure: 1.6,
  glow: [fx],
})

export const LIGHTS: LightDef[] = [
  ceiling('el-ceiling-centre-1', 'L-04', 'Centre ceiling 1', 'fx-c1', [2.0, H - 0.08, 2.35]),
  ceiling('el-ceiling-centre-2', 'L-05', 'Centre ceiling 2', 'fx-c2', [2.0, H - 0.08, 3.6]),
  ceiling('el-ceiling-desk', 'L-06', 'Desk ceiling', 'fx-desk', [3.4, H - 0.08, 2.25]),
  ceiling('el-ceiling-tank', 'L-07', 'Fish tank ceiling', 'fx-tank', [0.62, H - 0.08, 2.5]),
  {
    elementId: 'el-bed-strip',
    deviceId: 'L-03',
    name: 'Strip behind the headboard',
    kind: 'strip',
    mount: 'wall',
    points: line([0.92, 1.04, 4.55], [2.48, 1.04, 4.55], 14),
    dir: [0, 0.6, 0.8],
    k: 1,
    power: 1.5,
    fill: 0.03,
    exposure: 2.4,
    glow: [],
  },
  ...(['l', 'r'] as const).map((s): LightDef => ({
    elementId: `el-monitor-bar-${s === 'l' ? 'left' : 'right'}`,
    deviceId: 'L-01',
    name: `Monitor light bar (${s === 'l' ? 'left' : 'right'})`,
    kind: 'bar',
    mount: 'furniture',
    points:
      s === 'l'
        ? line([3.73, 1.315, 1.86], [3.73, 1.315, 2.13], 5)
        : line([3.73, 1.315, 2.47], [3.73, 1.315, 2.74], 5),
    dir: [-0.55, -0.83, 0],
    k: 3,
    power: 0.16,
    fill: 0.006,
    exposure: 3.0,
    glow: [`fx-bar-${s}`],
  })),
  ...[1.1, 1.7, 2.3].map((x, i): LightDef => ({
    elementId: `el-picture-light-${i + 1}`,
    deviceId: 'L-02',
    name: `Picture light ${i + 1}`,
    kind: 'picture-light',
    mount: 'wall',
    points: line([x - 0.09, 1.925, ROOM.d - 0.1], [x + 0.09, 1.925, ROOM.d - 0.1], 3),
    dir: [0, -0.8, 0.6],
    k: 2,
    power: 0.09,
    fill: 0.004,
    exposure: 3.0,
    glow: [`fx-pic-${i}`],
  })),
]

/** Hotspot anchors per device (a visible point on or near the fixture). */
export const ANCHORS: Record<string, Vec3> = {
  'L-04': [2.0, H - 0.06, 2.35],
  'L-05': [2.0, H - 0.06, 3.6],
  'L-06': [3.4, H - 0.06, 2.25],
  'L-07': [0.62, H - 0.06, 2.5],
  'L-03': [1.7, 1.12, 4.47],
  'L-01': [3.77, 1.35, 2.3],
  'L-02': [1.7, 1.97, ROOM.d - 0.06],
}

export interface CameraDef {
  id: string
  name: string
  pos: Vec3
  target: Vec3
  /** Horizontal field of view in degrees. */
  fovX: number
  focal: { x: number; y: number }
}

export const CAMERAS: CameraDef[] = [
  {
    id: 'front',
    name: 'Front',
    // Cut-away view from behind the door wall (architectural section style).
    pos: [2.1, 1.45, -1.5],
    target: [2.1, 1.28, ROOM.d],
    fovX: 70,
    focal: { x: 0.5, y: 0.5 },
  },
  {
    id: 'corner',
    name: 'Corner',
    pos: [0.3, 1.3, -0.2],
    target: [2.9, 1.4, 4.4],
    fovX: 80,
    focal: { x: 0.55, y: 0.5 },
  },
]
