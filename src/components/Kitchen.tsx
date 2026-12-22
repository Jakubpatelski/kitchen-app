import { useState } from 'react'
import { api, errorMessage, type Profile } from '../lib/data'
import { colorsAt, GREY, objectAt } from '../lib/posters'
import { bigName, roomName, roomNumber } from './Layout'
import { Poster, RoomTile } from './Poster'
import Problems from './Problems'
import Reminders from './Reminders'
import { copyText, ErrorBanner, useLive } from './ui'

interface Props {
  me: Profile
  email: string
  rooms: string[]
  onProfileChanged(): void
}

/** Your profile, who lives in which room and the kitchen code (admins). */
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
      <Poster object="mug" colors={colorsAt(10)} word={bigName(me.name)} small>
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
            <div>
              <h2>
                {me.name}, {roomName(me.room).replace(/^Room/, 'room')}
              </h2>
              <p>
                {email}
                {me.is_admin && ', admin'}
              </p>
            </div>
            <button className="big" onClick={() => setEditing(true)}>
              Edit name or room
            </button>
          </>
        )}
      </Poster>

      <div className="body">
        <ErrorBanner error={error} onClose={() => setError(null)} />
        <Reminders />

        {data && (
          <section>
            <div className="hd">
              <h2>
                {occupied} of {rooms.length} rooms taken
              </h2>
            </div>
            <ul className="rooms">
              {rooms.map((r, i) => {
                const people = byRoom.get(r)
                return (
                  <RoomTile
                    key={r}
                    object={objectAt(i)}
                    colors={people ? colorsAt(i) : GREY}
                    room={roomNumber(r)}
                    name={people?.map((p) => bigName(p.name)).join(' + ')}
                    you={r === me.room}
                  />
                )
              })}
              {settings?.invite_code ? (
                <li className="room code">
                  <p>Kitchen code for new flatmates</p>
                  <strong className="fat">{settings.invite_code}</strong>
                  <button className="fat" onClick={() => copyCode(settings.invite_code!)}>
                    {copied ? 'Copied' : 'Copy code'}
                  </button>
                </li>
              ) : (
                <li className="room code">
                  <p>New flatmate?</p>
                  <p>Ask an admin for the kitchen code.</p>
                </li>
              )}
            </ul>
          </section>
        )}
        <Problems me={me} />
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
      className="fm edit"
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
      <div className="acts">
        <button type="button" className="link" onClick={onCancel}>
          Cancel
        </button>
        <button className="big">Save</button>
      </div>
    </form>
  )
}
