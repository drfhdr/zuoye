from __future__ import annotations

import json

from engines.redact.detectors.llm import LLMDetector
from engines.redact.types import TextSegment


class StubChatClient:
    def __init__(self, *responses: str) -> None:
        self.responses = list(responses)
        self.calls: list[list[dict[str, str]]] = []

    def complete(self, messages: list[dict[str, str]]) -> str:
        self.calls.append(messages)
        if len(self.responses) > 1:
            return self.responses.pop(0)
        return self.responses[0]


def hits(*items: dict[str, str]) -> str:
    return json.dumps(list(items), ensure_ascii=False)


def test_llm_detector_maps_valid_quoted_hits_to_exact_offsets() -> None:
    text = "客户张三到上海市静安区江宁路218号1206室拜访青岚办公科技有限公司。"
    client = StubChatClient(
        hits(
            {"category": "person_name", "quote": "张三"},
            {"category": "address", "quote": "上海市静安区江宁路218号1206室"},
            {"category": "org", "quote": "青岚办公科技有限公司"},
        )
    )

    spans = LLMDetector(client=client).detect(
        [TextSegment(segment_id="body", text=text)],
        enabled_categories=["person_name", "address", "org"],
        custom_terms=[],
    )

    assert [(span.category, span.value, span.source) for span in spans] == [
        ("person_name", "张三", "llm"),
        ("address", "上海市静安区江宁路218号1206室", "llm"),
        ("org", "青岚办公科技有限公司", "llm"),
    ]
    for span in spans:
        assert (span.start, span.end) == (
            text.index(span.value),
            text.index(span.value) + len(span.value),
        )


def test_llm_detector_retries_invalid_json_once() -> None:
    text = "青岚办公科技有限公司已经完成审批。"
    client = StubChatClient("不是合法 JSON", hits({"category": "org", "quote": "青岚办公科技有限公司"}))

    spans = LLMDetector(client=client).detect(
        [TextSegment(segment_id="body", text=text)],
        enabled_categories=["org"],
        custom_terms=[],
    )

    assert [span.value for span in spans] == ["青岚办公科技有限公司"]
    assert len(client.calls) == 2
    assert any("合法 JSON" in message["content"] for message in client.calls[1])


def test_llm_detector_discards_missing_quotes_and_disabled_categories() -> None:
    text = "客户张三住在上海市静安区江宁路218号1206室。"
    client = StubChatClient(
        hits(
            {"category": "address", "quote": "不存在的地址"},
            {"category": "person_name", "quote": "张三"},
            {"category": "address", "quote": "上海市静安区江宁路218号1206室"},
        )
    )

    spans = LLMDetector(client=client).detect(
        [TextSegment(segment_id="body", text=text)],
        enabled_categories=["address"],
        custom_terms=[],
    )

    assert [(span.category, span.value) for span in spans] == [
        ("address", "上海市静安区江宁路218号1206室")
    ]


def test_llm_detector_dedupes_duplicate_hits_from_overlapping_chunks() -> None:
    quote = "上海市静安区江宁路218号1206室"
    text = f"{'A' * 35}{quote}{'B' * 60}"
    client = StubChatClient(hits({"category": "address", "quote": quote}))

    spans = LLMDetector(client=client, max_chunk_chars=60, overlap_chars=30).detect(
        [TextSegment(segment_id="body", text=text)],
        enabled_categories=["address"],
        custom_terms=[],
    )

    assert len(client.calls) >= 2
    assert [(span.start, span.end, span.value) for span in spans] == [
        (text.index(quote), text.index(quote) + len(quote), quote)
    ]
