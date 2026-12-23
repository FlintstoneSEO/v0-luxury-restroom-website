# Public form protection and release checklist

**Release state** — Local implementation only. Production still has the direct write risk in the [audit](public-form-security-audit.md). No owner approval for deployment or provider migration. Use the entire branch, never an intermediate UI commit by itself.

## Submission contract

The root Next.js app owns /contact and /request-quote. Their actions and POST /api/quote-requests enter lib/security/public-form-guard.ts. The permanent /request-availability redirect remains, with the redundant action and form removed. No Astro form, standalone admin, token or existing quote mutation was added.

1. Limit JSON to 32 KiB in the stream. For actions cap the total UTF-8 field names and values at 32 KiB after Next decodes them. Retain framework body limits. Reject repeated form fields, files, unknown fields and populated company_website. Keep this trap hidden, untabbable and outside the accessibility tree.
2. Apply strict Zod types in validation.ts. Contact requires name (100), email (254), subject (150), message (5000), optional phone (30). Normalize email case, surrounding whitespace and line breaks. Keep quote date at least seven days ahead, validate calendar and clock values, positive whole guests and ten phone digits. For JSON use numbers and booleans, never strings for these fields. Include cf-turnstile-response and leave company_website empty. Consumers must now obtain a fresh quote widget token. The API retains ok and limitedAvailability on acceptance and never returns a private ID.
3. Count schema-valid, trap-clear attempts per form and normalized IP before Siteverify. Permit five per rolling 15 minutes. Only after verification count three per normalized email per form per rolling 15 minutes. This prevents unverified email lockouts. A person completing challenges could still consume another address's allowance. Denials do not extend the blocked counter. Shared networks may hit IP limits, and changing IPv6 addresses can evade individual IP limits. Monitor aggregate trends before tuning SQL and retry copy.
4. Verify once using [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) with a five-second timeout. Require success, exact configured hostname and the action contact or quote. Cloudflare enforces single use and five-minute expiry. Never retry the same token. Missing protection, unavailable counters or failed inserts fail closed. A network interruption after commit can leave receipt uncertain. Check the saved record before resubmitting.
5. Reuse the existing pricing, Maps fallback, manual distance review and availability checks. Hash the normalized customer fields including event details, excluding tokens, pricing and derived values. Case, canonical Unicode, whitespace and empty optional values are normalized for comparison only. Changes to substantive fields can yield new requests. Atomic public_form_submit claims a receipt and writes one mapped inquiry in the same transaction. Failed writes roll back the receipt. Duplicate window defaults to ten minutes. A retry also consumes applicable quotas.
6. Only newly persisted actions notify via Resend. Contact sends to info@signatureluxeevents.com with validated visitor Reply-To. Quote sends staff details and a branded customer confirmation independently. Preserve the JSON endpoint's original persistence-only behavior. The form emits public_form_accepted with form_type only after success. The existing Google tag sends it directly to G-WWK23290W0 on the production form hosts. GA4 counts it once per event and reports contact versus quote through the event-scoped Public form type dimension. Do not add a second GTM forwarding tag or mark clicks, form_start, form_submit or page views as lead conversions. Blocked analytics must never change a submission result.

## Cloudflare and Vercel setup

- In Cloudflare Turnstile create a Managed widget, enter only the actual form hosts (for example www.signatureluxeevents.com, plus apex only if it serves forms), and save the key pair separately. Use a separate widget and stable preview domain for staging. Do not authorize an entire shared hosting suffix. Permit https://challenges.cloudflare.com in script-src and frame-src if a CSP is used.
- In the public Next Vercel project's environment settings, scope values independently to Preview and Production. Set NEXT_PUBLIC_TURNSTILE_SITE_KEY before building. Store TURNSTILE_SECRET_KEY and PUBLIC_FORM_HASH_KEY as secrets. Generate a fresh random 32-byte value encoded as hex per environment, consistent across instances. Rotation resets quota and receipt identity. Set TURNSTILE_HOSTNAMES to comma-separated exact names without ports or schemes. Optional PUBLIC_FORM_DUPLICATE_SECONDS accepts 60 through 3600. Rebuild after changes.
- Verify Vercel system variables VERCEL=1 and VERCEL_ENV. Trust only a single valid [x-vercel-forwarded-for](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for) at that edge. Do not forward arbitrary client values. Confirm the actual ingress and any proxy preserve the intended address. Production outside this boundary fails closed. Development and unit tests outside Vercel share a loopback bucket.
- Keep NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, Google Maps keys, existing app origins, RESEND_API_KEY, EMAIL_PROVIDER and EMAIL_FROM scoped correctly. Use an isolated database and mocked mail for preview. Withhold the Resend key to prevent sends if no mock is available. This intentionally logs a delivery failure. Never use preview against production records or real inboxes. [Official test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) are for nonproduction only. Synthetic metadata may fail strict host or action matching. Use the separate managed preview widget for full validation without relaxing checks.

## Diagnostics and recovery

Review structured server logs by form and event. Restrict to operations staff, target seven days of retention and verify hosting and drain settings separately. No message bodies, customer addresses, tokens or keys are needed. Monitor spikes and zero accepted requests during expected traffic.

