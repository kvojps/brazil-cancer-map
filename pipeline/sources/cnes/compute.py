"""Find the oncology services nearest to each municipality."""

from collections.abc import Mapping, Sequence
from math import asin, cos, radians, sin, sqrt

from .models import Coordinates, Facility, NearbyFacility

RADIOTHERAPY = {"1704", "1707", "1712", "1713", "1715"}
"""CACON includes radiotherapy; UNACON only does when explicitly habilitated."""

RADIOTHERAPY_ONLY = {"1704", "1715"}
"""Radiotherapy services that are not oncology facilities by themselves."""

NEAREST = 3
"""How many facilities of each group a municipality shows."""


def nearby_facilities(
    facilities: Sequence[Facility],
    centers: Mapping[str, Coordinates],
) -> dict[str, list[NearbyFacility]]:
    """Three nearest oncology facilities plus three with radiotherapy, without duplicates.

    Distances are great-circle kilometres between municipal centroids, not routes.
    Ties use the CNES identifier for reproducible publication.
    """
    return {code: _nearest(facilities, centers, center) for code, center in centers.items()}


def _nearest(
    facilities: Sequence[Facility], centers: Mapping[str, Coordinates], origin: Coordinates
) -> list[NearbyFacility]:
    ranked = [
        (_distance_km(origin, centers[facility.municipality]), facility) for facility in facilities
    ]
    ranked.sort(key=lambda item: (item[0], item[1].cnes))
    by_distance = [facility for _, facility in ranked]
    oncology = [f for f in by_distance if set(f.habilitations) - RADIOTHERAPY_ONLY][:NEAREST]
    radiotherapy = [f for f in by_distance if set(f.habilitations) & RADIOTHERAPY][:NEAREST]
    chosen = {facility.cnes for facility in oncology + radiotherapy}
    return [
        NearbyFacility(facility.cnes, round(distance, 1))
        for distance, facility in ranked
        if facility.cnes in chosen
    ]


def _distance_km(origin: Coordinates, target: Coordinates) -> float:
    angle = (
        sin(radians(target.latitude - origin.latitude) / 2) ** 2
        + cos(radians(origin.latitude))
        * cos(radians(target.latitude))
        * sin(radians(target.longitude - origin.longitude) / 2) ** 2
    )
    return 6371.0088 * 2 * asin(sqrt(min(1.0, angle)))
