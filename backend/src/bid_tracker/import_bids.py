"""Import open bids from SECOP and alert each company. Run on a schedule: python -m bid_tracker.import_bids"""

import logging
from datetime import datetime

from bid_tracker.accounts import Accounts, AlertLevel
from bid_tracker.alerts import Notifier
from bid_tracker.config import open_database, open_notifier
from bid_tracker.domain.matching import rank
from bid_tracker.secop.client import FetchJson, fetch_patiently, open_process_rows
from bid_tracker.secop.mapper import COLOMBIA, to_opportunities
from bid_tracker.store import Store

logger = logging.getLogger(__name__)


def import_bids(store: Store, now: datetime, fetch: FetchJson = fetch_patiently) -> None:
    found = to_opportunities(open_process_rows(now.date(), fetch), now)
    if not found:
        raise RuntimeError("SECOP returned no open bids; keeping the previous import.")
    store.save_import(found, now)
    logger.info("Imported %d open bids", len(found))


def send_alerts(store: Store, accounts: Accounts, notifier: Notifier, now: datetime) -> None:
    """Tell each company about the bids that fit it and arrived since its last alert.

    Each person gets the bids of the level they chose. A company's first run only
    sets the starting point. If sending fails, the next run tries again.
    """
    last_import = store.last_import_at() or now
    for workspace in store.workspaces():
        since = workspace.alerted_at()
        matches = rank(workspace.seen_since(since, now), workspace.settings()) if since else []
        news = {AlertLevel.SECTOR: matches, AlertLevel.FULL_FIT: [match for match in matches if match.is_full]}
        try:
            for level, wanted in news.items():
                recipients = accounts.recipients(workspace.company_id, level)
                if wanted and recipients:
                    notifier.send(workspace.company_name, recipients, wanted)
        except OSError:
            logger.exception("Could not alert company %d", workspace.company_id)
            continue
        workspace.mark_alerted(last_import)
        logger.info("Alerted company %d about %d bids", workspace.company_id, len(matches))


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    engine, now = open_database(), datetime.now(COLOMBIA)
    store = Store(engine)
    import_bids(store, now)
    if notifier := open_notifier():
        send_alerts(store, Accounts(engine), notifier, now)


if __name__ == "__main__":
    main()
