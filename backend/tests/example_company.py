"""MADE-UP DATA. This company, its figures and its contracts do not exist."""

from bid_tracker.domain.compliance import CompanyProfile, PastContract, Statements

STATEMENTS = Statements(
    year=2025,
    current_assets=1_300_000_000,
    total_assets=2_000_000_000,
    current_liabilities=1_000_000_000,
    total_liabilities=1_400_000_000,
    operating_profit=60_000_000,
    interest_expense=40_000_000,
)


def contract(name: str, value: int, code: str = "721410") -> PastContract:
    return PastContract(name=f"FICTICIO {name}", client="ENTIDAD FICTICIA", value_smmlv=value, unspsc_codes=(code,))


COMPANY = CompanyProfile(
    statements=STATEMENTS,
    contracts=(contract("Vía", 600), contract("Puente", 500), contract("Andén", 300), contract("Aseo", 9000, "761115")),
)
