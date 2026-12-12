import { useEffect, useState } from 'react'
import { api, errorMessage, type Profile, type Settings } from '../lib/data'
import { Avatar, ErrorBanner, Icon, PageHeader, useLive } from './ui'

export default function Admin({ me }: { me: Profile }) {
  const { data, error, setError, reload } = useLive(
    () => Promise.all([api.listMembers(), api.getSettings()]),
    [],
  )
  const [search, setSearch] = useState('')
  const [confirming, setConfirming] = useState<Profile | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  const members = data?.[0] ?? []
  const settings = data?.[1]
  const q = search.trim().toLowerCase()
  const shown = members.filter((m) => !q || `${m.name} ${m.room} ${m.email}`.toLowerCase().includes(q))

  async function remove(m: Profile) {
    setConfirming(null)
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
    <div className="page">
      <PageHeader title="Admin" subtitle="Manage the accounts in this kitchen. Only admins see this page.">
        <div className="field search-field">
          <label htmlFor="search">Search accounts</label>
          <input
            id="search"
            type="search"
            placeholder="Name, room or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </PageHeader>

      <ErrorBanner error={error} onClose={() => setError(null)} />

      {confirming && (
        <div className="confirm-bar" role="alertdialog" aria-labelledby="confirm-title">
          <div className="confirm-text">
            <Icon.Alert />
            <div>
              <strong id="confirm-title">Remove {confirming.name} from the kitchen?</strong>
              <span>
                They lose access right away and {confirming.room}’s upcoming weeks go back to open. Their past payments stay
                in the history.
              </span>
            </div>
          </div>
          <div className="confirm-actions">
            <button className="btn btn-outline-grey btn-md" onClick={() => setConfirming(null)}>
              Cancel
            </button>
            <button className="btn btn-danger btn-md" onClick={() => remove(confirming)}>
              Remove account
            </button>
          </div>
        </div>
      )}

      <section className="card card-flush">
        <div className="card-head">
          <h2>Accounts</h2>
          <span className="muted">
            {members.length} {members.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: '30%' }}>Name</th>
                <th style={{ width: '12%' }}>Room</th>
                <th style={{ width: '28%' }}>Email</th>
                <th style={{ width: '14%' }}>Role</th>
                <th style={{ width: '16%' }} />
              </tr>
            </thead>
            <tbody>
              {shown.map((m) => {
                const isMe = m.id === me.id
                const pendingRemove = confirming?.id === m.id || removing === m.id
                return (
                  <tr key={m.id} className={pendingRemove ? 'row-danger' : ''}>
                    <th scope="row">
                      <div className="cell-person">
                        <Avatar name={m.name} id={m.id} size={32} />
                        {m.name}
                        {isMe && <span className="you">(you)</span>}
                      </div>
                    </th>
                    <td>{m.room}</td>
                    <td className="muted">{m.email || '—'}</td>
                    <td className="cell-pills">
                      <span className={`pill ${m.is_admin ? 'pill-green' : 'pill-grey'}`}>{m.is_admin ? 'Admin' : 'Member'}</span>
                      {settings?.collector_id === m.id && <span className="pill pill-yellow">Collector</span>}
                    </td>
                    <td className="cell-right">
                      {isMe ? (
                        <span className="muted small">Can’t remove yourself</span>
                      ) : removing === m.id ? (
                        <span className="danger-text">Removing…</span>
                      ) : m.is_admin ? (
                        <span className="muted small">Admin</span>
                      ) : (
                        <button className="btn btn-outline-danger btn-sm" onClick={() => setConfirming(m)}>
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No accounts match “{search}”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p className="muted small">
        Removing someone frees their room and any upcoming weeks they had taken. They can join again with the kitchen
        code, so change the code if they shouldn’t.
      </p>

      {settings && <SettingsForm settings={settings} members={members} onSaved={reload} onError={setError} />}
      <DiscordForm />
    </div>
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
    <section className="card stack">
      <div className="card-title-row">
        <h2>Payments & access</h2>
      </div>
      <form
        className="settings-grid"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await api.updateSettings({
              collector_id: collector || null,
              mobilepay_number: number,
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
                {m.name} · {m.room}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="mp">Their MobilePay number</label>
          <input
            id="mp"
            inputMode="tel"
            placeholder="12 34 56 78"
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
            className="code-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
          />
        </div>
        <div className="settings-actions">
          <button className="btn btn-primary btn-md">{saved ? 'Saved ✓' : 'Save settings'}</button>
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
    <section className="card stack" id="discord-section">
      <div className="card-title-row">
        <h2>Discord reminders</h2>
        {connected !== null && (
          <span className={`pill ${connected ? 'pill-green' : 'pill-grey'}`}>{connected ? 'Connected' : 'Not connected'}</span>
        )}
      </div>
      <p className="muted small">
        Posts who has the kitchen every Monday at 9:00, and a reminder on Sunday at 17:00 if it isn’t marked as done.
      </p>

      <ErrorBanner error={error} onClose={() => setError(null)} />
      {info && (
        <div className="banner banner-success" role="status">
          {info}
        </div>
      )}

      {connected ? (
        <div className="confirm-actions">
          <button
            className="btn btn-primary btn-md"
            disabled={busy}
            onClick={() => act(api.testDiscord, 'Test sent. It should show up in your Discord channel in a few seconds.')}
          >
            Send test message
          </button>
          <button
            className="btn btn-outline-danger btn-md"
            disabled={busy}
            onClick={() => act(save(''), 'Discord is disconnected.')}
          >
            Disconnect
          </button>
        </div>
      ) : (
        <form
          className="settings-grid"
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
          <div className="settings-actions">
            <button className="btn btn-primary btn-md" disabled={busy}>
              Connect
            </button>
          </div>
        </form>
      )}
      {connected === false && (
        <p className="muted small">
          In Discord: channel settings → Integrations → Webhooks → New Webhook → Copy Webhook URL. Keep the link private:
          anyone who has it can post in the channel.
        </p>
      )}
    </section>
  )
}
