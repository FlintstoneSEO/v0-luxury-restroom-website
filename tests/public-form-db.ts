import { expect } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';

export async function verifyRateLimits(db: PGlite) {
  await db.exec('set role service_role');
  const hit = async (kind: string, form = 'quote') => (
    await db.query<{ok: boolean}>(
      "select public.public_form_rate($1,$2,repeat('a',64)) as ok", [form, kind],
    )
  ).rows[0].ok;
  expect(await Promise.all(Array.from({length: 6}, () => hit('ip'))))
    .toEqual([true, true, true, true, true, false]);
  expect(await hit('ip', 'contact')).toBe(true);
  expect(await Promise.all(Array.from({length: 4}, () => hit('email'))))
    .toEqual([true, true, true, false]);
  await db.exec(`
    update public.public_form_limits set hits[1] = now() - interval '16 minutes';
    update public.public_form_limits set expires_at = now() - interval '1 second' where form='contact';
  `);
  expect(await hit('email')).toBe(true);
  expect(await hit('email')).toBe(false);
  expect((await db.query("select 1 from public.public_form_limits where form='contact'")).rows).toHaveLength(0);
  await db.exec('reset role');
}

export async function verifySubmission(db: PGlite) {
  await db.exec('set role service_role');
  const submit = async (form: string, hash: string, payload: object) => (
    await db.query<{receipt: { duplicate: boolean; id?: string; quote_number?: string }}>(
      'select public.public_form_submit($1,repeat($2,64),$3::jsonb,600) as receipt',
      [form, hash, JSON.stringify(payload)],
    )
  ).rows[0].receipt;
  const contact = { name: 'Ana', email: 'ana@example.test', subject: 'Hola', message: '¡Hola!' };
  await expect(submit('contact', 'b', {})).rejects.toThrow(/not-null/);
  const results = await Promise.all(Array.from({length: 5}, () => submit('contact', 'b', contact)));
  expect(results.filter(result => result.id)).toHaveLength(1);
  expect(results.filter(result => result.duplicate)).toHaveLength(4);
  expect((await db.query('select message from public.contact_submissions')).rows).toEqual([{ message: '¡Hola!' }]);
  await db.exec("update public.public_form_receipts set expires_at = now() - interval '1 minute'");
  expect((await submit('contact', 'b', contact)).duplicate).toBe(false);
  const quote = {
    customer_name: 'Ana', phone: '5555555555', email: contact.email, event_date: '2036-01-01',
    event_type: 'Wedding', guest_count: 10, event_address: '100 Test St', city: 'Lansing',
    state: 'MI', zip_code: '48906', event_start_time: '12:00', event_end_time: '16:00',
    has_power: true, has_water: false, subtotal: 1000, discount_amount: 0, pretax_total: 1000,
    cleaning_fee: 0, damage_waiver_fee: 0, rush_booking_fee: 0, taxable_amount: 1000, tax_rate: 0.06,
    sales_tax_amount: 60, deposit_percentage: 0.5, deposit_amount: 530, total_price: 1060,
    needs_manual_distance_review: true, calculated_breakdown: {total_price: 1060},
    status: 'booked', internal_notes: 'ignored', is_test_quote: true,
  };
  expect((await submit('quote', 'b', quote)).quote_number).toMatch(/^SL-/);
  expect(await submit('quote', 'b', quote)).toEqual({duplicate: true});
  expect((await db.query(`select status, agreement_status, deposit_status, total_price::int as total,
    needs_manual_distance_review, internal_notes, is_test_quote from public.quote_requests`)).rows)
    .toEqual([{status: 'pending_review', agreement_status: 'not_sent', deposit_status: 'due',
      total: 1060, needs_manual_distance_review: true, internal_notes: null, is_test_quote: false}]);
  expect((await submit('quote', 'c', {...quote, event_date: '2036-02-02'})).id).toBeTruthy();
  await db.exec('reset role');
}

// Model the broad grants and additional policy observed in the connected catalog.
export async function seedPriorPermissions(db: PGlite) {
  await db.exec(`
    grant all on public.contact_submissions, public.quote_requests, public.pricing_settings
      to anon, authenticated;
    create policy "Allow public quote request inserts" on public.quote_requests
      for insert to anon with check (true);
  `);
}

export async function verifyCutover(db: PGlite) {
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role);
    for (const table of ['quote_requests', 'contact_submissions', 'public_form_limits', 'public_form_receipts']) {
      await expect(db.exec('insert into public.' + table + ' default values')).rejects.toThrow(/permission denied/);
      await expect(db.exec('select * from public.' + table)).rejects.toThrow(/permission denied/);
    }
    await expect(db.exec("select public.public_form_rate('contact','ip',repeat('f',64))"))
      .rejects.toThrow(/permission denied/);
    await expect(db.exec("select public.public_form_submit('contact',repeat('f',64),'{}')"))
      .rejects.toThrow(/permission denied/);
    await expect(db.exec('update public.pricing_settings set setting_value = 0')).rejects.toThrow(/permission denied/);
    expect((await db.query('select 1 from public.pricing_settings limit 1')).rows).toHaveLength(1);
    await db.exec('reset role');
  }
  await db.exec(`
    set role service_role;
    update public.pricing_settings set setting_value = setting_value;
    update public.quote_requests set status = 'under_review';
    reset role;
  `);
  expect((await db.query("select 1 from public.quote_requests where status = 'under_review'")).rows).toHaveLength(2);
  expect((await db.query(`select 1 from pg_policies where schemaname='public'
    and tablename in ('contact_submissions','quote_requests')`)).rows).toHaveLength(0);
}
