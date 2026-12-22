from decimal import Decimal

import pytest
from pydantic import ValidationError

from bid_tracker.domain.compliance import (
    CompanyProfile,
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
from tests.example_company import COMPANY, STATEMENTS

MET, NOT_MET, UNKNOWN = Outcome.MET, Outcome.NOT_MET, Outcome.UNKNOWN
# Few contracts need a smaller total than many, as in the standard documents.
TIERS = tuple(ExperienceTier(max_contracts=n, budget_percentage=p) for n, p in ((2, 75), (4, 120), (5, 150)))


def judge(requirement, company=COMPANY, is_quoted=True):
    [finding] = assess([requirement], company, lambda source: is_quoted).findings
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
        return assess(requirements, COMPANY, lambda source: True).outcome

    assert overall(met) is MET
    assert overall(met, doubt) is UNKNOWN
    assert overall(met, doubt, failed) is NOT_MET
    assert overall() is UNKNOWN


def test_rejects_codes_that_are_not_unspsc():
    with pytest.raises(ValidationError):
        PastContract(name="x", client="x", value_smmlv=1, unspsc_codes=("7214",))
