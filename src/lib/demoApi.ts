// Demo mode: everything is stored in this browser's localStorage.
// Mirrors the rules in supabase/schema.sql so the app behaves the same.
import { DEMO_INVITE_CODE, DEMO_ROOMS } from '../config'
import { blobToDataUrl, resizeImage } from './images'
import type { Api, AuthEvent, Payment, Profile, Section, Session, Signup } from './types'

interface DemoUser {
  id: string
  email: string
  password: string
}

interface DemoSettings {
  invite_code: string
  collector_id: string | null
  mobilepay_number: string
  default_amount: number
}

const read = <T>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(`demo:${k}`)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
const write = (k: string, v: unknown) => {
  localStorage.setItem(`demo:${k}`, JSON.stringify(v))
  window.dispatchEvent(new Event('kitchen-change'))
}
const denied = () => new Error("You don't have permission to do that.")
const mondayOfThisWeek = () => {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

export function demoApi(): Api {
  const authListeners = new Set<(s: Session | null, e: AuthEvent) => void>()
  const emit = (s: Session | null, e: AuthEvent) => authListeners.forEach((cb) => cb(s, e))

  const session = () => read<Session | null>('session', null)
  const profiles = () => read<Profile[]>('profiles', [])
  const settings = () =>
    read<DemoSettings>('settings', {
      invite_code: DEMO_INVITE_CODE,
      collector_id: null,
      mobilepay_number: '',
      default_amount: 15,
    })
  const me = (): Profile | null => {
    const s = session()
    return s ? (profiles().find((p) => p.id === s.userId) ?? null) : null
  }
  const requireMember = () => {
    const p = me()
    if (!p) throw new Error('Join the kitchen first')
    return p
  }

  return {
    mode: 'demo',

    async getSession() {
      return session()
    },
    onAuthChange(cb) {
      authListeners.add(cb)
      return () => authListeners.delete(cb)
    },
    async signIn(email, password) {
      const user = read<DemoUser[]>('users', []).find((u) => u.email === email.toLowerCase())
      if (!user || user.password !== password) throw new Error('Wrong email or password.')
      const s = { userId: user.id, email: user.email }
      write('session', s)
      emit(s, 'signed-in')
    },
    async signUp(email, password) {
      const users = read<DemoUser[]>('users', [])
      if (users.some((u) => u.email === email.toLowerCase())) throw new Error('User already registered')
      if (password.length < 6) throw new Error('Password should be at least 6 characters.')
      const user = { id: crypto.randomUUID(), email: email.toLowerCase(), password }
      write('users', [...users, user])
      const s = { userId: user.id, email: user.email }
      write('session', s)
      emit(s, 'signed-in')
      return false
    },
    async signOut() {
      write('session', null)
      emit(null, 'signed-out')
    },
    async sendPasswordReset() {
      throw new Error('Password reset emails only work once Supabase is connected.')
    },
    async updatePassword() {},

    // ── Membership ──
    async listRooms() {
      return DEMO_ROOMS
    },
    async getMyProfile() {
      return me()
    },
    async joinKitchen(code, name, room) {
      const s = session()
      if (!s) throw new Error('Not logged in')
      if (code !== settings().invite_code) throw new Error('Wrong kitchen code')
      const all = profiles()
      const existing = all.find((p) => p.id === s.userId)
      const first = all.length === 0
      const profile: Profile = {
        id: s.userId,
        name: name.trim(),
        room,
        email: s.email,
        is_admin: existing?.is_admin ?? first,
      }
      write('profiles', [...all.filter((p) => p.id !== s.userId), profile])
      if (first) write('settings', { ...settings(), collector_id: s.userId })
    },
    async updateMyProfile(name, room) {
      const p = requireMember()
      write('profiles', profiles().map((x) => (x.id === p.id ? { ...x, name, room } : x)))
    },
    async listMembers() {
      requireMember()
      return profiles().sort((a, b) => a.name.localeCompare(b.name))
    },
    async removeMember(id) {
      const p = requireMember()
      if (!p.is_admin || id === p.id) throw denied()
      const today = mondayOfThisWeek()
      write('profiles', profiles().filter((x) => x.id !== id))
      write(
        'signups',
        read<Signup[]>('signups', [])
          .filter((s) => !(s.user_id === id && s.week_start >= today))
          .map((s) => (s.user_id === id ? { ...s, user_id: null } : s)),
      )
      write('payments', read<Payment[]>('payments', []).map((x) => (x.user_id === id ? { ...x, user_id: null } : x)))
      if (settings().collector_id === id) write('settings', { ...settings(), collector_id: null })
    },
    async getSettings() {
      const p = requireMember()
      const s = settings()
      return {
        invite_code: p.is_admin ? s.invite_code : null,
        collector_id: s.collector_id,
        collector_name: profiles().find((x) => x.id === s.collector_id)?.name ?? null,
        mobilepay_number: s.mobilepay_number,
        default_amount: s.default_amount,
      }
    },
    async updateSettings(u) {
      if (!requireMember().is_admin) throw new Error('Only admins can change settings')
      write('settings', {
        invite_code: u.invite_code.trim() || settings().invite_code,
        collector_id: u.collector_id,
        mobilepay_number: u.mobilepay_number.trim(),
        default_amount: u.default_amount,
      })
    },

    // ── Discord ──
    async discordConnected() {
      return false
    },
    async setDiscordWebhook() {
      throw new Error('Discord reminders only work once Supabase is connected.')
    },
    async postToDiscord() {
      throw new Error('Discord reminders only work once Supabase is connected.')
    },
    async testDiscord() {
      throw new Error('Discord reminders only work once Supabase is connected.')
    },

    // ── Schedule ──
    async listSignups(from, to) {
      requireMember()
      return read<Signup[]>('signups', []).filter((s) => s.week_start >= from && s.week_start <= to)
    },
    async claimWeek(weekStart) {
      const p = requireMember()
      const all = read<Signup[]>('signups', [])
      if (all.some((s) => s.week_start === weekStart)) throw new Error('Someone already took that — refresh and try again.')
      write('signups', [...all, { week_start: weekStart, user_id: p.id, room: p.room, name: p.name, done: false }])
    },
    async setDone(weekStart, done) {
      const p = requireMember()
      write(
        'signups',
        read<Signup[]>('signups', []).map((s) =>
          s.week_start === weekStart && (s.user_id === p.id || p.is_admin) ? { ...s, done } : s,
        ),
      )
    },
    async deleteSignup(weekStart) {
      const p = requireMember()
      write(
        'signups',
        read<Signup[]>('signups', []).filter((s) => !(s.week_start === weekStart && (s.user_id === p.id || p.is_admin))),
      )
    },

    // ── Guide ──
    async listSections() {
      requireMember()
      return read<Section[]>('sections', [])
    },
    async addSection({ title, notes, files }) {
      const p = requireMember()
      const image_urls = await Promise.all(files.map(async (f) => blobToDataUrl(await resizeImage(f, 800, 0.7))))
      const section: Section = {
        id: crypto.randomUUID(),
        title,
        notes,
        image_urls,
        created_by: p.id,
        created_at: new Date().toISOString(),
      }
      write('sections', [...read<Section[]>('sections', []), section])
    },
    async deleteSection(id) {
      const p = requireMember()
      write(
        'sections',
        read<Section[]>('sections', []).filter((s) => !(s.id === id && (s.created_by === p.id || p.is_admin))),
      )
    },

    // ── Payments ──
    async listPayments() {
      requireMember()
      return read<Payment[]>('payments', []).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async reportPayment(amount, note) {
      const p = requireMember()
      const payment: Payment = {
        id: crypto.randomUUID(),
        user_id: p.id,
        name: p.name,
        room: p.room,
        amount,
        note,
        status: 'pending',
        confirmed_at: null,
        created_at: new Date().toISOString(),
      }
      write('payments', [...read<Payment[]>('payments', []), payment])
    },
    async setPaymentStatus(id, status) {
      const p = requireMember()
      if (!(p.is_admin || settings().collector_id === p.id)) throw denied()
      write(
        'payments',
        read<Payment[]>('payments', []).map((x) =>
          x.id === id ? { ...x, status, confirmed_at: status === 'pending' ? null : new Date().toISOString() } : x,
        ),
      )
    },
    async deletePayment(id) {
      const p = requireMember()
      write(
        'payments',
        read<Payment[]>('payments', []).filter(
          (x) => !(x.id === id && ((x.user_id === p.id && x.status === 'pending') || p.is_admin)),
        ),
      )
    },

    subscribe(onChange) {
      window.addEventListener('kitchen-change', onChange)
      window.addEventListener('storage', onChange)
      return () => {
        window.removeEventListener('kitchen-change', onChange)
        window.removeEventListener('storage', onChange)
      }
    },
  }
}
