"""Compare what a bid demands with what a company can prove.

The arithmetic is done here, never by an AI: an AI may only point out what the
terms demand, and each demand must quote the page it comes from. The rules follow
Decree 1082 of 2015 and the standard bidding documents of Colombia Compra Eficiente.
"""

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from itertools import product
from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from bid_tracker.domain.models import Outcome
from bid_tracker.domain.text import normalize
from bid_tracker.schema import Schema

Amount = Annotated[Decimal, Field(ge=0)]

# UNSPSC codes have eight digits; the first six name the class, which is what the RUP certifies.
CLASS_DIGITS = 6

# Percentage of a consortium that a member without experience may hold.
MAX_NEWCOMER_SHARE = 10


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


class Partner(Schema):
    """Another company of a consortium, and its percentage of participation."""

    name: str
    share: Annotated[Decimal, Field(gt=0, lt=100)]


class Consortium(Schema):
    """The partners for one bid. The company itself holds the rest; with no partners it bids alone."""

    partners: tuple[Partner, ...] = ()

    @model_validator(mode="after")
    def check_shares(self) -> Self:
        if len({partner.name for partner in self.partners}) < len(self.partners):
            raise ValueError("Each partner can appear only once.")
        if self.own_share <= 0:
            raise ValueError("The partners' shares must leave a part for the company.")
        return self

    @property
    def own_share(self) -> Decimal:
        return 100 - sum((partner.share for partner in self.partners), Decimal(0))


@dataclass(frozen=True, slots=True)
class Bidder:
    """One of the companies that present the offer together, or the only one."""

    name: str
    share: Decimal
    profile: CompanyProfile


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
    # In a consortium one company proves at least the first percentage of what is
    # asked and the others at least the second. These are the standard values.
    main_member_percentage: Decimal = Decimal(50)
    other_member_percentage: Decimal = Decimal(5)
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
    requirements: Sequence[Requirement], bidders: Sequence[Bidder], is_quoted: Callable[[Source], bool]
) -> Assessment:
    """Judge every requirement. One failure is enough to fail; one doubt is enough to doubt.

    A requirement whose quote is not on the page it cites is never taken as judged.
    """
    findings = tuple(_judge(requirement, bidders, is_quoted) for requirement in requirements)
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


def _judge(requirement: Requirement, bidders: Sequence[Bidder], is_quoted: Callable[[Source], bool]) -> Finding:
    if requirement.source and not is_quoted(requirement.source):
        outcome, explanation = Outcome.UNKNOWN, "El texto citado no aparece en esa página. Revísalo en el documento."
    elif isinstance(requirement, FinancialRequirement):
        outcome, explanation = _judge_financial(requirement, bidders)
    elif isinstance(requirement, ExperienceRequirement):
        outcome, explanation = _judge_experience(requirement, bidders)
    elif requirement.is_met is None:
        outcome, explanation = Outcome.UNKNOWN, "Alguien del equipo debe revisarlo."
    else:
        outcome = _outcome(requirement.is_met)
        explanation = "El equipo confirmó que cumple." if requirement.is_met else "El equipo confirmó que no cumple."
    return Finding(requirement=requirement, outcome=outcome, explanation=explanation)


def _judge_financial(requirement: FinancialRequirement, bidders: Sequence[Bidder]) -> tuple[Outcome, str]:
    missing = [bidder.name for bidder in bidders if bidder.profile.statements is None]
    if missing:
        return Outcome.UNKNOWN, f"Faltan los datos financieros de {', '.join(missing)}."
    statements = _add_up([bidder.profile.statements for bidder in bidders if bidder.profile.statements])
    if exception := _zero_denominator(requirement.indicator, statements):
        return exception

    value = _indicator(requirement.indicator, statements)
    is_maximum = requirement.indicator is Indicator.DEBT
    is_met = value <= requirement.limit if is_maximum else value >= requirement.limit
    rule = "máximo" if is_maximum else "mínimo"
    is_money = requirement.indicator in {Indicator.WORKING_CAPITAL, Indicator.EQUITY}
    show = _pesos if is_money else _ratio
    explanation = f"El indicador es {show(value)} en {statements.year}; piden {rule} {show(requirement.limit)}."
    if len(bidders) > 1:
        explanation += " Sumamos las cuentas de los integrantes. Confirma que el pliego no las pondere."
    return _outcome(is_met), explanation


def _add_up(statements: Sequence[Statements]) -> Statements:
    """A consortium is judged by default on the sum of its members' accounts."""

    def total(name: str) -> Decimal:
        return sum((getattr(item, name) for item in statements), Decimal(0))

    accounts = {name: total(name) for name in Statements.model_fields if name != "year"}
    return Statements(year=min(item.year for item in statements), **accounts)


