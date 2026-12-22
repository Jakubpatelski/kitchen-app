import type { ReactNode } from 'react'
import { api, type Profile } from '../lib/data'
import { ask } from './ConfirmDialog'
import { MenuContext } from './Poster'

export type Page = 'schedule' | 'guide' | 'payments' | 'kitchen' | 'admin'

interface Props {
  me: Profile
  page: Page
  onNavigate(p: Page): void
  /** Number of payments waiting for this person to confirm. */
  pendingToReview: number
  children: ReactNode
}

/** Each page starts with a <Poster>, which shows the menu at its top. */
export default function Layout({ me, page, onNavigate, pendingToReview, children }: Props) {
  const items: { id: Page; label: string; badge?: number }[] = [
    { id: 'schedule', label: 'Schedule' },
    { id: 'guide', label: 'Guide' },
    { id: 'payments', label: 'Payments', badge: pendingToReview },
    { id: 'kitchen', label: 'Kitchen' },
  ]
  if (me.is_admin) items.push({ id: 'admin', label: 'Admin' })

  const menu = (
    <>
      <nav aria-label="Main">
        {items.map((it) => (
          <button key={it.id} aria-current={page === it.id ? 'page' : undefined} onClick={() => onNavigate(it.id)}>
            {it.label}
            {!!it.badge && (
              <span className="count">
                {it.badge}
                <span className="vh"> waiting</span>
              </span>
            )}
          </button>
        ))}
      </nav>
      <button className="logout" onClick={logOut}>
        Log out
      </button>
    </>
  )

  return (
    <MenuContext value={menu}>
      <main className="app">{children}</main>
    </MenuContext>
  )
}

async function logOut() {
  const ok = await ask({
    title: 'Log out?',
    text: 'Are you sure you want to log out?',
    confirmLabel: 'Log out',
    danger: true,
  })
  if (ok) await api.signOut()
}

/** For the big type, where only the first name fits. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0]

/** The big type is all lowercase. */
export const bigName = (name: string) => firstName(name).toLocaleLowerCase('da')

/** Rooms can be stored as "Room 4" or as "6411". */
export const roomNumber = (room: string) => room.replace(/^room\s+/i, '')
export const roomName = (room: string) => (/^\d/.test(room) ? `Room ${room}` : room)
