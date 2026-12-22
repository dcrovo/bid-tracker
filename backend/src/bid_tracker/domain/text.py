"""Text comparison that ignores case, accents and spacing."""

import re
import unicodedata


def normalize(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text.casefold())
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    return " ".join(without_accents.split())


def contains_term(normalized_text: str, term: str) -> bool:
    """Match whole words, accepting the Spanish plural of the last one."""
    pattern = rf"\b{re.escape(normalize(term))}(?:s|es)?\b"
    return re.search(pattern, normalized_text) is not None
