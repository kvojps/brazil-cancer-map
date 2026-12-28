"""The Vigitel files in `data/clean/`."""

import csv
import hashlib
import json
from collections.abc import Iterable, Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import duckdb

from pipeline.shared.statistics.trend import Trend, TrendClass

from .models import (
    SMOKER,
    SOURCE,
    WEIGHT,
    CapitalSmoking,
    CapitalSums,
    Extract,
    Interview,
    NationalSums,
    SeriesPoint,
)

INTERVIEWS = "interviews.parquet"
EXTRACT = "extraction.json"
NATIONAL = "validation.json"
"""The national prevalence, used only to compare with the official report."""
RESULTS = "computed.json"


def write_interviews(clean_dir: Path, interviews: Iterable[Interview]) -> None:
    """Write through a temporary CSV, so that the interviews never fill the memory."""
    clean_dir.mkdir(parents=True, exist_ok=True)
    reduced = clean_dir / "interviews.csv.part"
    try:
        with reduced.open("w", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(["year", "city", "smoker", "weight"])
            for interview in interviews:
                writer.writerow(
                    [interview.year, interview.city, interview.smoker, interview.weight]
                )
        with duckdb.connect() as db:
            db.execute(
                "COPY (SELECT * FROM read_csv(?, header=true)) TO ? (FORMAT PARQUET)",
                [str(reduced), str(clean_dir / INTERVIEWS)],
            )
    finally:
        reduced.unlink(missing_ok=True)


def read_capital_sums(clean_dir: Path) -> list[CapitalSums]:
    """The interviews added up by capital and year, in order of year."""
    with duckdb.connect() as db:
        rows = db.execute(
            """WITH means AS (
                SELECT year, city, sum(weight*smoker) AS s, sum(weight) AS w,
                    sum(weight*smoker)/sum(weight) AS p
                FROM read_parquet($path) GROUP BY ALL)
            SELECT m.year, m.city, m.s, m.w, sum(pow(i.weight*(i.smoker-m.p),2)), count(*)
            FROM means m JOIN read_parquet($path) i USING(year,city)
            GROUP BY m.year,m.city,m.s,m.w,m.p ORDER BY m.year,m.city""",
            {"path": str(clean_dir / INTERVIEWS)},
        ).fetchall()
    return [CapitalSums(*row) for row in rows]


def read_national_sums(clean_dir: Path) -> list[NationalSums]:
    """The interviews of all the capitals added up by year."""
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT year, sum(weight*smoker), sum(weight) FROM read_parquet(?) GROUP BY year",
            [str(clean_dir / INTERVIEWS)],
        ).fetchall()
    return [NationalSums(*row) for row in rows]


def write_extract(clean_dir: Path, raw: Path) -> None:
    """Record which file was read, and that it was read today."""
    with raw.open("rb") as stream:
        checksum = hashlib.file_digest(stream, "sha256").hexdigest()
    extract = Extract(
        extracted_at=datetime.now(UTC).date().isoformat(),
        input_file=raw.name,
        input_sha256=checksum,
        weight=WEIGHT,
        indicator=SMOKER,
        source=SOURCE,
    )
    (clean_dir / EXTRACT).write_text(json.dumps(extract))


def read_extract(clean_dir: Path) -> Extract:
    extract: Extract = _read_json(clean_dir / EXTRACT)
    return extract


def write_national(clean_dir: Path, prevalence: Mapping[str, float]) -> None:
    _write_json(clean_dir / NATIONAL, prevalence)


def read_national(clean_dir: Path) -> dict[str, float]:
    prevalence: dict[str, float] = _read_json(clean_dir / NATIONAL)
    return prevalence


def write_results(clean_dir: Path, results: Mapping[str, CapitalSmoking]) -> None:
    _write_json(clean_dir / RESULTS, {uf: result.document() for uf, result in results.items()})


def read_results(clean_dir: Path) -> dict[str, CapitalSmoking]:
    return {uf: _result(document) for uf, document in _read_json(clean_dir / RESULTS).items()}


def _result(document: Mapping[str, Any]) -> CapitalSmoking:
    trend = document["trend"]
    return CapitalSmoking(
        capital_name=document["capital_name"],
        series=[SeriesPoint(**point) for point in document["series"]],
        status=document["status"],
        trend=Trend(**{**trend, "trend_class": TrendClass(trend["trend_class"])})
        if trend
        else None,
        extract=Extract(
            extracted_at=document["extracted_at"],
            input_file=document["input_file"],
            input_sha256=document["input_sha256"],
            weight=document["weight"],
            indicator=document["indicator"],
            source=document["source"],
        ),
    )


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text())


def _write_json(path: Path, content: object) -> None:
    path.write_text(json.dumps(content, allow_nan=False))
