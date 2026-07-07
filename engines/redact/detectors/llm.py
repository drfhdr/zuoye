"""LLM-backed semantic detector for Redact built-in categories."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
import json
from typing import Protocol

from engines.redact.provider.client import ChatProviderClient
from engines.redact.types import RedactionSpan, SEMANTIC_CATEGORIES, TextSegment

LLM_SOURCE = "llm"
MAX_CHUNK_CHARS = 4000
OVERLAP_CHARS = 200

SYSTEM_PROMPT = """你是 ModeIO Redact 的敏感实体抽取器。
只从用户给出的文本块中抽取已启用类别，必须返回 JSON 数组，不要返回 Markdown 或解释。
每个命中对象格式为 {"category":"person_name|address|org","quote":"原文连续子串"}。
quote 必须逐字来自文本块，不能改写、补全、归一化或翻译；不确定时宁可不返回。"""


class SemanticChatClient(Protocol):
    def complete(self, messages: Sequence[dict[str, str]]) -> str: ...


@dataclass(frozen=True)
class TextChunk:
    segment_id: str
    start: int
    text: str


class LLMDetector:
    def __init__(
        self,
        client: SemanticChatClient | None = None,
        max_chunk_chars: int = MAX_CHUNK_CHARS,
        overlap_chars: int = OVERLAP_CHARS,
    ) -> None:
        if max_chunk_chars <= 0:
            raise ValueError("max_chunk_chars must be positive.")
        if overlap_chars < 0 or overlap_chars >= max_chunk_chars:
            raise ValueError("overlap_chars must be non-negative and smaller than max_chunk_chars.")
        self.client = client or ChatProviderClient()
        self.max_chunk_chars = max_chunk_chars
        self.overlap_chars = overlap_chars

    def detect(
        self,
        segments: Sequence[TextSegment],
        enabled_categories: Sequence[str],
        custom_terms: Sequence[str],
    ) -> list[RedactionSpan]:
        del custom_terms
        enabled = tuple(category for category in SEMANTIC_CATEGORIES if category in set(enabled_categories))
        if not enabled:
            return []

        spans: list[RedactionSpan] = []
        seen: set[tuple[str, int, int, str, str]] = set()
        for segment in segments:
            for chunk in chunk_text_segment(segment, self.max_chunk_chars, self.overlap_chars):
                hits = self._extract_hits(chunk, enabled)
                for span in spans_from_hits(chunk, hits, enabled):
                    key = (span.segment_id, span.start, span.end, span.category, span.value)
                    if key in seen:
                        continue
                    seen.add(key)
                    spans.append(span)
        return sorted(spans, key=lambda span: (span.segment_id, span.start, span.end, span.category))

    def _extract_hits(self, chunk: TextChunk, enabled_categories: Sequence[str]) -> list[dict[str, str]]:
        messages = build_messages(chunk.text, enabled_categories, retry=False)
        last_error: Exception | None = None
        for attempt in range(2):
            content = self.client.complete(messages)
            try:
                return parse_hit_list(content)
            except (json.JSONDecodeError, ValueError) as exc:
                last_error = exc
                if attempt == 0:
                    messages = build_messages(chunk.text, enabled_categories, retry=True)
                    continue
                break
        raise RuntimeError("Semantic provider returned invalid JSON hit list.") from last_error


def build_messages(
    text: str,
    enabled_categories: Sequence[str],
    *,
    retry: bool,
) -> list[dict[str, str]]:
    retry_note = "\n上一次响应不是合法 JSON 数组。请只返回 JSON 数组。" if retry else ""
    user_prompt = (
        f"启用类别：{', '.join(enabled_categories)}。{retry_note}\n"
        "请抽取文本块中的对应实体，返回 JSON 数组。\n"
        "文本块开始：\n"
        f"{text}\n"
        "文本块结束。"
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


def parse_hit_list(content: str) -> list[dict[str, str]]:
    payload = json.loads(content)
    if isinstance(payload, dict) and isinstance(payload.get("hits"), list):
        payload = payload["hits"]
    if not isinstance(payload, list):
        raise ValueError("LLM hit list must be a JSON array.")

    hits: list[dict[str, str]] = []
    for item in payload:
        if not isinstance(item, dict):
            continue
        category = item.get("category")
        quote = item.get("quote")
        if not isinstance(category, str) or not isinstance(quote, str) or not quote:
            continue
        hits.append({"category": category, "quote": quote})
    return hits


def spans_from_hits(
    chunk: TextChunk,
    hits: Sequence[dict[str, str]],
    enabled_categories: Sequence[str],
) -> list[RedactionSpan]:
    enabled = set(enabled_categories)
    spans: list[RedactionSpan] = []
    for hit in hits:
        category = hit["category"]
        quote = hit["quote"]
        if category not in enabled:
            continue
        start = 0
        while True:
            index = chunk.text.find(quote, start)
            if index < 0:
                break
            absolute_start = chunk.start + index
            spans.append(
                RedactionSpan(
                    segment_id=chunk.segment_id,
                    start=absolute_start,
                    end=absolute_start + len(quote),
                    category=category,
                    value=quote,
                    source=LLM_SOURCE,
                )
            )
            start = index + 1
    return spans


def chunk_text_segment(
    segment: TextSegment,
    max_chunk_chars: int = MAX_CHUNK_CHARS,
    overlap_chars: int = OVERLAP_CHARS,
) -> list[TextChunk]:
    text = segment.text
    if not text:
        return []
    if len(text) <= max_chunk_chars:
        return [TextChunk(segment_id=segment.segment_id, start=0, text=text)]

    chunks: list[TextChunk] = []
    start = 0
    while start < len(text):
        hard_end = min(len(text), start + max_chunk_chars)
        end = hard_end if hard_end == len(text) else choose_chunk_end(text, start, hard_end)
        if end <= start:
            end = hard_end
        chunks.append(TextChunk(segment_id=segment.segment_id, start=start, text=text[start:end]))
        if end >= len(text):
            break
        next_start = max(0, end - overlap_chars)
        start = next_start if next_start > start else end
    return chunks


def choose_chunk_end(text: str, start: int, hard_end: int) -> int:
    lower_bound = start + max(1, (hard_end - start) // 2)
    candidates: list[int] = []
    for separator in ("\n\n", "\n", "。", "；", ";", ".", "，", ",", " "):
        index = text.rfind(separator, lower_bound, hard_end)
        if index >= 0:
            candidates.append(index + len(separator))
    return max(candidates) if candidates else hard_end
