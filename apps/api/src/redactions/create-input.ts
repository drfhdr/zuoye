import { Buffer } from "node:buffer";
import type { Context } from "hono";

import {
  validateCreateFileEnvelope,
  validateCreateJsonEnvelope,
  type ContractViolation
} from "../contracts/public-schemas.js";
import type {
  EffectiveRedactionPolicy,
  RedactionInputSource,
  RedactionInputType,
  RedactionPolicy,
  RedactionRequestMetadata
} from "../db/schema.js";
import { problem, problemResponse } from "../problem.js";
import { resolveRedactionPolicy } from "./policy.js";

export const MAX_INPUT_BYTES = 10 * 1024 * 1024;

const TEXT_CONTENT_TYPES = new Set(["text/plain", "text/markdown"]);
const ALL_INPUT_TYPES = new Set(["text", "markdown", "docx", "pdf", "pptx"]);
const BUILT_IN_CATEGORIES = new Set([
  "email",
  "phone",
  "id_number",
  "bank_card",
  "person_name",
  "address",
  "org"
]);

const INPUT_TYPE_CONTENT_TYPES: Record<RedactionInputType, string> = {
  text: "text/plain",
  markdown: "text/markdown",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
};

export type CreateInput = {
  inputSource: RedactionInputSource;
  inputType: RedactionInputType;
  inputTypeHint: RedactionInputType | null;
  inputFilename: string | null;
  inputBytes: Buffer;
  contentType: string;
  effectivePolicy: EffectiveRedactionPolicy;
  requestMetadata: RedactionRequestMetadata | null;
};

type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; response: Response };

const validationError = (
  c: Context,
  requestId: string,
  field: string,
  code: string,
  message: string
): ParseResult<never> => ({
  ok: false,
  response: problemResponse(
    c,
    problem(
      requestId,
      400,
      "VALIDATION_FAILED",
      "Validation failed",
      message,
      false,
      [{ field, code, message }]
    ),
    400
  )
});

// 契约优先：openapi.yaml 编译出的 ajv 校验先于手写语义检查执行。
const contractViolationError = (
  c: Context,
  requestId: string,
  violations: ContractViolation[]
): ParseResult<never> => ({
  ok: false,
  response: problemResponse(
    c,
    problem(
      requestId,
      400,
      "VALIDATION_FAILED",
      "Validation failed",
      violations[0]?.message ?? "请求不符合 public contract。",
      false,
      violations.map((violation) => ({
        field: violation.field,
        code: "SCHEMA_VIOLATION",
        message: violation.message
      }))
    ),
    400
  )
});

const unsupportedFile = (
  c: Context,
  requestId: string,
  detail = "文件类型不在当前 Redact 输入范围内。"
): ParseResult<never> => ({
  ok: false,
  response: problemResponse(
    c,
    problem(requestId, 415, "UNSUPPORTED_FILE", "Unsupported file", detail, false),
    415
  )
});

