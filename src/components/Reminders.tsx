import { useEffect, useState } from 'react'
import { errorMessage } from '../lib/data'
import { reminderState, turnOff, turnOn, type ReminderState } from '../lib/reminders'
import './reminders.css'
import { ErrorBanner } from './ui'

const TEXT: Record<Exclude<ReminderState, 'hidden'>, string> = {
  on: 'This device gets a message on Sunday at 18:00 before your week, and at 17:00 on the last day if it isn’t marked as done.',
  off: 'Get a message on this device the evening before your week, and on the last day if it isn’t marked as done.',
  blocked: 'Notifications are blocked for this app. Allow them in your phone or browser settings, then open the app again.',
  unsupported: 'This browser can’t show reminders. Try Chrome, Edge or Firefox, or your phone.',
  install: 'On an iPhone or iPad, add the app to your home screen first: tap Share, then Add to Home Screen. Open it from there and come back to this page.',
}

/** Turns phone reminders on or off for this device. Hidden until they are set up. */
export default function Reminders() {
  const [state, setState] = useState<ReminderState>('hidden')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let left = false
    const look = () => reminderState().then((s) => !left && setState(s), () => {})
    look()
    // Back from the phone's settings
    const onShow = () => document.visibilityState === 'visible' && look()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      left = true
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])

  if (state === 'hidden') return null

  const change = (action: () => Promise<ReminderState>) => {
    setBusy(true)
    setError(null)
    action()
      .then(setState, (e) => setError(errorMessage(e)))
      .finally(() => setBusy(false))
  }

  return (
    <section className="reminders">
      <ErrorBanner error={error} onClose={() => setError(null)} />
      <div className="reminders-row">
        <div>
          <h2>{state === 'on' ? 'Reminders are on' : 'Reminders'}</h2>
          <p role="status">{TEXT[state]}</p>
        </div>
        {state === 'off' && (
          <button className="act pri" onClick={() => change(turnOn)} disabled={busy}>
            {busy ? 'Turning on…' : 'Turn on reminders'}
          </button>
        )}
        {state === 'on' && (
          <button className="act quiet" onClick={() => change(turnOff)} disabled={busy}>
            {busy ? 'Turning off…' : 'Turn off reminders'}
          </button>
        )}
      </div>
    </section>
  )
}
