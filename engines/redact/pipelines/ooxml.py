"""Shared OOXML ZIP/XML helpers for Redact DOCX and PPTX pipelines."""

from __future__ import annotations

from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from io import BytesIO
import zipfile
import xml.etree.ElementTree as ET

from engines.redact.masking import choose_mask_category, mask_token, merge_spans
from engines.redact.types import MergedRedactionSpan, RedactionSpan, TextSegment
from engines.redact.verify import RedactionVerificationError, assert_no_original_values

XML_NS = "http://www.w3.org/XML/1998/namespace"

NAMESPACES = {
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "cp": "http://schemas.openxmlformats.org/package/2006/metadata/core-properties",
    "dc": "http://purl.org/dc/elements/1.1/",
    "dcterms": "http://purl.org/dc/terms/",
    "ep": "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties",
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "vt": "http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes",
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "xsi": "http://www.w3.org/2001/XMLSchema-instance",
}

for prefix, uri in NAMESPACES.items():
    ET.register_namespace(prefix, uri)


class OoxmlUnsupportedError(ValueError):
    """Raised when an OOXML package cannot be safely parsed or rewritten."""


@dataclass(frozen=True)
class XmlTextNode:
    element: ET.Element
    start: int
    end: int


@dataclass(frozen=True)
class OoxmlTextSegment:
    text_segment: TextSegment
    text_nodes: tuple[XmlTextNode, ...]
    part_name: str


@dataclass(frozen=True)
class OoxmlPackage:
    input_bytes: bytes
    xml_roots: dict[str, ET.Element]
    segments: tuple[OoxmlTextSegment, ...]
    mime_type: str
    page_count: int | None
    extracted_chars: int


@dataclass(frozen=True)
class OoxmlPipelineResult:
    output_bytes: bytes
    output_metadata: dict[str, int | str | None]
    detected_categories: list[str]
    redaction_count: int
    merged_spans: list[MergedRedactionSpan]


def qname(namespace: str, local_name: str) -> str:
    return f"{{{namespace}}}{local_name}"


def read_zip(input_bytes: bytes) -> tuple[zipfile.ZipInfo, ...]:
    try:
        with zipfile.ZipFile(BytesIO(input_bytes)) as archive:
            archive.testzip()
            return tuple(archive.infolist())
    except zipfile.BadZipFile as exc:
        raise OoxmlUnsupportedError("OOXML input is not a valid ZIP package.") from exc


def zip_names(input_bytes: bytes) -> set[str]:
    return {info.filename for info in read_zip(input_bytes)}


def parse_xml_part(archive: zipfile.ZipFile, part_name: str) -> ET.Element:
    try:
        return ET.fromstring(archive.read(part_name))
    except KeyError as exc:
        raise OoxmlUnsupportedError(f"OOXML package is missing required part: {part_name}") from exc
    except ET.ParseError as exc:
        raise OoxmlUnsupportedError(f"OOXML XML part cannot be parsed safely: {part_name}") from exc


def collect_container_text_segments(
    *,
    root: ET.Element,
    part_name: str,
    container_tag: str,
    text_tag: str,
    separator_tags: set[str] | None = None,
) -> list[OoxmlTextSegment]:
    segments: list[OoxmlTextSegment] = []
    for container_index, container in enumerate(root.iter(container_tag)):
        text_node_groups = _collect_text_node_groups(container, text_tag, separator_tags or set())
        for group_index, text_nodes in enumerate(text_node_groups):
            segment = _segment_from_text_nodes(part_name, f"p{container_index}_{group_index}", text_nodes)
            if segment is not None:
                segments.append(segment)
    return segments


def collect_leaf_text_segments(*, root: ET.Element, part_name: str) -> list[OoxmlTextSegment]:
    segments: list[OoxmlTextSegment] = []
    for element_index, element in enumerate(root.iter()):
        if not element.text or not element.text.strip():
            continue
        segment = _segment_from_text_nodes(part_name, f"text{element_index}", [element])
        if segment is not None:
            segments.append(segment)
    return segments


