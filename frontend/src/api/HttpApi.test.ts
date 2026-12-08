import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type ApiEvent } from '../contracts/api'
import { SimApi } from '../sim/SimApi'
import { CLOSE, HttpApi } from './HttpApi'

/** A minimal WebSocket stand-in the test drives by hand. */
class FakeSocket {
  static OPEN = 1
  static instances: FakeSocket[] = []
  readyState = 1
  sent: string[] = []
  onmessage: ((m: { data: unknown }) => void) | null = null
  onclose: ((e: { code: number; reason: string }) => void) | null = null
  onerror: (() => void) | null = null
  constructor(readonly url: string) {
    FakeSocket.instances.push(this)
  }
  send(data: string) {
    this.sent.push(data)
  }
  close(code = 1000, reason = '') {
    this.readyState = 3
    this.onclose?.({ code, reason })
  }
  message(obj: unknown) {
    this.onmessage?.({ data: JSON.stringify(obj) })
  }
}

const latest = () => FakeSocket.instances.at(-1)!

/** A contract-valid snapshot (from the simulator, so its shape is the real one). */
async function snapshot() {
  const sim = new SimApi({ persist: false, timers: false, seed: 3 })
  return sim.connect()
}

function make(fetchImpl?: typeof fetch) {
  const fetchFn = vi.fn<typeof fetch>(
    fetchImpl ?? (async () => new Response(JSON.stringify({}), { status: 200 })),
  )
  const api = new HttpApi({
    wsUrl: 'ws://test/api/v1/ws',
    fetch: fetchFn,
    WebSocket: FakeSocket as unknown as typeof WebSocket,
  })
  const events: ApiEvent[] = []
  api.subscribe((e) => events.push(e))
  return { api, fetchFn, events }
}

async function connected() {
  const ctx = make()
  const snap = await snapshot()
  const p = ctx.api.connect()
  latest().message({ type: 'snapshot', seq: 10, serverTime: Date.now(), snapshot: snap })
  await p
  await vi.advanceTimersByTimeAsync(0)
  return { ...ctx, snap }
}

const logEvent = (seq: number, message = `m${seq}`) => ({
  seq,
  event: {
    type: 'log',
    entry: {
      id: `log-${seq}`,
      at: '2026-12-09T12:00:00.000Z',
      level: 'info',
      category: 'system',
      message,
      deviceId: null,
    },
  },
})

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 9, 12, 0) })
  FakeSocket.instances = []
})
afterEach(() => vi.useRealTimers())

describe('HttpApi', () => {
  it('connects with the first WebSocket message, a validated snapshot', async () => {
    const { api, snap } = await connected()
    expect(api.link).toBe('online')
    expect(api.info.kind).toBe('http')
    expect(api.info.version).toBe(snap.system.version)
  })

  it('delivers ordered events and reconnects on a sequence gap', async () => {
    const { events } = await connected()
    latest().message(logEvent(11))
    latest().message(logEvent(12))
    expect(events.map((e) => e.type)).toEqual(['log', 'log'])
    const before = FakeSocket.instances.length
    latest().message(logEvent(14)) // 13 is missing
    expect(events).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(400)
    expect(FakeSocket.instances.length).toBe(before + 1) // reconnected for a fresh snapshot
  })

  it('ignores events that do not match the contract', async () => {
    const { events } = await connected()
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    latest().message({ seq: 11, event: { type: 'log', entry: { nope: true } } })
    expect(events).toHaveLength(0)
    expect(spy).toHaveBeenCalled()
  })

  it('rejects connect with unauthenticated when the service closes with 4401', async () => {
    const { api } = make()
    const p = api.connect()
    latest().close(CLOSE.unauthenticated, 'Sign in to ROOM OS with the owner PIN.')
    await expect(p).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(api.link).toBe('offline')
  })

  it('tells the UI when a running screen is signed out', async () => {
    const { api } = await connected()
    const signedOut = vi.fn()
    api.onAuthRequired(signedOut)
    latest().close(CLOSE.unauthenticated, 'Signed out')
    expect(signedOut).toHaveBeenCalledWith('Signed out')
  })

  it('reconnects after a service restart and hands over the fresh snapshot', async () => {
    const { api, snap, events } = await connected()
    const links: string[] = []
    api.onLinkChange((l) => links.push(l))
    latest().close(CLOSE.restart, 'Reconnect for a fresh snapshot')
    expect(api.link).toBe('reconnecting')
    await expect(
      api.sendCommand({ deviceId: 'L-04', patch: { power: true }, source: 'panel' }),
    ).rejects.toMatchObject({ code: 'offline' })
    await vi.advanceTimersByTimeAsync(300)
    latest().message({ type: 'snapshot', seq: 50, serverTime: Date.now(), snapshot: snap })
    latest().message(logEvent(51)) // arrives before the UI applied the snapshot: held back
    expect(events).toHaveLength(0)
    expect(links).toEqual(['reconnecting', 'online'])
    const again = await api.connect()
    expect(again.devices).toHaveLength(snap.devices.length)
    await vi.advanceTimersByTimeAsync(0)
    expect(events).toHaveLength(1) // delivered after the snapshot
  })

  it('gives up the first connection after a while so the start screen can say why', async () => {
    const { api } = make()
    const p = api.connect()
    const outcome = p.catch((e: unknown) => e)
    for (let i = 0; i < 12; i++) {
      latest().close(1006, '')
      await vi.advanceTimersByTimeAsync(3000)
    }
    const err = await outcome
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe('offline')
  })

  it('maps REST errors to ApiError and signals 401', async () => {
    const { api } = await connected()
    const signedOut = vi.fn()
    api.onAuthRequired(signedOut)
    const fetchFn = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ code: 'unauthenticated', message: 'Sign in.' }), {
          status: 401,
        }),
    )
    ;(api as unknown as { fetchFn: typeof fetch }).fetchFn = fetchFn
    await expect(api.listRoutineRuns(5)).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(signedOut).toHaveBeenCalled()
  })

  it('sends commands as JSON with the session cookie and returns the ack', async () => {
    const ack = { commandId: 'cmd_1', deviceId: 'L-04', status: 'pending' }
    const { api, fetchFn } = await connected()
    fetchFn.mockResolvedValueOnce(new Response(JSON.stringify(ack), { status: 202 }))
    const r = await api.sendCommand({ deviceId: 'L-04', patch: { power: true }, source: 'panel' })
    expect(r).toEqual(ack)
    const [url, init] = fetchFn.mock.calls[0]!
    expect(url).toBe('/api/v1/commands')
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' })
    expect(JSON.parse(String(init!.body))).toEqual({
      deviceId: 'L-04',
      patch: { power: true },
      source: 'panel',
    })
  })

  it('reports an unreachable service as offline, never as success', async () => {
    const { api, fetchFn } = await connected()
    fetchFn.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(api.setAllLights(true, 'master')).rejects.toMatchObject({ code: 'offline' })
  })

  it('refuses a configuration file that is not JSON before sending it', async () => {
    const { api, fetchFn } = await connected()
    await expect(api.importConfig('{nope', '2468')).rejects.toMatchObject({ code: 'invalid' })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('pings to keep the connection alive and drops a silent one', async () => {
    await connected()
    const ws = latest()
    await vi.advanceTimersByTimeAsync(15_000)
    expect(ws.sent).toContain(JSON.stringify({ type: 'ping' }))
    await vi.advanceTimersByTimeAsync(45_000)
    expect(ws.readyState).toBe(3)
  })
})
