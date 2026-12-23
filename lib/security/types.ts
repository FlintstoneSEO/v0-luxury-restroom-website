export type Form = 'contact' | 'quote'
export type EventName = 'turnstile_verification_failed' | 'honeypot_triggered' |
  'rate_limit_exceeded' | 'duplicate_submission_detected' | 'validation_failed' |
  'submission_accepted' | 'notification_failed' | 'security_service_unavailable'

export type Outcome = {
  success: boolean
  message: string
  errors?: Record<string, string[]>
  quoteNumber?: string
  limitedAvailability?: boolean
  status: number
}
