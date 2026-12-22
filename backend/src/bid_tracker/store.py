"""Bids shared by everyone, and the workspace each company keeps on top of them."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from pydantic import TypeAdapter
from sqlalchemy import ColumnElement, Connection, Engine, Table, and_, delete, func, insert, select, update

from bid_tracker.database import (
    as_utc,
    companies,
    consortiums,
    decisions,
    documents,
    opportunities,
    partners,
    requirements,
)
from bid_tracker.default_settings import DEFAULT_SETTINGS
from bid_tracker.documents.reader import ReadDocument
from bid_tracker.domain.compliance import Bidder, CompanyProfile, Consortium, Requirement
from bid_tracker.domain.models import CompanySettings, Decision, Opportunity

_opportunity_json = TypeAdapter(Opportunity)
_settings_json = TypeAdapter(CompanySettings)
_requirements_json: TypeAdapter[list[Requirement]] = TypeAdapter(list[Requirement])


@dataclass(frozen=True, slots=True)
class StoredOpportunity:
    opportunity: Opportunity
    decision: Decision | None
    is_new: bool


class Store:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def save_import(self, found: Iterable[Opportunity], now: datetime) -> None:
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
            new_rows = [row | {"first_seen_at": now} for row in rows if row["id"] not in known]
            if new_rows:
                connection.execute(insert(opportunities), new_rows)
            for row in rows:
                if row["id"] in known:
                    connection.execute(update(opportunities).where(opportunities.c.id == row["id"]).values(row))

    def last_import_at(self) -> datetime | None:
        with self._engine.connect() as connection:
            return as_utc(connection.scalar(select(func.max(opportunities.c.last_seen_at))))

    def open_bids(self, now: datetime) -> list[Opportunity]:
        """Return what the last import saw and has not closed yet, without any company's view of it."""
        last_import = select(func.max(opportunities.c.last_seen_at)).scalar_subquery()
        query = select(opportunities.c.data).where(
            opportunities.c.last_seen_at == last_import, opportunities.c.deadline > now.astimezone(UTC)
        )
        with self._engine.connect() as connection:
            return [_opportunity_json.validate_python(data) for data in connection.scalars(query)]

    def add_company(self, name: str) -> "Workspace":
        with self._engine.begin() as connection:
            company_id = connection.scalar(insert(companies).values(name=name).returning(companies.c.id))
        assert company_id is not None
        return Workspace(self._engine, company_id, name)

    def workspaces(self) -> list["Workspace"]:
        with self._engine.connect() as connection:
            rows = connection.execute(select(companies.c.id, companies.c.name).order_by(companies.c.id))
            return [Workspace(self._engine, company_id, name) for company_id, name in rows]


