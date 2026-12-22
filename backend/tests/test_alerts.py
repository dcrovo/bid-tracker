from dataclasses import replace
from datetime import datetime, timedelta

import pytest

from bid_tracker import alerts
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
    def __init__(self, error=None):
        self.error = error
        self.sent = []

    def send(self, matches):
        if self.error:
            raise self.error
        self.sent.append([item.opportunity.id for item in matches])


@pytest.fixture
def store_with_news(store):
    new = replace(OPPORTUNITY, id="new")
    unrelated = replace(OPPORTUNITY, id="unrelated", title="Pólizas", description="", contract_type="Seguros")
    store.save_import([OPPORTUNITY], NOW)
    store.save_import([OPPORTUNITY, new, unrelated], LATER)
    return store


def test_alerts_once_and_only_about_new_bids_that_fit(store_with_news):
    notifier = FakeNotifier()
    send_alerts(store_with_news, notifier, LATER)
    send_alerts(store_with_news, notifier, LATER)
    assert notifier.sent == [["new"]]


def test_a_failed_alert_is_retried(store_with_news):
    with pytest.raises(OSError):
        send_alerts(store_with_news, FakeNotifier(OSError()), LATER)
    notifier = FakeNotifier()
    send_alerts(store_with_news, notifier, LATER)
    assert notifier.sent == [["new"]]


def test_the_first_import_sends_nothing(store):
    store.save_import([OPPORTUNITY], NOW)
    notifier = FakeNotifier()
    send_alerts(store, notifier, NOW)
    assert notifier.sent == []


def test_message_warns_about_the_interest_deadline():
    text = body([replace(MATCH, opportunity=replace(OPPORTUNITY, stage=Stage.INTEREST))], "https://app.test")
    assert "Requiere manifestar interés" in text
    assert "10/01/2027 00:00" in text
    assert "https://app.test" in text


def test_long_alerts_are_shortened():
    matches = [MATCH] * (MAX_LISTED + 3)
    assert "Y 3 más" in body(matches, "")
    assert subject(matches).startswith("23 licitaciones nuevas")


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
    EmailNotifier("smtp.test", 587, "user", "secret", "bid@app.test", ["a@app.test", "b@app.test"], "").send([MATCH])
    assert calls == ["starttls", "login", "a@app.test, b@app.test"]
