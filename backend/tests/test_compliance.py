from decimal import Decimal

import pytest
from pydantic import ValidationError

from bid_tracker.domain.compliance import (
    Bidder,
    CompanyProfile,
    Consortium,
    ExperienceRequirement,
    ExperienceTier,
    FinancialRequirement,
    OtherRequirement,
    PastContract,
    Source,
    assess,
    is_on_page,
)
from bid_tracker.domain.models import Outcome
from tests.example_company import COMPANY, STATEMENTS, contract

MET, NOT_MET, UNKNOWN = Outcome.MET, Outcome.NOT_MET, Outcome.UNKNOWN
# Few contracts need a smaller total than many, as in the standard documents.
TIERS = tuple(ExperienceTier(max_contracts=n, budget_percentage=p) for n, p in ((2, 75), (4, 120), (5, 150)))


def judge(requirement, company=COMPANY, is_quoted=True):
    [finding] = assess([requirement], [Bidder("Una", Decimal(100), company)], lambda source: is_quoted).findings
    return finding


def financial(indicator, limit, **figures):
    company = CompanyProfile(statements=STATEMENTS.model_copy(update=figures))
    return judge(FinancialRequirement(indicator=indicator, limit=limit), company).outcome


def experience(budget, codes=("72141000",)):
    return judge(ExperienceRequirement(budget_smmlv=budget, tiers=TIERS, unspsc_codes=codes))


@pytest.mark.parametrize(
    ("indicator", "exact", "too_strict"),
    [
        ("liquidity", "1.3", "1.31"),
        ("debt", "0.70", "0.69"),
        ("interest_coverage", "1.5", "1.51"),
        ("return_on_equity", "0.10", "0.11"),
        ("return_on_assets", "0.03", "0.031"),
        ("working_capital", "300000000", "300000001"),
        ("equity", "600000000", "600000001"),
    ],
)
def test_the_exact_limit_is_enough(indicator, exact, too_strict):
    assert financial(indicator, exact) is MET
    assert financial(indicator, too_strict) is NOT_MET


def test_only_the_share_of_a_consortium_counts():
    company = CompanyProfile(contracts=[contract("Vía", 1000).model_copy(update={"share": Decimal(40)})])
    requirement = ExperienceRequirement(
        budget_smmlv=400, tiers=[ExperienceTier(max_contracts=1, budget_percentage=100)]
    )
    assert judge(requirement, company).outcome is MET
    assert judge(requirement.model_copy(update={"budget_smmlv": Decimal(401)}), company).outcome is NOT_MET


def test_a_value_just_under_the_limit_is_not_rounded_up():
    company = CompanyProfile(statements=STATEMENTS.model_copy(update={"current_assets": Decimal(1_296_000_000)}))
    finding = judge(FinancialRequirement(indicator="liquidity", limit="1.3"), company)
    assert finding.outcome is NOT_MET
    assert "1,296" in finding.explanation


def test_indicators_that_cannot_be_computed():
    assert financial("liquidity", 1, current_liabilities=Decimal(0)) is MET
    assert financial("interest_coverage", 1, interest_expense=Decimal(0)) is MET
    assert financial("interest_coverage", 1, interest_expense=Decimal(0), operating_profit=Decimal(-1)) is NOT_MET
    # Losses over negative equity would look like a good return.
    assert financial("return_on_equity", 0, total_liabilities=Decimal(3e9), operating_profit=Decimal(-1)) is UNKNOWN
    assert financial("debt", 1, total_assets=Decimal(0)) is UNKNOWN


@pytest.mark.parametrize(
    ("budget", "outcome"),
    [
        (800, MET),  # one contract: 600 of 600
        (1466, MET),  # two contracts: 1100 of 1099.5
        (1467, NOT_MET),  # two reach 1100 of 1100.25, and three reach 1400 of 1760.4
    ],
)
def test_experience_uses_the_best_group_of_contracts(budget, outcome):
    assert experience(budget).outcome is outcome


def test_experience_only_counts_the_right_codes():
    assert "Aseo" not in experience(800).explanation
    assert experience(800, codes=("951215",)).outcome is NOT_MET
    assert "Aseo" in experience(8000, codes=()).explanation


