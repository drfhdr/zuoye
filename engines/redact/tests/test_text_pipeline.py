from __future__ import annotations

import pytest

from engines.redact.pipelines.text import extract_text_segment, run_text_pipeline
from engines.redact.types import RedactionSpan
from engines.redact.verify import RedactionVerificationError


def span(
    start: int,
    end: int,
    category: str,
    value: str,
    source: str = "rule",
) -> RedactionSpan:
    return RedactionSpan(
        segment_id="body",
        start=start,
        end=end,
        category=category,
        value=value,
        source=source,
    )


def test_extract_text_segment_decodes_text_and_markdown() -> None:
    assert extract_text_segment("你好".encode("utf-8"), "text").text == "你好"
    assert extract_text_segment(b"# Title", "markdown").text == "# Title"


def test_extract_text_segment_rejects_non_text_input_type() -> None:
    with pytest.raises(ValueError, match="Unsupported text pipeline input_type"):
        extract_text_segment(b"hello", "docx")


def test_run_text_pipeline_masks_values_and_returns_metadata() -> None:
    text = "Email ada@example.com and phone 13820467319."
    result = run_text_pipeline(
        text.encode("utf-8"),
        "text",
        [
            span(6, 21, "email", "ada@example.com"),
            span(32, 43, "phone", "13820467319"),
        ],
    )

    assert result.output_bytes.decode("utf-8") == (
        "Email [REDACTED:email] and phone [REDACTED:phone]."
    )
    assert result.output_metadata == {
        "mime_type": "text/plain",
        "page_count": None,
        "extracted_chars": len(text),
    }
    assert result.detected_categories == ["email", "phone"]
    assert result.redaction_count == 2


def test_run_text_pipeline_uses_custom_term_mask_for_overlap() -> None:
    text = "Project Phoenix owner phoenix@example.com"
    result = run_text_pipeline(
        text.encode("utf-8"),
        "markdown",
        [
            span(8, 15, "custom_term", "Phoenix", "custom_term"),
            span(22, 41, "email", "phoenix@example.com"),
            span(22, 29, "custom_term", "phoenix", "custom_term"),
        ],
    )

    assert result.output_bytes.decode("utf-8") == (
        "Project [REDACTED:custom_term] owner [REDACTED:custom_term]"
    )
    assert result.output_metadata["mime_type"] == "text/markdown"
    assert result.detected_categories == ["custom_term", "email"]
    assert result.redaction_count == 2


def test_run_text_pipeline_fails_when_output_still_contains_matched_value() -> None:
    with pytest.raises(RedactionVerificationError):
        run_text_pipeline(
            b"Email ada@example.com",
            "text",
            [span(6, 9, "email", "example.com")],
        )
