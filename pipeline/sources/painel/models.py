"""What the Painel steps pass to each other: cancer types, counts, results and comparisons."""

from collections.abc import Callable, Mapping
from dataclasses import asdict, astuple, dataclass
from enum import StrEnum
from pathlib import Path
from typing import Any, NamedTuple

from pipeline.shared.statistics.cascade import Origin
from pipeline.shared.territory import Coordinates

TREATMENT_ALL_CANCERS = frozenset(
    f"C{n:02d}" for n in range(98) if n != 44 and n != 73 and not 76 <= n <= 80
)
"""'Todos os cânceres' in the treatment axis: C00–C97 without C44, C73 and C76–C80
(cancer spec, section 5)."""

CANCER_TYPES: dict[str, Callable[[str], bool]] = {
    "all": TREATMENT_ALL_CANCERS.__contains__,
    "breast": frozenset({"C50"}).__contains__,
    "cervix": frozenset({"C53"}).__contains__,
    "prostate": frozenset({"C61"}).__contains__,
    "colorectal": frozenset({"C18", "C19", "C20", "C21"}).__contains__,
    "lung": frozenset({"C33", "C34"}).__contains__,
}
"""Cancer type → whether a 3-character ICD-10 code (`DIAG_DETH`) belongs to it:
"Todos os cânceres" and the 5 types of the selector (cancer spec, sections 3 and 5)."""


WITHOUT_STATUS = frozenset({"prostate"})
"""Cancer types whose 60 dias has no Situação, only the Tendência: in prostate cancer,
active surveillance is correct care, so a late start is not a failure of access
(cancer spec, sections 5 and 6.3)."""


@dataclass(slots=True)
class CaseCounts:
    """The cases of one place and period. Not frozen: `clean` adds to it row by row."""

    cases: int = 0
    """Cases diagnosed: the denominator of the % without information."""
    within_60_days: int = 0
    """First treatment within 60 days of diagnosis."""
    without_treatment_info: int = 0
    chemo_radio: int = 0
    """Cases first treated with chemotherapy, radiotherapy or both: value and trend denominator."""
    chemo_radio_within_60_days: int = 0
    """Of those, the ones treated within 60 days: value and trend numerator."""

    def __add__(self, other: CaseCounts) -> CaseCounts:
        return CaseCounts(*(a + b for a, b in zip(astuple(self), astuple(other), strict=True)))


class CountKey(NamedTuple):
    year: int
    """Diagnosis year."""
    municipality: str
    """Municipality of residence."""
    cancer_type: str


class YearResidence(NamedTuple):
    """The key of the counts of one cancer type."""

    year: int
    """Diagnosis year."""
    municipality: str
    """Municipality of residence."""


class FlowKey(NamedTuple):
    year: int
    residence: str
    destination: str
    """Municipality of treatment."""
    cancer_type: str


class FirstTreatment(StrEnum):
    """How the case was first treated, as the monthly watch groups `TRATAMENTO`."""

    SURGERY = "surgery"
    CHEMO_RADIO = "chemo_radio"
    WITHOUT_INFO = "without_treatment_info"


class MonthKey(NamedTuple):
    month: str
    """Diagnosis month as "YYYY-MM"."""
    treatment: FirstTreatment


@dataclass(frozen=True, slots=True)
class PainelCounts:
    """Everything `clean` counts in one pass over the rows."""

    by_municipality: dict[CountKey, CaseCounts]
    by_month: dict[MonthKey, int]
    """National 'Todos' cases by diagnosis month and first treatment,
    to watch for registry breaks."""
    by_destination: dict[FlowKey, int]
    """Chemo/radio cases by where the treatment started: the same cases as
    `CaseCounts.chemo_radio`."""


@dataclass(frozen=True, slots=True)
class Extract:
    """`extract.json`: when DATASUS wrote the files that were read. Published in the manifest."""

    extracted_at: str


@dataclass(frozen=True, slots=True)
class CleanRow:
    """One row of `cases.parquet`."""

    year: int
    municipality: str
    cancer_type: str
    provisional: bool
    cases: int
    within_60_days: int
    without_treatment_info: int
    chemo_radio: int
    chemo_radio_within_60_days: int

    @property
    def counts(self) -> CaseCounts:
        return CaseCounts(
            self.cases,
            self.within_60_days,
            self.without_treatment_info,
            self.chemo_radio,
            self.chemo_radio_within_60_days,
        )


