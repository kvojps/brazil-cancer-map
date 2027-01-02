"""Count cancer deaths by residence and redistribute the C55 deaths (cancer spec, section 6.2).

C55 is the uterus with its part unspecified. Its deaths are split between cervix
(C53) and uterine body (C54) in the proportion observed in the same UF, year and
age group, or in the country when the UF has none.
"""

import tempfile
from collections import Counter, defaultdict
from collections.abc import Iterable, Iterator, Mapping
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path
from typing import Any, NamedTuple

import datasus_dbc
import dbfread

from .models import (
    C55_ADJUSTED,
    FEMALE,
    NATIONAL,
    SEX_OF,
    UNKNOWN_AGE,
    YEARS,
    C55Allocation,
    DeathCount,
    ResidenceCell,
    raw_file_name,
)

CAUSES_OF = {
    "all": frozenset(f"C{n:02d}" for n in range(98) if n != 44),
    "breast": frozenset({"C50"}),
    "cervix": frozenset({"C53"}),
    "prostate": frozenset({"C61"}),
    "lung": frozenset({"C33", "C34"}),
    "colorectal": frozenset({"C18", "C19", "C20", "C21"}),
}
"""ICD-10 categories of each cancer type; "all" leaves out non-melanoma skin cancer (C44)."""

UTERINE_CAUSES = frozenset({"C53", "C54", "C55"})
NON_FETAL = "2"


@dataclass(frozen=True, slots=True)
class DeathRecord:
    """The fields of a SIM record that this source uses, as text."""

    municipality: str
    cause: str
    sex: str
    age: str
    date: str
    death_type: str


RAW_FIELDS = ("CODMUNRES", "CAUSABAS", "SEXO", "IDADE", "DTOBITO", "TIPOBITO")
"""The SIM name of each `DeathRecord` field, in the same order."""


class DeathCell(NamedTuple):
    """The key of a row of `deaths.parquet`."""

    year: int
    municipality: str
    cancer_type: str
    age_group: int


@dataclass(frozen=True, slots=True)
class CancerDeaths:
    """Deaths counted from the records, before any redistribution."""

    by_cancer_type: Counter[DeathCell] = field(default_factory=Counter)
    uterine: defaultdict[ResidenceCell, Counter[str]] = field(
        default_factory=lambda: defaultdict(Counter)
    )
    """Women's deaths by C53, C54 and C55 in each residence cell."""


class ProportionCell(NamedTuple):
    """Where a C53 share is measured: a UF code or the country."""

    year: int
    area: str
    age_group: int


def read_raw_deaths(raw_dir: Path) -> Iterator[DeathRecord]:
    """Stream the non-fetal deaths of every annual file."""
    for year in YEARS:
        name = raw_file_name(year)
        for record in read_records(raw_dir / name):
            if record.death_type != NON_FETAL:
                continue
            if record.date[-4:] != str(year):
                raise ValueError(f"{name}: unexpected death year")
            yield record


def read_records(path: Path) -> Iterator[DeathRecord]:
    """Stream a DBC without parsing its many unused fields."""
    with tempfile.TemporaryDirectory() as workdir:
        dbf = Path(workdir) / "deaths.dbf"
        datasus_dbc.decompress(str(path), str(dbf))
        table = dbfread.DBF(str(dbf), encoding="latin-1")
        columns = _column_slices(table, path.name)
        with dbf.open("rb") as stream:
            stream.seek(table.header.headerlen)
            for _ in range(table.header.numrecords):
                record = stream.read(table.header.recordlen)
                if len(record) != table.header.recordlen:
                    raise ValueError(f"{path.name}: truncated DBF record")
                if record[:1] == b" ":  # Any other marker is a deleted record.
                    yield DeathRecord(
                        *[record[column].decode("latin-1").strip() for column in columns]
                    )


def _column_slices(table: Any, file_name: str) -> list[slice]:
    """Where each of `RAW_FIELDS` sits in a fixed-width record."""
    slices = {}
    offset = 1  # Each record starts with its deletion marker.
    for column in table.fields:
        if column.name in RAW_FIELDS:
            if column.type != "C":
                raise ValueError(f"{file_name}: expected character field {column.name}")
            slices[column.name] = slice(offset, offset + column.length)
        offset += column.length
    if len(slices) != len(RAW_FIELDS):
        raise ValueError(f"{file_name}: missing SIM fields")
    return [slices[name] for name in RAW_FIELDS]


