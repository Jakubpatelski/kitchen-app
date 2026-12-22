import { api, db, type Signup } from './data'
import { resizeImage } from './images'
import { check } from './supabaseApi'
import { currentWeekKey } from './weeks'

/** from_user gives from_week and wants to_week, which to_user has. */
export interface Swap {
  id: string
  from_week: string
  to_week: string
  from_user: string
  to_user: string
  from_name: string
  to_name: string
  status: 'open' | 'accepted' | 'declined'
}

export interface Extras {
  /** Requests I sent or got: open ones, and answers from the last two weeks. */
  swaps: Swap[]
  /** This week and later, in every period. */
  upcoming: Signup[]
  /** Week → link to the photo of the clean kitchen. */
  photos: Map<string, string>
}

const photoUrl = (path: string) => db.storage.from('guides').getPublicUrl(path).data.publicUrl

/** Null when supabase/swaps.sql hasn't been run yet. The app then hides swaps and photos. */
export async function loadExtras(from: string, to: string): Promise<Extras | null> {
  const today = currentWeekKey()
  const twoWeeksAgo = new Date(Date.now() - 14 * 864e5).toISOString()
  const [swaps, upcoming, photos] = await Promise.all([
    db
      .from('week_swaps')
      .select('id, from_week, to_week, from_user, to_user, from_name, to_name, status')
      .or(`status.eq.open,and(status.in.(accepted,declined),answered_at.gte."${twoWeeksAgo}")`)
      .gte('from_week', today)
      .gte('to_week', today)
      .order('created_at'),
    db.from('signups').select('week_start, user_id, room, name, done').gte('week_start', today).order('week_start'),
    db.from('signups').select('week_start, done_photo').not('done_photo', 'is', null).gte('week_start', from).lte('week_start', to),
  ])
  // Table or column not found
  if ([swaps, photos].some((r) => ['PGRST205', '42P01', '42703'].includes(r.error?.code ?? ''))) return null
  const later = check(upcoming) as Signup[]
  return {
    // "You now have week 5" is only news while you still have it
    swaps: (check(swaps) as Swap[]).filter((s) => s.status !== 'accepted' || later.some((w) => w.week_start === s.to_week && w.user_id === s.from_user)),
    upcoming: later,
    photos: new Map((check(photos) as { week_start: string; done_photo: string }[]).map((r) => [r.week_start, photoUrl(r.done_photo)])),
  }
}

/** Calls `onChange` when a request or a week changes. */
export function subscribeSwaps(onChange: () => void) {
  const channel = db
    .channel(`swaps-${crypto.randomUUID()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'week_swaps' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'signups' }, onChange)
    .subscribe()
  return () => void db.removeChannel(channel)
}

export async function askSwap(from: string, to: string) {
  check(await db.rpc('ask_swap', { p_from: from, p_to: to }))
}
export async function answerSwap(id: string, accept: boolean) {
  check(await db.rpc('answer_swap', { p_id: id, p_accept: accept }))
}
export async function cancelSwap(id: string) {
  check(await db.rpc('cancel_swap', { p_id: id }))
}

export async function finishWeek(weekStart: string, photo: File | null) {
  if (!photo) return api.setDone(weekStart, true)
  const path = `${crypto.randomUUID()}.jpg`
  check(await db.storage.from('guides').upload(path, await resizeImage(photo), { contentType: 'image/jpeg' }))
  check(await db.from('signups').update({ done: true, done_photo: path }).eq('week_start', weekStart))
}
