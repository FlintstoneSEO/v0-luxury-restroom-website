# Public form browser evidence

The frontend scope was the existing Signature Estate contact and quote forms. The only added visible step is a compact managed verification widget immediately before the action. Compact mode avoids a 300px minimum on rotation and zoom. The legacy availability URL already had a permanent redirect in Next configuration. Its fallback page now does the same, eliminating a second form and action dependency.

## Reproduction

Run an isolated local copy with no production credentials. Set NEXT_PUBLIC_TURNSTILE_SITE_KEY to Cloudflare’s visible test site key 1x00000000000000000000AA and run node scripts/next-dev-wasm.mjs -H 127.0.0.1 -p 3491. With Chrome installed and Playwright and axe-core available via NODE_PATH, run node scripts/check-public-form-ui.mjs. This uses local dev with mocked Turnstile, availability and React server action responses. It blocks browser calls to external hosts, including Maps and analytics. It writes full-page screenshots to a new temporary directory. No new runtime dependencies are needed.

## Results

- Targeted ESLint passed on the affected pages, form components, date picker, security components and test script.
- Local headless Chrome passed both workflows. Initial script failure, keyboard retry, expiry, action identifiers, disabled submit, hidden honeypot, pending state, mocked rejection with value retention, token reset, successful retry and one public_form_accepted event per success passed. The test exercised the rejection at 375px and success at 1440px with reduced motion enabled.
- Both pages fit at 320, 375, 390, 768, 1024 and 1440 CSS pixels. The first test found narrow-screen overflow from the wide mock widget and contact email. Compact sizing and email wrapping resolved it. An overview of full-page screenshots showed natural heading wraps and single-column mobile forms.
- Form-scoped axe scans reported no violations after moving the date trigger’s invalid aria-required attribute to descriptive text. Status and error feedback receive programmatic focus.
- The manual address fallback ran because the browser blocked Maps. Its loader logged expected retry errors. No real CAPTCHA challenge, screen reader, physical device, browser zoom, live analytics delivery or non-Chromium browser was tested. Verify these in preview. Check GTM and GA4 settings separately to avoid counting generic submit attempts as accepted leads.
