"""Assemble the map layers and the UF profiles, without recalculating anything."""

from collections.abc import Mapping
from dataclasses import asdict
from typing import Any

from .download import FTP_ROOT
from .models import YEARS, CancerMortality

INDICATOR = "mortality"

SOURCE = {
    "name": "SIM (DATASUS/Ministério da Saúde)",
    "url": FTP_ROOT,
    "conditions": "Dados abertos do Ministério da Saúde; reutilização com citação da fonte.",
    "period": (
        f"Óbitos por residência e causa básica, {YEARS[0]}–{YEARS[-1]}, sem anos preliminares."
    ),
}
"""Attribution carried by every exported file (common spec, section 2)."""

COMMON = {"source": SOURCE, "has_status": False, "reference": None}


def map_layers(results: Mapping[str, CancerMortality]) -> dict[str, object]:
    """The files of the map, one for each cancer type."""
    return {
        f"map/{INDICATOR}/{cancer_type}.json": {
            "indicator": INDICATOR,
            "cancer_type": cancer_type,
            **COMMON,
            "period": asdict(result.period),
            "municipalities": {
                code: {field: value for field, value in shown.items() if field != "series_id"}
                for code, shown in result.municipality_documents().items()
            },
        }
        for cancer_type, result in results.items()
    }


def profile_entries(
    results: Mapping[str, CancerMortality], codes_by_uf: Mapping[str, list[str]]
) -> dict[str, dict[str, Any]]:
    """The indicator in each UF's profile, by cancer type."""
    documents = {cancer_type: result.document() for cancer_type, result in results.items()}
    return {
        uf: {cancer_type: _uf_part(document, codes) for cancer_type, document in documents.items()}
        for uf, codes in codes_by_uf.items()
    }


def _uf_part(document: Mapping[str, Any], codes: list[str]) -> dict[str, Any]:
    """One cancer type with only these municipalities and the series that they show."""
    municipalities = {code: document["municipalities"][code] for code in codes}
    areas = {shown["series_id"] for shown in municipalities.values()} - {None}
    return {
        **COMMON,
        **document,
        "municipalities": municipalities,
        "series": {area: document["series"][area] for area in sorted(areas)},
    }
