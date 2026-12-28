"""Treatment, quality, territorial origin, series and monthly alert rules in memory."""

import statistics
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, replace
from enum import StrEnum

from pipeline.shared.statistics.cascade import Origin, data_origins
from pipeline.shared.statistics.interval import wilson_interval
from pipeline.shared.statistics.status import classify_status, status_note
from pipeline.shared.statistics.trend import quasi_poisson_trend, trend_window

from .models import (
    CANCER_TYPES,
    WITHOUT_STATUS,
    CaseCounts,
    CleanRow,
    FirstTreatment,
    FlowKey,
    MonthKey,
    MunicipalityProfile,
    MunicipalityTreatment,
    MunicipalityYear,
    PainelResult,
    Period,
    Reference,
    SeriesPoint,
    TreatmentFigures,
    TreatmentLayer,
    TreatmentProfiles,
    UfQuality,
)
from .treatment_flow import treatment_flow

MEASURED_CASES = "chemo_radio"
"""The cases the trend and the value are measured on, stated in the layer's period."""

LEGAL_GUARANTEE = Reference(100, "o que a lei garante")


def within_60_days_layer(
    counts: Mapping[MunicipalityYear, CaseCounts],
    *,
    immediate_region_of: Mapping[str, str],
    provisional: set[int],
    cancer_type: str = "all",
) -> TreatmentLayer:
    """The map layer of one cancer type: each municipality's trend and recent shares.

    The trend and the value are measured on the chemo/radio cases only, a series
    the Painel's 2018 and 2024 breaks leave untouched. The value pools the 3 latest
    consolidated years and carries a 95% interval; the % without treatment
    information is over all the cases of the same years (spec, sections 6.3, 7 and 9).

    A municipality below the minimum of chemo/radio cases shows its immediate
    region's trend and shares, or none at all (spec, section 8).

    Every municipality also carries its UF's quality band, from the % of all the
    cases without treatment information over the last 5 consolidated years
    (spec, section 6.3); `quality` gives each UF's band and share.

    `counts` is keyed by (diagnosis year, municipality). `immediate_region_of` maps every
    municipality of the mesh to its immediate region: all of them are in the
    layer, and codes outside it (unknown residence) are ignored.
    """
    years = sorted({year for year, _ in counts})
    period = _period(years, provisional)
    grouped = _group_series(counts, immediate_region_of)
    quality = uf_quality(counts, {code[:2] for code in immediate_region_of}, period.quality_years)
    has_status = cancer_type not in WITHOUT_STATUS

    regional: dict[str, TreatmentFigures] = {}
    municipalities = {}
    for code, origin in _origins(grouped, immediate_region_of, period.trend).items():
        if origin is Origin.MUNICIPALITY:
            figures = _figures(grouped.by_municipality[code], years, period)
        elif origin is Origin.IMMEDIATE_REGION:
            region = immediate_region_of[code]
            if region not in regional:
                regional[region] = _figures(grouped.by_immediate_region[region], years, period)
            figures = regional[region]
        else:
            # Neither a class nor shares that would reveal its few cases.
            figures = TreatmentFigures()
        municipalities[code] = MunicipalityTreatment(
            origin=origin,
            figures=figures if has_status else replace(figures, status=None, status_note=None),
            quality_band=quality[code[:2]].band,
        )
    return TreatmentLayer(period, quality, municipalities, LEGAL_GUARANTEE if has_status else None)


def _period(years: Sequence[int], provisional: set[int]) -> Period:
    """The years that each part of a layer uses, from the sorted years with any case."""
    window = trend_window(years, provisional)
    if window is None:
        raise ValueError("no consolidated diagnosis year to publish")
    _, latest = window
    consolidated = [year for year in years if year not in provisional]
    return Period(
        first_year=years[0],
        last_year=years[-1],
        provisional=sorted(provisional & set(years)),
        latest=latest,
        trend=window,
        trend_cases=MEASURED_CASES,
        value_cases=MEASURED_CASES,
        value_years=(consolidated[-VALUE_YEARS:][0], latest),
        quality_years=(consolidated[-QUALITY_YEARS:][0], latest),
    )


type YearlyCounts = dict[int, CaseCounts]


@dataclass(frozen=True, slots=True)
class GroupedSeries:
    """The yearly counts of every place, by its code."""

    by_municipality: dict[str, YearlyCounts]
    by_immediate_region: dict[str, YearlyCounts]
    by_uf: dict[str, YearlyCounts]


