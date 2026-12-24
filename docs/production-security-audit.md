# Production Privacy & Security Audit — BeardBrief

**Date:** `2026-12-24` (updated Phase 4 Complete Production Readiness)  
**Scope:** Full repository inspection (`src/`, `scripts/`, `next.config.ts`, `eslint.config.mjs`, API routes, dependencies via `npm audit` and `npm audit --omit=dev`).  
**Note:** No `.env.local` file was accessed, no live Gemini or Redis requests were run, and no legal compliance claim (GDPR, UK GDPR, India DPDP, or US state laws) is made here.

---

## Executive Summary

BeardBrief already enforces strong baseline privacy protections (on-device canvas crop + EXIF stripping, React memory-only state, zero BeardBrief server photo storage, front-photo-only transmission, server-side binary header validation, mandatory 18+ & brief-only consent gates, redacted logging, and server-only API keys).

This audit identified and remediated **1 High** (missing `store: false` in Gemini `generateContent`), **1 High** (missing HTTP security headers/CSP), and **several Medium** API hardening gaps (`Cache-Control: no-store`, `Content-Type` enforcement, safe `GEMINI_IMAGE_MODEL` validation, upstream output byte cap). The primary remaining production blockers are the **non-distributed in-memory rate limiter**, **Next.js 15 / PostCSS dependency advisories** (requiring a planned Next.js 16 upgrade), and **legal/operational checks** in Vercel and Google Cloud.

---

## Photo & Personal Data Flow Trace

1. **Capture (`/capture`, `PhotoCaptureCard.tsx`, `src/lib/image.ts`):**
   - Camera (`getUserMedia`) or file input decoded locally in the browser.
   - Center-cropped to `3:4` (`600×800` JPEG, quality `0.85`) via HTML `<canvas>` and re-encoded to strip EXIF/GPS/camera metadata; canvas buffer zeroed (`width = 0; height = 0`) and object URL revoked immediately.
   - Stored solely in React memory (`StoreProvider`); zero `localStorage`, `sessionStorage`, `IndexedDB`, or cookie writes.
2. **Submission (`/previews`, `src/app/previews/page.tsx`):**
   - Sends **only** `frontPhoto` (`dataUrl`, `width`, `height`), ephemeral `sessionId`, `consent` flags, `optionVariant`, `isRetry`, and `preferences` to `POST /api/preview`.
   - The **45° side photo is never included** in the network payload and is attached strictly in browser memory as `sideImageUrl`.
3. **Server Validation & Processing (`/api/preview` → `src/lib/previewHandler.ts`):**
   - Checks `Content-Type: application/json`, raw body cap (`6 MB`), JSON object shape, consent (`403`), session/daily caps (`429`), binary magic bytes + MIME match + header dimensions (`<= 1024×1024`, `<= 1,048,576 px`, `<= 4 MB`), and preference enums.
   - Never writes input or output photos to disk, database, or Supabase.
   - Returns responses with `Cache-Control: no-store, private, max-age=0` and `Pragma: no-cache`.
   - Logs `{ event, timestamp, provider, status, durationMs, code? }` only — **never** images, prompts, `sessionId`, upstream bodies, or API keys.
4. **Gemini Upstream (`src/lib/imageProvider/gemini.ts`):**
   - Sends `POST https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent` with `x-goog-api-key` header (never in URL), `store: false` at request root, single front `inlineData` image, beard-only prompt, and `imageConfig: { aspectRatio: "3:4", imageSize: "1K" }`.
   - Enforces `30s` `AbortController` timeout, `10 MB` pre-decode output byte cap, and magic-byte + MIME-match check on returned image.
   - **Important:** `store: false` opts out of AI Studio project request logging/storage, **not** Google's separate abuse-monitoring retention. Do **not** claim ZDR unless contractually granted.
5. **Display & Deletion (`/previews`, `/brief`):**
   - Rendered via `<img>` (`data:` URL) — zero `dangerouslySetInnerHTML`, `innerHTML`, or `eval`.
   - `"Delete my photos"`, `"Start over"`, and page refresh clear all photo data from browser memory.

---

## Findings by Severity

### Critical

