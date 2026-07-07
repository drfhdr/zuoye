from __future__ import annotations

import json
from pathlib import Path

import pytest

from engines.redact.contract import RedactionEngineRequest
from engines.redact.redact import run_redaction

ROOT = Path(__file__).resolve().parents[3]
SAMPLES = json.loads(
    (ROOT / "test-assets" / "redact-documents" / "semantic-samples.json").read_text(encoding="utf-8")
)
SEMANTIC_CATEGORIES = ["person_name", "address", "org"]


def make_request(sample: dict[str, object]) -> RedactionEngineRequest:
    text = str(sample["text"])
    input_bytes = text.encode("utf-8")
    return RedactionEngineRequest(
        job_id=f"redact_job_{sample['id']}",
        request_id=f"req_{sample['id']}",
        input_source="text",
        input_type=str(sample["input_type"]),
        input_filename=None,
        input_size_bytes=len(input_bytes),
        effective_policy_json={
            "source": "request",
            "version": "request-v1",
            "enabled_categories": SEMANTIC_CATEGORIES,
            "custom_terms": [],
        },
        redaction_style="mask",
        input_bytes=input_bytes,
    )


def stub_provider(monkeypatch: pytest.MonkeyPatch, hits: list[dict[str, str]]) -> None:
    def fake_complete(self, messages):  # noqa: ANN001
        del self, messages
        return json.dumps(hits, ensure_ascii=False)

    monkeypatch.setattr("engines.redact.provider.client.ChatProviderClient.complete", fake_complete)


@pytest.mark.parametrize("sample", SAMPLES["positive"], ids=lambda sample: sample["id"])
def test_semantic_positive_samples_redact_person_address_and_org(
    sample: dict[str, object],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    hits = sample["provider_hits"]
    assert isinstance(hits, list)
    stub_provider(monkeypatch, hits)

    result = run_redaction(make_request(sample))

    assert result.status == "completed"
    assert result.output_bytes is not None
    output = result.output_bytes.decode("utf-8")
    assert result.detected_categories == ["address", "org", "person_name"]
    assert any(
        hit["category"] == "address" and ("室" in hit["quote"] or "座" in hit["quote"])
        for hit in hits
    )
    for hit in hits:
        assert hit["quote"] not in output
        assert f"[REDACTED:{hit['category']}]" in output


@pytest.mark.parametrize("sample", SAMPLES["negative"], ids=lambda sample: sample["id"])
def test_semantic_negative_samples_do_not_redact_without_provider_hits(
    sample: dict[str, object],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    hits = sample["provider_hits"]
    assert isinstance(hits, list)
    stub_provider(monkeypatch, hits)

    result = run_redaction(make_request(sample))

    assert result.status == "completed"
    assert result.output_bytes is not None
    output = result.output_bytes.decode("utf-8")
    assert result.detected_categories == []
    assert result.redaction_count == 0
    for value in sample["protected_values"]:
        assert str(value) in output
