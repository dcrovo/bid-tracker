import pytest

from bid_tracker.domain.money import pesos


@pytest.mark.parametrize(
    ("value", "text"),
    [
        (950_000, "950.000 pesos"),
        (1_000_000, "1 millón de pesos"),
        (174_950_000, "175 millones de pesos"),
        (77_951_155, "78 millones de pesos"),
        (1_000_000_000, "1.000 millones de pesos"),
        (999_999_600_000, "1 billón de pesos"),
        (2_470_000_000_000, "2,47 billones de pesos"),
        (10_998_014_000_000, "11 billones de pesos"),
    ],
)
def test_writes_amounts_as_colombians_read_them(value, text):
    assert pesos(value) == text
