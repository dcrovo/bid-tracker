"""How much public money there is to compete for: what was awarded, is open now, and is planned."""

from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from datetime import datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import ColumnElement, Engine, case, delete, func, insert, select

from bid_tracker.database import market_entities, market_totals, planned_purchases, purchase_plans
from bid_tracker.domain.models import Opportunity, Stage
from bid_tracker.domain.text import normalize
from bid_tracker.domain.value_check import plan_contradiction, plan_notice, value_warning
from bid_tracker.secop.contracts import Entity, Total, TotalKey
from bid_tracker.secop.plans import Plan, PlannedPurchase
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


PLANNED_KEY_COLUMNS = {
    Dimension.ENTITY: planned_purchases.c.entity_code,
    Dimension.DEPARTMENT: planned_purchases.c.department,
    Dimension.CONTRACT_TYPE: planned_purchases.c.contract_type,
    Dimension.YEAR: planned_purchases.c.year,
}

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
    """Awarded, open and planned money are never added: the same purchase moves from one to the next."""

    key: str
    name: str
    department: str | None = None
    awarded_value: int = 0
    awarded_contracts: int = 0
    doubtful_contracts: int = 0
    open: BidTotal = field(default_factory=BidTotal)  # accepting offers or registrations of interest
    drafts: BidTotal = field(default_factory=BidTotal)
    others: BidTotal = field(default_factory=BidTotal)  # unpublished, closed to new companies, or unclear
    planned: BidTotal = field(default_factory=BidTotal)

    def add(self, bid: Opportunity, is_doubtful: bool) -> None:
        if bid.stage in {Stage.OFFERS, Stage.INTEREST}:
            self.open.add(bid, is_doubtful)
        elif bid.stage is Stage.DRAFT:
            self.drafts.add(bid, is_doubtful)
        else:
            self.others.add(bid, is_doubtful)


@dataclass(frozen=True, slots=True)
class PlanCoverage:
    """How many entities have published their plan, next to the year before, when most had."""

    year: int
    entities: int
    entities_the_year_before: int


