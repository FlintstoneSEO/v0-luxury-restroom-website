'use server'

import { submit } from '@/lib/security/public-form-guard'
import type { Outcome } from '@/lib/security/types'

export type ContactFormState = Omit<Outcome, 'status'>

export async function submitContactForm(
  _previous: ContactFormState,
  data: FormData,
): Promise<ContactFormState> {
  return submit('contact', data)
}
