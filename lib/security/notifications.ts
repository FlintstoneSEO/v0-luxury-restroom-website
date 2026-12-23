import 'server-only'
import { Resend, type CreateEmailOptions } from 'resend'
import { quoteRequestConfirmationTemplate } from '@/lib/email/templates'
import { escapeHtml } from '@/lib/escape-html'
import { getAdminAppOrigin, getPublicSiteOrigin } from '@/lib/app-origins'
import type { QuoteFormData } from '@/lib/types/quote'
import type { QuoteCalculationResult } from '@/lib/quotes/build-quote-calculation'
import type { Contact } from './validation'
import type { Receipt } from './public-form-guard'
import type { Form } from './types'
import { cleanText } from './sanitize'

function lines(text: string) {
  return escapeHtml(text).replace(/\n/g, '<br>')
}

export function notificationFailure(form: Form, id: string, stage: string) {
  console.warn(JSON.stringify({event:'notification_failed', form, id, stage}))
}

async function deliver(form: Form, id: string, stage: 'staff' | 'customer', mail: CreateEmailOptions) {
  const key = process.env.RESEND_API_KEY
  if (key && mail.subject && mail.from && cleanText(mail.subject, false) && cleanText(mail.from, false)) {
    const resend = new Resend(key)
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const {data, error} = await resend.emails.send(mail, {
          idempotencyKey: [form, id, stage].join('/'),
        })
        if (!error && data?.id) return
        if (error && error.statusCode && error.statusCode < 500) break
      } catch {
        // Retry an ambiguous transport failure once with the same key and body.
      }
    }
  }
  notificationFailure(form, id, stage)
}

export function notifyContact(data: Contact, id: string) {
  const configured = process.env.EMAIL_FROM?.trim()
  const from = !configured || configured.toLowerCase().includes('notifications@signatureluxeevents.com')
    ? 'Signature Luxe <info@signatureluxeevents.com>' : configured
  return deliver('contact', id, 'staff', {
    from, replyTo: data.email, to: 'info@signatureluxeevents.com',
    subject: 'Contact Form: ' + data.subject,
    html: `
      <h2>New Contact Form Submission</h2>
      <p><strong>Name:</strong> ${escapeHtml(data.name)}</p>
      <p><strong>Email:</strong> ${escapeHtml(data.email)}</p>
      <p><strong>Phone:</strong> ${escapeHtml(data.phone || 'Not provided')}</p>
      <p><strong>Subject:</strong> ${escapeHtml(data.subject)}</p>
      <p><strong>Message:</strong></p><p>${lines(data.message)}</p>
    `,
  })
}

