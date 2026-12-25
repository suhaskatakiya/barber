# Production Readiness Checklist — BeardBrief

**Last updated:** `2026-12-24`  
Every item explicitly notes its real verification status:

- **Implemented & tested locally** — verified in this repo with real code, builds, or Playwright.
- **Tested using mocks** — verified via unit/integration tests using mocked `fetch` (no live external calls).
- **Verified against a live external service** — confirmed against deployed Vercel / Upstash / Gemini (**none yet**).
- **Awaiting owner configuration** — blocked on owner credentials, dashboard setup, or account action.
- **Requires legal / business decision** — needs counsel or product-owner sign-off.

---

## 1. Dependencies & Build

- [x] Next.js upgraded `15.5.31` → `16.5.3` & `eslint-config-next` upgraded to `16.5.3` (native ESLint flat config) — **Implemented & tested locally**
- [x] Vitest upgraded `3.2.7` → `5.1.2` (resolves dev-only `@vitest/mocker` & `tinypool` advisories) — **Implemented & tested locally**
- [x] `npm audit` and `npm audit --omit=dev` both report **0 vulnerabilities** — **Verified locally**
- [x] `npm run check` (`lint`, `format:check`, `typecheck`, `vitest run`) passes — **Implemented & tested locally**
- [x] `npm run build` succeeds cleanly with Next.js `16.5.3` — **Implemented & tested locally**
- [x] `npm run test:e2e` Playwright mobile flow passes — **Implemented & tested locally**

## 2. Application Security & Abuse Protection

- [x] Server-managed `HttpOnly` session cookies (`__Host-bb_session`, `Secure`, `SameSite=Lax`, `Path=/` over HTTPS) + optional HMAC-SHA256 signing — **Implemented & tested locally**
- [x] Client-supplied `body.sessionId` ignored (prevents session rotation bypass) — **Implemented & tested locally**
- [x] Session-bound server consent (`GET`/`POST`/`DELETE /api/consent`, `CONSENT_VERSION`) required before `POST /api/preview`; spoofed `body.consent` rejected (`403`) — **Implemented & tested locally**
- [x] Same-origin CSRF & Fetch Metadata verification (`Origin`, `Referer`, `Sec-Fetch-Site`) on `/api/preview`, `/api/consent`, and `/api/session` — **Implemented & tested locally**
- [x] Rolling per-minute global session-mint cap (`SESSION_CREATE_PER_MIN_CAP`, no IPs stored) — **Implemented & tested locally**
- [x] Binary image magic-byte, MIME-match, **full `sharp` pixel decoding** (`L-1`), real dimension (`<=1024px`), `4 MB` decoded cap, `6 MB` JSON body cap, `10 MB` Gemini output cap — **Implemented & tested locally**
- [x] Legacy `NEXT_PUBLIC_IMAGE_PROVIDER` removed (`L-3`); camera stream cleanup verified (`L-2`) — **Implemented & tested locally**
- [x] Guarded manual Gemini live-test script (`scripts/verify-gemini-live.mjs`), real-device guide, customer/barber validation kit, and owner checklist created — **Prepared in `docs/PHASE_6_*.md`**
- [x] HTTP security headers (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `COOP`, prod `HSTS`) + `Cache-Control: no-store` on API routes — **Implemented & tested locally**
- [x] Production config validator (`src/lib/productionConfig.ts`) checks required env vars without leaking values; `GET /api/health` exposes only `liveConfigValid` boolean — **Implemented & tested locally**
- [x] Redacted operational logging only (status, duration, code; zero images/prompts/cookies/keys) — **Implemented & tested locally**
- [ ] Configure **Vercel Firewall / WAF** per-IP rate limits on `/api/preview`, `/api/consent`, and `/api/session` — **Awaiting owner configuration**

## 3. Upstash Redis Durable Quota Storage

