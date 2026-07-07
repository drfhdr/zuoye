"""Redact engine runtime orchestration."""

from __future__ import annotations

from collections.abc import Sequence

from engines.redact.contract import (
    RedactionEngineRequest,
    RedactionEngineResult,
    validate_engine_request,
    validate_engine_result,
)
from engines.redact.pipelines.pdf import extract_pdf_segments, run_pdf_pipeline
from engines.redact.pipelines.text import extract_text_segment, run_text_pipeline
from engines.redact.types import EffectiveRedactionPolicy, RedactionSpan, TextSegment
from engines.redact.verify import RedactionVerificationError


TEXT_INPUT_TYPES = {"text", "markdown"}
UNSUPPORTED_DOCUMENT_TYPES = {"docx", "pptx"}


def run_redaction(request: RedactionEngineRequest) -> RedactionEngineResult:
    """Run text/Markdown redaction or fail closed for unsupported document formats."""
    validate_engine_request(request)

    if request.input_type in UNSUPPORTED_DOCUMENT_TYPES:
        return _validated_result(
            RedactionEngineResult(
                status="unsupported",
                output_bytes=None,
                output_metadata=None,
                detected_categories=[],
                redaction_count=0,
                warnings=[],
                error=_problem(
                    request,
                    type_="https://docs.modeio.com/errors/unsupported-file",
                    title="Unsupported file",
                    status=415,
                    detail="当前 Redact 引擎尚未接入该文档格式的安全脱敏管线。",
                    code="UNSUPPORTED_FILE",
                    retryable=False,
                ),
                provider_trace=None,
            )
        )

    if request.input_type not in TEXT_INPUT_TYPES | {"pdf"}:
        raise RuntimeError(f"Unsupported Redact input_type after schema validation: {request.input_type}")

    policy = EffectiveRedactionPolicy.from_json(request.effective_policy_json)
    try:
        if request.input_type == "pdf":
            segments = extract_pdf_segments(request.input_bytes)
            spans = _detect_spans(segments, policy)
            pipeline_result = run_pdf_pipeline(request.input_bytes, spans)
        else:
            segment = extract_text_segment(request.input_bytes, request.input_type)
            spans = _detect_spans([segment], policy)
            pipeline_result = run_text_pipeline(request.input_bytes, request.input_type, spans)
    except (UnicodeDecodeError, ValueError) as exc:
        return _validated_result(
            RedactionEngineResult(
                status="unsupported",
                output_bytes=None,
                output_metadata=None,
                detected_categories=[],
                redaction_count=0,
                warnings=[],
                error=_problem(
                    request,
                    type_="https://docs.modeio.com/errors/unsupported-file",
                    title="Unsupported file",
                    status=415,
                    detail=str(exc),
                    code="UNSUPPORTED_FILE",
                    retryable=False,
                ),
                provider_trace=None,
            )
        )
    except (RedactionVerificationError, RuntimeError) as exc:
        return _validated_result(
            RedactionEngineResult(
                status="failed",
                output_bytes=None,
                output_metadata=None,
                detected_categories=[],
                redaction_count=0,
                warnings=[],
                error=_problem(
                    request,
                    type_="https://docs.modeio.com/errors/redaction-failed",
                    title="Redaction failed",
                    status=500,
                    detail=str(exc),
                    code="REDACTION_FAILED",
                    retryable=True,
                ),
                provider_trace=None,
            )
        )

    result = RedactionEngineResult(
        status="completed",
        output_bytes=pipeline_result.output_bytes,
        output_metadata=pipeline_result.output_metadata,
        detected_categories=pipeline_result.detected_categories,
        redaction_count=pipeline_result.redaction_count,
        warnings=[],
        error=None,
        provider_trace=None,
    )
    return _validated_result(result)


def _detect_spans(
    segments: Sequence[TextSegment],
    policy: EffectiveRedactionPolicy,
) -> list[RedactionSpan]:
    if not policy.enabled_categories and not policy.custom_terms:
        return []

    try:
        from engines.redact.detectors import detect_spans
    except ModuleNotFoundError as exc:
        raise RuntimeError("Redaction detectors are not available.") from exc

    return detect_spans(segments, policy.enabled_categories, policy.custom_terms)


def _validated_result(result: RedactionEngineResult) -> RedactionEngineResult:
    validate_engine_result(result)
    return result


def _problem(
    request: RedactionEngineRequest,
    *,
    type_: str,
    title: str,
    status: int,
    detail: str,
    code: str,
    retryable: bool,
) -> dict[str, object]:
    return {
        "type": type_,
        "title": title,
        "status": status,
        "detail": detail,
        "code": code,
        "request_id": request.request_id,
        "retryable": retryable,
    }
