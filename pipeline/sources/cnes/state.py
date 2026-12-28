"""The CNES files in `data/clean/`, and the `extract.json` that the download leaves."""

import json
import subprocess
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict
from pathlib import Path

import duckdb

from pipeline.paths import MAPSHAPER

from .models import Coordinates, Extract, Facility, NearbyFacility

EXTRACT = "extract.json"
FACILITIES = "facilities.parquet"
CENTERS = "centers.geojson"
NEARBY = "nearby.json"


def write_extract(directory: Path, extract: Extract) -> None:
    (directory / EXTRACT).write_text(json.dumps(extract))


def read_extract(directory: Path) -> Extract:
    """Read the record of the download, from the raw directory or from the clean one."""
    extract: Extract = json.loads((directory / EXTRACT).read_text())
    return extract


def write_facilities(clean_dir: Path, facilities: Iterable[Facility]) -> None:
    rows = [(f.cnes, f.municipality, f.name, f.habilitations) for f in facilities]
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE facilities (cnes VARCHAR, municipality VARCHAR, name VARCHAR, "
            "habilitations VARCHAR[])"
        )
        if rows:
            db.executemany("INSERT INTO facilities VALUES (?, ?, ?, ?)", rows)
        db.execute("COPY facilities TO ? (FORMAT PARQUET)", [str(clean_dir / FACILITIES)])


def read_facilities(clean_dir: Path) -> list[Facility]:
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT cnes, municipality, name, habilitations FROM read_parquet(?) ORDER BY cnes",
            [str(clean_dir / FACILITIES)],
        ).fetchall()
    return [Facility(*row) for row in rows]


def write_centers(clean_dir: Path, topology: Path) -> None:
    """Take each municipality's centroid from the published mesh, with mapshaper."""
    subprocess.run(
        [
            str(MAPSHAPER),
            "-i",
            str(topology),
            "-points",
            "centroid",
            "-o",
            str(clean_dir / CENTERS),
            "format=geojson",
            "force",
        ],
        check=True,
        capture_output=True,
        text=True,
    )


def read_centers(clean_dir: Path) -> dict[str, Coordinates]:
    """Each municipality's code → its centroid."""
    features = json.loads((clean_dir / CENTERS).read_text())["features"]
    return {
        feature["properties"]["CD_MUN"]: Coordinates(*feature["geometry"]["coordinates"])
        for feature in features
    }


def write_nearby(clean_dir: Path, nearby: Mapping[str, Sequence[NearbyFacility]]) -> None:
    (clean_dir / NEARBY).write_text(
        json.dumps({code: [asdict(entry) for entry in entries] for code, entries in nearby.items()})
    )


def read_nearby(clean_dir: Path) -> dict[str, list[NearbyFacility]]:
    """Each municipality's code → its nearby services, from the nearest."""
    return {
        code: [NearbyFacility(entry["cnes"], entry["distance_km"]) for entry in entries]
        for code, entries in json.loads((clean_dir / NEARBY).read_text()).items()
    }
