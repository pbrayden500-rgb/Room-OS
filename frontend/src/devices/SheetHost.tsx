import { useUi } from '../state/ui'
import { DeviceSheet } from './DeviceSheet'
import { GroupSheet } from './GroupSheet'

/** Renders the one open sheet. Keyed so each opening starts fresh. */
export function SheetHost() {
  const sheet = useUi((s) => s.sheet)
  if (!sheet) return null
  if (sheet.kind === 'device') return <DeviceSheet key={sheet.id} deviceId={sheet.id} />
  return <GroupSheet key={sheet.id ?? 'new'} groupId={sheet.id} />
}
