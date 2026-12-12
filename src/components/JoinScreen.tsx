import { useState } from 'react'
import { KITCHEN_NAME } from '../config'
import { api, errorMessage } from '../lib/data'
import { Logo } from './ui'

/** Shown after login for people who haven't joined the kitchen yet. */
export default function JoinScreen({ rooms, email, onJoined }: { rooms: string[]; email: string; onJoined(): void }) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [room, setRoom] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const codeWrong = error === 'Wrong kitchen code'

  return (
    <div className="centered-page">
      <header className="centered-top">
        <div className="brand">
          <Logo />
          <span>{KITCHEN_NAME}</span>
        </div>
        <div className="centered-top-right">
          <span className="hide-mobile">Signed in as {email}</span>
          <button className="text-link" onClick={() => api.signOut()}>
            Log out
          </button>
        </div>
      </header>

      <main className="centered-main">
        <div className="panel">
          <div className="panel-head">
            <span className="eyebrow">Last step</span>
            <h1>Join your kitchen</h1>
            <p>Ask a flatmate for the kitchen code, then tell us who you are and which room you live in.</p>
          </div>

          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              setError(null)
              try {
                await api.joinKitchen(code.trim(), name.trim(), room)
                onJoined()
              } catch (err) {
                setError(errorMessage(err))
                setBusy(false)
              }
            }}
          >
            <div className="field">
              <label htmlFor="code">Kitchen code</label>
              <input
                id="code"
                className={codeWrong ? 'invalid code-input' : 'code-input'}
                aria-invalid={codeWrong}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                required
              />
              {codeWrong && (
                <p className="field-error">That code doesn’t match a kitchen. Check it with a flatmate.</p>
              )}
            </div>
            {error && !codeWrong && <div className="banner banner-error">{error}</div>}

            <div className="field-pair">
              <div className="field grow">
                <label htmlFor="name">Your name</label>
                <input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} />
              </div>
              <div className="field">
                <label htmlFor="room">Your room</label>
                <select id="room" value={room} onChange={(e) => setRoom(e.target.value)} required>
                  <option value="" disabled>
                    Choose…
                  </option>
                  {rooms.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>

            <button className="btn btn-primary btn-lg" disabled={busy}>
              {busy ? 'Joining…' : 'Join kitchen'}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
