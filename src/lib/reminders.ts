import { db } from './data'
import { check } from './supabaseApi'

const KEY = import.meta.env.VITE_PUSH_PUBLIC_KEY as string | undefined

/**
 * hidden: not set up yet. install: iPhone, not on the home screen.
 * blocked: notifications are turned off for this app in the phone or browser.
 */
export type ReminderState = 'hidden' | 'install' | 'unsupported' | 'blocked' | 'off' | 'on'

// iPads say they are Macs
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** The app's service worker. It can take a moment on the first visit. */
const worker = () =>
  Promise.race([navigator.serviceWorker.ready, new Promise<undefined>((done) => setTimeout(done, 8000))])

export async function reminderState(): Promise<ReminderState> {
  if (!KEY) return 'hidden'
  // Also fails when reminders.sql hasn't been run yet
  const ready = await db.rpc('push_ready')
  if (ready.error || !ready.data) return 'hidden'

  if (isApple() && !isInstalled()) return 'install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const sub = await (await worker())?.pushManager.getSubscription()
  if (!sub || Notification.permission !== 'granted') return 'off'
  // On only if this device is saved for the person who is logged in now
  const rows = check(await db.from('push_subscriptions').select('endpoint').eq('endpoint', sub.endpoint))
  return rows?.length ? 'on' : 'off'
}

function keyBytes(key: string) {
  const text = atob(key.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(text, (c) => c.charCodeAt(0))
}

/** Call this straight from a tap: phones only ask for permission then. */
export async function turnOn(): Promise<ReminderState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const reg = await worker()
  if (!reg) throw new Error('The app isn’t ready yet. Reload the page and try again.')

  // Always start fresh: an old subscription may belong to an old key
  await (await reg.pushManager.getSubscription())?.unsubscribe()
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY!) })
  const { endpoint, keys } = sub.toJSON()
  try {
    check(await db.rpc('push_subscribe', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth }))
  } catch (e) {
    await sub.unsubscribe()
    throw e
  }
  return 'on'
}

export async function turnOff(): Promise<ReminderState> {
  const sub = await (await worker())?.pushManager.getSubscription()
  if (sub) {
    check(await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint))
    await sub.unsubscribe()
  }
  return 'off'
}
