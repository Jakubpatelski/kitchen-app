import type { ReactNode } from 'react'
import { KITCHEN_NAME } from '../config'
import { api, type Profile } from '../lib/data'
import { Avatar, Icon, Logo } from './ui'

export type Page = 'schedule' | 'guide' | 'payments' | 'kitchen' | 'admin'

interface Props {
  me: Profile
  page: Page
  onNavigate(p: Page): void
  /** Number of payments waiting for this person to confirm. */
  pendingToReview: number
  children: ReactNode
}

export default function Layout({ me, page, onNavigate, pendingToReview, children }: Props) {
  const items: { id: Page; label: string; short: string; icon: ReactNode; badge?: number }[] = [
    { id: 'schedule', label: 'Schedule', short: 'Schedule', icon: <Icon.Calendar /> },
    { id: 'guide', label: 'Cleaning guide', short: 'Guide', icon: <Icon.Book /> },
    { id: 'payments', label: 'Payments', short: 'Payments', icon: <Icon.Wallet />, badge: pendingToReview },
    { id: 'kitchen', label: 'Kitchen', short: 'Kitchen', icon: <Icon.Home /> },
  ]
  if (me.is_admin) items.push({ id: 'admin', label: 'Admin', short: 'Admin', icon: <Icon.Shield /> })

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">
          <Logo />
          <span>{KITCHEN_NAME}</span>
        </div>
        <div className="nav-list">
          {items.map((it) => (
            <button
              key={it.id}
              className={`nav-item ${page === it.id ? 'active' : ''}`}
              aria-current={page === it.id ? 'page' : undefined}
              onClick={() => onNavigate(it.id)}
            >
              {it.icon}
              <span>{it.label}</span>
              {!!it.badge && <span className="nav-badge">{it.badge}</span>}
            </button>
          ))}
        </div>
        <div className="sidebar-foot">
          {api.mode === 'demo' && <span className="pill pill-yellow">Demo mode</span>}
          <button className="me-chip" onClick={() => onNavigate('kitchen')}>
            <Avatar name={me.name} id={me.id} />
            <span className="me-chip-text">
              <strong>{me.name}</strong>
              <span>
                {me.room}
                {me.is_admin ? ' · Admin' : ''}
              </span>
            </span>
          </button>
        </div>
      </nav>

      <header className="mobile-top">
        <div className="brand">
          <Logo size={32} />
          <span>{KITCHEN_NAME}</span>
        </div>
        <div className="mobile-top-right">
          {api.mode === 'demo' && <span className="pill pill-yellow">Demo</span>}
          <button className="avatar-btn" onClick={() => onNavigate('kitchen')} aria-label="Your profile">
            <Avatar name={me.name} id={me.id} size={34} />
          </button>
        </div>
      </header>

      <main className="content">{children}</main>

      <nav className="tabbar" aria-label="Main">
        {items.map((it) => (
          <button
            key={it.id}
            className={page === it.id ? 'active' : ''}
            aria-current={page === it.id ? 'page' : undefined}
            onClick={() => onNavigate(it.id)}
          >
            <span className="tab-icon">
              {it.icon}
              {!!it.badge && <span className="tab-badge">{it.badge}</span>}
            </span>
            {it.short}
          </button>
        ))}
      </nav>
    </div>
  )
}
