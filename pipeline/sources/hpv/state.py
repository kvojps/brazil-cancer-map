"""The HPV files in `data/clean/`, apart from the monthly extracts, which only the audit uses."""

import json
from collections.abc import Iterable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import duckdb

from .models import CensusRow, CohortRecord, HpvResult, LegacyDoses, OfficialCohorts

OFFICIAL = "official.json"
CENSUS = "census.parquet"
LEGACY = "legacy.parquet"
LEGACY_METADATA = "legacy.json"
RESULT = "computed.json"


def read_official(clean_dir: Path) -> OfficialCohorts:
    """The cohorts, in the file that `download_official_cohorts` writes."""
    document = json.loads((clean_dir / OFFICIAL).read_text())
    return OfficialCohorts(
        source_url=document.get("source_url"),
        extracted_at=document.get("extracted_at"),
        years=document.get("years"),
        records=[
            CohortRecord(
                year=record["year"],
                municipality=record["municipality"],
                sex=record["sex"],
                coverage=record["coverage"],
                vaccinated=record["vaccinated"],
                population=record["population"],
            )
            for record in document["records"]
        ],
    )


def read_extraction_date(clean_dir: Path) -> str:
    """When the cohorts were extracted, for the manifest, which is never published without it."""
    extracted_at: str = json.loads((clean_dir / OFFICIAL).read_text())["extracted_at"]
    return extracted_at


def write_census(clean_dir: Path, rows: Iterable[CensusRow]) -> None:
    """Replace the file only when it is complete: `download` doesn't fetch it again."""
    destination = clean_dir / CENSUS
    partial = destination.with_suffix(".parquet.part")
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE census (municipality VARCHAR, sex VARCHAR, age INTEGER, "
            "population BIGINT)"
        )
        db.executemany(
            "INSERT INTO census VALUES (?,?,?,?)",
            [(row.municipality, row.sex, row.age, row.population) for row in rows],
        )
        db.execute("COPY census TO ? (FORMAT PARQUET)", [str(partial)])
    partial.replace(destination)


def read_census(clean_dir: Path) -> list[CensusRow]:
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT municipality, sex, age, population FROM read_parquet(?)",
            [str(clean_dir / CENSUS)],
        ).fetchall()
    return [CensusRow(*row) for row in rows]


def write_legacy(
    clean_dir: Path, doses: Iterable[LegacyDoses], *, source_url: str, years: Iterable[int]
) -> None:
    """Write the doses, then the metadata that declares them complete."""
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE legacy (year INTEGER, municipality VARCHAR, sex VARCHAR, age INTEGER, "
            "vaccinated BIGINT)"
        )
        db.executemany(
            "INSERT INTO legacy VALUES (?,?,?,?,?)",
            [(row.year, row.municipality, row.sex, row.age, row.vaccinated) for row in doses],
        )
        db.execute("COPY legacy TO ? (FORMAT PARQUET)", [str(clean_dir / LEGACY)])
    (clean_dir / LEGACY_METADATA).write_text(
        json.dumps(
            {
                "source_url": source_url,
                "complete_years": list(years),
                "dose": "D1",
                "extracted_at": datetime.now(UTC).date().isoformat(),
            }
        )
    )


def read_legacy_metadata(clean_dir: Path) -> dict[str, Any]:
    metadata: dict[str, Any] = json.loads((clean_dir / LEGACY_METADATA).read_text())
    return metadata


def has_legacy(clean_dir: Path) -> bool:
    return (clean_dir / LEGACY).exists() and (clean_dir / LEGACY_METADATA).exists()


def write_result(clean_dir: Path, result: HpvResult) -> None:
    clean_dir.mkdir(parents=True, exist_ok=True)
    (clean_dir / RESULT).write_text(json.dumps(result.document(), allow_nan=False))


def read_result(clean_dir: Path) -> HpvResult:
    return HpvResult.from_document(json.loads((clean_dir / RESULT).read_text()))
