from __future__ import annotations

import json

import pytest

from engines.redact.contract import RedactionEngineRequest
from engines.redact.redact import run_redaction


def make_request(text: str, enabled_categories: list[str]) -> RedactionEngineRequest:
    input_bytes = text.encode("utf-8")
    return RedactionEngineRequest(
        job_id="redact_job_semantic",
        request_id="req_semantic",
        input_source="text",
        input_type="text",
        input_filename=None,
        input_size_bytes=len(input_bytes),
        effective_policy_json={
            "source": "request",
            "version": "request-v1",
            "enabled_categories": enabled_categories,
            "custom_terms": [],
        },
        redaction_style="mask",
        input_bytes=input_bytes,
    )


def test_text_engine_redacts_semantic_spans_with_stubbed_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    text = "客户张三住在上海市静安区江宁路218号1206室，任职于青岚办公科技有限公司。"

    def fake_complete(self, messages):  # noqa: ANN001
        del self, messages
        return json.dumps(
            [
                {"category": "person_name", "quote": "张三"},
                {"category": "address", "quote": "上海市静安区江宁路218号1206室"},
                {"category": "org", "quote": "青岚办公科技有限公司"},
            ],
            ensure_ascii=False,
        )

    monkeypatch.setattr("engines.redact.provider.client.ChatProviderClient.complete", fake_complete)

    result = run_redaction(make_request(text, ["person_name", "address", "org"]))

    assert result.status == "completed"
    assert result.output_bytes is not None
    output = result.output_bytes.decode("utf-8")
    assert "张三" not in output
    assert "上海市静安区江宁路218号1206室" not in output
    assert "青岚办公科技有限公司" not in output
    assert "[REDACTED:person_name]" in output
    assert "[REDACTED:address]" in output
    assert "[REDACTED:org]" in output
    assert result.detected_categories == ["address", "org", "person_name"]
    assert result.redaction_count == 3


def test_provider_failure_fails_when_semantic_category_enabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def failing_complete(self, messages):  # noqa: ANN001
        del self, messages
        raise RuntimeError("semantic provider unavailable")

    monkeypatch.setattr("engines.redact.provider.client.ChatProviderClient.complete", failing_complete)

    result = run_redaction(make_request("客户张三需要脱敏。", ["person_name"]))

    assert result.status == "failed"
    assert result.output_bytes is None
    assert result.error is not None
    assert result.error["code"] == "REDACTION_FAILED"
    assert "semantic provider unavailable" in result.error["detail"]
