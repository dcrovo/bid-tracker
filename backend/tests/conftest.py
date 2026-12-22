import pytest
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from bid_tracker.store import Store


@pytest.fixture
def store():
    return Store(create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}))
