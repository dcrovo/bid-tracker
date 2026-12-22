from datetime import date
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

import pytest
from docx import Document
from openpyxl import Workbook
from pypdf import PdfWriter

from bid_tracker.documents import reader
from bid_tracker.documents.catalog import FileKind, PublishedFile, organize
from bid_tracker.documents.passages import Passage, Topic, find_passages
from bid_tracker.documents.reader import ReadDocument, UnreadableFile, read
from bid_tracker.secop.files import published_files


def published(name, size=1, day=1, id="1"):
    return PublishedFile(id, name, size, date(2026, 12, day), "https://secop.test")


def saved(document):
    buffer = BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def word(text):
    document = Document()
    document.add_paragraph(text)
    document.add_table(1, 2).rows[0].cells[1].text = "Liquidez"
    return saved(document)


def zipped(**files):
    buffer = BytesIO()
    with ZipFile(buffer, "w", ZIP_DEFLATED) as archive:
        for name, content in files.items():
            archive.writestr(name.replace("__", "/").replace("_dot_", "."), content)
    return buffer.getvalue()


@pytest.mark.parametrize(
    ("name", "kind"),
    [
        ("4. Documento Base o Pliegos Tipo Obra publica APSAB VF.pdf", FileKind.TERMS),
        ("Adenda No. 2 al pliego.pdf", FileKind.ADDENDUM),
        ("M1_Experiencia_TMenCV3.xlsx", FileKind.EXPERIENCE),
        ("M4_IndFin_TMenCV3.pdf", FileKind.FINANCIAL),
        ("3. ESTUDIOS PREVIOS VITERBO.pdf", FileKind.STUDIES),
        ("PRESUPUESTO OFICIAL.xlsx", FileKind.BUDGET),
        ("CDR 21256.pdf", FileKind.OTHER),
    ],
)
def test_recognizes_the_files_that_matter(name, kind):
    assert published(name).kind is kind


def test_drops_repeated_uploads_and_sorts_by_importance():
    files = [published("CDR.pdf"), published("Pliego.pdf", day=1), published("Pliego.pdf", day=5, id="new")]
    assert [(file.name, file.id) for file in organize(files)] == [("Pliego.pdf", "new"), ("CDR.pdf", "1")]


def test_maps_the_public_file_index():
    row = {
        "id_documento": "9",
        "nombre_archivo": "Pliego.pdf",
        "tamanno_archivo": "120",
        "fecha_carga": "2026-12-01T00:00:00.000",
        "url_descarga_documento": {"url": "https://secop.test"},
    }
    assert published_files("CO1.BDOS.1", lambda url: [row]) == [published("Pliego.pdf", size=120, id="9")]


def test_reads_word_tables_and_excel_sheets():
    [document] = read("a.docx", word("Capacidad financiera"))
    assert "Capacidad financiera" in document.pages[0] and "Liquidez" in document.pages[0]

    workbook = Workbook()
    workbook.active.append(["Endeudamiento", 0.7])
    [sheet] = read("a.XLSX", saved(workbook))[0].pages
    assert "Endeudamiento | 0.7" in sheet


def test_a_pdf_without_text_is_reported_as_a_scan():
    writer = PdfWriter()
    writer.add_blank_page(100, 100)
    buffer = BytesIO()
    writer.write(buffer)
    [document] = read("scan.pdf", buffer.getvalue())
    assert (len(document.pages), document.has_text) == (1, False)


def test_reads_supported_files_inside_a_zip():
    content = zipped(anexos__a_dot_docx=word("Uno"), plano_dot_dwg=b"x")
    assert [document.name for document in read("anexos.zip", content)] == ["anexos/a.docx"]


@pytest.mark.parametrize("name", ["a.pdf", "a.docx", "a.xlsx", "a.zip", "a.rar"])
def test_rejects_damaged_and_unsupported_files(name):
    with pytest.raises(UnreadableFile):
        read(name, b"not a real file")


def test_rejects_archives_that_unpack_too_large(monkeypatch):
    monkeypatch.setattr(reader, "MAX_UNPACKED_BYTES", 100)
    with pytest.raises(UnreadableFile):
        read("a.zip", zipped(a_dot_docx=b"0" * 1000))


def test_skips_the_table_of_contents():
    contents = "\n".join(f"3.{n} EXPERIENCIA EXIGIDA ........ {n}" for n in range(8))
    assert find_passages([ReadDocument("pliego.pdf", 1, (contents, "Experiencia exigida. Experiencia general."))]) == [
        Passage("pliego.pdf", 2, (Topic.EXPERIENCE,))
    ]
