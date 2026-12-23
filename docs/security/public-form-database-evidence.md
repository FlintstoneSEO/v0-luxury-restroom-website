# Public form database evidence

## Read-only audit before implementation

The connected Signature Luxe Events & Amenities Supabase project's PostgreSQL catalogs were inspected on 2026-12-23. No customer rows, secrets or token values were requested. No remote write, test submission, migration or production role simulation was performed.

- High risk. Both inquiry tables have RLS but anon and authenticated roles have SELECT, INSERT, UPDATE and DELETE grants. The PUBLIC insert policies use WITH CHECK (true). quote_requests has an extra permissive anon policy called “Allow public quote request inserts” absent from the repository chain. Either policy alone permits insertion. Data API reachability was not probed.
- High risk. Both inquiry SELECT policies check authenticated role only. pricing_settings has public SELECT and role-wide authenticated UPDATE. The application writes prices through app/api/admin/pricing/route.ts using requireAdminUser and createAdminClient. No public price mutation is needed.
- quote_options, quote_approval_tokens, quote_status_history, quote_link_events and admin_users had RLS with no policies, despite CRUD grants. availability_blocks had RLS and service-only CRUD. availability_requests was absent, consistent with 20260731013417. No matching views or definer routines were found by scanning public view definitions and public function source for the two inquiry table names and pricing_settings. This cannot rule out dynamic SQL or other schemas.
- The deployed quote insert triggers include set_quote_number and enforce_quote_event_date_availability_trigger. The source chain uses count plus one to number quotes. Preserve the triggers and server-calculated fields. Existing approved, signed, paid, booked and test records must never change as a side effect of a public submission.

Reviewed [Supabase changes](https://supabase.com/changelog.md), [Data API security](https://supabase.com/docs/guides/api/securing-your-api) and [function privileges](https://supabase.com/docs/guides/database/functions). Use invoker functions with an empty search path, service-only execute grants, explicit table permissions and RLS.

## Phase 5

20261223182512_public_form_security.sql stores keyed digests only. A primary-key upsert locks one form, kind and digest until commit. The RPC keeps at most five IP or three verified email timestamps in the rolling 15 minute interval. Denials do not extend the window. Up to 32 expired rows are removed per call using an expiry index. Idle physical deletion requires an external schedule. pg_cron was absent in the inspected project.

Baseline npm run test:migration passed all six tests across three files. After the rate migration the migration-chain test passed with 21 migrations, including rolling expiry, isolation, denial and cleanup. Supabase CLI 2.110.0 db advisors --local could not connect to a local PostgreSQL service. The repository PGlite tests provide execution evidence with managed schema stubs. They do not test a live PostgREST endpoint or independent PostgreSQL sessions.

## Phase 7

20261223182622_public_form_submit.sql reserves a keyed digest by primary key and inserts an inquiry within the same transaction. Receipt conflicts can replace only expired rows. A failed insertion rolls back the reservation, and the RPC returns no record identifiers for duplicates. The quote INSERT enumerates columns and sets pending_review, not_sent and due itself. It cannot set internal notes, approval fields or test flags. The transaction lock serializes public quote number generation. Other writers such as admin test inserts do not participate in this lock. A numbering conflict from another writer or a historical numbering gap remains a database error and rolls back the entire submission.

The 22-file chain passed. Assertions cover a failed insert followed by a successful retry, five matching contact submissions yielding one record, Unicode persistence, expired receipt reuse, a distinct second event, quote number generation, protected fields, total and manual review. Promise.all queues concurrent callers on a single PGlite instance. True cross-session contention remains a staging check.

## Phase 8

20261223182705_public_form_cutover.sql removes the observed insert, read and pricing update policies and revokes browser role access to inquiries and pricing writes. Public pricing reads remain. The historical availability table is already absent. No policy or privilege changes were made to unrelated tables.

npm run test:migration passed six tests in three files with all 23 migrations. tests/migration-chain.test.ts replays the chain with Supabase role stubs, simulates prior grants and the extra live quote policy just before cutover, and invokes tests/public-form-db.ts. Both anon and authenticated failed direct insert and select attempts on inquiry, counter and receipt tables and failed RPC execution and pricing updates. Public pricing reads, service-role submission and administrative quote and pricing updates succeeded. Targeted ESLint passed on both test files.

## Deployment gates

1. On an isolated Supabase branch, replay all migrations, check security advisors and confirm the actual Data API denies browser writes. In separate sessions with synthetic data, race identical digests and verify one accepted receipt and one inquiry. Race six IP checks and four email checks per key. Expect five and three successful responses respectively. Verify distinct quote numbers for simultaneous distinct events. Confirm email only with a mock or isolated sink.
2. After approval, release the first two additive migrations separately from the final ACL migration. Do not push all pending migrations together against the old application. Switch traffic to the guarded app, retire stale endpoints and apply cutover immediately. Until cutover, direct insertion remains possible. Recheck effective grants and policies, server submission, price reads and authenticated admin updates. Roll back to a guarded version using the same service RPCs. If unavailable, pause intake while repairing server code. Do not restore public writes.
3. For predictable idle cleanup, schedule this SQL hourly under a restricted operational account with permission to delete expired rows. Do not assume the extension or scheduler already exists. Without a schedule expired digests can persist during idle periods, but no longer affect decisions.

```sql
delete from public.public_form_limits where expires_at <= now();
delete from public.public_form_receipts where expires_at <= now();
```
