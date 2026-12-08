/**
 * Owner PIN pad (SU-02, ST-03): large keys, dots instead of digits, the keyboard works
 * too. Verify mode checks the PIN through the RoomApi (which locks after 5 wrong tries);
 * new mode asks twice. The PIN never appears on screen or in logs.
 */
import { Delete } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '../contracts/api'
import { getApi } from '../state/api'
import { useOwner } from '../state/owner'
import { useFocusTrap } from './Sheet'

const MIN = 4
const MAX = 8
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

function PinDialog() {
  const req = useOwner((s) => s.request)!
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const bodyId = useId()
  const [digits, setDigits] = useState('')
  const [first, setFirst] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const finish = (pin: string | null) => {
    req.resolve(pin)
    useOwner.setState({ request: null })
  }
  useFocusTrap(ref, () => finish(null))

  const press = (d: string) => {
    if (busy) return
    setError('')
    setDigits((x) => (x.length < MAX ? x + d : x))
  }
  const back = () => setDigits((x) => x.slice(0, -1))

  const submit = async () => {
    if (digits.length < MIN || busy) return
    if (req.mode === 'new') {
      if (first === null) {
        setFirst(digits)
        setDigits('')
        return
      }
      if (first !== digits) {
        setFirst(null)
        setDigits('')
        setError('The two PINs did not match. Choose the new PIN again.')
        return
      }
      finish(digits)
      return
    }
    setBusy(true)
    try {
      const api = getApi()
      if (req.mode === 'signin' && api.signIn) {
        await api.signIn(digits)
        finish(digits)
        return
      }
      const ok = await api.verifyPin(digits)
      if (ok) finish(digits)
      else {
        setDigits('')
        setError('Incorrect PIN.')
      }
    } catch (e) {
      setDigits('')
      setError(e instanceof ApiError ? e.message : 'Could not check the PIN. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const submitRef = useRef(submit)
  useEffect(() => {
    submitRef.current = submit
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        e.preventDefault()
        press(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        back()
      } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
        e.preventDefault()
        void submitRef.current()
      }
    }
    el.addEventListener('keydown', onKey)
    return () => el.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- press/back only use setters
  }, [])

  const step =
    req.mode === 'new'
      ? first === null
        ? 'Choose a new PIN (4 to 8 digits)'
        : 'Enter it again'
      : ''
  const label = req.mode === 'new' && first === null ? 'Next' : req.confirmLabel

  return (
    <div className="dialog-root">
      <div className="sheet-scrim" aria-hidden="true" onClick={() => finish(null)} />
      <div
        ref={ref}
        className="dialog pin"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
      >
        <div className="pin__info">
          <h2 className="dialog__title" id={titleId}>
            {req.title}
          </h2>
          <p className="dialog__body" id={bodyId}>
            {req.body}
            {step ? ` ${step}.` : ''}
          </p>
          <div
            className="pin__dots"
            role="img"
            aria-label={`${digits.length} of ${MAX} digits entered`}
            tabIndex={-1}
            data-autofocus
          >
            {Array.from({ length: Math.max(MIN, Math.min(MAX, digits.length + 1)) }, (_, i) => (
              <span key={i} className={`pin__dot${i < digits.length ? ' is-filled' : ''}`} />
            ))}
          </div>
          <p className="pin__error" role="alert">
            {error}
          </p>
          <div className="pin__actions">
            <button type="button" className="btn btn--outline" onClick={() => finish(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={digits.length < MIN || busy}
              onClick={() => void submit()}
            >
              {label}
            </button>
          </div>
        </div>
        <div className="pin__pad" role="group" aria-label="Number pad">
          {KEYS.map((k) => (
            <button key={k} type="button" className="pin__key" onClick={() => press(k)}>
              {k}
            </button>
          ))}
          <span aria-hidden="true" />
          <button type="button" className="pin__key" onClick={() => press('0')}>
            0
          </button>
          <button
            type="button"
            className="pin__key pin__key--quiet"
            aria-label="Delete last digit"
            disabled={digits.length === 0}
            onClick={back}
          >
            <Delete aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}

export function PinHost() {
  const open = useOwner((s) => s.request !== null)
  return open ? <PinDialog /> : null
}
