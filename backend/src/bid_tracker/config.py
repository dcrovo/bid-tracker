"""Runtime configuration, read from the environment."""

import os

from sqlalchemy import create_engine

from bid_tracker.store import Store

DEVELOPMENT_DATABASE = "sqlite:///io-bid.db"


def open_store() -> Store:
    """Connect to DATABASE_URL, for example postgresql+psycopg://user:password@host/name."""
    return Store(create_engine(os.environ.get("DATABASE_URL", DEVELOPMENT_DATABASE), pool_pre_ping=True))
