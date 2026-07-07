"""DOCX redaction pipeline."""

from __future__ import annotations

from io import BytesIO
import zipfile
import xml.etree.ElementTree as ET

from engines.redact.pipelines.ooxml import (
    OoxmlPackage,
    OoxmlPipelineResult,
    OoxmlUnsupportedError,
    apply_redactions_to_ooxml,
    collect_container_text_segments,
    collect_leaf_text_segments,
    find_part_names,
    has_file_entry,
    parse_xml_part,
    qname,
    require_part,
    zip_names,
)
from engines.redact.types import RedactionSpan, TextSegment

DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"

DOCUMENT_PART = "word/document.xml"
PARAGRAPH_TAG = qname(W_NS, "p")
TEXT_TAG = qname(W_NS, "t")
TEXT_SEPARATOR_TAGS = {qname(W_NS, "br"), qname(W_NS, "cr"), qname(W_NS, "tab")}

REVISION_TAGS = {
    "ins",
    "del",
    "moveFrom",
    "moveTo",
    "moveFromRangeStart",
    "moveFromRangeEnd",
    "moveToRangeStart",
    "moveToRangeEnd",
    "delText",
    "trackRevisions",
}
UNSAFE_TAGS = {"altChunk", "object", "oleObject"}


def extract_docx_package(input_bytes: bytes) -> OoxmlPackage:
    names = zip_names(input_bytes)
    require_part(names, DOCUMENT_PART)
    _preflight_names(names)

    xml_roots: dict[str, ET.Element] = {}
    segments = []
    with zipfile.ZipFile(BytesIO(input_bytes)) as archive:
        for part_name in _docx_paragraph_part_names(names):
            root = parse_xml_part(archive, part_name)
            _preflight_xml(root, part_name)
            xml_roots[part_name] = root
            segments.extend(
                collect_container_text_segments(
                    root=root,
                    part_name=part_name,
                    container_tag=PARAGRAPH_TAG,
                    text_tag=TEXT_TAG,
                    separator_tags=TEXT_SEPARATOR_TAGS,
                )
            )

        for part_name in _docx_property_part_names(names):
            root = parse_xml_part(archive, part_name)
            xml_roots[part_name] = root
            segments.extend(collect_leaf_text_segments(root=root, part_name=part_name))

    return OoxmlPackage(
        input_bytes=input_bytes,
        xml_roots=xml_roots,
        segments=tuple(segments),
        mime_type=DOCX_MIME_TYPE,
        page_count=None,
        extracted_chars=sum(len(segment.text_segment.text) for segment in segments),
    )


def extract_docx_text_segments(input_bytes: bytes) -> tuple[OoxmlPackage, list[TextSegment]]:
    package = extract_docx_package(input_bytes)
    return package, [segment.text_segment for segment in package.segments]


def run_docx_pipeline(package: OoxmlPackage, spans: list[RedactionSpan]) -> OoxmlPipelineResult:
    return apply_redactions_to_ooxml(package, spans)


def _docx_paragraph_part_names(names: set[str]) -> list[str]:
    return find_part_names(
        names,
        lambda name: name == DOCUMENT_PART
        or (
            has_file_entry(name)
            and name.endswith(".xml")
            and (
                name.startswith("word/header")
                or name.startswith("word/footer")
                or name in {"word/footnotes.xml", "word/endnotes.xml"}
            )
        ),
    )


def _docx_property_part_names(names: set[str]) -> list[str]:
    return find_part_names(
        names,
        lambda name: has_file_entry(name)
        and name.endswith(".xml")
        and (name.startswith("docProps/") or name.startswith("customXml/")),
    )


def _preflight_names(names: set[str]) -> None:
    risky_paths = [
        name
        for name in names
        if has_file_entry(name)
        and (
            name.startswith("word/comments")
            or name.startswith("word/embeddings/")
            or name.startswith("word/activeX/")
            or name.startswith("word/charts/")
            or name.startswith("word/diagrams/")
            or name == "word/vbaProject.bin"
        )
    ]
    if risky_paths:
        raise OoxmlUnsupportedError(f"DOCX contains unsupported high-risk part(s): {sorted(risky_paths)}")


def _preflight_xml(root: ET.Element, part_name: str) -> None:
    for element in root.iter():
        local_name = _local_name(element.tag)
        if local_name in REVISION_TAGS:
            raise OoxmlUnsupportedError(f"DOCX contains revision markup in {part_name}: {local_name}")
        if local_name in UNSAFE_TAGS:
            raise OoxmlUnsupportedError(f"DOCX contains unsupported XML structure in {part_name}: {local_name}")


def _local_name(tag: str) -> str:
    if tag.startswith("{"):
        return tag.rsplit("}", 1)[1]
    return tag
