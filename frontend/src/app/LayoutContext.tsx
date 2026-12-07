import { createContext, useContext } from 'react'
import type { LayoutInfo } from './layout'

export const LayoutContext = createContext<LayoutInfo>({
  mode: 'panel',
  orientation: 'landscape',
  compact: false,
})

export function useLayout(): LayoutInfo {
  return useContext(LayoutContext)
}
