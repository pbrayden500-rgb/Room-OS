/**
 * Room manifest (schema 2) — describes the room artwork and how lights appear on it.
 * See docs/ROOM_VISUALIZATION_PLAN.md §10 and docs/ROOM_ARTWORK_INTEGRATION.md.
 *
 * Separation of concerns:
 *  - Devices (logical controllers) live in the device registry, not here.
 *  - Elements are visual light sources (a strip, a fixture, one of three picture
 *    lights). Several elements can belong to one device.
 *  - Viewpoints are camera views. Each has its own artwork variants, hotspot positions
 *    and per-element overlays, all in normalized [0, 1] artwork coordinates.
 *  - model3d is reserved for a future glTF/GLB model; Phase 4 validates but never
 *    loads it.
 */
import { z } from 'zod'
import { DeviceId, EntityId, IsoTime, Name } from './schemas'

export const ROOM_SCHEMA = 2

const unit = z.number().min(0).max(1)

export const NormPoint = z.strictObject({ x: unit, y: unit })
export const NormRect = z.strictObject({
  x: unit,
  y: unit,
  w: z.number().gt(0).max(1),
  h: z.number().gt(0).max(1),
})

/**
 * Asset sources are relative paths inside the room package (e.g.
 * "room/placeholder/door-night.svg") or "local:<id>" for images imported into this
 * browser. Remote URLs and data URIs are not accepted: artwork must stay local.
 */
export const AssetSrc = z
  .string()
  .min(1)
  .max(400)
  .regex(/^(local:[A-Za-z0-9_-]{1,64}|[A-Za-z0-9_][A-Za-z0-9_./-]{0,399})$/)
  .refine((s) => !s.includes('..'), { message: 'Parent paths are not allowed' })

export const AssetRef = z.strictObject({
  src: AssetSrc,
  width: z.int().min(1).max(16384),
  height: z.int().min(1).max(16384),
})

export const Surface = z.enum(['ceiling', 'wall', 'floor', 'furniture', 'fixture', 'other'])

/** Image mask: white (alpha = light intensity) where the element lights the room. */
export const MaskOverlay = z.strictObject({
  type: z.literal('mask'),
  id: EntityId,
  src: AssetSrc,
  box: NormRect,
  weight: z.number().min(0).max(2),
  surface: Surface,
  placeholder: z.boolean(),
})

/** Procedural soft light, for quick placement before a real mask exists. */
export const RadialOverlay = z.strictObject({
  type: z.literal('radial'),
  id: EntityId,
  cx: unit,
  cy: unit,
  rx: z.number().gt(0).max(2),
  ry: z.number().gt(0).max(2),
  rotDeg: z.number().min(-180).max(180),
  falloff: z.enum(['soft', 'medium', 'hard']),
  weight: z.number().min(0).max(2),
  surface: Surface,
  placeholder: z.boolean(),
})

export const Overlay = z.discriminatedUnion('type', [MaskOverlay, RadialOverlay])

export const ArtworkKind = z.enum(['placeholder', 'render', 'photo', 'transparent-render'])

export const Artwork = z.strictObject({
  kind: ArtworkKind,
  aspect: z.strictObject({ w: z.number().gt(0).max(10), h: z.number().gt(0).max(10) }),
  /** Point kept in view when the image is cropped. */
  focal: NormPoint,
  /** Region never cropped away. */
  safeArea: NormRect,
  /** transparent: PNG/WebP with alpha; the dashboard shows through. */
  background: z.enum(['opaque', 'transparent']),
  /** Fraction of each edge that fades into the dashboard background. */
  edgeFade: z.number().min(0).max(0.3),
  variants: z.strictObject({ night: AssetRef, day: AssetRef.optional() }),
})

export const Hotspot = z.strictObject({
  id: EntityId,
  deviceId: DeviceId,
  elementId: EntityId.nullable(),
  x: unit,
  y: unit,
  labelSide: z.enum(['auto', 'above', 'below', 'left', 'right']),
})

export const ElementLayer = z.strictObject({
  elementId: EntityId,
  overlays: z.array(Overlay).max(4),
})

