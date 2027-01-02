"""Assemble the map layers, the treatment flows and the UF profiles, without recalculating."""

from collections.abc import Mapping
from dataclasses import asdict
from typing import Any

from .download import FTP_DIR
from .models import (
    WITHOUT_STATUS,
    FlowPeriod,
    PainelResult,
    Period,
    TreatmentFlow,
    TreatmentLayer,
    TreatmentProfiles,
)

SOURCE = {
    "name": "Painel-Oncologia (DATASUS/Ministério da Saúde)",
    "url": FTP_DIR,
    "conditions": (
        "Dados abertos do Ministério da Saúde (DATASUS), com citação da fonte. "
        "Dicionário e nota técnica: ftp://ftp.datasus.gov.br/dissemin/publicos/painel_oncologia/Doc/"
    ),
}
"""Attribution carried by every exported file (common spec, section 2)."""

INDICATOR = "within_60_days"

TREATMENT_FLOW = "treatment_flow"
"""Context, not an Indicator: its documents stay apart from the map layers
(cancer spec, section 15)."""


def map_layers(layers: Mapping[str, TreatmentLayer]) -> dict[str, object]:
    """The files of the map, one for each cancer type."""
    return {
        f"map/{INDICATOR}/{cancer_type}.json": {
            "indicator": INDICATOR,
            "cancer_type": cancer_type,
            "has_status": cancer_type not in WITHOUT_STATUS,
            "source": {**SOURCE, "period": _period_text(layer.period)},
            **layer.document(),
        }
        for cancer_type, layer in layers.items()
    }


def treatment_flow_files(flows: Mapping[str, TreatmentFlow]) -> dict[str, object]:
    """The files of the treatment flow, one for each cancer type."""
    return {
        f"{TREATMENT_FLOW}/{cancer_type}.json": {
            "cancer_type": cancer_type,
            "source": {**SOURCE, "period": _flow_period_text(flow.period)},
            **flow.document(),
        }
        for cancer_type, flow in flows.items()
    }


def manifest_periods(result: PainelResult) -> dict[str, dict[str, Any]]:
    """The published period of each cancer type, for the layers and for the flow."""
    return {
        INDICATOR: {kind: layer.period.document() for kind, layer in result.layers.items()},
        TREATMENT_FLOW: {kind: flow.period.document() for kind, flow in result.flows.items()},
    }


def profile_entries(
    result: PainelResult, codes_by_uf: Mapping[str, list[str]]
) -> dict[str, dict[str, Any]]:
    """The indicator in each UF's profile, by cancer type."""
    return {
        uf: {
            cancer_type: _uf_part(cancer_type, layer, result.profiles[cancer_type], codes)
            for cancer_type, layer in result.layers.items()
        }
        for uf, codes in codes_by_uf.items()
    }


def _uf_part(
    cancer_type: str, layer: TreatmentLayer, profiles: TreatmentProfiles, codes: list[str]
) -> dict[str, Any]:
    """One cancer type with only these municipalities and the series that they show."""
    uf_code = codes[0][:2]
    municipalities = {code: profiles.municipalities[code] for code in codes}
    series_ids = {p.series_id for p in municipalities.values() if p.series_id is not None}
    return {
        "period": layer.period.document(),
        "source": {**SOURCE, "period": _period_text(layer.period)},
        "has_status": cancer_type not in WITHOUT_STATUS,
        "reference": asdict(layer.reference) if layer.reference else None,
        "quality": asdict(layer.quality[uf_code]),
        "uf_trend": profiles.uf_trends[uf_code],
        "municipalities": {code: profile.document() for code, profile in municipalities.items()},
        "series": {
            series_id: [asdict(point) for point in profiles.series[series_id]]
            for series_id in sorted(series_ids)
        },
    }


def _flow_period_text(period: FlowPeriod) -> str:
    first, last = period.value_years
    return (
        f"Anos de diagnóstico {first}–{last}, somados. Casos com primeiro tratamento por "
        "quimioterapia, radioterapia ou ambos, pelo município de residência e pelo "
        "município onde o tratamento começou; cirurgias não entram"
    )


def _period_text(period: Period) -> str:
    first, last = period.first_year, period.last_year
    provisional = ", ".join(str(y) for y in period.provisional)
    trend_first, trend_last = period.trend
    value_first, value_last = period.value_years
    quality_first, quality_last = period.quality_years
    return (
        f"Anos de diagnóstico {first}–{last} ({provisional} provisórios). "
        f"Tendência {trend_first}–{trend_last} e valor de {value_first}–{value_last} medidos nos "
        "casos tratados com quimioterapia ou radioterapia; "
        "margem do valor: intervalo de 95% de Wilson; "
        f"% sem informação de {value_first}–{value_last} sobre todos os casos diagnosticados; "
        f"faixa de qualidade {quality_first}–{quality_last}, por UF, sobre todos os casos "
        "diagnosticados"
    )
