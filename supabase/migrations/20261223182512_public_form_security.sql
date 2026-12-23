-- Service-only rolling counters. No plaintext IP, email or form data.
create table public.public_form_limits (
  form text not null check (form in ('contact', 'quote')),
  kind text not null check (kind in ('ip', 'email')),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  hits timestamptz[] not null default '{}',
  expires_at timestamptz not null,
  primary key (form, kind, digest)
);
create index public_form_limits_expiry on public.public_form_limits (expires_at);
alter table public.public_form_limits enable row level security;
revoke all on public.public_form_limits from public, anon, authenticated;
grant select, insert, update, delete on public.public_form_limits to service_role;

create function public.public_form_rate(p_form text, p_kind text, p_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  moment timestamptz;
  recent timestamptz[];
begin
  insert into public.public_form_limits (form, kind, digest, expires_at)
  values (p_form, p_kind, p_hash, clock_timestamp() + interval '15 minutes')
  on conflict (form, kind, digest) do update set digest = excluded.digest
  returning hits into recent;

  -- The upsert holds the row lock through this transaction, including first use.
  moment := clock_timestamp();
  recent := array(select t from unnest(recent) t where t > moment - interval '15 minutes');
  delete from public.public_form_limits where ctid in (
    select ctid from public.public_form_limits
    where expires_at <= moment and (form, kind, digest) <> (p_form, p_kind, p_hash)
    order by expires_at limit 32 for update skip locked
  );
  if cardinality(recent) >= (case when p_kind = 'ip' then 5 else 3 end) then
    return false;
  end if;
  update public.public_form_limits
    set hits = array_append(recent, moment), expires_at = moment + interval '15 minutes'
    where form = p_form and kind = p_kind and digest = p_hash;
  return true;
end;
$$;
revoke all on function public.public_form_rate(text,text,text) from public, anon, authenticated;
grant execute on function public.public_form_rate(text,text,text) to service_role;
