import { useState } from 'react'
import { api, errorMessage } from '../lib/data'

/** Shown when someone opens the link from a password-reset email. */
export default function SetPasswordScreen({ onDone }: { onDone(): void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="centered-page">
      <main className="centered-main">
        <div className="panel">
          <div className="panel-head">
            <h1>Choose a new password</h1>
          </div>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              try {
                await api.updatePassword(password)
                onDone()
              } catch (err) {
                setError(errorMessage(err))
                setBusy(false)
              }
            }}
          >
            {error && <div className="banner banner-error">{error}</div>}
            <div className="field">
              <label htmlFor="pw">New password</label>
              <input
                id="pw"
                type="password"
                autoComplete="new-password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn btn-primary btn-lg" disabled={busy}>
              {busy ? 'Saving…' : 'Save password'}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
