"""Territorial support shared by more than one source: capitals, municipal centers and distance."""

import json
import subprocess
from math import asin, cos, radians, sin, sqrt
from pathlib import Path
from typing import NamedTuple

from pipeline.paths import MAPSHAPER

CENTERS = "centers.geojson"
"""The municipal centers, in the clean directory of each source that uses them."""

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


def distance_km(origin: Coordinates, target: Coordinates) -> float:
    """Great-circle kilometres between two points: a straight line, not a route."""
    angle = (
        sin(radians(target.latitude - origin.latitude) / 2) ** 2
        + cos(radians(origin.latitude))
        * cos(radians(target.latitude))
        * sin(radians(target.longitude - origin.longitude) / 2) ** 2
    )
    return 6371.0088 * 2 * asin(sqrt(min(1.0, angle)))
