import { useEffect, useMemo, useState } from 'react'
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
import { Avatar, copyText, ErrorBanner, Icon, PageHeader, useAction, useLive } from './ui'

interface Props {
  me: Profile
  rooms: string[]
  onOpenGuide(): void
  onOpenDiscord(): void
}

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
  // Load the viewed period plus this week (for the "This week" card)
  const from = first < thisWeekKey ? first : thisWeekKey
  const to = last > thisWeekKey ? last : thisWeekKey

  const { data, error, setError, reload } = useLive(() => api.listSignups(from, to), [from, to])
  const run = useAction(reload, setError)
  const signups = data ?? []

  const byWeek = new Map(signups.map((s) => [s.week_start, s]))
  const inPeriod = signups.filter((s) => s.week_start >= first && s.week_start <= last)
  const takenRooms = new Set(inPeriod.map((s) => s.room))
  const freeRooms = rooms.filter((r) => !takenRooms.has(r))
  const myWeeksInPeriod = inPeriod.filter((s) => s.user_id === me.id).length
  const listWeeks = period.weeks.filter((w) => w.key !== thisWeekKey)
  const openCount = listWeeks.filter((w) => w.key > thisWeekKey && !byWeek.has(w.key)).length

  const take = (w: Week) => {
    const msg =
      myWeeksInPeriod > 0
        ? `You already have a week this period. Take week ${w.number} too?`
        : `Take week ${w.number} (${formatRange(w)}) for ${me.room}?`
    if (confirm(msg)) run(api.claimWeek(w.key))
  }
  const giveUp = (s: Signup, w: Week) => {
    const who = s.user_id === me.id ? 'your' : `${s.name}’s`
    if (confirm(`Give up ${who} week ${w.number}? It goes back to open.`)) run(api.deleteSignup(s.week_start))
  }

  async function remind() {
    const text =
      freeRooms.length === 0
        ? `Every room has a cleaning week for ${formatPeriod(period)} 🎉`
        : `🧽 Kitchen cleaning (${formatPeriod(period)}): ${freeRooms.join(', ')} still need to pick a week. ${window.location.origin}`
    if (navigator.share) {
      try {
        await navigator.share({ text })
        return
      } catch {
        /* cancelled — fall back to copy */
      }
    }
    setToast((await copyText(text)) ? 'Reminder copied — paste it in your group chat.' : text)
  }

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
    if (!confirm(`Post this to Discord?\n\n${text}`)) return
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

  return (
    <div className="page">
      <PageHeader title="Cleaning schedule" subtitle="Each room takes one week. Pick yours before they’re gone.">
        <div className="period-switch">
          <button aria-label="Previous period" onClick={() => setPeriodIndex((i) => i - 1)}>
            <Icon.ChevronLeft />
          </button>
          <div className="period-switch-label">
            <strong>{formatPeriod(period)}</strong>
            {periodIndex === nowIndex ? (
              <span>Current period</span>
            ) : (
              <button className="text-link small" onClick={() => setPeriodIndex(nowIndex)}>
                Back to current
              </button>
            )}
          </div>
          <button aria-label="Next period" onClick={() => setPeriodIndex((i) => i + 1)}>
            <Icon.ChevronRight />
          </button>
        </div>
      </PageHeader>

      <ErrorBanner error={error} onClose={() => setError(null)} />
      {toast && (
        <div className="banner banner-success" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}

      <div className="two-col">
        <div className="col-main">
          <ThisWeekCard
            week={thisWeek}
            signup={byWeek.get(thisWeekKey)}
            me={me}
            loaded={!!data}
            onTake={() => take(thisWeek)}
            onGiveUp={(s) => giveUp(s, thisWeek)}
            onToggleDone={(s) => run(api.setDone(s.week_start, !s.done))}
            onOpenGuide={onOpenGuide}
          />

          <section className="card card-flush">
            <div className="card-head">
              <h2>{periodIndex === nowIndex ? 'Upcoming weeks' : 'Weeks'}</h2>
              <span className="muted">{openCount} open</span>
            </div>
            <ul className="week-list">
              {listWeeks.map((w) => (
                <WeekRow
                  key={w.key}
                  week={w}
                  signup={byWeek.get(w.key)}
                  me={me}
                  isPast={w.key < thisWeekKey}
                  onTake={() => take(w)}
                  onGiveUp={(s) => giveUp(s, w)}
                  onToggleDone={(s) => run(api.setDone(s.week_start, !s.done))}
                />
              ))}
            </ul>
          </section>
        </div>

        <aside className="col-side">
          <section className="card stack">
            <div className="card-title-row">
              <h2>Sign-ups</h2>
              <span className="muted">
                <strong className="strong">{rooms.length - freeRooms.length}</strong> of {rooms.length} rooms
              </span>
            </div>
            <div
              className="progress"
              role="img"
              aria-label={`${rooms.length - freeRooms.length} of ${rooms.length} rooms signed up`}
            >
              <div style={{ width: `${((rooms.length - freeRooms.length) / Math.max(rooms.length, 1)) * 100}%` }} />
            </div>
            {freeRooms.length > 0 ? (
              <div className="stack-sm">
                <span className="label">Still need a week</span>
                <div className="chips">
                  {freeRooms.map((r) => (
                    <span key={r} className={`chip ${r === me.room ? 'chip-me' : ''}`}>
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="muted">Every room has a week this period 🎉</p>
            )}
            <button className="btn btn-soft" onClick={remind}>
              <Icon.Plus />
              Remind flatmates
            </button>
            {discord === false && (
              <button className="btn btn-soft" onClick={onOpenDiscord}>
                Connect Discord
              </button>
            )}
            {discord && data && (
              <button className="btn btn-soft" onClick={postToDiscord} disabled={posting}>
                {posting ? 'Sending…' : 'Post to Discord'}
              </button>
            )}
          </section>

          <section className="card card-yellow stack-sm">
            <h2>How it works</h2>
            <p>
              Take any open week. During your week, follow the cleaning guide and mark it done on Sunday so the next room
              knows it’s their turn.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}

// ─── "This week" hero card ───────────────────────────────────────────────────

function ThisWeekCard({
  week,
  signup,
  me,
  loaded,
  onTake,
  onGiveUp,
  onToggleDone,
  onOpenGuide,
}: {
  week: Week
  signup?: Signup
  me: Profile
  loaded: boolean
  onTake(): void
  onGiveUp(s: Signup): void
  onToggleDone(s: Signup): void
  onOpenGuide(): void
}) {
  const label = `This week · Week ${week.number} · ${formatRange(week)}`
  const mine = signup?.user_id === me.id
  const canEdit = !!signup && (mine || me.is_admin)

  return (
    <section className="hero" aria-label="This week">
      <div className="hero-who">
        {signup ? (
          <Avatar name={signup.name} id={signup.user_id} size={52} />
        ) : (
          <span className="avatar avatar-empty" style={{ width: 52, height: 52, fontSize: 22 }}>
            ?
          </span>
        )}
        <div className="hero-text">
          <span className="hero-eyebrow">{label}</span>
          <span className="hero-title">
            {!loaded
              ? '…'
              : !signup
                ? 'Nobody has this week yet'
                : signup.done
                  ? mine
                    ? 'Kitchen’s done — thanks! ✨'
                    : `${signup.name} cleaned the kitchen ✨`
                  : mine
                    ? `You’re on kitchen duty, ${me.name}`
                    : `${signup.name} is on kitchen duty`}
          </span>
          <span className="hero-sub">
            {signup ? `${signup.room} · ` : ''}
            <button className="hero-link" onClick={onOpenGuide}>
              Open the cleaning guide
            </button>
          </span>
        </div>
      </div>

      <div className="hero-actions">
        {!signup && loaded && (
          <button className="btn btn-white" onClick={onTake}>
            Take this week
          </button>
        )}
        {canEdit && signup && (
          <>
            {!signup.done && (
              <button className="btn btn-ghost-light" onClick={() => onGiveUp(signup)}>
                Give up week
              </button>
            )}
            <button className="btn btn-white" onClick={() => onToggleDone(signup)}>
              {signup.done ? (
                'Undo done'
              ) : (
                <>
                  <Icon.Check />
                  Mark as done
                </>
              )}
            </button>
          </>
        )}
      </div>
    </section>
  )
}

// ─── One row in the weeks list ───────────────────────────────────────────────

function WeekRow({
  week,
  signup,
  me,
  isPast,
  onTake,
  onGiveUp,
  onToggleDone,
}: {
  week: Week
  signup?: Signup
  me: Profile
  isPast: boolean
  onTake(): void
  onGiveUp(s: Signup): void
  onToggleDone(s: Signup): void
}) {
  const mine = signup?.user_id === me.id
  const canEdit = !!signup && (mine || me.is_admin)

  return (
    <li className={`week-row ${isPast ? 'past' : ''} ${mine ? 'mine' : ''}`}>
      <span className="week-num">Week {week.number}</span>
      <span className="week-dates">{formatRange(week)}</span>

      {signup ? (
        <>
          <span className="week-person">
            <Avatar name={signup.name} id={signup.user_id} size={28} />
            <span className="week-person-text">
              <strong>
                {signup.name}
                {mine && <span className="you"> (you)</span>}
              </strong>
              <span>{signup.room}</span>
            </span>
          </span>
          <span className="week-actions">
            {canEdit && (isPast || signup.done) ? (
              <button
                className={`done-btn ${signup.done ? 'is-done' : ''}`}
                onClick={() => onToggleDone(signup)}
                aria-pressed={signup.done}
                title={signup.done ? 'Done — tap to undo' : 'Mark as done'}
              >
                <Icon.Check />
              </button>
            ) : signup.done ? (
              <span className="done-badge" title="Done">
                <Icon.Check />
              </span>
            ) : null}
            {canEdit && !isPast && !signup.done && (
              <button className="text-link small danger" onClick={() => onGiveUp(signup)}>
                Give up
              </button>
            )}
          </span>
        </>
      ) : (
        <>
          <span className="week-empty">{isPast ? 'Nobody' : 'Nobody yet'}</span>
          <span className="week-actions">
            {!isPast && (
              <button className="btn btn-outline btn-sm" onClick={onTake}>
                Take week
              </button>
            )}
          </span>
        </>
      )}
    </li>
  )
}
