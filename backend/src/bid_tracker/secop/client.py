"""Read open processes from the SECOP II dataset on datos.gov.co."""

import json
from collections.abc import Callable, Iterator
from datetime import date
from urllib.parse import urlencode
from urllib.request import urlopen

from bid_tracker.secop.mapper import Row

PROCESSES_URL = "https://www.datos.gov.co/resource/p6dx-8zbt.json"
PAGE_SIZE = 1000
TIMEOUT_SECONDS = 60

FetchJson = Callable[[str], list[Row]]


def fetch_json(url: str) -> list[Row]:
    with urlopen(url, timeout=TIMEOUT_SECONDS) as response:
        return json.load(response)


def open_process_rows(today: date, fetch: FetchJson = fetch_json) -> Iterator[Row]:
    """Yield every process whose deadline is today or later.

    Only about 1,500 are open at once, so matching happens in Python, where
    accents and plurals can be handled, instead of in the remote query.
    """
    offset = 0
    while True:
        query = {
            "$where": f"fecha_de_recepcion_de >= '{today.isoformat()}T00:00:00'",
            "$order": ":id",
            "$limit": PAGE_SIZE,
            "$offset": offset,
        }
        page = fetch(f"{PROCESSES_URL}?{urlencode(query)}")
        yield from page
        if len(page) < PAGE_SIZE:
            return
        offset += PAGE_SIZE
