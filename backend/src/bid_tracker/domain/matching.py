"""Decide whether an opportunity is relevant and how well it fits."""

from collections.abc import Iterable
from decimal import Decimal

from bid_tracker.domain.models import CompanySettings, Criterion, Match, Opportunity, Outcome
from bid_tracker.domain.text import contains_term, normalize

SECTOR_POINTS = 40
DEPARTMENT_POINTS = 25
VALUE_POINTS = 20
MODALITY_POINTS = 15


def match(opportunity: Opportunity, settings: CompanySettings) -> Match | None:
    """Return the match, or None when the opportunity is outside the company's sector."""
    text = normalize(f"{opportunity.title} {opportunity.description}")
    if any(contains_term(text, term) for term in settings.excluded_keywords):
        return None

    keywords = tuple(term for term in settings.keywords if contains_term(text, term))
    has_contract_type = _is_one_of(opportunity.contract_type, settings.contract_types)
    if not keywords and not has_contract_type:
        return None

    # A keyword alone is a weaker sign, unless the company searches only by keyword.
    is_exact = has_contract_type or not settings.contract_types
    return Match(
        opportunity=opportunity,
        matched_keywords=keywords,
        criteria=(
            Criterion("sector", Outcome.MET, SECTOR_POINTS if is_exact else SECTOR_POINTS // 2, SECTOR_POINTS),
            _criterion("department", _preference(opportunity.department, settings.departments), DEPARTMENT_POINTS),
            _criterion("value", _value_outcome(opportunity.estimated_value, settings), VALUE_POINTS),
            _criterion("modality", _modality_outcome(opportunity.modality, settings.modalities), MODALITY_POINTS),
        ),
    )


def rank(opportunities: Iterable[Opportunity], settings: CompanySettings) -> list[Match]:
    """Return relevant opportunities, best fit first and then earliest deadline."""
    matches = (match(opportunity, settings) for opportunity in opportunities)
    return sorted(
        (item for item in matches if item is not None),
        key=lambda item: (-item.score, item.opportunity.deadline),
    )


def _criterion(name: str, outcome: Outcome, max_points: int) -> Criterion:
    return Criterion(name, outcome, max_points if outcome is Outcome.MET else 0, max_points)


def _is_one_of(value: str, options: tuple[str, ...]) -> bool:
    return normalize(value) in {normalize(option) for option in options}


def _preference(value: str, preferred: tuple[str, ...]) -> Outcome:
    return Outcome.MET if not preferred or _is_one_of(value, preferred) else Outcome.NOT_MET


def _modality_outcome(modality: str, preferred: tuple[str, ...]) -> Outcome:
    """SECOP splits each modality into variants, so a preference matches by prefix."""
    normalized = normalize(modality)
    is_met = not preferred or any(normalized.startswith(normalize(option)) for option in preferred)
    return Outcome.MET if is_met else Outcome.NOT_MET


def _value_outcome(value: Decimal | None, settings: CompanySettings) -> Outcome:
    if value is None:
        return Outcome.UNKNOWN
    above_minimum = settings.min_value is None or value >= settings.min_value
    below_maximum = settings.max_value is None or value <= settings.max_value
    return Outcome.MET if above_minimum and below_maximum else Outcome.NOT_MET
