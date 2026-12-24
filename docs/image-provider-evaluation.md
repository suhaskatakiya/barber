# AI Image Provider Evaluation & Gemini API Privacy Research

> **Remember `AGENTS.md`:** Candidate providers **must** support beard-only editing without altering face shape or skin tone, must not return attractiveness scores or skin/medical advice, and must document clear data-retention and regional data-handling terms.
>
> **Important disclaimer:** This document summarizes publicly available official Google documentation reviewed on **2026-12-23**. It is technical/operational research — **not legal advice** and **not a claim of GDPR, UK GDPR, India DPDP, or US state privacy compliance**. Consumer Gemini app terms are **distinct** from Gemini Developer API terms and are not relied upon here.

---

## Provider Comparison Matrix

| Criterion                     | Weight / Notes                                     | Provider A: Google Gemini Developer API (Paid Tier)                                                                                                                                                                   | Provider B: Google Cloud Vertex AI _(candidate)_                                      | Provider C: `[Alternative]` |
| ----------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------- |
| **Endpoint / Model ID**       | API version or model name                          | `v1beta/models/gemini-nano-banana-2.1:generateContent` (`1K`, `3:4`)                                                                                                                                                  | Verify model availability & region endpoint in Vertex AI                              |                             |
| **Cost per preview (USD)**    | 2 front calls + up to 1 retry/session              | **Unverified** — confirm exact `1K` image token/asset price in live billing console                                                                                                                                   | Verify Vertex AI pricing                                                              |                             |
| **Latency (p50 / p95)**       | Target mobile UX under ~10–15s                     | **Not yet benchmarked** (30s timeout configured)                                                                                                                                                                      | Not yet benchmarked                                                                   |                             |
| **Beard-only edit quality**   | Accurate length, shape, neckline, cheek line       | **Not yet tested** with real sample photos                                                                                                                                                                            | Not yet tested                                                                        |                             |
| **Face preservation**         | No changes to jawline, nose, eyes, hair, skin tone | Prompt-only currently; **not yet tested**                                                                                                                                                                             | Prompt-only (or verify mask support)                                                  |                             |
| **Inpainting / mask support** | Mask-based vs prompt-only edit                     | BeardBrief currently uses prompt-only `inlineData`; verify native mask behavior                                                                                                                                       | Verify                                                                                |                             |
| **Data retention policy**     | Zero retention / deletion window                   | Limited retention for abuse monitoring (docs cite **55 days** for abuse monitoring & default project logs; configurable `7/14/28/55` days for developer logs). ZDR requires stateless usage + project-level exemption | Enterprise configuration; abuse-log exemption / caching controls via Cloud governance |                             |
| **Model training opt-out**    | No training on user photos?                        | **Paid Services:** Google states prompts/files/responses are **not** used to train/improve products. **Unpaid/Free Tier:** Google **uses** content + human review outside EEA/CH/UK                                   | No training on customer data under Cloud DPA                                          |                             |
| **EU data handling (GDPR)**   | Residency, DPA, SCCs                               | **Paid Services required** for EEA, Switzerland, and UK end-users. Limited/no Vertex-grade region pinning. Legal review required                                                                                      | Stronger fit: regional/multi-region residency options + Google Cloud CDPA / SCCs      |                             |
| **UK / India readiness**      | UK GDPR & India DPDP                               | UK requires Paid Services. No India-specific DPDP legal certification verified                                                                                                                                        | Verify India region availability & CDPA terms                                         |                             |
| **Rate limits & SLA**         | Requests/min, SLA                                  | Paid tier raises quotas vs free tier; verify exact production SLA                                                                                                                                                     | Enterprise Cloud SLA options                                                          |                             |
| **Overall recommendation**    | Pass / Hold / Reject + rationale                   | **Hold for dev/early paid testing only** (Paid tier strictly required; evaluate Vertex AI before EU/UK/regulated commercial launch)                                                                                   | **Recommended candidate to evaluate for commercial launch**                           |                             |

---

## Gemini Developer API Privacy & Data Handling Findings