@dataclass(frozen=True, slots=True)
class UfShare:
    """Cases, those treated within 60 days and those without treatment information, in one UF:
    TabNet's or ours."""

    within_60_days: int
    cases: int
    without_treatment_info: int = 0


class TabnetTable(NamedTuple):
    """One TabNet comparison: case filters and relative directory in the snapshot."""

    label: str
    directory: str
    modalities: tuple[str, ...]
    """`Modalidade Terapêutica` filter values; empty means every case."""


TABNET_TABLES = (
    TabnetTable("all cases", "", ()),
    TabnetTable(
        "chemotherapy or radiotherapy",
        "chemo_radio",
        ("QUIMIOTERAPIA|2|1", "RADIOTERAPIA|3|1", "AMBOS|4|1"),
    ),
)
"""The chemo/radio cases (`TRATAMENTO` 2, 3 or 4) check the value and the trend's series;
all the cases check the % without treatment information and the case counts."""

TABNET_CANCER_TYPE = "all"
"""The TabNet query reproduces 'Todos' for treatment, so it checks that cancer type."""


class TabnetYear(NamedTuple):
    """One official table: a `TabnetTable` in one diagnosis year."""

    directory: str
    year: int

    @property
    def path(self) -> Path:
        """Where the page is, both in the raw files and in the local state."""
        return Path("tabnet") / self.directory / f"{self.year}.html"


@dataclass(frozen=True, slots=True)
class Period:
    """The diagnosis years behind each part of a layer. Pairs are the first and last year."""

    first_year: int
    last_year: int
    provisional: list[int]
    latest: int
    """The last consolidated year."""
    trend: tuple[int, int]
    trend_cases: str
    """The cases that the trend is measured on."""
    value_cases: str
    value_years: tuple[int, int]
    quality_years: tuple[int, int]

    def document(self) -> dict[str, Any]:
        return {
            **asdict(self),
            "trend": list(self.trend),
            "value_years": list(self.value_years),
            "quality_years": list(self.quality_years),
        }


@dataclass(frozen=True, slots=True)
class TreatmentFigures:
    """The trend and the recent shares of a municipality or a region, all None without data."""

    status: str | None = None
    status_note: str | None = None
    trend: str | None = None
    value: float | None = None
    ci_low: float | None = None
    ci_high: float | None = None
    without_treatment_info: float | None = None


@dataclass(frozen=True, slots=True)
class MunicipalityTreatment:
    """What one municipality shows on the map, from its own cases or its immediate region's."""

    origin: Origin
    figures: TreatmentFigures
    quality_band: str | None
    """Its UF's band."""

    def document(self) -> dict[str, Any]:
        return {
            "origin": self.origin.value,
            **asdict(self.figures),
            "quality_band": self.quality_band,
        }


@dataclass(frozen=True, slots=True)
class UfQuality:
    band: str | None
    without_treatment_info: float | None


@dataclass(frozen=True, slots=True)
class Reference:
    value: float
    label: str


@dataclass(frozen=True, slots=True)
class TreatmentLayer:
    """The map layer of one cancer type."""

    period: Period
    quality: dict[str, UfQuality]
    """By UF code."""
    municipalities: dict[str, MunicipalityTreatment]
    reference: Reference | None

    def document(self) -> dict[str, Any]:
        """The layer in the shape shared by the local state and the data contract."""
        return {
            "period": self.period.document(),
            "quality": {uf: asdict(quality) for uf, quality in self.quality.items()},
            "municipalities": {
                code: shown.document() for code, shown in self.municipalities.items()
            },
            "reference": asdict(self.reference) if self.reference else None,
        }


@dataclass(frozen=True, slots=True)
class SeriesPoint:
    year: int
    provisional: bool
    value: float | None
    without_treatment_info: float | None


@dataclass(frozen=True, slots=True)
class MunicipalityProfile:
    """What the map shows of a municipality, and which series its profile draws."""

    shown: MunicipalityTreatment
    series_id: str | None

    def document(self) -> dict[str, Any]:
        return {**self.shown.document(), "series_id": self.series_id}


@dataclass(frozen=True, slots=True)
class TreatmentProfiles:
    """The profiles of one cancer type."""

    municipalities: dict[str, MunicipalityProfile]
    series: dict[str, list[SeriesPoint]]
    """By `series_id`, only the ones that some municipality shows."""
    uf_trends: dict[str, str | None]
    """By UF code: context only."""

    def document(self) -> dict[str, Any]:
        return {
            "municipalities": {
                code: profile.document() for code, profile in self.municipalities.items()
            },
            "series": {
                series_id: [asdict(point) for point in points]
                for series_id, points in self.series.items()
            },
            "uf_trends": self.uf_trends,
        }


