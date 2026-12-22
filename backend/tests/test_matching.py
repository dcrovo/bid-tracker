import unittest
from dataclasses import replace
from datetime import datetime, timedelta
from decimal import Decimal

from bid_tracker.domain.matching import match, rank
from bid_tracker.domain.models import CompanySettings, Opportunity, Outcome, Stage
from bid_tracker.secop.mapper import COLOMBIA

OPPORTUNITY = Opportunity(
    id="CO1.BDOS.1",
    notice_id="CO1.NTC.1",
    reference="LP-1",
    title="Construcción de vías",
    description="Mejoramiento de placa huella",
    entity="Municipio",
    entity_code="700",
    entity_tax_id="1",
    department="Quindío",
    city="Armenia",
    modality="Licitación pública Obra Publica",
    contract_type="Obra",
    category_code="72141000",
    estimated_value=Decimal(500),
    stage=Stage.OFFERS,
    status="Publicado",
    published_at=None,
    deadline=datetime(2027, 1, 10, tzinfo=COLOMBIA),
    url="https://example.test",
)
SETTINGS = CompanySettings(
    contract_types=("obra",),
    keywords=("via", "interventoria"),
    excluded_keywords=("software",),
    departments=("Quindio",),
    modalities=("Licitacion publica",),
    min_value=Decimal(100),
    max_value=Decimal(1000),
)


def outcome(opportunity, name, settings=SETTINGS):
    return next(item.outcome for item in match(opportunity, settings).criteria if item.name == name)


class MatchTest(unittest.TestCase):
    def test_full_fit_ignores_accents_plurals_and_modality_variants(self):
        result = match(OPPORTUNITY, SETTINGS)
        self.assertEqual(result.score, 100)
        self.assertEqual(result.matched_keywords, ("via",))

    def test_rejects_other_sectors_and_excluded_terms(self):
        self.assertIsNone(match(replace(OPPORTUNITY, contract_type="Seguros", title="Pólizas"), SETTINGS))
        self.assertIsNone(match(replace(OPPORTUNITY, description="Software de obra"), SETTINGS))

    def test_keywords_match_whole_words(self):
        self.assertIsNone(match(replace(OPPORTUNITY, contract_type="Otro", title="Viáticos"), SETTINGS))

    def test_keyword_alone_gives_half_the_sector_points(self):
        self.assertEqual(match(replace(OPPORTUNITY, contract_type="Otro"), SETTINGS).score, 80)

    def test_missing_value_is_unknown_and_limits_are_inclusive(self):
        self.assertIs(outcome(replace(OPPORTUNITY, estimated_value=None), "value"), Outcome.UNKNOWN)
        self.assertIs(outcome(replace(OPPORTUNITY, estimated_value=Decimal(1000)), "value"), Outcome.MET)
        self.assertIs(outcome(replace(OPPORTUNITY, estimated_value=Decimal(1001)), "value"), Outcome.NOT_MET)

    def test_empty_preferences_accept_anything(self):
        self.assertEqual(match(OPPORTUNITY, CompanySettings(contract_types=("Obra",))).score, 100)

    def test_a_company_without_contract_types_can_reach_a_full_fit(self):
        by_keyword = CompanySettings(keywords=SETTINGS.keywords)
        self.assertTrue(match(OPPORTUNITY, by_keyword).is_full)

    def test_ranks_by_fit_then_deadline(self):
        later = replace(OPPORTUNITY, id="later", deadline=OPPORTUNITY.deadline + timedelta(days=1))
        elsewhere = replace(OPPORTUNITY, id="elsewhere", department="Meta")
        ids = [item.opportunity.id for item in rank([elsewhere, later, OPPORTUNITY], SETTINGS)]
        self.assertEqual(ids, [OPPORTUNITY.id, "later", "elsewhere"])


class CompanySettingsTest(unittest.TestCase):
    def test_rejects_settings_that_cannot_match(self):
        with self.assertRaises(ValueError):
            CompanySettings()
        with self.assertRaises(ValueError):
            CompanySettings(keywords=("obra",), min_value=Decimal(2), max_value=Decimal(1))
