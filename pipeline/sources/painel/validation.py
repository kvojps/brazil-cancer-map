"""Blocking checks; monthly alerts remain informative in the source coordinator."""

from collections.abc import Mapping, Sequence
from typing import Any

from pipeline.shared.statistics.cascade import Origin

from .models import (
    CANCER_TYPES,
    TABNET_CANCER_TYPE,
    TABNET_TABLES,
    CaseCounts,
    CleanRow,
    FlowKey,
    UfShare,
)
from .treatment_flow import MINIMUM_CASES, destinations_by_origin

TABNET_TOLERANCE = 0.5
"""Largest gap, in percentage points, between our shares and TabNet's for a UF.
TabNet and the FTP files are refreshed on different days of the month."""

TABNET_CASES_TOLERANCE = 0.01
"""Largest relative gap between our number of cases and TabNet's for a UF, for the same reason."""


def compare_with_tabnet(
    ours: Mapping[str, UfShare], official: Mapping[str, UfShare], *, year: int
) -> list[str]:
    """Problems found comparing, by UF and for one year, the number of cases, the % within
    60 days and the % without treatment information with TabNet's."""
    problems = []
    for uf, expected in sorted(official.items()):
        if expected.cases == 0:
            continue
        got = ours.get(uf)
        if got is None or got.cases == 0:
            problems.append(f"{year}, UF {uf}: TabNet has {expected.cases} cases, we have none")
            continue
        if abs(got.cases - expected.cases) > TABNET_CASES_TOLERANCE * expected.cases:
            problems.append(f"{year}, UF {uf}: {got.cases} cases, TabNet {expected.cases}")
        for label, mine, theirs in (
            ("within 60 days", got.within_60_days, expected.within_60_days),
            (
                "without treatment information",
                got.without_treatment_info,
                expected.without_treatment_info,
            ),
        ):
            mine_share = 100 * mine / got.cases
            their_share = 100 * theirs / expected.cases
            if abs(mine_share - their_share) > TABNET_TOLERANCE:
                problems.append(
                    f"{year}, UF {uf}: {mine_share:.1f}% {label}, TabNet {their_share:.1f}%"
                )
    return problems


class PainelValidationError(Exception):
    pass


def _within_margin(value: float | None, low: float | None, high: float | None) -> bool:
    """A value sits inside its margin, within 0–100%; without a value there is no margin either."""
    if value is None or low is None or high is None:
        return value is low is high is None
    return 0 <= low <= value <= high <= 100


def _treatment_flow_problems(
    flow: Mapping[str, Any],
    layer: Mapping[str, Any],
    flow_counts: Mapping[FlowKey, int],
    rows: Sequence[CleanRow],
    immediate_region_of: Mapping[str, str],
    *,
    cancer_type: str,
) -> list[str]:
    """Problems of one cancer type's flow against the counts it comes from and the 60 dias layer."""
    first, last = years = layer["period"]["value_years"]
    by_municipality, by_region = destinations_by_origin(
        flow_counts, immediate_region_of, cancer_type=cancer_type, years=years
    )
    cases = dict.fromkeys(immediate_region_of, 0)
    for row in rows:
        if (
            row.cancer_type == cancer_type
            and first <= row.year <= last
            and row.municipality in cases
        ):
            cases[row.municipality] += row.chemo_radio

    outside = {
        code for destinations in by_region.values() for code in destinations
    } - immediate_region_of.keys()
    uneven = [
        code
        for code, destinations in by_municipality.items()
        if sum(destinations.values()) != cases[code]
    ]
    without_flow = [
        code
        for code, entry in layer["municipalities"].items()
        if (shown := flow["municipalities"].get(code, {})).get("origin") != entry["origin"]
        or (entry["origin"] == Origin.MUNICIPALITY and "destinations" not in shown)
        or (
            entry["origin"] == Origin.IMMEDIATE_REGION
            and shown["immediate_region"] not in flow["immediate_regions"]
        )
    ]
    implausible, too_few = [], []
    published = [
        (code, entry, by_municipality[code])
        for code, entry in flow["municipalities"].items()
        if "destinations" in entry
    ]
    published += [
        (region, entry, by_region[region]) for region, entry in flow["immediate_regions"].items()
    ]
    for origin, entry, destinations in published:
        shares = [destination["percent"] for destination in entry["destinations"]]
        shares += (entry["others"] or {}).values()
        if any(not 0 <= share <= 100 for share in shares):
            implausible.append(origin)
        if any(
            destinations.get(d["municipality"], 0) < MINIMUM_CASES for d in entry["destinations"]
        ):
            too_few.append(origin)
    return [
        f"treatment flow '{cancer_type}' has {problem}: {', '.join(sorted(codes)[:10])}"
        for problem, codes in (
            ("destinations outside the mesh", outside),
            ("destinations that do not add up to the cases of the origin", uneven),
            ("origins without a flow", without_flow),
            ("percentages outside 0–100%", implausible),
            (f"destinations with fewer than {MINIMUM_CASES} cases", too_few),
        )
        if codes
    ]


