import type { Profile } from '../lib/data'
import { nextUp, type Turn } from '../lib/turns'
import { firstName, roomNumber } from './Layout'
import './turns.css'

const names = (t: Turn) => t.people.map((p) => firstName(p.name)).join(' + ')

/** Who should take a free week, or null when it's nobody's turn in particular. */
export function turnHint(turns: Turn[], me: Profile): string | null {
  const next = nextUp(turns)
  if (next.some((t) => t.room === me.room)) return 'It’s your turn.'
  if (next.length === 0 || next.length > 2) return null
  return `${next.map((t) => `${names(t)} (${roomNumber(t.room)})`).join(' or ')} is next.`
}

/** How many weeks each room has cleaned, fewest first. */
export function Turns({ turns, me }: { turns: Turn[]; me: Profile }) {
  const next = nextUp(turns)
  return (
    <section>
      <div className="hd">
        <h2>Fair turns</h2>
        <span>Last 6 months and coming weeks, fewest first</span>
      </div>
      <ul className="rows tight turns">
        {turns.map((t) => (
          <li key={t.room}>
            <b className="fat">{roomNumber(t.room)}</b>
            <div className="who">
              <b>
                {names(t)}
                {t.room === me.room && ' (you)'}
              </b>
              <span>
                {t.done} done{t.coming > 0 && `, ${t.coming} coming`}
              </span>
            </div>
            {next.includes(t) && <span className="tag">Next up</span>}
            <span className="blocks" aria-hidden="true">
              {Array.from({ length: t.done + t.coming }, (_, i) => (
                <i key={i} className={i < t.done ? 'full' : ''} />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
