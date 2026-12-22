"""JSON shapes exchanged with the web client."""

from datetime import date, datetime
from decimal import Decimal
from typing import Self

from pydantic import Field, model_validator

from bid_tracker.accounts import AlertLevel
from bid_tracker.documents.catalog import FileKind
from bid_tracker.documents.passages import Topic
from bid_tracker.documents.reader import ReadDocument
from bid_tracker.domain.models import CompanySettings, Decision, Outcome, Stage
from bid_tracker.schema import Schema


class SignInIn(Schema):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class InvitationIn(Schema):
    invitation: str
    password: str = Field(min_length=12, max_length=200)


class InvitationCheckIn(Schema):
    invitation: str


class InvitationOut(Schema):
    email: str
    company_name: str


class UserOut(Schema):
    email: str
    company_name: str
    alert_level: AlertLevel


class AlertsIn(Schema):
    alert_level: AlertLevel


class OpportunityOut(Schema):
    id: str
    reference: str
    title: str
    description: str
    entity: str
    department: str
    city: str
    modality: str
    contract_type: str
    estimated_value: float | None
    value_warning: str | None = None  # why the value looks like a typing error
    stage: Stage
    is_limited_to_registered: bool
    published_at: datetime | None
    deadline: datetime
    url: str | None


class CriterionOut(Schema):
    name: str
    outcome: Outcome
    points: int
    max_points: int


class MatchOut(Schema):
    opportunity: OpportunityOut
    score: int
    criteria: list[CriterionOut]
    matched_keywords: list[str]
    decision: Decision | None
    is_new: bool


class DashboardOut(Schema):
    refreshed_at: datetime | None
    open_count: int
    matches: list[MatchOut]


class DecisionIn(Schema):
    decision: Decision | None


class SettingsSchema(Schema):
    contract_types: tuple[str, ...]
    keywords: tuple[str, ...]
    excluded_keywords: tuple[str, ...]
    departments: tuple[str, ...]
    modalities: tuple[str, ...]
    min_value: Decimal | None
    max_value: Decimal | None

    @model_validator(mode="after")
    def check_rules(self) -> Self:
        self.to_domain()
        return self

    def to_domain(self) -> CompanySettings:
        return CompanySettings(**self.model_dump())


class PublishedFileOut(Schema):
    id: str
    name: str
    size: int
    uploaded_on: date
    url: str
    kind: FileKind


class DocumentOut(Schema):
    name: str
    size: int
    page_count: int
    has_text: bool

    @classmethod
    def of(cls, document: ReadDocument) -> Self:
        return cls(name=document.name, size=document.size, page_count=len(document.pages), has_text=document.has_text)


class PassageOut(Schema):
    document: str
    page: int
    topics: tuple[Topic, ...]


class BidTotalOut(Schema):
    value: int
    bids: int
    without_value: int
    doubtful: int


class MarketGroupOut(Schema):
    key: str
    name: str
    department: str | None
    awarded_value: int
    awarded_contracts: int
    doubtful_contracts: int
    open: BidTotalOut
    drafts: BidTotalOut
    others: BidTotalOut
    planned: BidTotalOut


class PlanCoverageOut(Schema):
    year: int
    entities: int
    entities_the_year_before: int


class PlannedPurchaseOut(Schema):
    id: str
    year: int
    month: int | None
    entity_code: str
    entity: str
    department: str
    description: str
    modality: str
    contract_type: str
    value: int | None
    value_warning: str | None
    is_value_doubtful: bool


class PlannedOut(Schema):
    coverage: PlanCoverageOut | None
    purchases: list[PlannedPurchaseOut]
