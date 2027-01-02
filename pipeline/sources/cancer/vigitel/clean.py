"""Read the documented fields of the harmonized interviews, rejecting incompatible editions."""

import csv
import io
import math
import zipfile
from collections.abc import Iterable, Iterator, Mapping
from datetime import UTC, datetime
from pathlib import Path

from .models import SMOKER, WEIGHT, Interview

MINIMUM_AGE = 18


def read_interviews(path: Path) -> Iterator[Interview]:
    """Stream the interviews of a CSV, or of the only CSV in a ZIP."""
    if path.suffix.lower() == ".zip":
        with zipfile.ZipFile(path) as archive:
            members = [m for m in archive.namelist() if m.lower().endswith(".csv")]
            if len(members) != 1:
                raise ValueError("Vigitel archive must contain exactly one CSV")
            with archive.open(members[0]) as member:
                yield from _parse(io.TextIOWrapper(member, encoding="latin1"))
    else:
        with path.open(encoding="latin1", newline="") as lines:
            yield from _parse(lines)


def _parse(lines: Iterable[str]) -> Iterator[Interview]:
    rows = csv.DictReader(lines)
    if not {"ano", "cidade", "q6", SMOKER, WEIGHT} <= set(rows.fieldnames or []):
        raise ValueError("Vigitel requires harmonized ano/cidade/q6/fumante/pesorake2025 columns")
    current_year = datetime.now(UTC).year
    for row in rows:
        yield _interview(row, current_year)


def _interview(row: Mapping[str, str], current_year: int) -> Interview:
    year, city = int(row["ano"]), int(row["cidade"])
    smoker, weight = float(row[SMOKER]), float(row[WEIGHT])
    if (
        not 2006 <= year <= current_year
        or not 1 <= city <= 27
        or float(row["q6"]) < MINIMUM_AGE
        or smoker not in (0, 1)
        or not math.isfinite(weight)
        or weight <= 0
    ):
        raise ValueError("Invalid Vigitel interview; never silently discard survey weights")
    return Interview(year, city, smoker, weight)
