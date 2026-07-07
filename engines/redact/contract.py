"""Internal Redaction engine request/result contract."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
from typing import Any, Literal

from jsonschema import Draft202012Validator


ROOT_DIR = Path(__file__).resolve().parents[2]
INTERNAL_SCHEMA_DIR = ROOT_DIR / "packages" / "contracts" / "schemas" / "internal"

EngineStatus = Literal["completed", "failed", "unsupported"]


@dataclass(frozen=True)
class RedactionEngineRequest:
    job_id: str
    request_id: str
    input_source: str
    input_type: str
    input_filename: str | None
    input_size_bytes: int
    effective_policy_json: dict[str, Any]
    redaction_style: str
    input_bytes: bytes


@dataclass(frozen=True)
class RedactionEngineResult:
    status: EngineStatus
    output_bytes: bytes | None
    output_metadata: dict[str, Any] | None
    detected_categories: list[str]
    redaction_count: int
    warnings: list[dict[str, str]]
    error: dict[str, Any] | None
    provider_trace: dict[str, Any] | None


def load_internal_schema(filename: str) -> dict[str, Any]:
    with (INTERNAL_SCHEMA_DIR / filename).open(encoding="utf-8") as handle:
        return json.load(handle)


REQUEST_VALIDATOR = Draft202012Validator(
    load_internal_schema("redaction-engine-request.schema.json")
)
RESULT_VALIDATOR = Draft202012Validator(
    load_internal_schema("redaction-engine-result.schema.json")
)


def request_schema_payload(request: RedactionEngineRequest) -> dict[str, Any]:
    return {
        "job_id": request.job_id,
        "request_id": request.request_id,
        "input_source": request.input_source,
        "input_type": request.input_type,
        "input_filename": request.input_filename,
        "input_size_bytes": request.input_size_bytes,
        "effective_policy_json": request.effective_policy_json,
        "redaction_style": request.redaction_style,
    }


def result_schema_payload(result: RedactionEngineResult) -> dict[str, Any]:
    return {
        "status": result.status,
        "output_metadata": result.output_metadata,
        "detected_categories": result.detected_categories,
        "redaction_count": result.redaction_count,
        "warnings": result.warnings,
        "error": result.error,
        "provider_trace": result.provider_trace,
    }


def validate_schema(
    validator: Draft202012Validator,
    payload: dict[str, Any],
    name: str,
) -> None:
    errors = sorted(validator.iter_errors(payload), key=lambda error: error.path)
    if errors:
        detail = "; ".join(
            f"{'/'.join(str(part) for part in error.path) or '/'} {error.message}"
            for error in errors
        )
        raise RuntimeError(f"{name} failed internal schema validation: {detail}")


def validate_engine_request(request: RedactionEngineRequest) -> None:
    validate_schema(
        REQUEST_VALIDATOR,
        request_schema_payload(request),
        "Redaction engine request",
    )
    if len(request.input_bytes) != request.input_size_bytes:
        raise RuntimeError("Redaction engine request byte length mismatch.")


def validate_engine_result(result: RedactionEngineResult) -> None:
    validate_schema(
        RESULT_VALIDATOR,
        result_schema_payload(result),
        "Redaction engine result",
    )
    if result.status == "completed" and result.output_bytes is None:
        raise RuntimeError("Completed Redaction engine result missing output bytes.")
    if result.status == "completed" and result.output_metadata is None:
        raise RuntimeError("Completed Redaction engine result missing output metadata.")
    if result.status != "completed" and result.output_bytes is not None:
        raise RuntimeError("Terminal error Redaction engine result must not include output bytes.")
    if result.status != "completed" and result.output_metadata is not None:
        raise RuntimeError("Terminal error Redaction engine result must not include output metadata.")
    if result.status != "completed" and result.error is None:
        raise RuntimeError("Terminal error Redaction engine result missing error.")
