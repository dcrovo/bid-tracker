from dataclasses import replace
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from bid_tracker.api.app import create_app
from bid_tracker.secop.mapper import COLOMBIA
from tests.test_matching import OPPORTUNITY


@pytest.fixture
def client(store):
    now = datetime.now(COLOMBIA)
    bid = replace(OPPORTUNITY, estimated_value=None, deadline=now + timedelta(days=5))
    insurance = replace(bid, id="insurance", title="Pólizas", description="", contract_type="Seguros")
    store.save_import([bid, insurance], now)
    return TestClient(create_app(store))


def matches(client):
    return client.get("/api/dashboard").json()["matches"]


def test_dashboard_returns_only_the_company_sector(client):
    body = client.get("/api/dashboard").json()
    assert body["openCount"] == 2
    [match] = body["matches"]
    assert (match["opportunity"]["id"], match["score"], match["decision"]) == (OPPORTUNITY.id, 80, None)


def test_saved_settings_change_the_matches(client):
    settings = client.get("/api/settings").json() | {"contractTypes": ["Seguros"], "keywords": []}
    assert client.put("/api/settings", json=settings).status_code == 200
    assert client.get("/api/settings").json() == settings
    assert [match["opportunity"]["id"] for match in matches(client)] == ["insurance"]


def test_rejects_settings_that_cannot_match(client):
    settings = client.get("/api/settings").json() | {"contractTypes": [], "keywords": []}
    assert client.put("/api/settings", json=settings).status_code == 422


def test_records_decisions(client):
    url = "/api/opportunities/{}/decision"
    assert client.put(url.format(OPPORTUNITY.id), json={"decision": "interested"}).status_code == 204
    assert matches(client)[0]["decision"] == "interested"
    assert client.put(url.format("missing"), json={"decision": None}).status_code == 404
    assert client.put(url.format(OPPORTUNITY.id), json={"decision": "maybe"}).status_code == 422
