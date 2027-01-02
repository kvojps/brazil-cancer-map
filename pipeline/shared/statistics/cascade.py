"""Small municipalities: whose data each municipality shows (common spec, section 8)."""

from collections.abc import Mapping
from enum import StrEnum

MINIMUM_PER_YEAR = 20
"""A unit has enough data with a mean of at least 20 a year in the window
(common spec, section 8)."""


class Origin(StrEnum):
    """Whose data a municipality shows: its own, its immediate region's, or none."""

    MUNICIPALITY = "municipality"
    IMMEDIATE_REGION = "immediate_region"
    INSUFFICIENT = "insufficient"


def municipality_area(code: str) -> str:
    """How a municipality's series is identified in the results."""
    return f"municipality:{code}"


def immediate_region_area(code: str) -> str:
    """How an immediate region's series is identified in the results."""
    return f"immediate_region:{code}"


def shown_area(code: str, origin: Origin, immediate_region_of: Mapping[str, str]) -> str | None:
    """The area whose series the municipality shows, or None when the data is insufficient."""
    if origin is Origin.MUNICIPALITY:
        return municipality_area(code)
    if origin is Origin.IMMEDIATE_REGION:
        return immediate_region_area(immediate_region_of[code])
    return None


def data_origins(
    volumes: Mapping[str, float], immediate_region_of: Mapping[str, str], *, years: int
) -> dict[str, Origin]:
    """Origin of each municipality's data for one indicator × cancer type.

    `volumes` is what counts for the minimum, summed over the `years` of the
    window, by municipality: the numerator for rates, the trend's denominator
    for proportions. A municipality below the minimum takes its immediate
    region's data if the region, summing all its municipalities, reaches it;
    otherwise its data is insufficient. The cascade never goes up to the UF.
    Every municipality of `immediate_region_of` gets an origin.
    """
    minimum = MINIMUM_PER_YEAR * years
    regional: dict[str, float] = {}
    for code, region in immediate_region_of.items():
        regional[region] = regional.get(region, 0) + volumes.get(code, 0)

    def origin(code: str) -> Origin:
        if volumes.get(code, 0) >= minimum:
            return Origin.MUNICIPALITY
        if regional[immediate_region_of[code]] >= minimum:
            return Origin.IMMEDIATE_REGION
        return Origin.INSUFFICIENT

    return {code: origin(code) for code in immediate_region_of}
