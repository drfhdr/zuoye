"""Text and Markdown pipeline helpers."""

from __future__ import annotations

from dataclasses import dataclass

from engines.redact.masking import apply_masks_to_text, merge_spans
from engines.redact.types import MergedRedactionSpan, RedactionSpan, TextSegment
from engines.redact.verify import assert_no_original_values

TEXT_SEGMENT_ID = "body"
TEXT_MIME_BY_INPUT_TYPE = {
    "text": "text/plain",
    "markdown": "text/markdown",
}


@dataclass(frozen=True)
class TextPipelineResult:
    output_bytes: bytes
    output_metadata: dict[str, int | str | None]
    detected_categories: list[str]
    redaction_count: int
    merged_spans: list[MergedRedactionSpan]


def extract_text_segment(input_bytes: bytes, input_type: str) -> TextSegment:
    if input_type not in TEXT_MIME_BY_INPUT_TYPE:
        raise ValueError(f"Unsupported text pipeline input_type: {input_type}")
    return TextSegment(segment_id=TEXT_SEGMENT_ID, text=input_bytes.decode("utf-8"))


def run_text_pipeline(
    input_bytes: bytes,
    input_type: str,
    spans: list[RedactionSpan],
) -> TextPipelineResult:
    segment = extract_text_segment(input_bytes, input_type)
    segment_spans = [span for span in spans if span.segment_id == segment.segment_id]
    merged_spans = merge_spans(segment_spans)
    output_text = apply_masks_to_text(segment.text, merged_spans)
    assert_no_original_values(output_text, merged_spans)

    return TextPipelineResult(
        output_bytes=output_text.encode("utf-8"),
        output_metadata={
            "mime_type": TEXT_MIME_BY_INPUT_TYPE[input_type],
            "page_count": None,
            "extracted_chars": len(segment.text),
        },
        detected_categories=sorted({category for span in merged_spans for category in span.categories}),
        redaction_count=len(merged_spans),
        merged_spans=merged_spans,
    )
