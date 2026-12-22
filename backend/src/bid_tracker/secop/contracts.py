"""Total the contracts signed in SECOP II, by contracting entity, year and type.

Only processes open to competition count, because direct contracts are not money
a company can bid for. Entities type the values by hand and some are wrong by a
factor of a thousand or more, enough to double a whole region. So every large
contract is checked against the budget of its process, and the ones that do not
hold up are counted apart, without their value.
"""

from collections import defaultdict
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from decimal import Decimal
from itertools import batched

from bid_tracker.secop.client import PROCESSES_URL, FetchJson, all_rows, fetch_json

CONTRACTS_URL = "https://www.datos.gov.co/resource/jbjy-vk9h.json"
NOT_COMPETITIVE = (
    "Contratación directa",
    "Contratación Directa (con ofertas)",
    "Contratación régimen especial",
    "Enajenación de bienes con sobre cerrado",
    "Enajenación de bienes con subasta",
    "No Definido",
)
NOT_SIGNED = ("Borrador", "Cancelado", "En aprobación", "enviado Proveedor")

# Smaller contracts are taken as published: together they are a small part of the total.
CHECKED_FROM = 1_000_000_000
# The law lets additions raise a contract by half of its initial value.
MAX_BUDGET_RATIO = Decimal("1.5")
PROCESSES_PER_QUERY = 400

GROUP = "codigo_entidad, tipo_de_contrato"


@dataclass(frozen=True, slots=True)
class Entity:
    code: str
    name: str
    tax_id: str
    department: str
    city: str


@dataclass(slots=True)
class Total:
    value: Decimal = Decimal(0)
    contracts: int = 0
    doubtful_contracts: int = 0


# Entity code, year and contract type.
TotalKey = tuple[str, int, str]


def contract_entities(first_year: int, fetch: FetchJson = fetch_json) -> Iterator[Entity]:
    rows = all_rows(
        CONTRACTS_URL,
        fetch,
        select="codigo_entidad, max(nombre_entidad) as name, max(nit_entidad) as tax_id, "
        "max(departamento) as department, max(ciudad) as city",
        where=_competitive(f"fecha_de_firma >= '{first_year}-01-01T00:00:00'"),
        group="codigo_entidad",
        order="codigo_entidad",
    )
    for row in rows:
        yield Entity(row["codigo_entidad"], row["name"].strip(), row["tax_id"], row["department"], row["city"])


def contract_totals(year: int, fetch: FetchJson = fetch_json) -> dict[TotalKey, Total]:
    """Add up one year; SECOP cannot answer for several at once."""
    totals: dict[TotalKey, Total] = defaultdict(Total)
    where = _competitive(f"fecha_de_firma between '{year}-01-01T00:00:00' and '{year}-12-31T23:59:59.999'")
    small = all_rows(
        CONTRACTS_URL,
        fetch,
        select=f"{GROUP}, sum(valor_del_contrato) as value, count(*) as contracts",
        where=f"{where} and valor_del_contrato < {CHECKED_FROM}",
        group=GROUP,
        order=GROUP,
    )
    for row in small:
        total = totals[_key(row, year)]
        total.value += Decimal(row["value"])
        total.contracts += int(row["contracts"])

    large = list(
        all_rows(
            CONTRACTS_URL,
            fetch,
            select=f"{GROUP}, proceso_de_compra, valor_del_contrato",
            where=f"{where} and valor_del_contrato >= {CHECKED_FROM}",
            order=":id",
        )
    )
    budgets = _budgets({row["proceso_de_compra"] for row in large}, fetch)
    for row in large:
        total = totals[_key(row, year)]
        value = Decimal(row["valor_del_contrato"])
        if value <= budgets.get(row["proceso_de_compra"], Decimal(0)) * MAX_BUDGET_RATIO:
            total.value += value
            total.contracts += 1
        else:
            total.doubtful_contracts += 1
    return totals


def _budgets(process_ids: Iterable[str], fetch: FetchJson) -> dict[str, Decimal]:
    budgets = {}
    for batch in batched(sorted(process_ids), PROCESSES_PER_QUERY, strict=False):
        rows = all_rows(
            PROCESSES_URL,
            fetch,
            select="id_del_portafolio, max(precio_base) as budget",
            where=f"id_del_portafolio in ({_quoted(batch)})",
            group="id_del_portafolio",
        )
        budgets.update({row["id_del_portafolio"]: Decimal(row["budget"]) for row in rows})
    return budgets


def _competitive(period: str) -> str:
    return (
        f"{period} and modalidad_de_contratacion not in ({_quoted(NOT_COMPETITIVE)}) "
        f"and estado_contrato not in ({_quoted(NOT_SIGNED)})"
    )


def _key(row: dict[str, str], year: int) -> TotalKey:
    return row["codigo_entidad"], year, row["tipo_de_contrato"]


def _quoted(values: Iterable[str]) -> str:
    return ", ".join("'" + value.replace("'", "''") + "'" for value in values)
