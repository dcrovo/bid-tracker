"""Tell a company about new bids. Other channels only need to implement Notifier."""

import smtplib
from collections.abc import Sequence
from dataclasses import dataclass, field
from email.message import EmailMessage
from typing import Protocol

from bid_tracker.domain.models import Match, Stage
from bid_tracker.domain.money import pesos
from bid_tracker.secop.mapper import COLOMBIA

MAX_LISTED = 20
TIMEOUT_SECONDS = 30
STAGE_ADVICE = {
    Stage.DRAFT: "Borrador: la fecha es para comentarios. Buen momento para prepararse.",
    Stage.UNPUBLISHED: "La entidad aún no lo publica. Confirma en SECOP cuándo abre.",
    Stage.INTEREST: "Requiere manifestar interés; ese plazo cierra antes. Confirma la fecha en SECOP.",
}
LIMITED_ADVICE = "Solo pueden ofertar las empresas que manifestaron interés a tiempo."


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
    noun = "licitación nueva" if len(matches) == 1 else "licitaciones nuevas"
    return f"{len(matches)} {noun} para {company}"


def body(matches: Sequence[Match], app_url: str) -> str:
    sections = [_describe(match) for match in matches[:MAX_LISTED]]
    if len(matches) > MAX_LISTED:
        sections.append(f"Y {len(matches) - MAX_LISTED} más en IO Bid.")
    sections.append(f"Abrir IO Bid: {app_url}")
    return "\n\n".join(sections)


def _describe(match: Match) -> str:
    bid = match.opportunity
    value = pesos(bid.estimated_value) if bid.estimated_value else "Cuantía sin publicar"
    lines = [
        " ".join(bid.description.split()),
        f"{bid.entity}, {bid.department}",
        f"Encaje {match.score} de 100. {value}. Fecha límite: {bid.deadline.astimezone(COLOMBIA):%d/%m/%Y %H:%M}",
        LIMITED_ADVICE if bid.is_limited_to_registered else STAGE_ADVICE.get(bid.stage),
        bid.url,
    ]
    return "\n".join(line for line in lines if line)
