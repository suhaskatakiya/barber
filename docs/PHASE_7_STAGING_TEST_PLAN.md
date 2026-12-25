# Phase 7 — End-to-End Staging Smoke-Test Plan

**Status:** Cases marked **Local** already pass in automated Vitest/Playwright runs. **NO external staging deployment exists yet, so ZERO external staging tests have been executed.**

| #   | Smoke Test Case                                                                                               | Local Verification                                              | External Staging Verification             |
| :-- | :------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------- | :---------------------------------------- |
| 1   | Landing page loads (`/`), headline, CTA, privacy line, no overflow                                            | Verified (`e2e/full-flow.spec.ts`)                              | Not tested (awaiting deploy)              |
| 2   | Age (18+) & brief-only consent gate required; marketing unchecked                                             | Verified (`e2e/full-flow.spec.ts`, `securityHardening.test.ts`) | Not tested                                |
| 3   | Photo capture opens camera / file upload fallback; camera stops on delete                                     | Verified (mocked `getUserMedia` E2E)                            | Not tested (needs HTTPS + real device)    |
| 4   | Front & 45° photos cropped on-device, EXIF stripped, full `sharp` decode                                      | Verified (`imageDecodeServer.test.ts` + E2E)                    | Not tested                                |
| 5   | `Delete my photos` clears memory & stops camera; zero data after refresh                                      | Verified (`e2e/full-flow.spec.ts`)                              | Not tested                                |
| 6   | Preferences save and reflect in brief & live summary                                                          | Verified (`e2e/full-flow.spec.ts`)                              | Not tested                                |
| 7   | Mock preview flow produces Option A & Option B labeled `"Illustrative preview"`                               | Verified (`e2e/full-flow.spec.ts`)                              | Not tested                                |
| 8   | Preview error handling (partial success, per-option retry, timeout)                                           | Verified (`previewRoute.test.ts` + E2E)                         | Not tested                                |
| 9   | Quota enforcement (2 initial + 1 retry = 3 hard max, daily cap)                                               | Verified (mocked Redis Lua tests)                               | Not tested (needs live Upstash)           |
| 10  | Consent revocation (`DELETE /api/consent` / Start over) blocks new previews without resetting quota           | Verified (`securityHardening.test.ts`)                          | Not tested                                |
| 11  | Barber brief renders chosen option, 3-line instruction, notes, check-in-person list                           | Verified (`e2e/full-flow.spec.ts`)                              | Not tested                                |
| 12  | Print / Save as PDF hides `.no-print` chrome and preserves brief content                                      | Verified (`emulateMedia("print")` E2E)                          | Not tested (needs real A4/Letter printer) |
| 13  | `/privacy` and `/terms` load from footer; standalone marketing revocation works                               | Verified (`e2e/full-flow.spec.ts`)                              | Not tested                                |
| 14  | `GET /api/health` returns `200`, `no-store`, expected mode booleans, no secrets                               | Verified (`healthRoute.test.ts` + E2E)                          | Not tested                                |
| 15  | Cross-origin `POST /api/preview` rejected (`403`); spoofed `body.consent` rejected (`403`)                    | Verified (`securityHardening.test.ts`)                          | Not tested                                |
| 16  | Security headers (`CSP`, `HSTS` on HTTPS, `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `COOP`) | Verified (local HTTP; `HSTS` prod-only)                         | Not tested (needs deployed HTTPS)         |
| 17  | Deployment Protection blocks unauthenticated external visitors on staging                                     | N/A locally                                                     | Not tested (owner must enable in Vercel)  |

### Executing After Staging Deploy

Run items 1–17 against your private Vercel Preview URL in an authenticated browser session, plus verify headers with:

```bash
curl -I https://<your-staging-url>/
curl -i https://<your-staging-url>/api/health
```

Record pass/fail dates and exact HTTP status codes before considering any production promotion.
