/**
 * Browser-local storage for the PROTOTYPE ONLY.
 *
 * Local storage may be missing or throw (private previews, sandboxed frames, full
 * quota). Every access is guarded and falls back to memory so the app keeps working.
 * This is never the production database: in Phase 5 the backend's SQLite store owns
 * devices, scenes, routines and room configuration.
 */
const PREFIX = 'roomos:'
const memory = new Map<string, string>()
let backend: Storage | null | undefined

function store(): Storage | null {
  if (backend !== undefined) return backend
  try {
    const s = window.localStorage
    const probe = `${PREFIX}probe`
    s.setItem(probe, '1')
    s.removeItem(probe)
    backend = s
  } catch {
    backend = null
  }
  return backend
}

export function storageAvailable(): boolean {
  return store() !== null
}

export function readJson<T>(key: string, fallback: T): T {
  const k = PREFIX + key
  let raw: string | null | undefined
  try {
    raw = store()?.getItem(k)
  } catch {
    raw = undefined
  }
  if (raw === undefined || raw === null) raw = memory.get(k) ?? null
  if (raw === null) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown): void {
  const k = PREFIX + key
  const raw = JSON.stringify(value)
  memory.set(k, raw)
  try {
    store()?.setItem(k, raw)
  } catch {
    // Quota or sandbox refusal: the memory copy keeps the session working.
  }
}

export function removeKey(key: string): void {
  const k = PREFIX + key
  memory.delete(k)
  try {
    store()?.removeItem(k)
  } catch {
    // ignore
  }
}

/** Removes every ROOM OS key (Settings → Backups → Reset prototype data). */
export function clearAll(): void {
  for (const k of [...memory.keys()]) if (k.startsWith(PREFIX)) memory.delete(k)
  const s = store()
  if (!s) return
  try {
    const keys: string[] = []
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i)
      if (k?.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach((k) => s.removeItem(k))
  } catch {
    // ignore
  }
}

/** Test helper: forget the detected backend so tests can swap localStorage. */
export function resetStorageForTests(): void {
  backend = undefined
  memory.clear()
}
