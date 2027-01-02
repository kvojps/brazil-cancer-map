"""Assemble the published geometry and list of municipalities."""

from collections.abc import Sequence

from pipeline.shared.contract import MUNICIPALITIES, Municipality

from .download import MESH_URL
from .models import MeshMunicipality, Topology

TOPOJSON = "municipalities.topojson"

SOURCE = {
    "name": "IBGE, Malha Municipal Digital 2025",
    "url": MESH_URL,
    "period": "2025",
    "conditions": (
        "Dados públicos do IBGE, com citação obrigatória da fonte. Termos na Nota Metodológica "
        "da malha: https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais.html"
    ),
}
"""Attribution carried by every exported file (common spec, section 2)."""


def map_files(topology: Topology, municipalities: Sequence[MeshMunicipality]) -> dict[str, object]:
    """The two files of the mesh, ready for `publish_together`."""
    listing: list[Municipality] = [
        {
            "code": m.code,
            "name": m.name,
            "uf": m.uf,
            "immediate_region": m.immediate_region,
        }
        for m in municipalities
    ]
    return {
        TOPOJSON: {"source": SOURCE, **topology.document},
        MUNICIPALITIES: {
            "source": SOURCE,
            "municipalities": listing,
            "immediate_regions": {
                m.immediate_region: m.immediate_region_name for m in municipalities
            },
        },
    }
