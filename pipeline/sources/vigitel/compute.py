"""Estimate smoking in each capital, with its confidence interval, trend and status."""

import math
from collections.abc import Iterable, Sequence

from scipy import stats

from pipeline.shared.statistics.status import classify_lower_is_better
from pipeline.shared.statistics.trend import weighted_prevalence_trend
from pipeline.shared.territory import CAPITALS

from .models import (
    REFERENCE,
    CapitalSmoking,
    CapitalSums,
    Extract,
    NationalSums,
    SeriesPoint,
)

CITY_UFS = (
    "SE PA MG RR MS MT PR SC CE GO PB AP AL AM RN TO RS RO PE AC RJ BA MA SP PI ES DF".split()
)
"""The UF of each city code, from 1 to 27."""


def national_prevalence(sums: Iterable[NationalSums]) -> dict[str, float]:
    """The percentage of smokers in all the capitals together, by year."""
    return {str(total.year): 100 * total.smoker_weight / total.weight for total in sums}


def calculate(sums: Sequence[CapitalSums], extract: Extract) -> dict[str, CapitalSmoking]:
    """The result of each UF's capital, from sums in order of year."""
    return {uf: _capital_smoking(uf, series, extract) for uf, series in _series_by_uf(sums).items()}


def _series_by_uf(sums: Sequence[CapitalSums]) -> dict[str, list[SeriesPoint]]:
    """Survey mean with Taylor linearization, matching svyset [pweight=pesorake2025]."""
    interviews = sum(total.interviews for total in sums)
    if interviews < 2:
        raise ValueError("Vigitel requires at least two interviews")
    critical = float(stats.t.ppf(0.975, interviews - 1))
    series: dict[str, list[SeriesPoint]] = {}
    for total in sums:
        point = _point(total, interviews, critical)
        series.setdefault(CITY_UFS[total.city - 1], []).append(point)
    return series


def _point(total: CapitalSums, interviews: int, critical: float) -> SeriesPoint:
    """One year of a capital, whose variance depends on the size of the whole survey."""
    variance = total.squared_deviations / total.weight**2
    standard_error = 100 * math.sqrt(variance * interviews / (interviews - 1))
    value = 100 * (total.smoker_weight / total.weight)
    return SeriesPoint(
        year=total.year,
        value=value,
        ci_low=value - critical * standard_error,
        ci_high=value + critical * standard_error,
        standard_error=standard_error,
        sample_size=total.interviews,
    )


def _capital_smoking(uf: str, series: list[SeriesPoint], extract: Extract) -> CapitalSmoking:
    return CapitalSmoking(
        capital_name=CAPITALS[uf],
        series=series,
        status=classify_lower_is_better(series[-1].value, reference=REFERENCE),
        trend=weighted_prevalence_trend(
            [point.year for point in series],
            [point.value for point in series],
            [point.standard_error for point in series],
        ),
        extract=extract,
    )
