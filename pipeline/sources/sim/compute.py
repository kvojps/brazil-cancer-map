"""Mortality directly standardized by age, its trend and the municipal cascade."""

from collections import defaultdict
from collections.abc import Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field

from pipeline.shared.statistics.cascade import Origin, data_origins
from pipeline.shared.statistics.trend import quasi_poisson_trend, trend_window

from .models import (
    AGE_GROUPS,
    NATIONAL,
    YEARS,
    AgeGroupPopulation,
    AreaYear,
    CancerMortality,
    DeathCount,
    MunicipalityMortality,
    Period,
    SeriesPoint,
    UnadjustedFigures,
    areas_of,
    atlas_key,
    immediate_region_area,
    is_atlas_area,
    municipality_area,
)

# fmt: off
STANDARD_POPULATION = dict(zip(AGE_GROUPS, (
    12000, 10000, 9000, 9000, 8000, 8000, 6000, 6000, 6000,
    6000, 5000, 4000, 4000, 3000, 2000, 1000, 1000,
), strict=True))
# fmt: on
"""Segi's world population modified by Doll, 100,000 people by age group."""

NOT_CALCULABLE = "ajuste não calculável"


@dataclass(slots=True)
class AreaTotals:
    """What one area adds up to in one year, for one cancer type."""

    deaths: float = 0.0
    unadjusted_deaths: float = 0.0
    """Both totals include the deaths of unknown age, which the rates leave out."""
    deaths_by_age: defaultdict[int, float] = field(default_factory=lambda: defaultdict(float))
    unadjusted_by_age: defaultdict[int, float] = field(default_factory=lambda: defaultdict(float))
    population_by_age: defaultdict[int, int] = field(default_factory=lambda: defaultdict(int))
    adjustment_calculable: bool = True

    @property
    def rate(self) -> float:
        return standardized_rate(self.deaths_by_age, self.population_by_age)

    @property
    def unadjusted_rate(self) -> float:
        return standardized_rate(self.unadjusted_by_age, self.population_by_age)


@dataclass(frozen=True, slots=True)
class Totals:
    """One cancer type summed by area and year, before any rate."""

    by_area_year: Mapping[AreaYear, AreaTotals]
    provisional_years: frozenset[int]
    """Years without their own population, which repeat the previous one."""

    def deaths(self, area: str, years: Iterable[int]) -> float:
        found = (self.by_area_year.get(AreaYear(area, year)) for year in years)
        return sum(totals.deaths for totals in found if totals)

    def calculable(self, area: str, years: Iterable[int]) -> bool:
        """Whether every C55 death of the area could be redistributed in these years."""
        found = (self.by_area_year.get(AreaYear(area, year)) for year in years)
        return all(totals.adjustment_calculable for totals in found if totals)


def sum_by_area(
    deaths: Iterable[DeathCount],
    population: Iterable[AgeGroupPopulation],
    immediate_region_of: Mapping[str, str],
) -> Totals:
    """Sum deaths and denominators in every area, so that regions are standardized as a whole."""
    by_area_year: defaultdict[AreaYear, AreaTotals] = defaultdict(AreaTotals)
    for count in deaths:
        for area in areas_of(count.municipality, immediate_region_of):
            totals = by_area_year[AreaYear(area, count.year)]
            totals.deaths += count.deaths
            totals.deaths_by_age[count.age_group] += count.deaths
            totals.unadjusted_deaths += count.unadjusted_deaths
            totals.unadjusted_by_age[count.age_group] += count.unadjusted_deaths
            totals.adjustment_calculable &= count.adjustment_calculable
    provisional = set()
    areas = {code: areas_of(code, immediate_region_of) for code in immediate_region_of}
    for group in population:
        age = group.age_group
        for (code, year), result in group.by_municipality_year.items():
            if result.population <= 0:
                raise ValueError(f"SIM: nonpositive population for {code}/{year}/{age}")
            if result.provisional:
                provisional.add(year)
            for area in areas[code]:
                by_area_year[AreaYear(area, year)].population_by_age[age] += result.population
    return Totals(dict(by_area_year), frozenset(provisional))


def standardized_rate(
    deaths_by_age: Mapping[int, float], population_by_age: Mapping[int, int]
) -> float:
    """Deaths per 100,000, as if the area had the ages of the standard population."""
    return sum(
        weight * deaths_by_age.get(age, 0) / population_by_age[age]
        for age, weight in STANDARD_POPULATION.items()
    )


