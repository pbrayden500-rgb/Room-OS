/**
 * Assistant (AI-01), simulated: a rule-based helper with no AI service. It can only
 * produce whitelisted application actions. Single changes, All on/off, scenes and room
 * brightness run at once (Phase 4 directive); a change to several named lights waits for
 * Run (AI-04); routines open as a draft in the editor and are never saved by it.
 */
import { ArrowUp, ShieldCheck, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Screen } from '../app/Screen'
import { useAssistant, type ChatItem } from '../assistant/useAssistant'
import { Tag, type TagTone } from '../components/Badges'
import type { AssistantActionResult } from '../contracts/assistant'
import { SUGGESTIONS, CAN_DO } from '../sim/assistant'
import { saveSettings } from '../state/actions'
import { useRoom } from '../state/room'

const STATUS: Record<AssistantActionResult['status'], { label: string; tone: TagTone } | null> = {
  done: { label: 'Sent', tone: 'ok' },
  partial: { label: 'Partly sent', tone: 'warn' },
  failed: { label: 'Not done', tone: 'danger' },
  draft: { label: 'Draft', tone: 'info' },
  proposed: { label: 'Waiting for Run', tone: 'accent' },
  answered: null,
}

function AssistantBubble({ item }: { item: Extract<ChatItem, { role: 'assistant' }> }) {
  const navigate = useNavigate()
  const runProposal = useAssistant((s) => s.runProposal)
  const cancelProposal = useAssistant((s) => s.cancelProposal)
  const busy = useAssistant((s) => s.busy)
  const { reply } = item
  const shown = reply.results.filter((r) => r.status !== 'answered')
  // One tag for the whole list when every result has the same status.
  const uniform =
    shown.length > 1 && shown.every((r) => r.status === shown[0]!.status)
      ? STATUS[shown[0]!.status]
      : null
  return (
    <div className="chat-bubble chat-bubble--assistant">
      <p className="chat-bubble__text">{reply.text}</p>
      {uniform ? (
        <span className="chat-bubble__status">
          <Tag tone={uniform.tone}>{uniform.label}</Tag>
        </span>
      ) : null}
      {shown.length ? (
        <ul className="chat-results" aria-label="What was done">
          {shown.map((r, i) => {
            const st = STATUS[r.status]
            return (
              <li key={i} className="chat-result">
                <span className="chat-result__dot" aria-hidden="true" />
                <span className="chat-result__text">{r.summary}</span>
                {st && !uniform ? <Tag tone={st.tone}>{st.label}</Tag> : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {item.proposal === 'open' ? (
        <div className="chat-bubble__actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy}
            onClick={() => void runProposal(item.id)}
          >
            Run
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => cancelProposal(item.id)}>
            Cancel
          </button>
        </div>
      ) : item.proposal === 'cancelled' ? (
        <p className="t-xs t-muted">Cancelled. Nothing was sent.</p>
      ) : null}
      {reply.results.map((r, i) =>
        r.action.type === 'draftRoutine' ? (
          <div key={`d${i}`} className="chat-bubble__actions">
            <button
              type="button"
              className="btn btn--outline"
              onClick={() =>
                navigate('/routines/new', {
                  state: { draft: r.action.type === 'draftRoutine' ? r.action.routine : null },
                })
              }
            >
              Review draft
            </button>
          </div>
        ) : null,
      )}
      {reply.simulated ? (
        <span className="chat-bubble__sim">
          <Tag tone="sim" dashed>
            Simulated
          </Tag>
        </span>
      ) : null}
    </div>
  )
}

export function AssistantScreen() {
  const items = useAssistant((s) => s.items)
  const busy = useAssistant((s) => s.busy)
  const send = useAssistant((s) => s.send)
  const settings = useRoom((s) => s.settings)
  const [text, setText] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const enabled = settings?.assistant.enabled ?? true

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [items.length])

  const lastReply = [...items].reverse().find((i) => i.role === 'assistant')
  const suggestions =
    lastReply && lastReply.role === 'assistant' && lastReply.reply.suggestions.length
      ? lastReply.reply.suggestions
      : SUGGESTIONS

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    void send(text)
    setText('')
  }

  if (!enabled)
    return (
      <Screen title="Assistant" className="assistant">
        <div className="empty">
          <p className="empty__title">The assistant is off</p>
          <p className="t-sm t-muted">
            It is a simulated, rule-based helper in this prototype. Lights, scenes and routines work
            without it.
          </p>
          <button
            type="button"
            className="btn btn--outline"
            onClick={() =>
              settings && void saveSettings({ ...settings, assistant: { enabled: true } })
            }
          >
            Turn the assistant on
          </button>
        </div>
      </Screen>
    )

  return (
    <Screen title="Assistant" className="assistant">
      <div className="assistant__layout">
        <div className="assistant__log" role="log" aria-live="polite" aria-label="Conversation">
          <section className="assistant-intro" aria-labelledby="assistant-intro">
            <h2 className="assistant-intro__title" id="assistant-intro">
              <Sparkles aria-hidden="true" />
              What it can do
              <Tag tone="sim" dashed>
                Simulated · rule-based
              </Tag>
            </h2>
            <p className="t-sm">{CAN_DO}</p>
            <p className="assistant-intro__safe t-xs t-muted">
              <ShieldCheck aria-hidden="true" />
              Only ROOM OS actions from a fixed list. No AI service, shell, files or network. A
              change to several named lights waits for Run; routines open as a draft for you to
              save.
            </p>
          </section>
          {items.map((item) =>
            item.role === 'user' ? (
              <div key={item.id} className="chat-bubble chat-bubble--user">
                <span className="sr-only">You said: </span>
                {item.text}
              </div>
            ) : item.role === 'error' ? (
              <div key={item.id} className="chat-bubble chat-bubble--error" role="alert">
                {item.text}
              </div>
            ) : (
              <AssistantBubble key={item.id} item={item} />
            ),
          )}
          {busy ? <p className="assistant__busy t-sm t-muted">Working…</p> : null}
          <div ref={endRef} className="assistant__end" />
        </div>

        <div className="assistant__composer">
          <div className="assistant__suggestions" role="group" aria-label="Suggestions">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="chip"
                disabled={busy}
                onClick={() => void send(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <form className="assistant__form" onSubmit={submit}>
            <label className="sr-only" htmlFor="assistant-input">
              Message the assistant
            </label>
            <input
              id="assistant-input"
              className="input"
              value={text}
              maxLength={500}
              autoComplete="off"
              enterKeyHint="send"
              placeholder="Ask, e.g. “Dim the room”"
              onChange={(e) => setText(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn--primary assistant__send"
              disabled={busy || !text.trim()}
              aria-label="Send"
            >
              <ArrowUp aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </Screen>
  )
}
