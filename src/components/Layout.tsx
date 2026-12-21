import type { CSSProperties, ReactNode } from 'react'
import { KITCHEN_NAME } from '../config'
import { api, type Profile } from '../lib/data'

export type Page = 'schedule' | 'guide' | 'payments' | 'kitchen' | 'admin'

interface Props {
  me: Profile
  page: Page
  onNavigate(p: Page): void
  /** Number of payments waiting for this person to confirm. */
  pendingToReview: number
  children: ReactNode
}

/** Each page renders a <Panel> followed by its content. The menu comes last, so it sits at the bottom on phones. */
export default function Layout({ me, page, onNavigate, pendingToReview, children }: Props) {
  const items: { id: Page; label: string; badge?: number }[] = [
    { id: 'schedule', label: 'Schedule' },
    { id: 'guide', label: 'Guide' },
    { id: 'payments', label: 'Payments', badge: pendingToReview },
    { id: 'kitchen', label: 'Kitchen' },
  ]
  if (me.is_admin) items.push({ id: 'admin', label: 'Admin' })

  return (
    <div className="app">
      <div className="frame">
        <main className="contents">{children}</main>
        <nav className="nav" aria-label="Main">
          <ul>
            {items.map((it) => (
              <li key={it.id}>
                <button aria-current={page === it.id ? 'page' : undefined} onClick={() => onNavigate(it.id)}>
                  {it.label}
                  {!!it.badge && (
                    <span className="n">
                      {it.badge}
                      <span className="vh"> waiting</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}

/** Longer lines that are known to fit at full size. */
const FITS = ['it’s your', 'has this', 'all done']

/** The big shape with the page's headline. */
export function Panel({ lines, className = '', children }: { lines: string[]; className?: string; children?: ReactNode }) {
  return (
    <div className={`now ${className}`}>
      <div className="top">
        <span className="home">{KITCHEN_NAME}</span>
        {api.mode === 'demo' && <span className="demo">Demo</span>}
      </div>
      <h1>
        {lines.map((l, i) => (
          // Long names get smaller so they stay on one line
          <span key={i} style={l.length > 7 && !FITS.includes(l) ? { fontSize: `${(6.5 / l.length).toFixed(2)}em` } : undefined}>
            {l}{' '}
          </span>
        ))}
      </h1>
      {children}
    </div>
  )
}

/** For the big type, where only the first name fits. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0]

/** Lets the CSS shrink long names to fit their box. */
export const len = (text: string) => ({ '--len': Math.max(5, text.length) }) as CSSProperties

/** Rooms can be stored as "Room 4" or as "6411". */
export const roomNumber = (room: string) => room.replace(/^room\s+/i, '')
export const roomName = (room: string) => (/^\d/.test(room) ? `Room ${room}` : room)
