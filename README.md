# BeardBrief

A mobile-first web app for people switching barbers: capture face photos on-device, pick beard preferences, review labeled illustrative previews, and print or save a plain-language barber brief.

## Key Properties

- **Adults 18+ only**, English UI, regional reference labels and placeholder pricing for **US, EU, UK, and India** (formal legal review for GDPR, UK GDPR, India DPDP, and US state privacy rules is pending).
- **Photo handling — mock vs. live Gemini mode:**
  - Photos are cropped and re-encoded on-device (stripping EXIF metadata) and kept in browser memory only (no `localStorage`, `sessionStorage`, `IndexedDB`, or cookies).
  - **BeardBrief does not store input or output photos on its server.**
  - **Mock mode (default when no API key is configured):** Photos stay strictly on your device and are not sent to any AI service.
  - **Live Gemini mode (`IMAGE_PROVIDER=gemini` + `GEMINI_API_KEY`):** Only the cropped, EXIF-stripped **front** photo is temporarily transmitted through `POST /api/preview` to Google Gemini (`gemini-nano-banana-2.1` by default) to generate illustrative previews. The **45° side reference photo always stays on your device** and is never sent to Google. Temporary transmission to Google is subject to Google's applicable data handling and retention terms.
- **Explicit consent gating (client + server-bound):** `/capture`, `/preferences`, and `/previews` require confirming 18+ age and brief-only photo consent on `/start`. Submitting `/start` calls `POST /api/consent` to bind that explicit acknowledgement (with `CONSENT_VERSION`) to the server-managed `HttpOnly` session cookie (essential consent only — marketing consent is never sent or mixed in). `POST /api/preview` rejects requests lacking valid session-bound consent (`403`) even if spoofed `body.consent` booleans are sent. Revoking consent (`DELETE /api/consent`, unchecking a required box, or clicking **Start over**) takes effect immediately without resetting preview quotas. Note: anonymous acknowledgement cannot cryptographically verify a user's identity or age.
- **Origin/CSRF, abuse & prompt-injection hardening:** `/api/preview`, `/api/consent`, and `/api/session` verify `Origin`, `Referer`, and `Sec-Fetch-Site` (`src/lib/requestSecurity.ts`), blocking cross-origin requests (`403`). Brand-new anonymous session minting is softly capped per minute (`SESSION_CREATE_PER_MIN_CAP`, default `120`, no IPs/fingerprinting stored; external per-IP/DDoS limiting requires Vercel Firewall / WAF). Gemini prompts separate trusted beard-only rules into `systemInstruction`, sanitize free-text notes (control/bidi/zero-width chars and markup delimiters), filter obviously prohibited edit/override clauses while preserving legitimate beard notes, and wrap remaining notes as JSON data (`src/content/previewPrompts.ts`). Prompt injection cannot be completely eliminated; defense-in-depth is combined with upstream Gemini safety filters. Optional marketing consent remains separate, unchecked by default, and revocable from `/privacy#marketing-consent`.
- **Legal pages & placeholders:** Dedicated `/privacy` and `/terms` pages (linked from every footer) explain the full photo flow, mock vs. live Gemini differences, Google policy links, and US/EU/UK/India draft sections. Legal entity, contact email, address, effective date, jurisdiction, and India DPDP grievance contact live as explicit placeholders in `src/config/legal.ts` pending owner/legal input.
- **Security & privacy hardening:** Configured HTTP security headers (CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` with `camera=(self)`, `COOP`, production `HSTS`), `Cache-Control: no-store` on API routes, `Content-Type: application/json` enforcement on `POST /api/preview`, safe model-ID validation, `10 MB` Gemini output cap, and per-request `store: false` sent to Gemini (note: **not** a ZDR guarantee — abuse-monitoring retention still applies). See [`docs/production-security-audit.md`](docs/production-security-audit.md) for full findings, remaining limitations (in-memory limiter, `next`/`postcss` audit advisories), and manual Vercel / Google Cloud checklists.
- **Note on new Gemini paid projects:** Google's `logs-datasets` docs note that new paid-tier projects created on or after **October 26, 2026** may enable request storage/logging (`store=true`) by default. BeardBrief sends `store: false` per request; still verify AI Studio project settings before enabling live user previews.
- **No scoring, no medical advice:** Every preview is labeled `"Illustrative preview"` with an in-person barber checklist.
- **Zero-secret local run:** Supabase and Gemini are optional; defaults safely to mock mode.
- **Session quota & editing consistency:** In live provider mode, preview limits (`2` initial previews + `1` retry = `3` hard max/session, plus `PREVIEW_DAILY_CAP`) are tracked by a **server-managed `HttpOnly` session cookie** (`__Host-bb_session` over HTTPS) and enforced atomically in **Upstash Redis** (`src/lib/previewQuotaStore.ts`). Client-supplied `sessionId` values are ignored, and counters persist across photo edits, preference edits, **Delete my photos**, and **Start over**. Replacing the 45° reference photo or changing only upkeep preserves valid previews; changing the front photo or visual beard settings marks old previews stale so they are never shown as matching the new edits.
  - **Local development** without Redis credentials uses a clearly labeled non-production in-memory store (`quotaStoreMode: "memory-dev"`).
  - **Production with live Gemini** requires Upstash Redis (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`); missing/partial config fails closed with HTTP `503 storage_not_configured` and **never** silently downgrades to in-memory storage.
  - **Anonymous-session limitation:** Server-managed cookies prevent trivial `body.sessionId` resets and concurrent races across serverless instances, but anonymous browser sessions cannot establish a real person's identity (clearing cookies, incognito windows, or switching devices starts a new anonymous session). Combine with IP/WAF rate limiting, billing alerts, or authentication before large-scale public launch.