@dataclass(frozen=True, slots=True)
class Centers:
    """Where the distances of the Deslocamento are measured from and to."""

    municipalities: Mapping[str, Coordinates]
    immediate_regions: Mapping[str, Coordinates]


class DistanceBand(StrEnum):
    """The bands of the typical distance, in km; the upper limit belongs to the band."""

    UP_TO_50 = "up_to_50"
    FROM_50_TO_100 = "from_50_to_100"
    FROM_100_TO_200 = "from_100_to_200"
    OVER_200 = "over_200"


class VolumeBand(StrEnum):
    """The bands of the cases a year that start treatment beyond 50 km of home, in an immediate
    region; the lower limit belongs to the band."""

    UNDER_50 = "under_50"
    FROM_50_TO_100 = "from_50_to_100"
    FROM_100_TO_300 = "from_100_to_300"
    FROM_300 = "from_300"


@dataclass(frozen=True, slots=True)
class Destination:
    """A municipality of treatment named in a flow."""

    municipality: str
    percent: int
    distance_km: float | None = None
    """In a straight line, from the municipality of residence or from the center of the region.
    Without a value only when a center is missing, which blocks the publication."""
    on_national_map: bool | None = None
    """Only decided for the destinations of an immediate region."""

    def document(self) -> dict[str, Any]:
        return _without_none(asdict(self))


@dataclass(frozen=True, slots=True)
class OtherDestinations:
    """The destinations with too few cases to be named, pooled: their percentage, or
    only the whole percentage that they stay below."""

    percent: int | None = None
    less_than: int | None = None

    def document(self) -> dict[str, int]:
        return _without_none(asdict(self))


@dataclass(frozen=True, slots=True)
class DestinationShares:
    """The destinations of an origin and its Deslocamento."""

    destinations: list[Destination]
    others: OtherDestinations | None
    typical_distance_km: float | None = None
    distance_band: DistanceBand | None = None
    volume_band: VolumeBand | None = None
    """Only of an immediate region, and never as a number (ADR 13)."""

    def document(self) -> dict[str, Any]:
        return {
            "typical_distance_km": self.typical_distance_km,
            "distance_band": self.distance_band.value if self.distance_band else None,
            **({"volume_band": self.volume_band.value} if self.volume_band else {}),
            "destinations": [destination.document() for destination in self.destinations],
            "others": self.others.document() if self.others else None,
        }


@dataclass(frozen=True, slots=True)
class MunicipalityFlow:
    """The destinations of a municipality, or the immediate region that it shows instead."""

    origin: Origin
    shares: DestinationShares | None = None
    immediate_region: str | None = None

    def document(self) -> dict[str, Any]:
        return {
            "origin": self.origin.value,
            **(self.shares.document() if self.shares else {}),
            **({"immediate_region": self.immediate_region} if self.immediate_region else {}),
        }


@dataclass(frozen=True, slots=True)
class FlowPeriod:
    value_years: tuple[int, int]
    value_cases: str

    def document(self) -> dict[str, Any]:
        return {"value_years": list(self.value_years), "value_cases": self.value_cases}


@dataclass(frozen=True, slots=True)
class TreatmentFlow:
    """The Fluxo de tratamento of one cancer type."""

    period: FlowPeriod
    municipalities: dict[str, MunicipalityFlow]
    immediate_regions: dict[str, DestinationShares]

    def document(self) -> dict[str, Any]:
        return {
            "period": self.period.document(),
            "municipalities": {code: flow.document() for code, flow in self.municipalities.items()},
            "immediate_regions": {
                region: shares.document() for region, shares in self.immediate_regions.items()
            },
        }


@dataclass(frozen=True, slots=True)
class PainelResult:
    """What `compute` calculates, by cancer type, and the informative monthly alerts."""

    layers: dict[str, TreatmentLayer]
    profiles: dict[str, TreatmentProfiles]
    flows: dict[str, TreatmentFlow]
    monthly_alerts: list[str]


def _without_none(fields: dict[str, Any]) -> dict[str, Any]:
    return {name: value for name, value in fields.items() if value is not None}
