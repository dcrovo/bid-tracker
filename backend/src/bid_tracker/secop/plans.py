"""Read what entities plan to buy, from the yearly purchase plans they publish in SECOP II.

The datasets also hold names, phones and emails of public servants. They are not requested.
"""

import re
from collections.abc import Iterator
from dataclasses import dataclass
from decimal import Decimal

from bid_tracker.domain.text import normalize
from bid_tracker.secop.client import FetchJson, Row, all_rows, fetch_json

PLANS_URL = "https://www.datos.gov.co/resource/b6m4-qgqv.json"
PURCHASES_URL = "https://www.datos.gov.co/resource/9sue-ezhx.json"
NOT_COMPETITIVE = (
    "CONTRATACION DIRECTA",
    "CONTRATACION DIRECTA (CON OFERTAS)",
    "CONTRATACION REGIMEN ESPECIAL",
    "SOLICITUD DE INFORMACION A LOS PROVEEDORES",
    "No Definido",
)
MONTHS = (
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
)
# Some entities type anything as their limit. The law allows up to 1,000 minimum wages.
PLAUSIBLE_LIMITS = range(10_000_000, 2_000_000_000)
CONSTRUCTION_SEGMENT = "72"
UNSPSC_CODE = re.compile(r"\d{8}")


@dataclass(frozen=True, slots=True)
class Plan:
    """The heading of one entity's plan for one year."""

    entity_code: str
    year: int
    department: str
    menor_cuantia_limit: int | None


@dataclass(frozen=True, slots=True)
class PlannedPurchase:
    id: str
    year: int
    month: int | None  # when offers are expected
    entity_code: str
    entity: str
    description: str
    modality: str
    contract_type: str
    value: int | None
    department: str = "No Definido"
    value_warning: str | None = None


def plans(year: int, fetch: FetchJson = fetch_json) -> Iterator[Plan]:
    rows = all_rows(
        PLANS_URL,
        fetch,
        select="codigo_entidad, departamento_paa, presupuesto_menor_cuantia",
        where=f"anno = {year}",
        order=":id",
    )
    for row in rows:
        limit = int(Decimal(row.get("presupuesto_menor_cuantia", 0)))
        department = row.get("departamento_paa", "No Definido")
        yield Plan(row["codigo_entidad"], year, department, limit if limit in PLAUSIBLE_LIMITS else None)


def planned_purchases(year: int, fetch: FetchJson = fetch_json) -> list[PlannedPurchase]:
    """The competitive purchases of a year. SECOP repeats some; the newest copy wins."""
    excluded = ", ".join(f"'{modality}'" for modality in NOT_COMPETITIVE)
    rows = all_rows(
        PURCHASES_URL,
        fetch,
        select="id, fecha_version, fecha_esperada_de_recepcion, codigo_entidad, nombre_entidad, descripcion, "
        "modalidad, categorias_unspsc, valor_total_esperado",
        where=f"annio = {year} and modalidad not in ({excluded})",
        order=":id",
    )
    newest: dict[str, Row] = {}
    for row in rows:
        if row["id"] not in newest or row["fecha_version"] > newest[row["id"]]["fecha_version"]:
            newest[row["id"]] = row
    return [_to_purchase(row, year) for row in newest.values()]


def _to_purchase(row: Row, year: int) -> PlannedPurchase:
    month = normalize(row.get("fecha_esperada_de_recepcion", ""))
    return PlannedPurchase(
        id=row["id"],
        year=year,
        month=MONTHS.index(month) + 1 if month in MONTHS else None,
        entity_code=row["codigo_entidad"],
        entity=row["nombre_entidad"].strip(),
        description=row.get("descripcion", "").strip(),
        modality=row["modalidad"],
        contract_type=_contract_type(row),
        value=round(Decimal(row.get("valor_total_esperado", 0))) or None,
    )


def _contract_type(row: Row) -> str:
    """Plans do not say the type. Deduce the ones the modality or the UNSPSC codes make clear."""
    if normalize(row["modalidad"]).startswith("concurso de meritos"):
        return "Interventoría" if "interventoria" in normalize(row.get("descripcion", "")) else "Consultoría"
    codes = UNSPSC_CODE.findall(row.get("categorias_unspsc", ""))
    return "Obra" if any(code.startswith(CONSTRUCTION_SEGMENT) for code in codes) else "No Definido"
