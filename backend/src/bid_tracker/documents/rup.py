"""Fill in a company profile from its RUP, the certificate a chamber of commerce issues in a fixed layout."""

import re
from collections.abc import Sequence
from decimal import Decimal

from bid_tracker import texts
from bid_tracker.documents.reader import UnreadableFile
from bid_tracker.domain.compliance import CompanyProfile, PastContract, Statements

# Every sheet repeats this header, sometimes in the middle of a contract.
SHEET_HEADER = re.compile(r"CAMARA DE COMERCIO DE (?:(?!CAMARA DE COMERCIO).){1,250}?PÁGINA: \d+ DE \d+(?: \*)*")
CLOSING_DATE = re.compile(r"FECHA DE CORTE DE LA INFORMACIÓN FINANCIERA: \d\d/\d\d/(\d{4})")
STATEMENT_LABELS = {
    "current_assets": "ACTIVO CORRIENTE",
    "total_assets": "ACTIVO TOTAL",
    "current_liabilities": "PASIVO CORRIENTE",
    "total_liabilities": "PASIVO TOTAL",
    "operating_profit": "UTILIDAD/PERDIDA OPERACIONAL",
    "interest_expense": "GASTOS DE INTERESES",
}
CONTRACT_START = "NUMERO CONSECUTIVO DEL REPORTE DEL CONTRATO EJECUTADO: "
CONTRACT = re.compile(
    r"(?P<number>\d+) .*?NOMBRE DEL CONTRATANTE: (?P<client>.+?) "
    r"VALOR DEL CONTRATO EJECUTADO EXPRESADO EN SMMLV: (?P<value>[\d.,]+)"
)
SHARE = re.compile(r"CONSORCIOS Y UNIONES TEMPORALES: ([\d.,]+) ?%")
CLASS_ROW = re.compile(r"\| (\d\d) \| (\d\d) \| (\d\d) \| \d\d (?=\|)")


def profile_from_rup(pages: Sequence[str]) -> CompanyProfile:
    """Raise UnreadableFile rather than return figures that are incomplete."""
    text = SHEET_HEADER.sub("", " ".join(" ".join(pages).split()))
    text = " ".join(text.split())
    _, *reports = text.split(CONTRACT_START)
    return CompanyProfile(statements=_statements(text), contracts=tuple(_contract(report) for report in reports))


def _statements(text: str) -> Statements:
    figures = {name: _find(rf"{label}: ?(\(?-?\$ ?-?[\d.,]+)", text) for name, label in STATEMENT_LABELS.items()}
    return Statements(year=int(_find(CLOSING_DATE, text)), **{name: _pesos(value) for name, value in figures.items()})


def _contract(report: str) -> PastContract:
    found = CONTRACT.match(report)
    if not found:
        raise UnreadableFile(texts.RUP_UNREADABLE)
    share = SHARE.search(report)
    return PastContract(
        name=texts.RUP_CONTRACT.format(number=found["number"], client=found["client"]),
        client=found["client"],
        value_smmlv=_number(found["value"]),
        share=_number(share[1]) if share else Decimal(100),
        unspsc_codes=tuple("".join(row) for row in CLASS_ROW.findall(report)),
    )


def _find(pattern: str | re.Pattern[str], text: str) -> str:
    found = re.search(pattern, text)
    if not found:
        raise UnreadableFile(texts.RUP_UNREADABLE)
    return found[1]


def _pesos(value: str) -> Decimal:
    """Losses may come with a minus sign or in brackets."""
    amount = _number(re.sub(r"[^\d.,]", "", value))
    return -amount if "-" in value or "(" in value else amount


def _number(value: str) -> Decimal:
    return Decimal(value.replace(".", "").replace(",", "."))
