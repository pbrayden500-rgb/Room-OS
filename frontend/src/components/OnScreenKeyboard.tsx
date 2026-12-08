/**
 * On-screen keyboard for the kiosk (`?kiosk=1`), where the panel has no physical keyboard
 * and Raspberry Pi OS's own keyboard is not relied on. It opens for the focused text field,
 * types into it the way a real keyboard does (React sees normal input events), and never
 * takes focus from the field. Phones and computers use their own keyboards.
 */
import { ArrowBigUp, Delete, KeyboardOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { kioskFlag } from '../lib/env'

type Field = HTMLInputElement | HTMLTextAreaElement

const TEXT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', ''])
const LETTERS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const SYMBOLS = ['1234567890', `-/:;()&@"'`, '.,?!%°+']

export function isTextField(el: Element | null): el is Field {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled
  if (el instanceof HTMLInputElement) return TEXT_TYPES.has(el.type) && !el.readOnly && !el.disabled
  return false
}

/** Sets a field's value so React's onChange runs, as if typed. */
export function typeInto(el: Field, text: string, mode: 'insert' | 'backspace' = 'insert') {
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? start
  let value: string
  let caret: number
  if (mode === 'backspace') {
    if (start === end && start === 0) return
    const from = start === end ? start - 1 : start
    value = el.value.slice(0, from) + el.value.slice(end)
    caret = from
  } else {
    value = el.value.slice(0, start) + text + el.value.slice(end)
    if (el.maxLength > 0 && value.length > el.maxLength) return
    caret = start + text.length
  }
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set
  setter?.call(el, value)
  el.setSelectionRange(caret, caret)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function enterLabel(el: Field): string {
  const hint = el.getAttribute('enterkeyhint')
  return hint === 'send' ? 'Send' : hint === 'search' ? 'Search' : 'Done'
}

export function OnScreenKeyboard({ enabled = kioskFlag() }: { enabled?: boolean }) {
  const [field, setField] = useState<Field | null>(null)
  const [shift, setShift] = useState(false)
  const [symbols, setSymbols] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!enabled) return
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Element
      if (isTextField(t)) {
        t.setAttribute('inputmode', 'none')
        setField(t)
        setShift(t.value.length === 0)
      }
    }
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null
      if (next && ref.current?.contains(next)) return
      if (!isTextField(next as Element | null)) setField(null)
    }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [enabled])

  // Reserve room under the content and keep the field in view.
  useLayoutEffect(() => {
    const root = document.documentElement
    if (!field || !ref.current) {
      root.style.removeProperty('--osk-h')
      return
    }
    root.style.setProperty('--osk-h', `${ref.current.offsetHeight}px`)
    field.scrollIntoView?.({ block: 'center' })
    return () => {
      root.style.removeProperty('--osk-h')
    }
  }, [field])

  if (!enabled || !field) return null

  // Keys never take focus from the field.
  const hold = (e: PointerEvent) => e.preventDefault()
  const press = (text: string) => {
    typeInto(field, shift ? text.toUpperCase() : text)
    if (shift) setShift(false)
  }
  const enter = () => {
    if (field instanceof HTMLTextAreaElement) {
      typeInto(field, '\n')
      return
    }
    if (field.form) {
      field.form.requestSubmit()
      return
    }
    // Fields outside a form act on Enter themselves (e.g. a name commits and blurs).
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    if (document.activeElement === field) field.blur()
  }
  const rows = symbols ? SYMBOLS : LETTERS
  const key = (k: string) => (
    <button
      key={k}
      type="button"
      tabIndex={-1}
      className="osk__key"
      onPointerDown={hold}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => press(k)}
    >
      {shift && !symbols ? k.toUpperCase() : k}
    </button>
  )

  return (
    <div ref={ref} className="osk" role="group" aria-label="On-screen keyboard">
      {rows.map((row, i) => (
        <div key={row} className="osk__row">
          {i === 2 && !symbols ? (
            <button
              type="button"
              tabIndex={-1}
              className="osk__key osk__key--wide"
              aria-label="Shift"
              aria-pressed={shift}
              onPointerDown={hold}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShift((s) => !s)}
            >
              <ArrowBigUp aria-hidden="true" />
            </button>
          ) : null}
          {[...row].map(key)}
          {i === 2 ? (
            <button
              type="button"
              tabIndex={-1}
              className="osk__key osk__key--wide"
              aria-label="Delete"
              onPointerDown={hold}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                typeInto(field, '', 'backspace')
                if (field.value === '') setShift(true)
              }}
            >
              <Delete aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ))}
      <div className="osk__row">
        <button
          type="button"
          tabIndex={-1}
          className="osk__key osk__key--wide"
          onPointerDown={hold}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setSymbols((s) => !s)}
        >
          {symbols ? 'ABC' : '123'}
        </button>
        <button
          type="button"
          tabIndex={-1}
          className="osk__key osk__key--space"
          aria-label="Space"
          onPointerDown={hold}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => typeInto(field, ' ')}
        >
          space
        </button>
        <button
          type="button"
          tabIndex={-1}
          className="osk__key osk__key--wide osk__key--enter"
          onPointerDown={hold}
          onMouseDown={(e) => e.preventDefault()}
          onClick={enter}
        >
          {enterLabel(field)}
        </button>
        <button
          type="button"
          tabIndex={-1}
          className="osk__key osk__key--wide"
          aria-label="Hide keyboard"
          onPointerDown={hold}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => field.blur()}
        >
          <KeyboardOff aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
