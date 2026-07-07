"""PDF redaction pipeline behavior."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from engines.redact.contract import RedactionEngineRequest
from engines.redact.pipelines.pdf import extract_pdf_text_and_metadata
from engines.redact.redact import run_redaction

ROOT = Path(__file__).resolve().parents[3]
FIXTURE_ROOT = ROOT / "test-assets" / "redact-documents"

DEFAULT_POLICY = {
    "source": "request",
    "version": "request-v1",
    "enabled_categories": ["email", "phone", "id_number", "bank_card"],
    "custom_terms": ["Project Lantern"],
}


def make_request(
    input_bytes: bytes,
    policy: dict[str, object] | None = None,
) -> RedactionEngineRequest:
    return RedactionEngineRequest(
        job_id="redact_job_pdf_test",
        request_id="req_pdf_test",
        input_source="file",
        input_type="pdf",
        input_filename="input.pdf",
        input_size_bytes=len(input_bytes),
        effective_policy_json=DEFAULT_POLICY if policy is None else policy,
        redaction_style="mask",
        input_bytes=input_bytes,
    )


def make_ascii_pdf(text: str, metadata: dict[str, str]) -> bytes:
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    font_ref = writer._add_object(font)
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_ref})}
    )
    stream = DecodedStreamObject()
    stream.set_data(f"BT\n/F1 12 Tf\n72 720 Td\n({text}) Tj\nET".encode("ascii"))
    page[NameObject("/Contents")] = writer._add_object(stream)
    writer.add_metadata(metadata)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def combined_output_text(output_bytes: bytes) -> str:
    extracted = extract_pdf_text_and_metadata(output_bytes)
    return extracted.combined_text


def test_text_layer_pdf_is_rebuilt_without_extractable_original_values() -> None:
    fixture_path = FIXTURE_ROOT / "pdf" / "en" / "short.pdf"
    input_bytes = fixture_path.read_bytes()

    result = run_redaction(make_request(input_bytes))

    assert result.status == "completed"
    assert result.output_bytes is not None
    assert result.output_metadata == {
        "mime_type": "application/pdf",
        "page_count": 1,
        "extracted_chars": len(combined_output_text(input_bytes)),
    }
    assert result.detected_categories == ["custom_term", "email"]
    assert result.redaction_count >= 2

    reader = PdfReader(BytesIO(result.output_bytes))
    assert len(reader.pages) == 1
    extracted = combined_output_text(result.output_bytes)
    assert "mara.ellison@northstar-office.co" not in extracted
    assert "Project Lantern" not in extracted
    assert "[REDACTED:email]" in extracted
    assert "[REDACTED:custom_term]" in extracted


def test_pdf_metadata_values_are_detected_redacted_and_verified() -> None:
    input_bytes = make_ascii_pdf(
        "Body text without the metadata-only project term.",
        {
            "/Title": "Contact metadata.owner@example.com for Project Mercury",
            "/Subject": "Project Mercury routing note",
        },
    )

    result = run_redaction(
        make_request(
            input_bytes,
            policy={
                "source": "request",
                "version": "request-v1",
                "enabled_categories": ["email"],
                "custom_terms": ["Project Mercury"],
            },
        )
    )

    assert result.status == "completed"
    assert result.output_bytes is not None
    assert result.detected_categories == ["custom_term", "email"]
    extracted = combined_output_text(result.output_bytes)
    assert "metadata.owner@example.com" not in extracted
    assert "Project Mercury" not in extracted
    assert "[REDACTED:email]" in extracted
    assert "[REDACTED:custom_term]" in extracted


def test_no_text_pdf_fixture_returns_unsupported() -> None:
    input_bytes = (FIXTURE_ROOT / "pdf" / "unsupported" / "no-text.pdf").read_bytes()

    result = run_redaction(make_request(input_bytes))

    assert result.status == "unsupported"
    assert result.output_bytes is None
    assert result.output_metadata is None
    assert result.error is not None
    assert result.error["code"] == "UNSUPPORTED_FILE"
