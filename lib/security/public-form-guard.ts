import 'server-only'
import { notifyQuote, notifyContact, notificationFailure } from './notifications'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildQuoteCalculation } from '@/lib/quotes/build-quote-calculation'
import { checkEventDateAvailability } from '@/lib/availability-server'
import type { QuoteFormData } from '@/lib/types/quote'
import { clientIP } from './request-context'
import { trapped } from './honeypot'
import { allow, digest, type Database } from './rate-limit'
import { verify } from './turnstile'
import { contactSchema, quoteSchema, formFields, jsonFields } from './validation'
import type { EventName, Form, Outcome } from './types'

export function record(form: Form, event: EventName, stage?: string) {
  console.info(JSON.stringify({ form, event, stage }))
}

export function reject(form: Form, event: EventName, status: number, message: string,
  errors?: Outcome['errors']): Outcome {
  record(form, event)
  return { success: false, status, message, errors }
}

export async function guarded(form: Form, work: () => Promise<Outcome>): Promise<Outcome> {
  try {
    return await work()
  } catch {
    return reject(form, 'security_service_unavailable', 503,
      'We could not process your request. Please try again later or call us.')
  }
}

export function fingerprint(form: Form, fields: object) {
  const values = Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== '')
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .map(([key, value]) => [key, typeof value === 'string'
      ? value.normalize('NFC').replace(/\s+/gu, ' ').toLowerCase() : value])
  return digest(form, 'submission', JSON.stringify(values))
}

export type Receipt = {id: string, quote_number: string | null}
async function persist(db: Database, form: Form, fields: object, payload: object): Promise<Receipt | null> {
  const seconds = Number(process.env.PUBLIC_FORM_DUPLICATE_SECONDS ?? 600)
  if (!Number.isInteger(seconds) || seconds < 60 || seconds > 3600) throw Error('Invalid window')
  const {data, error} = await db.rpc('public_form_submit', {
    p_form: form, p_hash: fingerprint(form, fields), p_payload: payload, p_window_seconds: seconds,
  })
  if (error) throw Error('Submission failed')
  if (data?.duplicate === true) return null
  if (data?.duplicate !== false || !data.id || (form === 'quote' && !data.quote_number)) {
    throw Error('Invalid receipt')
  }
  return data
}

async function prepareQuote(db: Database, data: QuoteFormData) {
  const calculation = await buildQuoteCalculation(data)
  const {distanceMiles, priceBreakdown, distanceCalculationStatus} = calculation
  const availability = await checkEventDateAvailability(db, data.event_date)
  const payload = {
    ...data,
    additional_notes: data.additional_notes || null,
    distance_miles: distanceMiles,
    base_price: priceBreakdown.base_price,
    travel_fee: priceBreakdown.travel_fee,
    utility_fee: priceBreakdown.utility_fee,
    after_hours_fee: priceBreakdown.after_hours_fee,
    cleaning_fee: priceBreakdown.cleaning_fee,
    damage_waiver_fee: priceBreakdown.damage_waiver_fee,
    rush_booking_fee: priceBreakdown.rush_booking_fee,
    subtotal: priceBreakdown.subtotal,
    discount_amount: priceBreakdown.discount_amount,
    pretax_total: priceBreakdown.pretax_total,
    taxable_amount: priceBreakdown.taxable_amount,
    tax_rate: priceBreakdown.tax_rate,
    sales_tax_amount: priceBreakdown.sales_tax_amount,
    total_price: priceBreakdown.total_price,
    deposit_percentage: priceBreakdown.deposit_percentage,
    status: "pending_review",
    deposit_amount: priceBreakdown.deposit_amount,
    deposit_status: "due",
    final_balance: priceBreakdown.final_balance,
    agreement_status: "not_sent",
    calculated_breakdown: priceBreakdown,
    needs_manual_distance_review: distanceCalculationStatus === 'fallback',
  }
  return {payload, calculation, limited: availability.limited}
}

export function submit(form: Form, input: FormData | Request) {
  return guarded(form, async () => {
    const fields = input instanceof Request ? await jsonFields(input) : formFields(input)
    const invalid = (errors?: Outcome['errors']) =>
      reject(form, 'validation_failed', 400, 'Please check the form fields and try again.', errors)
    if (!fields) return invalid()
    const { company_website, 'cf-turnstile-response': token, ...values } = fields
    if (trapped(company_website)) {
      return reject(form, 'honeypot_triggered', 400, 'Please refresh verification and try again.')
    }
    const parsed = (form === 'quote' ? quoteSchema : contactSchema).safeParse(values)
    if (!parsed.success) return invalid(parsed.error.flatten().fieldErrors)

    const db = createAdminClient()
    const limited = () => reject(form, 'rate_limit_exceeded', 429,
      'Too many attempts. Please wait 15 minutes or call us for help.')
    if (!await allow(db, form, 'ip', await clientIP())) return limited()
    if (!await verify(form, token)) {
      return reject(form, 'turnstile_verification_failed', 403, 'Please verify again and retry.')
    }
    const data = parsed.data
    if (!await allow(db, form, 'email', data.email)) return limited()
    const prepared = 'customer_name' in data ? await prepareQuote(db, data) : null
    const receipt = await persist(db, form, data, prepared?.payload ?? {...data, phone: data.phone || null})
    if (!receipt) return reject(form, 'duplicate_submission_detected', 409,
      'We already received this request. Please contact us if you need to make a change.')

    record(form, 'submission_accepted')
    // The existing JSON API is persistence-only. Delivery is a server decision.
    if (input instanceof FormData) {
      try {
        if ('customer_name' in data) {
          if (prepared) await notifyQuote(data, receipt, prepared.calculation, prepared.limited)
        } else {
          await notifyContact(data, receipt.id)
        }
      } catch {
        notificationFailure(form, receipt.id, 'compose')
      }
    }
    return {
      success: true, status: 200, quoteNumber: receipt.quote_number ?? undefined,
      limitedAvailability: prepared?.limited,
      message: prepared?.limited
        ? "Your request was submitted. This date has limited availability, and we'll confirm options when we follow up."
        : form === 'quote' ? 'Thank you! Your quote request has been submitted successfully.' : 'Message sent successfully!',
    }
  })
}
