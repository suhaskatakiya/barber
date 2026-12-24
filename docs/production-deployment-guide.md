# Production Deployment Guide — BeardBrief (Vercel)

**Status:** Guide prepared and build verified locally on Next.js `16.5.3` (`mock` mode). **Not yet deployed** to Vercel or connected to live Upstash/Gemini accounts.

---

## 1. Prerequisites (Owner Actions)

Before deploying live previews:

1. A GitHub repository containing the approved BeardBrief commit.
2. A **Vercel** account with permission to import the repository.
3. An **Upstash Redis** database (REST API enabled; choose a region matching your Vercel deployment region and compliance needs).
4. A **Google AI Studio / Gemini API** Paid-Tier billing-enabled project and server-only API key (if enabling `IMAGE_PROVIDER=gemini`).
5. Completed owner/legal placeholders in `src/config/legal.ts` before opening to public users.

---

## 2. Import the Repository into Vercel

1. Go to [Vercel → New Project](https://vercel.com/new) and import the BeardBrief GitHub repository.
2. Confirm detected settings:
   - **Framework Preset:** Next.js (auto-detected)
   - **Node.js Version:** `22.x` or `24.x` (Project Settings → General → Node.js Version)
   - **Install Command:** `npm install` (default; uses `package-lock.json`)
   - **Build Command:** `npm run build` (default)
   - **Output Directory:** `.next` (default)
3. Do **not** commit `.env.local` to Git. Configure all variables inside Vercel Project Settings → Environment Variables.

---

## 3. Configure Environment Variables

See [`docs/production-environment-variables.md`](production-environment-variables.md) for the full table.

**Required for live Gemini production (`IMAGE_PROVIDER=gemini`):**

- `IMAGE_PROVIDER` = `gemini`
- `GEMINI_API_KEY` _(Secret — server-only, never `NEXT_PUBLIC_`)_
- `UPSTASH_REDIS_REST_URL` _(HTTPS URL from Upstash Console)_
- `UPSTASH_REDIS_REST_TOKEN` _(Secret — server-only)_
- `SESSION_SECRET` _(Secret — 32+ random characters, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`)_

**Recommended:**

- `APP_ORIGIN` = `https://your-production-domain.example` (matches canonical domain for strict CSRF/Origin checks)
- `GEMINI_IMAGE_MODEL` = `gemini-nano-banana-2.1`
- `PREVIEW_DAILY_CAP` = `20` (start low during rollout; raise intentionally after monitoring cost)
- `PREVIEW_TIMEOUT_MS` = `30000` (must stay `<= maxDuration = 45` on `/api/preview`)
- `SESSION_CREATE_PER_MIN_CAP` = `120`

---

## 4. Production Domain & Cookie Behavior

1. Attach your custom domain in **Vercel → Project Settings → Domains** and ensure HTTPS redirect is enabled.
2. Set `APP_ORIGIN` to the exact canonical origin (e.g., `https://beardbrief.com`, no trailing slash).
3. Session cookies automatically use `__Host-bb_session` with `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age=86400` on HTTPS requests.
4. Confirm `x-forwarded-proto: https` is active (automatic on Vercel).

---

## 5. Recommended Vercel Firewall / WAF Rules (External Layer — Owner Action)

Because BeardBrief intentionally avoids IP logging and device fingerprinting in app code, **per-IP rate limiting and DDoS/bot mitigation must be configured at the edge in Vercel Firewall / WAF**:

| Target Route        | Suggested Per-IP Limit                        | Shared-IP Considerations                                                            | Action             |
| :------------------ | :-------------------------------------------- | :---------------------------------------------------------------------------------- | :----------------- |
| `POST /api/preview` | `10` req / `1 min`, `40` req / `1 hr` per IP  | Generous enough for barbershops/cafes/offices behind NAT; blocks automated scraping | Rate Limit (`429`) |
| `POST /api/consent` | `20` req / `1 min` per IP                     | Allows page retries without friction                                                | Rate Limit (`429`) |
| `GET /api/session`  | `30` req / `1 min` per IP                     | Returning users reuse valid cookies without hitting this route frequently           | Rate Limit (`429`) |
| `ALL /api/*`        | Managed Bot Protection / Challenge (optional) | Prefer non-intrusive challenge on suspicious automated traffic only                 | Challenge / Log    |

**Status:** _Not yet configured_ — must be enabled in the Vercel dashboard after deployment.

---

## 6. Post-Deployment Verification

1. **Health check (no secrets exposed):**
   ```bash
   curl -i https://your-domain.example/api/health
   ```
   Verify HTTP `200`, header `Cache-Control: no-store, private, max-age=0`, and JSON:
   - `"imageProvider": "gemini"` (or `"mock"` if intentionally deploying mock first)
   - `"quotaStoreMode": "upstash-redis"`
   - `"durableQuotaConfigured": true`
   - `"sessionSigningConfigured": true`
   - `"liveConfigValid": true`
2. **Verify Redis connectivity safely (without exposing tokens):**
   - Run one legitimate `/start` flow in the browser (`POST /api/consent`).
   - Confirm `/api/consent` returns `200` (not `503 storage_not_configured` or `503 storage_unavailable`).
   - Confirm `Set-Cookie` contains `__Host-bb_session`, `HttpOnly`, `Secure`, `SameSite=Lax`.
   - In the Upstash Console Data Browser, confirm keys match `beardbrief:v1:session:<64-char-sha256>` with hash fields only (`consentGranted`, `consentVersion`, `consentAtMs`) and a `~24h` TTL — **no photos, prompts, IPs, or raw cookies**.
3. **Verify security headers:**
   ```bash
   curl -I https://your-domain.example/
   ```
   Confirm `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
4. **Verify CSRF / consent enforcement:**
   - Send a `POST` to `/api/preview` from a disallowed `Origin` (`https://evil.example`) → expect HTTP `403 cross_origin_rejected`.
   - Send a same-origin `POST` without calling `POST /api/consent` → expect HTTP `403 consent_required`.
5. **Confirm request-body logging:** Ensure Vercel log drains / observability tools do **not** capture raw JSON request bodies on `/api/preview`.

---

## 7. Common Deployment Errors & Diagnostics

| Symptom                                                          | Likely Cause                                                                                          | Fix                                                                                           |
| :--------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| `503 storage_not_configured` on `/api/preview` or `/api/consent` | Missing `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN`, or HTTP (non-HTTPS) URL in production | Set both HTTPS values in Vercel Environment Variables and redeploy                            |
| `503 storage_unavailable`                                        | Wrong Upstash token, paused/deleted Redis DB, or network timeout (`>5s`)                              | Check Upstash DB status and rotate REST token in Vercel if needed                             |
| `403 cross_origin_rejected`                                      | Custom domain does not match `APP_ORIGIN`                                                             | Set `APP_ORIGIN=https://your-exact-domain` (no trailing slash) and redeploy                   |
| `429 rate_limit_exceeded` on `/api/session`                      | Global per-minute session-mint cap hit (`SESSION_CREATE_PER_MIN_CAP`)                                 | Confirm no bot loop (enable Vercel Firewall); raise cap carefully if legitimate traffic grows |
| `504 timeout` on `/api/preview`                                  | Gemini took longer than `PREVIEW_TIMEOUT_MS` (`30s`)                                                  | Expected graceful failure; verify Google API status and region latency                        |
| Cookie not sent back on follow-up requests                       | Misconfigured HTTP proxy or non-HTTPS custom domain                                                   | Confirm HTTPS is enforced; `__Host-` cookies require HTTPS and `Path=/`                       |
