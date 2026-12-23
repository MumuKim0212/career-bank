import io
import zipfile

import pypdfium2
import pytest

from app.extract import MAX_FILE, MAX_UNZIPPED, ExtractError, extract_text


def docx(text: str, dtd: str = "", encoding: str = "utf-8") -> bytes:
    ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(
            "_rels/.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            f'<Relationship Id="r1" Type="{rel}" Target="word/document.xml"/></Relationships>',
        )
        xml = f"{dtd}<w:document {ns}><w:body><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:body></w:document>"
        z.writestr("word/document.xml", xml.encode(encoding))
    return buf.getvalue()


def test_reads_text_and_docx():
    assert extract_text("a.TXT", "\ufeff 경력\r\n둘째 줄\0 ".encode()) == "경력\n둘째 줄"
    assert extract_text("a.docx", docx("주문 API 개선")) == "주문 API 개선"
    assert extract_text("a.docx", docx("주문 API 개선", encoding="utf-16")) == "주문 API 개선"


def test_refuses_a_docx_that_unfolds_into_a_huge_document():
    entity = '<!DOCTYPE d [<!ENTITY a "aaaa">]>'
    for data in docx("a" * MAX_UNZIPPED), docx("&a;", entity), docx("&a;", entity, "utf-16"):
        assert len(data) < 20_000
        with pytest.raises(ExtractError, match="너무 큽니다"):
            extract_text("a.docx", data)


def test_pdf_without_text_and_broken_or_unsupported_files():
    doc, buf = pypdfium2.PdfDocument.new(), io.BytesIO()
    doc.new_page(100, 100)
    doc.save(buf)
    for name, data, message in [
        ("scan.pdf", buf.getvalue(), "스캔한 이미지"),
        ("broken.pdf", b"not a pdf", "읽지 못했습니다"),
        ("broken.docx", b"not a zip", "읽지 못했습니다"),
        ("a.hwp", b"x", "만 지원합니다"),
        ("a.txt", b"", "선택하세요"),
        ("a.txt", b"x" * (MAX_FILE + 1), "5MB"),
    ]:
        with pytest.raises(ExtractError, match=message):
            extract_text(name, data)
