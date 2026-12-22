import { useState } from 'react'
import { api, errorMessage } from '../lib/data'
import { inviteCode } from '../lib/invite'
import EntryScreen from './EntryScreen'

/** Shown after login for people who haven't joined the kitchen yet. */
export default function JoinScreen({ rooms, email, onJoined }: { rooms: string[]; email: string; onJoined(): void }) {
  const [code, setCode] = useState(inviteCode)
  const [invited] = useState(() => inviteCode() !== '')
  const [name, setName] = useState('')
  const [room, setRoom] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const codeWrong = error === 'Wrong kitchen code'

  const join = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.joinKitchen(code.trim(), name.trim(), room)
      onJoined()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <EntryScreen
      word="join in"
      object="glove"
      color={5}
      heading="Which room is yours?"
      text={`${invited ? 'The kitchen code is filled in already.' : 'Ask a flatmate for the kitchen code.'} You’re logged in as ${email}.`}
      links={
        <button className="link" onClick={() => api.signOut()}>
          Log out
        </button>
      }
      error={codeWrong ? 'That code doesn’t match a kitchen. Check it with a flatmate.' : error}
      submit="Join kitchen"
      busy={busy}
      onSubmit={join}
    >
      <div className={`cell ${codeWrong ? 'invalid' : ''}`}>
        <label htmlFor="code">Kitchen code</label>
        <input id="code" aria-invalid={codeWrong} value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="From a flatmate" required />
      </div>
      <div className="cell">
        <label htmlFor="name">Your name</label>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="First name" required maxLength={40} />
      </div>
      <div className="cell">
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
    </EntryScreen>
  )
}