|Signal|Response|
|---|---|
|validation_failed or honeypot_triggered (400)|Check field names, autofill and lengths. Do not log the payload.|
|turnstile_verification_failed (403)|Retry the widget. Check script blocking, exact host and action.|
|rate_limit_exceeded (429)|Wait 15 minutes or use the phone alternative. Check shared IP routing.|
|duplicate_submission_detected (409)|Look up the original. Do not generate another notification.|
|security_service_unavailable (503)|Check environment scopes, edge header, Cloudflare availability, RPC grants and database health.|
|submission_accepted|Persistence succeeded. Check delivery separately.|
|notification_failed|Use internal record ID and staff, customer or compose stage to reconcile with provider logs.|

The public sender checks SDK errors and IDs, and retries ambiguous transport or server failure once with the identical body and form/id/stage key. [Resend retains keys for 24 hours](https://resend.com/docs/dashboard/emails/idempotency-keys). Never replay an uncertain send blindly. After a crash or timeout compare accepted rows against provider history. Manually recover only confirmed missing notifications with authorization. No durable outbound queue or delivery guarantee. See the [provider evaluation](email-provider-evaluation.md).

## Release order and rollback

1. Rehearse on an isolated Supabase branch and Vercel preview. Follow [database evidence](public-form-database-evidence.md) for grants, scheduling hourly cleanup, independent-session contention and direct Data API tests. Confirm pricing reads and authenticated administration still work. Review any older deployment URLs with service credentials and restrict or retire them before exposure.
2. Check real challenge, expiry, replay, host, forwarded IP, duplicate and failure paths. Use synthetic data and mail isolation. Verify mobile and desktop keyboard flow, screen reader, Maps fallback, quote breakdown, admin status, analytics and inbox routing with an authorized test sink. Confirm customer approvals and existing links remain unchanged.
3. Obtain owner approval. Back up schema and permissions. Apply only 20261223182512_public_form_security.sql and 20261223182622_public_form_submit.sql. Confirm RPC access and all environment values. Promote the complete guarded application, drain old traffic and immediately apply 20261223182705_public_form_cutover.sql. Do not bulk push migrations ahead of app activation. Direct inserts remain possible during this interval. Coordinate a short maintenance window if necessary.
4. Recheck policies, grants, challenge, acceptance, admin access and monitoring before calling production protected. If needed roll back to a compatible guarded build. Otherwise pause intake and display telephone support until repaired. Keep restricted permissions and saved rows. Do not reinstate unrestricted inserts or remove Resend.
5. For another form add a distinct action, typed schema, limits, server payload allowlist, scoped hash, SQL form constraints and explicit insert branch, notification policy and role, replay, concurrency and UI tests. Never create another direct writer.

## Local verification record

Base bf2d184, audit 47a6fb0, frontend 3ac54fc, server and database d1157d8. Use git diff --name-status bf2d184 HEAD for the complete file inventory. No tracked dependency or lockfile changes. The declared Next 16.2.4 WASM compiler was missing locally and was restored to node_modules from npm. Browser tools ran from temporary installations.

|Phase|Evidence and limits|
|---|---|
|1|[Audit](public-form-security-audit.md), vendor documentation, baseline typecheck and migration tests, linked metadata only.|
|2 to 4|Focused Vitest checks grew from one safe-error check to three including token cases and four including the trap. [Browser QA](public-form-ui-evidence.md) covers challenge states and accessibility.|
|5 to 8|Focused checks grew to six for address and counter behavior, seven for schemas, eight for normalized fingerprints. npm run test:migration passed 6 tests across 3 files including 23 migrations. Pricing persistence passed 4 tests using HTTP fixtures with simulated RPC transport. See database evidence for concurrency limits.|
|9 to 10|Escaping, stable retry, returned failure and independent quote mail cases passed with mocked Resend. [Provider comparison](email-provider-evaluation.md) includes public DNS. Sign-in blocked actual plan and quota verification.|
|11 to 12|npm test passed 125 tests across 15 files including 14 focused public form cases. npm run typecheck passed. The initial unfiltered npm run lint was stopped after several minutes with old generated build trees present. npm run lint -- --ignore-pattern '.next-*/**' exited 0 including tracked output scripts. A separate npm run lint on an exported TS, TSX and MJS source tree passed.|
|12 build|npm run build exited 0 with 74 static pages using synthetic keys and fixture.invalid. Initial media fetch failures exercised fallback, so live media was not validated. Scanning all 122 static JavaScript files found the public site placeholder in one file and no private fixture markers or service, Turnstile or hash secret variable names.|
|12 browser|In addition to the committed mock script, a temporary local production-mode harness passed both Chrome flows through real Next actions at 127.0.0.1 port 3492. It simulated the trusted header and intercepted Cloudflare, database and mail requests. Each form logged one turnstile_verification_failed then one submission_accepted. No customer mail or live database write.|
|13|Review the environment example and release gates above. Independent review reran focused and chain tests and flagged trailing spaces and a runtime FormData check. Both corrected, malformed action and API parity tests added. No deployment, remote migration, DNS or account changes.|

These checks do not certify live deployment, third-party delivery, multi-session races, every admin scenario, or physical assistive technology. Standalone admin and Astro builds and full-site SEO crawls were outside the changed application paths. Revalidate at staging before promotion.
