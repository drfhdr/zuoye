from __future__ import annotations

import pytest

from engines.redact.types import RedactionSpan
from engines.redact.verify import RedactionVerificationError, assert_no_original_values


def span(value: str, start: int = 0, end: int | None = None) -> RedactionSpan:
    return RedactionSpan(
        segment_id="body",
        start=start,
        end=len(value) if end is None else end,
        category="email",
        value=value,
        source="rule",
    )


def test_assert_no_original_values_passes_when_value_removed() -> None:
    assert_no_original_values("Email [REDACTED:email]", [span("ada@example.com")])


def test_assert_no_original_values_rejects_exact_original_value() -> None:
    with pytest.raises(RedactionVerificationError, match="original value"):
        assert_no_original_values("Email ada@example.com", [span("ada@example.com")])


def test_assert_no_original_values_rejects_normalized_original_value() -> None:
    with pytest.raises(RedactionVerificationError, match="normalized"):
        assert_no_original_values("Card 6222 0200 7713 4496", [span("6222\n0200 7713\t4496")])
