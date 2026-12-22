"""Extract text, page by page, from the files people drop in."""

from collections.abc import Iterator
from dataclasses import dataclass
from io import BytesIO
from pathlib import PurePosixPath
from zipfile import BadZipFile, ZipFile

from docx import Document
from openpyxl import load_workbook
from pypdf import PdfReader
from pypdf.errors import PyPdfError

MAX_UNPACKED_BYTES = 300_000_000
MAX_ARCHIVE_FILES = 200


class UnreadableFile(Exception):
    """The file is damaged, protected or of an unsupported type. The message is for the user."""


@dataclass(frozen=True, slots=True)
class ReadDocument:
    name: str
    size: int
    pages: tuple[str, ...]  # sheets for Excel; Word has no fixed pages, so it is a single one

    @property
    def has_text(self) -> bool:
        """False for scans, which need text recognition first."""
        return any(self.pages)


def read(name: str, content: bytes) -> list[ReadDocument]:
    """Read one file, or every supported file inside a ZIP."""
    try:
        if _extension(name) == "zip":
            return [_read_one(inner_name, inner) for inner_name, inner in _unpack(content)]
        return [_read_one(name, content)]
    except (BadZipFile, PyPdfError, KeyError, ValueError, OSError) as error:
        raise UnreadableFile("El archivo está dañado o protegido con contraseña.") from error


def _read_one(name: str, content: bytes) -> ReadDocument:
    extract = EXTRACTORS.get(_extension(name))
    if extract is None:
        raise UnreadableFile("Por ahora leemos PDF, Word (.docx), Excel (.xlsx, .xlsm) y ZIP.")
    return ReadDocument(name, len(content), tuple(page.strip() for page in extract(content)))


def _extension(name: str) -> str:
    return PurePosixPath(name).suffix.lower().removeprefix(".")


def _pdf_pages(content: bytes) -> Iterator[str]:
    for page in PdfReader(BytesIO(content)).pages:
        yield page.extract_text()


def _word_text(content: bytes) -> Iterator[str]:
    _open_archive(content).close()
    blocks = []
    for block in Document(BytesIO(content)).iter_inner_content():
        if hasattr(block, "rows"):
            blocks += [" | ".join(cell.text for cell in row.cells) for row in block.rows]
        else:
            blocks.append(block.text)
    yield "\n".join(blocks)


def _excel_sheets(content: bytes) -> Iterator[str]:
    _open_archive(content).close()
    workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
    for sheet in workbook.worksheets:
        rows = ([str(value) for value in row if value is not None] for row in sheet.iter_rows(values_only=True))
        yield "\n".join([sheet.title, *(" | ".join(row) for row in rows if row)])
    workbook.close()


EXTRACTORS = {"pdf": _pdf_pages, "docx": _word_text, "xlsx": _excel_sheets, "xlsm": _excel_sheets}


def _open_archive(content: bytes) -> ZipFile:
    """Refuse archives that would unpack to an unreasonable size."""
    archive = ZipFile(BytesIO(content))
    if sum(item.file_size for item in archive.infolist()) > MAX_UNPACKED_BYTES:
        raise UnreadableFile("El archivo comprimido es demasiado grande.")
    return archive


def _unpack(content: bytes) -> Iterator[tuple[str, bytes]]:
    with _open_archive(content) as archive:
        items = [item for item in archive.infolist() if _extension(item.filename) in EXTRACTORS]
        if not items or len(items) > MAX_ARCHIVE_FILES:
            raise UnreadableFile("El ZIP no tiene archivos que podamos leer, o tiene demasiados.")
        for item in items:
            yield item.filename, archive.read(item)
