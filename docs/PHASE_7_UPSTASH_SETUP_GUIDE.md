# Phase 7 — Upstash Redis Setup Guide

**Status:** Implementation and mocked integration tests are verified locally (`10/10` tests in `src/lib/__tests__/quotaStore.test.ts`, including timeout `AbortError` handling). **No Upstash account or database exists yet — live connectivity has NOT been tested.**

---

## 1. Create the Redis Database (Owner Action)

1. Sign in at [console.upstash.com](https://console.upstash.com/).
2. Click **Create Database**:
   - **Name:** e.g. `beardbrief-staging` (use a **separate** database `beardbrief-prod` for production so staging never shares production quota or consent keys).
   - **Type:** Regional (single-region closest to your Vercel function region; EU region recommended if serving primarily EEA users).
   - **TLS:** Enabled (HTTPS REST API is always over TLS).
   - **Eviction:** Disable eviction for strict quota accuracy (keys already carry short TTLs: `24h` session, `48h` daily, `120s` session-mint).
   - Review pricing before confirming (do not select a paid tier without checking budget).

## 2. Copy Exact Credentials (Never Commit or Paste in Chat)

From the database details screen → **REST API**:

- **REST URL** (`https://...upstash.io`) → `UPSTASH_REDIS_REST_URL`
- **REST Token** → `UPSTASH_REDIS_REST_TOKEN`

## 3. Configure Environment Variables in Vercel

Set exact names (server-only, never `NEXT_PUBLIC_`):

- `UPSTASH_REDIS_REST_URL` (Preview → staging URL; Production → prod URL)
- `UPSTASH_REDIS_REST_TOKEN` (Preview → staging token; Production → prod token)
- `SESSION_SECRET` (random 32+ chars; use distinct values for Preview and Production)
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
  ```
- Optional on staging mock deployments to test Redis immediately: `REQUIRE_DURABLE_QUOTA=true`.

Redeploy after adding or updating environment variables.

## 4. Verify Live Connectivity Safely (No Secrets Exposed)

1. Call `GET https://<your-staging-url>/api/health`:
   - Confirm `"quotaStoreMode": "upstash-redis"`
   - Confirm `"durableQuotaConfigured": true`
   - Confirm `"sessionSigningConfigured": true`
   - Confirm `"status": "ok"` (no URLs or tokens appear in the response)
2. Walk `/start` in the browser and submit required consent (`POST /api/consent`).
3. Confirm HTTP `200` and `Set-Cookie` contains `__Host-bb_session` with `HttpOnly; SameSite=Lax; Path=/; Max-Age=86400; Secure`.
4. Open Upstash Console → **Data Browser**:
   - Confirm key format `beardbrief:v1:session:<64-char-sha256>`.
   - Confirm fields are ONLY `consentGranted`, `consentVersion`, `consentAtMs` (plus `totalCalls`, `regularCalls`, `retriesUsed`, `primaryStatus`, `softerStatus` after preview calls) — **no photos, prompts, IPs, emails, or raw cookie values**.
   - Confirm TTL is roughly `86400s` (`24h`).

## 5. Test Quota & Outage Behavior on Staging

- **Quota (when testing live Gemini):** Trigger Option A + Option B (`2` regular calls) → verify `totalCalls=2`. Attempt a 3rd regular call → expect HTTP `429`. Verify at most `1` retry for a failed slot (`totalCalls=3` hard max).
- **Consent revocation:** Click **Start over** (or uncheck required box on `/start`) → verify `consentGranted` flips to `"0"` while `totalCalls` and `retriesUsed` remain **unchanged**.
- **Outage fail-closed test (optional on staging only):** Temporarily set an invalid `UPSTASH_REDIS_REST_TOKEN` on staging, redeploy, and send `POST /api/consent` → confirm HTTP `503 storage_unavailable` with no fallback to in-memory storage and no token leaked. Restore the valid token and redeploy immediately.