const payloadTooLarge = (c: Context, requestId: string): ParseResult<never> => ({
  ok: false,
  response: problemResponse(
    c,
    problem(
      requestId,
      413,
      "PAYLOAD_TOO_LARGE",
      "Payload too large",
      "单个输入不能超过 10 MB。"
    ),
    413
  )
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const parseJsonPayload = async (
  c: Context,
  requestId: string
): Promise<ParseResult<Record<string, unknown>>> => {
  try {
    const value = await c.req.json();
    if (!isRecord(value)) {
      return validationError(
        c,
        requestId,
        "body",
        "INVALID_OBJECT",
        "JSON 请求体必须是对象。"
      );
    }
    return { ok: true, value };
  } catch {
    return validationError(
      c,
      requestId,
      "body",
      "INVALID_JSON",
      "JSON 请求体必须是合法 JSON。"
    );
  }
};

const parsePolicy = (
  c: Context,
  requestId: string,
  value: unknown
): ParseResult<RedactionPolicy | null> => {
  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }
  if (!isRecord(value)) {
    return validationError(
      c,
      requestId,
      "policy",
      "INVALID_OBJECT",
      "policy 必须是对象。"
    );
  }

  const unsupportedKey = Object.keys(value).find(
    (key) => !["enabled_categories", "custom_terms"].includes(key)
  );
  if (unsupportedKey) {
    return validationError(
      c,
      requestId,
      `policy.${unsupportedKey}`,
      "UNSUPPORTED_FIELD",
      "policy 只支持 enabled_categories 和 custom_terms。"
    );
  }

  const enabledCategories = value.enabled_categories;
  if (enabledCategories !== undefined) {
    if (
      !Array.isArray(enabledCategories) ||
      enabledCategories.some((category) => typeof category !== "string")
    ) {
      return validationError(
        c,
        requestId,
        "policy.enabled_categories",
        "INVALID_ARRAY",
        "enabled_categories 必须是字符串数组。"
      );
    }
    if (enabledCategories.some((category) => !BUILT_IN_CATEGORIES.has(category))) {
      return validationError(
        c,
        requestId,
        "policy.enabled_categories",
        "INVALID_ENUM",
        "enabled_categories 只支持 email、phone、id_number、bank_card、person_name、address 和 org。"
      );
    }
    if (new Set(enabledCategories).size !== enabledCategories.length) {
      return validationError(
        c,
        requestId,
        "policy.enabled_categories",
        "DUPLICATE_VALUE",
        "enabled_categories 不能包含重复值。"
      );
    }
  }

  const customTerms = value.custom_terms;
  if (customTerms !== undefined) {
    if (
      !Array.isArray(customTerms) ||
      customTerms.some((term) => typeof term !== "string")
    ) {
      return validationError(
        c,
        requestId,
        "policy.custom_terms",
        "INVALID_ARRAY",
        "custom_terms 必须是字符串数组。"
      );
    }
  }

  return {
    ok: true,
    value: {
      enabled_categories: enabledCategories,
      custom_terms: customTerms
    } as RedactionPolicy
  };
};

const parseMetadata = (
  c: Context,
  requestId: string,
  value: unknown
): ParseResult<RedactionRequestMetadata | null> => {
  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }
  if (!isRecord(value)) {
    return validationError(
      c,
      requestId,
      "metadata",
      "INVALID_OBJECT",
      "metadata 必须是对象。"
    );
  }

  const unsupportedKey = Object.keys(value).find(
    (key) => !["external_id", "source"].includes(key)
  );
  if (unsupportedKey) {
    return validationError(
      c,
      requestId,
      `metadata.${unsupportedKey}`,
      "UNSUPPORTED_FIELD",
      "metadata 只支持 external_id 和 source。"
    );
  }

  const metadata: RedactionRequestMetadata = {};
  for (const field of ["external_id", "source"] as const) {
    const fieldValue = value[field];
    if (fieldValue === undefined) {
      continue;
    }
    if (typeof fieldValue !== "string" || fieldValue.length > 255) {
      return validationError(
        c,
        requestId,
        `metadata.${field}`,
        "INVALID_STRING",
        `${field} 必须是 255 字符以内的字符串。`
      );
    }
    metadata[field] = fieldValue;
  }

  return {
    ok: true,
    value: Object.keys(metadata).length > 0 ? metadata : null
  };
};

const parseInputTypeHint = (
  c: Context,
  requestId: string,
  value: unknown
): ParseResult<RedactionInputType | null> => {
  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }
  if (typeof value !== "string" || !ALL_INPUT_TYPES.has(value)) {
    return validationError(
      c,
      requestId,
      "input.type_hint",
      "INVALID_ENUM",
      "type_hint 必须是 text、markdown、docx、pdf 或 pptx。"
    );
  }
  return { ok: true, value: value as RedactionInputType };
};

const rejectUnsupportedInputKey = (
  c: Context,
  requestId: string,
  input: Record<string, unknown>,
  allowedKeys: string[]
): ParseResult<void> => {
  const unsupportedKey = Object.keys(input).find(
    (key) => !allowedKeys.includes(key)
  );
  if (unsupportedKey) {
    return validationError(
      c,
      requestId,
      `input.${unsupportedKey}`,
      "UNSUPPORTED_FIELD",
      `input 只支持 ${allowedKeys.join("、")}。`
    );
  }
  return { ok: true, value: undefined };
};

