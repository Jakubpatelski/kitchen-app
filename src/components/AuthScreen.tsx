import { useEffect, useState } from 'react'
import { KITCHEN_NAME } from '../config'
import { api, errorMessage } from '../lib/data'
import { inviteCode, openedInvite } from '../lib/invite'
import { clearLinkError, linkError } from '../lib/linkError'
import EntryScreen from './EntryScreen'

type Mode = 'login' | 'signup' | 'forgot'

export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>(openedInvite && inviteCode() ? 'signup' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(linkError)
  const [info, setInfo] = useState<string | null>(null)

  useEffect(clearLinkError, [])

  const switchTo = (m: Mode) => {
    setMode(m)
    setError(null)
    setInfo(null)
  }

  async function submit() {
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

  // Each step is its own poster
  const look = {
    login: { word: KITCHEN_NAME.toLocaleLowerCase('da'), object: 'plates', color: 3, heading: 'Log in', submit: 'Log in' },
    signup: { word: 'hello', object: 'mug', color: 2, heading: 'Create an account', submit: 'Create account' },
    forgot: { word: 'oops', object: 'bubbles', color: 7, heading: 'Forgot your password?', submit: 'Send reset link' },
  } as const

  return (
    <EntryScreen
      {...look[mode]}
      text={{ login: 'See whose week it is.', signup: inviteCode() ? 'You’re invited. Next you choose your room.' : 'Have the kitchen code from a flatmate ready.', forgot: 'We’ll email you a link to choose a new one.' }[mode]}
      links={
        mode === 'login' ? (
          <>
            <button className="link" onClick={() => switchTo('forgot')}>
              Forgot password?
            </button>
            <button className="link" onClick={() => switchTo('signup')}>
              Create an account
            </button>
          </>
        ) : (
          <button className="link" onClick={() => switchTo('login')}>
            Back to log in
          </button>
        )
      }
      error={error}
      info={info}
      busy={busy}
      onSubmit={submit}
    >
      <div className="cell">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      {mode !== 'forgot' && (
        <div className="cell">
          <label htmlFor="password">Password</label>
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
    </EntryScreen>
  )
}