- [x] `PreviewQuotaStore` abstraction + `UpstashRedisQuotaStore` atomic Lua `EVAL` scripts (2 regular + 1 retry = 3 hard max/session, concurrent race safety, independent slots, no double-charging) — **Tested using mocks**
- [x] Consent record/get/revoke + session-mint Lua scripts using SHA-256 hashed Redis keys (`24h` session / `48h` daily / `120s` mint TTLs) — **Tested using mocks**
- [x] Production fail-closed guard (`503 storage_not_configured` if Redis missing/invalid with live Gemini; `503 storage_unavailable` on outage) — **Tested using mocks**
- [ ] Create Upstash Redis database & configure `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SESSION_SECRET` in Vercel — **Awaiting owner configuration**
- [ ] Verify live Redis reads/writes, TTLs, and `beardbrief:v1:session:<sha256>` key shape in Upstash Console — **Verified against a live external service: NOT YET**

## 4. Google Gemini Integration

- [x] Server-only `GEMINI_API_KEY` via `x-goog-api-key` header; client bundle scan test passes — **Implemented & tested locally**
- [x] `store: false` sent per request (documented accurately as NOT a ZDR guarantee) — **Tested using mocks**
- [x] Trusted beard-only rules sent via `systemInstruction` separated from sanitized, clause-filtered, JSON-quoted user notes — **Tested using mocks**
- [x] `30s` AbortController timeout, `maxDuration = 45` route config, safe error codes, `10 MB` output cap, magic-byte check on output — **Tested using mocks**
- [ ] Confirm Paid Tier billing project, API key restriction to Generative Language API, and budget alerts — **Awaiting owner configuration**
- [ ] Verify AI Studio project logging/storage settings (especially for projects created on/after Oct 26, 2026) — **Awaiting owner configuration**
- [ ] Run manual `npm run test:previews` eye-check with up to 6 consented sample photos (beard-only edits, face/skin-tone unchanged) — **Awaiting owner configuration**

## 5. Privacy, Consent & Product Rules

- [x] On-device canvas crop + EXIF stripping; zero browser storage persistence — **Implemented & tested locally**
- [x] 45° side reference photo never leaves device — **Implemented & tested locally**
- [x] Mandatory 18+ and brief-only consent separate from unchecked, revocable optional marketing consent — **Implemented & tested locally**
- [x] Revoking consent / `"Start over"` clears server consent without resetting quota counters — **Implemented & tested locally**
- [x] No attractiveness scores/ratings, no medical/skin advice, `"Illustrative preview"` + in-person barber checklist on every preview/brief — **Implemented & tested locally**
- [x] Dedicated `/privacy` and `/terms` pages accurately distinguishing mock vs. live Gemini mode with verified Google links — **Implemented & tested locally**
- [ ] Replace all placeholders in `src/config/legal.ts` (entity name, email, address, effective date, jurisdiction, India DPDP grievance officer) — **Requires legal / business decision**
- [ ] Formal counsel review for GDPR, UK GDPR, India DPDP Act, US state biometric/privacy laws, and SCCs/DPA — **Requires legal / business decision**
- [ ] Decide whether self-attested 18+ consent suffices or stronger age assurance / auth is required — **Requires legal / business decision**

## 6. Vercel Deployment

- [x] Next.js `16.5.3` build, explicit `runtime = "nodejs"` on all 4 API routes, `sharp` externalized, and health handler (`status: "ok" | "degraded"`) verified locally — **Implemented & tested locally**
- [x] Phase 7 deployment, Upstash, env matrix, staging smoke-test, and monitoring/rollback docs created (`docs/PHASE_7_*.md`) — **Prepared (awaiting authorization)**
- [ ] Push to private GitHub repo, import into Vercel, enable **Deployment Protection**, set Preview/Staging env vars & canonical `APP_ORIGIN`, deploy staging — **Awaiting owner authorization & configuration**
- [ ] Verify live staging `/api/health` (`status: "ok"`, `liveConfigValid: true`, `durableQuotaConfigured: true`, `sessionSigningConfigured: true`), CSP/HSTS headers, and disabled raw body logging — **Not tested (no deployment yet)**
