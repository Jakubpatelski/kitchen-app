export interface Session {
  userId: string
  email: string
}

export interface Profile {
  id: string
  name: string
  room: string
  email: string
  is_admin: boolean
}

export interface Signup {
  week_start: string // Monday, YYYY-MM-DD
  user_id: string | null
  room: string
  name: string
  done: boolean
}

export interface Section {
  id: string
  title: string
  notes: string
  image_urls: string[]
  created_by: string | null
  created_at: string
}

export interface NewSection {
  title: string
  notes: string
  files: File[]
}

export type PaymentStatus = 'pending' | 'confirmed' | 'rejected'

export interface Payment {
  id: string
  user_id: string | null
  name: string
  room: string
  amount: number // whole kroner
  note: string
  status: PaymentStatus
  confirmed_at: string | null
  created_at: string
}

export interface Settings {
  /** Only filled in for admins. */
  invite_code: string | null
  collector_id: string | null
  collector_name: string | null
  mobilepay_number: string
  default_amount: number
}

export interface SettingsUpdate {
  invite_code: string
  collector_id: string | null
  mobilepay_number: string
  default_amount: number
}

export type AuthEvent = 'signed-in' | 'signed-out' | 'password-recovery'

export interface Api {
  mode: 'supabase' | 'demo'

  // ── Auth ──
  getSession(): Promise<Session | null>
  onAuthChange(cb: (session: Session | null, event: AuthEvent) => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** Returns true if the user must confirm their email before logging in. */
  signUp(email: string, password: string): Promise<boolean>
  signOut(): Promise<void>
  sendPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>

  // ── Kitchen membership ──
  listRooms(): Promise<string[]>
  getMyProfile(): Promise<Profile | null>
  joinKitchen(code: string, name: string, room: string): Promise<void>
  updateMyProfile(name: string, room: string): Promise<void>
  listMembers(): Promise<Profile[]>
  removeMember(id: string): Promise<void>
  getSettings(): Promise<Settings>
  /** Admins only. */
  updateSettings(s: SettingsUpdate): Promise<void>

  // ── Discord reminders (admins only) ──
  discordConnected(): Promise<boolean>
  /** An empty link disconnects. The link can't be read back. */
  setDiscordWebhook(url: string): Promise<void>
  testDiscord(): Promise<void>
  postToDiscord(text: string): Promise<void>

  // ── Schedule ──
  listSignups(fromKey: string, toKey: string): Promise<Signup[]>
  claimWeek(weekStart: string): Promise<void>
  setDone(weekStart: string, done: boolean): Promise<void>
  deleteSignup(weekStart: string): Promise<void>

  // ── Cleaning guide ──
  listSections(): Promise<Section[]>
  addSection(s: NewSection): Promise<void>
  deleteSection(id: string): Promise<void>

  // ── Payments ──
  listPayments(): Promise<Payment[]>
  reportPayment(amount: number, note: string): Promise<void>
  /** Collector or admin only. */
  setPaymentStatus(id: string, status: PaymentStatus): Promise<void>
  deletePayment(id: string): Promise<void>

  /** Calls `onChange` whenever anyone changes shared data. Returns an unsubscribe fn. */
  subscribe(onChange: () => void): () => void
}
