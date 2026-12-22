"""Import open bids from SECOP. Run on a schedule: python -m bid_tracker.import_bids"""

import logging
from datetime import datetime

from bid_tracker.config import open_store
from bid_tracker.domain.matching import rank
from bid_tracker.domain.models import Match
from bid_tracker.secop.client import FetchJson, fetch_json, open_process_rows
from bid_tracker.secop.mapper import COLOMBIA, to_opportunities
from bid_tracker.store import Store

logger = logging.getLogger(__name__)


def import_bids(store: Store, now: datetime, fetch: FetchJson = fetch_json) -> list[Match]:
    """Save the current open bids and return the new ones that fit the company."""
    found = to_opportunities(open_process_rows(now.date(), fetch), now)
    if not found:
        raise RuntimeError("SECOP returned no open bids; keeping the previous import.")
    new = store.save_import(found, now)
    matches = rank(new, store.settings())
    logger.info("Imported %d open bids: %d new, %d of them in the company's sector", len(found), len(new), len(matches))
    return matches


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    import_bids(open_store(), datetime.now(COLOMBIA))
