import { format, parseISO } from 'date-fns'
import { useEffect, useId, useState } from 'react'
import { errorMessage, type Profile } from '../lib/data'
import { addPurchase, deletePurchase, loadMoney, receiptUrl, setStartingBalance, subscribeMoney, type MoneyData, type Purchase } from '../lib/money'
import { ask } from './ConfirmDialog'
import Shopping from './Shopping'
import { ErrorBanner, Icon, kr, useAction, useLive } from './ui'
import './money.css'

const SHOWN = 5

/** Shopping list and kitchen money. Shows nothing until supabase/money.sql has been run. */
export default function KitchenMoney({ me, isCollector }: { me: Profile; isCollector: boolean }) {
  const { data, error, setError, reload } = useLive(loadMoney, [])
  const ready = !!data
  useEffect(() => (ready ? subscribeMoney(reload) : undefined), [ready, reload])

  if (!data) return null
  return (
    <>
      <ErrorBanner error={error} onClose={() => setError(null)} />
      <Shopping items={data.shopping} reload={reload} setError={setError} />
      <Money me={me} canManage={isCollector || me.is_admin} data={data} reload={reload} setError={setError} />
    </>
  )
}

function Money({
  me,
  canManage,
  data,
  reload,
  setError,
}: {
  me: Profile
  canManage: boolean
  data: MoneyData
  reload(): void
  setError(e: string | null): void
}) {
  const { starting, paidIn, spent, purchases } = data
  const run = useAction(reload, setError)
  const [open, setOpen] = useState<'purchase' | 'starting' | null>(null)
  const [all, setAll] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const left = starting + paidIn - spent

  const remove = async (p: Purchase) => {
    const ok = await ask({
      title: 'Delete this purchase?',
      text: `${p.item}, ${kr(p.amount)}${p.receipt_path ? ' and its receipt' : ''}. The money counts as not spent.`,
      confirmLabel: 'Delete',
      danger: true,
    })
    if (ok) run(deletePurchase(p))
  }

  return (
    <section>
      <div className="hd">
        <h2>{left < 0 ? `${kr(-left)} short` : `${kr(left)} left`}</h2>
        <span>
          {starting !== 0 && `${kr(starting)} at the start, `}
          {kr(paidIn)} paid in, {kr(spent)} spent
        </span>
      </div>
      <p className="hint">Worked out from what’s logged in this app, not read from MobilePay. Only confirmed payments count.</p>

      {open === 'purchase' ? (
        <PurchaseForm
          onSaved={() => {
            setOpen(null)
            reload()
          }}
          onCancel={() => setOpen(null)}
          onError={setError}
        />
      ) : open === 'starting' ? (
        <StartingForm
          value={starting}
          onSaved={() => {
            setOpen(null)
            reload()
          }}
          onCancel={() => setOpen(null)}
          onError={setError}
        />
      ) : (
        <div className="acts money-acts">
          <button className="act pri" onClick={() => setOpen('purchase')}>
            <Icon.Add /> Log a purchase
          </button>
          {canManage && (
            <button className="act quiet" onClick={() => setOpen('starting')}>
              Starting amount
            </button>
          )}
        </div>
      )}

      {purchases.length > 0 && (
        <ul className="rows tight">
          {(all ? purchases : purchases.slice(0, SHOWN)).map((p) => (
            <li key={p.id}>
              <div className="who">
                <b>{p.item}</b>
                <span>
                  {p.name}, {format(parseISO(p.bought_on), 'd MMM yyyy')}
                </span>
              </div>
              <span className="amt">{kr(p.amount)}</span>
              {p.receipt_path && (
                <button className="link" onClick={() => receiptUrl(p.receipt_path!).then(setPhoto, (e) => setError(errorMessage(e)))}>
                  Receipt
                </button>
              )}
              {(p.user_id === me.id || canManage) && (
                <button className="act bad calm" onClick={() => remove(p)} aria-label={`Delete ${p.item}`}>
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {purchases.length > SHOWN && (
        <button className="link" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${purchases.length} purchases`}
        </button>
      )}

      {photo && (
        <button className="viewer" onClick={() => setPhoto(null)} aria-label="Close receipt" autoFocus>
          <img src={photo} alt="Receipt" />
        </button>
      )}
    </section>
  )
}

export function PurchaseForm({
  item: firstItem = '',
  cancelLabel = 'Cancel',
  onSaved,
  onCancel,
  onError,
}: {
  item?: string
  cancelLabel?: string
  onSaved(): void
  onCancel(): void
  onError(msg: string): void
}) {
  const id = useId() // This form can be open twice: here and on the shopping list
  const today = format(new Date(), 'yyyy-MM-dd')
  const [item, setItem] = useState(firstItem)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  return (
    <form
      className="fm purchase"
      onSubmit={async (e) => {
        e.preventDefault()
        const kroner = parseInt(amount, 10)
        if (!item.trim() || !kroner) return
        setSaving(true)
        try {
          await addPurchase({ item: item.trim(), amount: kroner, bought_on: date, receipt })
          onSaved()
        } catch (err) {
          onError(errorMessage(err))
          setSaving(false)
        }
      }}
    >
      <div className="field">
        <label htmlFor={`${id}-item`}>What was bought</label>
        <input id={`${id}-item`} value={item} onChange={(e) => setItem(e.target.value)} maxLength={120} placeholder="e.g. Soap and sponges" required autoFocus={!firstItem} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-amount`}>Price (whole kr)</label>
        <input id={`${id}-amount`} type="number" inputMode="numeric" min={1} max={100000} value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus={!!firstItem} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-on`}>Date</label>
        <input id={`${id}-on`} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} required />
      </div>
      <label className="file-drop">
        <input type="file" accept="image/*" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
        <Icon.Camera />
        <span>{receipt ? 'Receipt added' : 'Add receipt photo (optional)'}</span>
      </label>
      <div className="acts">
        <button type="button" className="act quiet" onClick={onCancel} disabled={saving}>
          {cancelLabel}
        </button>
        <button className="act pri" disabled={saving}>
          {saving ? 'Saving…' : 'Save purchase'}
        </button>
      </div>
    </form>
  )
}

function StartingForm({ value, onSaved, onCancel, onError }: { value: number; onSaved(): void; onCancel(): void; onError(msg: string): void }) {
  const [amount, setAmount] = useState(String(value))
  const [saving, setSaving] = useState(false)
  return (
    <form
      className="fm starting"
      onSubmit={async (e) => {
        e.preventDefault()
        setSaving(true)
        try {
          await setStartingBalance(parseInt(amount, 10) || 0)
          onSaved()
        } catch (err) {
          onError(errorMessage(err))
          setSaving(false)
        }
      }}
    >
      <div className="field">
        <label htmlFor="starting">Money there before you used the app (kr)</label>
        <input id="starting" type="number" min={-100000} max={100000} value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
      </div>
      <div className="acts">
        <button type="button" className="act quiet" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button className="act pri" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  )
}
