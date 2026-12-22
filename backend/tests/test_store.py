from dataclasses import replace
from datetime import datetime, timedelta

import pytest

from bid_tracker.domain.models import Decision
from bid_tracker.import_bids import import_bids
from bid_tracker.secop.mapper import COLOMBIA
from tests.test_matching import OPPORTUNITY
from tests.test_secop import row

NOW = datetime(2026, 12, 22, 13, tzinfo=COLOMBIA)
LATER = NOW + timedelta(days=1)


def ids(items):
    return {item.opportunity.id for item in items}


def test_opportunities_survive_a_round_trip(store):
    store.save_import([OPPORTUNITY], NOW)
    assert store.open_opportunities(NOW)[0].opportunity == OPPORTUNITY
    assert store.last_import_at() == NOW


def test_reports_new_bids_only_after_the_first_import(store):
    other = replace(OPPORTUNITY, id="other")
    store.save_import([OPPORTUNITY], NOW)
    assert not store.open_opportunities(NOW)[0].is_new

    assert store.save_import([OPPORTUNITY, other], LATER) == [other]
    assert ids(item for item in store.open_opportunities(LATER) if item.is_new) == {"other"}


def test_hides_bids_that_closed_or_left_secop(store):
    store.save_import([OPPORTUNITY, replace(OPPORTUNITY, id="withdrawn")], NOW)
    store.save_import([OPPORTUNITY], LATER)
    assert ids(store.open_opportunities(LATER)) == {OPPORTUNITY.id}
    assert store.open_opportunities(OPPORTUNITY.deadline) == []


def test_a_decision_survives_the_next_import_and_can_be_cleared(store):
    store.save_import([OPPORTUNITY], NOW)
    store.decide(OPPORTUNITY.id, Decision.INTERESTED)
    store.save_import([replace(OPPORTUNITY, title="Actualizado")], LATER)
    [item] = store.open_opportunities(LATER)
    assert (item.decision, item.opportunity.title) == (Decision.INTERESTED, "Actualizado")

    store.decide(OPPORTUNITY.id, None)
    assert store.open_opportunities(LATER)[0].decision is None


def test_import_returns_new_matches_and_rejects_an_empty_answer(store):
    assert [match.opportunity.id for match in import_bids(store, NOW, lambda url: [row()])] == ["CO1.BDOS.1"]
    assert import_bids(store, LATER, lambda url: [row()]) == []
    with pytest.raises(RuntimeError):
        import_bids(store, LATER, lambda url: [])
