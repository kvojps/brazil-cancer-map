"""What the SISCAN steps pass to each other: the two screenings, keys and records."""

from dataclasses import asdict, dataclass
from typing import Any, NamedTuple

from pipeline.shared.statistics.cascade import Origin

YEARS = tuple(range(2016, 2026))
"""Fixed historical window: cytopathology must never acquire a new year."""

TARGET = 1
"""The ratio at which the examinations cover the whole eligible population."""


@dataclass(frozen=True, slots=True)
class Screening:
    """One examination, who should have it and how its files are laid out."""

    source: str
    """Name of the registered source."""
    indicator: str
    cancer_types: tuple[str, ...]
    period: str
    file_prefix: str
    year_column: str
    has_indication: bool
    """Whether the file also has diagnostic examinations, which don't count."""
    min_age: int
    max_age: int
    interval: int
    """Years between two examinations of the same woman."""

    def file_name(self, year: int) -> str:
        return f"{self.file_prefix}_{year}.csv"


SCREENINGS = {
    screening.indicator: screening
    for screening in (
        Screening(
            source="siscan",
            indicator="mammography",
            cancer_types=("all", "breast"),
            period=(
                "Mamografias de rastreamento em mulheres de 50–69 anos, 2016–2025, por residência."
            ),
            file_prefix="SISCAN_MAMOGRAFIA",
            year_column="NU_ANO_COMPETENCIA",
            has_indication=True,
            min_age=50,
            max_age=69,
            interval=2,
        ),
        Screening(
            source="siscan_cytopathology",
            indicator="cytopathology",
            cancer_types=("all", "cervix"),
            period=(
                "Citopatológicos em mulheres de 25–64 anos, 2016–2025, por residência. "
                "Série encerrada em 2025."
            ),
            file_prefix="SISCAN_CITO_COLO",
            year_column="CO_ANO_LIBERACAO",
            has_indication=False,
            min_age=25,
            max_age=64,
            interval=3,
        ),
    )
}
"""The screening of each indicator."""


class MunicipalityYear(NamedTuple):
    municipality: str
    year: int


@dataclass(frozen=True, slots=True)
class Extract:
    """The file that an annual count came from, as it was on the server."""

    extracted_at: str
    file: str
    size: int | None
    modified: float | None


@dataclass(frozen=True, slots=True)
class Period:
    first_year: int
    last_year: int
    latest: int
    """The last consolidated year, whose ratio is published as the value."""
    trend: tuple[int, int]
    provisional: list[int]


@dataclass(frozen=True, slots=True)
class SeriesPoint:
    year: int
    value: float | None
    provisional: bool
    without_treatment_info: None = None
    """Required by the data contract, meaningless for screening."""


@dataclass(frozen=True, slots=True)
class MunicipalityScreening:
    """What one municipality shows, from its own data or its immediate region's."""

    origin: Origin
    value: float | None
    trend: str | None
    status: str | None
    status_note: str | None

    def document(self) -> dict[str, Any]:
        """The shape of the data contract, whose last two fields don't apply to screening."""
        return {
            "origin": self.origin.value,
            "value": self.value,
            "trend": self.trend,
            "status": self.status,
            "status_note": self.status_note,
            "quality_band": None,
            "without_treatment_info": None,
        }


@dataclass(frozen=True, slots=True)
class MapLayer:
    """What the map shows, kept in `layer.json`."""

    period: Period
    municipalities: dict[str, MunicipalityScreening]

    def document(self) -> dict[str, Any]:
        return {
            "period": asdict(self.period),
            "reference": {"value": TARGET, "label": "meta"},
            "municipalities": {
                code: shown.document() for code, shown in self.municipalities.items()
            },
        }


@dataclass(frozen=True, slots=True)
class ProfileData:
    """What the UF profiles show besides the period, kept in `profiles.json`."""

    municipalities: dict[str, MunicipalityScreening]
    series_ids: dict[str, str | None]
    """The area whose series each municipality shows, if any."""
    series: dict[str, list[SeriesPoint]]
    """By area: a municipality or an immediate region."""
    uf_trends: dict[str, str | None]
    """By the two-digit code of the UF."""

    def document(self) -> dict[str, Any]:
        return {
            "municipalities": {
                code: {**shown.document(), "series_id": self.series_ids[code]}
                for code, shown in self.municipalities.items()
            },
            "series": {
                area: [asdict(point) for point in points] for area, points in self.series.items()
            },
            "uf_trends": self.uf_trends,
        }


@dataclass(frozen=True, slots=True)
class ScreeningResults:
    """The map and the profiles, computed together so that they always agree."""

    layer: MapLayer
    profiles: ProfileData
