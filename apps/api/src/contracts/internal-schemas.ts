import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { Ajv2020, type ErrorObject } from "ajv/dist/2020.js";

const ajv = new Ajv2020({ strict: false });

const __dirname = dirname(fileURLToPath(import.meta.url));

const loadSchema = (filename: string) =>
  JSON.parse(
    readFileSync(
      join(__dirname, "..", "..", "..", "..", "packages", "contracts", "schemas", "internal", filename),
      "utf8"
    )
  ) as object;

const usageSettlementInputValidator = ajv.compile(
  loadSchema("usage-settlement-input.schema.json")
);

const formatErrors = (errors: ErrorObject[] | null | undefined) =>
  errors
    ?.map((error) => `${error.instancePath || "/"} ${error.message ?? ""}`.trim())
    .join("; ") ?? "unknown schema error";

export const validateUsageSettlementInput = (payload: unknown): void => {
  if (!usageSettlementInputValidator(payload)) {
    throw new Error(
      `Usage settlement input failed internal schema validation: ${formatErrors(
        usageSettlementInputValidator.errors
      )}`
    );
  }
};
