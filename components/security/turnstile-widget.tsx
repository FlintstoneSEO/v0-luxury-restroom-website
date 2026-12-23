'use client'

import { useEffect, useRef, useState } from 'react'

type FormKind = 'contact' | 'quote'
interface Turnstile {
  render(element: HTMLElement, options: {
    sitekey: string
    action: FormKind
    size: 'compact'
    'response-field': false
    retry: 'never'
    'refresh-expired': 'manual'
    callback(token: string): void
    'error-callback'(): boolean
    'expired-callback'(): void
    'timeout-callback'(): void
  }): string
  remove(id: string): void
}

declare global {
  interface Window { turnstile?: Turnstile }
}

const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const unavailable = 'Verification is unavailable. Please try again or call (517) 295-0107.'

export function TurnstileWidget({ action, onToken }: {
  action: FormKind
  onToken: (token: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [attempt, retry] = useState(0)
  const [error, setError] = useState('')
  const [verified, setVerified] = useState(false)

  useEffect(() => {
    if (!sitekey) return
    let active = true
    let widget: string | undefined
    let script: HTMLScriptElement | undefined
    function fail(message = unavailable) {
      if (!active) return
      setError(message)
      onToken('')
      setVerified(false)
      active = false
    }

    const timeout = window.setTimeout(fail, 15000)
    function render() {
      if (!active) return
      window.clearTimeout(timeout)
      if (!container.current || !window.turnstile || !sitekey) return fail()
      try {
        widget = window.turnstile.render(container.current, {
          sitekey,
          action,
          // Fits the narrowest column even after zoom or device rotation.
          size: 'compact',
          'response-field': false,
          retry: 'never',
          'refresh-expired': 'manual',
          callback(token) {
            if (!active) return
            setVerified(true)
            onToken(token)
          },
          'error-callback'() {
            fail()
            return true
          },
          'expired-callback': () => fail('Verification expired. Please verify again.'),
          'timeout-callback': () => fail('Verification timed out. Please verify again.'),
        })
      } catch {
        fail()
      }
    }
    if (window.turnstile) render()
    else {
      script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.onload = render
      script.onerror = () => fail()
      document.head.append(script)
    }
    return () => {
      active = false
      window.clearTimeout(timeout)
      if (widget) window.turnstile?.remove(widget)
      if (!window.turnstile) script?.remove()
    }
  }, [action, attempt, onToken])

  return (
    <div className="space-y-2 text-sm text-navy">
      <div ref={container} hidden={!!error} />
      <p role="status">
        {!sitekey ? unavailable : error || (verified ? 'Verification complete.' : 'Waiting for security verification…')}
      </p>
      {error && (
        <button type="button" className="min-h-11 font-semibold underline focus-visible:outline-2"
          onClick={() => { setError(''); retry(value => value + 1) }}>
          Retry verification
        </button>
      )}
    </div>
  )
}
