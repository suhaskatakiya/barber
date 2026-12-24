# Production Environment Variables — BeardBrief

Never place secrets in `.env.local` committed to Git or prefix server secrets with `NEXT_PUBLIC_`.  
See `.env.example` for commented local templates.

---

## Variable Reference

| Variable                        | Required?                             | Secret?              | Exposure    | Default                        | Validation / Notes                                                                                                                  |
| :------------------------------ | :------------------------------------ | :------------------- | :---------- | :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------- |
| `IMAGE_PROVIDER`                | Optional (set `gemini` for live)      | No                   | Server-only | `mock`                         | `"mock"` or `"gemini"`. Mock keeps all photos strictly on-device.                                                                   |
| `GEMINI_API_KEY`                | Required when `IMAGE_PROVIDER=gemini` | **Yes**              | Server-only | _(none)_                       | Google AI Studio / Gemini API key (Paid Tier recommended/required for EEA/UK/Switzerland). Passed only via `x-goog-api-key` header. |
| `GEMINI_IMAGE_MODEL`            | Optional                              | No                   | Server-only | `gemini-nano-banana-2.1`       | Restricted to `/^[a-zA-Z0-9._-]+$/`; unsafe strings fall back to default.                                                           |
| `UPSTASH_REDIS_REST_URL`        | **Required** for live prod            | No (treat carefully) | Server-only | _(none)_                       | Must be a valid `https://` Upstash REST endpoint in production.                                                                     |
| `UPSTASH_REDIS_REST_TOKEN`      | **Required** for live prod            | **Yes**              | Server-only | _(none)_                       | Bearer token for Upstash REST `EVAL` calls. Never exposed in client or logs.                                                        |
| `SESSION_SECRET`                | **Required** for live prod            | **Yes**              | Server-only | _(none)_                       | HMAC-SHA256 secret for signing `HttpOnly` session cookies. Minimum `16` chars; **`32+` random bytes recommended**.                  |
| `REQUIRE_DURABLE_QUOTA`         | Optional                              | No                   | Server-only | `false`                        | `"true"` enforces Upstash Redis even in dev/staging mock mode.                                                                      |
| `APP_ORIGIN`                    | Recommended in prod                   | No                   | Server-only | _(request host / Vercel URLs)_ | Exact canonical HTTPS origin (e.g., `https://beardbrief.com`, no trailing slash) used by CSRF/Origin validation.                    |
| `REQUIRE_ORIGIN_HEADER`         | Optional                              | No                   | Server-only | `true` in prod, `false` in dev | `"true"` rejects state-changing requests missing `Origin`/`Referer` outside production too.                                         |
| `PREVIEW_DAILY_CAP`             | Optional                              | No                   | Server-only | `20`                           | Positive integer capping total daily live preview calls across all sessions.                                                        |
| `PREVIEW_TIMEOUT_MS`            | Optional                              | No                   | Server-only | `30000`                        | Timeout in ms (`1000`–`30000`) for upstream Gemini requests.                                                                        |
| `SESSION_CREATE_PER_MIN_CAP`    | Optional                              | No                   | Server-only | `120`                          | Positive integer softly capping brand-new anonymous sessions created per UTC minute (no IPs stored).                                |
| `NEXT_PUBLIC_SUPABASE_URL`      | Optional (unused currently)           | No                   | Public      | _(none)_                       | App runs cleanly without Supabase.                                                                                                  |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional (unused currently)           | Public anon key      | Public      | _(none)_                       | App runs cleanly without Supabase.                                                                                                  |
| `NEXT_PUBLIC_IMAGE_PROVIDER`    | Legacy fallback                       | No                   | Public      | `mock`                         | Server `IMAGE_PROVIDER` always takes precedence. Safe to omit.                                                                      |

---

## Automated Validation (`src/lib/productionConfig.ts`)

`validateProductionConfig(env)` checks all required live variables without ever returning or logging secret values:

- Missing or placeholder values (`your-...`, `replace-...`, etc.) fail readiness (`readyForLiveProduction: false`).
- Non-HTTPS `UPSTASH_REDIS_REST_URL` fails readiness.
- `SESSION_SECRET < 16` chars fails readiness; `< 32` chars emits a warning.
- Any variable matching `NEXT_PUBLIC_*(SECRET|TOKEN|PRIVATE|API_KEY|GEMINI|UPSTASH|REDIS)` emits an error.
- `GET /api/health` exposes only the boolean `liveConfigValid` — never variable names or values.

---

## Gemini Paid-Tier & Owner Key Requirements

1. **Billing tier:** Use a **Paid Tier** Google Cloud / AI Studio billing-enabled project before processing real user photos. EEA, Switzerland, and UK users require Paid Services under Google's Gemini API Terms.
2. **API key restrictions:** Create a dedicated server key in Google AI Studio / Google Cloud Console, restrict it to the **Generative Language API** only, and set spend/budget alerts in Google Cloud Billing.
3. **AI Studio request storage:** Google's docs note new paid projects created on/after **October 26, 2026** may default to `store=true`. BeardBrief sends `store: false` on every request as a per-request opt-out, which does **not** guarantee Zero Data Retention because separate abuse-monitoring logs may still apply.
4. **Regional data handling:** Standard Gemini Developer API endpoints do not offer guaranteed EU-only data residency; evaluate Vertex AI with regional endpoints if required by counsel.
