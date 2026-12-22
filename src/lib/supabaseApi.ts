import type { SupabaseClient } from '@supabase/supabase-js'
import { resizeImage } from './images'
import type { Api, Payment, Profile, Section, Session, Settings, Signup } from './types'

interface DbError {
  message: string
  code?: string
}

function friendly(e: DbError): Error {
  if (e.code === '23505') return new Error('Someone already took that — refresh and try again.')
  if (e.code === '42501') return new Error("You don't have permission to do that.")
  return new Error(e.message)
}

/** Returns the data, or throws an error people can read. */
export function check<T>({ data, error }: { data: T; error: DbError | null }): T {
  if (error) throw friendly(error)
  return data
}

/** Supabase's built-in email service only sends a few emails per hour. */
function emailError(e: { message: string; code?: string }): Error {
  if (e.code === 'over_email_send_rate_limit' || /email rate limit/i.test(e.message))
    return new Error('Too many emails were sent in the last hour. Wait an hour, then try once more.')
  return new Error(e.message)
}

export function supabaseApi(sb: SupabaseClient): Api {
  const uid = async () => {
    const { data } = await sb.auth.getSession()
    if (!data.session) throw new Error('Not logged in')
    return data.session.user.id
  }

  return {
    // ── Auth ────────────────────────────────────────────────────────────────
    async getSession() {
      const { data } = await sb.auth.getSession()
      const s = data.session
      return s ? { userId: s.user.id, email: s.user.email ?? '' } : null
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event, s) => {
        const session: Session | null = s ? { userId: s.user.id, email: s.user.email ?? '' } : null
        if (event === 'PASSWORD_RECOVERY') cb(session, 'password-recovery')
        else if (event === 'SIGNED_OUT') cb(null, 'signed-out')
        else if (event === 'SIGNED_IN') cb(session, 'signed-in')
      })
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message)
    },
    async signUp(email, password) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      })
      if (error) throw emailError(error)
      return !data.session
    },
    async signOut() {
      await sb.auth.signOut()
    },
    async sendPasswordReset(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
      if (error) throw emailError(error)
    },
    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password })
      if (error) throw new Error(error.message)
    },

    // ── Membership ──────────────────────────────────────────────────────────
    async listRooms() {
      const rows = check(await sb.from('rooms').select('name').order('position')) as { name: string }[]
      return rows.map((r) => r.name)
    },
    async getMyProfile() {
      const id = await uid()
      return check(
        await sb.from('profiles').select('id, name, room, email, is_admin').eq('id', id).maybeSingle(),
      ) as Profile | null
    },
    async joinKitchen(code, name, room) {
      check(await sb.rpc('join_kitchen', { p_code: code, p_name: name, p_room: room }))
    },
    async updateMyProfile(name, room) {
      const id = await uid()
      check(await sb.from('profiles').update({ name, room }).eq('id', id))
    },
    async listMembers() {
      return check(await sb.from('profiles').select('id, name, room, email, is_admin').order('name')) as Profile[]
    },
    async removeMember(id) {
      check(await sb.from('profiles').delete().eq('id', id))
    },
    async getSettings() {
      const rows = check(await sb.rpc('get_settings')) as Settings[]
      if (!rows[0]) throw new Error('Join the kitchen first')
      return rows[0]
    },
    async updateSettings(s) {
      check(
        await sb.rpc('update_settings', {
          p_invite_code: s.invite_code,
          p_collector_id: s.collector_id,
          p_mobilepay_number: s.mobilepay_number,
          p_default_amount: s.default_amount,
        }),
      )
    },

    // ── Discord ─────────────────────────────────────────────────────────────
    async discordConnected() {
      return check(await sb.rpc('discord_connected')) as boolean
    },
    async setDiscordWebhook(url) {
      check(await sb.rpc('set_discord_webhook', { p_url: url }))
    },
    async testDiscord() {
      check(await sb.rpc('test_discord'))
    },
    async postToDiscord(text) {
      check(await sb.rpc('send_discord', { p_text: text }))
    },

    // ── Schedule ────────────────────────────────────────────────────────────
    async listSignups(from, to) {
      return check(
        await sb
          .from('signups')
          .select('week_start, user_id, room, name, done')
          .gte('week_start', from)
          .lte('week_start', to),
      ) as Signup[]
    },
    async claimWeek(weekStart) {
      // name, room and user_id are filled in by the database from your profile
      check(await sb.from('signups').insert({ week_start: weekStart, room: '', name: '' }))
    },
    async setDone(weekStart, done) {
      check(await sb.from('signups').update({ done }).eq('week_start', weekStart))
    },
    async deleteSignup(weekStart) {
      check(await sb.from('signups').delete().eq('week_start', weekStart))
    },

    // ── Guide ───────────────────────────────────────────────────────────────
    async listSections() {
      return check(await sb.from('sections').select('*').order('created_at')) as Section[]
    },
    async addSection({ title, notes, files }) {
      const created_by = await uid()
      const image_urls: string[] = []
      for (const file of files) {
        const blob = await resizeImage(file)
        const path = `${crypto.randomUUID()}.jpg`
        check(await sb.storage.from('guides').upload(path, blob, { contentType: 'image/jpeg' }))
        image_urls.push(sb.storage.from('guides').getPublicUrl(path).data.publicUrl)
      }
      check(await sb.from('sections').insert({ title, notes, image_urls, created_by }))
    },
    async deleteSection(id) {
      check(await sb.from('sections').delete().eq('id', id))
    },

    // ── Payments ────────────────────────────────────────────────────────────
    async listPayments() {
      return check(
        await sb
          .from('payments')
          .select('id, user_id, name, room, amount, note, status, confirmed_at, created_at')
          .order('created_at', { ascending: false }),
      ) as Payment[]
    },
    async reportPayment(amount, note) {
      // name, room, user_id and status are set by the database
      check(await sb.from('payments').insert({ amount, note, name: '', room: '' }))
    },
    async setPaymentStatus(id, status) {
      check(await sb.from('payments').update({ status }).eq('id', id))
    },
    async deletePayment(id) {
      check(await sb.from('payments').delete().eq('id', id))
    },

    subscribe(onChange) {
      const channel = sb
        .channel(`kitchen-${crypto.randomUUID()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'signups' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sections' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, onChange)
        .subscribe()
      return () => void sb.removeChannel(channel)
    },
  }
}
