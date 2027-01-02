"""Territorial support shared by more than one source: capitals, centers and distance."""

import json
import subprocess
from itertools import pairwise
from math import asin, cos, radians, sin, sqrt
from pathlib import Path
from typing import Any, NamedTuple

from pipeline.paths import MAPSHAPER

CENTERS = "centers.geojson"
"""The municipal centers, in the clean directory of each source that uses them."""

REGION_CENTERS = "region_centers.json"
"""The centers of the immediate regions, beside the municipal ones."""

CAPITALS = dict(
    zip(
        "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(),
        (
            "Rio Branco",
            "Maceió",
            "Macapá",
            "Manaus",
            "Salvador",
            "Fortaleza",
            "Brasília",
            "Vitória",
            "Goiânia",
            "São Luís",
            "Cuiabá",
            "Campo Grande",
            "Belo Horizonte",
            "Belém",
            "João Pessoa",
            "Curitiba",
            "Recife",
            "Teresina",
            "Rio de Janeiro",
            "Natal",
            "Porto Alegre",
            "Porto Velho",
            "Boa Vista",
            "Florianópolis",
            "São Paulo",
            "Aracaju",
            "Palmas",
        ),
        strict=True,
    )
)
"""State capital of each UF."""

MAXIMUM_DISTANCE_KM = 20040
"""Half of the Earth's circumference: no two places are farther apart."""

NEARBY_KM = 50
"""The first cut of the distances, 50 km included: the rule of the travel benefit (ADR 12)."""


class Coordinates(NamedTuple):
    longitude: float
    latitude: float


def write_centers(directory: Path, topology: Path) -> None:
    """Take each municipality's centroid from the published mesh, with mapshaper."""
    subprocess.run(
        [
            str(MAPSHAPER),
            "-i",
            str(topology),
            "-points",
            "centroid",
            "-o",
            str(directory / CENTERS),
            "format=geojson",
            "force",
        ],
        check=True,
        capture_output=True,
        text=True,
    )


def read_centers(directory: Path) -> dict[str, Coordinates]:
    """Each municipality's code → its centroid."""
    features = json.loads((directory / CENTERS).read_text())["features"]
    return {
        feature["properties"]["CD_MUN"]: Coordinates(*feature["geometry"]["coordinates"])
        for feature in features
    }


def write_region_centers(directory: Path, topology: Path) -> None:
    """Take the center of each immediate region from the published mesh, with mapshaper.

    It is the point where the arrows of the map start (`regionPoint` in
    `site/src/cancer/map/territories.ts`): the two rules must stay the same.
    """
    dissolved = subprocess.run(
        [str(MAPSHAPER), "-i", str(topology), "-dissolve", "CD_RGI", "-o", "-", "format=geojson"],
        check=True,
        capture_output=True,
        text=True,
    )
    centers = {
        feature["properties"]["CD_RGI"]: _land_center(feature["geometry"])
        for feature in json.loads(dissolved.stdout)["features"]
    }
    (directory / REGION_CENTERS).write_text(json.dumps(centers))


def read_region_centers(directory: Path) -> dict[str, Coordinates]:
    """Each immediate region's code → its center."""
    centers = json.loads((directory / REGION_CENTERS).read_text())
    return {region: Coordinates(*center) for region, center in centers.items()}


type _Ring = list[list[float]]


def _land_center(geometry: dict[str, Any]) -> Coordinates:
    """The centroid of the largest land or, where it falls outside, the middle of the widest
    stretch of that land at the same latitude."""
    several = geometry["type"] == "MultiPolygon"
    lands: list[list[_Ring]] = geometry["coordinates"] if several else [geometry["coordinates"]]
    land = max(lands, key=lambda rings: abs(_area_and_centroid(rings[0])[0]))
    _, (x, y) = _area_and_centroid(land[0])
    crossings = sorted(
        ax + (y - ay) * (bx - ax) / (by - ay)
        for ring in land
        for (ax, ay), (bx, by) in pairwise(ring)
        if (ay > y) != (by > y)
    )
    stretches = list(zip(crossings[::2], crossings[1::2], strict=True))
    if any(west < x < east for west, east in stretches):
        return Coordinates(x, y)
    west, east = max(stretches, key=lambda stretch: stretch[1] - stretch[0])
    return Coordinates((west + east) / 2, y)


def _area_and_centroid(ring: _Ring) -> tuple[float, Coordinates]:
    """Signed area and centroid, measured from the first corner to keep the precision."""
    origin_x, origin_y = ring[0]
    corners = [(x - origin_x, y - origin_y) for x, y in ring]
    double_area = x = y = 0.0
    for (ax, ay), (bx, by) in pairwise(corners):
        cross = ax * by - bx * ay
        double_area += cross
        x += (ax + bx) * cross
        y += (ay + by) * cross
    if not double_area:
        return 0.0, Coordinates(origin_x, origin_y)
    center = Coordinates(origin_x + x / (3 * double_area), origin_y + y / (3 * double_area))
    return double_area / 2, center


def distance_km(origin: Coordinates, target: Coordinates) -> float:
    """Great-circle kilometres between two points: a straight line, not a route."""
    angle = (
        sin(radians(target.latitude - origin.latitude) / 2) ** 2
        + cos(radians(origin.latitude))
        * cos(radians(target.latitude))
        * sin(radians(target.longitude - origin.longitude) / 2) ** 2
    )
    return 6371.0088 * 2 * asin(sqrt(min(1.0, angle)))
