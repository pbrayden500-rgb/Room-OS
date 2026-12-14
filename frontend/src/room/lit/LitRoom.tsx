/**
 * The bedroom drawn by the WebGL compositor (B13 lighting package). One square view at a time
 * (main_iso "Room" or poster_wall "Posters"), never cropped, letterboxed into the dark background.
 *
 * Interaction follows the B13 manifest: status markers for L01–L04 in the main view, the fixtures
 * of L05/L06 through the hit mask, the poster lights through their tags in the poster view or the
 * "Poster wall" group card in the main view. Selecting a light calls onSelect (the app opens its
 * existing light sheet); there is no second control panel here.
 *
 * Draws only when the lights, the view, the size or a transition change. Without WebGL it shows
 * a static picture of the room with the lights off and says that lighting is not shown.
 */
import { ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Rgb } from '../../contracts/schemas'
import { useElementSize } from '../../lib/useElementSize'
import type { LightStatus } from '../lightModel'
import {
  AtlasRenderer,
  atlasBudget,
  HitMask,
  loadBitmap,
  loadHitMask,
  pickSize,
  RendererUnavailable,
  type GpuInfo,
} from './AtlasRenderer'
import { gainsFor, stepGains, type ZoneLight } from './gains'
import { lutFile, ZONE_IDS, type LightingPackage, type ViewId, type ZoneId } from './package'

/** Per-zone information for markers, tags and accessible names. */
export interface ZoneMark {
  name: string
  status: LightStatus
  /** sRGB colour of the light (for the marker fill). */
  color: Rgb
  /** 0…1, for the marker fill strength. */
  brightness: number
  /** Short state text for screen readers, e.g. "on, 60%, assumed". */
  text: string
  /** Whether the zone is mapped to a device (unmapped zones are not interactive). */
  mapped: boolean
}

export interface LitRenderStatus {
  mode: 'webgl' | 'static' | 'loading'
  size: number | null
  gpu: GpuInfo | null
  reason: string | null
  lastDrawMs: number | null
}

export interface LitRoomProps {
  pkg: LightingPackage
  base: string
  view: ViewId
  lights: Record<ZoneId, ZoneLight>
  marks: Record<ZoneId, ZoneMark>
  selected: ReadonlySet<ZoneId>
  onSelect: (zone: ZoneId) => void
  onOpenView: (view: ViewId) => void
  ceilingGuide: boolean
  /** Minimum touch target in CSS px. */
  targetSize: number
  animate: boolean
  onStatus?: (s: LitRenderStatus) => void
  /**
   * A picture only (Home): labels and state are shown, nothing in the room can be tapped or
   * focused. The lights are controlled from the list beside it.
   */
  displayOnly?: boolean
}

const DOT_HIT = 24 / 480 // the Dashboard's marker tap radius, in normalized units

function cssBackground(): [number, number, number] {
  const hex = getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim()
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) return [0.06, 0.06, 0.06]
  return [parseInt(m[1]!, 16) / 255, parseInt(m[2]!, 16) / 255, parseInt(m[3]!, 16) / 255]
}

function markFill(m: ZoneMark): string {
  if (m.status !== 'on') return 'var(--c-sunken)'
  const k = 0.35 + 0.65 * m.brightness
  return `rgb(${Math.round(m.color.r * k)}, ${Math.round(m.color.g * k)}, ${Math.round(m.color.b * k)})`
}

/**
 * Focusable targets over the lights in view. Each is the layout's touch size, or smaller where
 * a neighbour is closer (a small room, such as the scene preview), never below 24 px
 * (WCAG 2.5.8). Status markers are placed first; a zone whose centre has no 24 px of room is
 * left to the hit mask (still tappable) and to the light list (keyboard).
 */