def _group_series(
    counts: Mapping[MunicipalityYear, CaseCounts], immediate_region_of: Mapping[str, str]
) -> GroupedSeries:
    """Group known residences by municipality, immediate region and UF for both layers."""
    by_municipality: dict[str, YearlyCounts] = {code: {} for code in immediate_region_of}
    by_immediate_region: dict[str, YearlyCounts] = {
        region: {} for region in immediate_region_of.values()
    }
    for (year, code), entry in counts.items():
        if code in by_municipality:
            by_municipality[code][year] = entry
            regional = by_immediate_region[immediate_region_of[code]]
            regional[year] = regional.get(year, CaseCounts()) + entry

    by_uf: dict[str, YearlyCounts] = {code[:2]: {} for code in immediate_region_of}
    for code, series in by_municipality.items():
        for year, entry in series.items():
            uf_series = by_uf[code[:2]]
            uf_series[year] = uf_series.get(year, CaseCounts()) + entry
    return GroupedSeries(by_municipality, by_immediate_region, by_uf)


def _origins(
    grouped: GroupedSeries, immediate_region_of: Mapping[str, str], window: tuple[int, int]
) -> dict[str, Origin]:
    """Whose data each municipality shows, from the chemo/radio cases of the trend's years."""
    first, last = window
    volumes = {
        code: sum(entry.chemo_radio for year, entry in series.items() if first <= year <= last)
        for code, series in grouped.by_municipality.items()
    }
    return data_origins(volumes, immediate_region_of, years=last - first + 1)


def within_60_days_profiles(
    counts: Mapping[MunicipalityYear, CaseCounts],
    layer: TreatmentLayer,
    immediate_region_of: Mapping[str, str],
) -> TreatmentProfiles:
    """Displayed series with the map's origin; UF trends are context only.

    Share regional series and suppress insufficient municipalities' series.
    """
    years = sorted({year for year, _ in counts})
    grouped = _group_series(counts, immediate_region_of)
    municipalities = {}
    displayed: dict[str, list[SeriesPoint]] = {}
    for code, shown in layer.municipalities.items():
        series_id = None
        series: YearlyCounts = {}
        if shown.origin is Origin.MUNICIPALITY:
            series_id = f"municipality:{code}"
            series = grouped.by_municipality[code]
        elif shown.origin is Origin.IMMEDIATE_REGION:
            region = immediate_region_of[code]
            series_id = f"immediate_region:{region}"
            series = grouped.by_immediate_region[region]
        municipalities[code] = MunicipalityProfile(shown, series_id)
        if series_id is not None and series_id not in displayed:
            displayed[series_id] = _series_points(series, years, layer.period)
    return TreatmentProfiles(
        municipalities=municipalities,
        series=displayed,
        uf_trends={
            uf: _figures(series, years, layer.period).trend for uf, series in grouped.by_uf.items()
        },
    )


def _series_points(
    series: Mapping[int, CaseCounts], years: Sequence[int], period: Period
) -> list[SeriesPoint]:
    points = []
    for year in years:
        cases = series.get(year, CaseCounts())
        points.append(
            SeriesPoint(
                year=year,
                provisional=year in period.provisional,
                value=_percent(cases.chemo_radio_within_60_days, cases.chemo_radio),
                without_treatment_info=_percent(cases.without_treatment_info, cases.cases),
            )
        )
    return points


VALUE_YEARS = 3
"""The value pools the last 3 consolidated years, steadier than any of them alone
(spec, section 9)."""

QUALITY_YEARS = 5
"""The quality band looks at the last 5 consolidated years (spec, section 6.3)."""


class QualityBand(StrEnum):
    """Quality of the treatment records of a UF × cancer type (spec, section 6.3)."""

    A = "A"
    B = "B"
    C = "C"


def quality_band(without_treatment_info: int, cases: int) -> QualityBand | None:
    """A, B or C from the share of cases without treatment information (spec, section 6.3):
    A up to 15%, B above 15% and below 35%, C from 35%. Compared exactly, not rounded."""
    if not cases:
        return None
    if 100 * without_treatment_info <= 15 * cases:
        return QualityBand.A
    if 100 * without_treatment_info < 35 * cases:
        return QualityBand.B
    return QualityBand.C


def uf_quality(
    counts: Mapping[MunicipalityYear, CaseCounts], ufs: Iterable[str], window: tuple[int, int]
) -> dict[str, UfQuality]:
    """Each UF's quality band and % without treatment information, pooling all the cases
    diagnosed in the window, by UF of residence. Cases with an unknown municipality of
    residence still count for their UF, as in TabNet."""
    first, last = window
    pooled = {uf: CaseCounts() for uf in sorted(ufs)}
    for (year, code), entry in counts.items():
        uf = code[:2]
        if uf in pooled and first <= year <= last:
            pooled[uf] += entry
    return {
        uf: UfQuality(
            band=quality_band(total.without_treatment_info, total.cases),
            without_treatment_info=_percent(total.without_treatment_info, total.cases),
        )
        for uf, total in pooled.items()
    }


