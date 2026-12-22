"""Find the pages that state requirements, so nobody has to read the whole document."""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum

from bid_tracker.documents.reader import ReadDocument
from bid_tracker.domain.text import normalize


class Topic(StrEnum):
    FINANCIAL = "financial"
    EXPERIENCE = "experience"
    RESIDUAL_CAPACITY = "residual_capacity"
    GUARANTEE = "guarantee"
    SCHEDULE = "schedule"


TOPIC_PATTERNS = {
    Topic.FINANCIAL: (
        r"indice de liquidez|nivel de endeudamiento|cobertura de interes|capital de trabajo|rentabilidad (?:del|sobre)"
    ),
    Topic.EXPERIENCE: r"experiencia (?:del proponente|exigida|requerida|minima)|clasificador de bienes|unspsc",
    Topic.RESIDUAL_CAPACITY: r"capacidad residual",
    Topic.GUARANTEE: r"garantia de seriedad",
    Topic.SCHEDULE: r"cronograma del proceso|fecha de cierre|audiencia de",
}
# A single mention is usually a cross reference or the table of contents.
MIN_MENTIONS = 2


@dataclass(frozen=True, slots=True)
class Passage:
    document: str
    page: int
    topics: tuple[Topic, ...]


def find_passages(documents: Iterable[ReadDocument]) -> list[Passage]:
    return [
        Passage(document.name, number, topics)
        for document in documents
        for number, text in enumerate(document.pages, start=1)
        if (topics := _topics(text))
    ]


def _topics(page: str) -> tuple[Topic, ...]:
    text = normalize(page)
    return tuple(topic for topic, pattern in TOPIC_PATTERNS.items() if len(re.findall(pattern, text)) >= MIN_MENTIONS)
