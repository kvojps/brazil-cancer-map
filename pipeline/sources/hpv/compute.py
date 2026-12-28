"""Calculate official coverage and choose one origin for map and profile."""

from collections.abc import Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date

from pipeline.shared.statistics.cascade import Origin, data_origins
from pipeline.shared.statistics.status import classify_status, status_note

from .models import (
    AGES,
    REFERENCE,
    SEXES,
    CensusRow,
    CohortKey,
    CohortRecord,
    Coverage,
    HpvResult,
    MunicipalityCoverage,
    OfficialCohorts,
    Period,
    Reference,
    SeriesPoint,
)

FIRST_YEAR = 2020
SINGLE_DOSE_YEAR = 2024
CENSUS_YEAR = 2022
CREATED_AFTER_CENSUS = {"510183"}
"""The only municipality that the Census may lack."""

SEX_CODES = {"Feminino": "F", "Masculino": "M"}

INVALID_COHORT = "invalid or duplicate official HPV cohort or Census denominator mismatch"


@dataclass(frozen=True, slots=True)
class CensusPopulation:
    by_sex: dict[str, dict[str, int]]
    """Municipality → sex → residents aged 9 to 14."""
    absent: set[str]
    """Municipalities that the Census lacks, with a population of zero above."""


@dataclass(frozen=True, slots=True)
class CohortTotals:
    """What adds up to the coverage of any area."""

    vaccinated: dict[CohortKey, int]
    population: dict[str, dict[str, int]]

    def in_year(self, members: Sequence[str], year: int) -> tuple[Coverage, dict[str, Coverage]]:
        """The coverage of the municipalities together: the total, and each sex."""
        by_sex = {}
        numerator = denominator = 0
        for sex in SEXES:
            vaccinated = sum(
                self.vaccinated.get(CohortKey(member, sex, year), 0) for member in members
            )
            population = sum(self.population[member][sex] for member in members)
            numerator += vaccinated
            denominator += population
            by_sex[sex] = coverage_of(vaccinated, population)
        return coverage_of(numerator, denominator), by_sex


def calculate(
    official: OfficialCohorts,
    census: Iterable[CensusRow],
    immediate_region_of: Mapping[str, str],
) -> HpvResult:
    """Use the extraction date and fixed Census, independently of paths and clock."""
    extracted = _extraction_date(official)
    years = _declared_years(official, extracted)
    population = sum_population(census, immediate_region_of.keys())
    vaccinated = count_vaccinated(official.records, years, population)
    # A denominator, rather than dose volume, chooses the origin for the whole card.
    origins = data_origins(
        {code: sum(population.by_sex[code].values()) for code in immediate_region_of},
        immediate_region_of,
        years=1,
    )
    period = _period(years, extracted)
    totals = CohortTotals(vaccinated, population.by_sex)
    members = _members_by_area(immediate_region_of)
    series: dict[str, list[SeriesPoint]] = {}
    municipalities = {}
    for code, origin in origins.items():
        area = _area_shown(code, origin, immediate_region_of)
        if area and area not in series:
            series[area] = _series(totals, members[area], years, period)
        municipalities[code] = _municipality_coverage(
            origin,
            area,
            next(p for p in series[area] if p.year == period.latest) if area else None,
            absent=code in population.absent,
        )
    return HpvResult(period, Reference(REFERENCE, "meta para 2030"), municipalities, series)


def _extraction_date(official: OfficialCohorts) -> date:
    try:
        return date.fromisoformat(official.extracted_at or "")
    except (TypeError, ValueError) as error:
        raise ValueError(
            "official HPV cohorts require a valid extraction date for temporal context"
        ) from error


def _declared_years(official: OfficialCohorts, extracted: date) -> list[int]:
    years = official.years
    if (
        not isinstance(years, list)
        or not years
        or any(type(year) is not int for year in years)
        or years[-1] > extracted.year
        or years != list(range(FIRST_YEAR, years[-1] + 1))
    ):
        raise ValueError("official HPV cohorts require complete years starting in 2020")
    if not official.source_url:
        raise ValueError("official HPV cohorts require complete years and provenance")
    return years


def sum_population(
    census: Iterable[CensusRow], municipalities: Collection[str]
) -> CensusPopulation:
    """The denominators, refusing a Census with a repeated or missing slice."""
    by_sex = {code: dict.fromkeys(SEXES, 0) for code in municipalities}
    seen: set[tuple[str, str, int]] = set()
    for row in census:
        if row.municipality not in by_sex or row.sex not in SEXES or row.age not in AGES:
            continue
        census_slice = (row.municipality, row.sex, row.age)
        if census_slice in seen or row.population is None or row.population < 0:
            raise ValueError("duplicate or invalid Census 2022 population")
        seen.add(census_slice)
        by_sex[row.municipality][row.sex] += int(row.population)
    absent = set(municipalities) - {municipality for municipality, _, _ in seen}
    if absent - CREATED_AFTER_CENSUS:
        raise ValueError("unexpected municipality missing from Census 2022")
    present = set(municipalities) - absent
    if {(code, sex, age) for code in present for sex in SEXES for age in AGES} - seen:
        raise ValueError(
            "Census 2022 does not cover all municipality/sex/age slices; never use POPSVS as "
            "fallback"
        )
    return CensusPopulation(by_sex, absent)


