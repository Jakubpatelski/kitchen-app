import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, errorMessage } from '../lib/data'

// ─── Live data: loads, and reloads whenever anyone changes something ─────────

export function useLive<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const loadRef = useRef(load)
  loadRef.current = load

  const reload = useCallback(() => {
    loadRef.current().then(
      (d) => {
        setData(d)
        setError(null)
      },
      (e) => setError(errorMessage(e)),
    )
  }, [])

  useEffect(() => {
    reload()
    return api.subscribe(reload)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, error, setError, reload }
}

/** Runs an action, then reloads; shows the error if it fails. */
export function useAction(reload: () => void, setError: (e: string | null) => void) {
  return (p: Promise<unknown>) =>
    p.then(
      () => reload(),
      (e) => setError(errorMessage(e)),
    )
}

// ─── Avatar ──────────────────────────────────────────────────────────────────

const AVATAR_COLORS: [string, string][] = [
  ['#F5C84C', '#3D2E00'],
  ['#DCE6F7', '#1E3A6E'],
  ['#F6DDE8', '#6E1E44'],
  ['#DDF0E4', '#164F37'],
  ['#EDE3F7', '#4A2A6E'],
  ['#FBE3D1', '#7A3A10'],
]

export function Avatar({ name, id, size = 36 }: { name: string; id?: string | null; size?: number }) {
  const key = id ?? name
  let h = 0
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const [bg, fg] = AVATAR_COLORS[h % AVATAR_COLORS.length]
  return (
    <span className="avatar" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

// ─── Small pieces ────────────────────────────────────────────────────────────

export function ErrorBanner({ error, onClose }: { error: string | null; onClose(): void }) {
  if (!error) return null
  return (
    <div className="banner banner-error" role="alert">
      <Icon.Alert />
      <span>{error}</span>
      <button className="banner-close" onClick={onClose} aria-label="Dismiss">
        ×
      </button>
    </div>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </header>
  )
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <div className="logo" style={{ width: size, height: size, borderRadius: size * 0.3 }}>
      <svg width={size * 0.66} height={size * 0.66} viewBox="0 0 40 40" aria-hidden="true">
        <rect x="5" y="13" width="30" height="18" rx="5" fill="#F5C84C" />
        <rect x="5" y="13" width="30" height="6" rx="3" fill="#9FD4B6" />
        <circle cx="30" cy="8" r="3" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
      </svg>
    </div>
  )
}

export const kr = (n: number) => `${n.toLocaleString('da-DK')} kr`

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// ─── Icons (from the design) ─────────────────────────────────────────────────

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export const Icon = {
  Calendar: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  ),
  Book: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
      <path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5c-.8 0-1.5-.7-1.5-1.5z" />
      <path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z" />
    </svg>
  ),
  Home: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
      <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
    </svg>
  ),
  Shield: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
      <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  ),
  Wallet: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
      <rect x="3.5" y="6" width="17" height="13" rx="3" />
      <path d="M3.5 10h17M15.5 14.5h1.5" />
    </svg>
  ),
  ChevronLeft: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...stroke} strokeWidth={2}>
      <path d="m15 6-6 6 6 6" />
    </svg>
  ),
  ChevronRight: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...stroke} strokeWidth={2}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  ),
  Check: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...stroke} strokeWidth={2.2}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  ),
  Plus: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...stroke}>
      <path d="M8 12h8M12 8v8" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  ),
  Copy: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...stroke}>
      <rect x="8" y="8" width="12" height="12" rx="2.5" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </svg>
  ),
  Alert: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...stroke} style={{ flexShrink: 0 }}>
      <path d="M12 4 21 19H3z" />
      <path d="M12 10v4M12 16.8v.1" />
    </svg>
  ),
  Info: () => (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 9v5M10 6.2v.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  Camera: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <circle cx="12" cy="12.5" r="3.5" />
    </svg>
  ),
}
