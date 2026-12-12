import { format, parseISO } from 'date-fns'
import { useState } from 'react'
import { api, type Payment, type PaymentStatus, type Profile } from '../lib/data'
import { Avatar, copyText, ErrorBanner, Icon, kr, PageHeader, useAction, useLive } from './ui'

const STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Waiting',
  confirmed: 'Paid',
  rejected: 'Not received',
}

export default function Payments({ me }: { me: Profile }) {
  const { data, error, setError, reload } = useLive(
    () => Promise.all([api.getSettings(), api.listPayments(), api.listMembers()]),
    [],
  )
  const run = useAction(reload, setError)
  const [copied, setCopied] = useState(false)

  if (!data) {
    return (
      <div className="page">
        <PageHeader title="Payments" />
        <ErrorBanner error={error} onClose={() => setError(null)} />
      </div>
    )
  }

  const [settings, payments, members] = data
  const isCollector = settings.collector_id === me.id
  const canReview = isCollector || me.is_admin
  const mine = payments.filter((p) => p.user_id === me.id)
  const toReview = payments.filter((p) => p.status === 'pending')

  const monthKey = format(new Date(), 'yyyy-MM')
  const monthName = format(new Date(), 'MMMM yyyy')
  const thisMonth = payments.filter((p) => p.created_at.slice(0, 7) === monthKey && p.status !== 'rejected')
  const confirmedThisMonth = thisMonth.filter((p) => p.status === 'confirmed').reduce((s, p) => s + p.amount, 0)
  const confirmedAllTime = payments.filter((p) => p.status === 'confirmed').reduce((s, p) => s + p.amount, 0)

  return (
    <div className="page">
      <PageHeader title="Payments" subtitle="Shared kitchen money. Pay with MobilePay, then tap “I’ve paid” here." />
      <ErrorBanner error={error} onClose={() => setError(null)} />

      <div className="two-col">
        <div className="col-main">
          {/* ── Who to pay ── */}
          <section className="hero" aria-label="Pay to">
            {settings.mobilepay_number ? (
              <>
                <div className="hero-text">
                  <span className="hero-eyebrow">Pay with MobilePay to {settings.collector_name ?? 'the collector'}</span>
                  <span className="hero-number">{settings.mobilepay_number}</span>
                  <span className="hero-sub">
                    Usually {kr(settings.default_amount)} · write <strong>{me.room}</strong> in the MobilePay comment
                  </span>
                </div>
                <div className="hero-actions">
                  <button
                    className="btn btn-white"
                    onClick={async () => {
                      if (await copyText(settings.mobilepay_number.replace(/\s/g, ''))) {
                        setCopied(true)
                        setTimeout(() => setCopied(false), 2000)
                      }
                    }}
                  >
                    <Icon.Copy />
                    {copied ? 'Copied!' : 'Copy number'}
                  </button>
                </div>
              </>
            ) : (
              <div className="hero-text">
                <span className="hero-eyebrow">Payments</span>
                <span className="hero-title">No MobilePay number set up yet</span>
                <span className="hero-sub">
                  {me.is_admin
                    ? 'Add the collector and their MobilePay number on the Admin page.'
                    : 'Ask an admin to add who collects the money.'}
                </span>
              </div>
            )}
          </section>

          {/* ── Report a payment ── */}
          <ReportForm defaultAmount={settings.default_amount} onReport={(a, n) => run(api.reportPayment(a, n))} />

          {/* ── Collector: confirm payments ── */}
          {canReview && (
            <section className="card card-flush">
              <div className="card-head">
                <h2>Waiting for you to confirm</h2>
                <span className="muted">{toReview.length}</span>
              </div>
              {toReview.length === 0 ? (
                <p className="card-empty">Nothing to check right now.</p>
              ) : (
                <ul className="pay-list">
                  {toReview.map((p) => (
                    <li key={p.id} className="pay-row">
                      <Avatar name={p.name} id={p.user_id} size={32} />
                      <div className="pay-main">
                        <strong>
                          {p.name} · {p.room}
                        </strong>
                        <span>
                          {format(parseISO(p.created_at), 'd MMM, HH:mm')}
                          {p.note ? ` · ${p.note}` : ''}
                        </span>
                      </div>
                      <span className="pay-amount">{kr(p.amount)}</span>
                      <div className="pay-actions">
                        <button
                          className="btn btn-outline-danger btn-sm"
                          onClick={() => {
                            if (confirm(`Mark ${kr(p.amount)} from ${p.name} as not received?`))
                              run(api.setPaymentStatus(p.id, 'rejected'))
                          }}
                        >
                          Not received
                        </button>
                        <button className="btn btn-primary btn-sm" onClick={() => run(api.setPaymentStatus(p.id, 'confirmed'))}>
                          <Icon.Check />
                          Confirm
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* ── My payments ── */}
          <section className="card card-flush">
            <div className="card-head">
              <h2>Your payments</h2>
              <span className="muted">
                {kr(mine.filter((p) => p.status === 'confirmed').reduce((s, p) => s + p.amount, 0))} paid in total
              </span>
            </div>
            {mine.length === 0 ? (
              <p className="card-empty">No payments yet.</p>
            ) : (
              <ul className="pay-list">
                {mine.map((p) => (
                  <PaymentRow
                    key={p.id}
                    p={p}
                    onWithdraw={
                      p.status === 'pending'
                        ? () => {
                            if (confirm('Remove this payment report?')) run(api.deletePayment(p.id))
                          }
                        : undefined
                    }
                  />
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="col-side">
          <section className="card stack">
            <div className="card-title-row">
              <h2>{monthName}</h2>
              <span className="muted">
                <strong className="strong">{kr(confirmedThisMonth)}</strong> in
              </span>
            </div>
            <ul className="month-list">
              {members.map((m) => {
                const theirs = thisMonth.filter((p) => p.user_id === m.id)
                const paid = theirs.filter((p) => p.status === 'confirmed').reduce((s, p) => s + p.amount, 0)
                const waiting = theirs.some((p) => p.status === 'pending')
                return (
                  <li key={m.id}>
                    <Avatar name={m.name} id={m.id} size={28} />
                    <span className="month-name">
                      {m.name}
                      {m.id === me.id && <span className="you"> (you)</span>}
                      <span className="muted small"> · {m.room}</span>
                    </span>
                    {paid > 0 ? (
                      <span className="pill pill-green">{kr(paid)}</span>
                    ) : waiting ? (
                      <span className="pill pill-yellow">Waiting</span>
                    ) : (
                      <span className="pill pill-grey">Not yet</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="card card-yellow stack-sm">
            <h2>How it works</h2>
            <p>
              1. Send the money in MobilePay to the number above.
              <br />
              2. Tap <strong>I’ve paid</strong> here.
              <br />
              3. {settings.collector_name ?? 'The collector'} checks MobilePay and confirms. Then it shows as paid.
            </p>
            <p className="muted small">All time: {kr(confirmedAllTime)} collected.</p>
          </section>
        </aside>
      </div>
    </div>
  )
}

function ReportForm({ defaultAmount, onReport }: { defaultAmount: number; onReport(amount: number, note: string): Promise<unknown> }) {
  const [amount, setAmount] = useState(String(defaultAmount))
  const [note, setNote] = useState(format(new Date(), 'MMMM yyyy'))
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  return (
    <section className="card">
      <form
        className="report-form"
        onSubmit={async (e) => {
          e.preventDefault()
          const n = parseInt(amount, 10)
          if (!n || n < 1) return
          setBusy(true)
          await onReport(n, note.trim())
          setBusy(false)
          setDone(true)
          setTimeout(() => setDone(false), 3000)
        }}
      >
        <div className="field amount-field">
          <label htmlFor="amount">Amount</label>
          <div className="input-suffix">
            <input
              id="amount"
              type="number"
              inputMode="numeric"
              min={1}
              max={10000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <span>kr</span>
          </div>
        </div>
        <div className="field grow">
          <label htmlFor="note">What for</label>
          <input id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="e.g. December" />
        </div>
        <button className="btn btn-primary btn-lg report-btn" disabled={busy}>
          {done ? (
            <>
              <Icon.Check /> Reported
            </>
          ) : busy ? (
            'Saving…'
          ) : (
            'I’ve paid'
          )}
        </button>
      </form>
    </section>
  )
}

function PaymentRow({ p, onWithdraw }: { p: Payment; onWithdraw?: () => void }) {
  return (
    <li className="pay-row">
      <div className="pay-date">
        <strong>{format(parseISO(p.created_at), 'd')}</strong>
        <span>{format(parseISO(p.created_at), 'MMM')}</span>
      </div>
      <div className="pay-main">
        <strong>{p.note || 'Payment'}</strong>
        <span>{format(parseISO(p.created_at), 'yyyy')}</span>
      </div>
      <span className="pay-amount">{kr(p.amount)}</span>
      <div className="pay-actions">
        <span className={`pill pill-${p.status === 'confirmed' ? 'green' : p.status === 'pending' ? 'yellow' : 'red'}`}>
          {STATUS_LABEL[p.status]}
        </span>
        {onWithdraw && (
          <button className="text-link small danger" onClick={onWithdraw}>
            Remove
          </button>
        )}
      </div>
    </li>
  )
}
