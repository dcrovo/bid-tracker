import pytest
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from bid_tracker.accounts import Accounts
from bid_tracker.database import metadata
from bid_tracker.store import Store


@pytest.fixture
def engine():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    metadata.create_all(engine)
    return engine


@pytest.fixture
def store(engine):
    return Store(engine)


@pytest.fixture
def accounts(engine):
    return Accounts(engine)


@pytest.fixture
def workspace(store):
    return store.add_company("Camod")
