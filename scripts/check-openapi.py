#!/usr/bin/env python3
"""Check public/internal OpenAPI contract structure and validate embedded examples."""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VENV_PYTHON_CANDIDATES = (ROOT / ".venv/Scripts/python.exe", ROOT / ".venv/bin/python")
for venv_python in VENV_PYTHON_CANDIDATES:
    if venv_python.exists() and Path(sys.prefix).resolve() != (ROOT / ".venv").resolve():
        os.execv(str(venv_python), [str(venv_python), str(Path(__file__).resolve())])

import json
from typing import Any

import yaml
from jsonschema import Draft202012Validator
from openapi_spec_validator import validate as validate_openapi_spec
PUBLIC_PATH = ROOT / "packages" / "contracts" / "openapi.yaml"
INTERNAL_PATH = ROOT / "packages" / "contracts" / "openapi.internal.yaml"

PUBLIC_PATHS = [
    "/v1/redactions",
    "/v1/redactions/{job_id}",
    "/v1/redactions/{job_id}/download",
]

PUBLIC_SCHEMAS = [
    "Problem",
    "RedactionCreateJsonRequest",
    "RedactionCreateFileRequest",
    "RedactionCreateMultipartRequest",
    "RedactionCreateResponse",
    "RedactionJob",
    "RedactionPolicy",
    "RedactionPolicySummary",
]

INTERNAL_PATHS = [
    "/console/overview",
    "/console/api-keys",
    "/console/api-keys/{api_key_id}/disable",
    "/console/redaction-jobs",
    "/console/redaction-jobs/{job_id}",
    "/console/usage",
    "/console/usage/summary",
    "/console/ledger",
    "/console/integrations/dify-redact",
    "/admin/overview",
    "/admin/accounts",
    "/admin/accounts/{account_id}",
    "/admin/api-keys",
    "/admin/redaction-jobs",
    "/admin/redaction-jobs/{job_id}",
    "/admin/usage",
    "/admin/usage/summary",
    "/admin/ledger",
]

INTERNAL_SCHEMAS = [
    "ConsoleOverview",
    "AdminOverview",
    "ConsoleApiKey",
    "ConsoleRedactionJobSummary",
    "ConsoleRedactionJobDetail",
    "ConsoleUsageRecord",
    "ConsoleUsageSummary",
    "ConsoleCreditLedgerEntry",
    "AdminAccountSummary",
    "Problem",
]


def load_doc(path: Path) -> dict[str, Any]:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def rewrite_refs(value: Any) -> Any:
    return json.loads(
        json.dumps(value).replace("#/components/schemas/", "#/$defs/")
    )


def example_validator(doc: dict[str, Any], schema: dict[str, Any]) -> Draft202012Validator:
    wrapped = dict(rewrite_refs(schema))
    wrapped["$defs"] = rewrite_refs(doc["components"]["schemas"])
    return Draft202012Validator(wrapped)


def check_examples(doc: dict[str, Any], label: str, errors: list[str]) -> None:
    """Validate every media-type example against its declared schema."""

    def check_content(content: dict[str, Any], where: str) -> None:
        for media_type, media in (content or {}).items():
            schema = media.get("schema")
            if not isinstance(schema, dict):
                continue
            candidates: list[tuple[str, Any]] = []
            if "example" in media:
                candidates.append(("example", media["example"]))
            for name, example in (media.get("examples") or {}).items():
                if isinstance(example, dict) and "value" in example:
                    candidates.append((name, example["value"]))
            if not candidates:
                continue
            validator = example_validator(doc, schema)
            for name, value in candidates:
                for error in validator.iter_errors(value):
                    errors.append(
                        f"{label} {where} {media_type} example {name}: "
                        f"{'/'.join(str(part) for part in error.path) or '/'} {error.message}"
                    )

    for api_path, operations in (doc.get("paths") or {}).items():
        for method, operation in operations.items():
            if not isinstance(operation, dict):
                continue
            request_body = operation.get("requestBody") or {}
            check_content(request_body.get("content") or {}, f"{method} {api_path} requestBody")
            for status, response in (operation.get("responses") or {}).items():
                if not isinstance(response, dict) or "$ref" in response:
                    continue
                check_content(response.get("content") or {}, f"{method} {api_path} {status}")

    for name, response in ((doc.get("components") or {}).get("responses") or {}).items():
        if isinstance(response, dict):
            check_content(response.get("content") or {}, f"components.responses.{name}")


EXAMPLE_REQUIRED_MEDIA = {"application/json", "application/problem+json"}


