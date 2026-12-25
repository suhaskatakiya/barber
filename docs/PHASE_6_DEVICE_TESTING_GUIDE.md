# Phase 6 — Real-Device & Print Testing Guide

**Status:** Automated Chromium responsive (`320px`–`1440px`), `@media print` emulation, and mocked camera-cleanup tests pass locally. **Physical Android, iPhone, and physical printer checks have NOT yet been performed** and require real hardware.

---

## 1. Android (Chrome)

- [ ] Open deployed HTTPS URL in Chrome on Android.
- [ ] Confirm `/start` validates 18+ and brief-only consent before continuing; confirm marketing checkbox starts unchecked.
- [ ] Tap **Use camera** on Front view: verify permission prompt, allow access, confirm live mirrored preview + oval overlay.
- [ ] Capture front photo and confirm saved image keeps true (unmirrored) orientation and shows `"EXIF stripped · In memory"`.
- [ ] Open camera on 45° side view, switch to **Cancel camera**, verify camera indicator turns off immediately.
- [ ] Test **Delete my photos** while camera is open: confirm camera indicator turns off immediately and both previews clear.
- [ ] Test **Choose photo** (gallery upload) and **Replace**.
- [ ] Toggle Airplane Mode briefly during preview generation: verify friendly error/retry messaging (no raw stack traces or blank screen).
- [ ] Complete `/preferences` → `/previews` → `/brief`; tap **Print / Save as PDF** and inspect saved PDF.

## 2. iPhone (Safari)

- [ ] Open deployed HTTPS URL in Safari on iOS.
- [ ] Verify `/start` consent step, unchecked marketing checkbox, and sticky header step bar readability.
- [ ] Tap **Use camera**: verify Safari camera permission flow and `playsInline` live feed (no fullscreen takeover).
- [ ] Capture front & 45° photos; test uploading a HEIC/JPEG photo from iOS Photos (verify graceful processing or clear error if unsupported).
- [ ] Navigate away (Back / forward / switch apps / lock screen): confirm iOS orange camera privacy dot turns off immediately.
- [ ] Test **Delete my photos** and page reload: confirm zero photos remain.
- [ ] Review `/previews` and `/brief` layout on narrow iPhone SE / standard / Pro Max widths; test **Share → Print → Save as PDF**.

## 3. Physical Printing (A4 & US Letter)

- [ ] **A4 (210 × 297 mm):** Print or export PDF from Chrome and Safari. Confirm no horizontal clipping, buttons/header/footer (`.no-print`) are hidden, photos remain crisp and proportioned, `"Illustrative preview"` badges render cleanly, and `"Check in person before cutting"` checkboxes are readable and tickable with a pen.
- [ ] **US Letter (8.5 × 11 in):** Repeat above and confirm no awkward mid-card page splits (`.print-avoid-break`) and 1–2 balanced pages maximum.
- [ ] Confirm contrast in **black-and-white / grayscale** print mode (checkbox borders, headings, numbered 1-2-3 instructions).
