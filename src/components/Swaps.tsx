import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage, type Profile } from '../lib/data'
import { answerSwap, askSwap, cancelSwap, loadExtras, subscribeSwaps, type Extras, type Swap } from '../lib/swaps'
import { formatRange, weekFromMonday } from '../lib/weeks'
import { ask } from './ConfirmDialog'
import { firstName, roomName } from './Layout'
import { Sheet } from './Sheet'
import { ErrorBanner } from './ui'
import './swaps.css'

const weekOf = (key: string) => weekFromMonday(new Date(key + 'T00:00:00'))
const num = (key: string) => `week ${weekOf(key).number}`
const full = (key: string) => `${num(key)} (${formatRange(weekOf(key))})`

/** Swap requests and photos. `extras` is null until loaded, and stays null if the database isn't ready for them. */
export function useExtras(from: string, to: string) {
  const [extras, setExtras] = useState<Extras | null>(null)
  const latest = useRef(0)
  const reload = useCallback(() => {
    const call = ++latest.current
    loadExtras(from, to).then(
      (e) => call === latest.current && setExtras(e),
      () => {}, // The schedule itself shows connection problems
    )
  }, [from, to])
  useEffect(reload, [reload])
  const ready = !!extras
  useEffect(() => (ready ? subscribeSwaps(reload) : undefined), [ready, reload])
  return { extras, reload }
}

const HIDDEN = 'kitchen:hidden-swaps'
const readHidden = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN) ?? '[]')
  } catch {
    return []
  }
}

interface NoticesProps {
  me: Profile
  swaps: Swap[]
  onChange(): void
  onError(message: string): void
  onSwapped(message: string): void
}

/** Requests waiting for me, requests I sent, and the answers to them. */
export function SwapNotices({ me, swaps, onChange, onError, onSwapped }: NoticesProps) {
  const [hidden, setHidden] = useState(readHidden)
  const [busy, setBusy] = useState(false)

  const run = async (action: Promise<void>, after?: () => void) => {
    setBusy(true)
    try {
      await action
      after?.()
    } catch (e) {
      onError(errorMessage(e))
    }
    setBusy(false)
    onChange()
  }
  const accept = async (s: Swap) => {
    const ok = await ask({
      title: 'Swap weeks?',
      text: `You get ${full(s.from_week)}. ${firstName(s.from_name)} gets ${full(s.to_week)}.`,
      confirmLabel: 'Swap weeks',
    })
    if (ok) run(answerSwap(s.id, true), () => onSwapped(`Swapped. You now have ${full(s.from_week)}.`))
  }
  const hide = (id: string) => {
    const next = [...hidden, id].slice(-50)
    setHidden(next)
    localStorage.setItem(HIDDEN, JSON.stringify(next))
  }

  const open = swaps.filter((s) => s.status === 'open')
  return (
    <>
      {open
        .filter((s) => s.to_user === me.id)
        .map((s) => (
          <div key={s.id} className="swap" role="status">
            <p>
              <b>{firstName(s.from_name)} wants to swap weeks.</b> You get {full(s.from_week)}, they get your {full(s.to_week)}.
            </p>
            <div className="swap-acts">
              <button className="act quiet" onClick={() => run(answerSwap(s.id, false))} disabled={busy}>
                Decline
              </button>
              <button className="act pri" onClick={() => accept(s)} disabled={busy}>
                Accept
              </button>
            </div>
          </div>
        ))}
      {open
        .filter((s) => s.from_user === me.id)
        .map((s) => (
          <div key={s.id} className="swap" role="status">
            <p>
              Waiting for {firstName(s.to_name)}: your {num(s.from_week)} for their {num(s.to_week)}.
            </p>
            <div className="swap-acts">
              <button className="act quiet" onClick={() => run(cancelSwap(s.id))} disabled={busy}>
                Cancel request
              </button>
            </div>
          </div>
        ))}
      {swaps
        .filter((s) => s.status !== 'open' && s.from_user === me.id && !hidden.includes(s.id))
        .map((s) => (
          <div key={s.id} className="swap" role="status">
            <p>
              {s.status === 'accepted'
                ? `${firstName(s.to_name)} said yes. You now have ${full(s.to_week)}.`
                : `${firstName(s.to_name)} said no to swapping your ${num(s.from_week)} for their ${num(s.to_week)}.`}
            </p>
            <button className="banner-close" onClick={() => hide(s.id)} aria-label="Dismiss">
              ×
            </button>
          </div>
        ))}
    </>
  )
}

/** Pick whose week you want in return for yours. */
export function SwapSheet({ me, from, extras, onClose, onAsked }: { me: Profile; from: string; extras: Extras; onClose(): void; onAsked(name: string): void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const asked = (to: string) =>
    extras.swaps.some((s) => s.status === 'open' && [s.from_week, s.to_week].includes(from) && [s.from_week, s.to_week].includes(to))
  const choices = extras.upcoming.filter((s) => s.user_id && s.user_id !== me.id && !s.done && !asked(s.week_start))
  const choice = choices.find((s) => s.week_start === picked)

  const send = async () => {
    if (!choice) return
    setBusy(true)
    setError(null)
    try {
      await askSwap(from, choice.week_start)
      onAsked(firstName(choice.name))
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Sheet title={`Swap your ${num(from)}`} onClose={() => !busy && onClose()}>
      <p>
        {choices.length > 0 ? 'Which week do you want instead? You only swap if they say yes.' : 'Nobody else has a week you can ask for right now.'}
      </p>
      {choices.length > 0 && (
        <ul className="picks">
          {choices.map((s) => (
            <li key={s.week_start}>
              <label>
                <input type="radio" name="swap" checked={picked === s.week_start} onChange={() => setPicked(s.week_start)} />
                <span>
                  <b>
                    {firstName(s.name)}, week {weekOf(s.week_start).number}
                  </b>
                  <small>
                    {formatRange(weekOf(s.week_start))}, {roomName(s.room).replace(/^Room/, 'room')}
                  </small>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <ErrorBanner error={error} onClose={() => setError(null)} />
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline-grey" onClick={onClose} disabled={busy}>
          {choices.length > 0 ? 'Cancel' : 'Close'}
        </button>
        {choices.length > 0 && (
          <button type="button" className="btn btn-primary" onClick={send} disabled={!choice || busy}>
            {busy ? 'Sending…' : 'Ask to swap'}
          </button>
        )}
      </div>
    </Sheet>
  )
}
