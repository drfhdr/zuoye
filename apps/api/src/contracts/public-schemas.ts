import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import ajvFormatsModule from "ajv-formats";
import { parse } from "yaml";

const __dirname = dirname(fileURLToPath(import.meta.url));
const contractsDir = join(__dirname, "..", "..", "..", "..", "packages", "contracts");

// ajv-formats 是 CJS 包；NodeNext 下 default import 可能是函数本体或 { default: fn }。
type AddFormats = (instance: Ajv2020) => void;
const addFormats: AddFormats =
  typeof ajvFormatsModule === "function"
    ? (ajvFormatsModule as AddFormats)
    : ((ajvFormatsModule as { default: AddFormats }).default);

const ajv = new Ajv2020({ strict: false });
addFormats(ajv);

export type OpenApiDocFile = "openapi.yaml" | "openapi.internal.yaml";

const defsCache = new Map<OpenApiDocFile, Record<string, unknown>>();

const loadDefs = (docFile: OpenApiDocFile): Record<string, unknown> => {
  const cached = defsCache.get(docFile);
  if (cached) {
    return cached;
  }

  const doc = parse(readFileSync(join(contractsDir, docFile), "utf8")) as {
    components?: { schemas?: Record<string, unknown> };
  };
  const componentSchemas = doc.components?.schemas;
  if (!componentSchemas) {
    throw new Error(`${docFile} is missing components.schemas.`);
  }

  const defs = JSON.parse(
    JSON.stringify(componentSchemas).replaceAll("#/components/schemas/", "#/$defs/")
  ) as Record<string, unknown>;
  defsCache.set(docFile, defs);
  return defs;
};

export const compileOpenApiSchema = (
  docFile: OpenApiDocFile,
  name: string
): ValidateFunction =>
  ajv.compile({ $defs: loadDefs(docFile), $ref: `#/$defs/${name}` });

// 严格组合：allOf 的所有分支求值后不允许多余字段（2020-12 unevaluatedProperties）。
export const compileOpenApiComposite = (
  docFile: OpenApiDocFile,
  names: string[]
): ValidateFunction =>
  ajv.compile({
    $defs: loadDefs(docFile),
    unevaluatedProperties: false,
    allOf: names.map((name) => ({ $ref: `#/$defs/${name}` }))
  });

const jsonCreateValidator = compileOpenApiSchema("openapi.yaml", "RedactionCreateJsonRequest");
const fileCreateValidator = compileOpenApiSchema("openapi.yaml", "RedactionCreateFileRequest");

export type ContractViolation = {
  field: string;
  message: string;
};

const fieldFromError = (error: ErrorObject): string => {
  const base = error.instancePath ? error.instancePath.slice(1).replaceAll("/", ".") : "";
  const params = error.params as Record<string, unknown> | undefined;
  const key = params?.missingProperty ?? params?.additionalProperty;
  if (typeof key === "string") {
    return base ? `${base}.${key}` : key;
  }
  return base || "body";
};

export const toViolations = (
  errors: ErrorObject[] | null | undefined
): ContractViolation[] =>
  (errors ?? []).map((error) => ({
    field: fieldFromError(error),
    message: error.message ?? "违反 public contract。"
  }));

export const validateCreateJsonEnvelope = (payload: unknown): ContractViolation[] =>
  jsonCreateValidator(payload) ? [] : toViolations(jsonCreateValidator.errors);

export const validateCreateFileEnvelope = (payload: unknown): ContractViolation[] =>
  fileCreateValidator(payload) ? [] : toViolations(fileCreateValidator.errors);