export function placeTargets(
  zones: ZoneId[],
  defs: Partial<Record<ZoneId, { policy: string; hotspot_norm?: number[] | null }>>,
  box: number,
  touch: number,
): Array<{ z: ZoneId; h: [number, number]; size: number }> {
  const MIN = 24
  // Targets are squares: they stay apart when either axis has room.
  const gap = (a: [number, number], b: [number, number]) =>
    Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) * box
  const order = [...zones].sort(
    (a, b) =>
      Number(defs[b]?.policy === 'status_marker') - Number(defs[a]?.policy === 'status_marker'),
  )
  const kept: Array<{ z: ZoneId; h: [number, number] }> = []
  for (const z of order) {
    const h = defs[z]?.hotspot_norm
    if (!h || h.length < 2) continue
    const c: [number, number] = [h[0]!, h[1]!]
    if (kept.every((k) => gap(k.h, c) >= MIN)) kept.push({ z, h: c })
  }
  return kept.map(({ z, h }) => {
    const near = Math.min(Infinity, ...kept.filter((k) => k.z !== z).map((k) => gap(k.h, h)))
    return { z, h, size: Math.max(MIN, Math.min(touch, Math.floor(near))) }
  })
}

function stateWord(m: ZoneMark): string {
  return m.status === 'on'
    ? 'On'
    : m.status === 'off'
      ? 'Off'
      : m.status === 'offline'
        ? 'Offline'
        : 'Unknown'
}

