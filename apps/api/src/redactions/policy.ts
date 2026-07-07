import type {
  BuiltInRedactionCategory,
  EffectiveRedactionPolicy,
  RedactionPolicy
} from "../db/schema.js";

export const DEFAULT_REDACTION_CATEGORIES: BuiltInRedactionCategory[] = [
  "email",
  "phone",
  "id_number",
  "bank_card",
  "person_name",
  "address",
  "org"
];

export const REQUEST_POLICY_VERSION = "request-v1" as const;
export const DEFAULT_POLICY_VERSION = "modeio-default-pii-v1" as const;

export type RedactionPolicySummary = {
  source: EffectiveRedactionPolicy["source"];
  version: EffectiveRedactionPolicy["version"];
  enabled_categories: BuiltInRedactionCategory[];
  custom_terms_count: number;
};

export const resolveRedactionPolicy = (
  policy: RedactionPolicy | null
): EffectiveRedactionPolicy => {
  if (!policy) {
    return {
      source: "modeio_default",
      version: DEFAULT_POLICY_VERSION,
      enabled_categories: DEFAULT_REDACTION_CATEGORIES,
      custom_terms: []
    };
  }

  return {
    source: "request",
    version: REQUEST_POLICY_VERSION,
    enabled_categories:
      policy.enabled_categories ?? DEFAULT_REDACTION_CATEGORIES,
    custom_terms: policy.custom_terms ?? []
  };
};

export const serializePolicySummary = (
  policy: EffectiveRedactionPolicy
): RedactionPolicySummary => ({
  source: policy.source,
  version: policy.version,
  enabled_categories: policy.enabled_categories,
  custom_terms_count: policy.custom_terms.length
});
