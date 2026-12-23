'use server'

import { submit } from '@/lib/security/public-form-guard'
import type { Outcome } from '@/lib/security/types'

export type QuoteRequestFormState = Omit<Outcome, 'status'>

export async function submitQuoteRequest(
  _previous: QuoteRequestFormState,
  data: FormData,
): Promise<QuoteRequestFormState> {
  return submit('quote', data)
}
