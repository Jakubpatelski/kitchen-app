import { format, parseISO } from 'date-fns'
import { useState } from 'react'
import { api, errorMessage, type Payment, type PaymentStatus, type Profile } from '../lib/data'
import { ask } from './ConfirmDialog'
import { colorsAt, GREY, objectAt } from '../lib/posters'
import { bigName, firstName } from './Layout'
import KitchenMoney from './Money'
import { Poster, Tile } from './Poster'
import { copyText, ErrorBanner, kr, useAction, useLive } from './ui'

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
        <Poster className="pay" object="pot" colors={colorsAt(8)} word="the pot" />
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

  // The collector's own job comes first on their page
  const reviewFirst = isCollector && toReview.length > 0
  const review = canReview && (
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
  )

  // MobilePay Box numbers have letters (1234AB), phone numbers don't
  const isBox = /[a-z]/i.test(settings.mobilepay_number)

  return (
    <>
      <Poster className="pay" object="pot" colors={colorsAt(8)} word={settings.mobilepay_number ? kr(settings.default_amount) : 'the pot'}>
        {settings.mobilepay_number ? (
          <>
            <div>
              <h2>
                {isBox ? 'Pay to box' : isCollector ? 'You collect the money,' : `Pay ${collector === 'The collector' ? 'the collector' : collector},`} {settings.mobilepay_number}
              </h2>
              <p>
                {isCollector && !isBox
                  ? 'This is the MobilePay number your flatmates pay to.'
                  : `Send ${kr(settings.default_amount)} with MobilePay and write ${me.room} in the comment.`}
              </p>
            </div>
            <div className="acts">
              <button className="big" onClick={copyNumber}>
                {copied ? 'Copied' : 'Copy number'}
              </button>
            </div>
          </>
        ) : (
          <div>
            <h2>No MobilePay number yet</h2>
            <p>{me.is_admin ? 'Add who collects the money on the Admin page.' : 'Ask an admin to add who collects the money.'}</p>
          </div>
        )}
      </Poster>

      <div className="body">
        <ErrorBanner error={error} onClose={() => setError(null)} />

        {reviewFirst && review}

        <section>
          <div className="hd">
            <h2>Paid already?</h2>
            <span>{isCollector ? 'You confirm' : `${collector} confirms`} it after checking {isBox ? 'the box' : 'MobilePay'}</span>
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

        <KitchenMoney me={me} isCollector={isCollector} />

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
          <ul className="wall">
            {[...unpaid, ...waiting, ...paid].map(({ member, paid: amount, waiting: reported }) => {
              const i = members.indexOf(member)
              const [paper, ink] = colorsAt(i)
              return (
                <Tile
                  key={member.id}
                  object={objectAt(i)}
                  // Grey = not paid, only ink = reported, full colour = paid
                  colors={amount > 0 ? [paper, ink] : reported ? [GREY[0], ink] : GREY}
                  word={bigName(member.name)}
                  label={amount > 0 ? `Paid ${kr(amount)}` : reported ? 'Waiting' : 'Not paid'}
                  badge={member.id === me.id ? 'you' : undefined}
                />
              )
            })}
          </ul>
        </section>

        <div className={`sides ${canReview && !reviewFirst ? 'both' : ''}`}>
          {!reviewFirst && review}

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
