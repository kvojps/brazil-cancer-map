"""The checks that block the publication: plausible coverage and the official sample."""

from collections.abc import Iterable, Mapping
from typing import Any

from pipeline.shared.statistics.cascade import Origin
from pipeline.shared.statistics.status import classify_status

from .models import REFERENCE, Coverage, HpvResult, MunicipalityCoverage, SeriesPoint


def check_coverage(result: HpvResult, municipality_codes: Iterable[str]) -> None:
    """Every municipality of the mesh, with plausible values and the status they call for."""
    if set(result.municipalities) != set(municipality_codes):
        raise ValueError("HPV does not cover the mesh municipalities")
    shown: list[MunicipalityCoverage | SeriesPoint] = [*result.municipalities.values()]
    shown += [point for points in result.series.values() for point in points]
    for entry in shown:
        for coverage in (entry, *entry.by_sex.values()):
            _check_value(coverage)


def _check_value(coverage: MunicipalityCoverage | SeriesPoint | Coverage) -> None:
    value = coverage.value
    if value is not None and not _is_plausible(value):
        raise ValueError("HPV coverage outside plausible nonnegative finite range")
    if coverage.status != classify_status(value, reference=REFERENCE):
        raise ValueError("HPV status inconsistent with coverage")


def _is_plausible(value: object) -> bool:
    """A file may hold anything, so the type is checked too."""
    return isinstance(value, (int, float)) and 0 <= value < float("inf")


def check_official_sample(result: HpvResult, reference: Mapping[str, Any]) -> None:
    """Compare the coverage with the figures of `official-figures.json`."""
    if (
        not reference.get("source_url")
        or not reference.get("extracted_at")
        or not reference.get("observations")
    ):
        raise ValueError("official HPV coverage references require provenance and observations")
    tolerance = reference.get("tolerance_pp")
    if not isinstance(tolerance, (int, float)) or not 0 <= tolerance <= 1:
        raise ValueError(
            "official HPV coverage comparison requires tolerance between 0 and 1 percentage point"
        )
    sexes_checked = set()
    for observation in reference["observations"]:
        code, year, sex = observation["municipality"], observation["year"], observation.get("sex")
        actual = _published_value(result, code, year, sex)
        expected = observation["value"]
        if not _is_plausible(expected) or actual is None or abs(actual - expected) > tolerance:
            raise ValueError(
                f"HPV coverage differs from official reference for {code}/{year}/{sex}"
            )
        sexes_checked.add(sex)
    if not {None, "F", "M"} <= sexes_checked:
        raise ValueError("official HPV references must check the total and both sexes")


def _published_value(result: HpvResult, code: str, year: int, sex: str | None) -> float | None:
    """The municipality's own coverage in a consolidated year, in total or of one sex."""
    shown = result.municipalities.get(code)
    if shown is None or shown.origin is not Origin.MUNICIPALITY or shown.series_id is None:
        raise ValueError(
            "official HPV sample requires an eligible municipality, without regional substitution"
        )
    point = next((point for point in result.series[shown.series_id] if point.year == year), None)
    if point is None or point.provisional or sex not in (None, "F", "M"):
        raise ValueError("official HPV sample has an unavailable year or sex")
    return point.value if sex is None else point.by_sex[sex].value
