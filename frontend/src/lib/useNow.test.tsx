import { render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNow } from './useNow'

afterEach(() => vi.restoreAllMocks())

describe('useNow', () => {
  it('does not loop when it is the only subscriber and the parent re-renders', () => {
    // Every Date.now() call returns a new time, so a re-subscription would change the value.
    let t = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => ++t)
    let renders = 0
    let bump: () => void = () => {}
    function Clock() {
      renders++
      const now = useNow(7_000)
      return <span>{now.getTime()}</span>
    }
    function Parent() {
      const [n, setN] = useState(0)
      bump = () => setN((x) => x + 1)
      return (
        <div data-n={n}>
          <Clock />
        </div>
      )
    }
    const { unmount } = render(<Parent />)
    for (let i = 0; i < 5; i++) bump()
    expect(renders).toBeLessThan(20)
    unmount()
  })
})
