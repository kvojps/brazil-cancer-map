"""The archive list in `data/raw/`, and the population table in `data/clean/`."""

import csv
import json
import tempfile
from collections.abc import Iterable, Iterator
from operator import attrgetter
from pathlib import Path

import duckdb

from .models import PopulationCell, PopulationCoverage

EXTRACT = "extract.json"
POPULATION = "population.parquet"

POPULATION_COLUMNS = ("municipality", "year", "sex", "age", "population")
"""The columns of `population.parquet`, which are the fields of `PopulationCell`."""


def write_archive_names(raw_dir: Path, names: list[str]) -> None:
    (raw_dir / EXTRACT).write_text(json.dumps({"files": names}))


def read_archive_names(raw_dir: Path) -> list[str]:
    """The archives of the last download, or those found when it left no list."""
    extract = raw_dir / EXTRACT
    names: list[str] = (
        json.loads(extract.read_text())["files"]
        if extract.exists()
        else sorted(path.name for path in raw_dir.glob("POPSBR*.zip"))
    )
    if not names:
        raise ValueError("no POPSVS archives to clean")
    return names


def write_population(clean_dir: Path, cells: Iterable[PopulationCell]) -> None:
    """Write the cells through a CSV on disk, as the table doesn't fit in memory.

    The previous table is only replaced once the new one is complete.
    """
    destination = clean_dir / POPULATION
    staged = destination.with_suffix(".parquet.part")
    with tempfile.TemporaryDirectory() as temporary:
        table = Path(temporary) / "population.csv"
        with table.open("w", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(POPULATION_COLUMNS)
            writer.writerows(map(attrgetter(*POPULATION_COLUMNS), cells))
        with duckdb.connect() as db:
            db.execute(
                """COPY (SELECT * FROM read_csv(?, header=true, columns={
                'municipality':'VARCHAR', 'year':'INTEGER', 'sex':'INTEGER',
                'age':'INTEGER', 'population':'BIGINT'})) TO ? (FORMAT PARQUET)""",
                [str(table), str(staged)],
            )
        staged.replace(destination)


def read_coverage(clean_dir: Path) -> Iterator[PopulationCoverage]:
    """Summarize the cells by municipality and year inside DuckDB, and stream the summaries."""
    with duckdb.connect() as db:
        db.read_parquet(str(clean_dir / POPULATION)).create_view("population")
        rows = db.execute(
            """SELECT municipality, year, count(*), count(DISTINCT (sex, age)),
            count(*) FILTER (municipality IS NULL OR year IS NULL OR sex IS NULL
                OR age IS NULL OR population IS NULL),
            min(sex), max(sex), min(age), max(age), min(population), sum(population)
            FROM population GROUP BY municipality, year"""
        )
        while batch := rows.fetchmany(10_000):
            for row in batch:
                yield PopulationCoverage(*row)
