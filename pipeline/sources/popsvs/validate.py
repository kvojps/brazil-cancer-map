"""Check that the population is complete and plausible in every UF and in the country."""

import re
from collections import Counter
from collections.abc import Iterable, Mapping
from typing import NamedTuple

from .models import MAX_AGE, SEXES, PopulationCoverage

YEARS = range(2000, 2026)
CELLS = len(SEXES) * (MAX_AGE + 1)
"""Every sex and age of a municipality in a year."""

STATE_BASELINES = {
    "11": 1.6,
    "12": 0.8,
    "13": 4.0,
    "14": 0.6,
    "15": 8.1,
    "16": 0.7,
    "17": 1.5,
    "21": 6.8,
    "22": 3.3,
    "23": 8.8,
    "24": 3.3,
    "25": 4.0,
    "26": 9.1,
    "27": 3.1,
    "28": 2.2,
    "29": 14.1,
    "31": 20.5,
    "32": 3.8,
    "33": 16.1,
    "35": 44.4,
    "41": 11.4,
    "42": 7.6,
    "43": 10.9,
    "50": 2.8,
    "51": 3.7,
    "52": 7.1,
    "53": 2.8,
}


class StateYear(NamedTuple):
    year: int
    uf: str


def check_population(coverage: Iterable[PopulationCoverage]) -> None:
    """Every cell is checked before any total, so a broken table is reported as such."""
    totals: Counter[StateYear] = Counter()
    for area in coverage:
        if (
            area.municipality is None
            or area.year is None
            or area.population is None
            or not _is_complete(area)
        ):
            raise ValueError("invalid or incomplete POPSVS population cells")
        totals[StateYear(area.year, area.municipality[:2])] += area.population
    _check_totals(totals)


def _is_complete(area: PopulationCoverage) -> bool:
    """Whether the area has each valid cell exactly once."""
    return (
        area.incomplete_cells == 0
        and area.cells == area.distinct_cells == CELLS
        and re.fullmatch("[0-9]{6}", area.municipality or "") is not None
        and area.year in YEARS
        and _within(area.min_sex, area.max_sex, SEXES[0], SEXES[-1])
        and _within(area.min_age, area.max_age, 0, MAX_AGE)
        and area.min_population is not None
        and area.min_population >= 0
    )


def _within(low: int | None, high: int | None, first: int, last: int) -> bool:
    return low is not None and high is not None and first <= low and high <= last


def _check_totals(totals: Mapping[StateYear, int]) -> None:
    national: Counter[int] = Counter()
    states: dict[int, set[str]] = {}
    for (year, uf), total in sorted(totals.items()):
        baseline = STATE_BASELINES.get(uf)
        if baseline is None or not baseline * 450_000 <= total <= baseline * 1_550_000:
            raise ValueError(f"POPSVS {year}: implausible UF {uf} population {total}")
        national[year] += total
        states.setdefault(year, set()).add(uf)
    if not national or any(
        not 160_000_000 <= total <= 230_000_000 or states[year] != STATE_BASELINES.keys()
        for year, total in national.items()
    ):
        raise ValueError("implausible Brazil population or missing UFs")
