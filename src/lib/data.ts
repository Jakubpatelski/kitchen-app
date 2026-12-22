import { createClient } from '@supabase/supabase-js'
import { supabaseApi } from './supabaseApi'
import type { Api } from './types'

export type * from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** False when the Supabase settings are missing. The app then shows how to add them. */
export const configured = !!(url && key)

/** The database connection. Feature files in src/lib use this directly. */
export const db = createClient(url || 'https://missing.invalid', key || 'missing')

export const api: Api = supabaseApi(db)

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))
