import { format, parseISO } from 'date-fns'
import { useState } from 'react'
import { errorMessage } from '../lib/data'
import { addShoppingItem, deleteShoppingItem, setBought, type ShoppingItem } from '../lib/money'
import { ask } from './ConfirmDialog'
import { firstName } from './Layout'
import { Icon, useAction } from './ui'

export default function Shopping({ items, reload, setError }: { items: ShoppingItem[]; reload(): void; setError(e: string | null): void }) {
  const run = useAction(reload, setError)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)

  const needed = items.filter((i) => !i.bought)
  const bought = items.filter((i) => i.bought).sort((a, b) => (b.bought_at ?? '').localeCompare(a.bought_at ?? '')).slice(0, 3)

  const buy = async (i: ShoppingItem) => {
    const ok = await ask({
      title: `Did you buy ${i.item}?`,
      text: 'It comes off the shopping list for everyone.',
      confirmLabel: 'Yes, bought',
    })
    // Someone else may have bought it meanwhile, so refresh the list either way
    if (ok) run(setBought(i.id, true).finally(reload))
  }

  return (
    <section>
      <div className="hd">
        <h2>{needed.length === 0 ? 'Nothing to buy' : `${needed.length} to buy`}</h2>
        <span>Anyone can add things and tick them off</span>
      </div>

      <form
        className="fm add-item"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim()) return
          setSaving(true)
          try {
            await addShoppingItem(text.trim())
            setText('')
            reload()
          } catch (err) {
            setError(errorMessage(err))
          }
          setSaving(false)
        }}
      >
        <div className="field">
          <label htmlFor="shopping-item">What’s missing?</label>
          <input id="shopping-item" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder="e.g. Soap" />
        </div>
        <button className="act pri" disabled={saving}>
          <Icon.Add /> Add
        </button>
      </form>

      {needed.length > 0 && (
        <ul className="rows tight">
          {needed.map((i) => (
            <li key={i.id}>
              <div className="who">
                <b>{i.item}</b>
                <span>
                  Added by {firstName(i.added_name)}, {format(parseISO(i.created_at), 'd MMM')}
                </span>
              </div>
              <button className="act bad calm" onClick={() => run(deleteShoppingItem(i.id))} aria-label={`Remove ${i.item}`}>
                Remove
              </button>
              <button className="act quiet" onClick={() => buy(i)} aria-label={`${i.item} is bought`}>
                <Icon.Check /> Bought
              </button>
            </li>
          ))}
        </ul>
      )}

      {bought.length > 0 && (
        <ul className="bought" aria-label="Bought in the last week">
          {bought.map((i) => (
            <li key={i.id}>
              <span>
                <s>{i.item}</s> bought{i.bought_name && ` by ${firstName(i.bought_name)}`}
              </span>
              <button className="link" onClick={() => run(setBought(i.id, false))} aria-label={`Put ${i.item} back on the list`}>
                Put back
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
