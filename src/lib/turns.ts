import type { Profile, Signup } from './types'

export interface Turn {
  room: string
  people: Profile[]
  /** Weeks marked as done in the last half year. */
  done: number
  /** This week and later, not done yet. */
  coming: number
  /** The room's latest week, '' if it has none. */
  last: string
}

/** Every room somebody lives in, the one whose turn it is first. Sharing a room counts as one. */
export function countTurns(rooms: string[], members: Profile[], signups: Signup[], from: string, thisWeek: string): Turn[] {
  const turns = rooms.flatMap((room) => {
    const people = members.filter((m) => m.room === room)
    if (people.length === 0) return []
    // A week that passed without being marked as done doesn't count
    const counted = signups.filter((s) => s.room === room && s.week_start >= from && (s.done || s.week_start >= thisWeek))
    const done = counted.filter((s) => s.done).length
    const last = counted.reduce((l, s) => (s.week_start > l ? s.week_start : l), '')
    return [{ room, people, done, coming: counted.length - done, last }]
  })
  return turns.sort(compare)
}

/** Fewest weeks first. When equal, whoever had one longest ago. */
const compare = (a: Turn, b: Turn) => a.done + a.coming - (b.done + b.coming) || (a.last < b.last ? -1 : a.last > b.last ? 1 : 0)

/** The rooms that share first place. Empty when everyone is equal, because then it's nobody's turn in particular. */
export function nextUp(turns: Turn[]): Turn[] {
  const first = turns.filter((t) => compare(t, turns[0]) === 0)
  return first.length === turns.length ? [] : first
}
