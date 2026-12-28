"""Assemble where to get treatment in each UF profile, without recalculating anything."""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict
from typing import Any

from pipeline.shared.contract import Municipality

from .download import FTP_ROOT
from .models import HABILITATIONS, UF_COUNT_RANGES, Extract, Facility, NearbyFacility

ENTRY = "where_to_treat"
"""The key in the profiles and in the manifest. In the profiles it is not an indicator."""

SOURCE = {
    "name": "Ministério da Saúde/DATASUS — CNES",
    "url": FTP_ROOT,
    "conditions": (
        "Dados públicos do CNES. Cite Ministério da Saúde/DATASUS, competência e extração."
    ),
}


def profile_entries(
    facilities: Iterable[Facility],
    nearby: Mapping[str, Sequence[NearbyFacility]],
    municipalities: Mapping[str, Municipality],
    extract: Extract,
) -> dict[str, dict[str, Any]]:
    """Each UF → its municipalities' nearby services and the facilities that they cite."""
    documents = {
        facility.cnes: _facility_document(facility, municipalities[facility.municipality])
        for facility in facilities
    }
    entries = {}
    for uf in sorted(UF_COUNT_RANGES):
        local = {
            code: services for code, services in nearby.items() if municipalities[code]["uf"] == uf
        }
        cited = {service.cnes for services in local.values() for service in services}
        entries[uf] = {
            "period": extract["period"],
            "source": SOURCE,
            "extracted_at": extract["extracted_at"],
            "municipalities": {
                code: [asdict(service) for service in services] for code, services in local.items()
            },
            "facilities": {cnes: documents[cnes] for cnes in sorted(cited)},
        }
    return entries


def _facility_document(facility: Facility, municipality: Municipality) -> dict[str, Any]:
    return {
        "cnes": facility.cnes,
        "municipality": facility.municipality,
        "name": facility.name,
        "habilitations": [
            {"code": code, "label": HABILITATIONS[code]} for code in facility.habilitations
        ],
        "municipality_name": municipality["name"],
        "uf": municipality["uf"],
    }