class Workspace:
    """What one company sees. Every query here is limited to that company."""

    def __init__(self, engine: Engine, company_id: int, company_name: str) -> None:
        self._engine = engine
        self.company_id = company_id
        self.company_name = company_name

    def open_opportunities(self, now: datetime) -> list[StoredOpportunity]:
        """Return what the last import saw and has not closed yet.

        An opportunity is new when that import was the first to see it. After the
        very first import nothing is new, because everything would be.
        """
        last_import = select(func.max(opportunities.c.last_seen_at)).scalar_subquery()
        first_import = select(func.min(opportunities.c.first_seen_at)).scalar_subquery()
        own_decision = and_(decisions.c.opportunity_id == opportunities.c.id, decisions.c.company_id == self.company_id)
        query = (
            select(
                opportunities.c.data,
                decisions.c.decision,
                (opportunities.c.first_seen_at == last_import) & (opportunities.c.first_seen_at != first_import),
            )
            .outerjoin(decisions, own_decision)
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
            data = connection.scalar(select(companies.c.settings).where(companies.c.id == self.company_id))
        return _settings_json.validate_python(data) if data else DEFAULT_SETTINGS

    def save_settings(self, settings: CompanySettings) -> None:
        self._update_company(settings=_settings_json.dump_python(settings, mode="json"))

    def profile(self) -> CompanyProfile:
        with self._engine.connect() as connection:
            data = connection.scalar(select(companies.c.profile).where(companies.c.id == self.company_id))
        return CompanyProfile.model_validate(data or {})

    def save_profile(self, profile: CompanyProfile) -> None:
        self._update_company(profile=profile.model_dump(mode="json"))

    def partners(self) -> dict[str, CompanyProfile]:
        """The companies this one bids with. Their data is its own copy, even if they also use IO Bid."""
        query = (
            select(partners.c.name, partners.c.profile)
            .where(partners.c.company_id == self.company_id)
            .order_by(partners.c.name)
        )
        with self._engine.connect() as connection:
            return {name: CompanyProfile.model_validate(profile) for name, profile in connection.execute(query)}

    def save_partner(self, name: str, profile: CompanyProfile) -> None:
        with self._engine.begin() as connection:
            self._delete_partner(connection, name)
            connection.execute(
                insert(partners).values(company_id=self.company_id, name=name, profile=profile.model_dump(mode="json"))
            )

    def delete_partner(self, name: str) -> bool:
        with self._engine.begin() as connection:
            return self._delete_partner(connection, name)

    def requirements(self, opportunity_id: str) -> list[Requirement]:
        return _requirements_json.validate_python(self._bid_data(requirements, opportunity_id) or [])

    def save_requirements(self, opportunity_id: str, items: list[Requirement]) -> bool:
        """Replace what a bid demands. Return False when the opportunity is unknown."""
        return self._replace(requirements, opportunity_id, data=_requirements_json.dump_python(items, mode="json"))

    def consortium(self, opportunity_id: str) -> Consortium:
        return Consortium.model_validate(self._bid_data(consortiums, opportunity_id) or {})

    def save_consortium(self, opportunity_id: str, consortium: Consortium) -> bool:
        """Choose who bids together. Return False when the opportunity is unknown."""
        return self._replace(consortiums, opportunity_id, data=consortium.model_dump(mode="json"))

    def bidders(self, opportunity_id: str) -> list[Bidder]:
        """The company and its partners for one bid, with what each can prove."""
        consortium, known = self.consortium(opportunity_id), self.partners()
        return [
            Bidder(self.company_name, consortium.own_share, self.profile()),
            *(
                Bidder(partner.name, partner.share, known.get(partner.name, CompanyProfile()))
                for partner in consortium.partners
            ),
        ]

    def decide(self, opportunity_id: str, decision: Decision | None) -> bool:
        """Record a decision, or clear it. Return False when the opportunity is unknown."""
        return self._replace(decisions, opportunity_id, **({"decision": decision} if decision else {}))

    def alerted_at(self) -> datetime | None:
        """Bids first seen after this moment are news to the company. None before the first alert."""
        with self._engine.connect() as connection:
            return as_utc(connection.scalar(select(companies.c.alerted_at).where(companies.c.id == self.company_id)))

    def mark_alerted(self, moment: datetime) -> None:
        self._update_company(alerted_at=moment.astimezone(UTC))

    def seen_since(self, moment: datetime, now: datetime) -> list[Opportunity]:
        query = select(opportunities.c.data).where(
            opportunities.c.first_seen_at > moment.astimezone(UTC), opportunities.c.deadline > now.astimezone(UTC)
        )
        with self._engine.connect() as connection:
            return [_opportunity_json.validate_python(data) for data in connection.scalars(query)]

    def save_documents(self, items: Iterable[ReadDocument], opportunity_id: str | None = None) -> bool:
        """Save a bid's documents, or the company's own when no bid is given, replacing those with the same name.

        Return False when the opportunity is unknown.
        """
        with self._engine.begin() as connection:
            if opportunity_id is not None and not _is_known(connection, opportunity_id):
                return False
            for item in items:
                connection.execute(
                    delete(documents).where(self._in_folder(opportunity_id), documents.c.name == item.name)
                )
                connection.execute(
                    insert(documents).values(
                        company_id=self.company_id,
                        opportunity_id=opportunity_id,
                        name=item.name,
                        size=item.size,
                        pages=list(item.pages),
                    )
                )
            return True

    def documents(self, opportunity_id: str | None = None) -> list[ReadDocument]:
        query = (
            select(documents.c.name, documents.c.size, documents.c.pages)
            .where(self._in_folder(opportunity_id))
            .order_by(documents.c.name)
        )
        with self._engine.connect() as connection:
            return [ReadDocument(name, size, tuple(pages)) for name, size, pages in connection.execute(query)]

    def delete_document(self, name: str, opportunity_id: str | None = None) -> bool:
        with self._engine.begin() as connection:
            result = connection.execute(
                delete(documents).where(self._in_folder(opportunity_id), documents.c.name == name)
            )
            return result.rowcount > 0

    def _bid_data(self, table: Table, opportunity_id: str) -> Any:
        query = select(table.c.data).where(
            table.c.company_id == self.company_id, table.c.opportunity_id == opportunity_id
        )
        with self._engine.connect() as connection:
            return connection.scalar(query)

    def _replace(self, table: Table, opportunity_id: str, **values: object) -> bool:
        """Set what this company keeps in a table about a bid, or clear it when there are no values."""
        with self._engine.begin() as connection:
            if not _is_known(connection, opportunity_id):
                return False
            connection.execute(
                delete(table).where(table.c.company_id == self.company_id, table.c.opportunity_id == opportunity_id)
            )
            if values:
                key = {"company_id": self.company_id, "opportunity_id": opportunity_id}
                connection.execute(insert(table).values(**key, **values))
            return True

    def _delete_partner(self, connection: Connection, name: str) -> bool:
        is_partner = and_(partners.c.company_id == self.company_id, partners.c.name == name)
        return connection.execute(delete(partners).where(is_partner)).rowcount > 0

    def _in_folder(self, opportunity_id: str | None) -> ColumnElement[bool]:
        # SQLAlchemy turns a comparison with None into IS NULL.
        return and_(documents.c.company_id == self.company_id, documents.c.opportunity_id == opportunity_id)

    def _update_company(self, **values: object) -> None:
        with self._engine.begin() as connection:
            connection.execute(update(companies).where(companies.c.id == self.company_id).values(**values))


def _is_known(connection: Connection, opportunity_id: str) -> bool:
    return connection.scalar(select(opportunities.c.id).where(opportunities.c.id == opportunity_id)) is not None
