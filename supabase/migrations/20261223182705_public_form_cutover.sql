-- Apply only after all public traffic uses the server-side RPCs.
alter table public.contact_submissions enable row level security;
alter table public.quote_requests enable row level security;
drop policy if exists "Allow anonymous inserts on contact_submissions" on public.contact_submissions;
drop policy if exists "Allow authenticated reads on contact_submissions" on public.contact_submissions;
drop policy if exists "Allow anonymous inserts" on public.quote_requests;
drop policy if exists "Allow public quote request inserts" on public.quote_requests;
drop policy if exists "Allow authenticated reads" on public.quote_requests;
revoke all on public.contact_submissions, public.quote_requests from public, anon, authenticated;
grant select, insert, update, delete on public.quote_requests to service_role;
grant select, insert on public.contact_submissions to service_role;

-- The authenticated admin pricing endpoint uses service_role. Preserve public reads.
drop policy if exists "Allow authenticated updates on pricing_settings" on public.pricing_settings;
revoke insert, update, delete, truncate, references, trigger on public.pricing_settings
  from public, anon, authenticated;
grant select, insert, update on public.pricing_settings to service_role;
