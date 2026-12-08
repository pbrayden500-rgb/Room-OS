/** Build- and runtime environment flags. */

/** `artifact` builds run inside the private Claude preview frame. */
export const BUILD_TARGET: 'app' | 'artifact' =
  import.meta.env.MODE === 'artifact' ? 'artifact' : 'app'

export const APP_VERSION = '0.5.0'

/** `backend` (dev against the local service) and `pi` builds talk to the real ROOM OS service. */
export const USES_BACKEND = import.meta.env.MODE === 'backend' || import.meta.env.MODE === 'pi'

/** True when running inside an iframe (e.g. the private preview). Downloads are refused there. */
export function isEmbedded(): boolean {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

function query(): URLSearchParams {
  try {
    return new URLSearchParams(window.location.search)
  } catch {
    return new URLSearchParams()
  }
}

/**
 * The private Claude preview passes only a plain `#name` to the page (no query string), so
 * artifact builds also accept `#demo` (skip setup) and `#panel` (panel frame + skip setup).
 */
function previewHash(): string {
  if (BUILD_TARGET !== 'artifact') return ''
  try {
    return window.location.hash.replace(/^#/, '')
  } catch {
    return ''
  }
}

/** `?kiosk=1` marks the Raspberry Pi kiosk (panel mode, idle sleep on). */
export function kioskFlag(): boolean {
  return query().get('kiosk') === '1'
}

/** `?setup=skip` completes first-run setup with demo defaults (used by tests and reviews). */
export function skipSetupFlag(): boolean {
  return query().get('setup') === 'skip' || ['demo', 'panel'].includes(previewHash())
}

/** `?frame=panel` previews the 1024 × 576 kiosk layout scaled to fit any screen. */
export function framePanelFlag(): boolean {
  return query().get('frame') === 'panel' || previewHash() === 'panel'
}

/** `?seed=N` makes the simulator deterministic (tests). */
export function seedFlag(): number | null {
  const v = query().get('seed')
  if (v === null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function newId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${rand}`
}
