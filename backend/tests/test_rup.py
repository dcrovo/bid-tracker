"""MADE-UP DATA in the layout of the certificate. This company does not exist."""

from decimal import Decimal

import pytest

from bid_tracker.documents.reader import UnreadableFile
from bid_tracker.documents.rup import profile_from_rup

HEADER = """CAMARA DE COMERCIO DE FICCION
SEDE VIRTUAL
9 DE JULIO DE 2026    HORA 12:06:26
AB00000000               PÁGINA: {} DE 2
* * * * * * * * * *
"""
FIGURES = """
FECHA DE CORTE DE LA INFORMACIÓN FINANCIERA:  31/12/2025
ACTIVO CORRIENTE:                           $1.300,50
ACTIVO TOTAL:                               $2.000,00
PASIVO CORRIENTE:                           $0,00
PASIVO TOTAL:                               $700,00
UTILIDAD/PERDIDA OPERACIONAL:               {}
GASTOS DE INTERESES:                        $40,00
"""
ALONE = """
NUMERO CONSECUTIVO DEL REPORTE DEL CONTRATO EJECUTADO: 1
NOMBRE DEL CONTRATISTA: EMPRESA FICTICIA
NOMBRE   DEL   CONTRATANTE:   ENTIDAD
"""
REST = """FICTICIA
VALOR DEL CONTRATO EJECUTADO EXPRESADO EN SMMLV: 1.115,04
| 72 | 14 | 10 | 00 |  | 81 | 10 | 15 | 00 |
NUMERO CONSECUTIVO DEL REPORTE DEL CONTRATO EJECUTADO: 4
NOMBRE DEL CONTRATANTE: OTRA ENTIDAD
VALOR DEL CONTRATO EJECUTADO EXPRESADO EN SMMLV: 43,41
PORCENTAJE   DE  PARTICIPACION  EN  EL  VALOR  EJECUTADO  EN  CASO  DE
CONSORCIOS Y UNIONES TEMPORALES: 70,00%
| 81 | 10 | 15 | 00 |
"""


def rup(profit="$60,00"):
    return [HEADER.format(1) + FIGURES.format(profit) + ALONE, HEADER.format(2) + REST]


def test_reads_figures_and_contracts_across_sheets():
    profile = profile_from_rup(rup())
    assert (profile.statements.year, profile.statements.current_assets) == (2025, Decimal("1300.50"))
    alone, shared = profile.contracts
    assert (alone.client, alone.value_smmlv, alone.share) == ("ENTIDAD FICTICIA", Decimal("1115.04"), 100)
    assert alone.unspsc_codes == ("721410", "811015")
    assert (shared.value_smmlv, shared.share) == (Decimal("43.41"), 70)


@pytest.mark.parametrize("loss", ["-$60,00", "$-60,00", "($60,00)"])
def test_reads_losses(loss):
    assert profile_from_rup(rup(loss)).statements.operating_profit == -60


def test_refuses_incomplete_certificates():
    with pytest.raises(UnreadableFile):
        profile_from_rup(["Otro documento"])
    with pytest.raises(UnreadableFile):
        profile_from_rup([rup()[0]])
