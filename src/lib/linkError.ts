// Supabase sends people back with #error=… when an email link has expired or was already used.
// Read once at startup, before anything clears the address.
const params = new URLSearchParams(window.location.hash.slice(1))

export const linkError: string | null = !params.has('error')
  ? null
  : params.get('error_code') === 'otp_expired'
    ? 'That email link has expired or was already used. Log in, or choose “Forgot password?” to get a new one.'
    : 'That email link didn’t work. Log in, or choose “Forgot password?” to get a new one.'

/** Removes the error from the address, so a refresh doesn't show it again. */
export function clearLinkError() {
  if (linkError && window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
}
