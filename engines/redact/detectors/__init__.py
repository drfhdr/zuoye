"""Detector dispatch for the Redact engine."""

from __future__ import annotations

from collections.abc import Sequence

from engines.redact.detectors.custom_terms import CustomTermsDetector, detect_custom_term_spans
from engines.redact.detectors.llm import LLMDetector
from engines.redact.detectors.rules import (
    RuleBasedDetector,
    detect_rule_spans,
    is_valid_bank_card,
    is_valid_id_number,
)
from engines.redact.types import Detector, RedactionSpan, TextSegment

DEFAULT_DETECTORS: tuple[Detector, ...] = (RuleBasedDetector(), LLMDetector(), CustomTermsDetector())


def detect_spans(
    segments: Sequence[TextSegment],
    enabled_categories: Sequence[str],
    custom_terms: Sequence[str],
    detectors: Sequence[Detector] = DEFAULT_DETECTORS,
) -> list[RedactionSpan]:
    spans: list[RedactionSpan] = []
    for detector in detectors:
        spans.extend(detector.detect(segments, enabled_categories, custom_terms))
    return sorted(spans, key=lambda span: (span.segment_id, span.start, span.end, span.category, span.source))


__all__ = [
    "CustomTermsDetector",
    "DEFAULT_DETECTORS",
    "LLMDetector",
    "RuleBasedDetector",
    "detect_custom_term_spans",
    "detect_rule_spans",
    "detect_spans",
    "is_valid_bank_card",
    "is_valid_id_number",
]
