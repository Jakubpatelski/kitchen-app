import { addWeeks, format, parseISO } from 'date-fns'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { api, errorMessage, type Profile, type Signup } from '../lib/data'
import { calendarLink } from '../lib/calendar'
import { colorsAt, GREY, objectAt } from '../lib/posters'
import { countTurns } from '../lib/turns'
import { currentWeekKey, formatPeriod, formatRange, getPeriod, periodIndexFor, weekFromMonday, type Week } from '../lib/weeks'
import { ask } from './ConfirmDialog'
import { DoneSheet } from './DoneSheet'
import { bigName, firstName, roomName, roomNumber } from './Layout'
import { Poster, Thumb, Tile, TopBar } from './Poster'
import { SwapNotices, SwapSheet, useExtras } from './Swaps'
import { turnHint, Turns } from './Turns'
import { ErrorBanner, Icon, useAction, useLive, usePhone } from './ui'

interface Props {
  me: Profile
  rooms: string[]
  onOpenGuide(): void
  onOpenDiscord(): void
}

/** Every week is a poster. Grey = nobody has it, colour = someone does. */
export default function Schedule({ me, rooms, onOpenGuide, onOpenDiscord }: Props) {
  const phone = usePhone()
  const nowIndex = periodIndexFor(new Date())
  const [periodIndex, setPeriodIndex] = useState(nowIndex)
  const [selected, setSelected] = useState(currentWeekKey)
  const [all, setAll] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  // null = not an admin, still loading, or Discord isn't set up in the database
  const [discord, setDiscord] = useState<boolean | null>(null)
  const [posting, setPosting] = useState(false)

  useEffect(() => {
    if (me.is_admin) api.discordConnected().then(setDiscord, () => setDiscord(null))
  }, [me.is_admin])

  const period = useMemo(() => getPeriod(periodIndex), [periodIndex])
  const weeks = period.weeks
  const thisWeekKey = currentWeekKey()
  const first = weeks[0].key
  const last = weeks[weeks.length - 1].key
  // Load the viewed period plus half a year around this week (to count whose turn it is)
  const halfYear = (by: 1 | -1) => format(addWeeks(parseISO(thisWeekKey), by * 26), 'yyyy-MM-dd')
  const turnsFrom = halfYear(-1)
  const from = first < turnsFrom ? first : turnsFrom
  const to = last > halfYear(1) ? last : halfYear(1)

  const { data, error, setError, reload } = useLive(() => api.listSignups(from, to), [from, to])
  const { data: members } = useLive(() => api.listMembers(), [])
  const { extras, reload: reloadExtras } = useExtras(from, to)
  const reloadAll = () => {
    reload()
    reloadExtras()
  }
  const run = useAction(reloadAll, setError)
  // The week whose popup is open, and the photo shown in full
  const [swapping, setSwapping] = useState<string | null>(null)
  const [finishing, setFinishing] = useState<Week | null>(null)
  const [viewer, setViewer] = useState<string | null>(null)
  const signups = data ?? []

  const byWeek = new Map(signups.map((s) => [s.week_start, s]))
  const turns = data && members ? countTurns(rooms, members, signups, turnsFrom, thisWeekKey) : []
  const inPeriod = signups.filter((s) => s.week_start >= first && s.week_start <= last)
  const takenRooms = new Set(inPeriod.map((s) => s.room))
  const freeRooms = rooms.filter((r) => !takenRooms.has(r))
  const sortedRooms = rooms.filter((r) => takenRooms.has(r))
  const freeWeeks = weeks.filter((w) => w.key >= thisWeekKey && !byWeek.has(w.key))

  const index = Math.max(0, weeks.findIndex((w) => w.key === selected))
  const week = weeks[index]
  const signup = byWeek.get(week.key)

  const show = (w: Week) => {
    setSelected(w.key)
    setAll(false)
  }
  const step = (by: number) => setSelected(weeks[(index + by + weeks.length) % weeks.length].key)
  const openPeriod = (i: number) => {
    setPeriodIndex(i)
    setSelected(i === nowIndex ? thisWeekKey : getPeriod(i).weeks[0].key)
  }
  const nextFree = () => {
    const w = freeWeeks.find((f) => all || f.key > week.key) ?? freeWeeks[0]
    if (w) show(w)
  }

  useEffect(() => {
    if (all) return
    const onKey = (e: KeyboardEvent) => {
      if (viewer && e.key === 'Escape') setViewer(null)
      if (viewer || document.querySelector('dialog[open]') || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const take = async (w: Week) => {
    if (inPeriod.some((s) => s.user_id === me.id)) {
      const ok = await ask({
        title: `Take week ${w.number} too?`,
        text: `You already have a week this period. This adds ${formatRange(w)}.`,
        confirmLabel: 'Take week',
      })
      if (!ok) return
    }
    run(api.claimWeek(w.key))
  }
  const giveUp = async (s: Signup, w: Week) => {
    const ok = await ask({
      title: `Give up ${s.user_id === me.id ? 'your' : `${s.name}’s`} week ${w.number}?`,
      text: 'It goes back to open, so anyone can take it.',
      confirmLabel: 'Give up week',
      danger: true,
    })
    if (ok) run(api.deleteSignup(s.week_start))
  }

  async function postToDiscord() {
    const thisWeek = weekFromMonday(new Date(thisWeekKey + 'T00:00:00'))
    const s = byWeek.get(thisWeekKey)
    const now = !s
      ? 'nobody has taken the kitchen yet. Who can do it?'
      : s.done
        ? `${s.name} (${s.room}) has finished the kitchen 🎉`
        : `${s.name} (${s.room}) has the kitchen this week.`
    const lines = [`🧽 Week ${thisWeek.number}: ${now}`]
    if (freeRooms.length > 0) lines.push(`Still need to pick a week (${formatPeriod(period)}): ${freeRooms.join(', ')}`)
    const text = lines.join('\n')
    const ok = await ask({ title: 'Post this to Discord?', text: 'Everyone in the channel will see it.', preview: text, confirmLabel: 'Post' })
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

  const look = (w: Week, i: number) => ({ object: objectAt(i), colors: byWeek.has(w.key) ? colorsAt(i) : GREY })
  const badge = (w: Week) => (w.key === thisWeekKey ? 'now' : byWeek.get(w.key)?.done ? '✓' : undefined)

  const past = week.key < thisWeekKey
  const isNow = week.key === thisWeekKey
  const mine = signup?.user_id === me.id
  const canEdit = !!signup && (mine || me.is_admin)
  const person = signup && `${firstName(signup.name)}, ${roomName(signup.room).replace(/^Room/, 'room')}`
  const headline = !signup
    ? past ? 'Nobody had this week' : 'Nobody has this week'
    : signup.done
      ? mine ? `Thanks, ${firstName(signup.name)}` : `${person}`
      : mine && isNow
        ? `${firstName(signup.name)}, it’s your week`
        : person
  const detail = !signup
    ? past ? 'It was never taken.' : (turnHint(turns, me) ?? 'Take it and the poster gets its colour.')
    : signup.done
      ? 'The kitchen is clean.'
      : past
        ? 'Not marked as done.'
        : isNow
          ? mine ? 'Mark it as done when the kitchen is clean.' : 'Has the kitchen now.'
          : mine ? 'You have this week.' : 'Has the kitchen that week.'

  const freeCount = `${freeWeeks.length}\u00a0${freeWeeks.length === 1 ? 'week' : 'weeks'} free`
  // Offered under the poster on a phone
  const offer = freeWeeks.find((w) => w.key > thisWeekKey)
  const offerIsNext = !!offer && weeks.find((w) => w.key > thisWeekKey) === offer

  const photo = signup?.done ? extras?.photos.get(week.key) : undefined
  // My open requests, and answers I haven't dismissed
  const swaps = extras?.swaps ?? []
  const alerts = (error || toast || swaps.length > 0) && (
    <div className="alerts">
      <ErrorBanner error={error} onClose={() => setError(null)} />
      {toast && (
        <div className="banner banner-success" role="status">
          <span>{toast}</span>
          <button className="banner-close" onClick={() => setToast(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      <SwapNotices me={me} swaps={swaps} onChange={reloadAll} onError={setError} onSwapped={setToast} />
    </div>
  )

  return (
    <div className={`schedule ${all ? 'is-all' : ''}`}>
      {all ? (
        <div className="wall-page">
          <TopBar note={formatPeriod(period)} />
          {alerts}
          <ol className="wall">
            {weeks.map((w, i) => {
              const s = byWeek.get(w.key)
              return <Tile key={w.key} {...look(w, i)} word={s ? bigName(s.name) : w.key < thisWeekKey ? 'nobody' : 'yours?'} label={`Week ${w.number}, ${formatRange(w)}`} badge={badge(w)} onClick={() => show(w)} />
            })}
          </ol>

          <div className="body">
            <div className="acts period">
              <button className="act quiet" onClick={() => openPeriod(periodIndex - 1)}>
                <Icon.ChevronLeft /> Earlier
              </button>
              <button className="act quiet" onClick={() => openPeriod(periodIndex + 1)}>
                Later <Icon.ChevronRight />
              </button>
              {periodIndex !== nowIndex && (
                <button className="link" onClick={() => openPeriod(nowIndex)}>
                  Back to now
                </button>
              )}
              {discord === false && (
                <button className="act discord" onClick={onOpenDiscord}>
                  <Icon.Discord /> Connect Discord
                </button>
              )}
              {discord && data && (
                <button className="act discord" onClick={postToDiscord} disabled={posting}>
                  <Icon.Discord /> {posting ? 'Sending…' : 'Post to Discord'}
                </button>
              )}
            </div>

            {data && (
              <section>
                <h2>
                  {freeRooms.length === 0
                    ? `Every room ${last < thisWeekKey ? 'had' : 'has'} a week`
                    : `${freeRooms.length} ${freeRooms.length === 1 ? 'room' : 'rooms'} ${last < thisWeekKey ? 'had no week' : freeRooms.length === 1 ? 'needs a week' : 'need a week'}`}
                </h2>
                {freeRooms.length > 0 && (
                  <ul className="missing">
                    {freeRooms.map((r) => (
                      <li key={r} className={r === me.room ? 'you' : ''}>
                        <b className="fat">{roomNumber(r)}</b>
                        {r === me.room && <span>You</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {sortedRooms.length > 0 && (
                  <ul className="sorted">
                    {sortedRooms.map((r) => {
                      const theirs = inPeriod.filter((s) => s.room === r)
                      const nums = weeks.filter((w) => theirs.some((s) => s.week_start === w.key)).map((w) => w.number)
                      return (
                        <li key={r}>
                          <b>
                            {[...new Set(theirs.map((s) => s.name))].join(' + ')}
                            {theirs.some((s) => s.user_id === me.id) && ' (you)'}
                          </b>
                          {roomName(r)}, week {nums.join(' and ')}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )}
            {/* Alone there is nobody to compare with */}
            {turns.length > 1 && <Turns turns={turns} me={me} />}
          </div>
        </div>
      ) : (
        <Poster
          object={objectAt(index)}
          colors={data && !signup ? GREY : colorsAt(index)}
          word={!data ? `week ${week.number}` : signup ? bigName(signup.name) : past ? 'nobody' : 'yours?'}
          side={!phone ? 0 : `${headline}`.length > 16 ? 0.2 : 0.36}
          onSwipe={step}
        >
          {alerts}
          <div>
            {/* Long names shrink to fit next to the picture */}
            <h2 style={{ '--len': Math.max(...`${headline}`.split(' ').map((w) => w.length)) } as CSSProperties}>{data ? headline : 'Loading…'}</h2>
            <p>
              Week {week.number}, {formatRange(week)}
              <br />
              {data && detail}
            </p>
          </div>
          {data && (
            <div className="acts">
              {isNow && (
                <button className="link" onClick={onOpenGuide}>
                  Cleaning guide
                </button>
              )}
              {!signup && !past && (
                <button className="big" onClick={() => take(week)}>
                  Take week
                </button>
              )}
              {photo && (
                <button className="link" onClick={() => setViewer(photo)}>
                  See photo
                </button>
              )}
              {mine && !signup.done && week.key > thisWeekKey && (
                <a className="link" href={calendarLink(week)} target="_blank" rel="noreferrer">
                  Add to calendar
                </a>
              )}
              {extras && mine && !signup.done && !past && (
                <button className="link" onClick={() => setSwapping(week.key)}>
                  Swap week
                </button>
              )}
              {canEdit && !signup.done && !past && (
                <button className="link" onClick={() => giveUp(signup, week)}>
                  Give up week
                </button>
              )}
              {canEdit && signup.done && (
                <button className="link" onClick={() => run(api.setDone(signup.week_start, false))}>
                  {phone ? 'Not done yet' : 'Undo done'}
                </button>
              )}
              {canEdit && !signup.done && (past || isNow) && (
                <button className="big" onClick={() => setFinishing(week)}>
                  Mark as done
                </button>
              )}
            </div>
          )}
        </Poster>
      )}

      <div className="strip">
        {phone && !all && data && offer && offer !== week && (
          <div className="offer">
            <h2>{offerIsNext ? 'Next week' : `Week ${offer.number}`} is free</h2>
            <button className="act pri" onClick={() => take(offer)}>
              Take it
            </button>
          </div>
        )}
        <button className={`strip-all ${phone ? 'link' : 'fat'}`} onClick={() => setAll(!all)} aria-label={all ? 'Show one week' : 'Show all weeks'}>
          {all ? 'One' : 'All'}
          {phone && (all ? ' week' : ' weeks')}
        </button>
        <ol aria-label="Weeks">
          {weeks.map((w, i) => (
            <Thumb
              key={w.key}
              {...look(w, i)}
              number={w.number}
              label={`Week ${w.number}${w.key === thisWeekKey ? ', this week' : ''}, ${byWeek.get(w.key)?.name ?? 'nobody yet'}${byWeek.get(w.key)?.done ? ', done' : ''}`}
              now={w.key === thisWeekKey}
              past={w.key < thisWeekKey}
              current={!all && w === week}
              onClick={() => show(w)}
            />
          ))}
        </ol>
        {data && last >= thisWeekKey && (
          <button className={`strip-free ${phone ? 'link' : 'fat'}`} onClick={nextFree} disabled={freeWeeks.length === 0}>
            {freeWeeks.length === 0 ? 'All taken' : freeCount}
          </button>
        )}
      </div>

      {finishing && (
        <DoneSheet
          week={finishing.key}
          title={`Is week ${finishing.number} done?`}
          photos={!!extras}
          onClose={() => setFinishing(null)}
          onDone={() => {
            setFinishing(null)
            reloadAll()
          }}
        />
      )}
      {swapping && extras && (
        <SwapSheet
          me={me}
          from={swapping}
          extras={extras}
          onClose={() => setSwapping(null)}
          onAsked={(name) => {
            setSwapping(null)
            setToast(`${name} can now accept or decline.`)
            reloadAll()
          }}
        />
      )}
      {viewer && (
        <button className="viewer" onClick={() => setViewer(null)} aria-label="Close photo" autoFocus>
          <img src={viewer} alt="The clean kitchen" />
        </button>
      )}
    </div>
  )
}
