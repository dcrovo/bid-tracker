from dataclasses import replace
from decimal import Decimal
from urllib.parse import parse_qs, urlparse

import pytest

from bid_tracker.import_market import import_market
from bid_tracker.market import Dimension, Market
from tests.test_matching import OPPORTUNITY
from tests.test_store import NOW

BILLION = 1_000_000_000


def entity(code, department):
    return {"codigo_entidad": code, "name": f"Entidad {code}", "tax_id": "1", "department": department, "city": "x"}


def small(code, kind, value, contracts=1):
    return {"codigo_entidad": code, "tipo_de_contrato": kind, "value": value, "contracts": contracts}


def large(process, value, code="700"):
    return {
        "codigo_entidad": code,
        "tipo_de_contrato": "Obra",
        "proceso_de_compra": process,
        "valor_del_contrato": str(value),
    }


def secop(url):
    """Stand in for SECOP, telling the queries apart by what they select."""
    query = parse_qs(urlparse(url).query)
    select, where = query["$select"][0], query["$where"][0]
    if "nombre_entidad" in select:
        return [entity("700", "Caldas"), entity("800", "Antioquia")]
    if "precio_base" in select:
        return [{"id_del_portafolio": name, "budget": str(2 * BILLION)} for name in ("right", "added", "typo")]
    if "proceso_de_compra" in select:
        values = {"right": 2 * BILLION, "added": 3 * BILLION, "typo": 2000 * BILLION, "without budget": 5 * BILLION}
        if "2026-12-31" not in where:
            return []
        return [large(process, value) for process, value in values.items()]
    if "2025-12-31" in where:
        return [small("700", "Obra", "100.4", 2)]
    return [small("800", "Consultoría", "300")] if "2026-12-31" in where else []


@pytest.fixture
def market(engine, store):
    market = Market(engine)
    import_market(market, NOW, secop)
    priced = replace(OPPORTUNITY, department="Caldas", estimated_value=Decimal(50))
    unpriced = replace(priced, id="unpriced", estimated_value=None)
    elsewhere = replace(OPPORTUNITY, id="elsewhere", entity_code="900", entity="Nueva", department="Huila")
    store.save_import([priced, unpriced, elsewhere], NOW)
    return market


def by_key(groups):
    return {group.key: group for group in groups}


def test_large_contracts_far_over_their_budget_are_left_out(market):
    works = by_key(market.groups(Dimension.ENTITY, NOW))["700"]
    assert works.awarded_value == 5 * BILLION + 100
    assert (works.awarded_contracts, works.doubtful_contracts) == (4, 2)


def test_open_money_stays_apart_from_awarded_money(market):
    groups = by_key(market.groups(Dimension.ENTITY, NOW))
    assert (groups["700"].open_value, groups["700"].open_bids, groups["700"].open_bids_without_value) == (50, 2, 1)
    assert (groups["900"].name, groups["900"].awarded_value, groups["900"].open_bids) == ("Nueva", 0, 1)


def test_groups_and_filters(market):
    assert [group.key for group in market.groups(Dimension.DEPARTMENT, NOW)] == ["Caldas", "Antioquia", "Huila"]
    assert by_key(market.groups(Dimension.YEAR, NOW))["2025"].awarded_value == 100
    assert [group.key for group in market.groups(Dimension.ENTITY, NOW, ["Consultoría"])] == ["800"]
    assert [group.key for group in market.groups(Dimension.CONTRACT_TYPE, NOW, department="Antioquia")] == [
        "Consultoría"
    ]
    assert by_key(market.groups(Dimension.ENTITY, NOW, year=2025))["700"].awarded_value == 100


def test_an_empty_answer_keeps_the_previous_totals(market):
    before = market.groups(Dimension.ENTITY, NOW)
    with pytest.raises(RuntimeError):
        import_market(market, NOW, lambda url: [])
    assert market.groups(Dimension.ENTITY, NOW) == before
