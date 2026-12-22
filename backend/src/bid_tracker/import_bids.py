"""Import open bids from SECOP and alert the team. Run on a schedule: python -m bid_tracker.import_bids"""

import logging
from datetime import datetime

from bid_tracker.alerts import Notifier
from bid_tracker.config import open_notifier, open_store
from bid_tracker.domain.matching import rank
from bid_tracker.secop.client import FetchJson, fetch_json, open_process_rows
from bid_tracker.secop.mapper import COLOMBIA, to_opportunities
from bid_tracker.store import Store

logger = logging.getLogger(__name__)


def import_bids(store: Store, now: datetime, fetch: FetchJson = fetch_json) -> None:
    found = to_opportunities(open_process_rows(now.date(), fetch), now)
    if not found:
        raise RuntimeError("SECOP returned no open bids; keeping the previous import.")
    store.save_import(found, now)
    logger.info("Imported %d open bids", len(found))


def send_alerts(store: Store, notifier: Notifier, now: datetime) -> None:
    """Send one alert with every pending bid that fits. If sending fails, they stay pending."""
    matches = rank(store.pending_alerts(now), store.settings())
    if matches:
        notifier.send(matches)
    store.clear_pending_alerts()
    logger.info("Alerted the team about %d bids", len(matches))


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    store, now = open_store(), datetime.now(COLOMBIA)
    import_bids(store, now)
    if notifier := open_notifier():
        send_alerts(store, notifier, now)


if __name__ == "__main__":
    main()
