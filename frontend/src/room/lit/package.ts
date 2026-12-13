/**
 * The room lighting package: the Dashboard runtime format (B13 export) the WebGL compositor
 * reads. The owner's package is private and installed outside Git
 * (tools/room-package/install_room_package.py); tests and the hosted preview use the synthetic
 * package in public/room/synthetic. Both are validated here before anything is drawn.
 */
import { z } from 'zod'

/** The nine permanent zone ids (B13). Never renumber. L10 and L11 are retired. */
export const ZONE_IDS = ['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08', 'L09'] as const
export type ZoneId = (typeof ZONE_IDS)[number]
export const MULTICOLOR_ZONES: readonly ZoneId[] = ['L05', 'L06', 'L07', 'L08', 'L09']
export const RETIRED_ZONE_IDS = ['L10', 'L11'] as const
export const VIEW_IDS = ['main_iso', 'poster_wall'] as const
export type ViewId = (typeof VIEW_IDS)[number]

const unit = z.number().min(0).max(1)
const Norm2 = z.tuple([unit, unit])
const Vec3 = z.tuple([
  z.number().min(0).max(64),
  z.number().min(0).max(64),
  z.number().min(0).max(64),
])
const Zone = z.enum(ZONE_IDS)

const ZoneInView = z.object({
  policy: z.enum(['status_marker', 'light', 'poster_wall_group', 'out_of_view']),
  hotspot_norm: Norm2.optional(),
  marker: z.object({ anchor_norm: Norm2, radius_norm: z.number().gt(0).max(0.2) }).optional(),
  label: z.string().max(8).optional(),
  label_norm: Norm2.optional(),
})

const PresetZone = z.object({
  on: z.boolean(),
  brightness: unit,
  color_linear: Vec3.nullable(),
})

export const LightingPackage = z
  .object({
    source: z.string().max(400),
    synthetic: z.boolean().optional(),
    zones: z
      .array(
        z.object({
          id: Zone,
          name: z.string().min(1).max(60),
          kind: z.enum(['fixed_color', 'multicolor_led']),
          default_color_linear: Vec3,
        }),
      )
      .length(9),
    zone_order: z.array(Zone).length(9),
    multicolor: z.array(Zone).max(9),
    presets: z.record(
      z.string().regex(/^[a-z0-9_]{1,40}$/),
      z.object({ description: z.string().max(200).optional(), zones: z.record(Zone, PresetZone) }),
    ),
    views: z.record(
      z.string(),
      z.object({
        title: z.string().min(1).max(40),
        zones: z.partialRecord(Zone, ZoneInView),
        has_ceiling_overlay: z.boolean().optional(),
      }),
    ),
    poster_group: z.object({
      title: z.string().max(40),
      subtitle: z.string().max(60),
      order_left_to_right: z.array(Zone).length(3),
      position_labels: z.partialRecord(Zone, z.string().max(20)),
      opens_view: z.string(),
    }),
    retired_ids: z.record(z.string(), z.string()),
    layers: z.object({
      atlas_grid: z.tuple([z.literal(4), z.literal(3)]),
      order: z.array(z.string()).length(12),
      lut: z.object({
        file: z
          .string()
          .regex(/^[a-z0-9_]{1,40}\.png$/)
          .optional(),
        size: z.literal(64),
        tiles: z.tuple([z.literal(8), z.literal(8)]),
        log2_lo: z.number(),
        log2_hi: z.number(),
      }),
      sizes: z.array(z.int().min(16).max(4096)).min(1).max(4),
    }),
    background: z.tuple([unit, unit, unit]),
  })
  .superRefine((p, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (p.zone_order.join() !== ZONE_IDS.join()) issue('zone_order must be L01…L09 in order')
    if (p.zones.map((z) => z.id).join() !== ZONE_IDS.join()) issue('zones must be L01…L09')
    if ([...p.multicolor].sort().join() !== MULTICOLOR_ZONES.join())
      issue('multicolor zones must be L05…L09')
    for (const r of RETIRED_ZONE_IDS)
      if (!(r in p.retired_ids)) issue(`${r} must be listed as retired`)
    if (p.layers.order.slice(0, 10).join() !== ['Ambient', ...ZONE_IDS].join())
      issue('layers.order must start Ambient, L01…L09')
    if (p.layers.order[11] !== 'alpha') issue('the last atlas tile must be alpha')
    if (p.layers.lut.log2_hi <= p.layers.lut.log2_lo) issue('lut range is empty')
    for (const v of VIEW_IDS) if (!(v in p.views)) issue(`view ${v} is missing`)
    if (p.poster_group.order_left_to_right.join() !== 'L09,L08,L07')
      issue('poster group order must be L09, L08, L07 (left to right, facing the posters)')
    for (const [name, preset] of Object.entries(p.presets))
      for (const z of ZONE_IDS) if (!preset.zones[z]) issue(`preset ${name} lacks ${z}`)
  })

export type LightingPackage = z.infer<typeof LightingPackage>
export type PresetZone = z.infer<typeof PresetZone>
export type ZoneInView = z.infer<typeof ZoneInView>

export type PackageLoad =
  | { status: 'ready'; pkg: LightingPackage; base: string }
  | { status: 'missing' | 'invalid' | 'unreachable'; base: string; errors: string[] }

/** Fetches and validates `<base>/dashboard.json`. Never throws. */
export async function loadLightingPackage(
  base: string,
  fetchFn: typeof fetch = fetch,
): Promise<PackageLoad> {
  let res: Response
  try {
    res = await fetchFn(`${base}/dashboard.json`, { cache: 'no-cache' })
  } catch (e) {
    return { status: 'unreachable', base, errors: [String(e)] }
  }
  if (res.status === 404) return { status: 'missing', base, errors: ['dashboard.json not found'] }
  if (!res.ok) return { status: 'unreachable', base, errors: [`HTTP ${res.status}`] }
  let raw: unknown
  try {
    raw = await res.json()
  } catch {
    return { status: 'invalid', base, errors: ['dashboard.json is not JSON'] }
  }
  const parsed = LightingPackage.safeParse(raw)
  if (!parsed.success)
    return {
      status: 'invalid',
      base,
      errors: parsed.error.issues
        .slice(0, 8)
        .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)),
    }
  return { status: 'ready', pkg: parsed.data, base }
}

export function lutFile(pkg: LightingPackage): string {
  return pkg.layers.lut.file ?? 'agx_lut.png'
}
