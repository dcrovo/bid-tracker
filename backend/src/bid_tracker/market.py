"""How much public money there is to compete for: what was awarded, and what is open now."""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum

from sqlalchemy import Engine, delete, func, insert, select

from bid_tracker.database import market_entities, market_totals
from bid_tracker.domain.models import Opportunity, Stage
from bid_tracker.domain.money import grouped, pesos
from bid_tracker.domain.text import normalize
from bid_tracker.secop.contracts import Entity, Total, TotalKey
from bid_tracker.store import Store


class Dimension(StrEnum):
    ENTITY = "entity"
    DEPARTMENT = "department"
    CONTRACT_TYPE = "contract-type"
    YEAR = "year"


KEY_COLUMNS = {
    Dimension.ENTITY: market_entities.c.code,
    Dimension.DEPARTMENT: market_entities.c.department,
    Dimension.CONTRACT_TYPE: market_totals.c.contract_type,
    Dimension.YEAR: market_totals.c.year,
}


# The law caps these modalities at about 1,750 and 175 million pesos in 2026. A few
# exceptions go over, so only values more than ten times larger call for a check.
UNUSUAL_VALUES = {"menor cuantia": 20_000_000_000, "minima cuantia": 2_000_000_000}

# Entities ask for quotes this way; no contract comes out of it.
INFORMATION_REQUEST = "solicitud de informacion"


@dataclass(slots=True)
class BidTotal:
    """Doubtful values are counted but not added."""

    value: int = 0
    bids: int = 0
    without_value: int = 0
    doubtful: int = 0

    def add(self, bid: Opportunity, is_doubtful: bool) -> None:
        self.bids += 1
        if bid.estimated_value is None:
            self.without_value += 1
        elif is_doubtful:
            self.doubtful += 1
        else:
            self.value += round(bid.estimated_value)


@dataclass(slots=True)
class MarketGroup:
    """Awarded and open money are never added: most open bids will become awards later."""

    key: str
    name: str
    department: str | None = None
    awarded_value: int = 0
    awarded_contracts: int = 0
    doubtful_contracts: int = 0
    open: BidTotal = field(default_factory=BidTotal)  # accepting offers or registrations of interest
    drafts: BidTotal = field(default_factory=BidTotal)
    others: BidTotal = field(default_factory=BidTotal)  # unpublished, closed to new companies, or unclear

    def add(self, bid: Opportunity, is_doubtful: bool) -> None:
        if bid.stage in {Stage.OFFERS, Stage.INTEREST}:
            self.open.add(bid, is_doubtful)
        elif bid.stage is Stage.DRAFT:
            self.drafts.add(bid, is_doubtful)
        else:
            self.others.add(bid, is_doubtful)