_Reviewed: **2026-12-23**. Scope: Google Gemini Developer API (`ai.google.dev` / Google AI Studio), **not** consumer Gemini Apps._

### 1. Free Tier (Unpaid Services) vs. Paid Tier (Paid Services)

- **Verified (Unpaid Services / Free Tier):**
  - When calling the Gemini API or AI Studio **without** an active linked Cloud Billing account, Google may use submitted content (prompts, system instructions, cached content, uploaded files including images) and generated responses to provide, improve, and develop Google products, services, and machine learning technologies.
  - **Human reviewers** may read, annotate, and process API inputs and outputs (Google states it takes steps to disconnect data from the Google Account and API key before review).
  - Official terms explicitly warn: _"Do not submit sensitive, confidential, or personal information to the Unpaid Services."_
  - _Exception noted in terms:_ Users located in the **EEA, Switzerland, or the UK** receive Paid Services data-use protections even on unpaid quotas.
- **Verified (Paid Services / Billing Enabled):**
  - When linked to an active Cloud Billing account, Google states it **does not** use prompts, uploaded files, cached content, or generated responses to train or improve its products or machine learning technologies.
  - _Model tuning caveat:_ Content uploaded specifically for custom model tuning is used to tune/re-tune that custom model (BeardBrief does not use model tuning).

### 2. Model Training on Submitted Images & Prompts

- **Verified:** On **Free/Unpaid Tier** (outside EEA/CH/UK), submitted facial photos and prompts **may** be used for model training and human review.
- **Verified:** On **Paid Tier**, Google states submitted images and prompts are **not** used for training or product improvement (unless explicitly opted into feedback/shared datasets or model tuning).
- **Verified (BeardBrief posture):** BeardBrief sends only the cropped, EXIF-stripped front photo via stateless `inlineData` (`generateContent`) — never the File API, Context Caching, Interactions API, Live API, or Grounding.

### 3. Logging, Abuse Monitoring & Retention Periods

- **Verified (Abuse Monitoring):** Even on Paid Services, Google retains prompts/contextual info/outputs for a limited period solely to detect and prevent violations of the Prohibited Use Policy, maintain safety/security, and comply with legal/regulatory requirements. Developer documentation references **55 days** for abuse monitoring logs.
- **Verified (Developer Project Logs & Oct 26, 2026 Default):** For billing-enabled projects in AI Studio, developer-accessible logs default to a **55-day** retention window and can be configured to **7, 14, 28, or 55 days** (logs explicitly saved to custom datasets persist until manually deleted). For **new paid-tier projects created on or after October 26, 2026**, Google's docs note request logging/storage (`store=true`) is enabled by default for `generateContent` calls — verify/disable globally in AI Studio Settings or pass `store=false` per request before live user launch.
- **Verified (Grounding Exception — Not Used by BeardBrief):** Grounding with Google Search/Maps carries separate **30-day** retention windows. BeardBrief does not enable Grounding.
- **Verified (Zero Data Retention — ZDR):** Paid Developer API accounts do **not** get ZDR automatically by default. Achieving ZDR requires stateless requests (no File API, no Context Caching, no Live API, no Grounding, no stored Interactions) **plus** a formal project-level abuse-monitoring logging exemption/approval from Google.
- **Unclear / Needs Verification:** Exact retention behavior for **image bytes** inside Paid-tier abuse-monitoring logs vs. text logs, and exact eligibility criteria/approval timelines for a Developer API ZDR exemption.

### 4. Paid API Privacy Protections & Commercial Requirements

