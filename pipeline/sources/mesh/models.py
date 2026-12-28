"""What the mesh steps pass to each other: municipalities and the map's geometry."""

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True, slots=True)
class MeshMunicipality:
    """One entry of the list of municipalities taken from the mesh."""

    code: str
    name: str
    uf: str
    immediate_region: str
    immediate_region_name: str


@dataclass(frozen=True, slots=True)
class MapGeometry:
    """One municipality on the map. `type` is `None` when it has no geometry."""

    code: str
    immediate_region: str
    type: str | None


@dataclass(frozen=True, slots=True)
class Topology:
    """The map's TopoJSON, its geometries and its size as the site serves it."""

    document: dict[str, Any]
    geometries: list[MapGeometry]
    gzip_bytes: int
