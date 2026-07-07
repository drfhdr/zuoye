"""Mask token formatting, span merging, and text replacement."""

from __future__ import annotations

from collections.abc import Iterable, Sequence

from engines.redact.types import MergedRedactionSpan, RedactionSpan

CUSTOM_TERM_CATEGORY = "custom_term"
MASK_TOKEN_TEMPLATE = "[REDACTED:{category}]"


def mask_token(category: str) -> str:
    if not category:
        raise ValueError("Mask category is required.")
    return MASK_TOKEN_TEMPLATE.format(category=category)


def choose_mask_category(categories: Iterable[str]) -> str:
    unique_categories = sorted({category for category in categories if category})
    if not unique_categories:
        raise ValueError("At least one mask category is required.")
    if CUSTOM_TERM_CATEGORY in unique_categories:
        return CUSTOM_TERM_CATEGORY
    return unique_categories[0]


def merge_spans(spans: Sequence[RedactionSpan]) -> list[MergedRedactionSpan]:
    sorted_spans = sorted(spans, key=lambda span: (span.segment_id, span.start, span.end, span.category))
    merged: list[MergedRedactionSpan] = []

    for span in sorted_spans:
        if not merged or span.segment_id != merged[-1].segment_id or span.start >= merged[-1].end:
            merged.append(
                MergedRedactionSpan(
                    segment_id=span.segment_id,
                    start=span.start,
                    end=span.end,
                    categories=(span.category,),
                    values=(span.value,),
                    sources=(span.source,),
                )
            )
            continue

        current = merged[-1]
        merged[-1] = MergedRedactionSpan(
            segment_id=current.segment_id,
            start=current.start,
            end=max(current.end, span.end),
            categories=_append_unique_sorted(current.categories, span.category),
            values=_append_unique(current.values, span.value),
            sources=_append_unique_sorted(current.sources, span.source),
        )

    return merged


def apply_masks_to_text(text: str, spans: Sequence[MergedRedactionSpan]) -> str:
    output = text
    for span in sorted(spans, key=lambda item: item.start, reverse=True):
        output = output[: span.start] + mask_token(choose_mask_category(span.categories)) + output[span.end :]
    return output


def _append_unique(values: tuple[str, ...], value: str) -> tuple[str, ...]:
    if value in values:
        return values
    return (*values, value)


def _append_unique_sorted(values: tuple[str, ...], value: str) -> tuple[str, ...]:
    return tuple(sorted(set(values) | {value}))
