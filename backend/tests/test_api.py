from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from bid_tracker import texts
from bid_tracker.accounts import Accounts
from bid_tracker.api.app import create_app
from bid_tracker.secop.mapper import COLOMBIA
from bid_tracker.store import Store
from tests.example_company import COMPANY
from tests.test_documents import published, word
from tests.test_matching import OPPORTUNITY
from tests.test_rup import rup

NOW = datetime.now(COLOMBIA)
PASSWORD = "una clave larga"


@pytest.fixture
def client(engine, store):
    bid = replace(OPPORTUNITY, estimated_value=None, deadline=NOW + timedelta(days=5))
    insurance = replace(bid, id="insurance", title="Pólizas", description="", contract_type="Seguros")
    store.save_import([bid, insurance], NOW)
    return join(engine, "Camod")


def join(engine, company, list_files=None):
    """Sign in to the API as someone from a new company."""
    invitation = Accounts(engine).invite(Store(engine).add_company(company).company_id, f"ana@{company}.test", NOW)
    client = TestClient(create_app(engine, list_files or (lambda id: [])), base_url="https://testserver")
    assert client.post("/api/invitation", json={"invitation": invitation, "password": PASSWORD}).status_code == 204
    return client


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


def test_everything_needs_a_session(client):
    paths = {
        (method, path.replace("{opportunity_id}", OPPORTUNITY.id).replace("{name}", "a"))
        for path, methods in client.get("/openapi.json").json()["paths"].items()
        for method in methods
        if not path.startswith("/api/invitation")
        and (method, path) not in {("post", "/api/session"), ("delete", "/api/session")}
    }
    client.cookies.clear()
    assert len(paths) >= 12
    assert {client.request(method, path).status_code for method, path in paths} == {401}


def test_shows_who_invites_until_the_invitation_is_used(engine, store):
    invitation = Accounts(engine).invite(store.add_company("Camod").company_id, "ana@camod.test", datetime.now(UTC))
    client = TestClient(create_app(engine), base_url="https://testserver")
    url, body = "/api/invitation/check", {"invitation": invitation}
    assert client.post(url, json=body).json() == {"email": "ana@camod.test", "companyName": "Camod"}
    client.post("/api/invitation", json=body | {"password": PASSWORD})
    assert client.post(url, json=body).status_code == 410


def test_signs_in_and_out(client):
    assert client.get("/api/session").json() == {
        "email": "ana@camod.test",
        "companyName": "Camod",
        "alertLevel": "full_fit",
    }
    assert client.delete("/api/session").status_code == 204
    assert client.get("/api/session").status_code == 401

    assert client.post("/api/session", json={"email": "ana@camod.test", "password": "otra"}).status_code == 401
    response = client.post("/api/session", json={"email": "Ana@camod.test", "password": PASSWORD})
    assert all(flag in response.headers["set-cookie"] for flag in ("HttpOnly", "Secure", "SameSite=strict"))
    assert client.get("/api/session").status_code == 200


def test_a_company_cannot_reach_the_documents_of_another(client, engine):
    other = join(engine, "Otra")
    rut = {"file": ("rut.docx", word("NIT 900"))}
    assert client.post("/api/company/documents", files=rut).status_code == 200
    assert other.get("/api/company/documents").json() == []
    assert other.delete("/api/company/documents/rut.docx").status_code == 404
    assert client.delete("/api/company/documents/rut.docx").status_code == 204


def test_lists_files_and_keeps_the_text_of_bid_documents(engine, client):
    client = join(engine, "Otra", lambda id: [published("Pliego.pdf")])
    url = f"/api/opportunities/{OPPORTUNITY.id}"
    assert client.get(f"{url}/files").json()[0]["kind"] == "terms"

    assert client.post(f"{url}/documents", files={"file": ("a.docx", word("Requisitos"))}).status_code == 200
    [document] = client.get(f"{url}/documents").json()
    assert (document["name"], document["pageCount"], document["hasText"]) == ("a.docx", 1, True)

    assert client.post(f"{url}/documents", files={"file": ("a.rar", b"x")}).status_code == 422
    assert client.post("/api/opportunities/x/documents", files={"file": ("a.docx", word(""))}).status_code == 404


