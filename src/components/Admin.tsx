import { useEffect, useState } from 'react'
import { api, errorMessage, type Profile, type Settings } from '../lib/data'
import { ask } from './ConfirmDialog'
import { colorsAt } from '../lib/posters'
import { roomName } from './Layout'
import { Poster } from './Poster'
import { ErrorBanner, useLive } from './ui'

export default function Admin({ me }: { me: Profile }) {
  const { data, error, setError, reload } = useLive(
    () => Promise.all([api.listMembers(), api.getSettings()]),
    [],
  )
  const [search, setSearch] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)

  const members = data?.[0] ?? []
  const settings = data?.[1]
  const q = search.trim().toLowerCase()
  const shown = members.filter((m) => !q || `${m.name} ${m.room} ${m.email}`.toLowerCase().includes(q))

  async function remove(m: Profile) {
    const ok = await ask({
      title: `Remove ${m.name} from the kitchen?`,
      text: `They lose access right away and the upcoming weeks of ${roomName(m.room)} go back to open. Past payments stay in the history.`,
      confirmLabel: 'Remove account',
      danger: true,
    })
    if (!ok) return
    setRemoving(m.id)
    try {
      await api.removeMember(m.id)
      reload()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setRemoving(null)
    }
  }

  return (
    <>
      <Poster object="whisk" colors={colorsAt(7)} word="admin" className="short">
        <div>
          <h2>
            {members.length} {members.length === 1 ? 'account' : 'accounts'}
          </h2>
          <p>Only admins see this page.</p>
        </div>
        <div className="field">
          <label htmlFor="search">Search accounts</label>
          <input id="search" type="search" placeholder="Name, room or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </Poster>

      <div className="body">
        <ErrorBanner error={error} onClose={() => setError(null)} />

        <section>
          <div className="hd">
            <h2>Accounts</h2>
            <span>Removed people can join again with the kitchen code, so change it if they shouldn’t</span>
          </div>
          <ul className="rows">
            {shown.map((m) => (
              <li key={m.id}>
                <div className="who">
                  <b>{m.name}</b>
                  <span>
                    {m.room}
                    {m.email && `, ${m.email}`}
                  </span>
                </div>
                <div className="acts">
                  {settings?.collector_id === m.id && <span className="tag">Collects money</span>}
                  {m.is_admin && <span className="tag">Admin</span>}
                  {m.id === me.id ? (
                    <span className="hint">You</span>
                  ) : removing === m.id ? (
                    <span className="hint">Removing…</span>
                  ) : (
                    !m.is_admin && (
                      <button className="act bad calm" onClick={() => remove(m)} aria-label={`Remove ${m.name}`}>
                        Remove
                      </button>
                    )
                  )}
                </div>
              </li>
            ))}
            {data && shown.length === 0 && <li>No accounts match “{search}”.</li>}
          </ul>
        </section>

        {settings && <SettingsForm settings={settings} members={members} onSaved={reload} onError={setError} />}
        <DiscordForm />
      </div>
    </>
  )
}

function SettingsForm({
  settings,
  members,
  onSaved,
  onError,
}: {
  settings: Settings
  members: Profile[]
  onSaved(): void
  onError(e: string): void
}) {
  const [collector, setCollector] = useState(settings.collector_id ?? '')
  const [number, setNumber] = useState(settings.mobilepay_number)
  const [amount, setAmount] = useState(String(settings.default_amount))
  const [code, setCode] = useState(settings.invite_code ?? '')
  const [saved, setSaved] = useState(false)

  // If someone else changes the settings, show the new values
  useEffect(() => {
    setCollector(settings.collector_id ?? '')
    setNumber(settings.mobilepay_number)
    setAmount(String(settings.default_amount))
    setCode(settings.invite_code ?? '')
  }, [settings])

  return (
    <section>
      <div className="hd">
        <h2>Payments and access</h2>
      </div>
      <form
        className="fm two"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await api.updateSettings({
              collector_id: collector || null,
              mobilepay_number: number.trim().toUpperCase(),
              default_amount: Math.max(1, parseInt(amount, 10) || 1),
              invite_code: code,
            })
            setSaved(true)
            setTimeout(() => setSaved(false), 2000)
            onSaved()
          } catch (err) {
            onError(errorMessage(err))
          }
        }}
      >
        <div className="field">
          <label htmlFor="collector">Who collects the money</label>
          <select id="collector" value={collector} onChange={(e) => setCollector(e.target.value)}>
            <option value="">Nobody yet</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}, {m.room}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="mp">MobilePay or box number</label>
          <input
            id="mp"
            placeholder="12 34 56 78 or 1234AB"
            autoCapitalize="characters"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="amt">Usual amount (kr)</label>
          <input id="amt" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="code">Kitchen code</label>
          <input
            id="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
          />
        </div>
        <div className="acts">
          <button className="act pri">{saved ? 'Saved' : 'Save settings'}</button>
        </div>
      </form>
    </section>
  )
}

function DiscordForm() {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.discordConnected().then(setConnected, (e) => setError(errorMessage(e)))
  }, [])

  async function act(action: () => Promise<void>, message: string) {
    setBusy(true)
    setInfo(null)
    setError(null)
    try {
      await action()
      setInfo(message)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const save = (link: string) => async () => {
    await api.setDiscordWebhook(link)
    setUrl('')
    setConnected(link !== '')
  }

  return (
    <section id="discord-section">
      <div className="hd">
        <h2>Discord reminders</h2>
        {connected !== null && (
          <span className={`tag ${connected ? '' : 'wait'}`}>{connected ? 'Connected' : 'Not connected'}</span>
        )}
      </div>
      <p style={{ maxWidth: '60ch', marginBottom: 16 }}>
        Posts who has the kitchen every Monday at 9:00, and a reminder on Sunday at 17:00 if it isn’t marked as done.
      </p>

      <ErrorBanner error={error} onClose={() => setError(null)} />
      {info && (
        <div className="banner banner-success" role="status" style={{ marginBottom: 16 }}>
          {info}
        </div>
      )}

      {connected ? (
        <div className="acts">
          <button
            className="act pri"
            disabled={busy}
            onClick={() => act(api.testDiscord, 'Test sent. It should show up in your Discord channel in a few seconds.')}
          >
            Send test message
          </button>
          <button
            className="act bad"
            disabled={busy}
            onClick={() => act(save(''), 'Discord is disconnected.')}
          >
            Disconnect
          </button>
        </div>
      ) : (
        <form
          className="fm two"
          onSubmit={(e) => {
            e.preventDefault()
            act(save(url.trim()), 'Connected. Send a test message to check it.')
          }}
        >
          <div className="field">
            <label htmlFor="discord">Webhook link</label>
            <input
              id="discord"
              type="password"
              autoComplete="off"
              placeholder="https://discord.com/api/webhooks/…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
          </div>
          <div className="acts">
            <button className="act pri" disabled={busy}>
              Connect
            </button>
          </div>
        </form>
      )}
      {connected === false && (
        <p className="hint" style={{ maxWidth: '70ch', marginTop: 14 }}>
          In Discord: channel settings → Integrations → Webhooks → New Webhook → Copy Webhook URL. Keep the link private:
          anyone who has it can post in the channel.
        </p>
      )}
    </section>
  )
}
