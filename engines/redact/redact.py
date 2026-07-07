"""Redact engine runtime orchestration."""

from __future__ import annotations

from collections.abc import Sequence

from engines.redact.contract import (
    RedactionEngineRequest,
    RedactionEngineResult,
    validate_engine_request,
    validate_engine_result,
)
from engines.redact.pipelines.docx import extract_docx_text_segments, run_docx_pipeline
from engines.redact.pipelines.ooxml import OoxmlPipelineResult, OoxmlUnsupportedError
from engines.redact.pipelines.pptx import extract_pptx_text_segments, run_pptx_pipeline
from engines.redact.pipelines.text import TextPipelineResult, extract_text_segment, run_text_pipeline
from engines.redact.types import EffectiveRedactionPolicy, RedactionSpan, TextSegment
from engines.redact.verify import RedactionVerificationError


TEXT_INPUT_TYPES = {"text", "markdown"}
OOXML_INPUT_TYPES = {"docx", "pptx"}
UNSUPPORTED_DOCUMENT_TYPES = {"pdf"}


def run_redaction(request: RedactionEngineRequest) -> RedactionEngineResult:
    """Run Redact text, Markdown, DOCX, or PPTX pipelines; fail closed otherwise."""
    validate_engine_request(request)

    if request.input_type in UNSUPPORTED_DOCUMENT_TYPES:
        return _unsupported_result(
            request,
            detail="当前 Redact 引擎尚未接入该文档格式的安全脱敏管线。",
        )

    if request.input_type not in TEXT_INPUT_TYPES | OOXML_INPUT_TYPES:
        raise RuntimeError(f"Unsupported Redact input_type after schema validation: {request.input_type}")

    policy = EffectiveRedactionPolicy.from_json(request.effective_policy_json)
    try:
        pipeline_result = _run_pipeline(request, policy)
    except (UnicodeDecodeError, ValueError, OoxmlUnsupportedError) as exc:
        return _unsupported_result(request, detail=str(exc))
    except (RedactionVerificationError, RuntimeError) as exc:
        return _failed_result(request, detail=str(exc))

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


def _run_pipeline(
    request: RedactionEngineRequest,
    policy: EffectiveRedactionPolicy,
) -> TextPipelineResult | OoxmlPipelineResult:
    if request.input_type in TEXT_INPUT_TYPES:
        segment = extract_text_segment(request.input_bytes, request.input_type)
        spans = _detect_spans([segment], policy)
        return run_text_pipeline(request.input_bytes, request.input_type, spans)

    if request.input_type == "docx":
        package, segments = extract_docx_text_segments(request.input_bytes)
        spans = _detect_spans(segments, policy)
        return run_docx_pipeline(package, spans)

    if request.input_type == "pptx":
        package, segments = extract_pptx_text_segments(request.input_bytes)
        spans = _detect_spans(segments, policy)
        return run_pptx_pipeline(package, spans)

    raise RuntimeError(f"Unsupported Redact input_type after pipeline selection: {request.input_type}")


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


def _unsupported_result(request: RedactionEngineRequest, *, detail: str) -> RedactionEngineResult:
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
                detail=detail,
                code="UNSUPPORTED_FILE",
                retryable=False,
            ),
            provider_trace=None,
        )
    )


def _failed_result(request: RedactionEngineRequest, *, detail: str) -> RedactionEngineResult:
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
                detail=detail,
                code="REDACTION_FAILED",
                retryable=True,
            ),
            provider_trace=None,
        )
    )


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
