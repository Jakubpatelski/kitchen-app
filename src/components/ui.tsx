import { useCallback, useEffect, useRef, useState } from 'react'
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
  Add: () => (
    <svg width="18" height="18" viewBox="0 0 20 20" {...stroke} strokeWidth={2.6}>
      <path d="M10 3v14M3 10h14" />
    </svg>
  ),
  Discord: () => (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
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