const inferFileInputType = (
  hint: RedactionInputType | null,
  file: File
): RedactionInputType | null => {
  const filename = file.name.toLowerCase();
  const contentType = file.type.toLowerCase();

  if (filename.endsWith(".md") || filename.endsWith(".markdown")) {
    return "markdown";
  }
  if (contentType.includes("markdown")) {
    return "markdown";
  }
  if (contentType.startsWith("text/") || filename.endsWith(".txt")) {
    return "text";
  }
  if (
    filename.endsWith(".docx") ||
    contentType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (filename.endsWith(".pdf") || contentType === "application/pdf") {
    return "pdf";
  }
  if (
    filename.endsWith(".pptx") ||
    contentType ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    return "pptx";
  }

  return hint;
};

const parseEnvelope = (
  c: Context,
  requestId: string,
  envelope: Record<string, unknown>
): ParseResult<{
  input: Record<string, unknown>;
  effectivePolicy: EffectiveRedactionPolicy;
  metadata: RedactionRequestMetadata | null;
}> => {
  const unsupportedKey = Object.keys(envelope).find(
    (key) => !["input", "policy", "metadata"].includes(key)
  );
  if (unsupportedKey) {
    return validationError(
      c,
      requestId,
      unsupportedKey,
      "UNSUPPORTED_FIELD",
      "Redaction create 只支持 input、policy 和 metadata。"
    );
  }

  if (!isRecord(envelope.input)) {
    return validationError(
      c,
      requestId,
      "input",
      "REQUIRED",
      "input 是必填对象。"
    );
  }

  const policy = parsePolicy(c, requestId, envelope.policy);
  if (!policy.ok) {
    return policy;
  }

  const metadata = parseMetadata(c, requestId, envelope.metadata);
  if (!metadata.ok) {
    return metadata;
  }

  return {
    ok: true,
    value: {
      input: envelope.input,
      effectivePolicy: resolveRedactionPolicy(policy.value),
      metadata: metadata.value
    }
  };
};

const parseJsonCreateInput = async (
  c: Context,
  requestId: string
): Promise<ParseResult<CreateInput>> => {
  const payload = await parseJsonPayload(c, requestId);
  if (!payload.ok) {
    return payload;
  }

  const violations = validateCreateJsonEnvelope(payload.value);
  if (violations.length > 0) {
    return contractViolationError(c, requestId, violations);
  }

  const envelope = parseEnvelope(c, requestId, payload.value);
  if (!envelope.ok) {
    return envelope;
  }

  const input = envelope.value.input;
  if (input.kind !== "text") {
    return validationError(
      c,
      requestId,
      "input.kind",
      "INVALID_FOR_CONTENT_TYPE",
      "application/json create 只支持 kind=text。"
    );
  }

  const textInputKeys = rejectUnsupportedInputKey(c, requestId, input, [
    "kind",
    "text",
    "content_type"
  ]);
  if (!textInputKeys.ok) {
    return textInputKeys;
  }

  if (typeof input.text !== "string" || input.text.length === 0) {
    return validationError(
      c,
      requestId,
      "input.text",
      "REQUIRED",
      "input.text 是必填字符串。"
    );
  }

  if (
    input.content_type !== undefined &&
    typeof input.content_type !== "string"
  ) {
    return validationError(
      c,
      requestId,
      "input.content_type",
      "INVALID_STRING",
      "input.content_type 必须是字符串。"
    );
  }

  const contentType =
    typeof input.content_type === "string" ? input.content_type : "text/plain";
  if (!TEXT_CONTENT_TYPES.has(contentType)) {
    return validationError(
      c,
      requestId,
      "input.content_type",
      "INVALID_ENUM",
      "文本输入 content_type 只支持 text/plain 或 text/markdown。"
    );
  }

  const inputBytes = Buffer.from(input.text, "utf8");
  if (inputBytes.byteLength > MAX_INPUT_BYTES) {
    return payloadTooLarge(c, requestId);
  }

  const inputType: RedactionInputType =
    contentType === "text/markdown" ? "markdown" : "text";

  return {
    ok: true,
    value: {
      inputSource: "text",
      inputType,
      inputTypeHint: null,
      inputFilename: null,
      inputBytes,
      contentType,
      effectivePolicy: envelope.value.effectivePolicy,
      requestMetadata: envelope.value.metadata
    }
  };
};

const parseMultipartRequest = (
  c: Context,
  requestId: string,
  value: unknown
): ParseResult<Record<string, unknown>> => {
  if (typeof value !== "string" || value.length === 0) {
    return validationError(
      c,
      requestId,
      "request",
      "REQUIRED",
      "multipart create 必须包含 request JSON 字段。"
    );
  }

  try {
    const parsed = JSON.parse(value);
    if (!isRecord(parsed)) {
      return validationError(
        c,
        requestId,
        "request",
        "INVALID_OBJECT",
        "request 必须是 JSON 对象。"
      );
    }
    return { ok: true, value: parsed };
  } catch {
    return validationError(
      c,
      requestId,
      "request",
      "INVALID_JSON",
      "request 必须是合法 JSON。"
    );
  }
};

const parseMultipartCreateInput = async (
  c: Context,
  requestId: string
): Promise<ParseResult<CreateInput>> => {
  const parsedBody = (await c.req.parseBody()) as Record<string, unknown>;
  const unsupportedKey = Object.keys(parsedBody).find(
    (key) => !["request", "file"].includes(key)
  );
  if (unsupportedKey) {
    return validationError(
      c,
      requestId,
      unsupportedKey,
      "UNSUPPORTED_FIELD",
      "multipart create 只支持 request 和 file 字段。"
    );
  }

  const request = parseMultipartRequest(c, requestId, parsedBody.request);
  if (!request.ok) {
    return request;
  }

  const violations = validateCreateFileEnvelope(request.value);
  if (violations.length > 0) {
    return contractViolationError(c, requestId, violations);
  }

  const envelope = parseEnvelope(c, requestId, request.value);
  if (!envelope.ok) {
    return envelope;
  }

  const input = envelope.value.input;
  if (input.kind !== "file") {
    return validationError(
      c,
      requestId,
      "input.kind",
      "INVALID_FOR_CONTENT_TYPE",
      "multipart create 只支持 kind=file。"
    );
  }

  const fileInputKeys = rejectUnsupportedInputKey(c, requestId, input, [
    "kind",
    "type_hint"
  ]);
  if (!fileInputKeys.ok) {
    return fileInputKeys;
  }

  const file = parsedBody.file instanceof File && parsedBody.file.size > 0
    ? parsedBody.file
    : null;
  if (!file) {
    return validationError(
      c,
      requestId,
      "file",
      "REQUIRED",
      "multipart create 必须包含一个非空 file。"
    );
  }

  const hint = parseInputTypeHint(c, requestId, input.type_hint);
  if (!hint.ok) {
    return hint;
  }

  const inputType = inferFileInputType(hint.value, file);
  if (!inputType) {
    return unsupportedFile(c, requestId);
  }

  const inputBytes = Buffer.from(await file.arrayBuffer());
  if (inputBytes.byteLength > MAX_INPUT_BYTES) {
    return payloadTooLarge(c, requestId);
  }

  return {
    ok: true,
    value: {
      inputSource: "file",
      inputType,
      inputTypeHint: hint.value,
      inputFilename: file.name,
      inputBytes,
      contentType: INPUT_TYPE_CONTENT_TYPES[inputType],
      effectivePolicy: envelope.value.effectivePolicy,
      requestMetadata: envelope.value.metadata
    }
  };
};

export const parseCreateInput = async (
  c: Context,
  requestId: string
): Promise<ParseResult<CreateInput>> => {
  const contentType = c.req.header("Content-Type")?.toLowerCase() ?? "";
  if (contentType.includes("application/json")) {
    return parseJsonCreateInput(c, requestId);
  }
  if (contentType.includes("multipart/form-data")) {
    return parseMultipartCreateInput(c, requestId);
  }

  return validationError(
    c,
    requestId,
    "Content-Type",
    "UNSUPPORTED_MEDIA_TYPE",
    "Redaction create 只支持 application/json 或 multipart/form-data。"
  );
};
