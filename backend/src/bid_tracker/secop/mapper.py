"""Translate SECOP II open-data rows into opportunities."""

import re
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from typing import Any

from bid_tracker.domain.models import Opportunity, Stage
from bid_tracker.domain.text import normalize

Row = dict[str, Any]

COLOMBIA = timezone(timedelta(hours=-5))
PHASE_SUFFIX = re.compile(r"\s*\((?:Presentaci[oó]n de|Manifestaci[oó]n de|Fase de) .*$", re.DOTALL)
CLOSED_STATUSES = {"cancelado", "seleccionado", "suspendido"}
UNPUBLISHED_STATUSES = {"borrador", "en aprobacion", "aprobado"}


def to_opportunities(rows: Iterable[Row], now: datetime) -> list[Opportunity]:
    """Keep the latest phase of each process and drop the ones no longer open."""
    latest: dict[str, Row] = {}
    for row in rows:
        process_id = row["id_del_portafolio"]
        if process_id not in latest or _published(row) > _published(latest[process_id]):
            latest[process_id] = row
    opportunities = (_to_opportunity(row) for row in latest.values() if _is_open(row))
    return [opportunity for opportunity in opportunities if opportunity.deadline > now]


def _to_opportunity(row: Row) -> Opportunity:
    url = row["urlproceso"]["url"]
    notice_id = url.partition("noticeUID=")[2].partition("&")[0]
    return Opportunity(
        id=row["id_del_portafolio"],
        notice_id=notice_id,
        reference=_without_phases(row["referencia_del_proceso"]),
        title=_without_phases(row["nombre_del_procedimiento"]),
        description=row["descripci_n_del_procedimiento"],
        entity=row["entidad"],
        entity_code=row["codigo_entidad"],
        entity_tax_id=row["nit_entidad"],
        department=row["departamento_entidad"],
        city=row["ciudad_entidad"],
        modality=row["modalidad_de_contratacion"],
        contract_type=row["tipo_de_contrato"],
        category_code=row["codigo_principal_de_categoria"].removeprefix("V1."),
        estimated_value=_positive_amount(row["precio_base"]),
        stage=_stage(row),
        status=row["estado_del_procedimiento"],
        published_at=_publication_time(row),
        deadline=datetime.fromisoformat(row["fecha_de_recepcion_de"]).replace(tzinfo=COLOMBIA),
        url=url if notice_id else None,  # without a notice, SECOP gives its sign-in page
    )


def _without_phases(text: str) -> str:
    """SECOP appends every phase to names, as in "LP-1 (Manifestación de interés) (Presentación de oferta)"."""
    return PHASE_SUFFIX.sub("", text).strip()


def _is_open(row: Row) -> bool:
    return normalize(row["estado_del_procedimiento"]) not in CLOSED_STATUSES and normalize(row["adjudicado"]) != "si"


def _published(row: Row) -> str:
    """ISO dates sort as text; rows without one are the oldest."""
    return row.get("fecha_de_ultima_publicaci", "")


def _publication_time(row: Row) -> datetime | None:
    """SECOP publishes this date in UTC, unlike deadlines, which are in Colombian time."""
    value = row.get("fecha_de_publicacion_del")
    return datetime.fromisoformat(value).replace(tzinfo=UTC) if value else None


def _positive_amount(value: str) -> Decimal | None:
    """SECOP publishes 0 when the entity gave no value."""
    try:
        amount = Decimal(value)
    except InvalidOperation:
        return None
    return amount if amount > 0 else None


def _stage(row: Row) -> Stage:
    phase, status = normalize(row.get("fase", "")), normalize(row["estado_del_procedimiento"])
    if "observaciones" in phase or "borrador" in phase:
        return Stage.DRAFT
    if "manifestacion de interes" in phase:
        return Stage.INTEREST if status == "publicado" else Stage.INTEREST_CLOSED
    if "oferta" in phase:
        return Stage.OFFERS
    return _stage_without_phase(row, status)


def _stage_without_phase(row: Row, status: str) -> Stage:
    """SECOP often omits the phase of recent processes, but dates the publication of each one."""
    if status in UNPUBLISHED_STATUSES:
        return Stage.UNPUBLISHED
    if row.get("fecha_de_publicacion_fase_3"):
        return Stage.OFFERS
    if row.get("fecha_de_publicacion_fase_2"):
        return Stage.DRAFT
    return Stage.UNKNOWN
