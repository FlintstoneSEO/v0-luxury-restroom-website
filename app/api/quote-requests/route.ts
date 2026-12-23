import { NextResponse } from 'next/server'
import { submit } from '@/lib/security/public-form-guard'

export async function POST(request: Request) {
  const { success, status, message, errors, limitedAvailability } = await submit('quote', request)
  return NextResponse.json({
    ok: success, message, limitedAvailability,
    issues: errors ? { fieldErrors: errors, formErrors: [] } : undefined,
  }, { status, headers: status === 429 ? { 'Retry-After': '900' } : {} })
}