def test_missing_company_data_is_a_doubt_not_a_failure():
    for requirement in (
        FinancialRequirement(indicator="debt", limit=1),
        ExperienceRequirement(budget_smmlv=1, tiers=TIERS),
        OtherRequirement(description="Garantía de seriedad"),
    ):
        assert judge(requirement, CompanyProfile()).outcome is UNKNOWN


def test_a_requirement_with_a_wrong_quote_is_not_trusted():
    source = Source(document="pliego.pdf", page=3, quote="Endeudamiento menor o igual a 0,70")
    requirement = FinancialRequirement(indicator="debt", limit="0.7", source=source)
    assert judge(requirement).outcome is MET
    assert judge(requirement, is_quoted=False).outcome is UNKNOWN


def test_quotes_ignore_line_breaks_case_and_accents():
    assert is_on_page("índice de liquidez  1,3", "El ÍNDICE DE\nLIQUIDEZ 1,3 o más")
    assert not is_on_page("liquidez 1,2", "liquidez 1,3")


def test_one_failure_fails_and_one_doubt_leaves_doubt():
    met, failed, doubt = (OtherRequirement(description="x", is_met=value) for value in (True, False, None))

    def overall(*requirements):
        return assess(requirements, [Bidder("Una", Decimal(100), COMPANY)], lambda source: True).outcome

    assert overall(met) is MET
    assert overall(met, doubt) is UNKNOWN
    assert overall(met, doubt, failed) is NOT_MET
    assert overall() is UNKNOWN


def test_rejects_codes_that_are_not_unspsc():
    with pytest.raises(ValidationError):
        PastContract(name="x", client="x", value_smmlv=1, unspsc_codes=("7214",))


def together(requirement, *members):
    """Judge a consortium given as (share, profile) pairs."""
    bidders = [Bidder(f"Integrante {n}", Decimal(share), profile) for n, (share, profile) in enumerate(members)]
    [finding] = assess([requirement], bidders, lambda source: True).findings
    return finding


def proving(*values):
    return CompanyProfile(contracts=tuple(contract(f"Obra {value}", value) for value in values))


def test_a_consortium_is_judged_on_the_sum_of_its_accounts():
    strong = CompanyProfile(statements=STATEMENTS.model_copy(update={"current_assets": Decimal(2_700_000_000)}))
    # (1300 + 2700) / (1000 + 1000), whatever the shares.
    liquidity = FinancialRequirement(indicator="liquidity", limit="2")
    assert together(liquidity, (90, COMPANY), (10, strong)).outcome is MET
    working_capital = FinancialRequirement(indicator="working_capital", limit="2000000000")
    assert together(working_capital, (90, COMPANY), (10, strong)).outcome is MET
    unknown = together(liquidity, (90, COMPANY), (10, CompanyProfile()))
    assert unknown.outcome is UNKNOWN
    assert "Integrante 1" in unknown.explanation


@pytest.mark.parametrize(
    ("members", "outcome"),
    [
        (((60, proving(500)), (40, proving(250))), MET),  # 750 of 750, one with more than half
        (((60, proving(730)), (40, proving(30))), NOT_MET),  # the second brings 4 %
        (((90, proving(800)), (10, proving())), MET),  # one newcomer with a small share
        (((80, proving(800)), (20, proving())), NOT_MET),  # its share is too large
        (((80, proving(800)), (10, proving()), (10, proving())), NOT_MET),  # two newcomers
        (((60, proving(300, 300)), (40, proving(300, 300))), MET),  # four contracts, half each
        (((40, proving(420)), (30, proving(420)), (30, proving(420))), NOT_MET),  # nobody brings half
    ],
)
def test_a_consortium_shares_experience_as_required(members, outcome):
    assert together(ExperienceRequirement(budget_smmlv=1000, tiers=TIERS), *members).outcome is outcome


def test_consortium_shares_must_leave_a_part_for_the_company():
    assert Consortium(partners=({"name": "Socia", "share": "30"},)).own_share == 70
    for shares in ((60, 40), (30, 30)):
        with pytest.raises(ValidationError):
            Consortium(partners=[{"name": "Socia", "share": share} for share in shares])