_None identified in application source code._

### High

| ID  | Finding                                                                                                                                                                                                                           | Status                                 | Mitigation                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H-1 | **Missing HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, prod `HSTS`).**                                                         | **Fixed**                              | Added tested security headers in `next.config.ts` (`camera=(self)` for capture; `microphone=()`, `geolocation=()` denied; `HSTS` enabled in production only).                                                                                                                                                                                                                                                                                                     |
| H-2 | **Missing `store: false` in Gemini `generateContent` payload.** New paid projects created on/after Oct 26, 2026 default to `store: true`, retaining request photos/prompts in AI Studio logs up to 55 days.                       | **Fixed (code)**                       | Added top-level `store: false` in `src/lib/imageProvider/gemini.ts` (per-request opt-out). Owner must still verify AI Studio settings and paid-tier billing.                                                                                                                                                                                                                                                                                                      |
| H-3 | **In-memory `PreviewGuardStore` & ephemeral client `sessionId` cannot enforce durable production rate limits.** Resets on restart/cold start, single-process only, FIFO-evicted at 1,000 sessions, bypassed on full page refresh. | **Mitigated in code (Phase 4 Task 1)** | Replaced with `PreviewQuotaStore` abstraction + atomic **Upstash Redis** Lua `EVAL` adapter (`src/lib/previewQuotaStore.ts`) and server-managed `HttpOnly` signed session cookies (`src/lib/sessionCookie.ts`). Client `body.sessionId` is ignored. Production with live Gemini fails closed (`503 storage_not_configured`) without Upstash. **Owner action:** provision Upstash Redis & set env vars. Anonymous cookies still cannot verify real human identity. |

### Medium

| ID  | Finding                                                                                                                                                       | Status                         | Mitigation                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M-1 | **Dependency advisories (`next@15.5.31` bundling `postcss@8.4.31`; dev-only `vitest@3.2.7` pulling `@vitest/mocker` & `tinypool`).**                          | **Fixed (Phase 4)**            | Upgraded `next` & `eslint-config-next` `15.5.31` → `16.5.3` (native ESLint flat config) and `vitest` `3.2.7` → `5.1.2`. Both `npm audit --omit=dev` and full `npm audit` now report **0 vulnerabilities**.                                                                                                                                                                                                      |
| M-2 | **Missing `Cache-Control: no-store` on `/api/preview` and `/api/health`.** Proxies or browsers could cache sensitive JSON responses containing base64 photos. | **Fixed**                      | Added `Cache-Control: no-store, private, max-age=0` and `Pragma: no-cache` on all `/api/preview` and `/api/health` responses.                                                                                                                                                                                                                                                                                   |
| M-3 | **Missing `Content-Type: application/json` check and array rejection on `POST /api/preview`.** Allowed non-JSON simple-request CSRF submissions.              | **Fixed**                      | Rejects non-JSON requests with `415` and non-object JSON bodies (e.g. arrays/primitives) with `400`.                                                                                                                                                                                                                                                                                                            |
| M-4 | **Unvalidated `GEMINI_IMAGE_MODEL` env string & uncapped Gemini output `Buffer.from()`.**                                                                     | **Fixed**                      | Restricted model ID to `/^[a-zA-Z0-9._-]+$/` with safe fallback; enforced `10 MB` pre-decode cap on upstream base64 image responses.                                                                                                                                                                                                                                                                            |
| M-5 | **Prompt-injection surface in free-text `notes`.** Trimmed user notes (≤300 chars) are appended to the Gemini prompt.                                         | **Mitigated (Phase 4 Task 2)** | Added Gemini `systemInstruction` separation, `sanitizeUserNotes()` (strips control/bidi/zero-width chars and `<>` / backticks), clause-level filtering (`filterBeardOnlyNoteClauses()`), and JSON-quoted untrusted data delimiting (`src/content/previewPrompts.ts`). Prompt injection cannot be guaranteed 100% eliminated.                                                                                    |
| M-6 | **Direct API calls could self-attest `consent: { isAdult18Plus: true, briefOnlyConsent: true }` without passing `/start`.**                                   | **Mitigated (Phase 4 Task 2)** | Added `POST`/`DELETE`/`GET /api/consent` binding explicit 18+ and brief-only acknowledgement (`CONSENT_VERSION`) to the server-managed `HttpOnly` session cookie (marketing consent excluded). `POST /api/preview` rejects spoofed `body.consent` booleans when no server-bound consent exists (`403`). **Limitation:** anonymous acknowledgement still does not cryptographically verify real identity or age. |
| M-7 | **Missing Origin / Fetch Metadata CSRF checks & unthrottled anonymous session creation.**                                                                     | **Mitigated (Phase 4 Task 2)** | Added `verifySameOriginRequest()` (`src/lib/requestSecurity.ts`) across `/api/preview`, `/api/consent`, and `/api/session` (blocks `cross-site`, invalid/`null` `Origin`, `same-site` without exact `Origin`, and missing `Origin`/`Referer` in prod). Added rolling per-minute global session-mint cap (`SESSION_CREATE_PER_MIN_CAP`, default `120`, no IPs stored).                                           |

