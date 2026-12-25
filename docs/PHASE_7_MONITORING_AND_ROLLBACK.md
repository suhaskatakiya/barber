# Phase 7 — Monitoring, Incident Response & Rollback Guide

No paid external monitoring service has been added. Operational visibility relies on Vercel Runtime Logs, `GET /api/health`, Upstash Console metrics, and Google Cloud Billing alerts.

## 1. Operational Signals to Watch

BeardBrief emits structured, redacted JSON logs (`logProviderCall` in `src/lib/previewGuards.ts`):

```json
{
  "event": "preview_provider_call",
  "timestamp": "...",
  "provider": "gemini",
  "status": "ok",
  "durationMs": 1420
}
```

Fields logged: `event`, `timestamp`, `provider`, `status`, `durationMs`, and optional `code`.  
**Never logged:** images, base64 payloads, prompts, user notes, cookies, session IDs, API keys, Redis tokens, or IP addresses.

| Signal                          | Where to Monitor                                                                  | Action Threshold                                     |
| :------------------------------ | :-------------------------------------------------------------------------------- | :--------------------------------------------------- |
| App availability & config       | `GET /api/health` (`status: "ok" \| "degraded"`)                                  | Alert on non-200 or `status: "degraded"`             |
| Redis connectivity failures     | Runtime logs `code: "storage_unavailable"` / `"storage_not_configured"`           | Immediate investigation (check Upstash status/token) |
| Preview API failures & timeouts | Runtime logs `code: "provider_error"`, `"timeout"`, `"blocked"`, `"empty_result"` | Spike >10% over 15 min → check Gemini status         |
| Quota / session-mint abuse      | Runtime logs `code: "daily_cap_exceeded"`, `"rate_limit_exceeded"`                | Enable/tighten Vercel Firewall per-IP rule           |
| Spend spike                     | Google Cloud Billing Budget Alerts & Upstash usage alerts                         | Set alerts at 50%, 80%, and 100% of monthly cap      |
| Deployment errors / 5xx         | Vercel Deployments → Runtime Logs / Observability                                 | Roll back if sustained 5xx after deploy              |

## 2. Fast Rollback & Incident Response

### Scenario A — Unexpected Gemini Spend, Bad Output, or Privacy Concern

1. In **Vercel → Project Settings → Environment Variables**, change `IMAGE_PROVIDER` to `mock`.
2. **Redeploy** the current commit (takes ~30–60s). Photos immediately stay strictly on-device.
3. Check `GET /api/health` returns `"imageProvider": "mock"`, `"liveProviderConfigured": false`.
4. Rotate `GEMINI_API_KEY` in Google AI Studio if exposure is suspected.

### Scenario B — Broken Deployment

1. In **Vercel → Deployments**, select the last known healthy deployment.
2. Click **⋯ → Instant Rollback**.
3. Re-verify `GET /api/health` and core mock flow.

### Scenario C — Suspected Redis Token or Session Secret Compromise

1. Rotate `UPSTASH_REDIS_REST_TOKEN` in Upstash Console and update Vercel env var.
2. Rotate `SESSION_SECRET` (new 32+ random bytes) in Vercel env var — existing cookies are immediately invalidated cleanly.
3. Redeploy and confirm `GET /api/health` shows `durableQuotaConfigured: true`, `sessionSigningConfigured: true`, `status: "ok"`.
4. Optional: lower `PREVIEW_DAILY_CAP` temporarily until traffic normalizes.

### Scenario D — Upstash Outage

- BeardBrief **fails closed** (`503 storage_unavailable`) when Upstash is unreachable in live production — it will **not** silently run unprotected in memory.
- Wait for Upstash recovery or switch `IMAGE_PROVIDER=mock` temporarily so users can still build briefs on-device without AI previews.