_departments = select(market_entities.c.code, market_entities.c.department)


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
        """Say why the value of a bid looks like a typing error, by bid."""
        check = self._value_checker()
        warnings = {bid.id: check(bid.entity_code, bid.modality, bid.estimated_value) for bid in bids}
        return {bid_id: warning for bid_id, warning in warnings.items() if warning}

    def _value_checker(self) -> Callable[[str, str, Decimal | int | None], str | None]:
        """Load each entity's history once, to check many values."""
        awarded_by_entity = select(market_totals.c.entity_code, func.sum(market_totals.c.value)).group_by(
            market_totals.c.entity_code
        )
        # An entity's limit changes every year. The highest one avoids false warnings.
        limit_by_entity = select(purchase_plans.c.entity_code, func.max(purchase_plans.c.menor_cuantia_limit)).group_by(
            purchase_plans.c.entity_code
        )
        with self._engine.connect() as connection:
            awarded: dict[str, int] = {code: int(total) for code, total in connection.execute(awarded_by_entity)}
            limits: dict[str, int | None] = {code: limit for code, limit in connection.execute(limit_by_entity)}
            since = connection.scalar(select(func.min(market_totals.c.year)))

        def check(entity_code: str, modality: str, value: Decimal | int | None) -> str | None:
            return value_warning(value, modality, limits.get(entity_code), awarded.get(entity_code, 0), since)

        return check

    def replace_plans(self, plans: Sequence[Plan], purchases: Iterable[PlannedPurchase]) -> None:
        with self._engine.begin() as connection:
            connection.execute(delete(purchase_plans))
            connection.execute(
                insert(purchase_plans),
                [
                    {
                        "entity_code": plan.entity_code,
                        "year": plan.year,
                        "menor_cuantia_limit": plan.menor_cuantia_limit,
                    }
                    for plan in plans
                ],
            )
            places = {code: place for code, place in connection.execute(_departments)}
        # Entities already in the market keep their department there, so both sides group alike.
        places = {plan.entity_code: plan.department for plan in plans} | places
        limits = {plan.entity_code: plan.menor_cuantia_limit for plan in plans if plan.menor_cuantia_limit}
        check = self._value_checker()
        rows = []
        for purchase in purchases:
            code, about = purchase.entity_code, (purchase.value, purchase.modality, limits.get(purchase.entity_code))
            doubt = check(code, purchase.modality, purchase.value) or plan_contradiction(*about)
            rows.append(
                asdict(purchase)
                | {
                    "department": places.get(code, "No Definido"),
                    "value_warning": doubt or plan_notice(*about),
                    "is_value_doubtful": doubt is not None,
                }
            )
        with self._engine.begin() as connection:
            connection.execute(delete(planned_purchases))
            if rows:
                connection.execute(insert(planned_purchases), rows)

    def coverage(self) -> PlanCoverage | None:
        query = select(purchase_plans.c.year, func.count()).group_by(purchase_plans.c.year)
        with self._engine.connect() as connection:
            counts: dict[int, int] = {year: count for year, count in connection.execute(query)}
        year = max(counts, default=None)
        return PlanCoverage(year, counts[year], counts.get(year - 1, 0)) if year else None

    def planned(
        self,
        limit: int,
        contract_types: Sequence[str] = (),
        department: str | None = None,
        entity_code: str | None = None,
    ) -> list[PlannedPurchase]:
        """The largest planned purchases."""
        query = select(planned_purchases).where(*_planned_filters(contract_types, department))
        if entity_code is not None:
            query = query.where(planned_purchases.c.entity_code == entity_code)
        query = query.order_by(planned_purchases.c.value.desc().nulls_last()).limit(limit)
        with self._engine.connect() as connection:
            return [PlannedPurchase(**row) for row in connection.execute(query).mappings()]

    def groups(
        self,
        dimension: Dimension,
        now: datetime,
        contract_types: Sequence[str] = (),
        department: str | None = None,
        year: int | None = None,
    ) -> list[MarketGroup]:
        """Return every group with money, the largest award total first.

        The year only filters awards. Open bids have no year to group by.
        """
        groups = self._awarded(dimension, contract_types, department, year)
        if dimension is not Dimension.YEAR:
            bids = self.bids(now, contract_types, department)
            warnings = self.value_warnings(bids)
            for bid in bids:
                _group_of(groups, dimension, bid).add(bid, bid.id in warnings)
        self._add_planned(groups, dimension, contract_types, department)
        return sorted(groups.values(), key=lambda group: (-group.awarded_value, -group.open.value, group.name))

    def _add_planned(
        self,
        groups: dict[str, MarketGroup],
        dimension: Dimension,
        contract_types: Sequence[str],
        department: str | None,
    ) -> None:
        key, value = PLANNED_KEY_COLUMNS[dimension], planned_purchases.c.value
        is_doubtful = planned_purchases.c.is_value_doubtful
        query = (
            select(
                key,
                func.max(planned_purchases.c.entity),
                func.max(planned_purchases.c.department),
                func.sum(case((is_doubtful, 0), else_=func.coalesce(value, 0))),
                func.count(),
                func.count().filter(value.is_(None)),
                func.count().filter(is_doubtful),
            )
            .where(*_planned_filters(contract_types, department))
            .group_by(key)
        )
        is_entity = dimension is Dimension.ENTITY
        with self._engine.connect() as connection:
            for key, name, place, total, purchases, without_value, doubtful in connection.execute(query):
                new = MarketGroup(str(key), name if is_entity else str(key), place if is_entity else None)
                group = groups.setdefault(new.key, new)
                group.planned = BidTotal(int(total), purchases, without_value, doubtful)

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


def _planned_filters(contract_types: Sequence[str], department: str | None) -> list[ColumnElement[bool]]:
    filters: list[ColumnElement[bool]] = []
    if contract_types:
        filters.append(planned_purchases.c.contract_type.in_(contract_types))
    if department is not None:
        filters.append(planned_purchases.c.department == department)
    return filters


def _group_of(groups: dict[str, MarketGroup], dimension: Dimension, bid: Opportunity) -> MarketGroup:
    if dimension is Dimension.ENTITY:
        return groups.setdefault(bid.entity_code, MarketGroup(bid.entity_code, bid.entity, bid.department))
    key = bid.department if dimension is Dimension.DEPARTMENT else bid.contract_type
    return groups.setdefault(key, MarketGroup(key, key))
