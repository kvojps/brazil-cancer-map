"""What the Vigitel steps pass to each other: interviews, their sums and each capital's result."""

from dataclasses import asdict, dataclass
from typing import Any

from pipeline.shared.statistics.status import LowerIsBetterStatus
from pipeline.shared.statistics.trend import Trend

SMOKER = "fumante"
WEIGHT = "pesorake2025"
"""Columns of the harmonized file, also named in the published extraction."""

SOURCE = {
    "name": "Vigitel — Ministério da Saúde",
    "url": "https://svs.aids.gov.br/daent/cgdnt/vigitel/",
    "conditions": "Dados públicos; reutilização com citação da fonte.",
}
"""Attribution carried by every exported file (common spec, section 2)."""

REFERENCE = 5.9
"""Brazil's target for 2030, in percent of smokers."""


@dataclass(frozen=True, slots=True)
class Interview:
    """The fields of an interview that this source uses."""

    year: int
    city: int
    """Vigitel's own code, from 1 to 27."""
    smoker: float
    """1 or 0."""
    weight: float


@dataclass(frozen=True, slots=True)
class CapitalSums:
    """The interviews of one capital in one year, added up."""

    year: int
    city: int
    smoker_weight: float
    weight: float
    squared_deviations: float
    """Sum of (weight × (smoker − prevalence))²."""
    interviews: int


@dataclass(frozen=True, slots=True)
class NationalSums:
    """The interviews of all the capitals in one year, added up."""

    year: int
    smoker_weight: float
    weight: float


@dataclass(frozen=True, slots=True)
class SurveySums:
    """All that the estimates need from the interviews."""

    capitals: list[CapitalSums]
    """In order of year."""
    national: list[NationalSums]


@dataclass(frozen=True, slots=True)
class Extract:
    """The file that was read, published whole in the manifest and in each profile."""

    extracted_at: str
    input_file: str
    input_sha256: str
    weight: str
    indicator: str
    source: dict[str, str]


@dataclass(frozen=True, slots=True)
class SeriesPoint:
    """The prevalence in one year, in percent, with its 95% confidence interval."""

    year: int
    value: float
    ci_low: float
    ci_high: float
    standard_error: float
    sample_size: int


@dataclass(frozen=True, slots=True)
class Period:
    first_year: int
    last_year: int
    latest: int
    """The year whose prevalence is published as the value."""


@dataclass(frozen=True, slots=True)
class CapitalSmoking:
    """What the profile of a UF shows about its capital."""

    capital_name: str
    series: list[SeriesPoint]
    status: LowerIsBetterStatus | None
    trend: Trend | None
    extract: Extract

    @property
    def period(self) -> Period:
        first, last = self.series[0].year, self.series[-1].year
        return Period(first_year=first, last_year=last, latest=last)

    def document(self) -> dict[str, Any]:
        """The shape of the data contract, which is also that of `computed.json`."""
        latest = self.series[-1]
        return {
            "capital_name": self.capital_name,
            "series": [asdict(point) for point in self.series],
            "value": latest.value,
            "ci_low": latest.ci_low,
            "ci_high": latest.ci_high,
            "status": self.status,
            "trend": asdict(self.trend) if self.trend else None,
            "reference": {"value": REFERENCE, "label": "meta do Brasil para 2030"},
            "period": asdict(self.period),
            "source": self.extract.source,
            **asdict(self.extract),
        }
