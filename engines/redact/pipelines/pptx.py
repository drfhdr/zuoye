"""PPTX redaction pipeline."""

from __future__ import annotations

from io import BytesIO
import re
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

PPTX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"

PRESENTATION_PART = "ppt/presentation.xml"
PARAGRAPH_TAG = qname(A_NS, "p")
TEXT_TAG = qname(A_NS, "t")
TEXT_SEPARATOR_TAGS = {qname(A_NS, "br")}
SLIDE_PART_PATTERN = re.compile(r"^ppt/slides/slide\d+\.xml$")

UNSAFE_TAGS = {"oleObj"}


def extract_pptx_package(input_bytes: bytes) -> OoxmlPackage:
    names = zip_names(input_bytes)
    require_part(names, PRESENTATION_PART)
    slide_count = len([name for name in names if SLIDE_PART_PATTERN.match(name)])
    if slide_count == 0:
        raise OoxmlUnsupportedError("PPTX package does not contain any slide XML parts.")
    _preflight_names(names)

    xml_roots: dict[str, ET.Element] = {}
    segments = []
    with zipfile.ZipFile(BytesIO(input_bytes)) as archive:
        for part_name in _pptx_paragraph_part_names(names):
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

        for part_name in _pptx_property_part_names(names):
            root = parse_xml_part(archive, part_name)
            xml_roots[part_name] = root
            segments.extend(collect_leaf_text_segments(root=root, part_name=part_name))

    return OoxmlPackage(
        input_bytes=input_bytes,
        xml_roots=xml_roots,
        segments=tuple(segments),
        mime_type=PPTX_MIME_TYPE,
        page_count=slide_count,
        extracted_chars=sum(len(segment.text_segment.text) for segment in segments),
    )


def extract_pptx_text_segments(input_bytes: bytes) -> tuple[OoxmlPackage, list[TextSegment]]:
    package = extract_pptx_package(input_bytes)
    return package, [segment.text_segment for segment in package.segments]


def run_pptx_pipeline(package: OoxmlPackage, spans: list[RedactionSpan]) -> OoxmlPipelineResult:
    return apply_redactions_to_ooxml(package, spans)


def _pptx_paragraph_part_names(names: set[str]) -> list[str]:
    return find_part_names(
        names,
        lambda name: has_file_entry(name)
        and name.endswith(".xml")
        and (
            name.startswith("ppt/slides/")
            or name.startswith("ppt/notesSlides/")
            or name.startswith("ppt/slideMasters/")
            or name.startswith("ppt/slideLayouts/")
            or name.startswith("ppt/notesMasters/")
        ),
    )


def _pptx_property_part_names(names: set[str]) -> list[str]:
    return find_part_names(
        names,
        lambda name: has_file_entry(name) and name.endswith(".xml") and name.startswith("docProps/"),
    )


def _preflight_names(names: set[str]) -> None:
    risky_paths = [
        name
        for name in names
        if has_file_entry(name)
        and (
            name.startswith("ppt/embeddings/")
            or name.startswith("ppt/charts/")
            or name.startswith("ppt/media/")
            or name.startswith("ppt/diagrams/")
            or name.startswith("ppt/activeX/")
            or name.startswith("ppt/comments/")
            or name == "ppt/commentAuthors.xml"
            or name == "ppt/vbaProject.bin"
        )
    ]
    if risky_paths:
        raise OoxmlUnsupportedError(f"PPTX contains unsupported high-risk part(s): {sorted(risky_paths)}")


def _preflight_xml(root: ET.Element, part_name: str) -> None:
    for element in root.iter():
        local_name = _local_name(element.tag)
        if local_name in UNSAFE_TAGS:
            raise OoxmlUnsupportedError(f"PPTX contains unsupported XML structure in {part_name}: {local_name}")


def _local_name(tag: str) -> str:
    if tag.startswith("{"):
        return tag.rsplit("}", 1)[1]
    return tag
