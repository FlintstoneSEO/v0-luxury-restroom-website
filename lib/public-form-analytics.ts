export const GA4_MEASUREMENT_ID = 'G-WWK23290W0'

type FormType = 'contact' | 'quote'

type AnalyticsWindow = {
  location: { hostname: string }
  gtag?: (command: 'event', name: 'public_form_accepted', params: {
    send_to: string
    form_type: FormType
  }) => void
}

const productionHosts = new Set([
  'www.signatureluxeevents.com',
  'signatureluxeevents.com',
  'v0-luxury-restroom-website-liard.vercel.app',
])

// Only the successful server-action response calls this. Never forward form fields.
export function reportAcceptedForm(kind: FormType, browser: AnalyticsWindow = window) {
  if (!productionHosts.has(browser.location.hostname)) return
  try {
    browser.gtag?.('event', 'public_form_accepted', {
      send_to: GA4_MEASUREMENT_ID,
      form_type: kind,
    })
  } catch {
    // Analytics failures must not affect the saved inquiry or trigger a retry.
  }
}
