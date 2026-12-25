# AGENTS.md — BeardBrief

## Stack

- **Framework:** Next.js App Router (TypeScript, strict mode)
- **Styling:** Tailwind CSS v4 (mobile-first, plus `@media print` for A4/Letter)
- **State:** Single typed React context + reducer store, in memory only (no storage persistence for photos)
- **Backend/Auth (optional):** `@supabase/supabase-js` wired to return `null` when env keys are absent
- **Testing:** Vitest (unit tests), Playwright (mobile E2E flow)
- **Quality:** ESLint, Prettier, TypeScript (`tsc --noEmit`)

## Commands

```bash
npm run dev           # Start local dev server on http://localhost:3000
npm run build         # Production build
npm run start         # Run production server
npm run lint          # ESLint check
npm run format        # Format all files with Prettier
npm run format:check  # Check formatting with Prettier
npm run typecheck     # TypeScript type-check (no emit)
npm run test          # Run Vitest unit tests
npm run test:e2e      # Run Playwright mobile E2E test
npm run check         # lint + format:check + typecheck + unit tests
```

## Non-Negotiable Rules

1. **No attractiveness scores or ratings.** Never compute, display, or imply numeric scores, rankings, star ratings, or "best match" labels about a user's face or beard.
2. **Edits change beard only.** Previews must never alter face shape, jaw structure, eyes, hair, or skin tone.
3. **No skin or medical advice.** Do not diagnose, recommend treatments, or comment on skin conditions, hair loss, or health.
4. **On-device photo handling & no server photo storage.** Crop and re-encode photos on-device via canvas to strip EXIF metadata. Keep photos in browser memory only — no `localStorage`, `sessionStorage`, `IndexedDB`, or cookies, and no photo storage on BeardBrief's server. In **mock mode**, photos stay strictly on-device. When **live Gemini previews** are enabled (`IMAGE_PROVIDER=gemini` with `GEMINI_API_KEY`), only the cropped, EXIF-stripped front photo is temporarily transmitted through `/api/preview` to Google Gemini under Google's applicable data handling and retention terms; the 45° side photo always stays on-device. "Delete my photos" and page refresh must leave no photo data behind in browser memory.
5. **Separate, revocable marketing consent.** Marketing use of photos requires a separate, unchecked-by-default toggle that can be revoked independently of brief creation.
6. **Label every preview clearly.** Every generated/mock preview must be visibly labeled `"Illustrative preview"` and accompanied by a list of details a barber should check in person (e.g., density, growth direction, cowlicks).
7. **Secrets & destructive commands.** Never modify `.env` files, never commit secrets, and ask before running any command that deletes files or installs global packages.

## Editing Guidelines

- Keep the brand name defined only in `src/config/brand.ts`.
- Keep regions, currencies, privacy labels, and prices in `src/config/regions.ts`.
- Keep all UI copy and barber terminology in `src/content/`.
- Keep image generation behind `src/lib/imageProvider/` (server-only live selection via `IMAGE_PROVIDER` and `GEMINI_API_KEY`, never `NEXT_PUBLIC_` for secrets).
- Maintain accessible semantics: proper labels, keyboard focus indicators, WCAG AA contrast, and ≥44px touch targets on mobile.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
