"""Internal data types for the Redact engine."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Protocol


BUILT_IN_CATEGORIES = (
    "email",
    "phone",
    "id_number",
    "bank_card",
    "person_name",
    "address",
    "org",
)
SEMANTIC_CATEGORIES = ("person_name", "address", "org")
CUSTOM_TERM_CATEGORY = "custom_term"


@dataclass(frozen=True)
class TextSegment:
    segment_id: str
    text: str

    def __post_init__(self) -> None:
        if not self.segment_id:
            raise ValueError("TextSegment.segment_id is required.")


@dataclass(frozen=True)
class EffectiveRedactionPolicy:
    source: str
    version: str
    enabled_categories: tuple[str, ...]
    custom_terms: tuple[str, ...]

    @classmethod
    def from_json(cls, payload: Mapping[str, Any]) -> EffectiveRedactionPolicy:
        return cls(
            source=_read_required_string(payload, "source"),
            version=_read_required_string(payload, "version"),
            enabled_categories=_read_string_tuple(payload, "enabled_categories"),
            custom_terms=_read_string_tuple(payload, "custom_terms"),
        )

    def __post_init__(self) -> None:
        if not self.source:
            raise ValueError("EffectiveRedactionPolicy.source is required.")
        if not self.version:
            raise ValueError("EffectiveRedactionPolicy.version is required.")
        if len(set(self.enabled_categories)) != len(self.enabled_categories):
            raise ValueError("EffectiveRedactionPolicy.enabled_categories must be unique.")


@dataclass(frozen=True)
class RedactionSpan:
    segment_id: str
    start: int
    end: int
    category: str
    value: str
    source: str

    def __post_init__(self) -> None:
        if not self.segment_id:
            raise ValueError("RedactionSpan.segment_id is required.")
        if self.start < 0:
            raise ValueError("RedactionSpan.start must be non-negative.")
        if self.end <= self.start:
            raise ValueError("RedactionSpan.end must be greater than start.")
        if not self.category:
            raise ValueError("RedactionSpan.category is required.")
        if not self.value:
            raise ValueError("RedactionSpan.value is required.")
        if not self.source:
            raise ValueError("RedactionSpan.source is required.")


@dataclass(frozen=True)
class MergedRedactionSpan:
    segment_id: str
    start: int
    end: int
    categories: tuple[str, ...]
    values: tuple[str, ...]
    sources: tuple[str, ...]

    def __post_init__(self) -> None:
        if not self.segment_id:
            raise ValueError("MergedRedactionSpan.segment_id is required.")
        if self.start < 0:
            raise ValueError("MergedRedactionSpan.start must be non-negative.")
        if self.end <= self.start:
            raise ValueError("MergedRedactionSpan.end must be greater than start.")
        if not self.categories:
            raise ValueError("MergedRedactionSpan.categories is required.")
        if not self.values:
            raise ValueError("MergedRedactionSpan.values is required.")
        if not self.sources:
            raise ValueError("MergedRedactionSpan.sources is required.")


class Detector(Protocol):
    def detect(
        self,
        segments: Sequence[TextSegment],
        enabled_categories: Sequence[str],
        custom_terms: Sequence[str],
    ) -> list[RedactionSpan]: ...


def _read_required_string(payload: Mapping[str, Any], key: str) -> str:
    value = payload.get(key)
    if not isinstance(value, str) or not value:
        raise ValueError(f"EffectiveRedactionPolicy.{key} is required.")
    return value


def _read_string_tuple(payload: Mapping[str, Any], key: str) -> tuple[str, ...]:
    value = payload.get(key)
    if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
        raise ValueError(f"EffectiveRedactionPolicy.{key} must be a string list.")
    return tuple(value)
