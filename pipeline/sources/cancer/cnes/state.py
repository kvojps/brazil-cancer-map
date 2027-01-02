"""The CNES files in `data/clean/`, and the `extract.json` that the download leaves.

The municipal centers are read and written by `pipeline.shared.territory`.
"""

import json
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict
from pathlib import Path

import duckdb

from .models import CnesValidationError, Extract, Facility, NearbyFacility, NearestService

EXTRACT = "extract.json"
FACILITIES = "facilities.parquet"
NEARBY = "nearby.json"
NEAREST = "nearest_services.json"


def write_extract(directory: Path, extract: Extract) -> None:
    (directory / EXTRACT).write_text(json.dumps(asdict(extract)))


def read_extract(directory: Path) -> Extract:
    """Read the record of the download, from the raw directory or from the clean one."""
    return Extract(**json.loads((directory / EXTRACT).read_text()))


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


def write_nearest(clean_dir: Path, nearest: Mapping[str, NearestService]) -> None:
    (clean_dir / NEAREST).write_text(
        json.dumps({code: asdict(service) for code, service in nearest.items()})
    )


def read_nearest(clean_dir: Path) -> dict[str, NearestService]:
    """Each municipality's code → its nearest service."""
    path = clean_dir / NEAREST
    if not path.exists():
        raise CnesValidationError(
            "this state predates the nearest service; run the compute step again"
        )
    return {
        code: NearestService(**service) for code, service in json.loads(path.read_text()).items()
    }
