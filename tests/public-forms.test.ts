import { expect, it, vi } from 'vitest'
import { guarded } from '@/lib/security/public-form-guard'

it('does not expose provider details on failure', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const result = await guarded('contact', async () => { throw Error('sensitive') })
  expect(result.status).toBe(503)
  expect(JSON.stringify([result, log.mock.calls])).not.toContain('sensitive')
  log.mockRestore()
})

import { verify } from '@/lib/security/turnstile'
import { afterEach, beforeEach } from 'vitest'

beforeEach(() => {
  vi.stubEnv('TURNSTILE_SECRET_KEY', 'fixture')
  vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'fixture')
  vi.stubEnv('TURNSTILE_HOSTNAMES', 'fixture.invalid')
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const valid = { success: true, action: 'quote', hostname: 'fixture.invalid' }
it('requires exact metadata and rejects expired, invalid and replayed responses', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const token of [undefined, '', 'x'.repeat(2049)]) expect(await verify('quote', token)).toBe(false)
  expect(send).not.toHaveBeenCalled()
  for (const body of [valid, { ...valid, action: 'contact' }, { ...valid, hostname: 'bad.fixture.invalid' },
    ...['invalid-input-response', 'timeout-or-duplicate'].map(code => ({success:false, 'error-codes':[code]}))]) {
    send.mockResolvedValueOnce(Response.json(body))
    expect(await verify('quote', 'token')).toBe(body === valid)
  }
})
it('fails closed on timeout, HTTP errors and missing or test production config', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(Error('timeout')).mockResolvedValueOnce(new Response('', {status:503})))
  await expect(verify('quote','x')).rejects.toThrow()
  await expect(verify('quote','x')).rejects.toThrow()
  vi.stubEnv('VERCEL_ENV','production')
  for (const key of ['', '1x0000000000000000000000000000000AA']) {
    vi.stubEnv('TURNSTILE_SECRET_KEY',key)
    await expect(verify('quote','x')).rejects.toThrow()
  }
})

import { trapped } from '@/lib/security/honeypot'
it('rejects filled or non-string honeypots', () => {
  expect(['', undefined, null, ' ', 'spam', 0].map(trapped)).toEqual([false,false,true,true,true,true])
})

import { normalizeIP } from '@/lib/security/request-context'
import { allow, type Database } from '@/lib/security/rate-limit'
it('normalizes addresses and refuses forwarding chains', () => {
  expect(normalizeIP('::ffff:192.0.2.2')).toBe('192.0.2.2')
  expect(normalizeIP('2001:0DB8::0001')).toBe('2001:db8::1')
  expect(() => normalizeIP('1.1.1.1, 2.2.2.2')).toThrow()
})
it('only passes scoped hashes and fails closed on unavailable counters', async () => {
  const rpc = vi.fn().mockResolvedValueOnce({data:true}).mockResolvedValueOnce({data:false}).mockResolvedValueOnce({error:{}})
  const check = (form: 'contact'|'quote') => allow({rpc} as unknown as Database, form, 'email', 'private@example.org')
  vi.stubEnv('PUBLIC_FORM_HASH_KEY','x'.repeat(32))
  expect(await check('contact')).toBe(true)
  expect(await check('quote')).toBe(false)
  expect(rpc.mock.calls[0][1].p_hash).not.toBe(rpc.mock.calls[1][1].p_hash)
  expect(JSON.stringify(rpc.mock.calls)).not.toContain('private')
  await expect(check('contact')).rejects.toThrow()
})

import { contactSchema, formFields, jsonFields, quoteSchema } from '@/lib/security/validation'
const contact = {name:'Zo\u00eb', email:' Test@example.org ', subject:'Hi', message:'\u4f60\u597d\nHello'}
const quote = {customer_name:'Jane Doe', email:contact.email, phone:'2025550100', event_date:'2099-07-01',
  event_type:'Wedding', guest_count:100, event_address:'123 Main', city:'Lansing', state:'MI', zip_code:'48911',
  event_start_time:'12:00', event_end_time:'22:00', has_power:true, has_water:false}
it('validates Unicode and rejects invalid fields, files, duplicates and large JSON', async () => {
  expect(contactSchema.parse(contact).email).toBe('test@example.org')
  for (const change of [{email:'invalid'}, {name:' '}, {subject:'abc\r\nBcc: bad'}, {phone:42},
    {message:'x'.repeat(5001)}, {extra:true}]) expect(contactSchema.safeParse({...contact,...change}).success).toBe(false)
  const data = new FormData()
  data.set('name', new Blob())
  expect(formFields(data)).toBeNull()
  data.set('name','a')
  data.append('name','b')
  expect(formFields(data)).toBeNull()
  expect(await jsonFields(new Request('http://fixture.invalid',{method:'POST',body:JSON.stringify({x:'x'.repeat(32768)})}))).toBeNull()
  expect(quoteSchema.safeParse(quote).success).toBe(true)
  for (const change of [{event_date:'2099-02-29'}, {event_date:'2000-01-01'}, {guest_count:'12abc'},
    {has_power:'yes'}, {event_start_time:'25:60'}]) expect(quoteSchema.safeParse({...quote,...change}).success).toBe(false)
})

import { fingerprint } from '@/lib/security/public-form-guard'
it('groups equivalent submissions while allowing revised requests', () => {
  vi.stubEnv('PUBLIC_FORM_HASH_KEY','x'.repeat(32))
  const key = fingerprint('quote',quote)
  expect(fingerprint('quote',{...quote,city:'LANSING', additional_notes:''})).toBe(key)
  expect(fingerprint('quote',{...quote,guest_count:101})).not.toBe(key)
})

