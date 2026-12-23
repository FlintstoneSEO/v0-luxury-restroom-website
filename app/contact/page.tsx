"use client"

import Link from "next/link"
import { Mail, MapPin, Clock, ArrowRight, CheckCircle, Phone } from "lucide-react"
import { Header } from "@/components/layout/header"
import { Footer } from "@/components/layout/footer"
import { HeroSection } from "@/components/hero-section"
import { CTASection } from "@/components/cta-section"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { submitContactForm } from "@/app/actions/contact"
import footer from "@/content/site/footer.json"

import { Honeypot } from '@/components/security/honeypot'
import { usePublicForm } from '@/components/security/use-public-form'

export default function ContactPage() {
  const { state, onSubmit, isPending, disabled, verification, feedback } = usePublicForm('contact', submitContactForm)

  return (
    <>
      <Header />
      <main id="public-content" tabIndex={-1} className="estate-public">
        {/* Hero */}
        <HeroSection
          variant="page"
          eyebrow="Contact Us"
          title="Get in Touch"
          description="Have questions about our luxury restroom trailers or want to discuss your event? We&apos;d love to hear from you."
          primaryCta={{ text: "Request Availability", href: "/request-quote" }}
        />

        {/* Contact Section */}
        <section className="py-20 md:py-28 bg-white">
          <div className="container mx-auto px-4 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-2">
              {/* Contact Info */}
              <div>
                <h2 className="text-3xl font-serif font-semibold tracking-tight text-navy md:text-4xl">
                  Contact Information
                </h2>
                <p className="mt-4 text-lg text-muted-foreground leading-relaxed">
                  Reach out to us directly or fill out the form and we&apos;ll get 
                  back to you as soon as possible.
                </p>

                <div className="mt-10 space-y-8">
                  {/* Phone */}
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-full bg-gold/20 flex items-center justify-center shrink-0">
                      <Phone className="w-5 h-5 text-navy" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-navy">Phone</h3>
                      <a
                        href="tel:+15172950107"
                        className="text-muted-foreground hover:text-navy transition-colors"
                      >
                        (517) 295-0107
                      </a>
                    </div>
                  </div>

                  {/* Email */}
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-full bg-gold/20 flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5 text-navy" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-navy">Email</h3>
                      <a
                        href="mailto:info@signatureluxeevents.com"
                        className="wrap-anywhere text-muted-foreground hover:text-navy transition-colors"
                      >
                        info@signatureluxeevents.com
                      </a>
                    </div>
                  </div>

                  {/* Location */}
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-full bg-gold/20 flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5 text-navy" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-navy">Location</h3>
                      <p className="text-muted-foreground">Lansing, MI</p>
                      <p className="text-base md:text-lg text-muted-foreground mt-1 leading-relaxed">
                        Serving Mid-Michigan and communities within a 2-hour radius
                      </p>
                    </div>
                  </div>

                  {/* Hours */}
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-full bg-gold/20 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5 text-navy" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-navy">Business Hours</h3>
                      <div className="text-muted-foreground space-y-1 mt-1">
                        {footer.hours.map((hours) => <p key={hours}>{hours}</p>)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Links */}
                <div className="mt-12 p-6 bg-cream rounded-xl">
                  <h3 className="font-semibold text-navy mb-4">
                    Looking to book a restroom trailer?
                  </h3>
                  <p className="text-muted-foreground text-base md:text-lg mb-4 leading-relaxed">
                    Use our availability form for the fastest response on quotes 
                    and reservations.
                  </p>
                  <Button asChild className="bg-navy hover:bg-navy/90 text-white">
                    <Link href="/request-quote">
                      Request Availability
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>

              {/* Contact Form */}
              <div className="bg-cream rounded-2xl p-8 lg:p-10">
                <h2 className="text-2xl font-serif font-semibold text-navy mb-6">
                  Send Us a Message
                </h2>

                {state.success ? (
                  <div ref={feedback} tabIndex={-1} role="status" className="text-center py-12 scroll-mt-32">
                    <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-green-100 flex items-center justify-center">
                      <CheckCircle className="w-8 h-8 text-green-600" />
                    </div>
                    <h3 className="text-xl font-semibold text-navy mb-2">
                      Message Sent!
                    </h3>
                    <p className="text-muted-foreground">
                      Thank you for reaching out. We&apos;ll get back to you as soon 
                      as possible.
                    </p>
                  </div>
                ) : (
                  <form aria-busy={isPending} method="post" onSubmit={onSubmit} className="space-y-6">
                    <Honeypot />
                    {state.message && !state.success && (
                      <div ref={feedback} tabIndex={-1} role="alert" className="scroll-mt-32 p-4 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-red-800 font-medium">{state.message}</p>
                      </div>
                    )}

                    <div className="grid gap-6 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="name">Name *</FieldLabel>
                        <Input
                          id="name" aria-invalid={!!state.errors?.name} aria-describedby={state.errors?.name ? "name-error" : undefined}
                          name="name"
                          maxLength={100}
                          required
                          placeholder="Your name"
                        />
                        {state.errors?.name && (
                          <p id="name-error" className="text-sm text-red-800 mt-1">{state.errors.name[0]}</p>
                        )}
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="email">Email *</FieldLabel>
                        <Input
                          id="email" aria-invalid={!!state.errors?.email} aria-describedby={state.errors?.email ? "email-error" : undefined}
                          name="email"
                          maxLength={254}
                          type="email"
                          required
                          placeholder="you@example.com"
                        />
                        {state.errors?.email && (
                          <p id="email-error" className="text-sm text-red-800 mt-1">{state.errors.email[0]}</p>
                        )}
                      </Field>
                    </div>

                    <Field>
                      <FieldLabel htmlFor="phone">Phone</FieldLabel>
                      <Input
                        id="phone" aria-invalid={!!state.errors?.phone} aria-describedby={state.errors?.phone ? "phone-error" : undefined}
                        name="phone"
                        maxLength={30}
                        type="tel"
                        placeholder="(555) 555-5555"
                      />
                      {state.errors?.phone && (
                        <p id="phone-error" className="text-sm text-red-800 mt-1">{state.errors.phone[0]}</p>
                      )}
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="subject">Subject *</FieldLabel>
                      <Input
                        id="subject" aria-invalid={!!state.errors?.subject} aria-describedby={state.errors?.subject ? "subject-error" : undefined}
                        name="subject"
                        maxLength={150}
                        required
                        placeholder="How can we help?"
                      />
                      {state.errors?.subject && (
                        <p id="subject-error" className="text-sm text-red-800 mt-1">{state.errors.subject[0]}</p>
                      )}
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="message">Message *</FieldLabel>
                      <Textarea
                        id="message" aria-invalid={!!state.errors?.message} aria-describedby={state.errors?.message ? "message-error" : undefined}
                        name="message"
                        maxLength={5000}
                        required
                        rows={5}
                        placeholder="Tell us more about your question or inquiry..."
                      />
                      {state.errors?.message && (
                        <p id="message-error" className="text-sm text-red-800 mt-1">{state.errors.message[0]}</p>
                      )}
                    </Field>

                    {verification}
                    <Button
                      type="submit"
                      size="lg"
                      className="w-full bg-navy hover:bg-navy/90 text-white"
                      disabled={disabled}
                    >
                      {isPending ? (
                        <>
                          <Spinner className="mr-2" />
                          Sending...
                        </>
                      ) : (
                        "Send Message"
                      )}
                    </Button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Service Area Statement */}
        <section className="py-16 bg-cream">
          <div className="container mx-auto px-4 lg:px-8">
            <p className="text-center text-muted-foreground max-w-3xl mx-auto">
              Providing luxury restroom trailer rentals throughout Lansing, East Lansing, 
              Okemos, Haslett, Grand Ledge, DeWitt, Holt, Mason, and surrounding 
              Mid-Michigan communities.
            </p>
          </div>
        </section>

        {/* Final CTA */}
        <CTASection
          title="Ready to Reserve a Luxury Restroom Trailer?"
          description="Check availability for your date and receive a custom proposal."
          ctaText="Request Availability"
          ctaHref="/request-quote"
          variant="navy"
        />
      </main>
      <Footer />
    </>
  )
}
