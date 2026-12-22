"""Starting company settings, carried over from the first version of the app."""

from decimal import Decimal

from bid_tracker.domain.models import CompanySettings

DEFAULT_SETTINGS = CompanySettings(
    contract_types=("Obra", "Interventoría", "Consultoría"),
    keywords=(
        "infraestructura",
        "consultoría",
        "interventoría",
        "arquitectura",
        "diseño",
        "estudios",
        "mejoramiento",
        "mantenimiento",
        "adecuación",
        "construcción",
    ),
    excluded_keywords=("suministro de alimentos", "vigilancia", "aseo hospitalario", "software", "combustible"),
    departments=("Caldas", "Antioquia", "Risaralda", "Quindío", "Cundinamarca", "Valle del Cauca"),
    modalities=("Licitación pública", "Concurso de méritos", "Selección abreviada", "Mínima cuantía"),
    min_value=Decimal(80_000_000),
    max_value=Decimal(6_000_000_000),
)