def check_example_presence(doc: dict[str, Any], label: str, errors: list[str]) -> None:
    """public 文件中带 schema 的 JSON media type 必须提供 example。"""

    def check_content(content: dict[str, Any], where: str) -> None:
        for media_type, media in (content or {}).items():
            if media_type not in EXAMPLE_REQUIRED_MEDIA:
                continue
            if not isinstance(media.get("schema"), dict):
                continue
            if "example" not in media and not media.get("examples"):
                errors.append(f"{label} {where} {media_type}: 带 schema 的 JSON media type 缺少 example")

    for api_path, operations in (doc.get("paths") or {}).items():
        for method, operation in operations.items():
            if not isinstance(operation, dict):
                continue
            request_body = operation.get("requestBody") or {}
            check_content(request_body.get("content") or {}, f"{method} {api_path} requestBody")
            for status, response in (operation.get("responses") or {}).items():
                if not isinstance(response, dict) or "$ref" in response:
                    continue
                check_content(response.get("content") or {}, f"{method} {api_path} {status}")

    for name, response in ((doc.get("components") or {}).get("responses") or {}).items():
        if isinstance(response, dict):
            check_content(response.get("content") or {}, f"components.responses.{name}")


def check_public_security(doc: dict[str, Any], errors: list[str]) -> None:
    """每个 /v1 operation 的有效 security 必须包含至少一个认证方案。"""
    global_security = doc.get("security") or []
    for api_path, operations in (doc.get("paths") or {}).items():
        for method, operation in operations.items():
            if not isinstance(operation, dict):
                continue
            effective = operation.get("security", global_security)
            if not effective or not any(entry for entry in effective):
                errors.append(
                    f"{method} {api_path}: 有效 security 为空，/v1 操作必须至少声明一个认证方案"
                )


def main() -> int:
    errors: list[str] = []

    public_doc = load_doc(PUBLIC_PATH)
    internal_doc = load_doc(INTERNAL_PATH)

    if public_doc.get("openapi") != "3.1.0":
        errors.append("public openapi must be 3.1.0")
    if not (public_doc.get("info") or {}).get("version"):
        errors.append("public info.version is required")

    public_declared = list((public_doc.get("paths") or {}).keys())
    for api_path in PUBLIC_PATHS:
        if api_path not in public_declared:
            errors.append(f"missing public path {api_path}")
    extra_public = [path for path in public_declared if path not in PUBLIC_PATHS]
    if extra_public:
        errors.append(f"public OpenAPI has non-public paths: {', '.join(extra_public)}")

    public_schemas = (public_doc.get("components") or {}).get("schemas") or {}
    for schema in PUBLIC_SCHEMAS:
        if schema not in public_schemas:
            errors.append(f"missing public schema {schema}")

    security_schemes = (public_doc.get("components") or {}).get("securitySchemes") or {}
    if "bearerAuth" not in security_schemes:
        errors.append("missing public bearerAuth security scheme")

    idempotency_key = ((public_doc.get("components") or {}).get("parameters") or {}).get(
        "IdempotencyKey"
    )
    if not idempotency_key:
        errors.append("missing public IdempotencyKey parameter")
    elif idempotency_key.get("required") is not True:
        errors.append("Idempotency-Key must be required for Redaction create")

    create_parameters = (
        ((public_doc.get("paths") or {}).get("/v1/redactions") or {}).get("post") or {}
    ).get("parameters") or []
    if not any(
        parameter.get("$ref") == "#/components/parameters/IdempotencyKey"
        for parameter in create_parameters
    ):
        errors.append("Redaction create must reference IdempotencyKey parameter")

    if internal_doc.get("openapi") != "3.1.0":
        errors.append("internal openapi must be 3.1.0")
    if not (internal_doc.get("info") or {}).get("version"):
        errors.append("internal info.version is required")

    internal_declared = list((internal_doc.get("paths") or {}).keys())
    for api_path in INTERNAL_PATHS:
        if api_path not in internal_declared:
            errors.append(f"missing internal path {api_path}")
    extra_internal = [path for path in internal_declared if path not in INTERNAL_PATHS]
    if extra_internal:
        errors.append(f"internal OpenAPI has unsupported paths: {', '.join(extra_internal)}")

    forbidden_internal = [
        path
        for path in internal_declared
        if not path.startswith("/console/") and not path.startswith("/admin/")
    ]
    if forbidden_internal:
        errors.append(
            "internal OpenAPI may only contain /console/* and /admin/* paths: "
            + ", ".join(forbidden_internal)
        )

    internal_schemas = (internal_doc.get("components") or {}).get("schemas") or {}
    for schema in INTERNAL_SCHEMAS:
        if schema not in internal_schemas:
            errors.append(f"missing internal schema {schema}")

    for label, doc in (("public", public_doc), ("internal", internal_doc)):
        try:
            validate_openapi_spec(doc)
        except Exception as error:  # noqa: BLE001 - 校验器抛出多种异常类型
            errors.append(f"{label} OpenAPI 结构校验失败: {type(error).__name__}: {error}")

    check_examples(public_doc, "public", errors)
    check_examples(internal_doc, "internal", errors)
    check_example_presence(public_doc, "public", errors)
    check_public_security(public_doc, errors)

    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1

    print("Public and internal OpenAPI contract and example checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
