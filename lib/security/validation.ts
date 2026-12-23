import { z } from 'zod'
import { getMinimumEventDate, isValidDateOnly } from '@/lib/date-only'
import { quoteRequestCreateSchema } from '@/lib/quotes/schema'
import { cleanText } from './sanitize'

function field(max: number, min = 1, multiline = false) {
  return z.string().max(max).refine(s => cleanText(s, multiline), 'Remove control characters')
    .transform(s => s.trim().replace(/\r\n?/g, '\n')).pipe(z.string().min(min))
}
const email = field(254).pipe(z.string().email('Enter a valid email address').toLowerCase())
export const contactSchema = z.object({
  name: field(100), email, phone: field(30, 0).optional(), subject: field(150),
  message: field(5000, 1, true),
}).strict()
export type Contact = z.infer<typeof contactSchema>

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid time')
export const quoteSchema = quoteRequestCreateSchema.omit({company_website:true}).extend({
  customer_name: field(100, 2), email,
  phone: field(30).refine(v => v.replace(/\D/g, '').length >= 10, 'Enter a valid phone number'),
  event_date: z.string().refine(d => isValidDateOnly(d) && d >= getMinimumEventDate(),
    'Select a valid date at least 7 days from today'),
  event_type: field(100), guest_count: z.number().int().positive().max(2147483647),
  event_address: field(500, 3), city: field(100, 2), state: field(50, 2), zip_code: field(20, 5),
  event_start_time: time, event_end_time: time, additional_notes: field(5000, 0, true).optional(),
}).strict()

const maximum = 32768
export function formFields(input: FormData) {
  if (!(input instanceof FormData)) return null
  const fields: Record<string, unknown> = Object.create(null)
  let bytes = 0
  for (const [key, value] of input) {
    if (typeof value !== 'string' || Object.hasOwn(fields, key)) return null
    bytes += Buffer.byteLength(key) + Buffer.byteLength(value)
    if (bytes > maximum) return null
    fields[key] = value
  }
  if (typeof fields.guest_count === 'string' && /^\d+$/.test(fields.guest_count)) {
    fields.guest_count = Number(fields.guest_count)
  }
  for (const key of ['has_power', 'has_water']) {
    if (['true','false'].includes(String(fields[key]))) fields[key] = fields[key] === 'true'
  }
  return fields
}

export async function jsonFields(request: Request): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader()
  if (!reader) return null
  try {
    const chunks = []
    let bytes = 0
    while (true) {
      const {value, done} = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maximum) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
    const data = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks)))
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null
  } catch {
    return null
  }
}
