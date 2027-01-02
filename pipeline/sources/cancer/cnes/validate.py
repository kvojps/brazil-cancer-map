"""Check the number of habilitations in each UF and the services of each municipality."""

from collections.abc import Collection, Iterable, Mapping, Sequence

from pipeline.shared.territory import MAXIMUM_DISTANCE_KM, NEARBY_KM

from .models import (
    RADIOTHERAPY,
    UF_COUNT_RANGES,
    CnesValidationError,
    Facility,
    NearbyFacility,
    NearestService,
)


def check_facilities(facilities: Iterable[Facility], uf_of: Mapping[str, str]) -> None:
    """Every facility is in the mesh, and every UF has a plausible number of habilitations."""
    counts = dict.fromkeys(UF_COUNT_RANGES, 0)
    for facility in facilities:
        if facility.municipality not in uf_of:
            raise CnesValidationError(f"unknown municipality for CNES {facility.cnes}")
        counts[uf_of[facility.municipality]] += len(facility.habilitations)
    problems = [
        f"{uf}: {counts[uf]} habilitations outside {low}–{high}"
        for uf, (low, high) in UF_COUNT_RANGES.items()
        if not low <= counts[uf] <= high
    ]
    if problems:
        raise CnesValidationError("; ".join(problems))


def check_nearby(
    nearby: Mapping[str, Sequence[NearbyFacility]],
    facilities: Iterable[Facility],
    municipality_codes: Collection[str],
) -> None:
    """Every municipality has nearby services, all of them known and at a possible distance."""
    if nearby.keys() != set(municipality_codes):
        raise CnesValidationError("nearby services do not cover every municipality")
    known = {facility.cnes for facility in facilities}
    for code, entries in nearby.items():
        if not entries or len({entry.cnes for entry in entries}) != len(entries):
            raise CnesValidationError(f"missing or duplicate nearby services for {code}")
        if any(
            entry.cnes not in known or not 0 <= entry.distance_km <= MAXIMUM_DISTANCE_KM
            for entry in entries
        ):
            raise CnesValidationError(f"invalid nearby service for {code}")


def check_nearest(
    nearest: Mapping[str, NearestService],
    nearby: Mapping[str, Sequence[NearbyFacility]],
    facilities: Iterable[Facility],
) -> None:
    """Every municipality has a nearest service, at the distance that its checked nearby
    services show, and the 50 km follow the distance before it is rounded."""
    if nearest.keys() != nearby.keys():
        raise CnesValidationError("the nearest service does not cover every municipality")
    radiotherapy = {f.cnes for f in facilities if RADIOTHERAPY & {*f.habilitations}}
    for code, service in nearest.items():
        if service.up_to_50_km != (service.distance_km <= NEARBY_KM):
            raise CnesValidationError(f"up to 50 km differs from the distance for {code}")
        listed = (
            min(entry.distance_km for entry in nearby[code]),
            min((e.distance_km for e in nearby[code] if e.cnes in radiotherapy), default=None),
        )
        if listed != (round(service.distance_km, 1), round(service.radiotherapy_distance_km, 1)):
            raise CnesValidationError(
                f"the nearest service differs from the nearby services for {code}"
            )