def _zero_denominator(indicator: Indicator, statements: Statements) -> tuple[Outcome, str] | None:
    """Indicators that cannot be computed. The law leaves the rule to each entity; these are the standard ones."""
    if indicator is Indicator.LIQUIDITY and not statements.current_liabilities:
        return Outcome.MET, "No hay pasivos corrientes, y eso suele habilitar. Confírmalo en el pliego."
    if indicator is Indicator.INTEREST_COVERAGE and not statements.interest_expense:
        if statements.operating_profit < 0:
            return Outcome.NOT_MET, "No hay gastos de intereses, pero la utilidad operacional es negativa."
        return Outcome.MET, "No hay gastos de intereses, y eso suele habilitar. Confírmalo en el pliego."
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


def _judge_experience(requirement: ExperienceRequirement, bidders: Sequence[Bidder]) -> tuple[Outcome, str]:
    """Look for the fewest contracts that reach what the terms ask for that many.

    Only how many contracts each member brings matters: the best ones are always its largest.
    """
    if not any(bidder.profile.contracts for bidder in bidders):
        return Outcome.UNKNOWN, "Faltan los contratos ejecutados."
    usable = [_usable_contracts(requirement, bidder.profile) for bidder in bidders]
    if not any(usable):
        return Outcome.NOT_MET, "Ningún contrato tiene los códigos UNSPSC que piden."

    tiers = sorted(requirement.tiers, key=lambda tier: tier.max_contracts)
    most = tiers[-1].max_contracts
    counts = [range(min(len(contracts), most) + 1) for contracts in usable]
    enough_but_uneven = False
    for brought in sorted(product(*counts), key=sum):
        if not 0 < sum(brought) <= most:
            continue
        tier = next(tier for tier in tiers if sum(brought) <= tier.max_contracts)
        needed = requirement.budget_smmlv * tier.budget_percentage / 100
        chosen = [contracts[:count] for contracts, count in zip(usable, brought, strict=True)]
        proven = [_value(contracts) for contracts in chosen]
        if sum(proven) < needed:
            continue
        if _is_shared_as_required(requirement, bidders, proven, needed):
            names = "; ".join(contract.name for contracts in chosen for contract in contracts)
            return Outcome.MET, (
                f"Suman {_number(sum(proven))} SMMLV y piden {_number(needed)}: {names}. "
                "Confirma que su objeto sea el que exige el pliego."
            )
        enough_but_uneven = True
    if enough_but_uneven:
        return Outcome.NOT_MET, (
            f"La experiencia alcanza, pero no está repartida como piden: un integrante debe aportar al menos el "
            f"{_ratio(requirement.main_member_percentage)} % y cada uno de los demás el "
            f"{_ratio(requirement.other_member_percentage)} %."
        )
    largest = sorted((contract.value_smmlv for contracts in usable for contract in contracts), reverse=True)[:most]
    return Outcome.NOT_MET, f"Los contratos que sirven suman {_number(sum(largest))} SMMLV y no alcanzan lo que piden."


def _usable_contracts(requirement: ExperienceRequirement, profile: CompanyProfile) -> list[PastContract]:
    """The contracts of the right class, largest first."""
    classes = {code[:CLASS_DIGITS] for code in requirement.unspsc_codes}
    return sorted(
        (
            contract
            for contract in profile.contracts
            if not classes or classes & {code[:CLASS_DIGITS] for code in contract.unspsc_codes}
        ),
        key=lambda contract: contract.value_smmlv,
        reverse=True,
    )


def _is_shared_as_required(
    requirement: ExperienceRequirement, bidders: Sequence[Bidder], proven: Sequence[Decimal], needed: Decimal
) -> bool:
    """In a consortium, only one member may bring no experience, and only with a small share."""
    if len(bidders) == 1:
        return True
    newcomers = [bidder for bidder, value in zip(bidders, proven, strict=True) if not value]
    return (
        max(proven) >= needed * requirement.main_member_percentage / 100
        and all(value >= needed * requirement.other_member_percentage / 100 for value in proven if value)
        and len(newcomers) <= 1
        and all(bidder.share <= MAX_NEWCOMER_SHARE for bidder in newcomers)
    )


def _value(contracts: Sequence[PastContract]) -> Decimal:
    return sum((contract.value_smmlv for contract in contracts), Decimal(0))


def _outcome(is_met: bool) -> Outcome:
    return Outcome.MET if is_met else Outcome.NOT_MET


def _ratio(value: Decimal) -> str:
    """Three decimals, so 1.296 is not shown as the 1.30 it does not reach."""
    return f"{value:.3f}".rstrip("0").rstrip(".").replace(".", ",")


def _number(value: Decimal | int) -> str:
    return f"{value:,.0f}".replace(",", ".")


def _pesos(value: Decimal) -> str:
    return f"$ {_number(value)}"
