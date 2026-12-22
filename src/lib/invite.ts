// An invite link is <address>/#join=<kitchen code>. The part after # is never sent to
// a server. The code is remembered until you've joined, because you may have to
// confirm your email in between.
const KEY = 'kitchen:invite'

const fromLink = new URLSearchParams(window.location.hash.slice(1)).get('join')?.trim().slice(0, 100) ?? ''

if (fromLink) {
  try {
    localStorage.setItem(KEY, fromLink)
  } catch {
    // Private mode: it still works until the page is closed
  }
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

/** True if the app was just opened from an invite link. */
export const openedInvite = fromLink !== ''

export function inviteCode(): string {
  try {
    return localStorage.getItem(KEY) ?? fromLink
  } catch {
    return fromLink
  }
}

export function forgetInvite() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was saved
  }
}

export const inviteLink = (code: string) => `${window.location.origin}/#join=${encodeURIComponent(code)}`
