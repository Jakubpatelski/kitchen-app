// ─── Edit these to match your kitchen ────────────────────────────────────────
// The name and subtitle can also be set in .env.local, which is not committed.

/** Big title on the login screen and in the sidebar. */
export const KITCHEN_NAME: string = import.meta.env.VITE_KITCHEN_NAME || 'Our Kitchen'
/** Small line under the title on the login screen. */
export const KITCHEN_SUBTITLE: string = import.meta.env.VITE_KITCHEN_SUBTITLE || 'Shared dorm kitchen'

/** How many weeks one schedule period lasts before it "refreshes". */
export const PERIOD_WEEKS = 12

/**
 * A Monday that starts the first period (YYYY-MM-DD).
 * Every period after that starts exactly PERIOD_WEEKS weeks later.
 * 2026-12-07 is Monday of week 50, 2026.
 */
export const PERIOD_ANCHOR = '2026-12-07'

// ─── Demo mode only (when Supabase isn't connected) ─────────────────────────
// With Supabase, rooms, the invite code and payment settings live in the database.

export const DEMO_ROOMS: string[] = Array.from({ length: 11 }, (_, i) => `Room ${i + 1}`)
export const DEMO_INVITE_CODE = 'demo'
