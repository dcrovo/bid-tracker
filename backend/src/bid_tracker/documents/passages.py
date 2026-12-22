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
        r"|patrimonio (?:demandado|requerido)"
    ),
    Topic.EXPERIENCE: (
        r"experiencia (?:del proponente|exigida|requerida|minima|general|especifica|aportada)"
        r"|clasificador de bienes|unspsc"
    ),
    Topic.RESIDUAL_CAPACITY: r"capacidad residual",
    Topic.GUARANTEE: r"garantia de seriedad",
    Topic.SCHEDULE: r"cronograma del proceso|fecha de cierre|audiencia de",
}
# A single mention is usually a cross reference.
MIN_MENTIONS = 2
# Lines of a table of contents: a title, dots and a page number.
CONTENTS_LINE = re.compile(r"\.{5,} *\d+ *$", re.MULTILINE)
MIN_CONTENTS_LINES = 5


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
    if len(CONTENTS_LINE.findall(page)) >= MIN_CONTENTS_LINES:
        return ()
    text = normalize(page)
    return tuple(topic for topic, pattern in TOPIC_PATTERNS.items() if len(re.findall(pattern, text)) >= MIN_MENTIONS)