def count_vaccinated(
    records: Iterable[CohortRecord], years: Collection[int], population: CensusPopulation
) -> dict[CohortKey, int]:
    """The numerators, refusing records that disagree with the Census or are missing."""
    counts: dict[CohortKey, int] = {}
    for record in records:
        if type(record.year) is not int or record.year not in years:
            raise ValueError("official HPV record year is outside the declared history")
        if record.municipality not in population.by_sex:
            continue
        sex = SEX_CODES.get(record.sex)
        if sex is None:
            raise ValueError("unknown sex in official HPV cohorts")
        key = CohortKey(record.municipality, sex, record.year)
        if key in counts:
            raise ValueError(INVALID_COHORT)
        _check_record(record, population.by_sex[record.municipality][sex])
        counts[key] = int(record.vaccinated)
    expected = {
        CohortKey(code, sex, year)
        for code in population.by_sex
        if code not in population.absent
        for sex in SEXES
        for year in years
    }
    if expected - counts.keys():
        raise ValueError("missing municipality, sex or year in official HPV cohorts")
    return counts


def _check_record(record: CohortRecord, census_population: int) -> None:
    vaccinated = record.vaccinated
    if (
        not isinstance(vaccinated, (int, float))
        or not 0 <= vaccinated < float("inf")
        or vaccinated != int(vaccinated)
        or record.population != census_population
    ):
        raise ValueError(INVALID_COHORT)
    if record.population and abs(record.coverage - vaccinated / record.population) > 0.000001:
        raise ValueError("official HPV coverage disagrees with numerator and denominator")


def _period(years: list[int], extracted: date) -> Period:
    """The year of the extraction is provisional: it doesn't set the published value."""
    consolidated = [year for year in years if year < extracted.year]
    if not consolidated:
        raise ValueError("HPV requires a complete consolidated year")
    return Period(
        first_year=FIRST_YEAR,
        last_year=max(years),
        latest=max(consolidated),
        trend=[],
        provisional=[year for year in years if year >= extracted.year],
        single_dose_year=SINGLE_DOSE_YEAR,
        denominator_year=CENSUS_YEAR,
    )


def _members_by_area(immediate_region_of: Mapping[str, str]) -> dict[str, list[str]]:
    members = {_municipality_area(code): [code] for code in immediate_region_of}
    for code, region in immediate_region_of.items():
        members.setdefault(_immediate_region_area(region), []).append(code)
    return members


def _area_shown(code: str, origin: Origin, immediate_region_of: Mapping[str, str]) -> str | None:
    """The area whose series the municipality shows, or None when the data is insufficient."""
    if origin is Origin.MUNICIPALITY:
        return _municipality_area(code)
    if origin is Origin.IMMEDIATE_REGION:
        return _immediate_region_area(immediate_region_of[code])
    return None


def _municipality_area(code: str) -> str:
    return f"municipality:{code}"


def _immediate_region_area(code: str) -> str:
    return f"immediate_region:{code}"


def _series(
    totals: CohortTotals, members: Sequence[str], years: Iterable[int], period: Period
) -> list[SeriesPoint]:
    points = []
    for year in years:
        total, by_sex = totals.in_year(members, year)
        points.append(
            SeriesPoint(
                year=year,
                value=total.value,
                status=total.status,
                status_note=total.status_note,
                by_sex=by_sex,
                single_dose=year == SINGLE_DOSE_YEAR,
                provisional=year in period.provisional,
            )
        )
    return points


def _municipality_coverage(
    origin: Origin, area: str | None, latest: SeriesPoint | None, *, absent: bool
) -> MunicipalityCoverage:
    """The latest consolidated point of the area shown, or no value without an area."""
    shown = latest or coverage_of(0, 0)
    return MunicipalityCoverage(
        origin=origin,
        value=shown.value,
        status=shown.status,
        status_note=shown.status_note,
        by_sex=latest.by_sex if latest else {sex: coverage_of(0, 0) for sex in SEXES},
        denominator_note=(
            "Município criado após o Censo 2022; usamos a população de toda a região."
            if absent
            else None
        ),
        series_id=area,
    )


def coverage_of(vaccinated: int, population: int) -> Coverage:
    value = 100 * vaccinated / population if population else None
    return Coverage(
        value=value,
        status=classify_status(value, reference=REFERENCE),
        status_note=status_note(value, maximum=100),
    )
