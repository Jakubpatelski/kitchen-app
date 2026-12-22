import { useCallback, useEffect, useState } from 'react'
import Admin from './components/Admin'
import AuthScreen from './components/AuthScreen'
import Guides from './components/Guides'
import JoinScreen from './components/JoinScreen'
import Kitchen from './components/Kitchen'
import Layout, { type Page } from './components/Layout'
import Payments from './components/Payments'
import Schedule from './components/Schedule'
import SetPasswordScreen from './components/SetPasswordScreen'
import { useLive } from './components/ui'
import { api, errorMessage, type Profile, type Session } from './lib/data'
import { forgetInvite } from './lib/invite'

export default function App() {
  // undefined = still loading, null = none
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [rooms, setRooms] = useState<string[]>([])
  const [recovering, setRecovering] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [page, setPage] = useState<Page>('schedule')

  useEffect(() => {
    api.getSession().then(setSession)
    return api.onAuthChange((s, event) => {
      setSession(s)
      if (event === 'password-recovery') setRecovering(true)
      if (event === 'signed-out') setPage('schedule')
    })
  }, [])

  const loadProfile = useCallback(() => {
    setLoadError(null)
    Promise.all([api.getMyProfile(), api.listRooms()]).then(
      ([p, r]) => {
        setProfile(p)
        if (p) forgetInvite()
        setRooms(r)
      },
      (e) => setLoadError(errorMessage(e)),
    )
  }, [])

  const userId = session?.userId
  useEffect(() => {
    setProfile(undefined)
    if (userId) loadProfile()
  }, [userId, loadProfile])

  // An admin may remove us, or we change room on another device
  useEffect(() => (userId ? api.subscribe(loadProfile) : undefined), [userId, loadProfile])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])

  if (recovering && session) return <SetPasswordScreen onDone={() => setRecovering(false)} />
  if (session === undefined) return <div className="loading">Loading…</div>
  if (session === null) return <AuthScreen />
  if (loadError)
    return (
      <div className="loading">
        <div className="banner banner-error">{loadError}</div>
        <button className="btn btn-primary" onClick={loadProfile}>
          Try again
        </button>
      </div>
    )
  if (profile === undefined) return <div className="loading">Loading…</div>
  if (profile === null) return <JoinScreen rooms={rooms} email={session.email} onJoined={loadProfile} />

  return <Main me={profile} rooms={rooms} email={session.email} page={page} setPage={setPage} onProfileChanged={loadProfile} />
}

function Main({
  me,
  rooms,
  email,
  page,
  setPage,
  onProfileChanged,
}: {
  me: Profile
  rooms: string[]
  email: string
  page: Page
  setPage(p: Page): void
  onProfileChanged(): void
}) {
  // Badge in the menu: payments waiting for this person (collector/admin) to confirm
  const { data: review } = useLive(async () => {
    const s = await api.getSettings()
    if (!(me.is_admin || s.collector_id === me.id)) return 0
    return (await api.listPayments()).filter((p) => p.status === 'pending').length
  }, [me.id, me.is_admin])

  const openDiscord = () => {
    setPage('admin')
    // Wait for the Admin page to load its content above the Discord section
    setTimeout(() => {
      document.getElementById('discord-section')?.scrollIntoView({ block: 'center' })
      document.getElementById('discord')?.focus({ preventScroll: true })
    }, 600)
  }

  const current = page === 'admin' && !me.is_admin ? 'schedule' : page

  return (
    <Layout me={me} page={current} onNavigate={setPage} pendingToReview={review ?? 0}>
      {current === 'schedule' && <Schedule me={me} rooms={rooms} onOpenGuide={() => setPage('guide')} onOpenDiscord={openDiscord} />}
      {current === 'guide' && <Guides me={me} />}
      {current === 'payments' && <Payments me={me} />}
      {current === 'kitchen' && <Kitchen me={me} email={email} rooms={rooms} onProfileChanged={onProfileChanged} />}
      {current === 'admin' && <Admin me={me} />}
    </Layout>
  )
}
