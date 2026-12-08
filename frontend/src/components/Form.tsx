/**
 * Building blocks for settings-style screens (Customize, Settings): titled sections,
 * label-and-control rows, single-choice groups and switches. Every control is a real
 * button with a visible label and an accessible name.
 */
import type { ReactNode } from 'react'

export function Section({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  const id = `fs-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <section className="form-section" aria-labelledby={id}>
      <div className="form-section__head">
        <h2 className="form-section__title" id={id}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Row({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="form-row">
      <div className="form-row__text">
        <span className="form-row__label">{label}</span>
        {hint ? <span className="t-xs t-muted">{hint}</span> : null}
      </div>
      <div className="form-row__control">{children}</div>
    </div>
  )
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  wrap = false,
}: {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (v: T) => void
  /** Chips that wrap, for choices with more options than fit in one row. */
  wrap?: boolean
}) {
  return (
    <div className={wrap ? 'chips' : 'segmented form-choice'} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={wrap ? 'chip' : 'segmented__item'}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({
  label,
  on,
  onChange,
}: {
  label: string
  on: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`switch${on ? ' is-on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span className="switch__knob" />
    </button>
  )
}

/** A label (and hint) above a wide control such as a slider or time stepper. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="form-field">
      <div className="form-row__text">
        <span className="form-row__label">{label}</span>
        {hint ? <span className="t-xs t-muted">{hint}</span> : null}
      </div>
      {children}
    </div>
  )
}
