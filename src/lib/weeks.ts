import {
  addDays,
  addWeeks,
  differenceInCalendarWeeks,
  format,
  getISOWeek,
  getISOWeekYear,
  parseISO,
  startOfISOWeek,
} from 'date-fns'
import { PERIOD_ANCHOR, PERIOD_WEEKS } from '../config'

/** Danish week numbers are ISO 8601 weeks: Monday start, week 1 holds the first Thursday. */
export interface Week {
  /** Monday of the week as YYYY-MM-DD — used as the database key. */
  key: string
  number: number
  year: number
  monday: Date
  sunday: Date
}

export interface Period {
  index: number
  weeks: Week[]
}

const toKey = (d: Date) => format(d, 'yyyy-MM-dd')

export function weekFromMonday(monday: Date): Week {
  return {
    key: toKey(monday),
    number: getISOWeek(monday),
    year: getISOWeekYear(monday),
    monday,
    sunday: addDays(monday, 6),
  }
}

const anchor = () => startOfISOWeek(parseISO(PERIOD_ANCHOR))

export function periodIndexFor(date: Date): number {
  const weeks = differenceInCalendarWeeks(startOfISOWeek(date), anchor(), { weekStartsOn: 1 })
  return Math.floor(weeks / PERIOD_WEEKS)
}

export function getPeriod(index: number): Period {
  const start = addWeeks(anchor(), index * PERIOD_WEEKS)
  const weeks = Array.from({ length: PERIOD_WEEKS }, (_, i) => weekFromMonday(addWeeks(start, i)))
  return { index, weeks }
}

export const currentWeekKey = () => toKey(startOfISOWeek(new Date()))

export const formatRange = (w: Week) =>
  w.monday.getMonth() === w.sunday.getMonth()
    ? `${format(w.monday, 'd')}–${format(w.sunday, 'd MMM')}`
    : `${format(w.monday, 'd MMM')} – ${format(w.sunday, 'd MMM')}`

export const formatPeriod = (p: Period) => {
  const a = p.weeks[0]
  const b = p.weeks[p.weeks.length - 1]
  return a.year === b.year
    ? `Week ${a.number}–${b.number}, ${a.year}`
    : `Week ${a.number} ${a.year} – Week ${b.number} ${b.year}`
}
