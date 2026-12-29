"""The checks that block the publication."""

import math
from collections.abc import Mapping
from typing import Any

from pipeline.shared.territory import CAPITALS

from .models import CapitalSmoking, SeriesPoint

REPORT_TOLERANCE = 0.03
"""Accepted distance from the official report, relative to it."""


def check_report(reference: Mapping[str, Any], prevalence: Mapping[str, float]) -> None:
    """Compare the prevalence of all the capitals together with the official report."""
    expected = reference.get("national_prevalence", {})
    if not reference.get("source_url") or not expected:
        raise ValueError("Missing official Vigitel reference")
    for year, value in expected.items():
        if year not in prevalence or not math.isclose(
            prevalence[year], value, rel_tol=REPORT_TOLERANCE
        ):
            raise ValueError(
                f"{year}: prevalence differs from official Vigitel reference by more than 3%"
            )


def check_capitals(results: Mapping[str, CapitalSmoking]) -> None:
    """Every capital is there, with the same years and plausible values."""
    if set(results) != set(CAPITALS):
        raise ValueError("Vigitel must cover all 27 capitals")
    years = None
    for result in results.values():
        observed = [point.year for point in result.series]
        if years is not None and years != observed:
            raise ValueError("Vigitel capitals must cover the same years")
        years = observed
        if not all(_is_plausible(point) for point in result.series):
            raise ValueError("Invalid Vigitel prevalence or confidence interval")


def _is_plausible(point: SeriesPoint) -> bool:
    return (
        0 <= point.value <= 100
        and point.sample_size >= 2
        and point.ci_low <= point.value <= point.ci_high
    )
