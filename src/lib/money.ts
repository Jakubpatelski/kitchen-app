import { db } from './data'
import { resizeImage } from './images'
import { check } from './supabaseApi'

export interface Purchase {
  id: string
  user_id: string | null
  name: string
  item: string
  amount: number // whole kroner
  bought_on: string // YYYY-MM-DD
  receipt_path: string | null
}

export interface NewPurchase {
  item: string
  amount: number
  bought_on: string
  receipt: File | null
}

export interface ShoppingItem {
  id: string
  item: string
  added_name: string
  bought: boolean
  bought_name: string | null
  bought_at: string | null
  created_at: string
}

export interface MoneyData {
  /** What was in the pot before the app. */
  starting: number
  paidIn: number
  spent: number
  purchases: Purchase[]
  shopping: ShoppingItem[]
}

/** The errors for a table or function that doesn't exist. */
const NOT_SET_UP = ['42P01', '42883', 'PGRST202', 'PGRST205']

/** Null until supabase/money.sql has been run. */
export async function loadMoney(): Promise<MoneyData | null> {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const [balance, purchases, shopping] = await Promise.all([
    db.rpc('kitchen_balance'),
    db
      .from('purchases')
      .select('id, user_id, name, item, amount, bought_on, receipt_path')
      .order('bought_on', { ascending: false })
      .order('created_at', { ascending: false }),
    db
      .from('shopping_items')
      .select('id, item, added_name, bought, bought_name, bought_at, created_at')
      .or(`bought.eq.false,bought_at.gte.${weekAgo}`)
      .order('created_at'),
  ])
  if ([balance, purchases, shopping].some((r) => r.error && NOT_SET_UP.includes(r.error.code))) return null
  const total = (check(balance) as { starting: number; paid_in: number; spent: number }[])[0]
  if (!total) return null
  return {
    starting: total.starting,
    paidIn: total.paid_in,
    spent: total.spent,
    purchases: check(purchases) as Purchase[],
    shopping: check(shopping) as ShoppingItem[],
  }
}

/** Calls `onChange` when anyone changes purchases or the shopping list. Only use it once the tables exist. */
export function subscribeMoney(onChange: () => void): () => void {
  const channel = db.channel(`money-${crypto.randomUUID()}`)
  for (const table of ['purchases', 'shopping_items', 'kitchen_money'])
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, onChange)
  channel.subscribe()
  return () => void db.removeChannel(channel)
}

export async function setStartingBalance(amount: number) {
  check(await db.from('kitchen_money').update({ starting_balance: amount }).eq('id', 1))
}

// ─── Purchases ───────────────────────────────────────────────────────────────

export async function addPurchase({ item, amount, bought_on, receipt }: NewPurchase) {
  let receipt_path: string | null = null
  if (receipt) {
    const { data } = await db.auth.getSession()
    if (!data.session) throw new Error('Not logged in')
    // Receipts have small print, so they are stored larger than other photos
    const photo = await resizeImage(receipt, 1800)
    receipt_path = `${data.session.user.id}/${crypto.randomUUID()}.jpg`
    check(await db.storage.from('receipts').upload(receipt_path, photo, { contentType: 'image/jpeg' }))
  }
  // user_id and name are filled in by the database from your profile
  const saved = await db.from('purchases').insert({ item, amount, bought_on, receipt_path, name: '' })
  if (saved.error && receipt_path) await db.storage.from('receipts').remove([receipt_path])
  check(saved)
}

export async function deletePurchase(p: Purchase) {
  check(await db.from('purchases').delete().eq('id', p.id))
  if (p.receipt_path) check(await db.storage.from('receipts').remove([p.receipt_path]))
}

/** A link to the photo that works for five minutes. */
export async function receiptUrl(path: string): Promise<string> {
  const link = check(await db.storage.from('receipts').createSignedUrl(path, 300))
  if (!link) throw new Error('Could not open the receipt')
  return link.signedUrl
}

// ─── Shopping list ───────────────────────────────────────────────────────────

export async function addShoppingItem(item: string) {
  check(await db.from('shopping_items').insert({ item, added_name: '' }))
}

/** Ticks an item off, or puts it back on the list. */
export async function setBought(id: string, bought: boolean) {
  const rows = check(await db.from('shopping_items').update({ bought }).eq('id', id).eq('bought', !bought).select('id'))
  if (!rows?.length) throw new Error('Someone else already changed that. The list is up to date now.')
}

export async function deleteShoppingItem(id: string) {
  check(await db.from('shopping_items').delete().eq('id', id))
}
