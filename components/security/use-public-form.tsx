'use client'

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react'
import { TurnstileWidget } from './turnstile-widget'

type Result = { success: boolean; message: string; errors?: Record<string, string[]>; quoteNumber?: string }

export function usePublicForm(kind: 'contact' | 'quote', submit: (previous: Result, data: FormData) => Promise<Result>) {
  const [state, setState] = useState<Result>({ success: false, message: '' })
  const [isPending, startTransition] = useTransition()
  const [token, setToken] = useState('')
  const [attempt, setAttempt] = useState(0)

  const feedback = useRef<HTMLDivElement>(null)
  useEffect(() => {
    feedback.current?.focus()
  }, [state])

  // A React form action resets uncontrolled fields even for a recoverable rejection.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || isPending) return
    const data = new FormData(event.currentTarget)
    data.set('cf-turnstile-response', token)
    setToken('')
    startTransition(async () => {
      let result
      try {
        result = await submit(state, data)
      } catch {
        result = { success: false, message: 'We could not confirm receipt. Please verify again and retry.' }
      }
      setAttempt(value => value + 1)
      setState(result)
      if (result.success) {
        // Analytics must never change the outcome of an accepted submission.
        const analytics = window as Window & { dataLayer?: unknown[] }
        try {
          analytics.dataLayer?.push({ event: 'public_form_accepted', form_type: kind })
        } catch {
          // A blocked or unavailable tag manager is non-fatal.
        }
      }
    })
  }

  return {
    feedback,
    state,
    isPending,
    onSubmit,
    disabled: isPending || !token,
    verification: isPending ? null : <TurnstileWidget key={attempt} action={kind} onToken={setToken} />,
  }
}
