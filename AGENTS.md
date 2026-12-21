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
4. **On-device photo handling, in memory only.** Crop and re-encode photos on-device via canvas to strip EXIF metadata. In this phase, keep photos strictly in memory — no `localStorage`, `sessionStorage`, `IndexedDB`, cookies, or server uploads. "Delete my photos" and page refresh must leave no photo data behind.
5. **Separate, revocable marketing consent.** Marketing use of photos requires a separate, unchecked-by-default toggle that can be revoked independently of brief creation.
6. **Label every preview clearly.** Every generated/mock preview must be visibly labeled `"Illustrative preview"` and accompanied by a list of details a barber should check in person (e.g., density, growth direction, cowlicks).
7. **Secrets & destructive commands.** Never modify `.env` files, never commit secrets, and ask before running any command that deletes files or installs global packages.

## Editing Guidelines

- Keep the brand name defined only in `src/config/brand.ts`.
- Keep regions, currencies, privacy labels, and prices in `src/config/regions.ts`.
- Keep all UI copy and barber terminology in `src/content/`.
- Keep image generation behind `src/lib/imageProvider/` so providers can be swapped via `NEXT_PUBLIC_IMAGE_PROVIDER`.
- Maintain accessible semantics: proper labels, keyboard focus indicators, WCAG AA contrast, and ≥44px touch targets on mobile.

