/**
 * Loads and validates a lighting package once per location (shared by the room view and the
 * Settings room section). `reloadLightingPackage` drops the cached result, e.g. after the
 * owner installs or replaces the private package.
 */
import { useEffect, useState } from 'react'
import { loadLightingPackage, type PackageLoad } from './package'

const cache = new Map<string, Promise<PackageLoad>>()

export function getLightingPackage(base: string): Promise<PackageLoad> {
  let p = cache.get(base)
  if (!p) {
    p = loadLightingPackage(base)
    cache.set(base, p)
  }
  return p
}

export function reloadLightingPackage(base: string): Promise<PackageLoad> {
  cache.delete(base)
  return getLightingPackage(base)
}

/** null while loading. */
export function useLightingPackage(base: string | null, nonce = 0): PackageLoad | null {
  const [state, setState] = useState<{
    base: string | null
    nonce: number
    load: PackageLoad | null
  }>({ base: null, nonce: 0, load: null })
  useEffect(() => {
    if (!base) return
    let live = true
    void (nonce > 0 ? reloadLightingPackage(base) : getLightingPackage(base)).then((load) => {
      if (live) setState({ base, nonce, load })
    })
    return () => {
      live = false
    }
  }, [base, nonce])
  return state.base === base && state.nonce === nonce ? state.load : null
}
