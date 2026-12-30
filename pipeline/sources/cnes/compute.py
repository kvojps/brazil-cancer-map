"""Find the oncology services nearest to each municipality."""

from collections.abc import Iterable, Mapping, Sequence

from pipeline.shared.territory import NEARBY_KM, Coordinates, distance_km

from .models import RADIOTHERAPY, Facility, NearbyFacility, NearestService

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


def nearest_services(
    facilities: Iterable[Facility], centers: Mapping[str, Coordinates]
) -> dict[str, NearestService]:
    """The nearest facility of each municipality, isolated radiotherapy included, and the
    nearest one with radiotherapy: the same facilities and distances of `nearby_facilities`."""
    facilities = list(facilities)
    services = {centers[f.municipality] for f in facilities}
    radiotherapy = {
        centers[f.municipality] for f in facilities if RADIOTHERAPY & {*f.habilitations}
    }
    nearest = {}
    for code, center in centers.items():
        distance = min(distance_km(center, service) for service in services)
        nearest[code] = NearestService(
            distance_km=distance,
            up_to_50_km=distance <= NEARBY_KM,
            radiotherapy_distance_km=min(distance_km(center, other) for other in radiotherapy),
        )
    return nearest


def _nearest(
    facilities: Sequence[Facility], centers: Mapping[str, Coordinates], origin: Coordinates
) -> list[NearbyFacility]:
    ranked = [
        (distance_km(origin, centers[facility.municipality]), facility) for facility in facilities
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
