import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('design tokens', () => {
  it('match design/tokens/tokens.css exactly (single source of truth)', () => {
    const app = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')
    const design = readFileSync(resolve(process.cwd(), '../design/tokens/tokens.css'), 'utf8')
    expect(app).toBe(design)
  })
})
