"""Assemble the map layers and the UF profiles, without recalculating anything."""

from collections.abc import Mapping, Sequence
from typing import Any

from .download import FTP_ROOT
from .models import Extract, MapLayer, ProfileData, Screening

SOURCE_NAME = "SISCAN (DATASUS/Ministério da Saúde)"


def attribution(screening: Screening) -> dict[str, str]:
    """Attribution carried by every exported file (common spec, section 2)."""
    return {
        "name": SOURCE_NAME,
        "url": FTP_ROOT,
        "conditions": "Dados abertos do Ministério da Saúde; reutilização com citação da fonte.",
        "period": screening.period,
    }


def map_layers(screening: Screening, layer: MapLayer) -> dict[str, object]:
    """The files of the map, one for each cancer type, all with the same content."""
    document = layer.document()
    return {
        f"map/{screening.indicator}/{cancer_type}.json": {
            "indicator": screening.indicator,
            "cancer_type": cancer_type,
            "has_status": True,
            "source": attribution(screening),
            **document,
        }
        for cancer_type in screening.cancer_types
    }


def profile_entries(
    screening: Screening,
    layer: MapLayer,
    profiles: ProfileData,
    codes_by_uf: Mapping[str, list[str]],
) -> dict[str, dict[str, Any]]:
    """The indicator in each UF's profile, by cancer type."""
    shared = layer.document()
    common = {
        "period": shared["period"],
        "reference": shared["reference"],
        "has_status": True,
        "source": attribution(screening),
    }
    document = profiles.document()
    return {
        uf: dict.fromkeys(screening.cancer_types, {**common, **_uf_part(document, codes)})
        for uf, codes in codes_by_uf.items()
    }


def _uf_part(document: Mapping[str, Any], codes: list[str]) -> dict[str, Any]:
    """Only these municipalities, the series that they show and their UF's trend."""
    municipalities = {code: document["municipalities"][code] for code in codes}
    areas = {shown["series_id"] for shown in municipalities.values()} - {None}
    return {
        "municipalities": municipalities,
        "uf_trend": document["uf_trends"][codes[0][:2]],
        "series": {area: document["series"][area] for area in sorted(areas)},
    }


def manifest_extract(extracts: Sequence[Extract]) -> dict[str, Any]:
    """The extraction recorded in the manifest, dated by the most recent file."""
    return {
        "name": SOURCE_NAME,
        "extracted_at": max(extract.extracted_at for extract in extracts),
        "files": [extract.file for extract in extracts],
    }
