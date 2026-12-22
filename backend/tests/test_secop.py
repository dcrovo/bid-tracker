import unittest
from datetime import date, datetime
from urllib.parse import parse_qs, urlparse

from bid_tracker.domain.models import Stage
from bid_tracker.secop.client import PAGE_SIZE, open_process_rows
from bid_tracker.secop.mapper import COLOMBIA, to_opportunities

NOW = datetime(2026, 12, 22, 13, tzinfo=COLOMBIA)


def row(**changes):
    return {
        "id_del_portafolio": "CO1.BDOS.1",
        "referencia_del_proceso": "LP-1",
        "entidad": "Municipio",
        "codigo_entidad": "700",
        "nit_entidad": "1",
        "departamento_entidad": "Caldas",
        "ciudad_entidad": "Manizales",
        "nombre_del_procedimiento": "Obra",
        "descripci_n_del_procedimiento": "Vía",
        "modalidad_de_contratacion": "Licitación pública",
        "tipo_de_contrato": "Obra",
        "codigo_principal_de_categoria": "V1.72141000",
        "precio_base": "1500",
        "fase": "Presentación de oferta",
        "estado_del_procedimiento": "Publicado",
        "adjudicado": "No",
        "fecha_de_ultima_publicaci": "2026-12-10T08:00:00.000",
        "fecha_de_recepcion_de": "2027-01-10T10:00:00.000",
        "urlproceso": {"url": "https://secop.test/Index?noticeUID=CO1.NTC.9&isModal=true"},
    } | changes


class MapperTest(unittest.TestCase):
    def test_maps_a_row(self):
        [opportunity] = to_opportunities([row()], NOW)
        self.assertEqual(opportunity.notice_id, "CO1.NTC.9")
        self.assertEqual(opportunity.category_code, "72141000")
        self.assertEqual(opportunity.deadline.isoformat(), "2027-01-10T10:00:00-05:00")
        self.assertIsNone(opportunity.published_at)

    def test_a_sign_in_page_is_not_a_link_to_the_bid(self):
        [opportunity] = to_opportunities([row(urlproceso={"url": "https://secop.test/Login/Index"})], NOW)
        self.assertIsNone(opportunity.url)

    def test_removes_phases_from_names_even_when_truncated(self):
        name = "Obra (etapa 2) (Manifestación de interés (Menor Cuantía)) (Presentación de of"
        [opportunity] = to_opportunities([row(nombre_del_procedimiento=name)], NOW)
        self.assertEqual(opportunity.title, "Obra (etapa 2)")

    def test_keeps_only_the_latest_phase(self):
        draft = row(fase="Presentación de observaciones", fecha_de_ultima_publicaci="2026-12-01T08:00:00.000")
        for rows in ([draft, row()], [row(), draft]):
            [opportunity] = to_opportunities(rows, NOW)
            self.assertIs(opportunity.stage, Stage.OFFERS)

    def test_a_cancelled_latest_phase_closes_the_process(self):
        cancelled = row(estado_del_procedimiento="Cancelado", fecha_de_ultima_publicaci="2026-12-11T08:00:00.000")
        self.assertEqual(to_opportunities([row(), cancelled], NOW), [])

    def test_interest_registration_closes_when_evaluation_starts(self):
        interest = {"fase": "Manifestación de interés (Menor Cuantía)"}
        for status, stage in (("Publicado", Stage.INTEREST), ("Evaluación", Stage.INTEREST_CLOSED)):
            [opportunity] = to_opportunities([row(**interest, estado_del_procedimiento=status)], NOW)
            self.assertIs(opportunity.stage, stage)

    def test_a_missing_phase_is_read_from_the_publication_dates(self):
        offers, draft = {"fecha_de_publicacion_fase_3": "2026-12-15"}, {"fecha_de_publicacion_fase_2": "2026-12-15"}
        for changes, stage in (
            (offers, Stage.OFFERS),
            (draft, Stage.DRAFT),
            ({}, Stage.UNKNOWN),
            ({"estado_del_procedimiento": "Borrador"}, Stage.UNPUBLISHED),
            (offers | {"estado_del_procedimiento": "En aprobación"}, Stage.UNPUBLISHED),
        ):
            without_phase = row(**changes)
            del without_phase["fase"]
            [opportunity] = to_opportunities([without_phase], NOW)
            self.assertIs(opportunity.stage, stage)

    def test_a_draft_selection_of_offers_is_a_draft(self):
        [opportunity] = to_opportunities([row(fase="Selección de ofertas (borrador)")], NOW)
        self.assertIs(opportunity.stage, Stage.DRAFT)

    def test_minor_value_offers_are_limited_to_registered_companies(self):
        for modality, is_limited in (
            ("Selección Abreviada de Menor Cuantía", True),
            ("Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes", False),
            ("Licitación pública", False),
        ):
            [opportunity] = to_opportunities([row(modalidad_de_contratacion=modality)], NOW)
            self.assertIs(opportunity.is_limited_to_registered, is_limited)

    def test_drops_deadlines_that_passed_earlier_today(self):
        self.assertEqual(to_opportunities([row(fecha_de_recepcion_de="2026-12-22T08:00:00.000")], NOW), [])

    def test_publication_time_is_utc(self):
        [opportunity] = to_opportunities([row(fecha_de_publicacion_del="2026-12-17T10:45:14.673")], NOW)
        self.assertEqual(opportunity.published_at.isoformat(), "2026-12-17T10:45:14.673000+00:00")

    def test_zero_value_means_unpublished(self):
        self.assertIsNone(to_opportunities([row(precio_base="0")], NOW)[0].estimated_value)


class ClientTest(unittest.TestCase):
    def test_reads_pages_until_a_short_one(self):
        urls = []

        def fetch(url):
            urls.append(url)
            return [{}] * (PAGE_SIZE if len(urls) == 1 else 2)

        self.assertEqual(len(list(open_process_rows(date(2026, 12, 22), fetch))), PAGE_SIZE + 2)
        offsets = [parse_qs(urlparse(url).query)["$offset"] for url in urls]
        self.assertEqual(offsets, [["0"], [str(PAGE_SIZE)]])
