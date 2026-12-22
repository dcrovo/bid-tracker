"""Rebuild the market from SECOP's contracts and purchase plans. Run weekly: python -m bid_tracker.import_market"""

import logging
from datetime import datetime

from bid_tracker.config import open_database
from bid_tracker.market import Market
from bid_tracker.secop.client import FetchJson, fetch_patiently
from bid_tracker.secop.contracts import Total, TotalKey, contract_entities, contract_totals
from bid_tracker.secop.mapper import COLOMBIA
from bid_tracker.secop.plans import planned_purchases, plans

logger = logging.getLogger(__name__)

# This year and the two before it.
PREVIOUS_YEARS = 2
# Entities start publishing the plan of the next year around this month.
NEXT_PLAN_MONTH = 11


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


def import_plans(market: Market, now: datetime, fetch: FetchJson = fetch_patiently) -> None:
    """Read what is still ahead. The plans of the year before give the limits of entities without a new plan."""
    is_next_year = now.month >= NEXT_PLAN_MONTH
    year = now.year + is_next_year
    current = list(plans(year, fetch))
    if not current:
        raise RuntimeError("SECOP returned no purchase plans; keeping the previous ones.")
    ahead = [
        purchase
        for purchase in planned_purchases(year, fetch)
        if is_next_year or purchase.month is None or purchase.month >= now.month
    ]
    market.replace_plans([*plans(year - 1, fetch), *current], ahead)
    logger.info("Saved %d planned purchases of %d entities for %d", len(ahead), len(current), year)


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    market, now = Market(open_database()), datetime.now(COLOMBIA)
    import_market(market, now)
    import_plans(market, now)


if __name__ == "__main__":
    main()
