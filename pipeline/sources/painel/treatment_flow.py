"""Fluxo de tratamento: where the residents of a place start treatment
(cancer spec, sections 5 and 15)."""

from collections.abc import Mapping
from dataclasses import replace

from pipeline.shared.statistics.cascade import Origin
from pipeline.shared.territory import Coordinates, distance_km

from .displacement import (
    TYPICAL_DECIMALS,
    Distances,
    band_of,
    cases_by_distance,
    typical_distance,
    volume_band,
)
from .models import (
    Centers,
    Destination,
    DestinationShares,
    FlowKey,
    FlowPeriod,
    MunicipalityFlow,
    OtherDestinations,
    TreatmentFlow,
    TreatmentLayer,
)

MINIMUM_CASES = 10
"""A destination is named from 10 cases on; the others are pooled as "outros municípios"."""

NATIONAL_MAP_PERCENT = 10
"""The regional destinations with at least 10% of the region's cases are marked `on_national_map`.
The map of Brazil no longer draws destinations; the mark stays in the contract."""

type Destinations = dict[str, int]
"""Municipality of treatment → cases, of one origin."""


def treatment_flow(
    flows: Mapping[FlowKey, int],
    layer: TreatmentLayer,
    immediate_region_of: Mapping[str, str],
    centers: Centers,
    *,
    cancer_type: str,
) -> TreatmentFlow:
    """The destinations of each municipality and immediate region with data, as whole percentages.

    The origins are the ones the 60 dias layer already decided: there is no second
    minimum. A region sums all its municipalities, those with data of their own
    included, and is published whenever one of its municipalities has data, because
    the region then reaches the same minimum. The Deslocamento follows the same origins.
    """
    period = FlowPeriod(layer.period.value_years, layer.period.value_cases)
    by_municipality, by_region = destinations_by_origin(
        flows, immediate_region_of, cancer_type=cancer_type, years=period.value_years
    )
    municipal_distances, regional_distances = cases_by_distance(
        by_municipality, immediate_region_of, centers.municipalities
    )
    municipalities = {}
    regions = set()
    for code, entry in layer.municipalities.items():
        region = immediate_region_of[code]
        if entry.origin is not Origin.INSUFFICIENT:
            regions.add(region)
        shares = None
        if entry.origin is Origin.MUNICIPALITY and by_municipality[code]:
            shares = _with_distances(
                _shares(by_municipality[code]),
                municipal_distances[code],
                origin=centers.municipalities[code],
                centers=centers.municipalities,
            )
        municipalities[code] = MunicipalityFlow(
            origin=entry.origin,
            shares=shares,
            immediate_region=region if entry.origin is Origin.IMMEDIATE_REGION else None,
        )
    return TreatmentFlow(
        period=period,
        municipalities=municipalities,
        immediate_regions={
            region: replace(
                _with_distances(
                    _regional_shares(by_region[region]),
                    regional_distances[region],
                    origin=centers.immediate_regions[region],
                    centers=centers.municipalities,
                ),
                volume_band=volume_band(regional_distances[region], period.value_years),
            )
            for region in sorted(regions)
            if by_region[region]
        },
    )


def destinations_by_origin(
    flows: Mapping[FlowKey, int],
    immediate_region_of: Mapping[str, str],
    *,
    cancer_type: str,
    years: tuple[int, int],
) -> tuple[dict[str, Destinations], dict[str, Destinations]]:
    """The cases of the pooled years by municipality of treatment, for each municipality of
    residence of the mesh and for each immediate region. Unknown residences are left out."""
    first, last = years
    by_municipality: dict[str, Destinations] = {code: {} for code in immediate_region_of}
    by_region: dict[str, Destinations] = {region: {} for region in immediate_region_of.values()}
    for (year, residence, destination, flow_type), cases in flows.items():
        if (
            flow_type != cancer_type
            or not first <= year <= last
            or residence not in by_municipality
        ):
            continue
        for destinations in (by_municipality[residence], by_region[immediate_region_of[residence]]):
            destinations[destination] = destinations.get(destination, 0) + cases
    return by_municipality, by_region


def _shares(destinations: Destinations) -> DestinationShares:
    """The destinations with enough cases, the largest first, and the others pooled."""
    total = sum(destinations.values())
    named = _named(destinations)
    others = total - sum(destinations[code] for code in named)
    return DestinationShares(
        [Destination(code, _whole_percent(destinations[code], total)) for code in named],
        _others(others, total),
    )


def _regional_shares(destinations: Destinations) -> DestinationShares:
    """The same shares, with the mark of the main destinations."""
    total = sum(destinations.values())
    shares = _shares(destinations)
    return replace(
        shares,
        destinations=[
            # Compared exactly, not on the rounded percentage.
            replace(
                destination,
                on_national_map=(
                    100 * destinations[destination.municipality] >= NATIONAL_MAP_PERCENT * total
                ),
            )
            for destination in shares.destinations
        ],
    )


def _with_distances(
    shares: DestinationShares,
    distances: Distances,
    *,
    origin: Coordinates,
    centers: Mapping[str, Coordinates],
) -> DestinationShares:
    """The same shares with the typical distance, its band, taken before any rounding, and
    how far each destination is from the origin."""
    typical = typical_distance(distances)
    return replace(
        shares,
        destinations=[
            replace(destination, distance_km=round(distance_km(origin, center), 1))
            if (center := centers.get(destination.municipality))
            else destination
            for destination in shares.destinations
        ],
        typical_distance_km=None if typical is None else round(typical, TYPICAL_DECIMALS),
        distance_band=None if typical is None else band_of(typical),
    )


def _named(destinations: Destinations) -> list[str]:
    enough = (code for code, cases in destinations.items() if cases >= MINIMUM_CASES)
    return sorted(enough, key=lambda code: (-destinations[code], code))


def _others(cases: int, total: int) -> OtherDestinations | None:
    """The pooled share, or only the whole percentage it stays below when it has too few cases.
    This does not keep the count secret: the interval of the 60 dias value usually gives away
    the total, and with it the count often follows (cancer spec, section 5)."""
    if not cases:
        return None
    if cases >= MINIMUM_CASES:
        return OtherDestinations(percent=_whole_percent(cases, total))
    return OtherDestinations(less_than=100 * cases // total + 1)


def _whole_percent(cases: int, total: int) -> int:
    """Half rounds up, in integers: 12.5% is 13%, with no binary noise."""
    return (200 * cases + total) // (2 * total)
