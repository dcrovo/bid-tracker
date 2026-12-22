from dataclasses import replace
from decimal import Decimal
from urllib.parse import parse_qs, urlparse

import pytest

from bid_tracker import texts
from bid_tracker.domain.models import Stage
from bid_tracker.import_market import import_market, import_plans
from bid_tracker.market import BidTotal, Dimension, Market, PlanCoverage
from tests.test_matching import OPPORTUNITY
from tests.test_store import LATER, NOW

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
    assert groups["700"].open == BidTotal(value=50, bids=2, without_value=1)
    assert (groups["900"].name, groups["900"].awarded_value, groups["900"].open.bids) == ("Nueva", 0, 1)


def test_only_bids_that_can_be_entered_count_as_open(market, store):
    def bid(name, **changes):
        return replace(OPPORTUNITY, id=name, estimated_value=Decimal(10), **changes)

    typo = Decimal(2_470 * BILLION)
    store.save_import(
        [
            bid("offers"),
            bid("interest", stage=Stage.INTEREST),
            bid("draft", stage=Stage.DRAFT),
            replace(
                bid("typo", stage=Stage.DRAFT, modality="Selección Abreviada de Menor Cuantía"), estimated_value=typo
            ),
            bid("closed", stage=Stage.INTEREST_CLOSED),
            bid("unpublished", stage=Stage.UNPUBLISHED),
            bid("quote", modality="Solicitud de información a los Proveedores"),
        ],
        LATER,
    )
    group = by_key(market.groups(Dimension.ENTITY, NOW))[OPPORTUNITY.entity_code]
    assert group.open == BidTotal(value=20, bids=2)
    assert group.drafts == BidTotal(value=10, bids=2, doubtful=1)
    assert group.others == BidTotal(value=20, bids=2)

    behind = market.bids(NOW, entity_code=OPPORTUNITY.entity_code)
    assert (behind[0].id, len(behind)) == ("typo", 6)
    assert market.bids(NOW, entity_code="none") == []


def test_a_large_value_needs_evidence_to_be_doubted(market):
    def warnings(value, **changes):
        minor = {"modality": "Selección Abreviada de Menor Cuantía"} | changes
        return market.value_warnings([replace(OPPORTUNITY, estimated_value=Decimal(value), **minor)])

    # The entity has awarded 5,000 million pesos.
    [reason] = warnings(2_470 * BILLION).values()
    assert all(fact in reason for fact in ("2,47 billones", "494", "2025", "5.000 millones"))
    assert warnings(2_470 * BILLION, modality="Licitación pública") == {}
    assert warnings(2_470 * BILLION, entity_code="unknown") == {}
    assert warnings(15 * BILLION) == {}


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


def purchase(name, **changes):
    return {
        "id": name,
        "fecha_version": "2026-12-01",
        "fecha_esperada_de_recepcion": "Marzo",
        "codigo_entidad": "700",
        "nombre_entidad": "Entidad 700",
        "descripcion": "Vía",
        "modalidad": "LICITACION PUBLICA (OBRA PUBLICA)",
        "causal_de_contratacion": "CCE-17-Licitacion_Publica_Obra_Publica",
        "categorias_unspsc": "72141000;81101500",
        "valor_total_esperado": "1000.0",
    } | changes


def plans_of(purchases, limit="490000000"):
    """Stand in for the purchase plans: two entities last year, one so far for the next."""

    def fetch(url):
        where = parse_qs(urlparse(url).query)["$where"][0]
        if "annio" in where:
            return purchases if "annio = 2027" in where else []
        codes = ["700"] if "2027" in where else ["700", "800"]
        return [
            {"codigo_entidad": code, "departamento_paa": "Otro", "presupuesto_menor_cuantia": limit} for code in codes
        ]

    return fetch


