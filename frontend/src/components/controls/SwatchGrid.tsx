import type { CSSProperties } from 'react'
import type { Rgb } from '../../contracts/schemas'
import { colorDistance, rgbCss } from '../../lib/color'

/** Named colour swatches (remote presets or common colours). Selected: double ring. */
export function SwatchGrid({
  label,
  swatches,
  value,
  disabled,
  onPick,
}: {
  label: string
  swatches: Array<{ name: string; rgb: Rgb }>
  value: Rgb | null
  disabled?: boolean
  onPick: (rgb: Rgb) => void
}) {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {swatches.map((s) => {
        const selected = value !== null && colorDistance(s.rgb, value) < 2
        return (
          <button
            key={s.name}
            type="button"
            className={`swatch${selected ? ' is-selected' : ''}`}
            style={{ '--swatch': rgbCss(s.rgb) } as CSSProperties}
            aria-label={s.name}
            aria-pressed={selected}
            title={s.name}
            disabled={disabled}
            onClick={() => onPick(s.rgb)}
          />
        )
      })}
    </div>
  )
}
