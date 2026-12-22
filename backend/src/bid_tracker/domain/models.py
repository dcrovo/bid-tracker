"""Core business objects, independent of SECOP, storage and HTTP."""

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from enum import StrEnum

from bid_tracker.domain.text import normalize

# The law caps these modalities at about 1,750 and 175 million pesos in 2026. A few
# exceptions go over, so only values more than ten times larger look like typing errors.
DOUBTFUL_VALUES = {"menor cuantia": 20_000_000_000, "minima cuantia": 2_000_000_000}


class Stage(StrEnum):
    """Where the process is. Only drafts have a deadline that is not for offers."""

    DRAFT = "draft"  # comments on the draft terms; offers are not accepted yet
    INTEREST = "interest"  # companies must register interest to be allowed to bid
    INTEREST_CLOSED = "interest_closed"  # registration ended; only registered companies may bid
    OFFERS = "offers"  # offers are being received
    UNPUBLISHED = "unpublished"  # the entity is still preparing it
    UNKNOWN = "unknown"


@dataclass(frozen=True, slots=True)
class Opportunity:
    id: str
    notice_id: str
    reference: str
    title: str
    description: str
    entity: str
    entity_code: str
    entity_tax_id: str
    department: str
    city: str
    modality: str
    contract_type: str
    category_code: str
    estimated_value: Decimal | None
    stage: Stage
    status: str
    published_at: datetime | None
    deadline: datetime
    url: str | None

    @property
    def is_limited_to_registered(self) -> bool:
        """In "menor cuantía" only companies that registered interest may bid."""
        is_minor_value = normalize(self.modality).startswith("seleccion abreviada de menor cuantia")
        return self.stage is Stage.INTEREST_CLOSED or (self.stage is Stage.OFFERS and is_minor_value)

    @property
    def has_doubtful_value(self) -> bool:
        """Entities type values by hand, sometimes with extra zeros."""
        modality, value = normalize(self.modality), self.estimated_value or 0
        return any(name in modality and value > limit for name, limit in DOUBTFUL_VALUES.items())


@dataclass(frozen=True, slots=True)
class CompanySettings:
    """What the company looks for. An empty preference means "any"."""

    contract_types: tuple[str, ...] = ()
    keywords: tuple[str, ...] = ()
    excluded_keywords: tuple[str, ...] = ()
    departments: tuple[str, ...] = ()
    modalities: tuple[str, ...] = ()
    min_value: Decimal | None = None
    max_value: Decimal | None = None

    def __post_init__(self) -> None:
        if not self.contract_types and not self.keywords:
            raise ValueError("Company settings need at least one contract type or keyword.")
        if self.min_value is not None and self.max_value is not None and self.min_value > self.max_value:
            raise ValueError("The minimum value cannot exceed the maximum value.")


class Decision(StrEnum):
    """What the team decided about an opportunity."""

    INTERESTED = "interested"
    DISCARDED = "discarded"


class Outcome(StrEnum):
    MET = "met"
    NOT_MET = "not_met"
    UNKNOWN = "unknown"


@dataclass(frozen=True, slots=True)
class Criterion:
    name: str
    outcome: Outcome
    points: int
    max_points: int


@dataclass(frozen=True, slots=True)
class Match:
    """How well an opportunity fits the company settings, with the evidence."""

    opportunity: Opportunity
    criteria: tuple[Criterion, ...]
    matched_keywords: tuple[str, ...] = field(default=())

    @property
    def score(self) -> int:
        return sum(criterion.points for criterion in self.criteria)

    @property
    def is_full(self) -> bool:
        return self.score == sum(criterion.max_points for criterion in self.criteria)
