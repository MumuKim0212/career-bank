"""Text from an uploaded resume. Nothing is saved: the user reviews and fixes the text first."""

import io
import logging
import threading
import zipfile

import mammoth
import pypdfium2

from app.schemas import MAX_SOURCE

log = logging.getLogger(__name__)

MAX_FILE = 5 * 1024 * 1024
MAX_UNZIPPED = 10 * 1024 * 1024

_pdfium = threading.Lock()  # PDFium is not thread-safe


class ExtractError(Exception):
    """The message is shown to the user."""


def _pdf(data: bytes) -> str:
    with _pdfium, pypdfium2.PdfDocument(data) as doc:
        return "\n".join(page.get_textpage().get_text_bounded() for page in doc)


# mammoth holds the document in about 65 times the memory of its XML, so an upload of a few KB could fill the server's.
# Every entry counts, as any name can hold the document. Entities would unfold only later, while the XML is parsed.
def _docx(data: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        entries = z.infolist()
        too_big = sum(e.file_size for e in entries) > MAX_UNZIPPED
        if too_big or any(b"<!ENTITY" in z.read(e).replace(b"\0", b"") for e in entries):  # without NUL: UTF-16
            raise ExtractError("문서가 너무 큽니다. 필요한 내용을 복사해 붙여 넣어 주세요.")
    return mammoth.extract_raw_text(io.BytesIO(data)).value


def extract_text(name: str, data: bytes) -> str:
    if not data:
        raise ExtractError("파일을 선택하세요.")
    if len(data) > MAX_FILE:
        raise ExtractError("5MB 이하 파일만 올릴 수 있습니다.")
    ext = name.lower().rsplit(".", 1)[-1]
    try:
        if ext == "pdf":
            text = _pdf(data)
        elif ext == "docx":
            text = _docx(data)
        elif ext in ("txt", "md"):
            text = data.decode("utf-8-sig", errors="replace")
        else:
            raise ExtractError("PDF, DOCX, TXT 파일만 지원합니다.")
    except ExtractError:
        raise
    except Exception as e:  # corrupt or encrypted file
        log.exception("extract failed")
        raise ExtractError("파일을 읽지 못했습니다. 다른 파일로 시도해 주세요.") from e
    text = text.replace("\r\n", "\n").replace("\0", "").strip()  # Postgres text cannot hold NUL
    if not text:
        raise ExtractError("텍스트를 찾지 못했습니다. 스캔한 이미지 PDF는 지원하지 않습니다.")
    return text[:MAX_SOURCE]
