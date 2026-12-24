/**
 * Legal placeholders requiring owner and qualified legal counsel input before launch.
 * Do NOT replace placeholders with invented business names, emails, or addresses.
 */
export const LEGAL_PLACEHOLDERS = {
  entityName: "[Legal Entity Name — Required]",
  contactEmail: "[privacy@example.com — Required]",
  postalAddress: "[Registered Business Address — Required]",
  grievanceOfficer: "[India DPDP Grievance Officer Name & Email — Required]",
  effectiveDate: "[Effective Date — YYYY-MM-DD]",
  governingJurisdiction: "[Governing Country / State — Required]",
  lastReviewedDate: "2026-12-23",
} as const;

export interface ExternalPolicyLink {
  label: string;
  url: string;
  description: string;
}

/**
 * Official Google policy and API documentation URLs verified on 2026-12-23.
 */
export const GOOGLE_POLICY_LINKS: ExternalPolicyLink[] = [
  {
    label: "Gemini API Additional Terms of Service",
    url: "https://ai.google.dev/gemini-api/terms",
    description:
      "Unpaid vs. Paid Services terms, 18+ restriction, and EEA/Switzerland/UK Paid Services mandate.",
  },
  {
    label: "Gemini API Zero Data Retention Guidance",
    url: "https://ai.google.dev/gemini-api/docs/zdr",
    description:
      "Conditions for stateless requests, abuse-monitoring logging notes, and ZDR requirements.",
  },
  {
    label: "Gemini API Logs and Datasets",
    url: "https://ai.google.dev/gemini-api/docs/logs-datasets",
    description:
      "Developer project log retention windows (7/14/28/55 days) and storage opt-out controls.",
  },
  {
    label: "Gemini API Pricing & Billing Tiers",
    url: "https://ai.google.dev/gemini-api/docs/pricing",
    description:
      "Free vs. Paid tier descriptions and image-generation billing structure.",
  },
  {
    label: "Google Generative AI Prohibited Use Policy",
    url: "https://policies.google.com/terms/generative-ai/use-policy",
    description:
      "Rules on biometric/personal-data consent, likeness alterations, tracking, and safety filters.",
  },
  {
    label: "Google Cloud Data Processing Addendum (CDPA)",
    url: "https://cloud.google.com/terms/data-processing-addendum",
    description:
      "Enterprise data processing terms and international transfer clauses (for Google Cloud / Vertex AI).",
  },
  {
    label: "Google DeepMind SynthID",
    url: "https://deepmind.google/technologies/synthid/",
    description:
      "Information on invisible SynthID watermarking embedded in Google AI-generated images.",
  },
];
