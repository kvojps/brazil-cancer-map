"""Fluxo de tratamento: where the residents of a place start treatment (spec, sections 5 and 15)."""

from collections.abc import Mapping, Sequence
from typing import Any

from pipeline.shared.statistics.cascade import Origin

from .models import FlowKey

MINIMUM_CASES = 10
"""A destination is named from 10 cases on; the others are pooled as "outros municípios"."""

NATIONAL_MAP_PERCENT = 10
"""The map of Brazil draws the regional destinations with at least 10% of the region's cases."""

type Destinations = dict[str, int]
"""Municipality of treatment → cases, of one origin."""


def treatment_flow(
    flows: Mapping[FlowKey, int],
    layer: Mapping[str, Any],
    immediate_region_of: Mapping[str, str],
    *,
    cancer_type: str,
) -> dict[str, Any]:
    """The destinations of each municipality and immediate region with data, as whole percentages.

    The origins are the ones the 60 dias layer already decided: there is no second
    minimum. A region sums all its municipalities, those with data of their own
    included, and is published whenever one of its municipalities has data, because
    the region then reaches the same minimum.
    """
    value_years = layer["period"]["value_years"]
    by_municipality, by_region = destinations_by_origin(
        flows, immediate_region_of, cancer_type=cancer_type, years=value_years
    )
    municipalities: dict[str, dict[str, Any]] = {}
    regions = set()
    for code, entry in layer["municipalities"].items():
        origin, region = entry["origin"], immediate_region_of[code]
        shown: dict[str, Any] = {"origin": origin}
        if origin != Origin.INSUFFICIENT:
            regions.add(region)
        if origin == Origin.MUNICIPALITY and by_municipality[code]:
            shown |= _shares(by_municipality[code])
        elif origin == Origin.IMMEDIATE_REGION:
            shown["immediate_region"] = region
        municipalities[code] = shown
    return {
        "period": {"value_years": value_years, "value_cases": layer["period"]["value_cases"]},
        "municipalities": municipalities,
        "immediate_regions": {
            region: _regional_shares(by_region[region])
            for region in sorted(regions)
            if by_region[region]
        },
    }


def destinations_by_origin(
    flows: Mapping[FlowKey, int],
    immediate_region_of: Mapping[str, str],
    *,
    cancer_type: str,
    years: Sequence[int],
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


def _shares(destinations: Destinations) -> dict[str, Any]:
    """The destinations with enough cases, the largest first, and the others pooled."""
    total = sum(destinations.values())
    named = _named(destinations)
    others = total - sum(destinations[code] for code in named)
    return {
        "destinations": [
            {"municipality": code, "percent": _whole_percent(destinations[code], total)}
            for code in named
        ],
        "others": _others(others, total),
    }


def _regional_shares(destinations: Destinations) -> dict[str, Any]:
    total = sum(destinations.values())
    shares = _shares(destinations)
    for entry in shares["destinations"]:
        # Compared exactly, not on the rounded percentage.
        entry["on_national_map"] = (
            100 * destinations[entry["municipality"]] >= NATIONAL_MAP_PERCENT * total
        )
    return shares


def _named(destinations: Destinations) -> list[str]:
    enough = (code for code, cases in destinations.items() if cases >= MINIMUM_CASES)
    return sorted(enough, key=lambda code: (-destinations[code], code))


def _others(cases: int, total: int) -> dict[str, int] | None:
    """The pooled share, or only the whole percentage it stays below when it has too few cases.
    This does not keep the count secret: the interval of the 60 dias value usually gives away
    the total, and with it the count often follows (spec, section 5)."""
    if not cases:
        return None
    if cases >= MINIMUM_CASES:
        return {"percent": _whole_percent(cases, total)}
    return {"less_than": 100 * cases // total + 1}


def _whole_percent(cases: int, total: int) -> int:
    """Half rounds up, in integers: 12.5% is 13%, with no binary noise."""
    return (200 * cases + total) // (2 * total)
