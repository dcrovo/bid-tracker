"""Compare what a bid demands with what a company can prove.

The arithmetic is done here, never by an AI: an AI may only point out what the
terms demand, and each demand must quote the page it comes from. The rules follow
Decree 1082 of 2015 and the standard bidding documents of Colombia Compra Eficiente.
"""

from collections.abc import Callable, Sequence
from decimal import Decimal
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import Field

from bid_tracker.domain.models import Outcome
from bid_tracker.domain.text import normalize
from bid_tracker.schema import Schema

Amount = Annotated[Decimal, Field(ge=0)]

# UNSPSC codes have eight digits; the first six name the class, which is what the RUP certifies.
CLASS_DIGITS = 6


class Statements(Schema):
    """The figures certified in the RUP for one year, in pesos."""

    year: int
    current_assets: Amount
    total_assets: Amount
    current_liabilities: Amount
    total_liabilities: Amount
    operating_profit: Decimal
    interest_expense: Amount

    @property
    def equity(self) -> Decimal:
        return self.total_assets - self.total_liabilities


class PastContract(Schema):
    """A finished contract registered in the RUP, which states its value in minimum wages (SMMLV)."""

    name: str
    client: str
    value_smmlv: Amount
    unspsc_codes: tuple[Annotated[str, Field(pattern=r"^\d{6}(\d{2})?$")], ...]


class CompanyProfile(Schema):
    """What a company can prove. It is empty until someone fills it in from the RUP."""

    statements: Statements | None = None
    contracts: tuple[PastContract, ...] = ()


class Source(Schema):
    """Where the terms state a requirement."""

    document: str
    page: Annotated[int, Field(ge=1)]
    quote: Annotated[str, Field(min_length=1)]


class Indicator(StrEnum):
    LIQUIDITY = "liquidity"
    DEBT = "debt"
    INTEREST_COVERAGE = "interest_coverage"
    RETURN_ON_EQUITY = "return_on_equity"
    RETURN_ON_ASSETS = "return_on_assets"
    WORKING_CAPITAL = "working_capital"
    EQUITY = "equity"


class FinancialRequirement(Schema):
    """A limit for one indicator: the most debt allowed, or the least of anything else."""

    kind: Literal["financial"] = "financial"
    indicator: Indicator
    limit: Decimal
    source: Source | None = None


class ExperienceTier(Schema):
    """Up to this many contracts must add up to this percentage of the budget."""

    max_contracts: Annotated[int, Field(ge=1)]
    budget_percentage: Annotated[Decimal, Field(gt=0)]


class ExperienceRequirement(Schema):
    kind: Literal["experience"] = "experience"
    budget_smmlv: Annotated[Decimal, Field(gt=0)]
    tiers: Annotated[tuple[ExperienceTier, ...], Field(min_length=1)]
    unspsc_codes: tuple[str, ...] = ()
    source: Source | None = None


class OtherRequirement(Schema):
    """Anything a person has to check, such as a guarantee, a form or the residual capacity."""

    kind: Literal["other"] = "other"
    description: Annotated[str, Field(min_length=1)]
    is_met: bool | None = None
    source: Source | None = None


Requirement = Annotated[FinancialRequirement | ExperienceRequirement | OtherRequirement, Field(discriminator="kind")]


class Finding(Schema):
    requirement: Requirement
    outcome: Outcome
    explanation: str


class Assessment(Schema):
    outcome: Outcome
    findings: tuple[Finding, ...]


def assess(
    requirements: Sequence[Requirement], company: CompanyProfile, is_quoted: Callable[[Source], bool]
) -> Assessment:
    """Judge every requirement. One failure is enough to fail; one doubt is enough to doubt.

    A requirement whose quote is not on the page it cites is never taken as judged.
    """
    findings = tuple(_judge(requirement, company, is_quoted) for requirement in requirements)
    outcomes = {finding.outcome for finding in findings}
    if Outcome.NOT_MET in outcomes:
        outcome = Outcome.NOT_MET
    elif Outcome.UNKNOWN in outcomes or not findings:
        outcome = Outcome.UNKNOWN
    else:
        outcome = Outcome.MET
    return Assessment(outcome=outcome, findings=findings)


def is_on_page(quote: str, page: str) -> bool:
    return normalize(quote) in normalize(page)


def _judge(requirement: Requirement, company: CompanyProfile, is_quoted: Callable[[Source], bool]) -> Finding:
    if requirement.source and not is_quoted(requirement.source):
        outcome, explanation = Outcome.UNKNOWN, "El texto citado no aparece en esa página. Revísalo en el documento."
    elif isinstance(requirement, FinancialRequirement):
        outcome, explanation = _judge_financial(requirement, company.statements)
    elif isinstance(requirement, ExperienceRequirement):
        outcome, explanation = _judge_experience(requirement, company.contracts)
    elif requirement.is_met is None:
        outcome, explanation = Outcome.UNKNOWN, "Alguien del equipo debe revisarlo."
    else:
        outcome = _outcome(requirement.is_met)
        explanation = "El equipo confirmó que cumple." if requirement.is_met else "El equipo confirmó que no cumple."
    return Finding(requirement=requirement, outcome=outcome, explanation=explanation)


