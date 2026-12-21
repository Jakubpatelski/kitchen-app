import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { api, errorMessage, type Profile, type Signup } from '../lib/data'
import {
  currentWeekKey,
  formatPeriod,
  formatRange,
  getPeriod,
  periodIndexFor,
  weekFromMonday,
  type Week,
} from '../lib/weeks'
import { ask } from './ConfirmDialog'
import { firstName, len, Panel, roomName, roomNumber } from './Layout'
import { ErrorBanner, Icon, useAction, useLive } from './ui'

interface Props {
  me: Profile
  rooms: string[]
  onOpenGuide(): void
  onOpenDiscord(): void
}

/** How many of the coming weeks get a large card. */
const NEAR = 4

export default function Schedule({ me, rooms, onOpenGuide, onOpenDiscord }: Props) {
  const nowIndex = periodIndexFor(new Date())
  const [periodIndex, setPeriodIndex] = useState(nowIndex)
  const [toast, setToast] = useState<string | null>(null)
  // null = not an admin, still loading, or Discord isn't set up in the database
  const [discord, setDiscord] = useState<boolean | null>(null)
  const [posting, setPosting] = useState(false)

  useEffect(() => {
    if (me.is_admin && api.mode === 'supabase') api.discordConnected().then(setDiscord, () => setDiscord(null))
  }, [me.is_admin])

  const period = useMemo(() => getPeriod(periodIndex), [periodIndex])
  const thisWeekKey = currentWeekKey()
  const thisWeek = useMemo(() => weekFromMonday(new Date(thisWeekKey + 'T00:00:00')), [thisWeekKey])
  const first = period.weeks[0].key
  const last = period.weeks[period.weeks.length - 1].key
  // Load the viewed period plus this week (for the big shape)
  const from = first < thisWeekKey ? first : thisWeekKey
  const to = last > thisWeekKey ? last : thisWeekKey

  const { data, error, setError, reload } = useLive(() => api.listSignups(from, to), [from, to])
  const run = useAction(reload, setError)
  const signups = data ?? []

  const byWeek = new Map(signups.map((s) => [s.week_start, s]))
  const inPeriod = signups.filter((s) => s.week_start >= first && s.week_start <= last)
  const takenRooms = new Set(inPeriod.map((s) => s.room))
  const freeRooms = rooms.filter((r) => !takenRooms.has(r))
  const sortedRooms = rooms.filter((r) => takenRooms.has(r))
  const myWeeksInPeriod = inPeriod.filter((s) => s.user_id === me.id).length

  const coming = period.weeks.filter((w) => w.key > thisWeekKey)
  const near = coming.slice(0, NEAR)
  const later = coming.slice(NEAR)
  const past = period.weeks.filter((w) => w.key < thisWeekKey)

  const current = byWeek.get(thisWeekKey)
  const mineNow = !!current && current.user_id === me.id
  // The green only reaches into the next card when both are green and next to each other
  const joined = mineNow && periodIndex === nowIndex && near.length > 0 && byWeek.has(near[0].key)

  const take = async (w: Week) => {
    const ok = await ask({
      title: `Take week ${w.number}?`,
      text:
        myWeeksInPeriod > 0
          ? `You already have a week this period. This adds ${formatRange(w)} too.`
          : `${roomName(me.room)} gets the kitchen ${formatRange(w)}.`,
      confirmLabel: 'Take week',
    })
    if (ok) run(api.claimWeek(w.key))
  }
  const giveUp = async (s: Signup, w: Week) => {
    const who = s.user_id === me.id ? 'your' : `${s.name}’s`
    const ok = await ask({
      title: `Give up ${who} week ${w.number}?`,
      text: 'It goes back to open, so anyone can take it.',
      confirmLabel: 'Give up week',
      danger: true,
    })
    if (ok) run(api.deleteSignup(s.week_start))
  }
  const toggleDone = (s: Signup) => run(api.setDone(s.week_start, !s.done))

  async function postToDiscord() {
    const s = byWeek.get(thisWeekKey)
    const now = !s
      ? 'nobody has taken the kitchen yet. Who can do it?'
      : s.done
        ? `${s.name} (${s.room}) has finished the kitchen 🎉`
        : `${s.name} (${s.room}) has the kitchen this week.`
    const lines = [`🧽 Week ${thisWeek.number}: ${now}`]
    if (freeRooms.length > 0) lines.push(`Still need to pick a week (${formatPeriod(period)}): ${freeRooms.join(', ')}`)
    const text = lines.join('\n')
    const ok = await ask({
      title: 'Post this to Discord?',
      text: 'Everyone in the channel will see it.',
      preview: text,
      confirmLabel: 'Post',
    })
    if (!ok) return
    setPosting(true)
    try {
      await api.postToDiscord(text)
      setToast('Sent to Discord.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPosting(false)
    }
  }

  const cardProps = { me, onTake: take, onGiveUp: giveUp, onToggleDone: toggleDone }

  return (
    <>
      <ThisWeek
        week={thisWeek}
        signup={current}
        me={me}
        loaded={!!data}
        joined={joined}
        onTake={() => take(thisWeek)}
        onGiveUp={(s) => giveUp(s, thisWeek)}
        onToggleDone={toggleDone}
        onOpenGuide={onOpenGuide}
      />

      <section className="line" aria-label="Weeks">
        <ErrorBanner error={error} onClose={() => setError(null)} />
        {toast && (
          <div className="banner banner-success" role="status">
            <span>{toast}</span>
            <button className="banner-close" onClick={() => setToast(null)} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}

        {data && near.length > 0 && (
          <ol className="near">
            {near.map((w, i) => (
              <WeekCard key={w.key} week={w} signup={byWeek.get(w.key)} big next={i === 0 && periodIndex === nowIndex} joined={i === 0 && joined} {...cardProps} />
            ))}
          </ol>
        )}
        {data && later.length > 0 && (
          <ol className="later" style={{ '--cols': Math.max(4, later.length) } as CSSProperties}>
            {later.map((w) => (
              <WeekCard key={w.key} week={w} signup={byWeek.get(w.key)} {...cardProps} />
            ))}
          </ol>
        )}
        {data && past.length > 0 && (
          <>
            <h2 className="small-h">Earlier weeks</h2>
            <ol className="later" style={{ '--cols': 6 } as CSSProperties}>
              {past.map((w) => (
                <PastWeek key={w.key} week={w} signup={byWeek.get(w.key)} me={me} onToggleDone={toggleDone} />
              ))}
            </ol>
          </>
        )}

        <div className="foot">
          <div className="period" role="group" aria-label="Period">
            <button className="arrow" aria-label="Previous period" onClick={() => setPeriodIndex((i) => i - 1)}>
              <Icon.ChevronLeft />
            </button>
            <div>
              <span>{formatPeriod(period)}</span>
              {periodIndex !== nowIndex && (
                <button className="link" onClick={() => setPeriodIndex(nowIndex)} style={{ marginLeft: 10 }}>
                  Back to now
                </button>
              )}
            </div>
            <button className="arrow" aria-label="Next period" onClick={() => setPeriodIndex((i) => i + 1)}>
              <Icon.ChevronRight />
            </button>
          </div>
          {discord === false && (
            <button className="discord" onClick={onOpenDiscord}>
              <Icon.Discord />
              Connect Discord
            </button>
          )}
          {discord && data && (
            <button className="discord" onClick={postToDiscord} disabled={posting}>
              <Icon.Discord />
              {posting ? 'Sending…' : 'Post to Discord'}
            </button>
          )}
        </div>
      </section>

      <section className="rooms" aria-labelledby="rooms-title">
        {data && (
          <>
            <h2 id="rooms-title">
              {freeRooms.length === 0
                ? last < thisWeekKey ? 'Every room had a week' : 'Every room has a week'
                : `${freeRooms.length} ${
                    last < thisWeekKey
                      ? `${freeRooms.length === 1 ? 'room' : 'rooms'} had no week`
                      : `${freeRooms.length === 1 ? 'room needs' : 'rooms need'} a week`
                  }`}
            </h2>
            {freeRooms.length > 0 && (
              <ul className="missing" style={{ '--n': freeRooms.length } as CSSProperties}>
                {freeRooms.map((r) => (
                  <li key={r}>
                    <b className="display">{roomNumber(r)}</b>
                    {r === me.room && <span>You</span>}
                  </li>
                ))}
              </ul>
            )}
            {sortedRooms.length > 0 && (
              <div className="sorted">
                <h3>
                  {sortedRooms.length} {last < thisWeekKey ? 'had' : sortedRooms.length === 1 ? 'has' : 'have'} a week
                </h3>
                <ul>
                  {sortedRooms.map((r) => {
                    const theirs = inPeriod.filter((s) => s.room === r)
                    const weeks = period.weeks.filter((w) => theirs.some((s) => s.week_start === w.key))
                    return (
                      <li key={r}>
                        <b>
                          {r} {theirs[0].name}
                          {theirs[0].user_id === me.id && ' (you)'}
                        </b>
                        Week {weeks.map((w) => w.number).join(', ')}
                        {weeks.length === 1 && weeks[0].key === thisWeekKey && ', now'}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </>
  )
}

// ─── The big shape: who has the kitchen this week ────────────────────────────

function ThisWeek({
  week,
  signup,
  me,
  loaded,
  joined,
  onTake,
  onGiveUp,
  onToggleDone,
  onOpenGuide,
}: {
  week: Week
  signup?: Signup
  me: Profile
  loaded: boolean
  joined: boolean
  onTake(): void
  onGiveUp(s: Signup): void
  onToggleDone(s: Signup): void
  onOpenGuide(): void
}) {
  const when = `Week ${week.number}, ${formatRange(week)}.`
  const guide = (
    <button className="link" onClick={onOpenGuide}>
      Cleaning guide
    </button>
  )

  if (!loaded) {
    return (
      <Panel className="tall pale" lines={['This', 'week']}>
        <p className="facts">{when}</p>
      </Panel>
    )
  }
  if (!signup) {
    return (
      <Panel className="tall vacant" lines={['Nobody', 'has this', 'week']}>
        <p className="facts">{when}</p>
        <button className="done" onClick={onTake}>
          <Icon.Add />
          Take this week
        </button>
        <div className="also">{guide}</div>
      </Panel>
    )
  }

  const mine = signup.user_id === me.id
  const canEdit = mine || me.is_admin
  const name = firstName(signup.name)
  const lines = mine
    ? signup.done
      ? ['Thanks,', `${name},`, 'all done']
      : [`${name},`, 'it’s your', 'week']
    : signup.done
      ? [name, 'is all', 'done']
      : [name, 'has the', 'week']

  return (
    <Panel className={`tall ${mine ? '' : 'pale'} ${joined ? 'joined' : ''}`} lines={lines}>
      <p className="facts">
        {when} {roomName(signup.room)}.
      </p>
      {canEdit && !signup.done && (
        <button className="done" onClick={() => onToggleDone(signup)}>
          <Icon.Check />
          Mark as done
        </button>
      )}
      <div className="also">
        {guide}
        {canEdit &&
          (signup.done ? (
            <button className="link" onClick={() => onToggleDone(signup)}>
              Undo done
            </button>
          ) : (
            <button className="link" onClick={() => onGiveUp(signup)}>
              Give up week
            </button>
          ))}
      </div>
    </Panel>
  )
}

// ─── A coming week ───────────────────────────────────────────────────────────

function WeekCard({
  week,
  signup,
  me,
  big = false,
  next = false,
  joined = false,
  onTake,
  onGiveUp,
  onToggleDone,
}: {
  week: Week
  signup?: Signup
  me: Profile
  big?: boolean
  /** The week right after this one. */
  next?: boolean
  joined?: boolean
  onTake(w: Week): void
  onGiveUp(s: Signup, w: Week): void
  onToggleDone(s: Signup): void
}) {
  if (!signup) {
    return (
      <li className="wk open">
        <button className="in" onClick={() => onTake(week)}>
          <span className="when">
            {big && <b>{next ? 'Next, nobody yet' : 'Nobody yet'}</b>}
            <span>{formatRange(week)}</span>
          </span>
          <span className="name" style={len(`Week ${week.number}`)}>
            Week {week.number}
          </span>
          <span className="take">
            <Icon.Add />
            Take week
          </span>
        </button>
      </li>
    )
  }

  const canEdit = signup.user_id === me.id || me.is_admin
  const name = firstName(signup.name)
  const action = !canEdit ? null : signup.done ? (
    <button className="give" onClick={() => onToggleDone(signup)} aria-label={`Undo done, week ${week.number}`}>
      Undo done
    </button>
  ) : (
    <button className="give" onClick={() => onGiveUp(signup, week)} aria-label={`Give up week ${week.number}`}>
      Give up
    </button>
  )

  return (
    <li className={`wk taken ${joined ? 'next' : ''}`}>
      <div className="in">
        <p className="when">
          <b>{next ? `Next, week ${week.number}` : `Week ${week.number}`}</b>
          <span>{formatRange(week)}</span>
        </p>
        <p className="name" style={len(name)} title={signup.name}>
          {name}
        </p>
        <div className="under">
          {/* The small cards only have space for one of the two */}
          {(big || !action) && <span>{big ? roomName(signup.room) : roomNumber(signup.room)}</span>}
          {action}
        </div>
      </div>
    </li>
  )
}

// ─── A week that is over ─────────────────────────────────────────────────────

function PastWeek({ week, signup, me, onToggleDone }: { week: Week; signup?: Signup; me: Profile; onToggleDone(s: Signup): void }) {
  const canEdit = !!signup && (signup.user_id === me.id || me.is_admin)
  const name = signup ? firstName(signup.name) : 'Nobody'
  return (
    <li className={`wk past ${signup?.done ? '' : 'missed'}`}>
      <div className="in">
        <p className="when">
          <b>Week {week.number}</b>
          <span>{formatRange(week)}</span>
        </p>
        <p className="name" style={len(name)} title={signup?.name}>
          {name}
        </p>
        <div className="under">
          {signup && canEdit ? (
            <button className="give" onClick={() => onToggleDone(signup)} aria-label={`${signup.done ? 'Undo done' : 'Mark as done'}, week ${week.number}`}>
              {signup.done ? 'Undo done' : 'Mark done'}
            </button>
          ) : (
            signup && <span>{signup.done ? 'Done' : 'Not done'}</span>
          )}
        </div>
      </div>
    </li>
  )
}
