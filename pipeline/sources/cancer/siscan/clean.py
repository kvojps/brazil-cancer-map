"""Count the screening examinations of each annual CSV by municipality of residence."""

import re
from pathlib import Path

import duckdb

from .models import YEARS, Screening


def year_of(path: Path, screening: Screening) -> int | None:
    """The year of a raw file of this screening, or None for any other file."""
    pattern = rf"{re.escape(screening.file_prefix)}_({'|'.join(map(str, YEARS))})\.csv"
    match = re.fullmatch(pattern, path.name, re.IGNORECASE)
    return int(match[1]) if match else None


def reduce_exams(path: Path, year: int, screening: Screening, destination: Path) -> None:
    """Reduce a CSV to a Parquet table inside DuckDB, without holding it in memory.

    The previous table is only replaced once the new one is checked.
    """
    staged = destination.with_suffix(".parquet.part")
    screening_filter = (
        "AND try_cast(CO_IND_CLINICA AS INTEGER) = 2" if screening.has_indication else ""
    )
    with duckdb.connect() as db:
        db.execute(
            f"""COPY (SELECT CAST({screening.year_column} AS INTEGER) AS year,
            trim(CO_MUN_RESIDENCIA) AS municipality, count(*) AS exams
            FROM read_csv(?, delim=';', header=true, all_varchar=true)
            WHERE try_cast(CO_IDADE_PACIENTE AS INTEGER)
                BETWEEN {screening.min_age} AND {screening.max_age}
            AND trim(SG_SEXO) = 'F' {screening_filter}
            GROUP BY ALL) TO ? (FORMAT PARQUET)""",
            [str(path), str(staged)],
        )
        years = db.execute("SELECT DISTINCT year FROM read_parquet(?)", [str(staged)]).fetchall()
        if years != [(year,)]:
            raise ValueError(f"{path.name}: empty screening extract or unexpected year")
    staged.replace(destination)
