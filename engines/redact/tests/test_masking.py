from __future__ import annotations

import pytest

from engines.redact.masking import apply_masks_to_text, choose_mask_category, mask_token, merge_spans
from engines.redact.types import RedactionSpan


def span(
    start: int,
    end: int,
    category: str,
    value: str,
    source: str = "rule",
    segment_id: str = "body",
) -> RedactionSpan:
    return RedactionSpan(
        segment_id=segment_id,
        start=start,
        end=end,
        category=category,
        value=value,
        source=source,
    )


def test_mask_token_uses_public_redacted_style() -> None:
    assert mask_token("email") == "[REDACTED:email]"


def test_merge_spans_combines_overlaps_and_keeps_all_categories() -> None:
    merged = merge_spans(
        [
            span(6, 22, "email", "ada@example.com"),
            span(10, 18, "custom_term", "example", "custom_term"),
            span(30, 41, "phone", "13820467319"),
        ]
    )

    assert [(item.start, item.end) for item in merged] == [(6, 22), (30, 41)]
    assert merged[0].categories == ("custom_term", "email")
    assert merged[0].values == ("ada@example.com", "example")
    assert merged[0].sources == ("custom_term", "rule")
    assert merged[1].categories == ("phone",)


def test_merge_spans_does_not_merge_adjacent_ranges() -> None:
    merged = merge_spans(
        [
            span(0, 3, "email", "abc"),
            span(3, 6, "phone", "def"),
        ]
    )

    assert [(item.start, item.end) for item in merged] == [(0, 3), (3, 6)]


def test_merge_spans_keeps_segments_separate() -> None:
    merged = merge_spans(
        [
            span(0, 10, "email", "first@mail", segment_id="first"),
            span(0, 5, "phone", "13800", segment_id="second"),
        ]
    )

    assert [(item.segment_id, item.start, item.end) for item in merged] == [
        ("first", 0, 10),
        ("second", 0, 5),
    ]


def test_choose_mask_category_prefers_custom_term_then_lexical_order() -> None:
    assert choose_mask_category(["email", "custom_term"]) == "custom_term"
    assert choose_mask_category(["phone", "email"]) == "email"


def test_apply_masks_to_text_replaces_from_right_to_left() -> None:
    text = "Email ada@example.com and phone 13820467319."
    merged = merge_spans(
        [
            span(6, 21, "email", "ada@example.com"),
            span(32, 43, "phone", "13820467319"),
        ]
    )

    assert apply_masks_to_text(text, merged) == (
        "Email [REDACTED:email] and phone [REDACTED:phone]."
    )


def test_invalid_span_offsets_are_rejected() -> None:
    with pytest.raises(ValueError, match="end must be greater"):
        span(3, 3, "email", "bad")
