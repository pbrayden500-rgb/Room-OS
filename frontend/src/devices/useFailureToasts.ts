import { useEffect, useRef } from 'react'
import { notify } from '../state/notices'
import { useRoom } from '../state/room'
import { useCommandSource } from '../state/actions'
import { useUi } from '../state/ui'

/**
 * Failed commands sent from this screen show a toast with the reason and a link to the
 * light (INTERACTION_SPECIFICATION §3). Other results are shown in the device sheet.
 */
export function useFailureToasts() {
  const source = useCommandSource()
  const seen = useRef(new Set<string>())
  useEffect(
    () =>
      useRoom.subscribe((s, prev) => {
        if (s.results === prev.results) return
        for (const r of Object.values(s.results)) {
          if (!r || r.status !== 'failed' || seen.current.has(r.commandId)) continue
          seen.current.add(r.commandId)
          if (r.source !== source) continue
          const open = useUi.getState().sheet
          if (open?.kind === 'device' && open.id === r.deviceId) continue
          const name = s.devices.find((d) => d.id === r.deviceId)?.name ?? r.deviceId
          notify(
            'error',
            `${name}: ${r.error?.message ?? 'the command failed.'} Other lights work normally.`,
            7000,
            {
              label: 'Open',
              run: () => useUi.getState().openDevice(r.deviceId),
            },
          )
        }
      }),
    [source],
  )
}
