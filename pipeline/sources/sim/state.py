"""The SIM files in `data/clean/`, and the population read from POPSVS's."""

import json
from collections.abc import Collection, Iterable, Iterator, Mapping
from dataclasses import asdict
from datetime import UTC, datetime
from operator import attrgetter
from pathlib import Path
from typing import Any

import duckdb

from pipeline.shared.statistics.cascade import Origin
from pipeline.shared.statistics.population import Population

from .models import (
    AGE_GROUPS,
    YEARS,
    AgeGroupPopulation,
    C55Allocation,
    C55Report,
    CancerMortality,
    DeathCount,
    MunicipalityMortality,
    Period,
    SeriesPoint,
    UnadjustedFigures,
    raw_file_name,
)

DEATHS = "deaths.parquet"
C55_ALLOCATIONS = "c55-adjustment.json"
C55_REPORT = "c55-validation.json"
RESULTS = "computed.json"
UNADJUSTED = "validation.json"
EXTRACT = "extract.json"

DEATH_COLUMNS = (
    "year",
    "municipality",
    "cancer_type",
    "age_group",
    "deaths",
    "unadjusted_deaths",
    "adjustment_calculable",
)
"""The columns of `deaths.parquet`, which are the fields of `DeathCount`."""


def write_allocations(clean_dir: Path, allocations: Iterable[C55Allocation]) -> None:
    _write_json(clean_dir / C55_ALLOCATIONS, {"cells": [asdict(cell) for cell in allocations]})


def read_allocations(clean_dir: Path) -> list[C55Allocation]:
    return [
        C55Allocation(
            year=cell["year"],
            municipality=cell["municipality"],
            age_group=cell["age_group"],
            c53=cell["c53"],
            c54=cell["c54"],
            c55=cell["c55"],
            c53_adjusted=cell["c53_adjusted"],
            c54_adjusted=cell["c54_adjusted"],
            proportion_source=cell["proportion_source"],
            adjustment_calculable=cell["adjustment_calculable"],
        )
        for cell in _read_json(clean_dir / C55_ALLOCATIONS)["cells"]
    ]


def write_deaths(clean_dir: Path, deaths: Iterable[DeathCount]) -> None:
    rows = list(map(attrgetter(*DEATH_COLUMNS), deaths))
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE deaths(year INTEGER, municipality VARCHAR, cancer_type VARCHAR, "
            "age_group INTEGER, deaths DOUBLE, unadjusted_deaths BIGINT, "
            "adjustment_calculable BOOLEAN)"
        )
        if rows:
            db.executemany("INSERT INTO deaths VALUES (?, ?, ?, ?, ?, ?, ?)", rows)
        db.execute("COPY deaths TO ? (FORMAT PARQUET)", [str(clean_dir / DEATHS)])


def read_deaths(clean_dir: Path, cancer_type: str | None = None) -> Iterator[DeathCount]:
    """Stream the counts of one cancer type, or of all, in the order they were written.

    The order matters: the sums of fractional deaths depend on it in the last digit.
    """
    with duckdb.connect() as db:
        rows = db.execute(
            f"SELECT {', '.join(DEATH_COLUMNS)} FROM read_parquet($path) "
            "WHERE $cancer_type IS NULL OR cancer_type = $cancer_type",
            {"path": str(clean_dir / DEATHS), "cancer_type": cancer_type},
        )
        while batch := rows.fetchmany(10_000):
            for row in batch:
                yield DeathCount(*row)


def write_extract(clean_dir: Path) -> None:
    """Record which files were read, and that they were read today."""
    _write_json(
        clean_dir / EXTRACT,
        {
            "extracted_at": datetime.now(UTC).date().isoformat(),
            "files": [raw_file_name(year) for year in YEARS],
        },
    )


def read_extract(clean_dir: Path) -> dict[str, Any]:
    extract: dict[str, Any] = _read_json(clean_dir / EXTRACT)
    return extract


def read_population(
    path: Path, municipalities: Collection[str], sex: int | None
) -> Iterator[AgeGroupPopulation]:
    """Stream the denominators, one age group at a time so that they fit in memory."""
    population = Population(path)
    for age in AGE_GROUPS:
        yield AgeGroupPopulation(
            age,
            population.get_many(
                municipalities, YEARS, sex=sex, min_age=age, max_age=min(age + 4, 80)
            ),
        )


def write_results(clean_dir: Path, results: Mapping[str, CancerMortality]) -> None:
    _write_json(
        clean_dir / RESULTS, {cancer: result.document() for cancer, result in results.items()}
    )


def read_results(clean_dir: Path) -> dict[str, CancerMortality]:
    return {
        cancer_type: _result(cancer_type, document)
        for cancer_type, document in _read_json(clean_dir / RESULTS).items()
    }


def _result(cancer_type: str, document: Mapping[str, Any]) -> CancerMortality:
    return CancerMortality(
        cancer_type=cancer_type,
        period=Period(**{**document["period"], "trend": tuple(document["period"]["trend"])}),
        municipalities={
            code: MunicipalityMortality(
                origin=Origin(shown["origin"]),
                value=shown["value"],
                trend=shown["trend"],
                adjustment_note=shown.get("adjustment_note"),
                series_id=shown["series_id"],
            )
            for code, shown in document["municipalities"].items()
        },
        series={
            area: [SeriesPoint(p["year"], p["value"], p["provisional"]) for p in points]
            for area, points in document["series"].items()
        },
        national_trend=document["national_trend"],
        national_adjustment_note=document.get("national_adjustment_note"),
    )


def write_unadjusted(clean_dir: Path, figures: Mapping[str, UnadjustedFigures]) -> None:
    _write_json(clean_dir / UNADJUSTED, {key: asdict(value) for key, value in figures.items()})


def read_unadjusted(clean_dir: Path) -> dict[str, UnadjustedFigures]:
    """The figures compared with the Atlas, by `atlas_key`."""
    return {
        key: UnadjustedFigures(value["deaths"], value["rate"])
        for key, value in _read_json(clean_dir / UNADJUSTED).items()
    }


def write_c55_report(clean_dir: Path, report: C55Report) -> None:
    _write_json(
        clean_dir / C55_REPORT,
        {
            "passed": report.summary is not None,
            "years": list(YEARS),
            **(asdict(report.summary) if report.summary else {}),
            **({"error": report.error} if report.error is not None else {}),
        },
    )


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text())


def _write_json(path: Path, content: object) -> None:
    path.write_text(json.dumps(content, allow_nan=False))
