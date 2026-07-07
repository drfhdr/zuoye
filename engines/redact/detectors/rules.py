"""Rule-based detectors for built-in Redact categories."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
import re

from engines.redact.types import RedactionSpan, TextSegment

EMAIL_CATEGORY = "email"
PHONE_CATEGORY = "phone"
ID_NUMBER_CATEGORY = "id_number"
BANK_CARD_CATEGORY = "bank_card"
RULE_SOURCE = "rule"

EMAIL_PATTERN = re.compile(
    r"(?<![A-Za-z0-9._%+-])"
    r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
    r"(?![A-Za-z0-9._%+-])"
)
MOBILE_PHONE_PATTERN = re.compile(
    r"(?<![0-9A-Za-z])"
    r"(?:\+?86[-\s]?)?1[3-9]\d(?:[-\s]?\d{4}){2}"
    r"(?![0-9A-Za-z])"
)
ID_NUMBER_PATTERN = re.compile(r"(?<![0-9A-Za-z])\d{17}[0-9Xx](?![0-9A-Za-z])")
BANK_CARD_PATTERN = re.compile(r"(?<![0-9A-Za-z])\d(?:[ -]?\d){12,18}(?![0-9A-Za-z])")

ID_NUMBER_WEIGHTS = (7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2)
ID_NUMBER_CHECK_DIGITS = "10X98765432"


class RuleBasedDetector:
    def detect(
        self,
        segments: Sequence[TextSegment],
        enabled_categories: Sequence[str],
        custom_terms: Sequence[str],
    ) -> list[RedactionSpan]:
        del custom_terms
        return detect_rule_spans(segments, enabled_categories)


def detect_rule_spans(
    segments: Sequence[TextSegment],
    enabled_categories: Sequence[str],
) -> list[RedactionSpan]:
    enabled = set(enabled_categories)
    spans: list[RedactionSpan] = []
    for segment in segments:
        if EMAIL_CATEGORY in enabled:
            spans.extend(_regex_spans(segment, EMAIL_PATTERN, EMAIL_CATEGORY))
        if PHONE_CATEGORY in enabled:
            spans.extend(_regex_spans(segment, MOBILE_PHONE_PATTERN, PHONE_CATEGORY))
        if ID_NUMBER_CATEGORY in enabled:
            spans.extend(_validated_regex_spans(segment, ID_NUMBER_PATTERN, ID_NUMBER_CATEGORY, is_valid_id_number))
        if BANK_CARD_CATEGORY in enabled:
            spans.extend(_validated_regex_spans(segment, BANK_CARD_PATTERN, BANK_CARD_CATEGORY, is_valid_bank_card))
    return sorted(spans, key=lambda span: (span.segment_id, span.start, span.end, span.category))


def _regex_spans(
    segment: TextSegment,
    pattern: re.Pattern[str],
    category: str,
) -> list[RedactionSpan]:
    return [
        RedactionSpan(
            segment_id=segment.segment_id,
            start=match.start(),
            end=match.end(),
            category=category,
            value=match.group(0),
            source=RULE_SOURCE,
        )
        for match in pattern.finditer(segment.text)
    ]


def _validated_regex_spans(
    segment: TextSegment,
    pattern: re.Pattern[str],
    category: str,
    validator,
) -> list[RedactionSpan]:
    spans: list[RedactionSpan] = []
    for match in pattern.finditer(segment.text):
        value = match.group(0)
        if not validator(value):
            continue
        spans.append(
            RedactionSpan(
                segment_id=segment.segment_id,
                start=match.start(),
                end=match.end(),
                category=category,
                value=value,
                source=RULE_SOURCE,
            )
        )
    return spans


def _digits(value: str) -> str:
    return re.sub(r"\D", "", value)


def is_valid_id_number(value: str) -> bool:
    compact = value.upper()
    if not re.fullmatch(r"\d{17}[0-9X]", compact):
        return False
    try:
        datetime.strptime(compact[6:14], "%Y%m%d")
    except ValueError:
        return False
    total = sum(int(digit) * weight for digit, weight in zip(compact[:17], ID_NUMBER_WEIGHTS, strict=True))
    return ID_NUMBER_CHECK_DIGITS[total % 11] == compact[-1]


def is_valid_bank_card(value: str) -> bool:
    digits = _digits(value)
    if not 13 <= len(digits) <= 19:
        return False
    if digits.startswith("0"):
        return False
    if len(digits) == 18 and is_valid_id_number(digits):
        return False
    return _passes_luhn(digits)


def _passes_luhn(digits: str) -> bool:
    total = 0
    double = False
    for raw_digit in reversed(digits):
        digit = int(raw_digit)
        if double:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit
        double = not double
    return total % 10 == 0
