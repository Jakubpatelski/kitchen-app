import { useState } from 'react'
import { api, errorMessage, type Profile } from '../lib/data'
import { firstName, len, Panel, roomNumber } from './Layout'
import { copyText, ErrorBanner, useLive } from './ui'

interface Props {
  me: Profile
  email: string
  rooms: string[]
  onProfileChanged(): void
}

/** Your profile, the kitchen code (admins) and who lives in which room. */
export default function Kitchen({ me, email, rooms, onProfileChanged }: Props) {
  const { data, error, setError, reload } = useLive(
    () => Promise.all([api.listMembers(), api.getSettings()]),
    [],
  )
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)

  const members = data?.[0] ?? []
  const settings = data?.[1]
  const byRoom = new Map<string, Profile[]>()
  for (const m of members) byRoom.set(m.room, [...(byRoom.get(m.room) ?? []), m])
  const occupied = rooms.filter((r) => byRoom.has(r)).length

  const copyCode = async (code: string) => {
    if (await copyText(code)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <>
      <Panel lines={[`${firstName(me.name)},`, 'room', roomNumber(me.room)]}>
        {editing ? (
          <EditProfile
            me={me}
            rooms={rooms}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false)
              onProfileChanged()
              reload()
            }}
            onError={setError}
          />
        ) : (
          <>
            <p className="facts">
              {email}
              {me.is_admin && <br />}
              {me.is_admin && 'You’re an admin.'}
            </p>
            <button className="done" onClick={() => setEditing(true)}>
              Edit name or room
            </button>
            <div className="also">
              <button className="link" onClick={() => api.signOut()}>
                Log out
              </button>
            </div>
          </>
        )}
      </Panel>

      <div className="body">
        <ErrorBanner error={error} onClose={() => setError(null)} />

        {settings?.invite_code ? (
          <section className="code">
            <div>
              <span>Kitchen code for new flatmates</span>
              <strong className="display">{settings.invite_code}</strong>
            </div>
            <button className="act" onClick={() => copyCode(settings.invite_code!)}>
              {copied ? 'Copied' : 'Copy code'}
            </button>
          </section>
        ) : (
          settings && (
            <section className="code ask">
              <p>New flatmate? Ask an admin for the kitchen code.</p>
            </section>
          )
        )}

        {data && (
          <section>
            <div className="hd">
              <h2>
                {occupied} of {rooms.length} rooms have someone
              </h2>
            </div>
            <ul className="tiles">
              {rooms.map((r) => {
                const people = byRoom.get(r)
                return (
                  <li key={r} className={r === me.room ? 'mine' : people ? '' : 'none'} style={len(roomNumber(r))}>
                    <b className="display">{roomNumber(r)}</b>
                    <span>{people ? people.map((p) => (p.id === me.id ? `${p.name} (you)` : p.name)).join(', ') : 'No one yet'}</span>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}

function EditProfile({
  me,
  rooms,
  onCancel,
  onSaved,
  onError,
}: {
  me: Profile
  rooms: string[]
  onCancel(): void
  onSaved(): void
  onError(msg: string): void
}) {
  const [name, setName] = useState(me.name)
  const [room, setRoom] = useState(me.room)
  return (
    <form
      className="fm"
      style={{ marginTop: 20 }}
      onSubmit={(e) => {
        e.preventDefault()
        api.updateMyProfile(name.trim(), room).then(onSaved, (err) => onError(errorMessage(err)))
      }}
    >
      <div className="field">
        <label htmlFor="pname">Name</label>
        <input id="pname" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} />
      </div>
      <div className="field">
        <label htmlFor="proom">Room</label>
        <select id="proom" value={room} onChange={(e) => setRoom(e.target.value)}>
          {rooms.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      <button className="done">Save</button>
      <div className="also">
        <button type="button" className="link" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