import { notifyContact } from '@/lib/security/notifications'
const sendMail = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({Resend: class { emails = {send:sendMail} }}))
it('escapes contact mail and reuses a stable retry key on ambiguous failure', async () => {
  vi.stubEnv('RESEND_API_KEY','fixture')
  sendMail.mockRejectedValueOnce(Error('private')).mockResolvedValueOnce({data:{id:'ok'}})
  await notifyContact(contactSchema.parse({...contact,message:'<b>\n&'}),'fixture')
  expect(sendMail.mock.calls[0][0].html).toContain('&lt;b&gt;<br>&amp;')
  expect(sendMail.mock.calls[0][1]).toEqual({idempotencyKey:'contact/fixture/staff'})
  expect(sendMail.mock.calls[1]).toEqual(sendMail.mock.calls[0])
  sendMail.mockReset()
})

import { submitContactForm } from '@/app/actions/contact'
import { submitQuoteRequest } from '@/app/actions/quote-request'
import { POST } from '@/app/api/quote-requests/route'
const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/admin', () => ({createAdminClient: () => ({rpc})}))
vi.mock('@/lib/availability-server', () => ({checkEventDateAvailability: async () => ({limited:true})}))
vi.mock('@/lib/quotes/build-quote-calculation', async importOriginal => {
  const original = await importOriginal<typeof import('@/lib/quotes/build-quote-calculation')>()
  return {...original, buildQuoteCalculation: async (data: typeof quote) => {
    const { calculateQuotePrice } = await import('@/lib/pricing-engine')
    return {distanceMiles:50, distanceCalculationStatus:'fallback',
      priceBreakdown:calculateQuotePrice(data.guest_count,50,true,false,'22:00',data.event_date)}
  }}
})
const previous = {success:false, message:''}
function formData(values: object) {
  const data = new FormData()
  for (const [key,value] of Object.entries(values)) data.set(key,String(value))
  data.set('cf-turnstile-response','fixture')
  return data
}
function setup(action = 'contact') {
  vi.stubEnv('PUBLIC_FORM_HASH_KEY','fixture'.repeat(6))
  vi.stubEnv('RESEND_API_KEY','fixture')
  vi.stubEnv('VERCEL','')
  vi.spyOn(console,'info').mockImplementation(() => {})
  vi.stubGlobal('fetch',vi.fn(async () => Response.json({...valid,action})))
  rpc.mockReset().mockImplementation(async name => ({data:name === 'public_form_rate' ? true :
    {duplicate:false,id:'fixture',quote_number:action === 'quote' ? 'Q1' : null}}))
  sendMail.mockReset().mockResolvedValue({data:{id:'ok'}})
}
it('keeps a saved contact when Resend returns an error', async () => {
  setup()
  const log = vi.spyOn(console,'warn').mockImplementation(() => {})
  sendMail.mockResolvedValue({error:{statusCode:403}})
  expect((await submitContactForm(previous,formData(contact))).success).toBe(true)
  expect(log).toHaveBeenCalledWith(expect.stringContaining('notification_failed'))
  expect(sendMail).toHaveBeenCalledTimes(1)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(rpc.mock.calls[2][1].p_payload.email).toBe('test@example.org')
})
it('preserves quote pricing, limited availability and two independent notifications', async () => {
  setup('quote')
  sendMail.mockResolvedValueOnce({error:{statusCode:403}})
  const result = await submitQuoteRequest(previous,formData({...quote,customer_name:'<test> Doe'}))
  expect(result).toMatchObject({success:true,quoteNumber:'Q1',limitedAvailability:true})
  expect(rpc.mock.calls[2][1].p_payload.needs_manual_distance_review).toBe(true)
  expect(sendMail).toHaveBeenCalledTimes(2)
  for (const [mail] of sendMail.mock.calls) expect(mail.html).not.toContain('<test>')
})

it('rejects non-FormData action arguments', async () => {
  setup()
  expect((await submitContactForm(previous, [...formData(contact)] as unknown as FormData)).success).toBe(false)
  expect(rpc).not.toHaveBeenCalled()
})
it.each(['action','api'])('gates every quote submission via %s', async path => {
  async function attempt(values: object, token = 'fixture') {
    if (path === 'api') {
      return (await POST(new Request('https://fixture.invalid/api/quote-requests', {
        method:'POST', body: JSON.stringify({...values,'cf-turnstile-response':token}),
      }))).status
    }
    const data = formData(values)
    data.set('cf-turnstile-response', token)
    return (await submitQuoteRequest(previous,data) as {status?:number}).status
  }
  setup('quote')
  expect(await attempt({...quote,company_website:'filled'})).toBe(400)
  expect(await attempt({...quote,email:'bad'})).toBe(400)
  expect(rpc).not.toHaveBeenCalled()
  expect(await attempt(quote,'')).toBe(403)
  rpc.mockResolvedValueOnce({data:false})
  expect(await attempt(quote)).toBe(429)
  expect(fetch).not.toHaveBeenCalled()
  rpc.mockResolvedValueOnce({data:true}).mockResolvedValueOnce({data:false})
  expect(await attempt(quote)).toBe(429)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(rpc.mock.calls.every(([name]) => name === 'public_form_rate')).toBe(true)
  for (const [response,status] of [[{data:{duplicate:true}},409],[{error:{message:'private'}},503]] as const) {
    rpc.mockResolvedValueOnce({data:true}).mockResolvedValueOnce({data:true}).mockResolvedValueOnce(response)
    expect(await attempt(quote)).toBe(status)
  }
  expect(sendMail).not.toHaveBeenCalled()
  expect(await attempt(quote)).toBe(200)
  expect(fetch).toHaveBeenCalledTimes(4)
  expect(sendMail).toHaveBeenCalledTimes(path === 'action' ? 2 : 0)
})
