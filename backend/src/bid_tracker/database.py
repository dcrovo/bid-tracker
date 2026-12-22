"""Tables. PostgreSQL in production; SQLite for development and tests.

Opportunities and market totals are public and shared. Everything else belongs to one company.
"""

from datetime import UTC, datetime

from sqlalchemy import JSON, BigInteger, Boolean, Column, DateTime, ForeignKey, Integer, MetaData, String, Table

metadata = MetaData()

opportunities = Table(
    "opportunities",
    metadata,
    Column("id", String, primary_key=True),
    Column("deadline", DateTime(timezone=True), nullable=False, index=True),
    Column("first_seen_at", DateTime(timezone=True), nullable=False),
    Column("last_seen_at", DateTime(timezone=True), nullable=False, index=True),
    Column("data", JSON, nullable=False),
)
market_entities = Table(
    "market_entities",
    metadata,
    Column("code", String, primary_key=True),
    Column("name", String, nullable=False),
    Column("tax_id", String, nullable=False),
    Column("department", String, nullable=False, index=True),
    Column("city", String, nullable=False),
)
market_totals = Table(
    "market_totals",
    metadata,
    Column("entity_code", ForeignKey("market_entities.code"), primary_key=True),
    Column("year", Integer, primary_key=True),
    Column("contract_type", String, primary_key=True),
    Column("value", BigInteger, nullable=False),
    Column("contracts", Integer, nullable=False),
    Column("doubtful_contracts", Integer, nullable=False),
)
purchase_plans = Table(
    "purchase_plans",
    metadata,
    Column("entity_code", String, primary_key=True),
    Column("year", Integer, primary_key=True),
    Column("menor_cuantia_limit", BigInteger),
)
planned_purchases = Table(
    "planned_purchases",
    metadata,
    Column("id", String, primary_key=True),
    Column("year", Integer, nullable=False),
    Column("month", Integer),
    Column("entity_code", String, nullable=False, index=True),
    Column("entity", String, nullable=False),
    Column("department", String, nullable=False, index=True),
    Column("description", String, nullable=False),
    Column("modality", String, nullable=False),
    Column("contract_type", String, nullable=False),
    Column("value", BigInteger),
    Column("value_warning", String),
    Column("is_value_doubtful", Boolean, nullable=False),
)
companies = Table(
    "companies",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False, unique=True),
    Column("settings", JSON),
    Column("profile", JSON),
    Column("alerted_at", DateTime(timezone=True)),
)
users = Table(
    "users",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("company_id", ForeignKey("companies.id"), nullable=False, index=True),
    Column("email", String, nullable=False, unique=True),
    Column("password_hash", String),
    Column("failed_sign_ins", Integer, nullable=False, default=0),
    Column("alert_level", String, nullable=False, default="full_fit"),
    Column("locked_until", DateTime(timezone=True)),
)
access_tokens = Table(
    "access_tokens",
    metadata,
    Column("token_hash", String, primary_key=True),
    Column("user_id", ForeignKey("users.id"), nullable=False, index=True),
    Column("purpose", String, nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
)
decisions = Table(
    "decisions",
    metadata,
    Column("company_id", ForeignKey("companies.id"), primary_key=True),
    Column("opportunity_id", ForeignKey("opportunities.id"), primary_key=True),
    Column("decision", String, nullable=False),
)
partners = Table(
    "partners",
    metadata,
    Column("company_id", ForeignKey("companies.id"), primary_key=True),
    Column("name", String, primary_key=True),
    Column("profile", JSON, nullable=False),
)
consortiums = Table(
    "consortiums",
    metadata,
    Column("company_id", ForeignKey("companies.id"), primary_key=True),
    Column("opportunity_id", ForeignKey("opportunities.id"), primary_key=True),
    Column("data", JSON, nullable=False),
)
requirements = Table(
    "requirements",
    metadata,
    Column("company_id", ForeignKey("companies.id"), primary_key=True),
    Column("opportunity_id", ForeignKey("opportunities.id"), primary_key=True),
    Column("data", JSON, nullable=False),
)
documents = Table(
    "documents",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("company_id", ForeignKey("companies.id"), nullable=False, index=True),
    # Empty for the company's own papers, such as its RUT and RUP.
    Column("opportunity_id", ForeignKey("opportunities.id"), index=True),
    Column("name", String, nullable=False),
    Column("size", Integer, nullable=False),
    Column("pages", JSON, nullable=False),
)


def as_utc(value: datetime | None) -> datetime | None:
    """SQLite drops the time zone; everything is stored in UTC."""
    return value.replace(tzinfo=UTC) if value and value.tzinfo is None else value
