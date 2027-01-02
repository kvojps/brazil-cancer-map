"""Check the computed mortality against INCA's Atlas and the C55 redistribution."""

import math
from collections.abc import Collection, Iterable, Mapping, Sequence
from typing import Any

from .models import (
    C55_ADJUSTED,
    NATIONAL,
    SEX_OF,
    YEARS,
    AnnualUterineDeaths,
    AreaYear,
    C55Allocation,
    C55Summary,
    CancerMortality,
    DeathCount,
    SeriesPoint,
    UnadjustedFigures,
    areas_of,
    atlas_key,
)

ATLAS_TOLERANCE = 0.03
"""Accepted distance from the Atlas rate, relative to it. The deaths must be equal."""

MAXIMUM_RATE = 10000
"""Per 100,000. Above it, a rate is implausible."""

UNADJUSTED = "breast"
"""A cancer type that C55 does not touch, whose series the adjusted one must match."""


def check_atlas(reference: Mapping[str, Any], figures: Mapping[str, UnadjustedFigures]) -> None:
    """Compare the figures before the redistribution with a sample of INCA's Atlas."""
    checks = reference["checks"]
    if not checks or not reference["source"].startswith("https://"):
        raise ValueError("SIM requires documented Atlas reference checks")
    for check in checks:
        computed = figures[atlas_key(check["cancer_type"], check["area"], check["year"])]
        official_rate = check["rate"]
        if (
            computed.deaths != check["deaths"]
            or not math.isfinite(official_rate)
            or official_rate < 0
            or not math.isfinite(computed.rate)
            or abs(computed.rate - official_rate) > ATLAS_TOLERANCE * official_rate
        ):
            raise ValueError(f"SIM differs from Atlas: {check}")


def check_cancer_types(results: Mapping[str, CancerMortality]) -> None:
    if results.keys() != SEX_OF.keys():
        raise ValueError("SIM missing cancer types")


def check_results(
    results: Mapping[str, CancerMortality], municipality_codes: Collection[str]
) -> None:
    """Every municipality of the mesh is there, and every rate is plausible."""
    for result in results.values():
        if result.municipalities.keys() != set(municipality_codes):
            raise ValueError("SIM missing mesh municipalities")
        for points in result.series.values():
            if not all(point.value is None or _is_plausible(point.value) for point in points):
                raise ValueError("SIM rate outside plausible range")


def _is_plausible(rate: float) -> bool:
    return math.isfinite(rate) and 0 <= rate <= MAXIMUM_RATE


def check_c55(
    allocations: Sequence[C55Allocation],
    deaths: Iterable[DeathCount],
    results: Mapping[str, CancerMortality],
    immediate_region_of: Mapping[str, str],
) -> C55Summary:
    """Check the redistribution from the allocation of each cell to the published series."""
    _check_conservation(allocations)
    _check_counts(deaths, allocations)
    adjusted = results[C55_ADJUSTED].series
    _check_same_years(adjusted, results[UNADJUSTED].series)
    _check_flagged_rates(adjusted, _uncalculable(allocations, immediate_region_of))
    return C55Summary(
        cells=len(allocations),
        series_points=sum(len(points) for points in adjusted.values()),
        uncalculable_cells=sum(not cell.adjustment_calculable for cell in allocations),
        complete_adjustment=all(cell.adjustment_calculable for cell in allocations),
        national_fallback_cells=sum(
            cell.proportion_source == "national" and cell.c55 > 0 for cell in allocations
        ),
        annual_counts={
            str(year): _annual_deaths([cell for cell in allocations if cell.year == year])
            for year in YEARS
        },
    )


def _check_conservation(allocations: Iterable[C55Allocation]) -> None:
    """Splitting C55 neither creates nor loses deaths, nor takes any from C53 or C54."""
    for cell in allocations:
        if cell.adjustment_calculable and not _conserves_deaths(cell):
            raise ValueError("C55 allocation does not conserve uterine deaths")


def _conserves_deaths(cell: C55Allocation) -> bool:
    c53, c54 = cell.c53_adjusted, cell.c54_adjusted
    return (
        c53 is not None
        and c54 is not None
        and math.isfinite(c53)
        and math.isfinite(c54)
        and math.isclose(c53 + c54, cell.c53 + cell.c54 + cell.c55, abs_tol=1e-9)
        and c53 >= cell.c53
        and c54 >= cell.c54
    )


def _check_counts(deaths: Iterable[DeathCount], allocations: Iterable[C55Allocation]) -> None:
    """The counts used by the rates carry the allocation, and only in the adjusted type."""
    expected = {cell.cell: cell.c53_adjusted for cell in allocations if cell.adjustment_calculable}
    for count in deaths:
        if count.cancer_type != C55_ADJUSTED:
            if count.deaths != count.unadjusted_deaths:
                raise ValueError("C55 changed another cancer type, including all cancers")
        elif count.adjustment_calculable:
            allocated = expected.get(count.cell)
            if allocated is None:
                raise ValueError(str(tuple(count.cell)))  # The report names the missing cell.
            if not math.isclose(count.deaths, allocated, abs_tol=1e-9):
                raise ValueError("C55 adjusted count differs from allocation")


def _check_same_years(
    adjusted: Mapping[str, Sequence[SeriesPoint]], unadjusted: Mapping[str, Sequence[SeriesPoint]]
) -> None:
    """The adjusted type covers the same areas and years as a type without adjustment."""
    if adjusted.keys() != unadjusted.keys():
        raise ValueError("C55 missing geographic series")
    for area, points in adjusted.items():
        years = [point.year for point in points]
        if years != [point.year for point in unadjusted[area]]:
            raise ValueError("C55 adjusted series is incomplete")
        if years != sorted(set(years)) or not set(years) <= set(YEARS):
            raise ValueError("C55 invalid series years")
        if area == NATIONAL and years != list(YEARS):
            raise ValueError("C55 national series is incomplete")


def _uncalculable(
    allocations: Iterable[C55Allocation], immediate_region_of: Mapping[str, str]
) -> set[AreaYear]:
    """Where at least one C55 death could not be redistributed."""
    return {
        AreaYear(area, cell.year)
        for cell in allocations
        if not cell.adjustment_calculable
        for area in areas_of(cell.municipality, immediate_region_of)
    }


def _check_flagged_rates(
    series: Mapping[str, Sequence[SeriesPoint]], uncalculable: Collection[AreaYear]
) -> None:
    """A rate is missing exactly where the adjustment is not calculable."""
    for area, points in series.items():
        for point in points:
            must_be_missing = AreaYear(area, point.year) in uncalculable
            if point.value is None:
                valid = must_be_missing
            else:
                valid = not must_be_missing and _is_plausible(point.value)
            if not valid:
                raise ValueError("C55 adjusted series has invalid or unflagged rates")


def _annual_deaths(cells: Sequence[C55Allocation]) -> AnnualUterineDeaths:
    return AnnualUterineDeaths(
        c53=sum(cell.c53 for cell in cells),
        c55=sum(cell.c55 for cell in cells),
        c53_adjusted=_sum_if_complete([cell.c53_adjusted for cell in cells]),
        c54_adjusted=_sum_if_complete([cell.c54_adjusted for cell in cells]),
    )


def _sum_if_complete(counts: Sequence[float | None]) -> float | None:
    known = [count for count in counts if count is not None]
    return sum(known) if len(known) == len(counts) else None