def count_deaths(records: Iterable[DeathRecord]) -> CancerDeaths:
    """Count the deaths of each cancer type, skipping residences without a valid code."""
    counted = CancerDeaths()
    for record in records:
        code, cause = record.municipality, record.cause[:3]
        cancer_types = cancer_types_of(cause, record.sex)
        if not cancer_types or len(code) != 6 or not code.isdigit():
            continue
        year, group = int(record.date[-4:]), age_group(record.age)
        if cause in UTERINE_CAUSES and record.sex == str(FEMALE):
            counted.uterine[ResidenceCell(year, code, group)][cause] += 1
        for cancer_type in cancer_types:
            counted.by_cancer_type[DeathCell(year, code, cancer_type, group)] += 1
    return counted


@cache
def cancer_types_of(cause: str, sex: str) -> tuple[str, ...]:
    """The cancer types that a death counts in, by ICD-10 category and SIM sex."""
    return tuple(
        cancer_type
        for cancer_type, only_sex in SEX_OF.items()
        if cause in CAUSES_OF[cancer_type] and (only_sex is None or sex == str(only_sex))
    )


def age_group(age: str) -> int:
    """First age of the five-year group of a SIM age, whose first digit is the unit.

    0 to 3 are minutes to months, 4 is years and 5 is years above 100.
    """
    if len(age) != 3 or not age.isdigit():
        return UNKNOWN_AGE
    unit = age[0]
    if unit in "0123":
        return 0
    if unit == "4":
        return min(int(age[1:]) // 5 * 5, 80)
    return 80 if unit == "5" else UNKNOWN_AGE


def allocate_c55(uterine: Mapping[ResidenceCell, Counter[str]]) -> list[C55Allocation]:
    """Split the C55 deaths of each residence cell, without rounding."""
    shares = _c53_shares(uterine)
    return [_allocation(cell, causes, shares) for cell, causes in uterine.items()]


def _c53_shares(uterine: Mapping[ResidenceCell, Counter[str]]) -> dict[ProportionCell, float]:
    """C53 / (C53 + C54) by UF and in the country, where there is any such death."""
    totals: defaultdict[ProportionCell, Counter[str]] = defaultdict(Counter)
    for cell, causes in uterine.items():
        for area in (cell.municipality[:2], NATIONAL):
            total = totals[ProportionCell(cell.year, area, cell.age_group)]
            total["C53"] += causes["C53"]
            total["C54"] += causes["C54"]
    return {
        cell: total["C53"] / (total["C53"] + total["C54"])
        for cell, total in totals.items()
        if total["C53"] + total["C54"]
    }


def _allocation(
    cell: ResidenceCell, causes: Counter[str], shares: Mapping[ProportionCell, float]
) -> C55Allocation:
    c53, c54, c55 = causes["C53"], causes["C54"], causes["C55"]
    source: str | None = "uf"
    share = shares.get(ProportionCell(cell.year, cell.municipality[:2], cell.age_group))
    if share is None:
        source = "national"
        share = shares.get(ProportionCell(cell.year, NATIONAL, cell.age_group))
    if share is None:
        source = None
    # Without any proportion the cell must hold only C55: a C53 or C54 would give one.
    to_c53 = None if share is None else c55 * share
    return C55Allocation(
        year=cell.year,
        municipality=cell.municipality,
        age_group=cell.age_group,
        c53=c53,
        c54=c54,
        c55=c55,
        c53_adjusted=None if to_c53 is None else c53 + to_c53,
        c54_adjusted=None if to_c53 is None else c54 + c55 - to_c53,
        proportion_source=source,
        adjustment_calculable=to_c53 is not None,
    )


def adjusted_counts(
    deaths: Mapping[DeathCell, int], allocations: Iterable[C55Allocation]
) -> Iterator[DeathCount]:
    """Every count with the allocated C55 deaths, and the original beside it.

    Cells that only had C55 deaths come last, with no unadjusted death.
    """
    adjusted: dict[DeathCell, float] = dict(deaths)
    uncalculable = set()
    for allocation in allocations:
        cell = DeathCell(
            allocation.year, allocation.municipality, C55_ADJUSTED, allocation.age_group
        )
        if allocation.c53_adjusted is None:
            uncalculable.add(cell)
            adjusted[cell] = allocation.c53
        elif allocation.c55:
            adjusted[cell] = allocation.c53_adjusted
    for cell, count in adjusted.items():
        yield DeathCount(
            year=cell.year,
            municipality=cell.municipality,
            cancer_type=cell.cancer_type,
            age_group=cell.age_group,
            deaths=count,
            unadjusted_deaths=deaths.get(cell, 0),
            adjustment_calculable=cell not in uncalculable,
        )
