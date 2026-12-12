import { createClient } from '@supabase/supabase-js'
import { demoApi } from './demoApi'
import { supabaseApi } from './supabaseApi'
import type { Api } from './types'

export type * from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Uses Supabase when keys are set in .env.local, otherwise a local demo. */
export const api: Api = url && key ? supabaseApi(createClient(url, key)) : demoApi()

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))
