"""Exact custom term detector."""

from __future__ import annotations

from collections.abc import Sequence

from engines.redact.types import CUSTOM_TERM_CATEGORY, RedactionSpan, TextSegment

CUSTOM_TERM_SOURCE = "custom_term"


class CustomTermsDetector:
    def detect(
        self,
        segments: Sequence[TextSegment],
        enabled_categories: Sequence[str],
        custom_terms: Sequence[str],
    ) -> list[RedactionSpan]:
        del enabled_categories
        return detect_custom_term_spans(segments, custom_terms)


def detect_custom_term_spans(
    segments: Sequence[TextSegment],
    custom_terms: Sequence[str],
) -> list[RedactionSpan]:
    terms = _normalize_terms(custom_terms)
    spans: list[RedactionSpan] = []
    for segment in segments:
        for term in terms:
            start = 0
            while True:
                index = segment.text.find(term, start)
                if index < 0:
                    break
                spans.append(
                    RedactionSpan(
                        segment_id=segment.segment_id,
                        start=index,
                        end=index + len(term),
                        category=CUSTOM_TERM_CATEGORY,
                        value=term,
                        source=CUSTOM_TERM_SOURCE,
                    )
                )
                start = index + 1
    return sorted(spans, key=lambda span: (span.segment_id, span.start, span.end, span.value))


def _normalize_terms(custom_terms: Sequence[str]) -> tuple[str, ...]:
    terms: list[str] = []
    for raw_term in custom_terms:
        term = raw_term.strip()
        if not term or term in terms:
            continue
        terms.append(term)
    return tuple(terms)
