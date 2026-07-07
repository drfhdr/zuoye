from __future__ import annotations

from io import BytesIO
import json
from pathlib import Path
import xml.etree.ElementTree as ET
import zipfile

import pytest

from engines.redact.contract import RedactionEngineRequest
from engines.redact.redact import run_redaction

ROOT = Path(__file__).resolve().parents[3]
FIXTURE_ROOT = ROOT / "test-assets" / "redact-documents"
MANIFEST = json.loads((FIXTURE_ROOT / "manifest.json").read_text(encoding="utf-8"))

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
CP_NS = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
DC_NS = "http://purl.org/dc/elements/1.1/"
DCTERMS_NS = "http://purl.org/dc/terms/"
XSI_NS = "http://www.w3.org/2001/XMLSchema-instance"

OOXML_CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
</Types>
"""

PACKAGE_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>
"""


def request_for(
    *,
    input_type: str,
    input_bytes: bytes,
    custom_terms: list[str] | None = None,
) -> RedactionEngineRequest:
    return RedactionEngineRequest(
        job_id=f"redact_job_{input_type}_unit",
        request_id=f"req_{input_type}_unit",
        input_source="file",
        input_type=input_type,
        input_filename=f"sample.{input_type}",
        input_size_bytes=len(input_bytes),
        effective_policy_json={
            "source": "request",
            "version": "request-v1",
            "enabled_categories": ["email", "phone", "id_number", "bank_card"],
            "custom_terms": [] if custom_terms is None else custom_terms,
        },
        redaction_style="mask",
        input_bytes=input_bytes,
    )


def docx_package(*, extra_entries: dict[str, bytes] | None = None, document_xml: str | None = None) -> bytes:
    core_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="{CP_NS}" xmlns:dc="{DC_NS}" xmlns:dcterms="{DCTERMS_NS}" xmlns:xsi="{XSI_NS}">
  <dc:title>Project Maple archive</dc:title>
  <dc:subject>Escalate to core-docx@example.cn</dc:subject>
</cp:coreProperties>
"""
    document = document_xml or f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="{W_NS}">
  <w:body>
    <w:p><w:r><w:t>Body contact </w:t></w:r><w:r><w:t>split@</w:t></w:r><w:r><w:t>example.cn</w:t></w:r></w:p>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Table phone +86 138 2046 7319 and card 4111 1111 1111 1111.</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body>
</w:document>
"""
    header_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="{W_NS}"><w:p><w:r><w:t>Header id 11010519491231002X</w:t></w:r></w:p></w:hdr>
"""
    footer_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="{W_NS}"><w:p><w:r><w:t>Footer codename Project Maple</w:t></w:r></w:p></w:ftr>
"""
    entries = {
        "[Content_Types].xml": OOXML_CONTENT_TYPES.encode("utf-8"),
        "_rels/.rels": PACKAGE_RELS.encode("utf-8"),
        "docProps/core.xml": core_xml.encode("utf-8"),
        "word/document.xml": document.encode("utf-8"),
        "word/header1.xml": header_xml.encode("utf-8"),
        "word/footer1.xml": footer_xml.encode("utf-8"),
    }
    if extra_entries:
        entries.update(extra_entries)
    return write_zip(entries)


def pptx_package(*, extra_entries: dict[str, bytes] | None = None) -> bytes:
    core_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="{CP_NS}" xmlns:dc="{DC_NS}" xmlns:dcterms="{DCTERMS_NS}" xmlns:xsi="{XSI_NS}">
  <dc:title>Project Summit deck</dc:title>
  <dc:subject>Escalate to core-pptx@example.cn</dc:subject>
</cp:coreProperties>
"""
    slide_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:p="{P_NS}" xmlns:a="{A_NS}">
  <p:cSld><p:spTree>
    <p:sp><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Slide shape email deck@example.cn</a:t></a:r></a:p></p:txBody></p:sp>
    <p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr><a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Table phone +86 138 2046 7319 and card 4111 1111 1111 1111.</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>
  </p:spTree></p:cSld>
</p:sld>
"""
    notes_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:p="{P_NS}" xmlns:a="{A_NS}">
  <p:cSld><p:spTree><p:sp><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Speaker notes id 11010519491231002X for Project Summit.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
