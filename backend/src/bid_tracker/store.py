"""Persistence. PostgreSQL in production; SQLite for development and tests."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime

from pydantic import TypeAdapter
from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Engine,
    Integer,
    MetaData,
    String,
    Table,
    delete,
    func,
    insert,
    select,
)
from sqlalchemy import update as sql_update

from bid_tracker.default_settings import DEFAULT_SETTINGS
from bid_tracker.domain.models import CompanySettings, Decision, Opportunity

SETTINGS_ID = 1

metadata = MetaData()
opportunities = Table(
    "opportunities",
    metadata,
    Column("id", String, primary_key=True),
    Column("deadline", DateTime(timezone=True), nullable=False, index=True),
    Column("first_seen_at", DateTime(timezone=True), nullable=False),
    Column("last_seen_at", DateTime(timezone=True), nullable=False, index=True),
    Column("is_alert_pending", Boolean, nullable=False),
    Column("data", JSON, nullable=False),
)
company_settings = Table(
    "company_settings",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("data", JSON, nullable=False),
)
decisions = Table(
    "decisions",
    metadata,
    Column("opportunity_id", String, primary_key=True),
    Column("decision", String, nullable=False),
)

_opportunity_json = TypeAdapter(Opportunity)
_settings_json = TypeAdapter(CompanySettings)


@dataclass(frozen=True, slots=True)
class StoredOpportunity:
    opportunity: Opportunity
    decision: Decision | None
    is_new: bool


class Store:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine
        metadata.create_all(engine)

    def save_import(self, found: Iterable[Opportunity], now: datetime) -> None:
        """Save one full import. Opportunities never seen before wait for an alert.

        The first import is the starting point, so it leaves no alerts pending.
        """
        found = list(found)
        now = now.astimezone(UTC)
        with self._engine.begin() as connection:
            known = set(connection.scalars(select(opportunities.c.id)))
            rows = [
                {
                    "id": item.id,
                    "deadline": item.deadline.astimezone(UTC),
                    "last_seen_at": now,
                    "data": _opportunity_json.dump_python(item, mode="json"),
                }
                for item in found
            ]
            new_rows = [
                row | {"first_seen_at": now, "is_alert_pending": bool(known)} for row in rows if row["id"] not in known
            ]
            if new_rows:
                connection.execute(insert(opportunities), new_rows)
            for row in rows:
                if row["id"] in known:
                    connection.execute(sql_update(opportunities).where(opportunities.c.id == row["id"]).values(row))

    def pending_alerts(self, now: datetime) -> list[Opportunity]:
        """Return open opportunities the team has not been told about."""
        query = select(opportunities.c.data).where(
            opportunities.c.is_alert_pending, opportunities.c.deadline > now.astimezone(UTC)
        )
        with self._engine.connect() as connection:
            return [_opportunity_json.validate_python(data) for data in connection.scalars(query)]

    def clear_pending_alerts(self) -> None:
        with self._engine.begin() as connection:
            connection.execute(sql_update(opportunities).values(is_alert_pending=False))

    def last_import_at(self) -> datetime | None:
        with self._engine.connect() as connection:
            return _as_utc(connection.scalar(select(func.max(opportunities.c.last_seen_at))))

    def open_opportunities(self, now: datetime) -> list[StoredOpportunity]:
        """Return what the last import saw and has not closed yet.

        An opportunity is new when that import was the first to see it. After the
        very first import nothing is new, because everything would be.
        """
        last_import = select(func.max(opportunities.c.last_seen_at)).scalar_subquery()
        first_import = select(func.min(opportunities.c.first_seen_at)).scalar_subquery()
        query = (
            select(
                opportunities.c.data,
                decisions.c.decision,
                (opportunities.c.first_seen_at == last_import) & (opportunities.c.first_seen_at != first_import),
            )
            .outerjoin(decisions, decisions.c.opportunity_id == opportunities.c.id)
            .where(opportunities.c.last_seen_at == last_import, opportunities.c.deadline > now.astimezone(UTC))
        )
        with self._engine.connect() as connection:
            return [
                StoredOpportunity(
                    _opportunity_json.validate_python(data), Decision(decision) if decision else None, bool(is_new)
                )
                for data, decision, is_new in connection.execute(query)
            ]

    def settings(self) -> CompanySettings:
        with self._engine.connect() as connection:
            data = connection.scalar(select(company_settings.c.data))
        return _settings_json.validate_python(data) if data else DEFAULT_SETTINGS

    def save_settings(self, settings: CompanySettings) -> None:
        data = _settings_json.dump_python(settings, mode="json")
        with self._engine.begin() as connection:
            connection.execute(delete(company_settings))
            connection.execute(insert(company_settings).values(id=SETTINGS_ID, data=data))

    def decide(self, opportunity_id: str, decision: Decision | None) -> bool:
        """Record a decision, or clear it. Return False when the opportunity is unknown."""
        with self._engine.begin() as connection:
            is_known = connection.scalar(select(opportunities.c.id).where(opportunities.c.id == opportunity_id))
            if not is_known:
                return False
            connection.execute(delete(decisions).where(decisions.c.opportunity_id == opportunity_id))
            if decision:
                connection.execute(insert(decisions).values(opportunity_id=opportunity_id, decision=decision))
            return True


def _as_utc(value: datetime | None) -> datetime | None:
    """SQLite drops the time zone; everything is stored in UTC."""
    return value.replace(tzinfo=UTC) if value and value.tzinfo is None else value
