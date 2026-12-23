create table public.public_form_receipts (
  form text not null check (form in ('contact', 'quote')),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  primary key (form, digest)
);
create index public_form_receipts_expiry on public.public_form_receipts (expires_at);
alter table public.public_form_receipts enable row level security;
revoke all on public.public_form_receipts from public, anon, authenticated;
grant select, insert, update, delete on public.public_form_receipts to service_role;
grant select, insert on public.contact_submissions, public.quote_requests to service_role;

-- A failed inquiry insert also rolls back the receipt. Do not catch exceptions here.
create function public.public_form_submit(
  p_form text, p_hash text, p_payload jsonb, p_window_seconds integer default 600
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  record_id uuid;
  number_assigned text;
begin
  if p_window_seconds is null or p_window_seconds not between 1 and 86400 then
    raise exception 'Invalid duplicate interval';
  end if;

  insert into public.public_form_receipts as r (form, digest, expires_at)
    values (p_form, p_hash, clock_timestamp() + make_interval(secs => p_window_seconds))
    on conflict (form, digest) do update set expires_at = excluded.expires_at
    where r.expires_at <= clock_timestamp();
  if not found then
    return jsonb_build_object('duplicate', true);
  end if;

  if p_form = 'contact' then
    insert into public.contact_submissions (name, email, phone, subject, message)
      values (p_payload->>'name', p_payload->>'email', p_payload->>'phone',
              p_payload->>'subject', p_payload->>'message')
      returning id into record_id;
  else
    -- Serialize the existing count-based quote number trigger between public writers.
    perform pg_advisory_xact_lock(714109, 1);
    insert into public.quote_requests (
      customer_name, phone, email, event_date,
      event_type, guest_count, event_address, city,
      state, zip_code, event_start_time, event_end_time,
      has_power, has_water, additional_notes, distance_miles,
      base_price, travel_fee, utility_fee, after_hours_fee,
      cleaning_fee, damage_waiver_fee, rush_booking_fee, subtotal,
      discount_amount, pretax_total, taxable_amount, tax_rate,
      sales_tax_amount, total_price, deposit_percentage, deposit_amount,
      final_balance, calculated_breakdown, needs_manual_distance_review,
      status, agreement_status, deposit_status
    )
    select
      q.customer_name, q.phone, q.email, q.event_date,
      q.event_type, q.guest_count, q.event_address, q.city,
      q.state, q.zip_code, q.event_start_time, q.event_end_time,
      q.has_power, q.has_water, q.additional_notes, q.distance_miles,
      q.base_price, q.travel_fee, q.utility_fee, q.after_hours_fee,
      q.cleaning_fee, q.damage_waiver_fee, q.rush_booking_fee, q.subtotal,
      q.discount_amount, q.pretax_total, q.taxable_amount, q.tax_rate,
      q.sales_tax_amount, q.total_price, q.deposit_percentage, q.deposit_amount,
      q.final_balance, q.calculated_breakdown, q.needs_manual_distance_review,
      'pending_review', 'not_sent', 'due'
    from jsonb_populate_record(null::public.quote_requests, p_payload) q
    returning id, quote_number into record_id, number_assigned;
  end if;

  update public.public_form_receipts
    set expires_at = clock_timestamp() + make_interval(secs => p_window_seconds)
    where form = p_form and digest = p_hash;
  delete from public.public_form_receipts where ctid in (
    select ctid from public.public_form_receipts where expires_at <= clock_timestamp()
    order by expires_at limit 32 for update skip locked
  );
  return jsonb_build_object('duplicate', false, 'id', record_id, 'quote_number', number_assigned);
end;
$$;
revoke all on function public.public_form_submit(text,text,jsonb,integer) from public, anon, authenticated;
grant execute on function public.public_form_submit(text,text,jsonb,integer) to service_role;
