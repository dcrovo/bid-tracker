"""JSON shapes exchanged with the web client."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from bid_tracker.domain.models import Outcome, Stage


class Schema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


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
    stage: Stage
    published_at: datetime | None
    deadline: datetime
    url: str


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


class DashboardOut(Schema):
    refreshed_at: datetime
    open_count: int
    matches: list[MatchOut]