def apply_redactions_to_ooxml(package: OoxmlPackage, spans: Sequence[RedactionSpan]) -> OoxmlPipelineResult:
    segments_by_id = {segment.text_segment.segment_id: segment for segment in package.segments}
    span_segment_ids = {span.segment_id for span in spans}
    unknown_segment_ids = span_segment_ids - set(segments_by_id)
    if unknown_segment_ids:
        raise RuntimeError(f"Redaction spans reference unknown OOXML segments: {sorted(unknown_segment_ids)}")

    merged_spans: list[MergedRedactionSpan] = []
    for segment in package.segments:
        segment_spans = [span for span in spans if span.segment_id == segment.text_segment.segment_id]
        merged_for_segment = merge_spans(segment_spans)
        _apply_merged_spans_to_segment(segment, merged_for_segment)
        merged_spans.extend(merged_for_segment)

    output_bytes = write_zip_with_modified_xml(package.input_bytes, package.xml_roots)
    assert_no_original_values_in_package(output_bytes, merged_spans)

    return OoxmlPipelineResult(
        output_bytes=output_bytes,
        output_metadata={
            "mime_type": package.mime_type,
            "page_count": package.page_count,
            "extracted_chars": package.extracted_chars,
        },
        detected_categories=sorted({category for span in merged_spans for category in span.categories}),
        redaction_count=len(merged_spans),
        merged_spans=merged_spans,
    )


def write_zip_with_modified_xml(input_bytes: bytes, xml_roots: dict[str, ET.Element]) -> bytes:
    output = BytesIO()
    with zipfile.ZipFile(BytesIO(input_bytes)) as source, zipfile.ZipFile(
        output,
        "w",
        compression=zipfile.ZIP_DEFLATED,
    ) as target:
        for info in source.infolist():
            data = source.read(info.filename)
            if info.filename in xml_roots:
                data = serialize_xml(xml_roots[info.filename])
            target.writestr(_copy_zip_info(info), data)
    return output.getvalue()


def serialize_xml(root: ET.Element) -> bytes:
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


def assert_no_original_values_in_package(
    output_bytes: bytes,
    spans: Iterable[RedactionSpan | MergedRedactionSpan],
) -> None:
    span_list = list(spans)
    values = _span_values(span_list)
    if not values:
        return

    try:
        with zipfile.ZipFile(BytesIO(output_bytes)) as archive:
            for name in archive.namelist():
                if name.endswith("/"):
                    continue
                data = archive.read(name)
                _assert_no_exact_bytes(data, values, name)
                if name.endswith((".xml", ".rels")):
                    decoded = data.decode("utf-8", errors="replace")
                    xml_text = _xml_itertext(data)
                    assert_no_original_values(f"{decoded}\n{xml_text}", span_list)
    except zipfile.BadZipFile as exc:
        raise RedactionVerificationError("Redacted OOXML output is not a valid ZIP package.") from exc


def find_part_names(names: Iterable[str], predicate: Callable[[str], bool]) -> list[str]:
    return sorted(name for name in names if predicate(name))


def require_part(names: set[str], part_name: str) -> None:
    if part_name not in names:
        raise OoxmlUnsupportedError(f"OOXML package is missing required part: {part_name}")


def has_file_entry(name: str) -> bool:
    return not name.endswith("/")


def _segment_from_text_nodes(
    part_name: str,
    local_id: str,
    text_nodes: Sequence[ET.Element],
) -> OoxmlTextSegment | None:
    nodes: list[XmlTextNode] = []
    chunks: list[str] = []
    cursor = 0
    for node in text_nodes:
        value = node.text or ""
        if not value:
            continue
        next_cursor = cursor + len(value)
        nodes.append(XmlTextNode(element=node, start=cursor, end=next_cursor))
        chunks.append(value)
        cursor = next_cursor

    text = "".join(chunks)
    if not text:
        return None

    return OoxmlTextSegment(
        text_segment=TextSegment(segment_id=f"{part_name}#{local_id}", text=text),
        text_nodes=tuple(nodes),
        part_name=part_name,
    )


