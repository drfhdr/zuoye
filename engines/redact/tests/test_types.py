from __future__ import annotations

import pytest

from engines.redact.types import EffectiveRedactionPolicy


def test_effective_redaction_policy_from_json() -> None:
    policy = EffectiveRedactionPolicy.from_json(
        {
            "source": "request",
            "version": "request-v1",
            "enabled_categories": ["email", "phone"],
            "custom_terms": ["Project Phoenix"],
        }
    )

    assert policy.source == "request"
    assert policy.version == "request-v1"
    assert policy.enabled_categories == ("email", "phone")
    assert policy.custom_terms == ("Project Phoenix",)


def test_effective_redaction_policy_rejects_duplicate_categories() -> None:
    with pytest.raises(ValueError, match="enabled_categories must be unique"):
        EffectiveRedactionPolicy(
            source="request",
            version="request-v1",
            enabled_categories=("email", "email"),
            custom_terms=(),
        )


def test_effective_redaction_policy_requires_string_lists() -> None:
    with pytest.raises(ValueError, match="custom_terms must be a string list"):
        EffectiveRedactionPolicy.from_json(
            {
                "source": "request",
                "version": "request-v1",
                "enabled_categories": ["email"],
                "custom_terms": [123],
            }
        )