def unadjusted_figures(cancer_type: str, totals: Totals) -> dict[str, UnadjustedFigures]:
    """The figures to compare with INCA's Atlas, which does not redistribute C55."""
    return {
        atlas_key(cancer_type, area, year): UnadjustedFigures(
            deaths=area_totals.unadjusted_deaths,
            rate=area_totals.unadjusted_rate,
        )
        for (area, year), area_totals in totals.by_area_year.items()
        if is_atlas_area(area) and area_totals.population_by_age
    }


def calculate(
    cancer_type: str, totals: Totals, immediate_region_of: Mapping[str, str]
) -> CancerMortality:
    """The rates, the trends and what each municipality shows for one cancer type."""
    trend_years = _trend_years(totals.provisional_years)
    areas = _areas_with_population(totals)
    series = {area: _series(area, totals) for area in areas}
    trends = {area: _trend(area, totals, trend_years) for area in areas}
    origins = data_origins(
        {code: totals.deaths(municipality_area(code), trend_years) for code in immediate_region_of},
        immediate_region_of,
        years=len(trend_years),
    )
    municipalities = {}
    for code, origin in origins.items():
        area = _shown_area(code, origin, immediate_region_of)
        municipalities[code] = MunicipalityMortality(
            origin=origin,
            value=_latest_rate(series[area]) if area else None,
            trend=trends[area] if area else None,
            adjustment_note=_adjustment_note(totals, municipality_area(code), area),
            series_id=area,
        )
    return CancerMortality(
        cancer_type=cancer_type,
        period=Period(
            first_year=YEARS[0],
            last_year=YEARS[-1],
            latest=max(year for year in YEARS if year not in totals.provisional_years),
            trend=(trend_years[0], trend_years[-1]),
            provisional=sorted(totals.provisional_years),
        ),
        municipalities=municipalities,
        series=series,
        national_trend=trends[NATIONAL],
        national_adjustment_note=_adjustment_note(totals, NATIONAL),
    )


def _trend_years(provisional: frozenset[int]) -> list[int]:
    """The consolidated years of the trend, which are also those of the cascade's minimum."""
    window = trend_window(YEARS, provisional)
    if window is None:
        raise ValueError("SIM requires consolidated years")
    first, last = window
    return [year for year in YEARS if first <= year <= last and year not in provisional]


def _areas_with_population(totals: Totals) -> list[str]:
    """Leaves out the UFs that only exist in invalid residence codes."""
    return list(
        dict.fromkeys(
            area
            for (area, _), area_totals in totals.by_area_year.items()
            if area_totals.population_by_age
        )
    )


def _years_with_population(area: str, totals: Totals) -> Iterator[tuple[int, AreaTotals]]:
    """Each year in which the area existed, with its totals."""
    for year in YEARS:
        area_totals = totals.by_area_year.get(AreaYear(area, year))
        if area_totals is None:
            continue
        if area_totals.population_by_age:
            yield year, area_totals
        elif area_totals.deaths:
            raise ValueError(f"SIM: deaths without population for {area}/{year}")


def _series(area: str, totals: Totals) -> list[SeriesPoint]:
    return [
        SeriesPoint(
            year=year,
            value=area_totals.rate if area_totals.adjustment_calculable else None,
            provisional=year in totals.provisional_years,
        )
        for year, area_totals in _years_with_population(area, totals)
    ]


def _trend(area: str, totals: Totals, trend_years: Sequence[int]) -> str | None:
    """Class of the trend of the standardized rate, or None when it cannot be fitted."""
    if not totals.calculable(area, trend_years):
        return None
    years, events, exposures = [], [], []
    for year, area_totals in _years_with_population(area, totals):
        population = sum(area_totals.population_by_age.values())
        years.append(year)
        # The deaths that give the standardized rate in the area's own population.
        events.append(area_totals.rate * population / 100000)
        exposures.append(population)
    fit = quasi_poisson_trend(
        years,
        events,
        exposures,
        higher_is_better=False,
        provisional=totals.provisional_years,
    )
    return fit.trend_class.value if fit else None


def _shown_area(code: str, origin: Origin, immediate_region_of: Mapping[str, str]) -> str | None:
    """Whose series the municipality shows."""
    if origin is Origin.MUNICIPALITY:
        return municipality_area(code)
    if origin is Origin.IMMEDIATE_REGION:
        return immediate_region_area(immediate_region_of[code])
    return None


def _latest_rate(points: Sequence[SeriesPoint]) -> float | None:
    """The rate of the last consolidated year."""
    return next((point.value for point in reversed(points) if not point.provisional), None)


def _adjustment_note(totals: Totals, *areas: str | None) -> str | None:
    calculable = all(totals.calculable(area, YEARS) for area in areas if area)
    return None if calculable else NOT_CALCULABLE