## Prerequisites

- Node.js 20+ (tested on Node 24)
- npm 10+

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To verify the health endpoint (reports active `imageProvider` and `liveProviderConfigured` without exposing secrets):

```bash
curl http://localhost:3000/api/health
```

## Optional Environment Variables

Copy `.env.example` to `.env.local` if you want to enable optional services:

```bash
cp .env.example .env.local
```

- `IMAGE_PROVIDER` — Server-side selector: `mock` (default) or `gemini`.
- `GEMINI_API_KEY` — Server-only Google Gemini API key (never prefix with `NEXT_PUBLIC_`). Required only when `IMAGE_PROVIDER=gemini`.
- `GEMINI_IMAGE_MODEL` — Defaults to `gemini-nano-banana-2.1`.
- `PREVIEW_DAILY_CAP` — Daily cap for live preview calls (default `20`).
- `PREVIEW_TIMEOUT_MS` — Upstream timeout in ms (default and max `30000`).
- `UPSTASH_REDIS_REST_URL` — Upstash Redis HTTPS REST endpoint (required in production when live previews are enabled or `REQUIRE_DURABLE_QUOTA=true`).
- `UPSTASH_REDIS_REST_TOKEN` — Server-only Upstash Redis REST Bearer token (never prefix with `NEXT_PUBLIC_`).
- `REQUIRE_DURABLE_QUOTA` — Optional (`"true"` forces durable Redis requirement even in mock/dev).
- `SESSION_SECRET` — Server-only HMAC secret (`>= 16` chars, recommend `32+` random bytes) used to sign `HttpOnly` session cookies so forged cookies cannot consume Redis keys.
- `APP_ORIGIN` — Optional explicit allowed origin (e.g. `https://your-domain.example`) for CSRF/Origin checks alongside request host and Vercel preview URLs.
- `REQUIRE_ORIGIN_HEADER` — Optional (`"true"` rejects missing `Origin`/`Referer` outside production too).
- `SESSION_CREATE_PER_MIN_CAP` — Soft rolling cap for brand-new anonymous sessions per minute (default `120`; existing valid cookies do not consume it).
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Optional Supabase client (app runs cleanly without keys).

## Upstash Redis Setup (Owner Action)

