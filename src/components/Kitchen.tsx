import { useState } from 'react'
import { api, errorMessage, type Profile } from '../lib/data'
import { Avatar, copyText, ErrorBanner, Icon, PageHeader, useLive } from './ui'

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

  return (
    <div className="page">
      <PageHeader title="Your kitchen" subtitle="Who lives here, and how new flatmates get in." />
      <ErrorBanner error={error} onClose={() => setError(null)} />

      <div className="row-cards">
        <section className="card profile-card">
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
              <Avatar name={me.name} id={me.id} size={56} />
              <div className="profile-text">
                <div className="profile-name">
                  <h2>{me.name}</h2>
                  {me.is_admin && <span className="pill pill-green-strong">ADMIN</span>}
                </div>
                <span className="muted">
                  {me.room} · {email}
                </span>
              </div>
              <div className="profile-actions">
                <button className="btn btn-outline-grey btn-md" onClick={() => setEditing(true)}>
                  Edit
                </button>
                <button className="btn btn-text-danger btn-md" onClick={() => api.signOut()}>
                  Log out
                </button>
              </div>
            </>
          )}
        </section>

        {settings?.invite_code ? (
          <section className="card card-green code-card">
            <div className="code-text">
              <h2>Kitchen code</h2>
              <span className="code-value">{settings.invite_code}</span>
              <span className="code-sub">Share it with new flatmates so they can join.</span>
            </div>
            <button
              className="btn btn-white"
              onClick={async () => {
                if (await copyText(settings.invite_code!)) {
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                }
              }}
            >
              <Icon.Copy />
              {copied ? 'Copied!' : 'Copy code'}
            </button>
          </section>
        ) : (
          <section className="card card-yellow code-card">
            <div className="code-text">
              <h2 className="dark">New flatmate?</h2>
              <span>Ask an admin for the kitchen code. They can find it on this page.</span>
            </div>
          </section>
        )}
      </div>

      <section className="card stack">
        <div className="card-title-row">
          <h2>Rooms</h2>
          <span className="muted">
            <strong className="strong">{occupied}</strong> of {rooms.length} rooms have someone
          </span>
        </div>
        <div className="room-grid">
          {rooms.map((r) => {
            const people = byRoom.get(r)
            const isMine = r === me.room
            return people ? (
              <div key={r} className={`room-tile ${isMine ? 'mine' : ''}`}>
                <span className="room-tile-name">{r}</span>
                {people.map((p) => (
                  <div key={p.id} className="room-person">
                    <Avatar name={p.name} id={p.id} size={28} />
                    <span>
                      {p.name}
                      {p.id === me.id && <span className="you"> (you)</span>}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div key={r} className="room-tile empty">
                <span className="room-tile-name">{r}</span>
                <span className="room-empty">No one yet</span>
              </div>
            )
          })}
        </div>
      </section>
    </div>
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
      className="edit-profile"
      onSubmit={(e) => {
        e.preventDefault()
        api.updateMyProfile(name.trim(), room).then(onSaved, (err) => onError(errorMessage(err)))
      }}
    >
      <div className="field grow">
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
      <div className="edit-actions">
        <button type="button" className="btn btn-outline-grey btn-md" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-primary btn-md">Save</button>
      </div>
    </form>
  )
}
