import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { sha256Sync } from './sha256'

describe('sha256Sync (pure-JS fallback for insecure LAN origins)', () => {
  it('matches the FIPS 180-2 test vectors', () => {
    expect(sha256Sync('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(sha256Sync('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(sha256Sync('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    )
  })

  it('agrees with Node crypto across block boundaries and Unicode', () => {
    for (const len of [55, 56, 63, 64, 65, 119, 120, 200]) {
      const s = 'x'.repeat(len)
      expect(sha256Sync(s)).toBe(createHash('sha256').update(s).digest('hex'))
    }
    const u = 'salt-1:1234 · 温度 · 🌙'
    expect(sha256Sync(u)).toBe(createHash('sha256').update(u, 'utf8').digest('hex'))
  })
})
