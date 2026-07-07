"""Redact worker 纯函数行为。"""

from __future__ import annotations

from workers.redact.main import (
    content_type_for_input,
    extension_for_type,
    output_filename,
)


def test_output_filename_keeps_original_stem_and_suffix() -> None:
    job = {"job_id": "redact_job_1", "input_filename": "contract.pdf"}

    assert output_filename(job, "pdf") == "contract.redacted.pdf"


def test_output_filename_falls_back_to_job_id() -> None:
    job = {"job_id": "redact_job_1", "input_filename": None}

    assert output_filename(job, "docx") == "redact_job_1.redacted.docx"


def test_output_filename_adds_extension_when_original_has_none() -> None:
    job = {"job_id": "redact_job_1", "input_filename": "notes"}

    assert output_filename(job, "markdown") == "notes.redacted.md"


def test_content_type_for_input_maps_known_types() -> None:
    assert content_type_for_input("text") == "text/plain"
    assert content_type_for_input("markdown") == "text/markdown"
    assert content_type_for_input("pdf") == "application/pdf"


def test_content_type_for_input_defaults_to_octet_stream() -> None:
    assert content_type_for_input("unknown") == "application/octet-stream"


def test_extension_for_type_defaults_to_txt() -> None:
    assert extension_for_type("unknown") == ".txt"
