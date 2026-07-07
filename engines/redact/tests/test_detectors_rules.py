from __future__ import annotations

from engines.redact.detectors.rules import (
    RuleBasedDetector,
    detect_rule_spans,
    is_valid_bank_card,
    is_valid_id_number,
)
from engines.redact.types import TextSegment


VALID_ID_NUMBER = "11010519491231002X"
INVALID_ID_NUMBER = "110105194912310020"
VALID_BANK_CARD = "4111 1111 1111 1111"
INVALID_BANK_CARD = "4111 1111 1111 1112"


def categories(spans):
    return {span.category for span in spans}


def span_by_category(spans, category: str):
    matches = [span for span in spans if span.category == category]
    assert len(matches) == 1
    return matches[0]


def test_rule_detector_finds_enabled_builtin_categories_with_offsets() -> None:
    text = (
        "邮箱 ada@example.com，手机 138-0013-8000，"
        f"身份证 {VALID_ID_NUMBER}，银行卡 {VALID_BANK_CARD}。"
    )
    segment = TextSegment(segment_id="body", text=text)

    spans = RuleBasedDetector().detect(
        [segment],
        enabled_categories=["email", "phone", "id_number", "bank_card"],
        custom_terms=[],
    )

    assert categories(spans) == {"email", "phone", "id_number", "bank_card"}
    expected_values = {
        "email": "ada@example.com",
        "phone": "138-0013-8000",
        "id_number": VALID_ID_NUMBER,
        "bank_card": VALID_BANK_CARD,
    }
    for category, value in expected_values.items():
        span = span_by_category(spans, category)
        assert span.segment_id == "body"
        assert span.value == value
        assert span.source == "rule"
        assert (span.start, span.end) == (text.index(value), text.index(value) + len(value))


def test_rule_detector_respects_enabled_categories() -> None:
    segment = TextSegment(segment_id="body", text="ada@example.com 13800138000")

    spans = detect_rule_spans([segment], enabled_categories=["email"])

    assert categories(spans) == {"email"}
    assert spans[0].value == "ada@example.com"


def test_id_number_requires_gb_11643_check_digit() -> None:
    segment = TextSegment(
        segment_id="body",
        text=f"正确 {VALID_ID_NUMBER}，错误 {INVALID_ID_NUMBER}",
    )

    spans = detect_rule_spans([segment], enabled_categories=["id_number"])

    assert [span.value for span in spans] == [VALID_ID_NUMBER]


def test_id_number_validator_is_public_for_manifest_filtering() -> None:
    assert is_valid_id_number(VALID_ID_NUMBER)
    assert not is_valid_id_number(INVALID_ID_NUMBER)


def test_bank_card_requires_luhn_and_rejects_order_like_numbers() -> None:
    segment = TextSegment(
        segment_id="body",
        text=f"卡号 {VALID_BANK_CARD}，错卡 {INVALID_BANK_CARD}，订单 1234567890123。",
    )

    spans = detect_rule_spans([segment], enabled_categories=["bank_card"])

    assert [span.value for span in spans] == [VALID_BANK_CARD]


def test_bank_card_validator_is_public_for_manifest_filtering() -> None:
    assert is_valid_bank_card(VALID_BANK_CARD)
    assert not is_valid_bank_card(INVALID_BANK_CARD)


def test_email_does_not_include_trailing_punctuation() -> None:
    text = "请联系 ada@example.com。"
    segment = TextSegment(segment_id="body", text=text)

    spans = detect_rule_spans([segment], enabled_categories=["email"])

    assert len(spans) == 1
    assert spans[0].value == "ada@example.com"
    assert text[spans[0].end] == "。"
