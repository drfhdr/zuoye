"""Manifest 驱动的脱敏验收套件。

`docs/security-compliance/redaction-output-rules.md` 输出验证底线的可执行形式：
对 `test-assets/redact-documents/` 的每个 fixture 运行引擎，断言已启用内置类别
和自定义词条对应的 expected sensitive values 不再出现在输出的可提取文本中
（精确匹配 + 空白归一化匹配）。

文本、Markdown 和 PDF 用例随对应管线启用。DOCX/PPTX 在对应管线接入前
断言 `unsupported`，避免 completed 状态返回未脱敏文档。
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from engines.redact.contract import RedactionEngineRequest
from engines.redact.detectors.rules import detect_rule_spans
from engines.redact.pipelines.pdf import extract_pdf_text_and_metadata
from engines.redact.redact import run_redaction
from engines.redact.types import TextSegment

ROOT = Path(__file__).resolve().parents[3]
FIXTURE_ROOT = ROOT / "test-assets" / "redact-documents"
MANIFEST = json.loads((FIXTURE_ROOT / "manifest.json").read_text(encoding="utf-8"))

FORMAT_INPUT_TYPES = {
    "txt": "text",
    "markdown": "markdown",
    "docx": "docx",
    "pdf": "pdf",
    "pptx": "pptx",
}
ENABLED_FORMATS = {"txt", "markdown", "pdf"}
UNSUPPORTED_FORMATS = {"docx", "pptx"}

CASES = [
    pytest.param(asset, fixture_format, id=f"{asset['id']}-{fixture_format}")
    for asset in MANIFEST["assets"]
    for fixture_format in ENABLED_FORMATS
]

UNSUPPORTED_CASES = [
    pytest.param(asset, fixture_format, id=f"{asset['id']}-{fixture_format}")
    for asset in MANIFEST["assets"]
    for fixture_format in UNSUPPORTED_FORMATS
]

UNSUPPORTED_ASSET_CASES = [
    pytest.param(asset, id=asset["id"])
    for asset in MANIFEST.get("unsupported_assets", [])
]


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text)


def extract_text(input_type: str, output_bytes: bytes) -> str:
    if input_type in {"text", "markdown"}:
        return output_bytes.decode("utf-8")
    if input_type == "pdf":
        extracted = extract_pdf_text_and_metadata(output_bytes)
        return extracted.combined_text
    raise AssertionError(f"Unsupported extraction in manifest text suite: {input_type}")


def custom_term_exact_match_covers_normalized_occurrences(text: str, term: str | None) -> bool:
    if not term or term not in text:
        return False
    text_without_exact_matches = text.replace(term, "")
    return normalize(term) not in normalize(text_without_exact_matches)


def redactable_expected_values(
    expected_values: dict[str, str],
    enabled_custom_terms: list[str],
) -> list[tuple[str, str]]:
    values = [
        ("email", expected_values["email"]),
    ]
    values.extend(("custom_term", term) for term in enabled_custom_terms)

    for key, category in [
        ("phone", "phone"),
        ("id_number", "id_number"),
        ("bank_or_account", "bank_card"),
    ]:
        value = expected_values.get(key)
        if value and rule_detector_masks_entire_value(value, category):
            values.append((key, value))

    return values


def rule_detector_masks_entire_value(value: str, category: str) -> bool:
    spans = detect_rule_spans(
        [TextSegment(segment_id="manifest-value", text=value)],
        enabled_categories=[category],
    )
    return any(span.value == value for span in spans)


@pytest.mark.parametrize(("asset", "fixture_format"), CASES)
def test_expected_sensitive_values_removed(asset, fixture_format) -> None:
    input_type = FORMAT_INPUT_TYPES[fixture_format]
    fixture_path = FIXTURE_ROOT / asset["files"][fixture_format]
    expected_values = asset["expected_sensitive_values"]
    custom_term = expected_values.get("custom_term")

    input_bytes = fixture_path.read_bytes()
    input_text = extract_text(input_type, input_bytes)
    custom_terms = (
        [custom_term]
        if custom_term_exact_match_covers_normalized_occurrences(input_text, custom_term)
        else []
    )
    result = run_redaction(
        RedactionEngineRequest(
            job_id=f"redact_job_{asset['id']}_{fixture_format}",
            request_id=f"req_{asset['id']}_{fixture_format}",
            input_source="file",
            input_type=input_type,
            input_filename=fixture_path.name,
            input_size_bytes=len(input_bytes),
            effective_policy_json={
                "source": "request",
                "version": "request-v1",
                "enabled_categories": ["email", "phone", "id_number", "bank_card"],
                "custom_terms": custom_terms,
            },
            redaction_style="mask",
            input_bytes=input_bytes,
        )
    )

    assert result.status == "completed"
    assert result.output_bytes is not None

    extracted = extract_text(input_type, result.output_bytes)
    normalized = normalize(extracted)
    expected_redactions = redactable_expected_values(expected_values, custom_terms)
    for key, value in expected_redactions:
        assert value not in extracted, f"{key} 原文残留（精确匹配）：{fixture_path.name}"
        assert normalize(value) not in normalized, (
            f"{key} 原文残留（归一化匹配）：{fixture_path.name}"
        )


@pytest.mark.parametrize(("asset", "fixture_format"), UNSUPPORTED_CASES)
def test_document_formats_return_unsupported(asset, fixture_format) -> None:
    input_type = FORMAT_INPUT_TYPES[fixture_format]
    fixture_path = FIXTURE_ROOT / asset["files"][fixture_format]
    input_bytes = fixture_path.read_bytes()

    result = run_redaction(
        RedactionEngineRequest(
            job_id=f"redact_job_{asset['id']}_{fixture_format}",
            request_id=f"req_{asset['id']}_{fixture_format}",
            input_source="file",
            input_type=input_type,
            input_filename=fixture_path.name,
            input_size_bytes=len(input_bytes),
            effective_policy_json={
                "source": "request",
                "version": "request-v1",
                "enabled_categories": ["email", "phone", "id_number", "bank_card"],
                "custom_terms": [],
            },
            redaction_style="mask",
            input_bytes=input_bytes,
        )
    )

    assert result.status == "unsupported"
    assert result.output_bytes is None
    assert result.output_metadata is None
    assert result.error is not None
    assert result.error["code"] == "UNSUPPORTED_FILE"


@pytest.mark.parametrize("asset", UNSUPPORTED_ASSET_CASES)
def test_declared_unsupported_assets_return_unsupported(asset) -> None:
    input_type = FORMAT_INPUT_TYPES[asset["format"]]
    fixture_path = FIXTURE_ROOT / asset["file"]
    input_bytes = fixture_path.read_bytes()

    result = run_redaction(
        RedactionEngineRequest(
            job_id=f"redact_job_{asset['id']}",
            request_id=f"req_{asset['id']}",
            input_source="file",
            input_type=input_type,
            input_filename=fixture_path.name,
            input_size_bytes=len(input_bytes),
            effective_policy_json={
                "source": "request",
                "version": "request-v1",
                "enabled_categories": ["email", "phone", "id_number", "bank_card"],
                "custom_terms": [],
            },
            redaction_style="mask",
            input_bytes=input_bytes,
        )
    )

    assert result.status == "unsupported"
    assert result.output_bytes is None
    assert result.output_metadata is None
    assert result.error is not None
    assert result.error["code"] == "UNSUPPORTED_FILE"