export async function notifyQuote(data: QuoteFormData, insertedQuote: Receipt,
  calculation: QuoteCalculationResult, limited: boolean) {
  const {distanceMiles, priceBreakdown, distanceCalculationStatus, distanceCalculationMessage} = calculation
  const adminAppOrigin = getAdminAppOrigin()
  const publicSiteOrigin = getPublicSiteOrigin()
  const adminQuoteUrl = `${adminAppOrigin}/admin/quotes/${insertedQuote.id}`
  const adminDashboardUrl = `${adminAppOrigin}/admin`

  const safeQuoteNumber = escapeHtml(insertedQuote.quote_number || 'Pending')
  const safeCustomerName = escapeHtml(data.customer_name)
  const safeEmail = escapeHtml(data.email)
  const safePhone = escapeHtml(data.phone)
  const safeEventDate = escapeHtml(data.event_date)
  const safeEventType = escapeHtml(data.event_type)
  const safeStartTime = escapeHtml(data.event_start_time)
  const safeEndTime = escapeHtml(data.event_end_time)
  const safeEventAddress = escapeHtml(data.event_address)
  const safeCity = escapeHtml(data.city)
  const safeState = escapeHtml(data.state)
  const safeZipCode = escapeHtml(data.zip_code)
  const safeDistanceMessage = distanceCalculationMessage ? escapeHtml(distanceCalculationMessage) : ''
  const safeAdditionalNotes = data.additional_notes ? lines(data.additional_notes) : ''
  const safeAdminQuoteUrl = escapeHtml(adminQuoteUrl)
  const safeAdminDashboardUrl = escapeHtml(adminDashboardUrl)

  await deliver('quote', insertedQuote.id, 'staff', {
    from: 'Signature Luxe Events & Amenities <info@signatureluxeevents.com>',
    replyTo: 'info@signatureluxeevents.com',
    to: 'info@signatureluxeevents.com',
    subject: `New Quote Request: ${insertedQuote.quote_number} - ${data.customer_name}`,
    html: `
      <h2>New Quote Request Received</h2>
      <p><strong>Quote Number:</strong> ${safeQuoteNumber}</p>
      <hr />
      <h3>Customer Information</h3>
      <p><strong>Name:</strong> ${safeCustomerName}</p>
      <p><strong>Email:</strong> ${safeEmail}</p>
      <p><strong>Phone:</strong> ${safePhone}</p>
      <hr />
      <h3>Event Details</h3>
      <p><strong>Date:</strong> ${safeEventDate}</p>
      ${limited ? '<p style="color: #7c3aed;"><strong>REQUEST ON BLOCKED OR LIMITED DATE:</strong> Review calendar commitments before sending this quote.</p>' : ''}
      <p><strong>Type:</strong> ${safeEventType}</p>
      <p><strong>Guest Count:</strong> ${data.guest_count}</p>
      <p><strong>Time:</strong> ${safeStartTime} - ${safeEndTime}</p>
      <hr />
      <h3>Location</h3>
      <p><strong>Address:</strong> ${safeEventAddress}</p>
      <p><strong>City:</strong> ${safeCity}, ${safeState} ${safeZipCode}</p>
      <p><strong>Calculated Driving Distance:</strong> ${distanceMiles.toFixed(1)} miles</p>
      ${distanceCalculationStatus === 'fallback' ? `<p><strong>Distance Notice:</strong> ${safeDistanceMessage}</p>` : ''}
      <hr />
      <h3>Site Utilities</h3>
      <p><strong>Power Available:</strong> ${data.has_power ? 'Yes' : 'No'}</p>
      <p><strong>Water Available:</strong> ${data.has_water ? 'Yes' : 'No'}</p>
      ${data.additional_notes ? `<p><strong>Additional Notes:</strong> ${safeAdditionalNotes}</p>` : ''}
      <hr />
      <h3>Calculated Pricing</h3>
      ${priceBreakdown.extra_hours_fee ? `<p><strong>Additional Event Hours:</strong> $${priceBreakdown.extra_hours_fee.toFixed(2)}</p>` : ''}
      <p><strong>Base Price:</strong> $${priceBreakdown.base_price.toFixed(2)}</p>
      ${priceBreakdown.travel_fee > 0 ? `<p><strong>Travel Fee:</strong> $${priceBreakdown.travel_fee.toFixed(2)}</p>` : ''}
      ${priceBreakdown.utility_fee > 0 ? `<p><strong>Utility Fee:</strong> $${priceBreakdown.utility_fee.toFixed(2)}</p>` : ''}
      ${priceBreakdown.after_hours_fee > 0 ? `<p><strong>After Hours Fee:</strong> $${priceBreakdown.after_hours_fee.toFixed(2)}</p>` : ''}
      <p><strong>Service Subtotal:</strong> $${priceBreakdown.subtotal.toFixed(2)}</p>
      <p><strong>Michigan Sales Tax (${(priceBreakdown.tax_rate * 100).toFixed(0)}%):</strong> $${priceBreakdown.sales_tax_amount.toFixed(2)}</p>
      <p><strong>Total Including Sales Tax:</strong> $${priceBreakdown.total_price.toFixed(2)}</p>
      <p><strong>Deposit (${priceBreakdown.deposit_percentage.toFixed(0)}%):</strong> $${priceBreakdown.deposit_amount.toFixed(2)}</p>
      <p><strong>Final Balance:</strong> $${priceBreakdown.final_balance.toFixed(2)}</p>
      <hr />
      <h3>Admin Links</h3>
      <p><a href="${safeAdminQuoteUrl}" target="_blank" rel="noopener noreferrer">Open this quote request</a></p>
      <p><a href="${safeAdminDashboardUrl}" target="_blank" rel="noopener noreferrer">Open admin dashboard</a></p>
    `,
  })

  const customerConfirmation = quoteRequestConfirmationTemplate({
    customerName: data.customer_name,
    quoteNumber: insertedQuote.quote_number || 'Pending',
    eventDate: data.event_date,
    eventLocation: `${data.city}, ${data.state}`,
    businessPhoneDisplay: '(517) 295-0107',
    businessPhoneHref: '+15172950107',
    contactUrl: `${publicSiteOrigin}/contact`,
  })


  await deliver('quote', insertedQuote.id, 'customer', {
    from: 'Signature Luxe Events & Amenities <info@signatureluxeevents.com>',
    replyTo: 'info@signatureluxeevents.com',
    to: data.email.trim().toLowerCase(),
    subject: `We received your quote request (${insertedQuote.quote_number})`,
    html: customerConfirmation.html,
    text: customerConfirmation.text,
  })
}