export const Viewpoint = z.strictObject({
  id: EntityId,
  name: Name,
  artwork: Artwork,
  hotspots: z.array(Hotspot).max(64),
  layers: z.array(ElementLayer).max(64),
})

export const LightElement = z.strictObject({
  id: EntityId,
  deviceId: DeviceId,
  name: Name,
  kind: z.enum(['ceiling-fixture', 'strip', 'bar', 'picture-light', 'lamp', 'other']),
  placeholder: z.boolean(),
})

const Vec3 = z.tuple([z.number(), z.number(), z.number()])

/** Reserved for a future optimized glTF/GLB room model. Not rendered in Phase 4. */
export const Model3d = z.strictObject({
  src: AssetSrc,
  format: z.enum(['glb', 'gltf']),
  scaleToMeters: z.number().gt(0).max(1000),
  cameras: z
    .array(
      z.strictObject({
        viewpointId: EntityId,
        position: Vec3,
        target: Vec3,
        fovDeg: z.number().min(10).max(120),
      }),
    )
    .max(8),
  lightBindings: z
    .array(
      z.strictObject({
        elementId: EntityId,
        nodeNames: z.array(z.string().min(1).max(64)).min(1).max(16),
      }),
    )
    .max(64),
})

/**
 * The room is drawn by the WebGL compositor from a lighting package (Dashboard runtime format,
 * B13 export): dashboard.json, RGBE atlases, hit masks and the display lookup. The owner's
 * package is private and installed outside Git; `synthetic` marks the test package.
 * Element ids are then the zone ids (L01…L09) and `element.deviceId` maps each zone to a device.
 */
export const RoomLighting = z.strictObject({
  method: z.literal('rgbe-atlas-v1'),
  package: AssetSrc,
  synthetic: z.boolean(),
})

export const RoomManifest = z
  .strictObject({
    schema: z.literal(ROOM_SCHEMA),
    id: EntityId,
    name: Name,
    placeholder: z.boolean(),
    defaultViewpointId: EntityId,
    viewpoints: z.array(Viewpoint).min(1).max(8),
    elements: z.array(LightElement).max(64),
    model3d: Model3d.nullable(),
    version: z.strictObject({ n: z.int().min(1), savedAt: IsoTime, by: z.string().max(40) }),
    lighting: RoomLighting.optional(),
  })
  .superRefine((m, ctx) => {
    const vpIds = new Set(m.viewpoints.map((v) => v.id))
    if (vpIds.size !== m.viewpoints.length)
      ctx.addIssue({ code: 'custom', message: 'Viewpoint ids must be unique' })
    if (!vpIds.has(m.defaultViewpointId))
      ctx.addIssue({ code: 'custom', message: 'defaultViewpointId must name a viewpoint' })
    const elementIds = new Set(m.elements.map((e) => e.id))
    if (elementIds.size !== m.elements.length)
      ctx.addIssue({ code: 'custom', message: 'Element ids must be unique' })
    for (const vp of m.viewpoints) {
      for (const layer of vp.layers)
        if (!elementIds.has(layer.elementId))
          ctx.addIssue({ code: 'custom', message: `Layer for unknown element ${layer.elementId}` })
      for (const h of vp.hotspots)
        if (h.elementId !== null && !elementIds.has(h.elementId))
          ctx.addIssue({ code: 'custom', message: `Hotspot for unknown element ${h.elementId}` })
    }
  })

export type NormPoint = z.infer<typeof NormPoint>
export type NormRect = z.infer<typeof NormRect>
export type AssetRef = z.infer<typeof AssetRef>
export type Surface = z.infer<typeof Surface>
export type MaskOverlay = z.infer<typeof MaskOverlay>
export type RadialOverlay = z.infer<typeof RadialOverlay>
export type Overlay = z.infer<typeof Overlay>
export type Artwork = z.infer<typeof Artwork>
export type Hotspot = z.infer<typeof Hotspot>
export type ElementLayer = z.infer<typeof ElementLayer>
export type Viewpoint = z.infer<typeof Viewpoint>
export type LightElement = z.infer<typeof LightElement>
export type Model3d = z.infer<typeof Model3d>
export type RoomManifest = z.infer<typeof RoomManifest>
export type RoomLighting = z.infer<typeof RoomLighting>
