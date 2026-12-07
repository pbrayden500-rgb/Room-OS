/**
 * Placeholder room manifest (temporary minimal version; M3 replaces it with the
 * generated placeholder art, surface masks and viewpoints).
 */
import type { RoomManifest } from '../contracts/room'

export function placeholderManifest(): RoomManifest {
  return {
    schema: 2,
    id: 'placeholder-room',
    name: 'Placeholder room',
    placeholder: true,
    defaultViewpointId: 'door',
    viewpoints: [
      {
        id: 'door',
        name: 'From the door',
        artwork: {
          kind: 'placeholder',
          aspect: { w: 3, h: 2 },
          focal: { x: 0.5, y: 0.5 },
          safeArea: { x: 0.15, y: 0.1, w: 0.7, h: 0.8 },
          background: 'opaque',
          edgeFade: 0.08,
          variants: {
            night: { src: 'room/placeholder/door-night.svg', width: 1536, height: 1024 },
          },
        },
        hotspots: [],
        layers: [],
      },
    ],
    elements: [],
    model3d: null,
    version: { n: 1, savedAt: '2026-12-07T00:00:00.000Z', by: 'placeholder' },
  }
}
