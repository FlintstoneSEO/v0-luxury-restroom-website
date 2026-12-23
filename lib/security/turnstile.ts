import 'server-only'
import type { Form } from './types'

export async function verify(form: Form, token: unknown): Promise<boolean> {
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return false
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  const site = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  const hosts = process.env.TURNSTILE_HOSTNAMES?.split(',').map(h => h.trim().toLowerCase()).filter(Boolean)
  const production = process.env.VERCEL_ENV === 'production' ||
    (!process.env.VERCEL_ENV && process.env.NODE_ENV === 'production')
  if (!site || !secret || !hosts?.length ||
    (production && [site, secret].some(key => /^[123]x0{10}/.test(key)))) {
    throw Error('Turnstile configuration')
  }
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST', body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.timeout(5000), cache: 'no-store',
  })
  if (!response.ok) throw Error('Turnstile unavailable')
  const result = await response.json()
  if (result.success !== true) {
    const codes: unknown = result['error-codes']
    if (!Array.isArray(codes) || codes.some(code => ['internal-error', 'invalid-input-secret',
      'missing-input-secret', 'bad-request'].includes(code))) throw Error('Verification service error')
    return false
  }
  return result.action === form && typeof result.hostname === 'string' &&
    hosts.includes(result.hostname.toLowerCase())
}
