# Phase 6 — Security Review

**Date:** `2026-12-24`  
**Status:** All known code-level security audit findings (`H-1`–`H-3`, `M-1`–`M-7`, `L-1`–`L-3`) are **fixed or mitigated in code**. Zero dependency vulnerabilities remain (`npm audit` and `npm audit --omit=dev`).

## Resolved Findings in Phase 6

### `L-1` — Full Server-Side Pixel Decoding (`src/lib/imageDecodeServer.ts`)

- **Previously:** Image validation checked MIME declaration, base64 structure, magic bytes, and binary header dimensions only. Crafted files with valid headers and truncated/corrupted bodies passed validation.
- **Now:** Uses `sharp` (`^0.35.6`, already transitive in Next.js 16 and now explicitly declared and externalized via `serverExternalPackages: ["sharp"]` in `next.config.ts`) to perform a real pixel decode (`failOn: "error"`, `limitInputPixels: 1,048,576`, `sequentialRead: true`, `animated: false`, `5s` timeout) inside both `POST /api/preview` (before mock or live provider processing) and `extractEditedImageFromGeminiResponse()`.
- **Format & abuse protection:** Accepts only decoded `jpeg`, `png`, and `webp` matching declared MIME; rejects `svg`, `gif`, `bmp`, `html`, animated/multi-page images, decompression bombs, truncated streams, corrupted scanlines, header-only fakes, files `> 4 MB`, and images `> 1024×1024px`.
- **Privacy:** Runs strictly in memory; zero disk writes; decoder errors are mapped to safe generic messages with no internal stack traces.

### `L-3` — Removal of Legacy `NEXT_PUBLIC_IMAGE_PROVIDER`

- **Previously:** `src/lib/imageProvider/server.ts` fell back to `NEXT_PUBLIC_IMAGE_PROVIDER` when `IMAGE_PROVIDER` was unset, and `src/lib/imageProvider/index.ts` read `process.env.NEXT_PUBLIC_IMAGE_PROVIDER`.
- **Now:** Removed all references from `server.ts`, `index.ts`, `.env.example`, and env docs. Provider selection is controlled exclusively by server-side `IMAGE_PROVIDER` and `GEMINI_API_KEY`. Static test in `src/lib/__tests__/previewRoute.test.ts` fails if `NEXT_PUBLIC_IMAGE_PROVIDER` ever reappears in client source files.

## Remaining Limitations & External Layers

- **Live external services not yet connected:** Upstash Redis, live Gemini API, and Vercel deployment headers/logging are verified via mocks/local builds only.
- **Per-IP / DDoS / bot protection:** Requires external **Vercel Firewall / WAF** configuration (app intentionally avoids IP logging and device fingerprinting).
- **Anonymous sessions & consent:** Server-bound `HttpOnly` cookie sessions prevent spoofing and race conditions, but cannot cryptographically verify a user's real human identity or age.
- **Prompt injection:** Mitigated via defense-in-depth (`systemInstruction`, sanitization, clause filtering, JSON data delimiting, upstream safety filters), but cannot be guaranteed 100% eliminated.
- **`store: false` vs. ZDR:** `store: false` opts out of AI Studio project request logging/storage; it does **not** guarantee Zero Data Retention against separate Google abuse-monitoring logs.
