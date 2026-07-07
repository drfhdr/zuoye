"""Output verification helpers for redaction results."""

from __future__ import annotations

import re
from collections.abc import Iterable

from engines.redact.types import MergedRedactionSpan, RedactionSpan


class RedactionVerificationError(RuntimeError):
    pass


def normalize_for_verification(text: str) -> str:
    return re.sub(r"\s+", " ", text)


def assert_no_original_values(
    output_text: str,
    spans: Iterable[RedactionSpan | MergedRedactionSpan],
) -> None:
    normalized_output = normalize_for_verification(output_text)
    for value in _span_values(spans):
        if value in output_text:
            raise RedactionVerificationError(f"Redacted output still contains original value: {value}")
        normalized_value = normalize_for_verification(value)
        if normalized_value and normalized_value in normalized_output:
            raise RedactionVerificationError(
                f"Redacted output still contains normalized original value: {value}"
            )


def _span_values(spans: Iterable[RedactionSpan | MergedRedactionSpan]) -> list[str]:
    values: list[str] = []
    for span in spans:
        if isinstance(span, MergedRedactionSpan):
            candidate_values = span.values
        else:
            candidate_values = (span.value,)
        for value in candidate_values:
            if value and value not in values:
                values.append(value)
    return values