def test_assesses_a_bid_against_the_company_profile(client, engine):
    url = f"/api/opportunities/{OPPORTUNITY.id}"
    terms = word("PLIEGO FICTICIO. Índice de liquidez mayor o igual a 1,3. Capital de trabajo.")
    client.post(f"{url}/documents", files={"file": ("pliego.docx", terms)})
    assert client.get(f"{url}/passages").json() == [{"document": "pliego.docx", "page": 1, "topics": ["financial"]}]

    source = {"document": "pliego.docx", "page": 1, "quote": "liquidez mayor o igual a 1,3"}
    requirement = {"kind": "financial", "indicator": "liquidity", "limit": "1.3", "source": source}
    invented = requirement | {"source": source | {"quote": "liquidez mayor o igual a 1,0"}}
    beyond = requirement | {"source": source | {"page": 9}}
    assert client.put(f"{url}/requirements", json=[requirement, invented, beyond]).status_code == 204

    def outcomes(someone):
        return [finding["outcome"] for finding in someone.get(f"{url}/assessment").json()["findings"]]

    assert outcomes(client) == ["unknown"] * 3
    profile = COMPANY.model_dump(mode="json", by_alias=True)
    assert client.put("/api/company/profile", json=profile).json() == profile
    assert outcomes(client) == ["met", "unknown", "unknown"]

    other = join(engine, "Otra")
    assert other.get("/api/company/profile").json() == {"statements": None, "contracts": []}
    assert outcomes(other) == []


def test_each_person_changes_their_own_alerts(client):
    assert client.put("/api/session/alerts", json={"alertLevel": "none"}).status_code == 204
    assert client.get("/api/session").json()["alertLevel"] == "none"
    assert client.put("/api/session/alerts", json={"alertLevel": "often"}).status_code == 422


def test_assesses_a_consortium_with_a_partner(client, engine):
    url = f"/api/opportunities/{OPPORTUNITY.id}"
    client.put(f"{url}/requirements", json=[{"kind": "financial", "indicator": "liquidity", "limit": "1.3"}])
    profile = COMPANY.model_dump(mode="json", by_alias=True)
    client.put("/api/company/profile", json=profile)
    consortium = {"partners": [{"name": "Socia", "share": "30"}]}
    assert client.put(f"{url}/consortium", json=consortium).status_code == 404

    assert client.put("/api/company/partners/Socia", json=profile).status_code == 204
    assert client.put(f"{url}/consortium", json=consortium).status_code == 204
    assert client.get(f"{url}/consortium").json() == consortium
    assert texts.ACCOUNTS_ADDED_UP in client.get(f"{url}/assessment").json()["findings"][0]["explanation"]

    other = join(engine, "Otra")
    assert other.get("/api/company/partners").json() == {}
    assert other.get(f"{url}/consortium").json() == {"partners": []}
    assert client.delete("/api/company/partners/Socia").status_code == 204
    assert client.get(f"{url}/assessment").json()["outcome"] == "unknown"


def test_market_shows_the_bids_behind_a_total(client):
    [group] = client.get("/api/market/entity").json()
    bids = client.get("/api/market/bids", params={"entity": group["key"]}).json()
    assert len(bids) == group["open"]["bids"] == 2
    assert {bid["url"] for bid in bids} == {OPPORTUNITY.url}
    assert not any(bid["valueWarning"] for bid in bids)


def test_market_says_when_there_are_no_plans_yet(client):
    assert client.get("/api/market/planned").json() == {"coverage": None, "purchases": []}


def test_reads_a_rup_without_saving_it(client):
    not_a_rup = {"file": ("rup.docx", word("Otro documento"))}
    response = client.post("/api/company/rup", files=not_a_rup)
    assert (response.status_code, response.json()["detail"]) == (422, texts.RUP_UNREADABLE)
    certificate = {"file": ("rup.docx", word("\n".join(rup())))}
    assert len(client.post("/api/company/rup", files=certificate).json()["contracts"]) == 2
    assert client.get("/api/company/profile").json()["contracts"] == []
