# Public form security implementation plan

## Objective and scope
Implement centralized spam protection for Signature Luxe Events & Amenities (https://www.signatureluxeevents.com). Protect /contact, /request-quote, their server actions and POST /api/quote-requests, plus any equivalent public submission paths discovered. Preserve Next.js, TypeScript, Supabase, Vercel, Resend, existing business logic, analytics, branding and standalone admin separation. Do not redesign or deploy to production without explicit approval.

## Phase 1: Audit and plan
- Review latest main, applicable AGENTS.md and repository instructions. Locate and use relevant security, engineering, testing, accountability and frontend design agent skills; follow existing design system. Review official current vendor documentation and existing dependencies.
- Inventory public actions/APIs, database tables, grants/RLS, privileged clients, alternate bypasses, email callers and duplicate/rate-limit utilities. Verify production configuration only where authorized; record unknowns.
- Preliminary findings: app/contact/page.tsx and app/actions/contact.ts have required fields and browser email validation but no dedicated bot verification, honeypot, rate limiting, duplicate detection, explicit length limits or HTML escaping. Historical migration 20260506024437_create_availability_and_contact_tables.sql permits anonymous inserts into contact_submissions. Quote action already has company_website honeypot, Zod validation, normalization and ten-minute duplicate check; verify equivalent API enforcement. Do not assume findings are still current.
- Create docs/security/public-form-security-audit.md with evidence, severity, dependencies and phased execution plan.

## Phase 2: Shared architecture
Create reusable server-only utilities under lib/security (adapt to repo conventions): turnstile, rate-limit, honeypot, validation, sanitize, request-context, public-form-guard, types. Route all equivalent public entry points through one canonical guarded submission workflow. Return structured outcomes, customer-safe messages and privacy-conscious logs. Keep client bundles free of secrets.

## Phase 3: Cloudflare Turnstile
- Reusable accessible responsive component (e.g. components/security/turnstile-widget.tsx) in managed mode; distinct action identifiers for each form. Handle script failure, expiry, error, reset and pending states. Preserve form data on recoverable errors; disable submit until token available.
- Verify server-side via official Siteverify endpoint before inquiry writes or email; check success, expected hostname and action, missing/invalid/expired/replayed token, timeout and error responses. Verify token once per canonical workflow. Never log tokens or expose secrets.
- Configure NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY; document hostname allowlist and preview configuration. Use official test keys only in suitable nonproduction environments. Missing production configuration must not silently bypass protection. No public bypass flag.
- Reference: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

## Phase 4: Honeypot
Reuse company_website where suitable; shared field excluded from keyboard and assistive technology, minimize autofill interference. Validate server-side and reject without inquiry writes or email. Not a substitute for other controls.

## Phase 5: Persistent rate limiting
Use atomic shared storage across Vercel instances, not process-local Maps. Prefer Supabase atomic RPC/counters or existing infrastructure; evaluate Upstash/Vercel options without adding unnecessary paid services. Proposed thresholds per form: 5 attempts/IP/15 minutes and 3 accepted or verified attempts/email/15 minutes. Tune based on evidence, protect against targeted email lockout, spoofed forwarding headers and concurrent requests. Use trusted platform metadata, IPv4/IPv6 normalization, privacy-conscious keyed hashing, bounded retention and cleanup. Apply inexpensive abuse checks before expensive verification. Document failure handling, retry UX and configuration. Rejected attempts must not create inquiry records or send email; security counters/logs may still be recorded.

## Phase 6: Validation
Use shared Zod schemas with strict input types, reject unexpected File values and excessive payloads, trim whitespace, validate email and normalize for deduplication, reject unsafe control characters without harming legitimate Unicode. Proposed Contact limits: name 100, email 254, phone 30 (optional), subject 150, message 5000 characters. Name/email/subject/message required. Keep browser and server validation consistent and field-specific. Preserve all quote business rules, mileage, pricing, availability and event requirements.

## Phase 7: Duplicate prevention
Use normalized form-specific fingerprint and configurable ten-minute window. Atomic/concurrency-safe check and insert or equivalent durable idempotency mechanism; no duplicate inquiry or notification; distinct legitimate requests allowed. Avoid unnecessary PII storage. Consolidate existing quote duplicate logic. Handle database failures and notification retries without losing submissions or duplicating messages.

## Phase 8: Supabase hardening
Review actual grants/RLS for contact_submissions, quote_requests and related tables, including anonymous and authenticated clients. Replace unrestricted public insertion with authorized server-only boundary and narrowly scoped privileged operations; preserve legitimate admin workflows and data. Ensure privileged keys are never public. New versioned migration only, never rewrite historical migrations. Verify direct inserts and alternate APIs cannot bypass guards. Plan coordinated cutover and rollback; avoid breaking live forms. No destructive or unapproved production changes.

## Phase 9: Notification security
Escape every untrusted value in HTML email, preserve line breaks, validate Reply-To and subject control characters. Preserve branding, sender configuration and info@signatureluxeevents.com recipient. No email for rejected or duplicate submissions. Check Resend returned error objects as well as thrown exceptions. Preserve accepted database records on notification failure; make failures observable and document retry/idempotency behavior.

## Phase 10: Google Workspace versus Resend evaluation (separate decision gate)
The business already has Google Workspace. Resend is not mandatory; evaluate whether retaining it or migrating makes sense. Do not change the active provider or remove Resend as part of spam protection without explicit owner approval.
- Inventory every Resend dependency across public and admin apps, server actions, APIs, background jobs, quote/proposal/agreement/deposit notifications, templates, attachments, sender aliases, reply-to, webhooks, delivery status, retries and environment variables. Confirm actual usage rather than assume each workflow exists.
- Compare current Resend plan/usage, Google Workspace account and sending limits, Google SMTP relay and Gmail API. Resend free tier publicly lists 3,000/month and 100/day; verify current terms and actual account usage. Assess deliverability, bounce handling, monitoring, security, cost, quota exhaustion, operational burden and business continuity.
- For Gmail API, evaluate OAuth 2.0 with least-privilege gmail.send, dedicated authorized sender, refresh token lifecycle and secure secret storage; avoid broad mailbox access/domain-wide delegation unless justified and approved. Verify aliases and account authorization; do not use personal mailbox credentials unnecessarily.
- For SMTP relay, evaluate Workspace admin configuration, TLS, authentication options, Vercel runtime/network support and dynamic outbound IP limitations. Do not assume static egress or password-based authentication is available.
- Verify SPF/DKIM/DMARC alignment for both providers, avoid duplicate SPF records, and preserve inbound Google Workspace MX configuration.
- Recommend whether to keep Resend, migrate to Gmail API/SMTP relay, or use separate providers for distinct workloads. Provide comparison and owner decision gate. If migration later approved, propose provider abstraction where useful, staging test matrix, explicit cutover, observability and rollback. Do not send real customer test emails, revoke keys, alter DNS, or configure production credentials without approval.
- Official references: https://developers.google.com/workspace/gmail/api/guides/sending ; https://developers.google.com/workspace/gmail/api/auth/scopes ; https://support.google.com/a/answer/2956491 ; https://resend.com/pricing
- Document findings in docs/security/email-provider-evaluation.md. Default for this implementation: retain Resend.

## Phase 11: Customer experience and logging
Use established frontend design agent and Signature Estate navy/ivory/gold typography/layout. Maintain mobile/desktop, keyboard and screen reader accessibility, pending/success states, form values after recoverable failures, clear retry/verification/duplicate messages, analytics only for accepted conversions. No unrelated tracking.
Log structured events: turnstile_verification_failed, honeypot_triggered, rate_limit_exceeded, duplicate_submission_detected, validation_failed, submission_accepted, notification_failed, security_service_unavailable. No full messages, tokens, secrets or unnecessary raw identifiers. Define retention and diagnostics. No new admin dashboard; keep future monitoring integration possible.

## Phase 12: Tests
Use existing test framework and local/staging mocks or official test keys; do not flood production. Cover:
- Valid contact and quote requests, persistence, notifications, existing business/admin workflows.
- Missing/invalid/expired/replayed tokens, wrong hostname/action, populated honeypot, rate exhaustion, duplicates and concurrent requests.
- Invalid email, required fields, oversized payload, unexpected types, HTML injection, subject control characters and legitimate Unicode.
- Missing production config, verification/rate-limit/DB/email failures, direct anonymous insertion blocked and alternate API parity.
- Desktop/mobile, accessibility, loading, token reset, input preservation and analytics.
- Run lint, typecheck, unit/integration/E2E tests and production build as applicable. Report executed commands and actual results; never claim unexecuted checks passed.

## Phase 13: Documentation and rollout
Create docs/security/public-form-spam-protection.md covering architecture, paths, env vars, migration, thresholds, duplicate handling, logging, tests, troubleshooting, extending to new forms, rollout and rollback. Update .env.example with placeholders only. Provide manual Cloudflare widget creation, managed mode, authorized hosts, Vercel environment setup, preview safety, migration and validation instructions. Coordinate deployment and DB cutover with owner approval; verify production before claiming protection. Keep email-provider migration separate.

## Definition of done
Both forms and all submission paths use equivalent server-verified bot protection, persistent rate limiting, concurrency-safe duplicates, secure database boundary and safe email templates. Legitimate users, analytics, pricing and admin workflows remain functional; branding preserved; no secrets exposed. Applicable tests/build pass with evidence, docs complete, and email-provider evaluation delivered. Production deployment/configuration status explicitly distinguished from code completion.

## Final report
Include executive summary, original findings and evidence, architecture, created/modified files, migrations, env vars, dependencies and rationale, actual test results, remaining risks, email-provider recommendation, manual owner actions, deployment/rollback order and commit references. Use accountability verification before declaring completion. Start with audit and plan, then execute phases; do not deploy without approval.
