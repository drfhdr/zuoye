from __future__ import annotations

from engines.redact.detectors import detect_spans
from engines.redact.detectors.custom_terms import CustomTermsDetector, detect_custom_term_spans
from engines.redact.types import TextSegment


def test_custom_terms_detector_finds_exact_terms_and_all_occurrences() -> None:
    text = "Project Phoenix 已启动，Project Phoenix 不得外传。"
    segment = TextSegment(segment_id="body", text=text)

    spans = CustomTermsDetector().detect(
        [segment],
        enabled_categories=["email", "phone"],
        custom_terms=["Project Phoenix"],
    )

    assert [(span.start, span.end, span.value) for span in spans] == [
        (text.index("Project Phoenix"), text.index("Project Phoenix") + len("Project Phoenix"), "Project Phoenix"),
        (text.rindex("Project Phoenix"), text.rindex("Project Phoenix") + len("Project Phoenix"), "Project Phoenix"),
    ]
    assert {span.category for span in spans} == {"custom_term"}
    assert {span.source for span in spans} == {"custom_term"}


def test_custom_terms_detector_ignores_blank_and_duplicate_terms() -> None:
    segment = TextSegment(segment_id="body", text="Alpha Alpha")

    spans = detect_custom_term_spans(
        [segment],
        custom_terms=["", "  ", "Alpha", "Alpha"],
    )

    assert [span.value for span in spans] == ["Alpha", "Alpha"]


def test_custom_term_can_overlap_builtin_shape() -> None:
    text = "邮箱 ada@example.com 需要自定义遮盖。"
    segment = TextSegment(segment_id="body", text=text)

    spans = detect_custom_term_spans([segment], custom_terms=["ada@example.com"])

    assert len(spans) == 1
    assert spans[0].category == "custom_term"
    assert spans[0].source == "custom_term"
    assert spans[0].value == "ada@example.com"
    assert (spans[0].start, spans[0].end) == (
        text.index("ada@example.com"),
        text.index("ada@example.com") + len("ada@example.com"),
    )


def test_detect_spans_combines_rule_and_custom_term_detectors() -> None:
    text = "邮箱 ada@example.com，项目 Project Phoenix。"
    segment = TextSegment(segment_id="body", text=text)

    spans = detect_spans(
        [segment],
        enabled_categories=["email"],
        custom_terms=["Project Phoenix"],
    )

    assert [(span.category, span.value, span.source) for span in spans] == [
        ("email", "ada@example.com", "rule"),
        ("custom_term", "Project Phoenix", "custom_term"),
    ]