</p:notes>
"""
    presentation_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="{P_NS}" xmlns:a="{A_NS}"><p:sldIdLst><p:sldId id="256"/></p:sldIdLst></p:presentation>
"""
    entries = {
        "[Content_Types].xml": OOXML_CONTENT_TYPES.encode("utf-8"),
        "_rels/.rels": PACKAGE_RELS.encode("utf-8"),
        "docProps/core.xml": core_xml.encode("utf-8"),
        "ppt/presentation.xml": presentation_xml.encode("utf-8"),
        "ppt/slides/slide1.xml": slide_xml.encode("utf-8"),
        "ppt/notesSlides/notesSlide1.xml": notes_xml.encode("utf-8"),
    }
    if extra_entries:
        entries.update(extra_entries)
    return write_zip(entries)


def write_zip(entries: dict[str, bytes]) -> bytes:
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in entries.items():
            archive.writestr(name, data)
    return buffer.getvalue()


def xml_texts(package_bytes: bytes, names: list[str]) -> str:
    chunks: list[str] = []
    with zipfile.ZipFile(BytesIO(package_bytes)) as archive:
        for name in names:
            data = archive.read(name)
            chunks.append(data.decode("utf-8"))
            chunks.append("".join(ET.fromstring(data).itertext()))
    return "\n".join(chunks)


def assert_values_removed(package_bytes: bytes, names: list[str], values: list[str]) -> None:
    assert zipfile.is_zipfile(BytesIO(package_bytes))
    combined = xml_texts(package_bytes, names)
    for value in values:
        assert value not in combined
    assert "[REDACTED:" in combined


def test_docx_pipeline_redacts_body_table_header_footer_and_properties() -> None:
    input_bytes = docx_package()

    result = run_redaction(
        request_for(input_type="docx", input_bytes=input_bytes, custom_terms=["Project Maple"])
    )

    assert result.status == "completed"
    assert result.output_bytes is not None
    assert result.output_metadata == {
        "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "page_count": None,
        "extracted_chars": 198,
    }
    assert result.detected_categories == ["bank_card", "custom_term", "email", "id_number", "phone"]
    assert result.redaction_count == 7
    assert_values_removed(
        result.output_bytes,
        ["word/document.xml", "word/header1.xml", "word/footer1.xml", "docProps/core.xml"],
        [
            "split@example.cn",
            "+86 138 2046 7319",
            "4111 1111 1111 1111",
            "11010519491231002X",
            "Project Maple",
            "core-docx@example.cn",
        ],
    )


def test_pptx_pipeline_redacts_slide_table_notes_and_properties() -> None:
    input_bytes = pptx_package()

    result = run_redaction(
        request_for(input_type="pptx", input_bytes=input_bytes, custom_terms=["Project Summit"])
    )

    assert result.status == "completed"
    assert result.output_bytes is not None
    assert result.output_metadata == {
        "mime_type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "page_count": 1,
        "extracted_chars": 198,
    }
    assert result.detected_categories == ["bank_card", "custom_term", "email", "id_number", "phone"]
    assert result.redaction_count == 7
    assert_values_removed(
        result.output_bytes,
        ["ppt/slides/slide1.xml", "ppt/notesSlides/notesSlide1.xml", "docProps/core.xml"],
        [
            "deck@example.cn",
            "+86 138 2046 7319",
            "4111 1111 1111 1111",
            "11010519491231002X",
            "Project Summit",
            "core-pptx@example.cn",
        ],
    )


@pytest.mark.parametrize(
    ("sample_id", "input_type"),
    [(asset["id"], asset["format"]) for asset in MANIFEST.get("unsupported_assets", [])],
)
def test_unsupported_manifest_assets_return_unsupported(sample_id: str, input_type: str) -> None:
    asset = next(item for item in MANIFEST["unsupported_assets"] if item["id"] == sample_id)
    input_bytes = (FIXTURE_ROOT / asset["file"]).read_bytes()

    result = run_redaction(request_for(input_type=input_type, input_bytes=input_bytes))

    assert result.status == "unsupported"
    assert result.output_bytes is None
    assert result.output_metadata is None
    assert result.error is not None
    assert result.error["code"] == "UNSUPPORTED_FILE"


def test_docx_revision_markup_returns_unsupported() -> None:
    document_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="{W_NS}"><w:body><w:p><w:ins><w:r><w:t>reviewed@example.cn</w:t></w:r></w:ins></w:p></w:body></w:document>
"""

    result = run_redaction(
        request_for(input_type="docx", input_bytes=docx_package(document_xml=document_xml))
    )

    assert result.status == "unsupported"
    assert result.output_bytes is None


def test_pptx_embedded_object_returns_unsupported() -> None:
    result = run_redaction(
        request_for(
            input_type="pptx",
            input_bytes=pptx_package(extra_entries={"ppt/embeddings/oleObject1.bin": b"opaque"}),
        )
    )

    assert result.status == "unsupported"
    assert result.output_bytes is None
