# AI Image Provider Evaluation Template

Use this template to evaluate 2–3 candidate AI image editing services before replacing the mock provider in `src/lib/imageProvider/`.

> Remember `AGENTS.md`: candidate providers **must** support beard-only editing without altering face shape or skin tone, must not return attractiveness scores or skin/medical advice, and must document clear data-retention and regional data-handling terms.

## Evaluation Criteria

| Criterion                     | Weight / Notes                                     | Provider A: `[Name]` | Provider B: `[Name]` | Provider C: `[Name]` |
| ----------------------------- | -------------------------------------------------- | -------------------- | -------------------- | -------------------- |
| **Endpoint / Model ID**       | API version or model name                          |                      |                      |                      |
| **Cost per preview (USD)**    | Include both front & 45° side calls                |                      |                      |                      |
| **Latency (p50 / p95)**       | Target mobile UX under ~10–15s                     |                      |                      |                      |
| **Beard-only edit quality**   | Accurate length, shape, neckline, cheek line       |                      |                      |                      |
| **Face preservation**         | No changes to jawline, nose, eyes, hair, skin tone |                      |                      |                      |
| **Inpainting / mask support** | Supports beard-region mask vs prompt-only edit     |                      |                      |                      |
| **Data retention policy**     | Zero retention / immediate deletion option?        |                      |                      |                      |
| **Model training opt-out**    | Guaranteed no training on user photos?             |                      |                      |                      |
| **EU data handling (GDPR)**   | EU region residency, DPA, SCCs                     |                      |                      |                      |
| **UK / India readiness**      | UK GDPR & India DPDP alignment                     |                      |                      |                      |
| **Rate limits & SLA**         | Requests/min, retry semantics, status page         |                      |                      |                      |
| **Overall recommendation**    | Pass / Hold / Reject + rationale                   |                      |                      |                      |

## Test Protocol

Run the same consented internal test set across each candidate:

- [ ] Front photo + 45° side photo (varied lighting and hair textures)
- [ ] Preferences: stubble / short / medium / long × boxed / rounded / full natural
- [ ] Verify jawline, ears, eyes, glasses (if any), background, and skin tone remain unchanged
- [ ] Inspect network payloads to confirm EXIF metadata is already stripped before upload
- [ ] Document deletion confirmation / retention window from vendor DPA

## Decision Log

- **Date:** `YYYY-MM-DD`
- **Selected provider:** `[Name]`
- **Fallback provider:** `[Name]`
- **Notes / open questions:**
