import 'server-only'
import { createHmac } from 'node:crypto'
import type { createAdminClient } from '@/lib/supabase/admin'
import type { Form } from './types'

export type Database = ReturnType<typeof createAdminClient>
export function digest(form: Form, kind: 'ip' | 'email' | 'submission', value: string) {
  const key = process.env.PUBLIC_FORM_HASH_KEY?.trim()
  if (!key || key.length < 32) throw Error('Missing form hash key')
  return createHmac('sha256', key).update(JSON.stringify([form, kind, value])).digest('hex')
}

export async function allow(db: Database, form: Form, kind: 'ip' | 'email', value: string) {
  const { data, error } = await db.rpc('public_form_rate', {
    p_form: form, p_kind: kind, p_hash: digest(form, kind, value),
  })
  if (error || typeof data !== 'boolean') throw Error('Counter unavailable')
  return data
}
