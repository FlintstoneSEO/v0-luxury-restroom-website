# Public submission audit at bf2d184

Phase 1 examined the fast-forwarded main branch, AGENTS.md, docs/agent-skill-integration.md, workspace scripts and dependencies. Baseline npm run typecheck produced no diagnostics.

|Risk|Evidence and decision|
|---|---|
|High|app/contact/page.tsx and app/actions/contact.ts trusted type assertions and trim, used the cookie client, interpolated HTML and ignored Resend errors. No challenge, cap or duplicate check.|
|High|app/actions/quote-request.ts and app/api/quote-requests/route.ts used service credentials, different validation and a non-atomic ten-row duplicate scan that continued on error. Both logged payloads in development. Only the action notified staff and customer. Keep this delivery distinction to avoid enabling a new mail endpoint.|
|High|next.config.mjs redirects /request-availability permanently. The dormant page still referenced a separate cookie-client insert and unescaped mail in app/actions/request-availability.ts. Retire the writer, preserve URL.|
|High|20260506023230 and 20260506024437 policies plus read-only linked Supabase catalog inspection confirmed public inserts and broad authenticated reads, including an additional live quote insert policy and authenticated pricing updates. See database evidence. Root admin pricing and test quote writes require server authorization. Preserve these and token response, history, calendar and standalone apps/admin boundaries.|
|Medium|lib/quotes/build-quote-calculation.ts included destination in error logs. Keep Maps fallback, manual review, pricing settings, tax, deposit, availability and itemized values. Remove address logging.|

## Change and validation order

Public Next forms and shared backend only. Read contact fields or quote customer, event, utilities and notes. Write only mapped columns with existing pending_review, not_sent and due defaults. No new quote states or approval actions. Keep Resend and existing links. No migration of public pages or redesign. Keep keyboard access, mobile sizing and accepted conversions, no SEO changes intended.

2. Establish typed server guard and safe errors. 3-4. Verify single-use tokens and hidden field with mocked failures. 5. Test persistent per-IP and verified email quotas. 6. Validate bounded Zod payloads and event rules. 7-8. Exercise atomic acceptance and privileges against synthetic Postgres fixtures. 9. Verify escaped notifications and provider failure recovery. 10. Compare providers separately. 11-12. Check UI, diagnostics, regression suite, lint, types and build. 13. Record configuration and staged rollback. Fail closed before writes on missing services. Keep a guarded build available for rollback with restricted grants. Owner gates production and any provider switch.

Use existing Next, Zod, Node crypto, Supabase, Vitest/PGlite and Resend. No existing shared form limiter found. Supabase permits one transaction with inquiry rows. Upstash would add a second store and Vercel edge controls alone cannot count verified normalized emails or commit with inserts. See rollout guide for vendor references. No live submissions or configuration changes authorized.
