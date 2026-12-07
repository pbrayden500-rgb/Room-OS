import { Check } from 'lucide-react'
import type { DeviceLook } from '../../room/lightModel'
import { Tag } from '../Badges'

const PENDING = { queued: 'Queued…', sending: 'Sending…', verifying: 'Checking…' } as const

/**
 * How ROOM OS knows a light's state. Never colour alone: confirmed has a check,
 * assumed a dashed border, unknown and offline their words (COMPONENT_SPECIFICATION §3).
 */
export function ConfidenceChip({
  look,
  stage,
}: {
  look: DeviceLook
  stage?: keyof typeof PENDING | null
}) {
  if (stage)
    return (
      <Tag tone="accent" dashed>
        {PENDING[stage]}
      </Tag>
    )
  if (look.status === 'offline') return <Tag tone="danger">Offline</Tag>
  if (look.status === 'unknown')
    return (
      <Tag tone="warn" title="ROOM OS does not know whether this light is on.">
        Unknown
      </Tag>
    )
  if (look.confidence === 'confirmed')
    return (
      <Tag
        tone="ok"
        icon={<Check aria-hidden="true" />}
        title="The light reported this state back (simulated read-back)."
      >
        Confirmed
      </Tag>
    )
  return (
    <Tag dashed title="Sent, but ROOM OS cannot see the light: this state is assumed.">
      Assumed
    </Tag>
  )
}

const TRANSPORT = { rf: 'RF', ir: 'IR', ble: 'BLE', wifi: 'Wi-Fi', wired: 'Wired' } as const

export function TransportBadge({ transport }: { transport: keyof typeof TRANSPORT }) {
  return <span className="transport">{TRANSPORT[transport]}</span>
}