def test_planned_money_stays_apart_and_says_how_many_entities_it_covers(market):
    review = {
        "modalidad": "CONCURSO DE MERITOS ABIERTO",
        "descripcion": "Interventoría de la vía",
    }
    purchases = [
        purchase("road", valor_total_esperado="1.0"),
        purchase("road", fecha_version="2026-12-05"),
        purchase("review", valor_total_esperado="0", **review),
        purchase(
            "typo",
            modalidad="MINIMA CUANTIA",
            valor_total_esperado=str(6 * BILLION),
            categorias_unspsc="4323",
        ),
    ]
    import_plans(market, NOW, plans_of(purchases))

    group = by_key(market.groups(Dimension.ENTITY, NOW))["700"]
    assert group.planned == BidTotal(value=1000, bids=3, without_value=1, doubtful=1)
    assert (group.open.value, group.awarded_value) == (50, 5 * BILLION + 100)
    assert by_key(market.groups(Dimension.DEPARTMENT, NOW))["Caldas"].planned.bids == 3
    assert by_key(market.groups(Dimension.YEAR, NOW))["2027"].planned.value == 1000
    assert by_key(market.groups(Dimension.CONTRACT_TYPE, NOW, ["Obra"]))["Obra"].planned.bids == 1
    assert market.coverage() == PlanCoverage(year=2027, entities=1, entities_the_year_before=2)

    typo, road, review = market.planned(10)
    assert texts.OWN_LIMIT in typo.value_warning and "49 millones" in typo.value_warning
    assert (road.month, road.contract_type, road.value_warning) == (3, "Obra", None)
    assert review.contract_type == "Interventoría"
    assert market.planned(10, department="Huila") == []


def test_an_undefined_modality_is_read_from_the_cause(market):
    cause = "CCE-06-Seleccion_Abreviada_Menor_Cuantia"
    undefined = purchase("undefined", modalidad="No Definido", causal_de_contratacion=cause)
    declared = purchase("declared", causal_de_contratacion=cause)
    import_plans(market, NOW, plans_of([undefined, declared]))
    assert {item.id: item.modality for item in market.planned(10)} == {
        "undefined": "SELECCION ABREVIADA DE MENOR CUANTIA",
        "declared": "LICITACION PUBLICA (OBRA PUBLICA)",
    }


def test_a_planned_minima_cuantia_over_its_limit_is_not_added(market):
    minima = {"modalidad": "MINIMA CUANTIA"}
    fits = purchase("fits", valor_total_esperado="49000000", **minima)
    contradicts = purchase("contradicts", valor_total_esperado="618000000", **minima)
    import_plans(market, NOW, plans_of([fits, contradicts]))
    first, second = market.planned(10)
    assert first.value_warning == texts.PLAN_CONTRADICTS_ITSELF.format(
        value="618 millones de pesos", limit="49 millones de pesos"
    )
    assert second.value_warning is None


def test_a_value_slightly_over_the_limit_is_added_with_a_warning(market):
    menor = purchase("menor", modalidad="SELECCION ABREVIADA DE MENOR CUANTIA", valor_total_esperado="1800000000")
    import_plans(market, NOW, plans_of([menor]))
    [item] = market.planned(10)
    assert item.value_warning == texts.PLAN_OVER_LIMIT.format(kind=texts.KIND_MENOR, limit="490 millones de pesos")
    assert not item.is_value_doubtful
    assert by_key(market.groups(Dimension.YEAR, NOW))["2027"].planned == BidTotal(value=1_800_000_000, bids=1)


def test_only_the_months_ahead_count_once_the_year_has_started(market):
    purchases = [purchase("past"), purchase("ahead", fecha_esperada_de_recepcion="Junio"), purchase("undated")]
    purchases[2]["fecha_esperada_de_recepcion"] = "No Definido"
    import_plans(market, NOW.replace(year=2027, month=5), plans_of(purchases))
    assert {item.id for item in market.planned(10)} == {"ahead", "undated"}


@pytest.mark.parametrize(
    ("limit", "text"),
    [("490000000", texts.OWN_LIMIT), ("999999999999", texts.USUAL_LIMIT)],
)
def test_warnings_use_the_limit_of_the_entity_when_it_is_believable(market, limit, text):
    import_plans(market, NOW, plans_of([], limit))
    bid = replace(OPPORTUNITY, modality="Selección Abreviada de Menor Cuantía", estimated_value=Decimal(18 * BILLION))
    [warning] = market.value_warnings([bid]).values()
    assert text in warning


def test_missing_plans_keep_the_previous_ones(market):
    import_plans(market, NOW, plans_of([purchase("road")]))
    with pytest.raises(RuntimeError):
        import_plans(market, NOW, lambda url: [])
    assert len(market.planned(10)) == 1
