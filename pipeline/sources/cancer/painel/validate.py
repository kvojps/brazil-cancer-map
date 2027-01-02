"""Check the calculated results against TabNet, the mesh and the counts behind them."""

from collections.abc import Mapping, Sequence, Set

from pipeline.shared.statistics.cascade import Origin
from pipeline.shared.territory import MAXIMUM_DISTANCE_KM

from .displacement import band_agrees, cases_by_distance, volume_band
from .models import (
    CANCER_TYPES,
    TABNET_CANCER_TYPE,
    TABNET_TABLES,
    CaseCounts,
    Centers,
    CleanRow,
    DestinationShares,
    FlowKey,
    MunicipalityFlow,
    MunicipalityTreatment,
    TabnetTable,
    TabnetYear,
    TreatmentFlow,
    TreatmentLayer,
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


def check_treatment_results(
    rows: Sequence[CleanRow],
    layers: Mapping[str, TreatmentLayer],
    tables: Mapping[TabnetYear, Mapping[str, UfShare]],
    immediate_region_of: Mapping[str, str],
    *,
    flows: Mapping[str, TreatmentFlow],
    flow_counts: Mapping[FlowKey, int],
    centers: Centers,
) -> None:
    """Raise with every problem that blocks the publication.

    The cases by UF are compared with TabNet, year by year, over all cases (counts, %
    within 60 days and % without information) and over the chemo/radio cases (counts and %
    within 60 days, the value). The layers must cover the mesh with shares between 0 and
    100%. The treatment flows must agree with the cases by municipality of treatment and
    with the origins of the layers, and every origin with data needs a typical distance, in
    its band and possible within Brazil. The volume must be the one of the counts, only in
    the regions.
    """
    problems = _tabnet_problems(rows, tables)
    for cancer_type in CANCER_TYPES:
        layer = layers[cancer_type]
        problems += _layer_problems(layer, immediate_region_of.keys(), cancer_type=cancer_type)
        problems += _treatment_flow_problems(
            flows[cancer_type],
            layer,
            flow_counts,
            rows,
            immediate_region_of,
            centers,
            cancer_type=cancer_type,
        )
    if problems:
        raise PainelValidationError("; ".join(problems))


def _tabnet_problems(
    rows: Sequence[CleanRow], tables: Mapping[TabnetYear, Mapping[str, UfShare]]
) -> list[str]:
    """Problems of every year against both official tables, or the lack of one."""
    by_year = _cases_by_uf(rows)
    problems = []
    for table in TABNET_TABLES:
        for year, by_uf in sorted(by_year.items()):
            official = tables.get(TabnetYear(table.directory, year))
            if official is None:
                problems.append(f"{table.label}, {year}: no TabNet table to compare with")
                continue
            if not official:
                problems.append(f"{table.label}, {year}: empty TabNet table")
            problems += [
                f"{table.label}, {problem}"
                for problem in compare_with_tabnet(_uf_shares(by_uf, table), official, year=year)
            ]
    return problems


def _cases_by_uf(rows: Sequence[CleanRow]) -> dict[int, dict[str, CaseCounts]]:
    """The cases that TabNet's query reproduces, by diagnosis year and UF of residence."""
    by_year: dict[int, dict[str, CaseCounts]] = {}
    for row in rows:
        if row.cancer_type == TABNET_CANCER_TYPE:
            by_uf = by_year.setdefault(row.year, {})
            uf = row.municipality[:2]
            by_uf[uf] = by_uf.get(uf, CaseCounts()) + row.counts
    return by_year


def _uf_shares(by_uf: Mapping[str, CaseCounts], table: TabnetTable) -> dict[str, UfShare]:
    """Our counts over the cases that the table selects."""
    if table.modalities:
        return {uf: UfShare(c.chemo_radio_within_60_days, c.chemo_radio) for uf, c in by_uf.items()}
    return {
        uf: UfShare(c.within_60_days, c.cases, c.without_treatment_info) for uf, c in by_uf.items()
    }


def _layer_problems(
    layer: TreatmentLayer, municipality_codes: Set[str], *, cancer_type: str
) -> list[str]:
    problems = []
    if layer.municipalities.keys() != municipality_codes:
        problems.append(f"layer '{cancer_type}' does not cover the mesh's municipalities")
    implausible = sorted(
        code
        for code, entry in layer.municipalities.items()
        for share in (entry.figures.value, entry.figures.without_treatment_info)
        if share is not None and not 0 <= share <= 100
    )
    if implausible:
        problems.append(f"layer '{cancer_type}' has shares outside 0–100%: {implausible[:10]}")
    inconsistent = sorted(
        code for code, entry in layer.municipalities.items() if not _within_margin(entry)
    )
    if inconsistent:
        problems.append(
            f"layer '{cancer_type}' has values outside their margin: {inconsistent[:10]}"
        )
    unbanded = sorted(uf for uf, quality in layer.quality.items() if quality.band is None)
    if unbanded:
        problems.append(
            f"layer '{cancer_type}' has UFs without a quality band: {', '.join(unbanded)}"
        )
    return problems


def _within_margin(entry: MunicipalityTreatment) -> bool:
    """A value sits inside its margin, within 0–100%; without a value there is no margin either."""
    value, low, high = entry.figures.value, entry.figures.ci_low, entry.figures.ci_high
    if value is None or low is None or high is None:
        return value is low is high is None
    return 0 <= low <= value <= high <= 100


def _treatment_flow_problems(
    flow: TreatmentFlow,
    layer: TreatmentLayer,
    flow_counts: Mapping[FlowKey, int],
    rows: Sequence[CleanRow],
    immediate_region_of: Mapping[str, str],
    centers: Centers,
    *,
    cancer_type: str,
) -> list[str]:
    """Problems of one cancer type's flow against the counts it comes from and the 60 dias layer."""
    first, last = years = layer.period.value_years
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
        for code, entry in layer.municipalities.items()
        if not _has_flow(flow.municipalities.get(code), entry.origin, flow.immediate_regions)
    ]
    published = [
        (code, shown.shares, by_municipality[code])
        for code, shown in flow.municipalities.items()
        if shown.shares is not None
    ]
    published += [
        (region, shares, by_region[region]) for region, shares in flow.immediate_regions.items()
    ]
    implausible = [origin for origin, shares, _ in published if not _plausible(shares)]
    too_few = [
        origin
        for origin, shares, counted in published
        if any(counted.get(d.municipality, 0) < MINIMUM_CASES for d in shares.destinations)
    ]
    without_distance = [
        origin
        for origin, shares, _ in published
        if shares.typical_distance_km is None or None in _distances(shares)
    ]
    impossible = [
        origin
        for origin, shares, _ in published
        if any(km is not None and not 0 <= km <= MAXIMUM_DISTANCE_KM for km in _distances(shares))
    ]
    wrong_band = [
        origin
        for origin, shares, _ in published
        if shares.typical_distance_km is not None
        and not band_agrees(shares.distance_band, shares.typical_distance_km)
    ]
    _, regional_distances = cases_by_distance(
        by_municipality, immediate_region_of, centers.municipalities
    )
    wrong_volume = [
        code
        for code, shown in flow.municipalities.items()
        if shown.shares is not None and shown.shares.volume_band is not None
    ]
    wrong_volume += [
        region
        for region, shares in flow.immediate_regions.items()
        if shares.volume_band is not volume_band(regional_distances[region], years)
    ]
    return [
        f"treatment flow '{cancer_type}' has {problem}: {', '.join(sorted(codes)[:10])}"
        for problem, codes in (
            ("destinations outside the mesh", outside),
            ("destinations that do not add up to the cases of the origin", uneven),
            ("origins without a flow", without_flow),
            ("percentages outside 0–100%", implausible),
            (f"destinations with fewer than {MINIMUM_CASES} cases", too_few),
            ("origins or destinations without a distance", without_distance),
            ("distances that are negative or too long", impossible),
            ("bands that are not the ones of the distance", wrong_band),
            ("volumes that do not agree with the counts", wrong_volume),
        )
        if codes
    ]


def _has_flow(
    shown: MunicipalityFlow | None, origin: Origin, regions: Mapping[str, DestinationShares]
) -> bool:
    """Whether a municipality shows the destinations that its origin in the layer calls for."""
    if shown is None or shown.origin is not origin:
        return False
    if origin is Origin.MUNICIPALITY:
        return shown.shares is not None
    return origin is Origin.INSUFFICIENT or shown.immediate_region in regions


def _distances(shares: DestinationShares) -> list[float | None]:
    return [shares.typical_distance_km, *(d.distance_km for d in shares.destinations)]


def _plausible(shares: DestinationShares) -> bool:
    percentages = [destination.percent for destination in shares.destinations]
    if shares.others:
        percentages += shares.others.document().values()
    return all(0 <= percentage <= 100 for percentage in percentages)
