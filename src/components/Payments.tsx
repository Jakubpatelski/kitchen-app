import { format, parseISO } from 'date-fns'
import { useState } from 'react'
import { api, errorMessage, type Payment, type PaymentStatus, type Profile } from '../lib/data'
import { ask } from './ConfirmDialog'
import { firstName, len, Panel } from './Layout'
import { copyText, ErrorBanner, Icon, kr, useAction, useLive } from './ui'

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
      <>
        <Panel className="pale" lines={['Shared', 'kitchen', 'money']} />
        <div className="body">
          <ErrorBanner error={error} onClose={() => setError(null)} />
        </div>
      </>
    )
  }

  const [settings, payments, members] = data
  const isCollector = settings.collector_id === me.id
  const canReview = isCollector || me.is_admin
  const collector = settings.collector_name ? firstName(settings.collector_name) : 'The collector'
  const mine = payments.filter((p) => p.user_id === me.id)
  const toReview = payments.filter((p) => p.status === 'pending')

  const monthKey = format(new Date(), 'yyyy-MM')
  const monthName = format(new Date(), 'MMMM')
  const thisMonth = payments.filter((p) => p.created_at.slice(0, 7) === monthKey && p.status !== 'rejected')
  const sum = (list: Payment[]) => list.filter((p) => p.status === 'confirmed').reduce((total, p) => total + p.amount, 0)

  const status = members.map((member) => {
    const theirs = thisMonth.filter((p) => p.user_id === member.id)
    return { member, paid: sum(theirs), waiting: theirs.some((p) => p.status === 'pending') }
  })
  const unpaid = status.filter((s) => s.paid === 0 && !s.waiting)
  const waiting = status.filter((s) => s.paid === 0 && s.waiting)
  const paid = status.filter((s) => s.paid > 0)

  const copyNumber = async () => {
    if (await copyText(settings.mobilepay_number.replace(/\s/g, ''))) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }
  const reject = async (p: Payment) => {
    const ok = await ask({
      title: 'Mark as not received?',
      text: `${kr(p.amount)} from ${p.name} (${p.room}) won’t count as paid.`,
      confirmLabel: 'Not received',
      danger: true,
    })
    if (ok) run(api.setPaymentStatus(p.id, 'rejected'))
  }
  const withdraw = async (p: Payment) => {
    const ok = await ask({
      title: 'Remove this payment?',
      text: `Your report of ${kr(p.amount)} is deleted. This doesn’t move any money.`,
      confirmLabel: 'Remove',
      danger: true,
    })
    if (ok) run(api.deletePayment(p.id))
  }

  return (
    <>
      {settings.mobilepay_number ? (
        <Panel lines={isCollector ? ['You', 'collect', kr(settings.default_amount)] : ['Pay', collector === 'The collector' ? 'for the' : collector, collector === 'The collector' ? 'kitchen' : kr(settings.default_amount)]}>
          <p className="num display">{settings.mobilepay_number}</p>
          <p className="facts">
            {isCollector
              ? 'This is the MobilePay number your flatmates pay to.'
              : `Pay ${kr(settings.default_amount)} with MobilePay and write ${me.room} in the comment.`}
          </p>
          <button className="done" onClick={copyNumber}>
            <Icon.Copy />
            {copied ? 'Copied' : 'Copy number'}
          </button>
        </Panel>
      ) : (
        <Panel lines={['Shared', 'kitchen', 'money']}>
          <p className="facts">
            {me.is_admin
              ? 'There is no MobilePay number yet. Add who collects the money on the Admin page.'
              : 'There is no MobilePay number yet. Ask an admin to add who collects the money.'}
          </p>
        </Panel>
      )}

      <div className="body">
        <ErrorBanner error={error} onClose={() => setError(null)} />

        <section>
          <div className="hd">
            <h2>Paid already?</h2>
            <span>{isCollector ? 'You confirm' : `${collector} confirms`} it after checking MobilePay</span>
          </div>
          <ReportForm
            key={settings.default_amount}
            defaultAmount={settings.default_amount}
            onReport={(a, n) =>
              api.reportPayment(a, n).then(
                () => {
                  reload()
                  return true
                },
                (e) => {
                  setError(errorMessage(e))
                  return false
                },
              )
            }
          />
        </section>

        <section>
          <div className="hd">
            <h2>
              {unpaid.length === 0
                ? waiting.length === 0
                  ? `Everyone has paid ${monthName}`
                  : `Everyone has reported ${monthName}`
                : `${unpaid.length} ${unpaid.length === 1 ? 'hasn’t' : 'haven’t'} paid ${monthName}`}
            </h2>
            <span>
              {kr(sum(thisMonth))} this month, {kr(sum(payments))} in total
            </span>
          </div>
          {unpaid.length > 0 && (
            <ul className="tiles">
              {unpaid.map(({ member }) => (
                <li key={member.id} className="due" style={len(firstName(member.name))}>
                  <b className="display">{firstName(member.name)}</b>
                  <span>
                    {member.room}
                    {member.id === me.id && ', you'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {waiting.length > 0 && <p className="hint after-tiles">Waiting: {waiting.map((s) => s.member.name).join(', ')}</p>}
          {paid.length > 0 && (
            <p className="hint after-tiles">Paid: {paid.map((s) => `${s.member.name} ${kr(s.paid)}`).join(', ')}</p>
          )}
        </section>

        <div className={`sides ${canReview ? 'both' : ''}`}>
          {canReview && (
            <section>
              <div className="hd">
                <h2>{toReview.length === 0 ? 'Nothing to confirm' : `${toReview.length} to confirm`}</h2>
              </div>
              {toReview.length > 0 && (
                <ul className="rows">
                  {toReview.map((p) => (
                    <li key={p.id}>
                      <div className="who">
                        <b>
                          {p.name}, {kr(p.amount)}
                        </b>
                        <span>
                          {p.room}, {format(parseISO(p.created_at), 'd MMM HH:mm')}
                          {p.note ? `, ${p.note}` : ''}
                        </span>
                      </div>
                      <div className="acts">
                        <button className="act bad" onClick={() => reject(p)}>
                          Not received
                        </button>
                        <button className="act pri" onClick={() => run(api.setPaymentStatus(p.id, 'confirmed'))}>
                          Confirm
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section>
            <div className="hd">
              <h2>Your payments</h2>
              <span>{mine.length === 0 ? 'None yet' : `${kr(sum(mine))} in total`}</span>
            </div>
            {mine.length > 0 && (
              <ul className="rows">
                {mine.map((p) => (
                  <li key={p.id}>
                    <div className="who">
                      <b>{p.note || 'Payment'}</b>
                      <span>{format(parseISO(p.created_at), 'd MMM yyyy')}</span>
                    </div>
                    <span className="amt">{kr(p.amount)}</span>
                    <span className={`tag ${p.status === 'pending' ? 'wait' : p.status === 'rejected' ? 'no' : ''}`}>
                      {STATUS_LABEL[p.status]}
                    </span>
                    {p.status === 'pending' && (
                      <button className="act bad" onClick={() => withdraw(p)}>
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  )
}

function ReportForm({
  defaultAmount,
  onReport,
}: {
  defaultAmount: number
  /** Resolves to true if it was saved. */
  onReport(amount: number, note: string): Promise<boolean>
}) {
  const [amount, setAmount] = useState(String(defaultAmount))
  const [note, setNote] = useState(format(new Date(), 'MMMM yyyy'))
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  return (
    <form
      className="fm pay"
      onSubmit={async (e) => {
        e.preventDefault()
        const n = parseInt(amount, 10)
        if (!n || n < 1) return
        setBusy(true)
        const saved = await onReport(n, note.trim())
        setBusy(false)
        if (!saved) return
        setDone(true)
        setTimeout(() => setDone(false), 3000)
      }}
    >
      <div className="field">
        <label htmlFor="amount">Amount (kr)</label>
        <input id="amount" type="number" inputMode="numeric" min={1} max={10000} value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="note">What for</label>
        <input id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="e.g. December" />
      </div>
      <button className="act pri" disabled={busy}>
        {done ? 'Reported' : busy ? 'Saving…' : 'I’ve paid'}
      </button>
    </form>
  )
}
