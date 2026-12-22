"""Write amounts the way Colombians read them."""

from decimal import Decimal

MILLION = 1_000_000


def grouped(value: Decimal | int, decimals: int = 0) -> str:
    """Points separate thousands and a comma the decimals, which lose their final zeros."""
    text = f"{value:,.{decimals}f}".translate(str.maketrans(",.", ".,"))
    return text.rstrip("0").rstrip(",") if decimals else text


def pesos(value: Decimal | int) -> str:
    """A "billón" is a million millions. Thousands of millions are "1.000 millones", never a "billón"."""
    millions = Decimal(value) / MILLION
    if millions < 1:
        return f"{grouped(value)} pesos"
    if round(millions, 1) < 1000:
        amount = grouped(millions, 1)
        return f"{amount} {'millón' if amount == '1' else 'millones'} de pesos"
    if round(millions) < MILLION:
        return f"{grouped(millions)} millones de pesos"
    amount = grouped(millions / MILLION, 2)
    return f"{amount} {'billón' if amount == '1' else 'billones'} de pesos"
