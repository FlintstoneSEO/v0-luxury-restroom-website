import 'server-only'
import { isIP } from 'node:net'
import { headers } from 'next/headers'

export function normalizeIP(value: string) {
  if (isIP(value) === 4) return value
  if (isIP(value) !== 6 || value.includes('%')) throw Error('Missing trusted client IP')
  const normalized = new URL('http://[' + value + ']').hostname.slice(1, -1)
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(normalized)
  if (!mapped) return normalized
  return mapped.slice(1).flatMap(hex => {
    const pair = parseInt(hex, 16)
    return [pair >> 8, pair & 255]
  }).join('.')
}

export async function clientIP() {
  if (process.env.VERCEL === '1') {
    return normalizeIP((await headers()).get('x-vercel-forwarded-for')?.trim() ?? '')
  }
  if (process.env.NODE_ENV === 'production') throw Error('Trusted edge required')
  return '127.0.0.1'
}
