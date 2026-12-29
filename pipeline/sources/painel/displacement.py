"""Deslocamento: how far the residents of a place go to start treatment (ADR 12)."""

from collections.abc import Mapping
from typing import NamedTuple

from pipeline.shared.territory import NEARBY_KM, Coordinates, distance_km

from .models import DistanceBand

BAND_LIMITS_KM = (
    (NEARBY_KM, DistanceBand.UP_TO_50),
    (100, DistanceBand.FROM_50_TO_100),
    (200, DistanceBand.FROM_100_TO_200),
)
"""The farthest distance of each band, itself included; beyond the last one it is `over_200`."""

TYPICAL_DECIMALS = 3
"""The typical distance is published to the metre."""

type Distances = dict[float, int]
"""Kilometres in a straight line → cases, of one origin."""


class Centers(NamedTuple):
    municipalities: Mapping[str, Coordinates]
    immediate_regions: Mapping[str, Coordinates]


def cases_by_distance(
    destinations_of: Mapping[str, Mapping[str, int]],
    immediate_region_of: Mapping[str, str],
    centers: Mapping[str, Coordinates],
) -> tuple[dict[str, Distances], dict[str, Distances]]:
    """The cases of each municipality of residence by their distance, 0 in the municipality
    itself, and the same of each immediate region, where every case keeps the distance from
    its own residence. A destination outside the mesh has no distance: the validation stops it."""
    by_municipality: dict[str, Distances] = {}
    by_region: dict[str, Distances] = {region: {} for region in immediate_region_of.values()}
    for residence, destinations in destinations_of.items():
        distances = by_municipality[residence] = {}
        for destination, cases in destinations.items():
            if destination not in centers:
                continue
            distance = distance_km(centers[residence], centers[destination])
            for pooled in (distances, by_region[immediate_region_of[residence]]):
                pooled[distance] = pooled.get(distance, 0) + cases
    return by_municipality, by_region


def typical_distance(distances: Distances) -> float | None:
    """The median: the shortest distance that reaches at least half of the cases."""
    total = sum(distances.values())
    reached = 0
    for distance, cases in sorted(distances.items()):
        reached += cases
        if 2 * reached >= total:
            return distance
    return None


def band_of(distance: float) -> DistanceBand:
    for limit, band in BAND_LIMITS_KM:
        if distance <= limit:
            return band
    return DistanceBand.OVER_200


def band_agrees(band: DistanceBand | None, published_km: float) -> bool:
    """Whether a band can be the one of a published distance. The band comes from the
    unrounded distance, so on a cut, within the rounding, either side is right."""
    half_step = 0.5 / 10**TYPICAL_DECIMALS
    return band in (band_of(published_km - half_step), band_of(published_km + half_step))