def _figures(
    series: Mapping[int, CaseCounts], years: Sequence[int], period: Period
) -> TreatmentFigures:
    """The trend class of a municipality's or a region's series, and its shares
    pooled over the value's years."""
    trend = quasi_poisson_trend(
        years,
        [series[y].chemo_radio_within_60_days if y in series else 0 for y in years],
        [series[y].chemo_radio if y in series else 0 for y in years],
        provisional=period.provisional,
        higher_is_better=True,
    )
    first, last = period.value_years
    pooled = sum((entry for year, entry in series.items() if first <= year <= last), CaseCounts())
    raw_value = (
        100 * pooled.chemo_radio_within_60_days / pooled.chemo_radio if pooled.chemo_radio else None
    )
    margin = wilson_interval(pooled.chemo_radio_within_60_days, pooled.chemo_radio)
    return TreatmentFigures(
        status=classify_status(raw_value, reference=100),
        status_note=status_note(raw_value, maximum=100),
        trend=trend.trend_class.value if trend else None,
        value=_percent(pooled.chemo_radio_within_60_days, pooled.chemo_radio),
        ci_low=round(margin[0], 1) if margin else None,
        ci_high=round(margin[1], 1) if margin else None,
        without_treatment_info=_percent(pooled.without_treatment_info, pooled.cases),
    )


def _percent(count: int, cases: int) -> float | None:
    """A count as a share of the cases, in percent with one decimal."""
    return round(100 * count / cases, 1) if cases else None


DROP_SHARE = 0.75
"""A month below this share of the median of the 12 months before it has dropped to a new level."""

WATCH_MONTHS = 12


def monthly_drops(months: Mapping[MonthKey, int], *, provisional: set[int]) -> list[str]:
    """Alerts for the months whose cases of a first treatment fell far below the median of the
    12 months before, as the surgeries did from April 2024 (spec, section 14). Months of the
    provisional years are still filling in and are not watched."""
    if not months:
        return []
    observed = sorted({month for month, _ in months})
    first_year, first_month = map(int, observed[0].split("-"))
    last_year, last_month = map(int, observed[-1].split("-"))
    calendar = [
        f"{index // 12:04d}-{index % 12 + 1:02d}"
        for index in range(first_year * 12 + first_month - 1, last_year * 12 + last_month)
    ]
    alerts = []
    for treatment in FirstTreatment:
        series = [months.get(MonthKey(month, treatment), 0) for month in calendar]
        for i in range(WATCH_MONTHS, len(calendar)):
            month, cases = calendar[i], series[i]
            if int(month[:4]) in provisional:
                continue
            reference = statistics.median(series[i - WATCH_MONTHS : i])
            if cases < DROP_SHARE * reference:
                alerts.append(
                    f"{treatment.value}, {month}: {cases} cases, {cases / reference:.0%} "
                    "of the median "
                    f"of the {WATCH_MONTHS} months before ({reference:.0f})"
                )
    return alerts


def calculate(
    rows: Sequence[CleanRow],
    monthly_counts: Mapping[MonthKey, int],
    flow_counts: Mapping[FlowKey, int],
    immediate_region_of: Mapping[str, str],
) -> PainelResult:
    """Calculate from loaded inputs without reading or writing files.

    Profiles and treatment flows take the origin already decided by each map layer.
    """
    provisional = {row.year for row in rows if row.provisional}
    alerts = monthly_drops(monthly_counts, provisional=provisional)
    layers = {}
    profiles = {}
    flows = {}
    for cancer_type in CANCER_TYPES:
        counts = {
            MunicipalityYear(row.year, row.municipality): row.counts
            for row in rows
            if row.cancer_type == cancer_type
        }
        layer = within_60_days_layer(
            counts,
            immediate_region_of=immediate_region_of,
            provisional=provisional,
            cancer_type=cancer_type,
        )
        layers[cancer_type] = layer
        profiles[cancer_type] = within_60_days_profiles(counts, layer, immediate_region_of)
        flows[cancer_type] = treatment_flow(
            flow_counts, layer, immediate_region_of, cancer_type=cancer_type
        )
    return PainelResult(layers, profiles, flows, alerts)
