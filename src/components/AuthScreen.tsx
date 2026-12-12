import { useState } from 'react'
import { KITCHEN_NAME, KITCHEN_SUBTITLE } from '../config'
import { api, errorMessage } from '../lib/data'
import { Icon } from './ui'

type Mode = 'login' | 'signup' | 'forgot'

export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const switchTo = (m: Mode) => {
    setMode(m)
    setError(null)
    setInfo(null)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      if (mode === 'login') await api.signIn(email.trim(), password)
      if (mode === 'signup') {
        const mustConfirm = await api.signUp(email.trim(), password)
        if (mustConfirm) {
          setInfo('Check your email and click the confirmation link, then log in here.')
          setMode('login')
        }
      }
      if (mode === 'forgot') {
        await api.sendPasswordReset(email.trim())
        setInfo('If that email has an account, a reset link is on its way.')
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const title = { login: 'Log in', signup: 'Create account', forgot: 'Reset password' }[mode]

  return (
    <div className="auth-split">
      <section className="auth-hero">
        <h1>{KITCHEN_NAME}</h1>
        <p>{KITCHEN_SUBTITLE}</p>
      </section>

      <section className="auth-side">
        <div className="auth-box">
          <div className="auth-title">
            <h2>{title}</h2>
            {mode === 'login' && (
              <p>
                New here?{' '}
                <button type="button" className="text-link" onClick={() => switchTo('signup')}>
                  Create an account
                </button>
              </p>
            )}
            {mode !== 'login' && (
              <p>
                <button type="button" className="text-link" onClick={() => switchTo('login')}>
                  ← Back to log in
                </button>
              </p>
            )}
          </div>

          <form className="form" onSubmit={submit}>
            {info && <div className="banner banner-success">{info}</div>}
            {error && <div className="banner banner-error">{error}</div>}

            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            {mode !== 'forgot' && (
              <div className="field">
                <div className="field-row">
                  <label htmlFor="password">Password</label>
                  {mode === 'login' && (
                    <button type="button" className="text-link small" onClick={() => switchTo('forgot')}>
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="password"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            )}

            <button className="btn btn-primary btn-lg" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'forgot' ? 'Send reset link' : title}
            </button>
          </form>

          {api.mode === 'demo' && (
            <div className="note note-yellow">
              <Icon.Info />
              <p>
                <strong>Demo mode.</strong> Accounts are only saved in this browser. The kitchen code is{' '}
                <strong>demo</strong>.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
