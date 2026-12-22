from dataclasses import replace
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from bid_tracker.api.app import create_app
from bid_tracker.catalog import Snapshot
from bid_tracker.secop.mapper import COLOMBIA
from tests.test_matching import OPPORTUNITY


def test_dashboard_returns_ranked_open_matches():
    now = datetime.now(COLOMBIA)
    open_bid = replace(OPPORTUNITY, estimated_value=None, deadline=now + timedelta(days=5))
    other_sector = replace(open_bid, id="other", title="Pólizas", description="", contract_type="Seguros")
    expired = replace(open_bid, id="expired", deadline=now - timedelta(minutes=1))

    with TestClient(create_app(lambda: Snapshot((open_bid, other_sector, expired), now))) as client:
        body = client.get("/api/dashboard").json()

    assert body["openCount"] == 2
    assert [match["opportunity"]["id"] for match in body["matches"]] == [open_bid.id]
    assert body["matches"][0]["score"] == 80
    assert body["matches"][0]["opportunity"]["estimatedValue"] is None