export function LitRoom(p: LitRoomProps) {
  const [sizeRef, area] = useElementSize<HTMLDivElement>()
  // State, not a ref: the loaders below must rerun for a new instance (a remount, React's
  // development double-mount or a context restore), never feed a disposed one.
  const [renderer, setRenderer] = useState<AtlasRenderer | null>(null)
  const hitsRef = useRef(new Map<string, HitMask>())
  const current = useRef<Float32Array>(new Float32Array(33))
  const target = useRef<Float32Array>(new Float32Array(33))
  const raf = useRef<number | null>(null)
  const [mode, setMode] = useState<'webgl' | 'static'>('webgl')
  const [reason, setReason] = useState<string | null>(null)
  const [readyKey, setReadyKey] = useState<string | null>(null)
  const [generation, setGeneration] = useState(0) // bumps after a context restore
  const [maxTex, setMaxTex] = useState(4096)
  // Draws, decodes and GPU-resident atlases, published as data attributes for diagnostics and
  // the performance tests (no idle redraw, no re-decode while a slider moves).
  const counters = useRef({ draws: 0, decodes: 0 })
  const rootRef = useRef<HTMLDivElement | null>(null)
  const publishCounters = (r: AtlasRenderer) => {
    const el = rootRef.current
    if (!el) return
    el.dataset.draws = String(counters.current.draws)
    el.dataset.decodes = String(counters.current.decodes)
    el.dataset.atlases = r.residentAtlases.join(' ')
  }
  const statusRef = useRef<LitRenderStatus>({
    mode: 'loading',
    size: null,
    gpu: null,
    reason: null,
    lastDrawMs: null,
  })
  const onStatus = p.onStatus
  const pkg = p.pkg

  const box = Math.floor(Math.min(area.width, area.height))
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  const size = box > 0 ? pickSize(p.pkg.layers.sizes, box, dpr, maxTex) : null
  const key = size ? `${p.view}/${size}` : null
  const viewDef = p.pkg.views[p.view]
  const ceiling = p.view === 'main_iso' && Boolean(viewDef?.has_ceiling_overlay) && p.ceilingGuide
  const hitSize = Math.min(...p.pkg.layers.sizes)

  const report = (patch: Partial<LitRenderStatus>) => {
    statusRef.current = { ...statusRef.current, ...patch }
    onStatus?.(statusRef.current)
  }

  // Create the renderer when the canvas mounts; free it when it unmounts (React 19 ref cleanup).
  const attachCanvas = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return
      let r: AtlasRenderer
      try {
        r = new AtlasRenderer(
          canvas,
          [pkg.layers.lut.log2_lo, pkg.layers.lut.log2_hi],
          cssBackground(),
          {
            onLost: () => {
              console.warn('[room] WebGL context lost; showing the static picture until restored')
              setReadyKey(null)
              setMode('static')
              setReason('The graphics context was lost.')
            },
            onRestored: () => {
              console.info('[room] WebGL context restored')
              setMode('webgl')
              setReason(null)
              setGeneration((g) => g + 1)
            },
          },
          atlasBudget(pkg.layers.sizes),
        )
      } catch (e) {
        const why = e instanceof RendererUnavailable ? e.message : String(e)
        console.warn('[room] lighting compositor unavailable:', why)
        setMode('static')
        setReason(why)
        report({ mode: 'static', reason: why })
        return
      }
      setRenderer(r)
      setMaxTex(r.info.maxTextureSize)
      report({ gpu: r.info })
      return () => {
        if (raf.current !== null) cancelAnimationFrame(raf.current)
        raf.current = null
        r.dispose()
        setRenderer((cur) => (cur === r ? null : cur))
        setReadyKey(null)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per package
    [pkg],
  )

  // Load the lookup and the atlas for the current view and size (decoded once each).
  useEffect(() => {
    const r = renderer
    if (!r || !key || !size || mode !== 'webgl') return
    const ctrl = new AbortController()
    void (async () => {
      try {
        if (!r.hasLut) {
          const lut = await loadBitmap(`${p.base}/${lutFile(p.pkg)}`, ctrl.signal)
          r.setLut(lut)
          lut.close()
        }
        if (!r.hasAtlas(key)) {
          const t0 = performance.now()
          const bmp = await loadBitmap(`${p.base}/${key}/layers.png`, ctrl.signal)
          if (ctrl.signal.aborted) return bmp.close()
          r.addAtlas(key, bmp)
          counters.current.decodes += 1
          bmp.close()
          console.info(`[room] loaded ${key} in ${Math.round(performance.now() - t0)} ms`)
        }
        if (ctrl.signal.aborted) return
        r.use(key, size)
        current.current.set(target.current)
        r.draw(current.current)
        counters.current.draws += 1
        publishCounters(r)
        setReadyKey(key)
        report({ mode: 'webgl', size, reason: null })
      } catch (e) {
        if (ctrl.signal.aborted) return
        console.warn('[room] lighting package failed to load:', e)
        setMode('static')
        setReason('The room lighting files could not be loaded.')
        report({ mode: 'static', reason: String(e) })
      }
    })()
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderer, key, size, mode, generation, p.base, p.pkg])

  // Hit mask for the current view (smallest size is precise enough for fingers).
  const [, setHitsVersion] = useState(0)
  useEffect(() => {
    const k = `${p.view}/${hitSize}`
    if (hitsRef.current.has(k)) return
    const ctrl = new AbortController()
    loadHitMask(`${p.base}/${k}/hits.png`, ctrl.signal)
      .then((m) => {
        hitsRef.current.set(k, m)
        setHitsVersion((v) => v + 1)
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) console.warn('[room] hit mask unavailable:', e)
      })
    return () => ctrl.abort()
  }, [p.view, p.base, hitSize])

  // Lights → gains; animate towards them, drawing only while something changes.
  const gains = useMemo(() => gainsFor(p.lights), [p.lights])
  useEffect(() => {
    target.current = gains
    const r = renderer
    if (!r || readyKey !== key || mode !== 'webgl') return
    const frame = () => {
      raf.current = null
      const t0 = performance.now()
      const done = p.animate ? stepGains(current.current, target.current, 0.35) : true
      if (!p.animate) current.current.set(target.current)
      r.draw(current.current)
      counters.current.draws += 1
      publishCounters(r)
      statusRef.current.lastDrawMs = performance.now() - t0
      if (!done) raf.current = requestAnimationFrame(frame)
    }
    if (raf.current === null) raf.current = requestAnimationFrame(frame)
  }, [renderer, gains, readyKey, key, mode, p.animate])

  // ---- interaction ---------------------------------------------------------------------------
  const zonesInView = viewDef?.zones ?? {}
  const interactive = ZONE_IDS.filter((z) => {
    const v = zonesInView[z]
    return v && (v.policy === 'status_marker' || v.policy === 'light') && p.marks[z].mapped
  })

  const pickAt = (x: number, y: number): ZoneId | null => {
    for (const z of interactive) {
      const a = zonesInView[z]?.marker?.anchor_norm
      if (a && Math.hypot(x - a[0], y - a[1]) < DOT_HIT) return z
    }
    const mask = hitsRef.current.get(`${p.view}/${hitSize}`)
    const i = mask?.at(x, y)
    if (i === null || i === undefined) return null
    const z = p.pkg.zone_order[i]
    return z && interactive.includes(z) ? z : null
  }

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    const rect = e.currentTarget.getBoundingClientRect()
    const z = pickAt((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
    if (z) p.onSelect(z)
  }

  const staticSrc = `${p.base}/${p.view}/static.png`
  const showCanvas = mode === 'webgl' && readyKey === key
  const t = p.targetSize
  const still = Boolean(p.displayOnly)
  const targets = still ? [] : placeTargets(interactive, zonesInView, box, t)
  // Below this the poster group would cover the room: the Posters view button remains.
  const showGroup = box >= 300
  const group = p.pkg.poster_group

  return (
    <div
      className={`lit-room${still ? ' lit-room--display' : ''}`}
      ref={(el) => {
        sizeRef(el)
        rootRef.current = el
      }}
      data-view-id={p.view}
      data-render={mode}
    >
      {box > 0 ? (
        <div
          className="lit-room__frame"
          style={{ width: box, height: box }}
          onPointerUp={still ? undefined : onPointerUp}
          data-size={size ?? undefined}
          {...(still
            ? {
                role: 'img',
                'aria-label': 'Picture of the room. Change the lights in the list.',
              }
            : {})}
        >
          <canvas
            ref={attachCanvas}
            className="lit-room__canvas"
            style={{ opacity: showCanvas ? 1 : 0 }}
            aria-hidden="true"
          />
          {mode === 'static' ? (
            <img
              className="lit-room__static"
              src={staticSrc}
              alt=""
              draggable={false}
              onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
            />
          ) : null}
          {ceiling && showCanvas ? (
            <img
              className="lit-room__ceiling"
              src={`${p.base}/${key}/ceiling.png`}
              alt=""
              draggable={false}
              onError={(e) => (e.currentTarget.style.display = 'none')}
            />
          ) : null}

          <svg className="lit-room__marks" viewBox="0 0 1 1" aria-hidden="true">
            {interactive.map((z) => {
              const m = zonesInView[z]?.marker
              if (!m) return null
              const mark = p.marks[z]
              const [cx, cy] = m.anchor_norm
              const r = Math.max(m.radius_norm, 7 / Math.max(box, 1))
              return (
                <g key={z} className={`lit-mark lit-mark--${mark.status}`}>
                  {p.selected.has(z) ? (
                    <circle className="lit-mark__sel" cx={cx} cy={cy} r={r + 5 / box} />
                  ) : null}
                  <circle className="lit-mark__dot" cx={cx} cy={cy} r={r} fill={markFill(mark)} />
                  <text className="lit-mark__id" x={cx} y={cy - r - 4 / box}>
                    {z}
                  </text>
                </g>
              )
            })}
          </svg>

          {/* Poster view: a tag beside each poster light (L09 left, L08 middle, L07 right). */}
          {p.view === 'poster_wall'
            ? ZONE_IDS.map((z) => {
                const v = zonesInView[z]
                if (!v?.label_norm || !p.marks[z].mapped) return null
                const mark = p.marks[z]
                const cls = `lit-tag lit-tag--${mark.status}${p.selected.has(z) ? ' is-selected' : ''}`
                const style = {
                  left: v.label_norm[0] * box,
                  top: v.label_norm[1] * box,
                  minHeight: Math.min(t, 44),
                }
                const body = (
                  <>
                    <span className="lit-tag__dot" style={{ background: markFill(mark) }} />
                    <span className="lit-tag__id">{z}</span>{' '}
                    <span className="lit-tag__state">{stateWord(mark)}</span>
                  </>
                )
                return still ? (
                  <span key={z} className={cls} style={style} data-zone={z}>
                    {body}
                  </span>
                ) : (
                  <button
                    key={z}
                    type="button"
                    className={cls}
                    style={style}
                    onClick={() => p.onSelect(z)}
                    aria-label={`${z} ${stateWord(mark)}: ${mark.name}, ${mark.text}`}
                    data-zone={z}
                  >
                    {body}
                  </button>
                )
              })
            : null}

          {/* Invisible, focusable targets over each light: keyboard and screen-reader access. */}
          {targets
            .filter(({ z }) => !(p.view === 'poster_wall' && zonesInView[z]?.label_norm))
            .map(({ z, h, size: ts }) => {
              const mark = p.marks[z]
              return (
                <button
                  key={z}
                  type="button"
                  className={`lit-hotspot${p.selected.has(z) ? ' is-selected' : ''}`}
                  style={{
                    left: h[0] * box - ts / 2,
                    top: h[1] * box - ts / 2,
                    width: ts,
                    height: ts,
                  }}
                  onClick={() => p.onSelect(z)}
                  aria-label={`${mark.name}, ${mark.text}`}
                  data-zone={z}
                />
              )
            })}

          {/* Main view: the poster lights as a group outside the room (their wall is cut away). */}
          {showGroup &&
          p.view === 'main_iso' &&
          group.order_left_to_right.every((z) => p.marks[z]) ? (
            <div
              className={`lit-group${box < 440 ? ' lit-group--compact' : ''}`}
              {...(still
                ? {}
                : { role: 'group', 'aria-label': `${group.title}, ${group.subtitle}` })}
            >
              {still ? (
                <div className="lit-group__head">
                  <span className="lit-group__title">{group.title}</span>
                </div>
              ) : (
                <button
                  type="button"
                  className="lit-group__head"
                  onClick={() =>
                    p.onOpenView(group.opens_view === 'poster_wall' ? 'poster_wall' : 'main_iso')
                  }
                >
                  <span className="lit-group__title">{group.title}</span>
                  <ChevronRight aria-hidden="true" />
                  <span className="sr-only">: show the poster view</span>
                </button>
              )}
              <div className="lit-group__lights">
                {group.order_left_to_right.map((z) => {
                  const mark = p.marks[z]
                  const cls = `lit-group__light lit-group__light--${mark.status}${p.selected.has(z) ? ' is-selected' : ''}`
                  if (still)
                    return (
                      <span key={z} className={cls} data-zone={z}>
                        <span className="lit-group__dot" style={{ background: markFill(mark) }} />
                        <span className="lit-group__id">{z}</span>{' '}
                        <span className="lit-group__pos">{group.position_labels[z] ?? ''}</span>
                      </span>
                    )
                  return (
                    <button
                      key={z}
                      type="button"
                      className={cls}
                      onClick={() => p.onSelect(z)}
                      disabled={!mark.mapped}
                      aria-label={`${z} ${group.position_labels[z] ?? ''}: ${mark.name}, ${mark.text}`}
                      data-zone={z}
                      style={{ minHeight: Math.min(t, 52) } as CSSProperties}
                    >
                      <span className="lit-group__dot" style={{ background: markFill(mark) }} />
                      <span className="lit-group__id">{z}</span>{' '}
                      <span className="lit-group__pos">{group.position_labels[z] ?? ''}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {mode === 'static' ? (
        <p className="lit-room__note" role="status">
          Static picture: lighting is not shown{reason ? ` (${reason})` : ''}. Use the controls.
        </p>
      ) : null}
    </div>
  )
}
