"""Rebuild the market totals from SECOP's contracts. Run weekly: python -m bid_tracker.import_market"""

import logging
from datetime import datetime

from bid_tracker.config import open_database
from bid_tracker.market import Market
from bid_tracker.secop.client import FetchJson, fetch_patiently
from bid_tracker.secop.contracts import Total, TotalKey, contract_entities, contract_totals
from bid_tracker.secop.mapper import COLOMBIA

logger = logging.getLogger(__name__)

# This year and the two before it.
PREVIOUS_YEARS = 2


def import_market(market: Market, now: datetime, fetch: FetchJson = fetch_patiently) -> None:
    first_year = now.year - PREVIOUS_YEARS
    entities = list(contract_entities(first_year, fetch))
    totals: dict[TotalKey, Total] = {}
    for year in range(first_year, now.year + 1):
        totals.update(contract_totals(year, fetch))
        logger.info("Added up %d", year)
    if not entities or not totals:
        raise RuntimeError("SECOP returned no contracts; keeping the previous totals.")
    market.replace(entities, totals)
    logger.info("Saved %d totals for %d entities", len(totals), len(entities))


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    import_market(Market(open_database()), datetime.now(COLOMBIA))


if __name__ == "__main__":
    main()
