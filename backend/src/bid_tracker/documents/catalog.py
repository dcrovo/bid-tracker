"""The files an entity published for a bid, sorted by how much they matter."""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from enum import StrEnum

from bid_tracker.domain.text import normalize


class FileKind(StrEnum):
    """In reading order. Everything before OTHER is needed to evaluate a bid."""

    TERMS = "terms"
    ADDENDUM = "addendum"
    EXPERIENCE = "experience"
    FINANCIAL = "financial"
    STUDIES = "studies"
    BUDGET = "budget"
    TECHNICAL = "technical"
    OTHER = "other"


READING_ORDER = list(FileKind)

# The first match wins, so specific names come before general ones.
KIND_PATTERNS = (
    (FileKind.ADDENDUM, r"\badenda"),
    (FileKind.EXPERIENCE, r"\bexperiencia"),
    (FileKind.FINANCIAL, r"\bindicadores financ|\bindfin|\bcapacidad financ"),
    (FileKind.TERMS, r"\bpliego|\bdocumento base|\binvitacion publica|\bcondiciones definitiv"),
    (FileKind.STUDIES, r"\bestudios? previo|\bestudios y documentos previos"),
    (FileKind.BUDGET, r"\bpresupuesto"),
    (FileKind.TECHNICAL, r"\banexo tecnico|\bespecificaciones tecnicas"),
)


@dataclass(frozen=True, slots=True)
class PublishedFile:
    id: str
    name: str
    size: int
    uploaded_on: date
    url: str

    @property
    def kind(self) -> FileKind:
        name = " ".join(re.split(r"[\W_]+", normalize(self.name)))
        return next((kind for kind, pattern in KIND_PATTERNS if re.search(pattern, name)), FileKind.OTHER)


def organize(files: Iterable[PublishedFile]) -> list[PublishedFile]:
    """Drop repeated uploads, keeping the newest, and sort by reading order."""
    newest_first = sorted(files, key=lambda file: file.uploaded_on, reverse=True)
    unique: dict[tuple[str, int], PublishedFile] = {}
    for file in newest_first:
        unique.setdefault((file.name, file.size), file)
    return sorted(unique.values(), key=lambda file: READING_ORDER.index(file.kind))
