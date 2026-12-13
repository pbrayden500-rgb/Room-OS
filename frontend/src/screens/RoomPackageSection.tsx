/**
 * Settings → Room view: configuration only, no editor. Shows whether the bedroom lighting
 * package is installed and valid (and checks again on request), how this screen draws it,
 * the view Home opens with, the ceiling guide, and which light each of the nine zones follows.
 * Every change goes through RoomApi.saveRoom, so the service validates and broadcasts it.
 */
import { useState } from 'react'
import { Tag } from '../components/Badges'
import { Choice, Row, Section, Toggle } from '../components/Form'
import { resolveAsset } from '../room/assets'
import { lastLitStatus } from '../room/lit/LitRoomPanel'
import { RETIRED_ZONE_IDS, ZONE_IDS } from '../room/lit/package'
import { useLightingPackage } from '../room/lit/usePackage'
import { saveRoomLayout as saveRoom } from '../state/actions'
import { usePrefs } from '../state/prefs'
import { useRoom } from '../state/room'

export function RoomPackageSection() {
  const room = useRoom((s) => s.room)
  const devices = useRoom((s) => s.devices)
  const ceilingGuide = usePrefs((s) => s.ceilingGuide)
  const setPrefs = usePrefs((s) => s.set)
  const [nonce, setNonce] = useState(0)
  const base = room?.lighting ? resolveAsset(room.lighting.package) : null
  const load = useLightingPackage(base, nonce)
  if (!room) return null

  if (!room.lighting)
    return (
      <Section title="Room view">
        <p className="t-sm t-muted">
          This room layout has no lighting package: Home shows the layered placeholder room and the
          list of lights.
        </p>
      </Section>
    )

  const render = lastLitStatus
  const status =
    load === null ? (
      <Tag tone="neutral">Checking…</Tag>
    ) : load.status === 'ready' ? (
      <Tag tone="ok">Ready</Tag>
    ) : load.status === 'missing' ? (
      <Tag tone="warn">Not installed</Tag>
    ) : load.status === 'invalid' ? (
      <Tag tone="danger">Invalid</Tag>
    ) : (
      <Tag tone="warn">Unreachable</Tag>
    )

  const pkgHint =
    load?.status === 'ready'
      ? `${room.lighting.synthetic ? 'Synthetic test art' : 'Bedroom artwork'} · ${
          load.pkg.zones.length
        } zones · ${load.pkg.layers.sizes.join(' / ')} px`
      : load
        ? (load.errors[0] ?? 'The package could not be read.')
        : room.lighting.package

  const setDefaultView = (id: string) => {
    if (id !== room.defaultViewpointId) void saveRoom({ ...room, defaultViewpointId: id })
  }
  const setZoneDevice = (zone: string, deviceId: string) => {
    void saveRoom({
      ...room,
      elements: room.elements.map((e) => (e.id === zone ? { ...e, deviceId } : e)),
    })
  }

  return (
    <Section title="Room view">
      <Row label="Lighting package" hint={pkgHint}>
        {status}
      </Row>
      {load && load.status !== 'ready' && load.errors.length > 1 ? (
        <ul className="room-pkg__errors t-xs">
          {load.errors.slice(1, 4).map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <Row
        label="Drawing"
        hint={
          !render || render.mode === 'loading'
            ? 'Open Home to start the room view.'
            : render.mode === 'webgl'
              ? `WebGL at ${render.size ?? '–'} px${
                  render.gpu ? ` · textures up to ${render.gpu.maxTextureSize} px` : ''
                }`
              : `Static picture (${render.reason ?? 'no WebGL'}); the light controls still work.`
        }
      >
        <button type="button" className="btn btn--outline" onClick={() => setNonce((n) => n + 1)}>
          Check again
        </button>
      </Row>
      <Row label="Opens with">
        <Choice<string>
          label="Default room view"
          value={room.defaultViewpointId}
          options={room.viewpoints.map((v) => ({ value: v.id, label: v.name }))}
          onChange={setDefaultView}
        />
      </Row>
      <Row label="Ceiling guide" hint="Outlines of the ceiling lights in the room view">
        <Toggle
          label="Ceiling guide"
          on={ceilingGuide}
          onChange={(v) => setPrefs({ ceilingGuide: v })}
        />
      </Row>
      <details className="room-pkg__map">
        <summary>Light for each zone</summary>
        <p className="t-xs t-muted">
          Each zone of the picture follows one light; one light may drive several zones. Zones{' '}
          {RETIRED_ZONE_IDS.join(' and ')} are retired.
        </p>
        {ZONE_IDS.map((z) => {
          const el = room.elements.find((e) => e.id === z)
          if (!el) return null
          return (
            <label key={z} className="room-pkg__zone">
              <span className="room-pkg__zone-id">{z}</span>
              <span className="room-pkg__zone-name">{el.name}</span>
              <select
                className="input room-pkg__select"
                value={el.deviceId}
                onChange={(e) => setZoneDevice(z, e.target.value)}
                aria-label={`Light for zone ${z}, ${el.name}`}
              >
                {devices.some((d) => d.id === el.deviceId) ? null : (
                  <option value={el.deviceId}>{el.deviceId} (missing)</option>
                )}
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
      </details>
    </Section>
  )
}
