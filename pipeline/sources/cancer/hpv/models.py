"""What the HPV steps pass to each other: official cohorts, Census and coverage."""

from collections.abc import Mapping
from dataclasses import asdict, dataclass
from typing import Any, NamedTuple

from pipeline.shared.statistics.cascade import Origin

SEXES = ("F", "M")

AGES = range(9, 15)
"""The ages of the cohort, 9 to 14."""

REFERENCE = 90
"""The coverage, in %, to reach by 2030."""


@dataclass(frozen=True, slots=True)
class CohortRecord:
    """One row of the Ministry's table: a municipality, sex and year."""

    year: int
    municipality: str
    sex: str
    """As published: "Feminino" or "Masculino"."""
    coverage: float
    """A share between 0 and 1, not a percentage."""
    vaccinated: float
    population: int


@dataclass(frozen=True, slots=True)
class OfficialCohorts:
    """The content of `official.json`. A field that the file lacks is None, and `compute` fails."""

    source_url: str | None
    extracted_at: str | None
    years: list[int] | None
    records: list[CohortRecord]


@dataclass(frozen=True, slots=True)
class CensusRow:
    """One row of `census.parquet`: the 2022 residents of one sex and age."""

    municipality: str
    sex: str
    age: int
    population: int | None


@dataclass(frozen=True, slots=True)
class LegacyDoses:
    """One row of `legacy.parquet`: first doses of one year, sex and age before the RNDS."""

    year: int
    municipality: str
    sex: str
    age: int
    vaccinated: int


class CohortKey(NamedTuple):
    municipality: str
    sex: str
    year: int


@dataclass(frozen=True, slots=True)
class Period:
    first_year: int
    last_year: int
    latest: int
    """The last consolidated year, whose coverage is published as the value."""
    trend: list[int]
    """Always empty: coverage has no Tendência."""
    provisional: list[int]
    single_dose_year: int
    denominator_year: int


@dataclass(frozen=True, slots=True)
class Reference:
    value: float
    label: str


@dataclass(frozen=True, slots=True)
class Coverage:
    value: float | None
    """Percentage, or None without a population."""
    status: str | None
    status_note: str | None


@dataclass(frozen=True, slots=True, kw_only=True)
class SeriesPoint:
    """The coverage of an area in one year."""

    year: int
    value: float | None
    status: str | None
    status_note: str | None
    by_sex: dict[str, Coverage]
    single_dose: bool
    provisional: bool
    without_treatment_info: None = None
    """Required by the data contract, meaningless for vaccination."""


@dataclass(frozen=True, slots=True, kw_only=True)
class MunicipalityCoverage:
    """What one municipality shows, from its own data or its immediate region's.

    The fields that are always None are required by the data contract.
    """

    origin: Origin
    value: float | None
    status: str | None
    status_note: str | None
    by_sex: dict[str, Coverage]
    trend: None = None
    denominator_note: str | None
    quality_band: None = None
    without_treatment_info: None = None
    series_id: str | None


@dataclass(frozen=True, slots=True)
class HpvResult:
    """The computed coverage, with the fields of `computed.json`."""

    period: Period
    reference: Reference
    municipalities: dict[str, MunicipalityCoverage]
    series: dict[str, list[SeriesPoint]]
    """By area: "municipality:<code>" or "immediate_region:<code>"."""

    def document(self) -> dict[str, Any]:
        """The whole result in the shape shared by `computed.json` and the UF profiles."""
        return asdict(self)

    @classmethod
    def from_document(cls, document: Mapping[str, Any]) -> HpvResult:
        return cls(
            period=Period(**document["period"]),
            reference=Reference(**document["reference"]),
            municipalities={
                code: MunicipalityCoverage(
                    **{
                        **shown,
                        "origin": Origin(shown["origin"]),
                        "by_sex": _coverage_by_sex(shown),
                    }
                )
                for code, shown in document["municipalities"].items()
            },
            series={
                area: [
                    SeriesPoint(**{**point, "by_sex": _coverage_by_sex(point)}) for point in points
                ]
                for area, points in document["series"].items()
            },
        )


def _coverage_by_sex(document: Mapping[str, Any]) -> dict[str, Coverage]:
    return {sex: Coverage(**coverage) for sex, coverage in document["by_sex"].items()}