class Market:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine
        self._store = Store(engine)

    def replace(self, entities: Iterable[Entity], totals: Mapping[TotalKey, Total]) -> None:
        entity_rows = [
            {
                "code": entity.code,
                "name": entity.name,
                "tax_id": entity.tax_id,
                "department": entity.department,
                "city": entity.city,
            }
            for entity in entities
        ]
        total_rows = [
            {
                "entity_code": code,
                "year": year,
                "contract_type": contract_type,
                "value": round(total.value),
                "contracts": total.contracts,
                "doubtful_contracts": total.doubtful_contracts,
            }
            for (code, year, contract_type), total in totals.items()
        ]
        with self._engine.begin() as connection:
            connection.execute(delete(market_totals))
            connection.execute(delete(market_entities))
            connection.execute(insert(market_entities), entity_rows)
            connection.execute(insert(market_totals), total_rows)

    def bids(
        self,
        now: datetime,
        contract_types: Sequence[str] = (),
        department: str | None = None,
        entity_code: str | None = None,
    ) -> list[Opportunity]:
        """The bids behind the open totals, the largest first."""
        found = (
            bid
            for bid in self._store.open_bids(now)
            if (not contract_types or bid.contract_type in contract_types)
            and department in {None, bid.department}
            and entity_code in {None, bid.entity_code}
            and not normalize(bid.modality).startswith(INFORMATION_REQUEST)
        )
        return sorted(found, key=lambda bid: bid.estimated_value or 0, reverse=True)

    def value_warnings(self, bids: Iterable[Opportunity]) -> dict[str, str]:
        """Say why the value of a bid looks like a typing error, by bid.

        A large value is not enough: it must be far over what its modality allows
        and over everything the entity has awarded in the years we know.
        """
        unusual = [bid for bid in bids if _is_unusual(bid)]
        if not unusual:
            return {}
        query = (
            select(market_totals.c.entity_code, func.sum(market_totals.c.value))
            .where(market_totals.c.entity_code.in_({bid.entity_code for bid in unusual}))
            .group_by(market_totals.c.entity_code)
        )
        with self._engine.connect() as connection:
            awarded: dict[str, int] = {code: total for code, total in connection.execute(query)}
            since = connection.scalar(select(func.min(market_totals.c.year)))
        return {
            bid.id: (
                f"La entidad publicó {pesos(bid.estimated_value)}. Es {grouped(bid.estimated_value / total)} veces "
                f"todo lo que ha adjudicado en procesos competitivos desde {since} ({pesos(total)}) y más de diez "
                "veces el tope usual de esta modalidad. Confirma el valor en los documentos."
            )
            for bid in unusual
            if bid.estimated_value and (total := awarded.get(bid.entity_code, 0)) and bid.estimated_value > total
        }

    def groups(
        self,
        dimension: Dimension,
        now: datetime,
        contract_types: Sequence[str] = (),
        department: str | None = None,
        year: int | None = None,
    ) -> list[MarketGroup]:
        """Return every group with money, the largest award total first. Open bids have no year to group by."""
        groups = self._awarded(dimension, contract_types, department, year)
        if dimension is not Dimension.YEAR:
            bids = self.bids(now, contract_types, department)
            warnings = self.value_warnings(bids)
            for bid in bids:
                _group_of(groups, dimension, bid).add(bid, bid.id in warnings)
        return sorted(groups.values(), key=lambda group: (-group.awarded_value, -group.open.value, group.name))

    def _awarded(
        self, dimension: Dimension, contract_types: Sequence[str], department: str | None, year: int | None
    ) -> dict[str, MarketGroup]:
        key = KEY_COLUMNS[dimension]
        query = (
            select(
                key,
                func.max(market_entities.c.name),
                func.max(market_entities.c.department),
                func.sum(market_totals.c.value),
                func.sum(market_totals.c.contracts),
                func.sum(market_totals.c.doubtful_contracts),
            )
            .join(market_entities, market_entities.c.code == market_totals.c.entity_code)
            .group_by(key)
        )
        if contract_types:
            query = query.where(market_totals.c.contract_type.in_(contract_types))
        if department is not None:
            query = query.where(market_entities.c.department == department)
        if year is not None:
            query = query.where(market_totals.c.year == year)
        is_entity = dimension is Dimension.ENTITY
        with self._engine.connect() as connection:
            return {
                str(key): MarketGroup(
                    key=str(key),
                    name=name if is_entity else str(key),
                    department=place if is_entity else None,
                    awarded_value=int(value),
                    awarded_contracts=contracts,
                    doubtful_contracts=doubtful,
                )
                for key, name, place, value, contracts, doubtful in connection.execute(query)
            }


def _is_unusual(bid: Opportunity) -> bool:
    modality, value = normalize(bid.modality), bid.estimated_value or 0
    return any(name in modality and value > limit for name, limit in UNUSUAL_VALUES.items())


def _group_of(groups: dict[str, MarketGroup], dimension: Dimension, bid: Opportunity) -> MarketGroup:
    if dimension is Dimension.ENTITY:
        return groups.setdefault(bid.entity_code, MarketGroup(bid.entity_code, bid.entity, bid.department))
    key = bid.department if dimension is Dimension.DEPARTMENT else bid.contract_type
    return groups.setdefault(key, MarketGroup(key, key))
