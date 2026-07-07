"""PDF pipeline helpers.

The PDF pipeline fails closed for files without an extractable text layer and rebuilds
output pages from extracted text instead of copying original page content streams.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from io import BytesIO
import textwrap

from pypdf import PdfReader, PdfWriter
from pypdf.errors import PdfReadError
from pypdf.generic import (
    ArrayObject,
    DecodedStreamObject,
    DictionaryObject,
    NameObject,
    NumberObject,
    TextStringObject,
)

from engines.redact.masking import apply_masks_to_text, merge_spans
from engines.redact.types import MergedRedactionSpan, RedactionSpan, TextSegment
from engines.redact.verify import assert_no_original_values

PDF_MIME_TYPE = "application/pdf"
PDF_PAGE_SEGMENT_PREFIX = "page:"
PDF_METADATA_SEGMENT_PREFIX = "metadata:"
PAGE_WIDTH = 612
PAGE_HEIGHT = 792
LEFT_MARGIN = 54
TOP_MARGIN = 738
FONT_SIZE = 9
LINE_HEIGHT = 12
WRAP_WIDTH = 96
MAX_BFCHAR_BLOCK_SIZE = 100


@dataclass(frozen=True)
class PdfExtractedContent:
    page_texts: tuple[str, ...]
    metadata: dict[str, str]

    @property
    def page_count(self) -> int:
        return len(self.page_texts)

    @property
    def combined_text(self) -> str:
        parts = [*self.page_texts, *self.metadata.values()]
        return "\n".join(part for part in parts if part)


@dataclass(frozen=True)
class PdfPipelineResult:
    output_bytes: bytes
    output_metadata: dict[str, int | str | None]
    detected_categories: list[str]
    redaction_count: int
    merged_spans: list[MergedRedactionSpan]


def extract_pdf_text_and_metadata(input_bytes: bytes) -> PdfExtractedContent:
    """Extract page text and readable document-info metadata from a PDF."""
    reader = _read_pdf(input_bytes)
    if reader.is_encrypted:
        try:
            decrypt_result = reader.decrypt("")
        except Exception as exc:  # pragma: no cover - pypdf raises several subclasses here.
            raise ValueError("Encrypted PDF files are not supported.") from exc
        if not decrypt_result:
            raise ValueError("Encrypted PDF files are not supported.")

    page_texts = tuple(_extract_page_texts(reader))
    if not page_texts or not any(page_text.strip() for page_text in page_texts):
        raise ValueError("PDF has no extractable text layer.")

    metadata = _extract_metadata(reader.metadata or {})
    return PdfExtractedContent(page_texts=page_texts, metadata=metadata)


def extract_pdf_segments(input_bytes: bytes) -> list[TextSegment]:
    extracted = extract_pdf_text_and_metadata(input_bytes)
    segments = [
        TextSegment(segment_id=_page_segment_id(index), text=page_text)
        for index, page_text in enumerate(extracted.page_texts)
    ]
    segments.extend(
        TextSegment(segment_id=_metadata_segment_id(key), text=value)
        for key, value in extracted.metadata.items()
    )
    return segments


def run_pdf_pipeline(input_bytes: bytes, spans: list[RedactionSpan]) -> PdfPipelineResult:
    extracted = extract_pdf_text_and_metadata(input_bytes)
    valid_segment_ids = set(_segment_ids_for(extracted))
    segment_spans = [span for span in spans if span.segment_id in valid_segment_ids]
    merged_spans = merge_spans(segment_spans)

    redacted_page_texts = tuple(
        _apply_segment_masks(_page_segment_id(index), page_text, merged_spans)
        for index, page_text in enumerate(extracted.page_texts)
    )
    redacted_metadata = {
        key: _apply_segment_masks(_metadata_segment_id(key), value, merged_spans)
        for key, value in extracted.metadata.items()
    }

    output_bytes = _build_reconstructed_pdf(redacted_page_texts, redacted_metadata)
    verified = extract_pdf_text_and_metadata(output_bytes)
    assert_no_original_values(verified.combined_text, merged_spans)

    return PdfPipelineResult(
        output_bytes=output_bytes,
        output_metadata={
            "mime_type": PDF_MIME_TYPE,
            "page_count": extracted.page_count,
            "extracted_chars": len(extracted.combined_text),
        },
        detected_categories=sorted({category for span in merged_spans for category in span.categories}),
        redaction_count=len(merged_spans),
        merged_spans=merged_spans,
    )


def _read_pdf(input_bytes: bytes) -> PdfReader:
    try:
        return PdfReader(BytesIO(input_bytes), strict=False)
    except (PdfReadError, ValueError, TypeError, OSError) as exc:
        raise ValueError("PDF file could not be parsed.") from exc


def _extract_page_texts(reader: PdfReader) -> Iterable[str]:
    for index, page in enumerate(reader.pages):
        try:
            yield page.extract_text() or ""
        except Exception as exc:  # pragma: no cover - pypdf can surface parser-specific exceptions.
            raise ValueError(f"PDF page {index + 1} text could not be extracted.") from exc


def _extract_metadata(metadata: Mapping[object, object]) -> dict[str, str]:
    extracted: dict[str, str] = {}
    for raw_key, raw_value in metadata.items():
        if raw_value is None:
            continue
        key = str(raw_key)
        if not key.startswith("/"):
            continue
        value = str(raw_value)
        if not value:
            continue
        extracted[key] = value
    return extracted


def _segment_ids_for(extracted: PdfExtractedContent) -> Iterable[str]:
    for index in range(extracted.page_count):
        yield _page_segment_id(index)
    for key in extracted.metadata:
        yield _metadata_segment_id(key)


def _page_segment_id(index: int) -> str:
    return f"{PDF_PAGE_SEGMENT_PREFIX}{index}"


def _metadata_segment_id(key: str) -> str:
    return f"{PDF_METADATA_SEGMENT_PREFIX}{key}"


def _apply_segment_masks(
    segment_id: str,
    text: str,
    spans: Sequence[MergedRedactionSpan],
) -> str:
    segment_spans = [span for span in spans if span.segment_id == segment_id]
    if not segment_spans:
        return text
    return apply_masks_to_text(text, segment_spans)


def _build_reconstructed_pdf(page_texts: Sequence[str], metadata: Mapping[str, str]) -> bytes:
    writer = PdfWriter()
    for page_text in page_texts:
        _add_text_page(writer, page_text)
    if metadata:
        writer.add_metadata(dict(metadata))
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def _add_text_page(writer: PdfWriter, text: str) -> None:
    page = writer.add_blank_page(width=PAGE_WIDTH, height=PAGE_HEIGHT)
    page_text = _sanitize_pdf_text(text)
    font_ref = _add_unicode_font(writer, page_text)
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_ref})}
    )

    operations = [
        "BT",
        f"/F1 {FONT_SIZE} Tf",
        f"{LINE_HEIGHT} TL",
        f"{LEFT_MARGIN} {TOP_MARGIN} Td",
    ]
    for line in _wrap_pdf_text(page_text):
        operations.append(f"<{_hex_encode_utf16be(line)}> Tj")
        operations.append("T*")
    operations.append("ET")

    stream = DecodedStreamObject()
    stream.set_data("\n".join(operations).encode("ascii"))
    page[NameObject("/Contents")] = writer._add_object(stream)


def _add_unicode_font(writer: PdfWriter, text: str):
    to_unicode = DecodedStreamObject()
    to_unicode.set_data(_build_to_unicode_cmap(text))
    to_unicode_ref = writer._add_object(to_unicode)

    font_descriptor = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/FontDescriptor"),
            NameObject("/FontName"): NameObject("/Helvetica"),
            NameObject("/Flags"): NumberObject(4),
            NameObject("/FontBBox"): ArrayObject(
                [NumberObject(-166), NumberObject(-225), NumberObject(1000), NumberObject(931)]
            ),
            NameObject("/ItalicAngle"): NumberObject(0),
            NameObject("/Ascent"): NumberObject(718),
            NameObject("/Descent"): NumberObject(-207),
            NameObject("/CapHeight"): NumberObject(718),
            NameObject("/StemV"): NumberObject(80),
        }
    )
    font_descriptor_ref = writer._add_object(font_descriptor)

    descendant_font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/CIDFontType2"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
            NameObject("/CIDSystemInfo"): DictionaryObject(
                {
                    NameObject("/Registry"): TextStringObject("Adobe"),
                    NameObject("/Ordering"): TextStringObject("Identity"),
                    NameObject("/Supplement"): NumberObject(0),
                }
            ),
            NameObject("/FontDescriptor"): font_descriptor_ref,
        }
    )
    descendant_font_ref = writer._add_object(descendant_font)

    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type0"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
            NameObject("/Encoding"): NameObject("/Identity-H"),
            NameObject("/DescendantFonts"): ArrayObject([descendant_font_ref]),
            NameObject("/ToUnicode"): to_unicode_ref,
        }
    )
    return writer._add_object(font)


def _build_to_unicode_cmap(text: str) -> bytes:
    chars = sorted({char for char in text if char != "\n"}, key=ord)
    lines = [
        "/CIDInit /ProcSet findresource begin",
        "12 dict begin",
        "begincmap",
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
        "/CMapName /ModeIOToUnicode def",
        "/CMapType 2 def",
        "1 begincodespacerange",
        "<0000> <FFFF>",
        "endcodespacerange",
    ]
    for offset in range(0, len(chars), MAX_BFCHAR_BLOCK_SIZE):
        block = chars[offset : offset + MAX_BFCHAR_BLOCK_SIZE]
        lines.append(f"{len(block)} beginbfchar")
        for char in block:
            code = ord(char)
            lines.append(f"<{code:04X}> <{_unicode_hex(char)}>")
        lines.append("endbfchar")
    lines.extend(
        [
            "endcmap",
            "CMapName currentdict /CMap defineresource pop",
            "end",
            "end",
        ]
    )
    return "\n".join(lines).encode("ascii")


def _wrap_pdf_text(text: str) -> list[str]:
    wrapped: list[str] = []
    for raw_line in text.splitlines() or [""]:
        line = raw_line.replace("\t", "    ")
        if not line:
            wrapped.append("")
            continue
        wrapped.extend(textwrap.wrap(line, width=WRAP_WIDTH, replace_whitespace=False))
    return wrapped or [""]


def _sanitize_pdf_text(text: str) -> str:
    return "".join(char if 0 <= ord(char) <= 0xFFFF else "\uFFFD" for char in text)


def _hex_encode_utf16be(text: str) -> str:
    return b"".join(ord(char).to_bytes(2, "big") for char in text).hex().upper()


def _unicode_hex(char: str) -> str:
    return char.encode("utf-16-be").hex().upper()