def _collect_text_node_groups(
    container: ET.Element,
    text_tag: str,
    separator_tags: set[str],
) -> list[list[ET.Element]]:
    groups: list[list[ET.Element]] = []
    current: list[ET.Element] = []

    def flush() -> None:
        nonlocal current
        if current:
            groups.append(current)
            current = []

    def walk(element: ET.Element) -> None:
        if element.tag in separator_tags:
            flush()
            return
        if element.tag == text_tag and element.text:
            current.append(element)
        for child in list(element):
            walk(child)

    walk(container)
    flush()
    return groups


def _apply_merged_spans_to_segment(
    segment: OoxmlTextSegment,
    spans: Sequence[MergedRedactionSpan],
) -> None:
    for span in sorted(spans, key=lambda item: item.start, reverse=True):
        if span.start < 0 or span.end > len(segment.text_segment.text):
            raise RuntimeError(f"Redaction span is outside OOXML segment bounds: {span.segment_id}")
        start_node = _node_for_start(segment, span.start)
        end_node = _node_for_end(segment, span.end)
        token = mask_token(choose_mask_category(span.categories))
        if start_node is end_node:
            current = start_node.element.text or ""
            start = span.start - start_node.start
            end = span.end - start_node.start
            start_node.element.text = current[:start] + token + current[end:]
            _preserve_xml_space(start_node.element)
            continue

        start_text = start_node.element.text or ""
        end_text = end_node.element.text or ""
        start_node.element.text = start_text[: span.start - start_node.start] + token
        end_node.element.text = end_text[span.end - end_node.start :]
        for node in _nodes_between(segment, start_node, end_node):
            node.element.text = ""
        _preserve_xml_space(start_node.element)
        _preserve_xml_space(end_node.element)


def _node_for_start(segment: OoxmlTextSegment, offset: int) -> XmlTextNode:
    for node in segment.text_nodes:
        if node.start <= offset < node.end:
            return node
    raise OoxmlUnsupportedError(f"Cannot map redaction start offset in OOXML segment: {segment.text_segment.segment_id}")


def _node_for_end(segment: OoxmlTextSegment, offset: int) -> XmlTextNode:
    for node in segment.text_nodes:
        if node.start < offset <= node.end:
            return node
    raise OoxmlUnsupportedError(f"Cannot map redaction end offset in OOXML segment: {segment.text_segment.segment_id}")


def _nodes_between(
    segment: OoxmlTextSegment,
    start_node: XmlTextNode,
    end_node: XmlTextNode,
) -> list[XmlTextNode]:
    started = False
    nodes: list[XmlTextNode] = []
    for node in segment.text_nodes:
        if node is start_node:
            started = True
            continue
        if node is end_node:
            return nodes
        if started:
            nodes.append(node)
    return nodes


def _preserve_xml_space(element: ET.Element) -> None:
    text = element.text or ""
    if text.startswith(" ") or text.endswith(" "):
        element.set(qname(XML_NS, "space"), "preserve")


def _copy_zip_info(info: zipfile.ZipInfo) -> zipfile.ZipInfo:
    copied = zipfile.ZipInfo(info.filename, info.date_time)
    copied.compress_type = info.compress_type
    copied.comment = info.comment
    copied.extra = info.extra
    copied.internal_attr = info.internal_attr
    copied.external_attr = info.external_attr
    copied.create_system = info.create_system
    return copied


def _assert_no_exact_bytes(data: bytes, values: Sequence[str], name: str) -> None:
    for value in values:
        if value.encode("utf-8") in data:
            raise RedactionVerificationError(
                f"Redacted OOXML output still contains original value bytes in {name}: {value}"
            )


def _xml_itertext(data: bytes) -> str:
    try:
        return "".join(ET.fromstring(data).itertext())
    except ET.ParseError:
        return ""


def _span_values(spans: Iterable[RedactionSpan | MergedRedactionSpan]) -> list[str]:
    values: list[str] = []
    for span in spans:
        candidates = span.values if isinstance(span, MergedRedactionSpan) else (span.value,)
        for value in candidates:
            if value and value not in values:
                values.append(value)
    return values