1. Create a Redis database in the [Upstash Console](https://console.upstash.com/) (choose a region close to your Vercel deployment, e.g., EU region if serving EU users).
2. Copy the **REST URL** (`UPSTASH_REDIS_REST_URL`) and **REST Token** (`UPSTASH_REDIS_REST_TOKEN`) from the database details page.
3. Add `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and a random `SESSION_SECRET` to `.env.local` (for local testing) and **Vercel Project Settings → Environment Variables** (for Production).
4. Verify `/api/health` returns `"quotaStoreMode": "upstash-redis"`, `"durableQuotaConfigured": true`, and `"sessionSigningConfigured": true` (no secrets exposed).
5. Only hashed session IDs (`beardbrief:v1:session:<sha256>`), numeric counters, and slot enum flags (`none`/`pending`/`succeeded`/`failed`) are stored in Redis — TTL is `24h` for sessions and `48h` for daily counters. No photos, prompts, or raw cookies are ever stored in Redis.

## Manual Gemini Sample Test

```bash
npm run test:previews
```

Reads up to 6 JPEG/PNG/WebP images (`<= 1024px`, `<= 4 MB`) from `tests/samples/` (gitignored), prompts for explicit `"yes"` confirmation with estimated call count, calls `POST /api/preview` once per image, and saves results to `tests/output/` (gitignored).

## Verification & Tests

```bash
npm run check      # ESLint, Prettier check, TypeScript type-check, Vitest unit tests
npm run build      # Production build
npm run test:e2e   # Playwright mobile E2E tests
```

## Project Structure

- `src/config/brand.ts` — Single brand name constant (`BeardBrief`).
- `src/config/regions.ts` — Markets, currencies, regional privacy reference labels, and placeholder prices.
- `src/config/legal.ts` — Legal placeholders (no invented contact/entity info) and verified official Google policy links.
- `src/content/` — Editable UI copy, legal page copy (`legal.ts`), barber terminology, and beard-only Gemini prompt template (`previewPrompts.ts`).
- `src/components/ConsentGate.tsx` — Blocks direct navigation to `/capture`, `/preferences`, and `/previews` without required consent.
- `src/components/MarketingConsentControl.tsx` — Standalone revocable optional marketing-consent control accessible outside `/start`.
- `src/components/PrivacyModeNotice.tsx` — Mode-aware disclosure fetching non-secret status from `/api/health`.
- `src/lib/consent.ts` — Shared consent-check helper.
- `src/lib/imageValidation.ts` — Server-side magic-byte, MIME-match, and binary header dimension validator.
- `src/lib/previewQuotaStore.ts` — `PreviewQuotaStore` abstraction, atomic Upstash Redis Lua adapter (`EVAL` over REST), and clearly labeled non-production dev memory store.
- `src/lib/sessionCookie.ts` — CSPRNG server-managed `HttpOnly` session cookies (`__Host-bb_session` over HTTPS) with optional HMAC-SHA256 signing.
- `src/lib/previewGuards.ts` — Request validation, error types, and redacted logging.
- `src/lib/previewHandler.ts` — Server handler for `POST /api/preview` (Origin/CSRF check, server-bound consent check, ignores client `body.sessionId`).
- `src/lib/consentHandler.ts` & `src/app/api/consent/route.ts` — `GET`/`POST`/`DELETE /api/consent` for session-bound essential consent acknowledgement and revocation.
- `src/lib/sessionHandler.ts` & `src/app/api/session/route.ts` — `GET /api/session` bootstrapper setting the `HttpOnly` cookie with rolling per-minute mint cap.
- `src/lib/requestSecurity.ts` — Same-origin `Origin`/`Referer`/`Sec-Fetch-Site` validator and bounded JSON body parser.
- `src/lib/previewFlow.ts` — Per-option preview slot state, single-retry logic, and input-key staleness helpers.
- `src/lib/imageProvider/` — `ImageProvider` interface, mock provider, Gemini REST provider, and server-only selector.
- `src/lib/supabase/client.ts` — Optional Supabase client (returns `null` without env keys).
- `src/lib/store.tsx` — Single typed in-memory store for the full flow.
- `src/lib/brief.ts` — Preferences-to-brief builder.
- `src/lib/feasibility.ts` — Deterministic feasibility notes (no scoring/medical advice).
- `src/lib/region.ts` — Browser locale detection and currency formatting.
- `src/lib/image.ts` — On-device canvas crop and EXIF-stripping re-encode.
- `docs/image-provider-evaluation.md` — Blank comparison template for evaluating AI image services.

## Production Documentation

- [`docs/production-deployment-guide.md`](docs/production-deployment-guide.md) — Vercel deployment, custom domain, Redis verification, and recommended Vercel Firewall/WAF rules.
- [`docs/PHASE_7_VERCEL_DEPLOYMENT_GUIDE.md`](docs/PHASE_7_VERCEL_DEPLOYMENT_GUIDE.md), [`docs/PHASE_7_UPSTASH_SETUP_GUIDE.md`](docs/PHASE_7_UPSTASH_SETUP_GUIDE.md), [`docs/PHASE_7_ENVIRONMENT_CONFIGURATION.md`](docs/PHASE_7_ENVIRONMENT_CONFIGURATION.md), [`docs/PHASE_7_STAGING_TEST_PLAN.md`](docs/PHASE_7_STAGING_TEST_PLAN.md), [`docs/PHASE_7_MONITORING_AND_ROLLBACK.md`](docs/PHASE_7_MONITORING_AND_ROLLBACK.md) — Complete Phase 7 staging, Redis, env matrix, smoke-test, and rollback guides.
- [`docs/production-environment-variables.md`](docs/production-environment-variables.md) — Complete env var reference, validation rules, and Gemini key requirements.
- [`docs/production-readiness-checklist.md`](docs/production-readiness-checklist.md) — Pre-launch checklist separating local checks, mocked tests, unverified live services, owner actions, and legal items.
- [`docs/production-security-audit.md`](docs/production-security-audit.md) — Security audit findings, dependency status (`0` vulnerabilities after Next.js `16.5.3` / Vitest `5.1.2` upgrade), and remaining limitations.
- [`docs/image-provider-evaluation.md`](docs/image-provider-evaluation.md) — Gemini API data-handling research and evaluation template.

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Framework preset is auto-detected as **Next.js**. Default build command (`npm run build`) works without modification.
4. Optionally add server-side `IMAGE_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL`, `PREVIEW_DAILY_CAP`, `PREVIEW_TIMEOUT_MS`, and optional Supabase vars in Vercel Project Settings → Environment Variables.
5. Deploy. Confirm `/api/health` returns `{"status":"ok",...}`.
