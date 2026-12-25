# Phase 6 — Owner Action & Legal Checklist

Everything in this list requires **owner credentials, external account setup, physical hardware, or qualified legal counsel** — none of these actions were performed automatically.

## 1. Infrastructure & Credentials

- [ ] **Upstash Redis:** Create a database in Upstash Console (choose region matching Vercel deployment) and copy `UPSTASH_REDIS_REST_URL` (HTTPS) and `UPSTASH_REDIS_REST_TOKEN`.
- [ ] **Session Secret:** Generate a 32+ byte random secret (`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`) and store as `SESSION_SECRET`.
- [ ] **Gemini API (Paid Tier):** Confirm billing-enabled Google Cloud / AI Studio project (required for EEA, Switzerland, and UK users), restrict `GEMINI_API_KEY` to **Generative Language API**, configure spend alerts, and check AI Studio request-logging settings.
- [ ] **Vercel Deployment:** Import GitHub repo, set server-only environment variables (`docs/production-environment-variables.md`), set canonical `APP_ORIGIN`, deploy, confirm `GET /api/health` returns `liveConfigValid: true`, `durableQuotaConfigured: true`, `sessionSigningConfigured: true`, and verify raw request-body logging is disabled.
- [ ] **Vercel Firewall / WAF:** Configure per-IP rate limits on `/api/preview`, `/api/consent`, and `/api/session` per `docs/production-deployment-guide.md`.
- [ ] **Rollback & Incident Plan:** Keep Vercel instant rollback ready; document how to switch `IMAGE_PROVIDER=mock` immediately to halt live Gemini spend/processing if an incident occurs, and how to rotate `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_TOKEN`, and `SESSION_SECRET`.

## 2. Live Integration & Hardware Testing

- [ ] Run `scripts/verify-gemini-live.mjs` with 1 consented photo (`docs/PHASE_6_LIVE_GEMINI_TEST_GUIDE.md`).
- [ ] Run `npm run test:previews` with up to 6 consented sample photos and visually check beard-only edits, face/skin-tone preservation, and varied lighting.
- [ ] Run physical Android Chrome, iPhone Safari, and A4/US Letter printer checks (`docs/PHASE_6_DEVICE_TESTING_GUIDE.md`).

## 3. Legal & Privacy Placeholders (`src/config/legal.ts`)

Replace every placeholder before public launch — **do not invent values**:

- [ ] `entityName` — `[Legal Entity Name — Required]`
- [ ] `contactEmail` — `[privacy@example.com — Required]`
- [ ] `postalAddress` — `[Registered Business Address — Required]`
- [ ] `grievanceOfficer` — `[India DPDP Grievance Officer Name & Email — Required]`
- [ ] `effectiveDate` — `[Effective Date — YYYY-MM-DD]`
- [ ] `governingJurisdiction` — `[Governing Country / State — Required]`

## 4. Jurisdiction-Specific Legal Counsel Review

_(BeardBrief makes no claim of verified legal compliance or certification.)_

- [ ] **EU (GDPR):** Lawful basis, Article 9 biometric assessment for facial photographs, Paid Services requirement, SCCs/DPA, and EU data-residency evaluation (including Vertex AI vs. Gemini Developer API).
- [ ] **UK (UK GDPR):** Paid Services requirement, UK International Data Transfer Addendum, ICO transparency notices, and rights handling.
- [ ] **India (DPDP Act):** Consent notice wording, withdrawal mechanism, cross-border transfer rules, and grievance officer appointment.
- [ ] **United States:** State privacy notices and biometric privacy statutes (e.g., BIPA/CUBI/state facial-geometry laws).
- [ ] **Data Retention & Third-Party Disclosures:** Confirm exact Google abuse-monitoring log retention terms and Vercel/Upstash DPAs; verify wording regarding `store: false` accurately states it is not a ZDR guarantee.
- [ ] **Age Assurance:** Confirm with counsel whether self-attested 18+ acknowledgement suffices or stronger age verification is required.
- [ ] **Pricing / Payments:** Confirm final pricing per market (`src/config/regions.ts`) before adding checkout/payments in a future phase.
