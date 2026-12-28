"""The SISCAN files in `data/clean/`, and the population read from POPSVS's."""

import json
from collections.abc import Collection, Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import duckdb

from pipeline.shared.statistics.cascade import Origin
from pipeline.shared.statistics.population import Population, PopulationResult

from .models import (
    YEARS,
    Extract,
    MapLayer,
    MunicipalityScreening,
    MunicipalityYear,
    Period,
    ProfileData,
    Screening,
    SeriesPoint,
)

EXAMS = "exams"
"""Folder with the counts of each year (Parquet) and the file they came from (JSON)."""
LAYER = "layer.json"
PROFILES = "profiles.json"

FEMALE = 2
"""Sex as coded by POPSVS."""


def exams_path(clean_dir: Path, year: int) -> Path:
    """The counts of one year, written by `clean.reduce_exams`."""
    return clean_dir / EXAMS / f"{year}.parquet"


def read_exams(clean_dir: Path) -> dict[MunicipalityYear, int]:
    """The examinations of every year, including residences outside the mesh."""
    files = [exams_path(clean_dir, year) for year in YEARS]
    if any(not path.exists() for path in files):
        raise ValueError("SISCAN requires all annual files for 2016–2025")
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT municipality, year, sum(exams) FROM read_parquet(?) GROUP BY ALL",
            [[str(path) for path in files]],
        ).fetchall()
    return {MunicipalityYear(municipality, year): exams for municipality, year, exams in rows}


def write_extract(clean_dir: Path, year: int, raw: Path) -> None:
    """Record which file was read, and that it was read today."""
    _extract_path(clean_dir, year).write_text(
        json.dumps(
            {
                "extracted_at": datetime.now(UTC).date().isoformat(),
                "file": raw.name,
                "size": raw.stat().st_size,
                "modified": raw.stat().st_mtime,
            }
        )
    )


def read_extract(clean_dir: Path, year: int) -> Extract:
    extract = _read_json(_extract_path(clean_dir, year))
    return Extract(
        extracted_at=extract["extracted_at"],
        file=extract["file"],
        size=extract.get("size"),
        modified=extract.get("modified"),
    )


def reduced_extract(clean_dir: Path, year: int) -> Extract | None:
    """The extract of a year whose counts are ready, or None when it has to be made."""
    if _extract_path(clean_dir, year).exists() and exams_path(clean_dir, year).exists():
        return read_extract(clean_dir, year)
    return None


def read_population(
    path: Path, municipalities: Collection[str], screening: Screening
) -> dict[tuple[str, int], PopulationResult]:
    """The women of the screening's ages, by municipality and year."""
    return Population(path).get_many(
        municipalities, YEARS, sex=FEMALE, min_age=screening.min_age, max_age=screening.max_age
    )


def write_layer(clean_dir: Path, layer: MapLayer) -> None:
    _write_json(clean_dir / LAYER, layer.document())


def read_layer(clean_dir: Path) -> MapLayer:
    document = _read_json(clean_dir / LAYER)
    return MapLayer(
        period=Period(**{**document["period"], "trend": tuple(document["period"]["trend"])}),
        municipalities=_municipalities(document["municipalities"]),
    )


def write_profiles(clean_dir: Path, profiles: ProfileData) -> None:
    _write_json(clean_dir / PROFILES, profiles.document())


def read_profiles(clean_dir: Path) -> ProfileData:
    document = _read_json(clean_dir / PROFILES)
    return ProfileData(
        municipalities=_municipalities(document["municipalities"]),
        series_ids={code: shown["series_id"] for code, shown in document["municipalities"].items()},
        series={
            area: [SeriesPoint(p["year"], p["value"], p["provisional"]) for p in points]
            for area, points in document["series"].items()
        },
        uf_trends=document["uf_trends"],
    )


def _municipalities(document: Mapping[str, Any]) -> dict[str, MunicipalityScreening]:
    return {
        code: MunicipalityScreening(
            origin=Origin(shown["origin"]),
            value=shown["value"],
            trend=shown["trend"],
            status=shown["status"],
            status_note=shown["status_note"],
        )
        for code, shown in document.items()
    }


def _extract_path(clean_dir: Path, year: int) -> Path:
    return clean_dir / EXAMS / f"{year}.json"


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text())


def _write_json(path: Path, content: object) -> None:
    path.write_text(json.dumps(content, allow_nan=False))