- **Verified (Commercial & Age Restrictions):**
  - Google AI Studio and the Gemini API are intended for **professional / business / developer use**.
  - Developers must be **18+**, and API Clients are **prohibited** from being directed toward or likely to be accessed by individuals **under 18** (consistent with BeardBrief's 18+ gate).
- **Verified (Mandatory Paid Tier for EEA / Switzerland / UK):**
  - Developers making API Clients available to users located in the **EEA, Switzerland, or the United Kingdom** **must** use **Paid Services** (free-tier API usage is prohibited for serving those end-users).
- **Verified (SynthID Watermarking):**
  - Google embeds an invisible **SynthID** digital watermark into generated images by default at creation time (no extra parameter required; no watermark metadata field returned in JSON). BeardBrief additionally labels every preview `"Illustrative preview"`.
- **Unclear / Needs Verification:** Whether BeardBrief's exact EU/UK/India end-user flows require any additional AI-generated media disclosure wording beyond `"Illustrative preview"` (e.g., EU AI Act transparency obligations).

### 5. Data Processing Agreements & International Transfers

- **Verified (Gemini Developer API — Paid Services):** Google states data is processed under the _Data Processing Addendum for Products Where Google is a Data Processor_.
- **Verified (Google Cloud / Vertex AI):** Governed by the broader **Cloud Data Processing Addendum (CDPA)** (`cloud.google.com/terms/data-processing-addendum`), which incorporates EU Standard Contractual Clauses (SCCs) and UK/Swiss transfer addenda, plus native regional data residency pinning and Assured Workloads options.
- **Unclear / Needs Verification:** Exact legal difference between the self-serve Developer API processor addendum and the full Google Cloud CDPA regarding SCC modules, subprocessor lists, audit rights, data-residency commitments, and **India DPDP Act** cross-border rules for BeardBrief's specific entity and billing setup.

### 6. Restrictions Relevant to Facial Photographs

- **Verified (Generative AI Prohibited Use Policy):**
  - Prohibits using **personal data or biometrics without legally required consent**.
  - Prohibits tracking or monitoring people without consent.
  - Prohibits non-consensual intimate imagery (NCII) and deceptive likeness/impersonation uses.
  - Prohibits bypassing safety filters or jailbreaking models.
  - Google also provides an 18+ reporting pathway allowing individuals to report unauthorized AI alterations of their likeness.
- **Verified (BeardBrief Alignment Notes):**
  - Users submit their **own** photos with explicit 18+ and brief-only consent; no facial recognition, attractiveness scoring, or tracking is performed.
  - BeardBrief transmits only the front photo (EXIF stripped on-device) and never stores photos on BeardBrief's server.
  - **Risk:** Nothing technically prevents a user from uploading a photo of someone else without consent — address in Terms of Service / user attestation and abuse monitoring.

---

## Tier Recommendation for BeardBrief

| Use Case                                             | Recommended Tier                                                 | Rationale                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Synthetic non-human fixtures / mock UI dev**       | Mock mode (`IMAGE_PROVIDER=mock`)                                | Zero cost, zero external data transmission.                                                                                                                                                                                                                                                                                     |
| **Internal/founder dev testing with real photos**    | **Gemini Developer API — Paid Tier only** (billing enabled)      | Never use Free/Unpaid Tier with real personal face photos (risk of model training and human review). Verify billing is actively linked before uploading any real photo.                                                                                                                                                         |
| **Commercial product serving US, EU, UK, and India** | **Minimum: Paid Tier; strongly evaluate Google Cloud Vertex AI** | Serving EEA, Switzerland, and UK users **requires** Paid Services under Google's terms. For commercial launch with facial photos across EU/UK/India, Vertex AI offers clearer enterprise governance (CDPA/SCCs, regional/EU multi-region data residency, caching/logging controls, and stronger SLA) than self-serve AI Studio. |

---

## Source List (Official Google Docs & Legal Pages)

_All reviewed on **2026-12-23**. Note: verify live page wording before launch as Google updates AI terms frequently._

1. **Gemini API Additional Terms of Service** (Unpaid vs. Paid Services, 18+ requirement, EEA/CH/UK Paid Services mandate, human review, DPA reference) — `https://ai.google.dev/gemini-api/terms`
2. **Gemini API Logs and Datasets** (`55-day` default retention, configurable `7/14/28/55` days, Oct 26, 2026 `store=true` default, custom dataset exception, Paid vs. Unpaid handling) — `https://ai.google.dev/gemini-api/docs/logs-datasets`
3. **Gemini API Pricing & Billing Tiers** (Free vs. Paid tiers, image billing metrics) — `https://ai.google.dev/gemini-api/docs/pricing`
4. **Gemini API Zero Data Retention (ZDR) Guidance** (stateless requirements & abuse-log exemption) — `https://ai.google.dev/gemini-api/docs/zdr`
5. **Google Generative AI Prohibited Use Policy** (biometrics/personal data consent, NCII, likeness/impersonation, tracking, safety-filter bypass) — `https://policies.google.com/terms/generative-ai/use-policy`
6. **Google Cloud Data Processing Addendum (CDPA)** (EU SCCs, UK/Swiss addenda, subprocessors, processor obligations for Vertex AI / Cloud) — `https://cloud.google.com/terms/data-processing-addendum`
7. **Google DeepMind SynthID Documentation** (invisible watermarking of AI-generated images) — `https://deepmind.google/technologies/synthid/`
8. **Vertex AI Data Governance / Residency Documentation** (regional pinning, multi-region EU, no training on customer data) — `https://cloud.google.com/vertex-ai/generative-ai/docs/data-governance`

---

## Unresolved Questions Requiring Legal Review

1. **Biometric / special-category classification:** Under EU GDPR (Art. 9), UK GDPR, US state biometric laws (e.g., BIPA/CUBI), and India DPDP, does sending a cropped facial photograph to Gemini solely for visual beard editing (no identification/templates) trigger special-category / biometric consent requirements?
2. **Developer API DPA vs. Cloud CDPA:** Which exact addendum governs BeardBrief's billing account if using `ai.google.dev` Paid Tier vs. Vertex AI, and are EU SCCs / UK IDTA / Swiss addenda executed automatically for BeardBrief's corporate entity?
3. **Exact retention of image payloads in abuse monitoring:** Confirm with Google whether raw uploaded/generated **image bytes** are kept in Paid-tier abuse-monitoring logs for 55 days, and whether a ZDR abuse-logging exemption is obtainable before launch.
4. **India DPDP Act requirements:** Confirm cross-border transfer rules, notice language, grievance-officer requirement, and consent-withdrawal mechanics required before launching paid previews in India.
5. **Age verification adequacy:** Is an unchecked 18+ self-attestation checkbox sufficient to satisfy both Google's API Client rule (_"not directed toward or likely to be accessed by individuals under 18"_) and regional age laws?
6. **AI transparency / watermarking laws:** Confirm whether `"Illustrative preview"` + SynthID satisfies EU AI Act synthetic-media disclosure rules (and any equivalent UK/US/India rules) for beard-edit previews.
7. **Third-party photos & likeness abuse:** Define Terms of Service warranty confirming users only upload photos of themselves (or have explicit legal permission), plus a takedown/complaint workflow.
8. **Actual `gemini-nano-banana-2.1` unit pricing & hosting logs:** Verify exact USD cost per `1K` image call in the Google Cloud Billing Console and confirm Vercel/hosting request logging does not retain `POST /api/preview` JSON bodies.
9. **Consumer vs. enterprise billing account setup:** Confirm BeardBrief's API key belongs strictly to a **Paid Tier** billing-enabled project (not an unpaid/free key) with AI Studio prompt logging disabled or set to minimum retention (`7 days`) where ZDR is not yet granted.

---

## Test Protocol

Run the same consented internal test set across each candidate:

- [ ] Front photo + 45° side photo (varied lighting and hair textures)
- [ ] Preferences: stubble / short / medium / long × boxed / rounded / full natural
- [ ] Verify jawline, ears, eyes, glasses (if any), background, and skin tone remain unchanged
- [ ] Inspect network payloads to confirm EXIF metadata is already stripped before upload and only front photo leaves the device
- [ ] Document deletion confirmation / retention window from vendor DPA and live billing cost per preview

## Decision Log

- **Date:** `2026-12-23`
- **Selected provider (Phase 2 dev/test):** `Google Gemini Developer API — gemini-nano-banana-2.1 (Paid Tier only for real photos)`
- **Production candidate to evaluate:** `Google Cloud Vertex AI (for CDPA/SCCs, region pinning, and enterprise logging controls)`
- **Fallback provider:** `[Pending evaluation]`
- **Notes / open questions:** Live Gemini key testing and legal counsel sign-off are still pending.