def _judge_financial(requirement: FinancialRequirement, statements: Statements | None) -> tuple[Outcome, str]:
    if statements is None:
        return Outcome.UNKNOWN, "Faltan los datos financieros de la empresa."
    if exception := _zero_denominator(requirement.indicator, statements):
        return exception

    value = _indicator(requirement.indicator, statements)
    is_maximum = requirement.indicator is Indicator.DEBT
    is_met = value <= requirement.limit if is_maximum else value >= requirement.limit
    rule = "máximo" if is_maximum else "mínimo"
    is_money = requirement.indicator in {Indicator.WORKING_CAPITAL, Indicator.EQUITY}
    show = _pesos if is_money else _ratio
    return _outcome(
        is_met
    ), f"La empresa tiene {show(value)} en {statements.year}; piden {rule} {show(requirement.limit)}."


def _zero_denominator(indicator: Indicator, statements: Statements) -> tuple[Outcome, str] | None:
    """Indicators that cannot be computed. The law leaves the rule to each entity; these are the standard ones."""
    if indicator is Indicator.LIQUIDITY and not statements.current_liabilities:
        return Outcome.MET, "La empresa no tiene pasivos corrientes, y eso suele habilitarla. Confírmalo en el pliego."
    if indicator is Indicator.INTEREST_COVERAGE and not statements.interest_expense:
        if statements.operating_profit < 0:
            return Outcome.NOT_MET, "La empresa no paga intereses, pero su utilidad operacional es negativa."
        return Outcome.MET, "La empresa no paga intereses, y eso suele habilitarla. Confírmalo en el pliego."
    if indicator is Indicator.RETURN_ON_EQUITY and statements.equity <= 0:
        return Outcome.UNKNOWN, "El patrimonio no es positivo, así que la rentabilidad no se puede calcular."
    if indicator in {Indicator.DEBT, Indicator.RETURN_ON_ASSETS} and not statements.total_assets:
        return Outcome.UNKNOWN, "El activo total es cero, así que el indicador no se puede calcular."
    return None


def _indicator(indicator: Indicator, statements: Statements) -> Decimal:
    match indicator:
        case Indicator.LIQUIDITY:
            return statements.current_assets / statements.current_liabilities
        case Indicator.DEBT:
            return statements.total_liabilities / statements.total_assets
        case Indicator.INTEREST_COVERAGE:
            return statements.operating_profit / statements.interest_expense
        case Indicator.RETURN_ON_EQUITY:
            return statements.operating_profit / statements.equity
        case Indicator.RETURN_ON_ASSETS:
            return statements.operating_profit / statements.total_assets
        case Indicator.WORKING_CAPITAL:
            return statements.current_assets - statements.current_liabilities
        case Indicator.EQUITY:
            return statements.equity


def _judge_experience(requirement: ExperienceRequirement, contracts: Sequence[PastContract]) -> tuple[Outcome, str]:
    """Look for the fewest contracts, largest first, that reach what the terms ask for that many."""
    if not contracts:
        return Outcome.UNKNOWN, "Faltan los contratos ejecutados de la empresa."
    classes = {code[:CLASS_DIGITS] for code in requirement.unspsc_codes}
    usable = sorted(
        (
            contract
            for contract in contracts
            if not classes or classes & {code[:CLASS_DIGITS] for code in contract.unspsc_codes}
        ),
        key=lambda contract: contract.value_smmlv,
        reverse=True,
    )
    if not usable:
        return Outcome.NOT_MET, "Ningún contrato de la empresa tiene los códigos UNSPSC que piden."

    tiers = sorted(requirement.tiers, key=lambda tier: tier.max_contracts)
    for count in range(1, min(len(usable), tiers[-1].max_contracts) + 1):
        tier = next(tier for tier in tiers if count <= tier.max_contracts)
        total = sum(contract.value_smmlv for contract in usable[:count])
        needed = requirement.budget_smmlv * tier.budget_percentage / 100
        if total >= needed:
            names = "; ".join(contract.name for contract in usable[:count])
            return Outcome.MET, (
                f"Suman {_number(total)} SMMLV y piden {_number(needed)}: {names}. "
                "Confirma que su objeto sea el que exige el pliego."
            )
    best = sum(contract.value_smmlv for contract in usable[: tiers[-1].max_contracts])
    return Outcome.NOT_MET, f"Los contratos que sirven suman {_number(best)} SMMLV y no alcanzan lo que piden."


def _outcome(is_met: bool) -> Outcome:
    return Outcome.MET if is_met else Outcome.NOT_MET


def _ratio(value: Decimal) -> str:
    """Three decimals, so 1.296 is not shown as the 1.30 it does not reach."""
    return f"{value:.3f}".rstrip("0").rstrip(".").replace(".", ",")


def _number(value: Decimal | int) -> str:
    return f"{value:,.0f}".replace(",", ".")


def _pesos(value: Decimal) -> str:
    return f"$ {_number(value)}"
