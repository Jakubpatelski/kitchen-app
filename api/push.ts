// Runs on Vercel. The database (supabase/reminders.sql) posts messages here and
// this signs them and hands them to the phones' push services.
import { createHash, timingSafeEqual } from 'node:crypto'
import { sendNotification } from 'web-push'

interface Message {
  endpoint: string
  p256dh: string
  auth: string
  title: string
  body: string
}

const MAX_MESSAGES = 200
// Same list as push_subscribe() in reminders.sql
const PUSH_HOST = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/

const hash = (s: string) => createHash('sha256').update(s).digest()

function allowed(endpoint: string) {
  try {
    const url = new URL(endpoint)
    return url.protocol === 'https:' && url.port === '' && !url.username && !url.password && PUSH_HOST.test(url.hostname)
  } catch {
    return false
  }
}

const isMessage = (m: unknown): m is Message =>
  typeof m === 'object' && m !== null && ['endpoint', 'p256dh', 'auth', 'title', 'body'].every((k) => typeof (m as Record<string, unknown>)[k] === 'string')

export async function POST(request: Request): Promise<Response> {
  const { PUSH_SECRET, PUSH_PRIVATE_KEY, VITE_PUSH_PUBLIC_KEY, PUSH_SUBJECT, VERCEL_PROJECT_PRODUCTION_URL } = process.env
  if (!PUSH_SECRET || !PUSH_PRIVATE_KEY || !VITE_PUSH_PUBLIC_KEY) return Response.json({ error: 'Not set up' }, { status: 503 })
  if (!timingSafeEqual(hash(request.headers.get('x-push-secret') ?? ''), hash(PUSH_SECRET))) {
    return Response.json({ error: 'Wrong secret' }, { status: 401 })
  }

  let messages: unknown
  try {
    messages = ((await request.json()) as { messages?: unknown } | null)?.messages
  } catch {
    // handled below
  }
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGES) return Response.json({ error: 'Bad request' }, { status: 400 })

  const vapidDetails = {
    // Push services want a contact address. The app's own address is enough.
    subject: PUSH_SUBJECT || `https://${VERCEL_PROJECT_PRODUCTION_URL || 'localhost'}`,
    publicKey: VITE_PUSH_PUBLIC_KEY,
    privateKey: PUSH_PRIVATE_KEY,
  }
  const gone: string[] = []
  let sent = 0
  let failed = 0
  await Promise.all(
    messages.map(async (m: unknown) => {
      if (!isMessage(m) || !allowed(m.endpoint)) {
        failed++
        return
      }
      try {
        await sendNotification(
          { endpoint: m.endpoint, keys: { p256dh: m.p256dh, auth: m.auth } },
          JSON.stringify({ title: m.title, body: m.body }),
          { vapidDetails, TTL: 12 * 60 * 60, timeout: 10_000 },
        )
        sent++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // Only these two mean the device is gone for good
        if (status === 404 || status === 410) gone.push(m.endpoint)
        else {
          failed++
          console.error('Push failed', status ?? (e as Error).message)
        }
      }
    }),
  )
  return Response.json({ sent, failed, gone })
}
