# BeardBrief

A mobile-first web app for people switching barbers: capture face photos on-device, pick beard preferences, review labeled illustrative previews, and print or save a plain-language barber brief.

## Key Properties

- **Adults 18+ only**, English UI, regional pricing/privacy for **US, EU, UK, and India**.
- **Privacy-first Phase 1:** Photos are cropped and re-encoded on-device (stripping EXIF metadata) and kept strictly in memory — no uploads, no browser storage, instant deletion.
- **No scoring, no medical advice:** Every preview is labeled `"Illustrative preview"` with an in-person barber checklist.
- **Zero-secret local run:** Supabase and real AI image providers are optional; defaults to an in-memory mock provider.
- **Session quota & editing consistency:** In live provider mode, `sessionId`, call counters, and retry limits (`2` initial previews + `1` retry = `3` hard max/session) persist across photo edits, preference edits, **Delete my photos**, and **Start over**. Replacing the 45° reference photo or changing only upkeep preserves valid previews; changing the front photo or visual beard settings marks old previews stale so they are never shown as matching the new edits.

## Prerequisites

- Node.js 20+ (tested on Node 24)
- npm 10+

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To verify the health endpoint:

```bash
curl http://localhost:3000/api/health
```

## Optional Environment Variables

Copy `.env.example` to `.env.local` if you want to enable optional services:

```bash
cp .env.example .env.local
```

- `NEXT_PUBLIC_IMAGE_PROVIDER` — Defaults to `mock`.
- `NEXT_PUBLIC_SUPABASE_URL` — Optional Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Optional Supabase anon key.

## Verification & Tests

```bash
npm run check      # ESLint, Prettier check, TypeScript type-check, Vitest unit tests
npm run build      # Production build
npm run test:e2e   # Playwright full mobile flow test (install Chromium once via npx playwright install chromium)
```

## Project Structure

- `src/config/brand.ts` — Single brand name constant (`BeardBrief`).
- `src/config/regions.ts` — Markets, currencies, privacy labels, and prices.
- `src/content/` — Editable UI copy and barber terminology.
- `src/lib/imageProvider/` — `ImageProvider` interface, mock provider, and env-selected factory.
- `src/lib/supabase/client.ts` — Optional Supabase client (returns `null` without env keys).
- `src/lib/store.tsx` — Single typed in-memory store for the full flow.
- `src/lib/brief.ts` — Preferences-to-brief builder.
- `src/lib/feasibility.ts` — Deterministic feasibility notes (no scoring/medical advice).
- `src/lib/region.ts` — Browser locale detection and currency formatting.
- `src/lib/image.ts` — On-device canvas crop and EXIF-stripping re-encode.
- `docs/image-provider-evaluation.md` — Blank comparison template for evaluating AI image services.

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Framework preset is auto-detected as **Next.js**. Default build command (`npm run build`) works without modification.
4. Optionally add `NEXT_PUBLIC_IMAGE_PROVIDER`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables.
5. Deploy. Confirm `/api/health` returns `{"status":"ok",...}`.
