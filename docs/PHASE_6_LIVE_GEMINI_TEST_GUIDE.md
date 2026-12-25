# Phase 6 — Guarded Live Gemini Test Guide

**Status:** Script implemented (`scripts/verify-gemini-live.mjs`). **No live Gemini API call has been executed in Phase 6.**

## Safety Distinction: `store: false` vs. Provider Retention

- BeardBrief sends top-level `store: false` on every `generateContent` call to opt out of Google AI Studio project request logging/storage (which may otherwise default to `store=true` on new paid projects created on/after October 26, 2026).
- **`store: false` is NOT a Zero Data Retention (ZDR) guarantee.** Google may still retain requests temporarily under its separate Paid Services abuse-monitoring policies (see `docs/image-provider-evaluation.md` and `https://ai.google.dev/gemini-api/docs/zdr`).

## Manual Owner Authorization Procedure

Only run this test after you have:

1. Created a **Paid Tier** billing-enabled Google Cloud / AI Studio project (required for EEA/Switzerland/UK users).
2. Restricted your API key to the **Generative Language API** and set a billing budget alert.
3. Verified AI Studio project request-logging settings.
4. Chosen **one** deliberately consented front-facing test image (`JPEG`, `PNG`, or `WebP`, `<= 1024×1024px`, `<= 4 MB`, adult 18+ only — never a third-party photo without permission).

### Step 1 — Run 1 Guarded Connectivity Check

Pass credentials via your shell session (never commit keys or ask an AI assistant to read `.env.local`):

**Windows PowerShell:**

```powershell
$env:ALLOW_LIVE_GEMINI_TEST="true"
$env:IMAGE_PROVIDER="gemini"
$env:GEMINI_API_KEY="YOUR_KEY_HERE"
$env:GEMINI_IMAGE_MODEL="gemini-nano-banana-2.1"
node scripts/verify-gemini-live.mjs --image path\to\consented-test.jpg
```

The script verifies every guard before making any call:

- Refuses to run without `ALLOW_LIVE_GEMINI_TEST=true`, `IMAGE_PROVIDER=gemini`, and `GEMINI_API_KEY`.
- Validates the input photo with `sharp` (`<= 4 MB`, `<= 1024px`, non-animated).
- Displays the model name, image size, and `"1 generateContent request"`.
- Requires interactive `"yes"` confirmation before calling Gemini.
- Validates the returned output image with `sharp` and prints only status, latency, output MIME/dimensions, and `store:false sent` — **never** prints API keys, cookies, or raw image bytes.

### Step 2 — Manual Eye-Check for Up to 6 Sample Images

After Step 1 succeeds, start the local dev server with your `.env.local` configured and run:

```bash
npm run test:previews
```

Inspect saved outputs in `tests/output/` (gitignored) for:

- Beard-only edit (no changes to face shape, jawline, eyes, nose, head hair, skin tone, glasses, background, or clothing).
- Realistic matching of ambient lighting and hair color.
- Consistent results across varied lighting and skin tones.
- No watermarks/text artifacts (beyond Google's invisible SynthID).
- Delete `tests/samples/` and `tests/output/` when finished.
