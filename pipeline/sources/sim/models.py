"""What the SIM steps pass to each other: cancer types, named keys and records."""

from collections.abc import Mapping
from dataclasses import asdict, dataclass
from typing import Any, NamedTuple

from pipeline.shared.statistics.cascade import (
    Origin,
    immediate_region_area,
    municipality_area,
)
from pipeline.shared.statistics.population import MunicipalityYear, PopulationResult

YEARS = tuple(range(2014, 2026))
"""The consolidated annual files. Preliminary years are never used."""

MALE, FEMALE = 1, 2
"""Sex as coded by both SIM and POPSVS."""

SEX_OF: dict[str, int | None] = {
    "all": None,
    "breast": FEMALE,
    "cervix": FEMALE,
    "prostate": MALE,
    "lung": None,
    "colorectal": None,
}
"""Every cancer type → the only sex it counts, or None for both."""

C55_ADJUSTED = "cervix"
"""The only cancer type that receives part of the C55 deaths (uterus, part unspecified)."""

AGE_GROUPS = tuple(range(0, 81, 5))
"""First age of each five-year group. The last one is everyone aged 80 or older."""

UNKNOWN_AGE = -1
"""Age group of a death without age: it counts in the totals, never in the rates."""

NATIONAL = "BR"
"""The area that covers the whole country."""


def raw_file_name(year: int) -> str:
    return f"DOBR{year}.dbc"


def is_atlas_area(area: str) -> bool:
    """Whether INCA's Atlas publishes figures for the area: the country and the UFs."""
    return area == NATIONAL or area.startswith("uf:")


def areas_of(municipality: str, immediate_region_of: Mapping[str, str]) -> list[str]:
    """Every area that a municipality's numbers add to.

    A residence outside the mesh (e.g. "municipality unknown") only counts in its UF and
    in the country.
    """
    areas = [NATIONAL, f"uf:{municipality[:2]}"]
    if municipality in immediate_region_of:
        areas.append(municipality_area(municipality))
        areas.append(immediate_region_area(immediate_region_of[municipality]))
    return areas


class ResidenceCell(NamedTuple):
    """Where, when and at what age group people died."""

    year: int
    municipality: str
    age_group: int


class AreaYear(NamedTuple):
    area: str
    year: int


@dataclass(frozen=True, slots=True)
class Extract:
    """`extract.json`: which files were read, and when. Published in the manifest."""

    extracted_at: str
    files: list[str]


@dataclass(frozen=True, slots=True)
class DeathCount:
    """One row of `deaths.parquet`: the deaths of a residence cell by one cancer type."""

    year: int
    municipality: str
    cancer_type: str
    age_group: int
    deaths: float
    """With the C55 deaths redistributed, so it may be fractional."""
    unadjusted_deaths: int
    adjustment_calculable: bool

    @property
    def cell(self) -> ResidenceCell:
        return ResidenceCell(self.year, self.municipality, self.age_group)


@dataclass(frozen=True, slots=True)
class C55Allocation:
    """How the C55 deaths of one residence cell were split between C53 and C54."""

    year: int
    municipality: str
    age_group: int
    c53: int
    c54: int
    c55: int
    c53_adjusted: float | None
    c54_adjusted: float | None
    proportion_source: str | None
    """Whose C53 share was used: "uf", "national" or None when neither has one."""
    adjustment_calculable: bool

    @property
    def cell(self) -> ResidenceCell:
        return ResidenceCell(self.year, self.municipality, self.age_group)


@dataclass(frozen=True, slots=True)
class AgeGroupPopulation:
    """The population of one age group, by municipality and year."""

    age_group: int
    by_municipality_year: dict[MunicipalityYear, PopulationResult]


@dataclass(frozen=True, slots=True)
class UnadjustedFigures:
    """Deaths and rate before the C55 redistribution, comparable with INCA's Atlas."""

    deaths: float
    rate: float


def atlas_key(cancer_type: str, area: str, year: int) -> str:
    """How `validation.json` identifies the figures compared with the Atlas."""
    return f"{cancer_type}/{area}/{year}"


@dataclass(frozen=True, slots=True)
class Period:
    first_year: int
    last_year: int
    latest: int
    """The last consolidated year, whose rate is published as the value."""
    trend: tuple[int, int]
    provisional: list[int]


@dataclass(frozen=True, slots=True)
class SeriesPoint:
    year: int
    value: float | None
    """Standardized rate per 100,000, or None when the C55 adjustment has no proportion."""
    provisional: bool
    without_treatment_info: None = None
    """Required by the data contract, meaningless for mortality."""


@dataclass(frozen=True, slots=True)
class MunicipalityMortality:
    """What one municipality shows, from its own data or its immediate region's."""

    origin: Origin
    value: float | None
    trend: str | None
    adjustment_note: str | None
    series_id: str | None


@dataclass(frozen=True, slots=True)
class CancerMortality:
    """The computed mortality of one cancer type."""

    cancer_type: str
    period: Period
    municipalities: dict[str, MunicipalityMortality]
    series: dict[str, list[SeriesPoint]]
    """By area, as named by `areas_of`."""
    national_trend: str | None
    national_adjustment_note: str | None

    def municipality_documents(self) -> dict[str, dict[str, Any]]:
        """The municipalities in the shape of the data contract.

        Mortality has no Situação nor quality band. Only the cancer type that is
        adjusted carries the note.
        """
        return {
            code: {
                "origin": shown.origin.value,
                "value": shown.value,
                "trend": shown.trend,
                "status": None,
                "status_note": None,
                "quality_band": None,
                **self._if_adjusted("adjustment_note", shown.adjustment_note),
                "without_treatment_info": None,
                "series_id": shown.series_id,
            }
            for code, shown in self.municipalities.items()
        }

    def document(self) -> dict[str, Any]:
        """The whole result in the shape shared by `computed.json` and the UF profiles."""
        return {
            "period": asdict(self.period),
            "municipalities": self.municipality_documents(),
            "series": {
                area: [asdict(point) for point in points] for area, points in self.series.items()
            },
            "national_trend": self.national_trend,
            **self._if_adjusted("national_adjustment_note", self.national_adjustment_note),
        }

    def _if_adjusted(self, field: str, note: str | None) -> dict[str, str | None]:
        return {field: note} if self.cancer_type == C55_ADJUSTED else {}


@dataclass(frozen=True, slots=True)
class AnnualUterineDeaths:
    """The country's uterine deaths of one year, before and after the redistribution."""

    c53: int
    c55: int
    c53_adjusted: float | None
    c54_adjusted: float | None


@dataclass(frozen=True, slots=True)
class C55Summary:
    """What the C55 validation covered, once it passes."""

    cells: int
    series_points: int
    uncalculable_cells: int
    complete_adjustment: bool
    national_fallback_cells: int
    annual_counts: dict[str, AnnualUterineDeaths]


@dataclass(frozen=True, slots=True)
class C55Report:
    """The outcome of the C55 validation. It fails unless there is a summary."""

    summary: C55Summary | None = None
    error: str | None = None
