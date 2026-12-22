"""Tables. PostgreSQL in production; SQLite for development and tests.

Opportunities are public and shared. Everything else belongs to one company.
"""

from datetime import UTC, datetime

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, MetaData, String, Table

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
