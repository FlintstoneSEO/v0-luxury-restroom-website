import { expect, it, vi } from 'vitest'
import { reportAcceptedForm } from '@/lib/public-form-analytics'

const location = { hostname: 'www.signatureluxeevents.com' }

it.each(['contact', 'quote'] as const)('sends just one scoped %s key event without personal data', kind => {
  const gtag = vi.fn()
  reportAcceptedForm(kind, { location, gtag })
  expect(gtag.mock.calls).toEqual([
    ['event', 'public_form_accepted', { send_to: 'G-WWK23290W0', form_type: kind }],
  ])
})

it.each(['127.0.0.1', 'localhost', 'sle-forms-staging-flintstoneseo.vercel.app', 'preview.vercel.app'])(
  'suppresses production key events on %s', hostname => {
    const gtag = vi.fn()
    reportAcceptedForm('contact', { location: { hostname }, gtag })
    expect(gtag).not.toHaveBeenCalled()
  },
)

it('keeps the saved outcome when the tag is blocked or throws', () => {
  expect(() => reportAcceptedForm('contact', { location })).not.toThrow()
  const gtag = vi.fn(() => { throw Error('blocked') })
  expect(() => reportAcceptedForm('quote', { location, gtag })).not.toThrow()
  expect(gtag).toHaveBeenCalledTimes(1)
})