def check(  # noqa: C901
    rows: Sequence[CleanRow],
    layers: Mapping[str, Any],
    tables: Mapping[tuple[str, int], Mapping[str, UfShare]],
    immediate_region_of: Mapping[str, str],
    *,
    flows: Mapping[str, Any],
    flow_counts: Mapping[FlowKey, int],
) -> None:
    """Apply blocking official comparisons, layer checks and treatment flow checks
    to loaded data."""
    by_year: dict[int, dict[str, CaseCounts]] = {}
    for row in rows:
        if row.cancer_type == TABNET_CANCER_TYPE:
            by_uf = by_year.setdefault(row.year, {})
            uf = row.municipality[:2]
            by_uf[uf] = by_uf.get(uf, CaseCounts()) + row.counts

    problems = []
    for table in TABNET_TABLES:
        for year, by_uf in sorted(by_year.items()):
            official = tables.get((table.directory, year))
            if official is None:
                problems.append(f"{table.label}, {year}: no TabNet table to compare with")
                continue
            if table.modalities:
                ours = {
                    uf: UfShare(c.chemo_radio_within_60_days, c.chemo_radio)
                    for uf, c in by_uf.items()
                }
            else:
                ours = {
                    uf: UfShare(c.within_60_days, c.cases, c.without_treatment_info)
                    for uf, c in by_uf.items()
                }
            if not official:
                problems.append(f"{table.label}, {year}: empty TabNet table")
            problems += [
                f"{table.label}, {problem}"
                for problem in compare_with_tabnet(ours, official, year=year)
            ]

    for cancer_type in CANCER_TYPES:
        layer = layers[cancer_type]
        if layer["municipalities"].keys() != immediate_region_of.keys():
            problems.append(f"layer '{cancer_type}' does not cover the mesh's municipalities")
        implausible = sorted(
            code
            for code, entry in layer["municipalities"].items()
            for share in (entry["value"], entry["without_treatment_info"])
            if share is not None and not 0 <= share <= 100
        )
        if implausible:
            problems.append(f"layer '{cancer_type}' has shares outside 0–100%: {implausible[:10]}")
        inconsistent = sorted(
            code
            for code, entry in layer["municipalities"].items()
            if not _within_margin(entry["value"], entry["ci_low"], entry["ci_high"])
        )
        if inconsistent:
            problems.append(
                f"layer '{cancer_type}' has values outside their margin: {inconsistent[:10]}"
            )
        unbanded = sorted(uf for uf, quality in layer["quality"].items() if quality["band"] is None)
        if unbanded:
            problems.append(
                f"layer '{cancer_type}' has UFs without a quality band: {', '.join(unbanded)}"
            )
        problems += _treatment_flow_problems(
            flows[cancer_type],
            layer,
            flow_counts,
            rows,
            immediate_region_of,
            cancer_type=cancer_type,
        )
    if problems:
        raise PainelValidationError("; ".join(problems))