### Low

| ID  | Finding                                                                                                                                                                                            | Status                | Mitigation                                                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| L-1 | **Header-only binary image validation (no full pixel decode).** Crafted file with valid header + corrupt trailing bytes passes header check and fails upstream.                                    | **Accepted tradeoff** | Deliberately avoids heavy native decoders (`sharp`). Upstream errors are caught cleanly.                                                                                                               |
| L-2 | **`Delete my photos` did not force-close an open camera stream on `PhotoCaptureCard` until unmount/cancel.**                                                                                       | **Fixed (Phase 5)**   | Added `resetToken`, `pagehide`/`visibilitychange`, and pending `getUserMedia` cancellation checks in `PhotoCaptureCard.tsx` so tracks always stop immediately on delete, backgrounding, or navigation. |
| L-3 | **`NEXT_PUBLIC_IMAGE_PROVIDER` legacy fallback in `server.ts`.** API key remains server-only (`GEMINI_API_KEY`), so no secret exposure occurs, but prefer removing legacy env fallback eventually. | **Open**              | Documented to use `IMAGE_PROVIDER` on server.                                                                                                                                                          |
| L-4 | **Consent state is memory-only (resets on refresh).** Intentional for privacy; no cookie/localStorage persistence added.                                                                           | **Informational**     | Documented clearly in `/privacy` and `<MarketingConsentControl />`.                                                                                                                                    |

### Informational

- Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function` usages in `src/`.
- External links on `/privacy` all use `https://` with `target="_blank" rel="noopener noreferrer"`.
- `poweredByHeader: false` enabled in `next.config.ts`.
- Static test (`previewRoute.test.ts`) verifies `GEMINI_API_KEY` and `NEXT_PUBLIC_GEMINI` never appear in client-side source files.
- `src/app/api/health/route.ts` exposes only booleans/provider ID, no secrets or env values.
- `src/lib/supabase/client.ts` returns `null` when absent and disables session persistence (`persistSession: false`).

---

## Confirmed Protections vs. Remaining Limitations

**Confirmed in code & tests (updated Phase 4 Task 1):**

