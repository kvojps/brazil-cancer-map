"""Ratio of examinations to eligible women, its trend and the municipal cascade."""

from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass

from pipeline.shared.statistics.cascade import Origin, data_origins
from pipeline.shared.statistics.population import PopulationResult
from pipeline.shared.statistics.status import classify_status, status_note
from pipeline.shared.statistics.trend import quasi_poisson_trend

from .models import (
    TARGET,
    YEARS,
    MapLayer,
    MunicipalityScreening,
    MunicipalityYear,
    Period,
    ProfileData,
    ScreeningResults,
    SeriesPoint,
)

ABOVE_EXPECTED = 2
"""Ratios above it are flagged, never clamped."""


@dataclass(frozen=True, slots=True)
class Coverage:
    """One area in one year."""

    exams: int
    eligible: float
    """Women who should be examined in the year: the population divided by the interval."""

    @property
    def ratio(self) -> float | None:
        return self.exams / self.eligible if self.eligible else None

    def __add__(self, other: Coverage) -> Coverage:
        return Coverage(self.exams + other.exams, self.eligible + other.eligible)


type Series = dict[int, Coverage]
"""By year, only those in which the area had population."""


def calculate(
    exams: Mapping[MunicipalityYear, int],
    population: Mapping[tuple[str, int], PopulationResult],
    immediate_region_of: Mapping[str, str],
    interval: int,
) -> ScreeningResults:
    """Compute the map and profiles together so the numerator cascade governs the entire card."""
    by_municipality = _municipal_series(exams, population, immediate_region_of, interval)
    provisional = {year for (_, year), result in population.items() if result.provisional}
    consolidated = [year for year in YEARS if year not in provisional]
    origins = data_origins(
        {
            code: sum(series[year].exams for year in consolidated if year in series)
            for code, series in by_municipality.items()
        },
        immediate_region_of,
        years=len(consolidated),
    )
    by_area = _sum_by_area(by_municipality, immediate_region_of)
    series_ids = {
        code: _shown_area(code, origin, immediate_region_of) for code, origin in origins.items()
    }
    areas = dict.fromkeys(area for area in series_ids.values() if area)
    trends = {area: _trend(by_area[area], provisional) for area in areas}
    municipalities = {}
    for code, area in series_ids.items():
        latest = by_area[area].get(consolidated[-1]) if area else None
        value = latest.ratio if latest else None
        municipalities[code] = MunicipalityScreening(
            origin=origins[code],
            value=value,
            trend=trends[area] if area else None,
            status=classify_status(value, reference=TARGET, whole=TARGET),
            status_note=status_note(value, maximum=ABOVE_EXPECTED),
        )
    return ScreeningResults(
        layer=MapLayer(
            period=Period(
                first_year=YEARS[0],
                last_year=YEARS[-1],
                latest=consolidated[-1],
                trend=(consolidated[0], consolidated[-1]),
                provisional=sorted(provisional),
            ),
            municipalities=municipalities,
        ),
        profiles=ProfileData(
            municipalities=municipalities,
            series_ids=series_ids,
            series={area: _points(by_area[area], provisional) for area in areas},
            uf_trends={
                uf: _trend(by_area[_uf_area(uf)], provisional)
                for uf in sorted({code[:2] for code in immediate_region_of})
            },
        ),
    )


def _municipal_series(
    exams: Mapping[MunicipalityYear, int],
    population: Mapping[tuple[str, int], PopulationResult],
    municipalities: Iterable[str],
    interval: int,
) -> dict[str, Series]:
    series: dict[str, Series] = {code: {} for code in municipalities}
    for year in YEARS:
        for code, by_year in series.items():
            count = exams.get(MunicipalityYear(code, year), 0)
            result = population.get((code, year))
            if result is None:
                if not count:
                    continue
                raise ValueError(f"exams before population history for {code} in {year}")
            if result.population <= 0:
                raise ValueError(f"nonpositive population for {code} in {result.year}")
            by_year[year] = Coverage(count, result.population / interval)
    return series


def _sum_by_area(
    by_municipality: Mapping[str, Series], immediate_region_of: Mapping[str, str]
) -> dict[str, Series]:
    """The series of every municipality, immediate region and UF."""
    by_area = {_municipality_area(code): series for code, series in by_municipality.items()}
    for code, series in by_municipality.items():
        for area in (_immediate_region_area(immediate_region_of[code]), _uf_area(code[:2])):
            total = by_area.setdefault(area, {})
            for year, coverage in series.items():
                total[year] = total.get(year, Coverage(0, 0)) + coverage
    return by_area


def _trend(series: Series, provisional: Collection[int]) -> str | None:
    """Class of the trend of the ratio, or None when it cannot be fitted."""
    years = sorted(series)
    fit = quasi_poisson_trend(
        years,
        [series[year].exams for year in years],
        [series[year].eligible for year in years],
        higher_is_better=True,
        provisional=provisional,
    )
    return fit.trend_class.value if fit else None


def _points(series: Series, provisional: Collection[int]) -> list[SeriesPoint]:
    return [
        SeriesPoint(year=year, value=series[year].ratio, provisional=year in provisional)
        for year in sorted(series)
    ]


def _shown_area(code: str, origin: Origin, immediate_region_of: Mapping[str, str]) -> str | None:
    """Whose series the municipality shows."""
    if origin is Origin.MUNICIPALITY:
        return _municipality_area(code)
    if origin is Origin.IMMEDIATE_REGION:
        return _immediate_region_area(immediate_region_of[code])
    return None


def _municipality_area(code: str) -> str:
    return f"municipality:{code}"


def _immediate_region_area(code: str) -> str:
    return f"immediate_region:{code}"


def _uf_area(code: str) -> str:
    return f"uf:{code}"
