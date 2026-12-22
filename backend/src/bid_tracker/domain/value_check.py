"""Tell large values that are probably typing errors from large values that are not."""

from decimal import Decimal

from bid_tracker.domain.money import grouped, pesos
from bid_tracker.domain.text import normalize

# The law sets the menor cuantía limit by the entity's budget: 1,000 minimum wages at most,
# about 1,750 million pesos in 2026. Mínima cuantía is a tenth of it.
USUAL_LIMIT = 1_750_000_000
# A few exceptions may go over the limit, so only much larger values call for a check.
FAR_OVER = 10
# Plans may be written with the limit of the following year, which rises with the minimum wage.
YEARLY_RISE = Decimal("1.2")


def value_warning(
    value: Decimal | int | None, modality: str, own_limit: int | None, awarded: int, since: int | None
) -> str | None:
    """Say why a value looks like a typing error, or return None.

    A large value is not enough: it must be far over what its modality allows
    and over everything the entity has awarded in the years we know.
    """
    kind, limit = _limit(modality, own_limit)
    if not value or not limit or not awarded or value <= max(limit * FAR_OVER, awarded):
        return None
    whose = "su límite" if own_limit else "el límite usual"
    return (
        f"La entidad publicó {pesos(value)}. Es {grouped(Decimal(value) / awarded)} veces todo lo que ha adjudicado "
        f"en procesos competitivos desde {since} ({pesos(awarded)}) y más de diez veces {whose} de {kind} cuantía "
        f"({pesos(limit)}). Confirma el valor en los documentos."
    )


def plan_contradiction(value: int | None, modality: str, own_limit: int | None) -> str | None:
    """Mínima cuantía has no exceptions, so a planned purchase well over its limit contradicts itself."""
    limit = (own_limit or USUAL_LIMIT) // 10
    if not value or "minima cuantia" not in normalize(modality) or value <= limit * YEARLY_RISE:
        return None
    return (
        f"El plan la anuncia como mínima cuantía por {pesos(value)}, pero esa modalidad llega hasta {pesos(limit)}. "
        "El valor o la modalidad no son correctos."
    )


def plan_notice(value: int | None, modality: str, own_limit: int | None) -> str | None:
    """Point out a planned purchase over its limit that may still be right."""
    kind, limit = _limit(modality, own_limit)
    if not value or not limit or value <= limit:
        return None
    return (
        f"Supera el límite de {kind} cuantía ({pesos(limit)}). El valor o la modalidad pueden cambiar "
        "cuando se publique el proceso."
    )


def _limit(modality: str, own_limit: int | None) -> tuple[str, int | None]:
    name, menor = normalize(modality), own_limit or USUAL_LIMIT
    if "minima cuantia" in name:
        return "mínima", menor // 10
    return "menor", menor if "menor cuantia" in name else None
