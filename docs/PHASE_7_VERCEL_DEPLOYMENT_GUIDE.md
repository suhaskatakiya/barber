# Phase 7 — Vercel Private/Staging Deployment Guide

**Status:** Project is **ready locally** for Vercel deployment. **No Vercel project is linked (`vercel.json` not needed; `.vercel/` absent; `vercel` CLI not installed), and NO deployment has been performed.**

---

## 1. Compatibility Summary (Verified Locally)

- **Framework:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5.9.3`.
- **Node.js Runtime:** Explicitly pinned (`export const runtime = "nodejs";`) on all 4 API routes (`/api/health`, `/api/preview`, `/api/consent`, `/api/session`) so `node:crypto` and `sharp` never land on Edge Runtime.
- **Sharp:** Declared in `package.json` (`^0.35.6`) and externalized via `serverExternalPackages: ["sharp"]` in `next.config.ts`.
- **Function Timeout:** `/api/preview` explicitly sets `maxDuration = 45` (safely covers the `30s` Gemini timeout + `5s` `sharp` decode + validation).
- **Platform Request Body Limit (Important):** Vercel Serverless Functions enforce a **`4.5 MB`** request body limit. On-device cropped photos (`600×800` JPEG @ `0.85`) are typically `40–180 KB` (well under the limit). Direct API uploads above `~3.3 MB` binary (`> 4.5 MB` base64 JSON) will receive Vercel HTTP `413` before reaching the app handler.
- **No Persistent Disk:** BeardBrief stores zero photos on the local filesystem.
- **`vercel.json`:** Intentionally omitted — all config lives in `next.config.ts` and route segment exports to avoid drift.

## 2. Step-by-Step Private/Staging Deployment (Owner Action)

1. Push your approved Git commit to a **private** GitHub repository (not performed automatically).
2. In [Vercel → New Project](https://vercel.com/new), import the repository.
3. Confirm defaults:
   - Framework Preset: **Next.js**
   - Node.js Version: **22.x** or **24.x**
   - Build Command: `npm run build`
   - Output Directory: `.next`
4. **Enable Deployment Protection BEFORE sharing any URL:**
   - Go to **Project Settings → Deployment Protection**.
   - Enable **Vercel Authentication** (or Password Protection on Pro) for **Preview / Staging** deployments so only authorized reviewers can access staging.
   - Never bypass Deployment Protection for staging reviews.
5. **Separate Preview/Staging vs. Production Environment Variables:**
   - Start staging in **mock mode first** (`IMAGE_PROVIDER=mock`, `REQUIRE_DURABLE_QUOTA=true` once Upstash staging DB is ready) so preview deployments never accidentally spend Gemini credits or touch production Redis data.
   - Never attach production `GEMINI_API_KEY` or production `UPSTASH_REDIS_REST_TOKEN` to untrusted branch preview deployments.
   - See `docs/PHASE_7_ENVIRONMENT_CONFIGURATION.md` for the full scope matrix.
6. Deploy a **Preview** deployment first, then verify every item in `docs/PHASE_7_STAGING_TEST_PLAN.md`.
7. **Do not promote to Production** until staging tests, Upstash live checks, Gemini live checks, physical-device/print checks, and legal placeholder updates are complete.

## 3. Hosting-Provider Protections (Vercel Firewall / WAF)

Configure these in **Vercel → Firewall** (not active until configured by owner):

- `POST /api/preview`: `10 req / 1 min` and `40 req / 1 hr` per IP (handles shared barbershop/office NAT safely while blocking abuse).
- `POST /api/consent`: `20 req / 1 min` per IP.
- `GET /api/session`: `30 req / 1 min` per IP.
- Optional Bot Protection / Attack Challenge Mode on suspicious automated traffic.
- Confirm Vercel log drains do **not** retain raw JSON bodies for `/api/preview`.

## 4. What App Code Handles vs. Vercel

| Protection                                                                                           | Handled by App Code          | Requires Vercel Setup           |
| :--------------------------------------------------------------------------------------------------- | :--------------------------- | :------------------------------ |
| Security headers (`CSP`, `HSTS`, `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `COOP`) | Yes (`next.config.ts`)       | Verify on deployed URL          |
| `HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-` session cookies                                      | Yes (`sessionCookie.ts`)     | HTTPS enforced on custom domain |
| `Origin` / `Referer` / `Sec-Fetch-Site` CSRF validation                                              | Yes (`requestSecurity.ts`)   | Set canonical `APP_ORIGIN`      |
| Session-bound consent & revocation                                                                   | Yes (`consentHandler.ts`)    | Upstash Redis provisioned       |
| Atomic quota (2 regular + 1 retry) & global session-mint cap                                         | Yes (`previewQuotaStore.ts`) | Upstash Redis provisioned       |
| Per-IP rate limiting, DDoS & bot mitigation                                                          | No (no IP logging)           | **Yes (Vercel Firewall / WAF)** |
| Private staging access restriction                                                                   | No                           | **Yes (Deployment Protection)** |
| Custom domain & DNS / TLS certificate                                                                | No                           | **Yes (Vercel Domains)**        |
