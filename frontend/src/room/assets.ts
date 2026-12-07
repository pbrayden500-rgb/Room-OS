/**
 * Resolves room asset sources (RoomManifest `src`) to URLs.
 *  - relative paths ("room/placeholder/front-night.webp") → served next to the app
 *  - "local:<id>" → images imported into this browser (room editor, M7), registered here
 * Remote URLs are rejected by the manifest schema, so artwork never comes from the internet.
 */
import { useSyncExternalStore } from 'react'

const local = new Map<string, string>()
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((l) => l())
}

export function registerLocalAsset(id: string, url: string): void {
  local.set(id, url)
  notify()
}

export function unregisterLocalAsset(id: string): void {
  const url = local.get(id)
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
  local.delete(id)
  notify()
}

export function resolveAsset(src: string | null | undefined): string | null {
  if (!src) return null
  if (src.startsWith('local:')) return local.get(src.slice(6)) ?? null
  return `${import.meta.env.BASE_URL}${src}`
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useAssetUrl(src: string | null | undefined): string | null {
  return useSyncExternalStore(subscribe, () => resolveAsset(src))
}

/** Subscribes to local-asset changes; returns a resolver bound to the current registry. */
export function useAssetResolver(): (src: string) => string | null {
  useSyncExternalStore(subscribe, () => local.size)
  return resolveAsset
}
