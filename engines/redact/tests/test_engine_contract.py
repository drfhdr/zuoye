"""Redact engine 契约行为的可执行断言。"""

from __future__ import annotations

import pytest

from engines.redact.contract import (
    RedactionEngineRequest,
    RedactionEngineResult,
    validate_engine_result,
)
import engines.redact.redact as redact_module
from engines.redact.redact import run_redaction
from engines.redact.types import RedactionSpan

DEFAULT_POLICY = {
    "source": "modeio_default",
    "version": "modeio-default-pii-v1",
    "enabled_categories": ["email", "phone", "id_number", "bank_card"],
    "custom_terms": [],
}


def make_request(
    input_bytes: bytes = b"hello ada@example.com",
    input_type: str = "text",
    input_size_bytes: int | None = None,
    policy: dict[str, object] | None = None,
) -> RedactionEngineRequest:
    return RedactionEngineRequest(
        job_id="redact_job_test",
        request_id="req_test",
        input_source="text",
        input_type=input_type,
        input_filename=None,
        input_size_bytes=len(input_bytes) if input_size_bytes is None else input_size_bytes,
        effective_policy_json=DEFAULT_POLICY if policy is None else policy,
        redaction_style="mask",
        input_bytes=input_bytes,
    )


def test_text_redaction_uses_detected_spans(monkeypatch: pytest.MonkeyPatch) -> None:
    def fake_detect_spans(*_args) -> list[RedactionSpan]:
        return [
            RedactionSpan(
                segment_id="body",
                start=6,
                end=21,
                category="email",
                value="ada@example.com",
                source="rule",
            )
        ]

    monkeypatch.setattr(redact_module, "_detect_spans", fake_detect_spans)

    result = run_redaction(make_request())

    assert result.status == "completed"
    assert result.output_bytes == b"hello [REDACTED:email]"
    assert result.output_metadata == {
        "mime_type": "text/plain",
        "page_count": None,
        "extracted_chars": len("hello ada@example.com"),
    }
    assert result.detected_categories == ["email"]
    assert result.redaction_count == 1
    assert result.warnings == []
    assert result.error is None


def test_text_with_empty_policy_can_complete_without_detection() -> None:
    result = run_redaction(
        make_request(
            input_bytes=b"hello modeio",
            policy={
                "source": "request",
                "version": "request-v1",
                "enabled_categories": [],
                "custom_terms": [],
            },
        )
    )

    assert result.status == "completed"
    assert result.output_bytes == b"hello modeio"
    assert result.detected_categories == []
    assert result.redaction_count == 0


def test_byte_length_mismatch_is_rejected() -> None:
    with pytest.raises(RuntimeError, match="byte length mismatch"):
        run_redaction(make_request(input_size_bytes=999))


def test_unknown_input_type_is_rejected() -> None:
    with pytest.raises(RuntimeError, match="schema validation"):
        run_redaction(make_request(input_type="doc"))


@pytest.mark.parametrize("input_type", ["docx", "pptx"])
def test_invalid_ooxml_documents_return_unsupported_without_output(input_type: str) -> None:
    result = run_redaction(make_request(input_bytes=b"document bytes", input_type=input_type))

    assert result.status == "unsupported"
    assert result.output_bytes is None
    assert result.output_metadata is None
    assert result.error is not None
    assert result.error["code"] == "UNSUPPORTED_FILE"


def test_pdf_returns_unsupported_without_output_until_safe_pipeline_exists() -> None:
    result = run_redaction(make_request(input_bytes=b"document bytes", input_type="pdf"))

    assert result.status == "unsupported"
    assert result.output_bytes is None
    assert result.output_metadata is None
    assert result.error is not None
    assert result.error["code"] == "UNSUPPORTED_FILE"


def test_completed_result_requires_output_bytes() -> None:
    result = RedactionEngineResult(
        status="completed",
        output_bytes=None,
        output_metadata={"mime_type": None, "page_count": None, "extracted_chars": None},
        detected_categories=[],
        redaction_count=0,
        warnings=[],
        error=None,
        provider_trace=None,
    )

    with pytest.raises(RuntimeError, match="missing output bytes"):
        validate_engine_result(result)


def test_terminal_error_result_requires_error() -> None:
    result = RedactionEngineResult(
        status="failed",
        output_bytes=None,
        output_metadata=None,
        detected_categories=[],
        redaction_count=0,
        warnings=[],
        error=None,
        provider_trace=None,
    )

    # schema 的 if/then 约束先于 Python 侧检查拦截 error 缺失。
    with pytest.raises(RuntimeError, match="schema validation"):
        validate_engine_result(result)
