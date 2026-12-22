from dataclasses import replace
from datetime import datetime, timedelta

import pytest

from bid_tracker.documents.reader import ReadDocument
from bid_tracker.domain.models import Decision
from bid_tracker.import_bids import import_bids
from bid_tracker.secop.mapper import COLOMBIA
from tests.test_matching import OPPORTUNITY, SETTINGS
from tests.test_secop import row

NOW = datetime(2026, 12, 22, 13, tzinfo=COLOMBIA)
LATER = NOW + timedelta(days=1)
RUT = ReadDocument("rut.pdf", 10, ("NIT",))
TERMS = ReadDocument("pliego.pdf", 20, ("Requisitos",))


def ids(items):
    return {item.opportunity.id for item in items}


def test_opportunities_survive_a_round_trip(store, workspace):
    store.save_import([OPPORTUNITY], NOW)
    assert workspace.open_opportunities(NOW)[0].opportunity == OPPORTUNITY
    assert store.last_import_at() == NOW


def test_reports_new_bids_only_after_the_first_import(store, workspace):
    other = replace(OPPORTUNITY, id="other")
    store.save_import([OPPORTUNITY], NOW)
    assert not workspace.open_opportunities(NOW)[0].is_new

    store.save_import([OPPORTUNITY, other], LATER)
    assert ids(item for item in workspace.open_opportunities(LATER) if item.is_new) == {"other"}


def test_hides_bids_that_closed_or_left_secop(store, workspace):
    store.save_import([OPPORTUNITY, replace(OPPORTUNITY, id="withdrawn")], NOW)
    store.save_import([OPPORTUNITY], LATER)
    assert ids(workspace.open_opportunities(LATER)) == {OPPORTUNITY.id}
    assert workspace.open_opportunities(OPPORTUNITY.deadline) == []


def test_a_decision_survives_the_next_import_and_can_be_cleared(store, workspace):
    store.save_import([OPPORTUNITY], NOW)
    workspace.decide(OPPORTUNITY.id, Decision.INTERESTED)
    store.save_import([replace(OPPORTUNITY, title="Actualizado")], LATER)
    [item] = workspace.open_opportunities(LATER)
    assert (item.decision, item.opportunity.title) == (Decision.INTERESTED, "Actualizado")

    workspace.decide(OPPORTUNITY.id, None)
    assert workspace.open_opportunities(LATER)[0].decision is None


def test_an_empty_answer_keeps_the_previous_import(store, workspace):
    import_bids(store, NOW, lambda url: [row()])
    with pytest.raises(RuntimeError):
        import_bids(store, LATER, lambda url: [])
    assert ids(workspace.open_opportunities(LATER)) == {"CO1.BDOS.1"}


def test_companies_do_not_see_each_other(store, workspace):
    other = store.add_company("Otra")
    store.save_import([OPPORTUNITY], NOW)
    workspace.decide(OPPORTUNITY.id, Decision.INTERESTED)
    workspace.save_settings(replace(SETTINGS, keywords=("puentes",)))
    workspace.save_documents([RUT])
    workspace.save_documents([TERMS], OPPORTUNITY.id)

    assert other.open_opportunities(NOW)[0].decision is None
    assert other.settings().keywords != ("puentes",)
    assert other.documents() == other.documents(OPPORTUNITY.id) == []
    assert not other.delete_document(RUT.name)
    other.decide(OPPORTUNITY.id, None)
    assert workspace.open_opportunities(NOW)[0].decision is Decision.INTERESTED


def test_keeps_company_papers_apart_from_bid_documents(store, workspace):
    store.save_import([OPPORTUNITY], NOW)
    workspace.save_documents([RUT])
    workspace.save_documents([TERMS], OPPORTUNITY.id)
    workspace.save_documents([replace(RUT, pages=("Actualizado",))])
    assert [document.pages for document in workspace.documents()] == [("Actualizado",)]
    assert workspace.documents(OPPORTUNITY.id) == [TERMS]
    assert not workspace.save_documents([TERMS], "missing")

    assert workspace.delete_document(RUT.name)
    assert workspace.documents() == []
