"""Check the number of habilitations in each UF and the services of each municipality."""

from collections.abc import Collection, Iterable, Mapping, Sequence

from .models import UF_COUNT_RANGES, CnesValidationError, Facility, NearbyFacility

MAXIMUM_DISTANCE_KM = 20040
"""Half of the Earth's circumference: no two places are farther apart."""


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
