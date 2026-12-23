'use client';

import { useState, useEffect, useRef } from 'react';
import { submitQuoteRequest } from '@/app/actions/quote-request';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Field, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { CheckCircle, User, Calendar, MapPin, Clock, Zap } from 'lucide-react';
import { Autocomplete, useJsApiLoader } from '@react-google-maps/api';
import { EVENT_TYPES } from '@/lib/types/quote';
import { AvailabilityDatePicker } from '@/components/availability-date-picker';

import { Honeypot } from '@/components/security/honeypot'
import { usePublicForm } from '@/components/security/use-public-form'

interface QuoteRequestFormProps {
  onSuccess?: (quoteNumber: string) => void;
}

export default function QuoteRequestForm({ onSuccess }: QuoteRequestFormProps) {
  const { state, onSubmit, isPending, disabled, verification, feedback } = usePublicForm('quote', submitQuoteRequest);
  const [hasPower, setHasPower] = useState<string>('');
  const [hasWater, setHasWater] = useState<string>('');
  const [eventType, setEventType] = useState<string>('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateCode, setStateCode] = useState('MI');
  const [zipCode, setZipCode] = useState('');
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const { isLoaded: mapsLoaded, loadError: mapsLoadError } = useJsApiLoader({
    id: 'google-places-script',
    googleMapsApiKey: mapsApiKey,
    libraries: ['places'],
  });

  useEffect(() => {
    if (state.success && state.quoteNumber && onSuccess) {
      onSuccess(state.quoteNumber);
    }
  }, [state.success, state.quoteNumber, onSuccess]);

  const handlePlaceChanged = () => {
    const place = autocompleteRef.current?.getPlace();
    if (!place?.address_components) return;

    let streetNumber = '';
    let route = '';
    let locality = '';
    let region = '';
    let postal = '';

    place.address_components.forEach((component) => {
      const types = component.types;
      if (types.includes('street_number')) streetNumber = component.long_name;
      if (types.includes('route')) route = component.long_name;
      if (types.includes('locality')) locality = component.long_name;
      if (types.includes('administrative_area_level_1')) region = component.short_name;
      if (types.includes('postal_code')) postal = component.long_name;
    });

    const streetAddress = [streetNumber, route].filter(Boolean).join(' ').trim();
    if (streetAddress) setAddress(streetAddress);
    if (locality) setCity(locality);
    if (region) setStateCode(region);
    if (postal) setZipCode(postal);
  };

  if (state.success) {
    return (
      <div ref={feedback} tabIndex={-1} role="status" className="text-center py-12 scroll-mt-32">
        <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-green-100 ring-4 ring-gold/20 flex items-center justify-center">
          <CheckCircle className="w-8 h-8 text-green-600" />
        </div>
        <h3 className="text-2xl font-serif font-semibold text-navy mb-2">
          Quote Request Received!
        </h3>
        {state.quoteNumber && (
          <p className="text-lg font-medium text-gold-text mb-4">
            Quote Number: {state.quoteNumber}
          </p>
        )}
        <p className="text-muted-foreground max-w-md mx-auto">
          Thank you for your interest in Signature Luxe. We&apos;ll review your event details and send
          you a custom proposal within 1-2 business days.
        </p>
      </div>
    );
  }

  return (
    <form aria-busy={isPending} method="post" onSubmit={onSubmit} className="space-y-8">
      <Honeypot />
      {state.message && !state.success && (
        <div ref={feedback} tabIndex={-1} role="alert" className="scroll-mt-32 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-800 font-medium">{state.message}</p>
        </div>
      )}

      {/* Section 1: Contact Information */}
      <div className="space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-gold/30">
          <span className='rounded-full bg-gold/30 p-2'><User className="h-7 w-7 text-gold-text" /></span>
          <h3 className="text-lg font-semibold text-navy">Contact Information</h3>
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="customer_name">Full Name *</FieldLabel>
            <Input
              id="customer_name" aria-invalid={!!state.errors?.customer_name} aria-describedby={state.errors?.customer_name ? "customer_name-error" : undefined}
              name="customer_name"
              maxLength={100}
              minLength={2}
              required
              placeholder="John Smith"
            />
            {state.errors?.customer_name && (
              <p id="customer_name-error" className="text-sm text-red-800 mt-1">{state.errors.customer_name[0]}</p>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="phone">Phone Number *</FieldLabel>
            <Input
              id="phone" aria-invalid={!!state.errors?.phone} aria-describedby={state.errors?.phone ? "phone-error" : undefined}
              name="phone"
              maxLength={30}
              minLength={10}
              pattern="(?:\D*\d){10,}\D*"
              title="Enter a phone number with at least 10 digits"
              type="tel"
              required
              placeholder="(555) 555-5555"
            />
            {state.errors?.phone && (
              <p id="phone-error" className="text-sm text-red-800 mt-1">{state.errors.phone[0]}</p>
            )}
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="email">Email Address *</FieldLabel>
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

      {/* Section 2: Event Details */}
      <div className="space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-gold/30">
          <span className='rounded-full bg-gold/30 p-2'><Calendar className="h-7 w-7 text-gold-text" /></span>
          <h3 className="text-lg font-semibold text-navy">Event Details</h3>
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="event_date">Event Date *</FieldLabel>
            <AvailabilityDatePicker
              name="event_date"
              error={state.errors?.event_date?.[0]}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="event_type">Event Type *</FieldLabel>
            <Select name="event_type" required value={eventType} onValueChange={setEventType}>
              <SelectTrigger id="event_type" aria-invalid={!!state.errors?.event_type} aria-describedby={state.errors?.event_type ? "event_type-error" : undefined}>
                <SelectValue placeholder="Select event type" />
              </SelectTrigger>
              <SelectContent>
                {EVENT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {state.errors?.event_type && (
              <p id="event_type-error" className="text-sm text-red-800 mt-1">{state.errors.event_type[0]}</p>
            )}
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="guest_count">Expected Number of Guests *</FieldLabel>
          <Input
            id="guest_count" aria-invalid={!!state.errors?.guest_count} aria-describedby={state.errors?.guest_count ? "guest_count-error" : undefined}
            name="guest_count"
            type="number"
            required
            min="1"
            max="2147483647"
            placeholder="e.g., 150"
          />
          {state.errors?.guest_count && (
            <p id="guest_count-error" className="text-sm text-red-800 mt-1">{state.errors.guest_count[0]}</p>
          )}
        </Field>
      </div>

      {/* Section 3: Event Location */}
      <div className="space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-gold/30">
          <span className='rounded-full bg-gold/30 p-2'><MapPin className="h-7 w-7 text-gold-text" /></span>
          <h3 className="text-lg font-semibold text-navy">Event Location</h3>
        </div>
        
        <Field>
          <FieldLabel htmlFor="event_address">Street Address *</FieldLabel>
          {mapsApiKey && mapsLoaded && !mapsLoadError ? (
          // TODO: Migrate to Google's PlaceAutocompleteElement once the preferred React integration is finalized.
          <Autocomplete
            onLoad={(autocomplete) => { autocompleteRef.current = autocomplete; }}
            onPlaceChanged={handlePlaceChanged}
            options={{ componentRestrictions: { country: 'us' }, fields: ['address_components'], types: ['address'] }}
          >
            <Input
            id="event_address" aria-invalid={!!state.errors?.event_address} aria-describedby={state.errors?.event_address ? "event_address-error" : undefined}
            name="event_address"
            maxLength={500}
            minLength={3}
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="123 Main Street"
          />
          </Autocomplete>
        ) : (
          <Input
            id="event_address" aria-invalid={!!state.errors?.event_address} aria-describedby={state.errors?.event_address ? "event_address-error" : undefined}
            name="event_address"
            maxLength={500}
            minLength={3}
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="123 Main Street"
          />
        )}
        {(!mapsApiKey || mapsLoadError) && (
          <p className='mt-2 text-xs text-charcoal/70'>Address autocomplete is unavailable right now. Please enter address details manually.</p>
        )}
          {state.errors?.event_address && (
            <p id="event_address-error" className="text-sm text-red-800 mt-1">{state.errors.event_address[0]}</p>
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="city">City *</FieldLabel>
            <Input
              id="city" aria-invalid={!!state.errors?.city} aria-describedby={state.errors?.city ? "city-error" : undefined}
              name="city"
              maxLength={100}
              minLength={2}
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Detroit"
            />
            {state.errors?.city && (
              <p id="city-error" className="text-sm text-red-800 mt-1">{state.errors.city[0]}</p>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="state">State *</FieldLabel>
            <Input
              id="state" aria-invalid={!!state.errors?.state} aria-describedby={state.errors?.state ? "state-error" : undefined}
              name="state"
              maxLength={50}
              minLength={2}
              required
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              placeholder="MI"
            />
            {state.errors?.state && (
              <p id="state-error" className="text-sm text-red-800 mt-1">{state.errors.state[0]}</p>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="zip_code">ZIP Code *</FieldLabel>
            <Input
              id="zip_code" aria-invalid={!!state.errors?.zip_code} aria-describedby={state.errors?.zip_code ? "zip_code-error" : undefined}
              name="zip_code"
              maxLength={20}
              minLength={5}
              required
              value={zipCode}
              onChange={(e) => setZipCode(e.target.value)}
              placeholder="48000"
            />
            {state.errors?.zip_code && (
              <p id="zip_code-error" className="text-sm text-red-800 mt-1">{state.errors.zip_code[0]}</p>
            )}
          </Field>
        </div>
      </div>

      {/* Section 4: Event Timing */}
      <div className="space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-gold/30">
          <span className='rounded-full bg-gold/30 p-2'><Clock className="h-7 w-7 text-gold-text" /></span>
          <h3 className="text-lg font-semibold text-navy">Event Timing</h3>
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="event_start_time">Start Time *</FieldLabel>
            <Input 
              id="event_start_time" aria-invalid={!!state.errors?.event_start_time} aria-describedby={state.errors?.event_start_time ? "event_start_time-error" : undefined}
              name="event_start_time" 
              type="time" 
              required 
            />
            {state.errors?.event_start_time && (
              <p id="event_start_time-error" className="text-sm text-red-800 mt-1">{state.errors.event_start_time[0]}</p>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="event_end_time">End Time *</FieldLabel>
            <Input 
              id="event_end_time" aria-invalid={!!state.errors?.event_end_time} aria-describedby={state.errors?.event_end_time ? "event_end_time-error" : undefined}
              name="event_end_time" 
              type="time" 
              required 
            />
            {state.errors?.event_end_time && (
              <p id="event_end_time-error" className="text-sm text-red-800 mt-1">{state.errors.event_end_time[0]}</p>
            )}
          </Field>
        </div>
        <p className="text-sm text-muted-foreground">
          Note: Events extending past 10:00 PM may incur after-hours fees.
        </p>
      </div>

      {/* Section 5: Site Utilities */}
      <div className="space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-gold/30">
          <span className='rounded-full bg-gold/30 p-2'><Zap className="h-7 w-7 text-gold-text" /></span>
          <h3 className="text-lg font-semibold text-navy">Site Utilities</h3>
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="has_power">
              Is electrical power available within 100 feet of where the restroom trailer will be placed? *
            </FieldLabel>
            <p id="has_power-description" className="text-sm text-muted-foreground">
              We need access to a standard 120V electrical outlet on a dedicated 20-amp circuit.
            </p>
            <input type="hidden" name="has_power" value={hasPower === 'true' ? 'true' : 'false'} />
            <Select 
              required 
              value={hasPower} 
              onValueChange={setHasPower}
            >
              <SelectTrigger id="has_power" aria-invalid={!!state.errors?.has_power} aria-describedby={`has_power-description utilities-note${state.errors?.has_power ? " has_power-error" : ""}`}>
                <SelectValue placeholder="Select option" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="true">Yes</SelectItem>
                <SelectItem value="false">No</SelectItem>
                <SelectItem value="unsure">Unsure</SelectItem>
              </SelectContent>
            </Select>
            {state.errors?.has_power && (
              <p id="has_power-error" className="text-sm text-red-800 mt-1">{state.errors.has_power[0]}</p>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="has_water">
              Is a water source available within 50 feet of where the restroom trailer will be placed? *
            </FieldLabel>
            <p id="has_water-description" className="text-sm text-muted-foreground">
              A standard outdoor garden-hose spigot from a home, building, or other water supply is typically all we need.
            </p>
            <input type="hidden" name="has_water" value={hasWater === 'true' ? 'true' : 'false'} />
            <Select 
              required 
              value={hasWater} 
              onValueChange={setHasWater}
            >
              <SelectTrigger id="has_water" aria-invalid={!!state.errors?.has_water} aria-describedby={`has_water-description utilities-note${state.errors?.has_water ? " has_water-error" : ""}`}>
                <SelectValue placeholder="Select option" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="true">Yes</SelectItem>
                <SelectItem value="false">No</SelectItem>
                <SelectItem value="unsure">Unsure</SelectItem>
              </SelectContent>
            </Select>
            {state.errors?.has_water && (
              <p id="has_water-error" className="text-sm text-red-800 mt-1">{state.errors.has_water[0]}</p>
            )}
          </Field>
        </div>
        <p id="utilities-note" className="text-sm text-muted-foreground">
          Not sure? Select Unsure and our team can help determine what is needed for your location.
        </p>
        <p className="text-sm text-muted-foreground">
          If utilities are not available on-site, additional fees may apply for generator and/or water service.
        </p>
      </div>

      {/* Section 6: Additional Notes */}
      <div className="space-y-4">
        <Field>
          <FieldLabel htmlFor="additional_notes">
            Additional Notes or Special Requests
          </FieldLabel>
          <Textarea
            id="additional_notes" aria-invalid={!!state.errors?.additional_notes} aria-describedby={state.errors?.additional_notes ? "additional_notes-error" : undefined}
            name="additional_notes"
            maxLength={5000}
            rows={4}
            placeholder="Share any additional details about your event, venue access, special requirements..."
          />
          {state.errors?.additional_notes && (
            <p id="additional_notes-error" className="text-sm text-red-800 mt-1">{state.errors.additional_notes[0]}</p>
          )}
        </Field>
      </div>

      {/* Submit Button */}
      {verification}
      <Button
        type="submit"
        size="lg"
        className="w-full bg-navy hover:bg-navy/90 text-white border border-gold/30 shadow-sm text-base font-semibold"
        disabled={disabled}
      >
        {isPending ? (
          <>
            <Spinner className="mr-2" />
            Submitting Request...
          </>
        ) : (
          'Request Quote'
        )}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        By submitting this form, you agree to be contacted regarding your inquiry.
        <br />
        <span className="text-xs">* Required fields</span>
      </p>
    </form>
  );
}
