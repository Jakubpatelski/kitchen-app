import { useState } from 'react'
import { api, errorMessage } from '../lib/data'
import EntryScreen from './EntryScreen'

/** Shown when someone opens the link from a password-reset email. */
export default function SetPasswordScreen({ onDone }: { onDone(): void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.updatePassword(password)
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <EntryScreen word="fresh" object="tap" color={2} heading="Choose a new password" text="You’ll be logged in as soon as it’s saved." error={error} submit="Save password" busy={busy} onSubmit={save}>
      <div className="cell">
        <label htmlFor="pw">New password</label>
        <input id="pw" type="password" autoComplete="new-password" minLength={6} placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
    </EntryScreen>
  )
}
