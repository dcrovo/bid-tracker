"""Read open processes from the SECOP II dataset on datos.gov.co."""

import json
import logging
import time
from collections.abc import Callable, Iterator
from datetime import date
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from bid_tracker.secop.mapper import Row

PROCESSES_URL = "https://www.datos.gov.co/resource/p6dx-8zbt.json"
PAGE_SIZE = 10_000
TIMEOUT_SECONDS = 60

# Totals over millions of contracts are slow, and SECOP limits how much one client may ask.
PATIENT_TIMEOUT_SECONDS = 240
PATIENT_ATTEMPTS = 4
PAUSE_SECONDS = 60

logger = logging.getLogger(__name__)

FetchJson = Callable[[str], list[Row]]


def fetch_json(url: str, timeout: float = TIMEOUT_SECONDS) -> list[Row]:
    with urlopen(url, timeout=timeout) as response:
        return json.load(response)


def fetch_patiently(url: str) -> list[Row]:
    """For scheduled work, where a late answer is better than none."""
    for attempt in range(1, PATIENT_ATTEMPTS):
        try:
            return fetch_json(url, PATIENT_TIMEOUT_SECONDS)
        except (URLError, TimeoutError) as error:
            logger.warning("SECOP failed on attempt %d: %s", attempt, error)
            time.sleep(PAUSE_SECONDS * attempt)
    return fetch_json(url, PATIENT_TIMEOUT_SECONDS)


def all_rows(url: str, fetch: FetchJson = fetch_json, **query: str) -> Iterator[Row]:
    """Yield every row of a query, page by page. Arguments are Socrata clauses, such as where and group."""
    clauses = {f"${name}": value for name, value in query.items()}
    offset = 0
    while True:
        page = fetch(f"{url}?{urlencode(clauses | {'$limit': PAGE_SIZE, '$offset': offset})}")
        yield from page
        if len(page) < PAGE_SIZE:
            return
        offset += PAGE_SIZE


def open_process_rows(today: date, fetch: FetchJson = fetch_json) -> Iterator[Row]:
    """Yield every process whose deadline is today or later.

    Only about 1,500 are open at once, so matching happens in Python, where
    accents and plurals can be handled, instead of in the remote query.
    """
    where = f"fecha_de_recepcion_de >= '{today.isoformat()}T00:00:00'"
    return all_rows(PROCESSES_URL, fetch, where=where, order=":id")
