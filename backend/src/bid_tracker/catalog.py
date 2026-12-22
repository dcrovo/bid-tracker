"""The open opportunities currently known to the application."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime

from bid_tracker.domain.models import Opportunity
from bid_tracker.secop.client import open_process_rows
from bid_tracker.secop.mapper import COLOMBIA, to_opportunities


@dataclass(frozen=True, slots=True)
class Snapshot:
    opportunities: tuple[Opportunity, ...]
    refreshed_at: datetime

    def open_at(self, now: datetime) -> list[Opportunity]:
        return [opportunity for opportunity in self.opportunities if opportunity.deadline > now]


Importer = Callable[[], Snapshot]


def import_from_secop() -> Snapshot:
    now = datetime.now(COLOMBIA)
    return Snapshot(tuple(to_opportunities(open_process_rows(now.date()), now)), now)
