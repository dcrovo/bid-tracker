"""Tell a company about new bids. Other channels only need to implement Notifier."""

import smtplib
from collections.abc import Sequence
from dataclasses import dataclass, field
from email.message import EmailMessage
from typing import Protocol

from bid_tracker import texts
from bid_tracker.domain.models import Match, Stage
from bid_tracker.domain.money import pesos
from bid_tracker.secop.mapper import COLOMBIA

MAX_LISTED = 20
TIMEOUT_SECONDS = 30
STAGE_ADVICE = {
    Stage.DRAFT: texts.ALERT_DRAFT,
    Stage.UNPUBLISHED: texts.ALERT_UNPUBLISHED,
    Stage.INTEREST: texts.ALERT_INTEREST,
}


class Notifier(Protocol):
    def send(self, company: str, recipients: Sequence[str], matches: Sequence[Match]) -> None:
        """Deliver one alert, or raise so it is retried on the next import."""


@dataclass(frozen=True, slots=True)
class EmailNotifier:
    host: str
    port: int
    user: str
    password: str = field(repr=False)
    sender: str
    app_url: str

    def send(self, company: str, recipients: Sequence[str], matches: Sequence[Match]) -> None:
        message = EmailMessage()
        message["Subject"] = subject(company, matches)
        message["From"] = self.sender
        message["To"] = ", ".join(recipients)
        message.set_content(body(matches, self.app_url))
        with smtplib.SMTP(self.host, self.port, timeout=TIMEOUT_SECONDS) as server:
            server.starttls()
            server.login(self.user, self.password)
            server.send_message(message)


def subject(company: str, matches: Sequence[Match]) -> str:
    template = texts.ALERT_SUBJECT_ONE if len(matches) == 1 else texts.ALERT_SUBJECT_MANY
    return template.format(count=len(matches), company=company)


def body(matches: Sequence[Match], app_url: str) -> str:
    sections = [_describe(match) for match in matches[:MAX_LISTED]]
    if len(matches) > MAX_LISTED:
        sections.append(texts.ALERT_MORE.format(count=len(matches) - MAX_LISTED))
    sections.append(texts.ALERT_OPEN_APP.format(url=app_url))
    return "\n\n".join(sections)


def _describe(match: Match) -> str:
    bid = match.opportunity
    value = pesos(bid.estimated_value) if bid.estimated_value else texts.ALERT_NO_VALUE
    lines = [
        " ".join(bid.description.split()),
        texts.ALERT_PLACE.format(entity=bid.entity, department=bid.department),
        texts.ALERT_FACTS.format(
            score=match.score, value=value, deadline=f"{bid.deadline.astimezone(COLOMBIA):%d/%m/%Y %H:%M}"
        ),
        texts.ALERT_LIMITED if bid.is_limited_to_registered else STAGE_ADVICE.get(bid.stage),
        bid.url,
    ]
    return "\n".join(line for line in lines if line)