- On-device crop + EXIF stripping; zero browser storage persistence.
- Zero BeardBrief server-side photo storage; `no-store` cache headers on APIs.
- Front-photo-only transmission; 45° reference photo stays strictly on-device.
- Server-only `GEMINI_API_KEY` via `x-goog-api-key` header; `store: false` sent per request.
- Binary magic-byte, MIME-match, `4 MB` decoded cap, `6 MB` raw JSON cap, `1024×1024` real header dimension cap, `10 MB` output cap.
- Mandatory 18+ and brief-only consent gates (UI `<ConsentGate>` + API `403`).
- Separate, unchecked-by-default, immediately revocable marketing consent (`/privacy#marketing-consent`).
- CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `COOP`, prod `HSTS`.
- Server-managed CSPRNG `HttpOnly` session cookies (`__Host-bb_session`, `Secure`, `SameSite=Lax`, `Path=/` over HTTPS) with optional HMAC-SHA256 signing (`SESSION_SECRET`); client-supplied `body.sessionId` ignored.
- Atomic Upstash Redis Lua quota reservation (2 regular + 1 retry = 3 hard max/session, independent slot lifecycle, no double-charging succeeded options, in-flight duplicate rejection, `24h` session / `48h` daily TTLs, SHA-256 hashed Redis keys).
- Session-bound consent acknowledgement (`POST`/`DELETE`/`GET /api/consent`, `CONSENT_VERSION`) required server-side by `POST /api/preview`; marketing consent strictly excluded from server essential-consent record; revocation does **not** reset quota counters.
- Same-origin CSRF & Fetch Metadata verification (`src/lib/requestSecurity.ts`) on `/api/preview`, `/api/consent`, and `/api/session`, plus rolling per-minute session-mint cap (`SESSION_CREATE_PER_MIN_CAP`).
- Gemini `systemInstruction` separation, `sanitizeUserNotes()`, clause-level prohibited-edit filtering, and JSON-quoted untrusted user-note data delimiting (`src/content/previewPrompts.ts`).
- Fail-closed behavior: production with live previews without Upstash returns `503 storage_not_configured`; Redis outages return `503 storage_unavailable` with no silent downgrade to memory.

**Remaining limitations before commercial launch:**

- Anonymous browser sessions and consent acknowledgements cannot establish a real person's identity or age (clearing cookies, incognito mode, or switching devices starts a fresh session). Add IP/WAF throttling (Vercel Firewall), bot protection, or authentication if required before high-volume public launch.
- Prompt injection cannot be completely eliminated; defense-in-depth combines `systemInstruction` separation, sanitization, clause filtering, and Gemini's upstream safety filters.
- Global session-mint cap is intentionally non-identifying (no IPs or fingerprints stored), so per-IP flood/DDoS protection requires Vercel Firewall / WAF externally.
- Upstash Redis database is **not yet provisioned** in this environment; owner must create it and configure env vars.
- Live Gemini output quality, cost per `1K` call, and legal review (GDPR, UK GDPR, India DPDP, US) remain pending.
- See [`docs/production-deployment-guide.md`](production-deployment-guide.md), [`docs/production-environment-variables.md`](production-environment-variables.md), and [`docs/production-readiness-checklist.md`](production-readiness-checklist.md) for deployment steps, recommended Vercel Firewall/WAF rules, and launch status.

---

## Manual Production Checklist

### Vercel Settings

- [ ] Set `IMAGE_PROVIDER=gemini`, `GEMINI_API_KEY` (**server-only**, never `NEXT_PUBLIC_`), `GEMINI_IMAGE_MODEL`, `PREVIEW_DAILY_CAP`, `PREVIEW_TIMEOUT_MS`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and a random `SESSION_SECRET` (`32+` bytes) in **Production** environment variables.
- [ ] Confirm **request/function body logging** is disabled or does not retain raw JSON bodies for `/api/preview`.
- [ ] Enable **Vercel Firewall / WAF rate limiting** on `POST /api/preview` (e.g., per-IP burst limit) as a defense-in-depth layer alongside a distributed store.
- [ ] Verify HTTPS enforcement and inspect live response headers on deployed URL (`CSP`, `HSTS`, `no-store` on `/api/preview` and `/api/health`).
- [ ] Fill in all placeholders in `src/config/legal.ts` before opening to the public.

### Google Cloud / AI Studio Settings

- [ ] Confirm the API key belongs strictly to a **Paid Tier billing-enabled project** (required for EEA, Switzerland, and UK users and to avoid free-tier model training / human review).
- [ ] In **Google AI Studio Settings**, disable project-level request logging/storage (or set shortest retention window `7 days` if logging is needed for debugging), especially for projects created on/after **October 26, 2026**.
- [ ] Configure **Cloud Billing budget alerts** and API **quotas** (daily/RPM caps) to bound maximum spend if abuse occurs.
- [ ] Restrict the API key in Google Cloud Console to the **Generative Language API** only (and server egress controls where feasible).
- [ ] Confirm applicable DPA / international transfer terms (or evaluate migrating to **Google Cloud Vertex AI** for EU multi-region data residency and Cloud CDPA/SCCs).
