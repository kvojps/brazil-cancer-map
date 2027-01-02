"""Assemble the map layers and the UF profiles, without recalculating coverage or origin."""

from collections.abc import Mapping
from typing import Any

from .models import HpvResult

INDICATOR = "hpv"

CANCER_TYPES = ("all", "cervix")
"""The cancer types that show the vaccination, with the same content."""

SOURCE = {
    "name": "Coortes vacinais HPV — Ministério da Saúde (SI-PNI/RNDS e TabNet)",
    "url": "https://www.gov.br/saude/pt-br/vacinacao/paineis-de-vacinacao/hpv",
    "conditions": "Dados abertos; reutilização com citação da fonte.",
    "period": "Coorte de 9–14 anos; ao menos uma dose de HPV quadrivalente ou nonavalente.",
}
"""Attribution carried by every exported file (common spec, section 2)."""


def map_layers(result: HpvResult) -> dict[str, object]:
    """The files of the map, one for each cancer type."""
    document = result.document()
    municipalities = {
        code: {field: value for field, value in shown.items() if field != "series_id"}
        for code, shown in document["municipalities"].items()
    }
    return {
        f"map/{INDICATOR}/{cancer_type}.json": {
            **_common(document),
            "indicator": INDICATOR,
            "cancer_type": cancer_type,
            "municipalities": municipalities,
        }
        for cancer_type in CANCER_TYPES
    }


def profile_entries(
    result: HpvResult, codes_by_uf: Mapping[str, list[str]]
) -> dict[str, dict[str, Any]]:
    """The indicator in each UF's profile, by cancer type."""
    document = result.document()
    return {
        uf: dict.fromkeys(CANCER_TYPES, _uf_part(document, codes))
        for uf, codes in codes_by_uf.items()
    }


def _uf_part(document: Mapping[str, Any], codes: list[str]) -> dict[str, Any]:
    """Only these municipalities and the series that they show."""
    municipalities = {code: document["municipalities"][code] for code in codes}
    areas = {shown["series_id"] for shown in municipalities.values()} - {None}
    return {
        **_common(document),
        "municipalities": municipalities,
        "uf_trend": None,
        "series": {area: document["series"][area] for area in sorted(areas)},
    }


def _common(document: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "period": document["period"],
        "reference": document["reference"],
        "source": SOURCE,
        "has_status": True,
        "has_trend": False,
    }
