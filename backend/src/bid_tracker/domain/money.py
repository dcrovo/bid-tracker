"""Write amounts the way Colombians read them."""

from decimal import Decimal

from bid_tracker import texts

MILLION = 1_000_000


def grouped(value: Decimal | int, decimals: int = 0) -> str:
    """Points separate thousands and a comma the decimals, which lose their final zeros."""
    text = f"{value:,.{decimals}f}".translate(str.maketrans(",.", ".,"))
    return text.rstrip("0").rstrip(",") if decimals else text


def pesos(value: Decimal | int) -> str:
    """A "billón" is a million millions. Thousands of millions are "1.000 millones", never a "billón"."""
    millions = Decimal(value) / MILLION
    if millions < 1:
        return texts.PESOS.format(amount=grouped(value))
    if round(millions, 1) < 1000:
        amount = grouped(millions, 1)
        return (texts.MILLION_PESOS if amount == "1" else texts.MILLIONS_OF_PESOS).format(amount=amount)
    if round(millions) < MILLION:
        return texts.MILLIONS_OF_PESOS.format(amount=grouped(millions))
    amount = grouped(millions / MILLION, 2)
    return (texts.BILLION_PESOS if amount == "1" else texts.BILLIONS_OF_PESOS).format(amount=amount)
