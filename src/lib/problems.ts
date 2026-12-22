import { db } from './data'
import { resizeImage } from './images'
import { check } from './supabaseApi'

export interface Problem {
  id: string
  user_id: string | null
  name: string
  title: string
  note: string
  photo: string | null
  created_at: string
  fixed: boolean
  fixed_name: string | null
  fixed_at: string | null
}

const COLUMNS = 'id, user_id, name, title, note, photo, created_at, fixed, fixed_name, fixed_at'
const RECENT = 5

/** Everything that is broken and the last few fixed things. Null when supabase/problems.sql hasn't been run. */
export async function listProblems(): Promise<{ open: Problem[]; fixed: Problem[] } | null> {
  const [open, fixed] = await Promise.all([
    db.from('problems').select(COLUMNS).eq('fixed', false).order('created_at', { ascending: false }),
    db.from('problems').select(COLUMNS).eq('fixed', true).order('fixed_at', { ascending: false }).limit(RECENT),
  ])
  if (open.error?.code === 'PGRST205' || open.error?.code === '42P01') return null
  return { open: check(open) as Problem[], fixed: check(fixed) as Problem[] }
}

export async function reportProblem(title: string, note: string, file: File | null) {
  let photo: string | null = null
  if (file) {
    const blob = await resizeImage(file).catch(() => {
      throw new Error('That photo can’t be opened. Try another one.')
    })
    photo = `${crypto.randomUUID()}.jpg`
    check(await db.storage.from('guides').upload(photo, blob, { contentType: 'image/jpeg' }))
  }
  // Who reported it and when are set by the database
  check(await db.from('problems').insert({ title, note, photo }))
}

export async function setFixed(id: string, fixed: boolean) {
  check(await db.from('problems').update({ fixed }).eq('id', id))
}

export async function deleteProblem(id: string) {
  check(await db.from('problems').delete().eq('id', id))
}

export const photoUrl = (photo: string) => db.storage.from('guides').getPublicUrl(photo).data.publicUrl

export function onProblemsChange(cb: () => void) {
  const channel = db
    .channel(`problems-${crypto.randomUUID()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'problems' }, cb)
    .subscribe()
  return () => void db.removeChannel(channel)
}
