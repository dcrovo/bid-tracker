from dataclasses import replace
from datetime import datetime, timedelta

import pytest

from bid_tracker import alerts, texts
from bid_tracker.accounts import AlertLevel
from bid_tracker.alerts import MAX_LISTED, EmailNotifier, body, subject
from bid_tracker.domain.matching import match
from bid_tracker.domain.models import Stage
from bid_tracker.import_bids import send_alerts
from bid_tracker.secop.mapper import COLOMBIA
from tests.test_matching import OPPORTUNITY, SETTINGS

NOW = datetime(2026, 12, 22, 13, tzinfo=COLOMBIA)
LATER = NOW + timedelta(days=1)
MATCH = match(OPPORTUNITY, SETTINGS)


class FakeNotifier:
    def __init__(self, failing_company=None):
        self.failing_company = failing_company
        self.sent = []

    def send(self, company, recipients, matches):
        if company == self.failing_company:
            raise OSError
        self.sent.append((company, recipients, [item.opportunity.id for item in matches]))


@pytest.fixture
def alert(store, accounts):
    """Run the alerts and return what was sent."""

    def run(failing_company=None):
        notifier = FakeNotifier(failing_company)
        send_alerts(store, accounts, notifier, LATER)
        return notifier.sent

    return run


@pytest.fixture
def news(store, accounts, alert):
    """Two companies, one of which looks for something else, and a second import with a new bid."""
    for name, keywords in (("Camod", SETTINGS.keywords), ("Otra", ("pólizas",))):
        workspace = store.add_company(name)
        workspace.save_settings(replace(SETTINGS, contract_types=(), keywords=keywords, excluded_keywords=()))
        accounts.accept(accounts.invite(workspace.company_id, f"{name}@app.test", NOW), "a long password", NOW)
    store.save_import([OPPORTUNITY], NOW)
    assert alert() == []
    insurance = replace(OPPORTUNITY, id="insurance", title="Pólizas", description="", contract_type="Seguros")
    store.save_import([OPPORTUNITY, replace(OPPORTUNITY, id="new"), insurance], LATER)


CAMOD_ALERT = ("Camod", ["camod@app.test"], ["new"])
OTHER_ALERT = ("Otra", ["otra@app.test"], ["insurance"])


def test_each_company_hears_once_about_the_bids_that_fit_it(news, alert):
    assert alert() == [CAMOD_ALERT, OTHER_ALERT]
    assert alert() == []


def test_a_failed_alert_is_retried_without_holding_back_other_companies(news, alert):
    assert alert(failing_company="Camod") == [OTHER_ALERT]
    assert alert() == [CAMOD_ALERT]


def test_message_warns_about_the_interest_deadline():
    text = body([replace(MATCH, opportunity=replace(OPPORTUNITY, stage=Stage.INTEREST))], "https://app.test")
    assert texts.ALERT_INTEREST in text
    assert "10/01/2027 00:00" in text
    assert "https://app.test" in text


def test_long_alerts_are_shortened():
    matches = [MATCH] * (MAX_LISTED + 3)
    assert texts.ALERT_MORE.format(count=3) in body(matches, "")
    assert subject("Camod", matches).startswith("23 licitaciones nuevas")


def test_email_is_encrypted_before_login(monkeypatch):
    calls = []

    class FakeSmtp:
        def __init__(self, *args, **kwargs): ...
        def __enter__(self):
            return self

        def __exit__(self, *args): ...
        def starttls(self):
            calls.append("starttls")

        def login(self, user, password):
            calls.append("login")

        def send_message(self, message):
            calls.append(message["To"])

    monkeypatch.setattr(alerts.smtplib, "SMTP", FakeSmtp)
    EmailNotifier("smtp.test", 587, "user", "secret", "bid@app.test", "").send(
        "Camod", ["a@app.test", "b@app.test"], [MATCH]
    )
    assert calls == ["starttls", "login", "a@app.test, b@app.test"]


def test_each_person_chooses_which_bids_to_hear_about(store, accounts, alert):
    workspace = store.add_company("Camod")
    workspace.save_settings(SETTINGS)
    for level in AlertLevel:
        invitation = accounts.invite(workspace.company_id, f"{level}@app.test", NOW)
        user = accounts.user_of(accounts.accept(invitation, "a long password", NOW), NOW)
        assert user.alert_level is AlertLevel.FULL_FIT
        accounts.choose_alerts(user.id, level)
    store.save_import([OPPORTUNITY], NOW)
    alert()
    news = [replace(OPPORTUNITY, id="full"), replace(OPPORTUNITY, id="partial", department="Meta")]
    store.save_import([OPPORTUNITY, *news], LATER)
    assert alert() == [
        ("Camod", ["sector@app.test"], ["full", "partial"]),
        ("Camod", ["full_fit@app.test"], ["full"]),
    ]
