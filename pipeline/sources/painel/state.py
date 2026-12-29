"""The Painel files in `data/clean/`.

They keep every count, small ones included, so the flow can be recalculated; the
data contract only carries percentages (spec, section 15).
"""

import json
import shutil
from collections.abc import Iterable, Mapping
from dataclasses import asdict
from operator import attrgetter
from pathlib import Path
from typing import Any

import duckdb

from pipeline.shared.statistics.cascade import Origin
from pipeline.shared.territory import CENTERS, REGION_CENTERS, read_centers, read_region_centers

from .displacement import Centers
from .download import parse_tabnet
from .models import (
    CANCER_TYPES,
    TABNET_TABLES,
    CleanRow,
    Destination,
    DestinationShares,
    DistanceBand,
    Extract,
    FirstTreatment,
    FlowKey,
    FlowPeriod,
    MonthKey,
    MunicipalityFlow,
    MunicipalityProfile,
    MunicipalityTreatment,
    OtherDestinations,
    PainelResult,
    Period,
    Reference,
    SeriesPoint,
    TabnetYear,
    TreatmentFigures,
    TreatmentFlow,
    TreatmentLayer,
    TreatmentProfiles,
    UfQuality,
    UfShare,
    VolumeBand,
)

CASES = "cases.parquet"
MONTHS = "months.parquet"
FLOWS = "treatment_flows.parquet"
EXTRACT = "extract.json"
MONTHLY_ALERTS = "monthly_alerts.json"
TABNET = "tabnet"
LAYERS = "layers"

CASE_COLUMNS = (
    "year",
    "municipality",
    "cancer_type",
    "provisional",
    "cases",
    "within_60_days",
    "without_treatment_info",
    "chemo_radio",
    "chemo_radio_within_60_days",
)
"""The columns of `cases.parquet`, which are the fields of `CleanRow`."""


def write_cases(clean_dir: Path, rows: Iterable[CleanRow]) -> None:
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE cases (year INTEGER, municipality VARCHAR, cancer_type VARCHAR,"
            " provisional BOOLEAN, cases INTEGER, within_60_days INTEGER, "
            "without_treatment_info INTEGER,"
            " chemo_radio INTEGER, chemo_radio_within_60_days INTEGER)"
        )
        db.executemany(
            "INSERT INTO cases VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            list(map(attrgetter(*CASE_COLUMNS), rows)),
        )
        db.execute(f"COPY cases TO '{clean_dir / CASES}' (FORMAT parquet)")


def read_cases(clean_dir: Path) -> list[CleanRow]:
    with duckdb.connect() as db:
        rows = db.execute(
            f"SELECT {', '.join(CASE_COLUMNS)} FROM read_parquet(?)", [str(clean_dir / CASES)]
        ).fetchall()
    return [CleanRow(*row) for row in rows]


def write_months(clean_dir: Path, months: Mapping[MonthKey, int]) -> None:
    with duckdb.connect() as db:
        db.execute("CREATE TABLE months (month VARCHAR, first_treatment VARCHAR, cases INTEGER)")
        db.executemany(
            "INSERT INTO months VALUES (?, ?, ?)",
            [(month, treatment.value, n) for (month, treatment), n in sorted(months.items())],
        )
        db.execute(f"COPY months TO '{clean_dir / MONTHS}' (FORMAT parquet)")


def read_months(clean_dir: Path) -> dict[MonthKey, int]:
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT month, first_treatment, cases FROM read_parquet(?)", [str(clean_dir / MONTHS)]
        ).fetchall()
    return {MonthKey(month, FirstTreatment(treatment)): n for month, treatment, n in rows}


def write_flow_counts(clean_dir: Path, flows: Mapping[FlowKey, int]) -> None:
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE flows (year INTEGER, residence VARCHAR, destination VARCHAR,"
            " cancer_type VARCHAR, cases INTEGER)"
        )
        # One list per column: these rows are too many to bind one by one.
        columns = [
            list(column)
            for column in zip(*((*key, n) for key, n in sorted(flows.items())), strict=True)
        ]
        if columns:
            db.execute(
                "INSERT INTO flows SELECT unnest(?), unnest(?), unnest(?), unnest(?), unnest(?)",
                columns,
            )
        db.execute(f"COPY flows TO '{clean_dir / FLOWS}' (FORMAT parquet)")


def read_flow_counts(clean_dir: Path) -> dict[FlowKey, int]:
    path = clean_dir / FLOWS
    if not path.exists():
        raise FileNotFoundError(
            f"no {FLOWS} in {clean_dir}: this state predates the treatment flow; run the "
            "clean step again"
        )
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT year, residence, destination, cancer_type, cases FROM read_parquet(?)",
            [str(path)],
        ).fetchall()
    return {
        FlowKey(year, residence, destination, cancer_type): n
        for year, residence, destination, cancer_type, n in rows
    }


def read_displacement_centers(clean_dir: Path) -> Centers:
    """The centers that `clean` took from the mesh, kept so that the distances can be
    calculated again without the mesh or mapshaper."""
    missing = [name for name in (CENTERS, REGION_CENTERS) if not (clean_dir / name).exists()]
    if missing:
        raise FileNotFoundError(
            f"no {' and '.join(missing)} in {clean_dir}: this state predates the displacement; "
            "run the clean step again"
        )
    return Centers(read_centers(clean_dir), read_region_centers(clean_dir))


def write_extract(clean_dir: Path, extracted_at: str) -> None:
    _write_json(clean_dir / EXTRACT, asdict(Extract(extracted_at)))


def read_extract(clean_dir: Path) -> Extract:
    return Extract(**_read_json(clean_dir / EXTRACT))


def write_tabnet_pages(clean_dir: Path, pages: Mapping[TabnetYear, bytes]) -> None:
    """Replace the official pages, exactly as TabNet answered them."""
    if (clean_dir / TABNET).exists():
        shutil.rmtree(clean_dir / TABNET)
    for table_year, page in pages.items():
        destination = clean_dir / table_year.path
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(page)


def read_tabnet_tables(
    clean_dir: Path, years: Iterable[int]
) -> dict[TabnetYear, dict[str, UfShare]]:
    """The official tables of these years, by UF. A missing page is left out."""
    wanted = [TabnetYear(table.directory, year) for year in years for table in TABNET_TABLES]
    return {
        table_year: parse_tabnet((clean_dir / table_year.path).read_text("latin-1"))
        for table_year in sorted(wanted)
        if (clean_dir / table_year.path).exists()
    }


def write_result(clean_dir: Path, result: PainelResult) -> None:
    _write_json(clean_dir / MONTHLY_ALERTS, result.monthly_alerts)
    (clean_dir / LAYERS).mkdir(parents=True, exist_ok=True)
    for cancer_type, layer in result.layers.items():
        _write_json(_layer_path(clean_dir, cancer_type), layer.document())
        _write_json(_profiles_path(clean_dir, cancer_type), result.profiles[cancer_type].document())
        _write_json(_flow_path(clean_dir, cancer_type), result.flows[cancer_type].document())


def read_result(clean_dir: Path) -> PainelResult:
    return PainelResult(
        layers=read_layers(clean_dir),
        profiles=read_profiles(clean_dir),
        flows=read_treatment_flows(clean_dir),
        monthly_alerts=read_monthly_alerts(clean_dir),
    )


def read_monthly_alerts(clean_dir: Path) -> list[str]:
    alerts: list[str] = _read_json(clean_dir / MONTHLY_ALERTS)
    return alerts


def read_layers(clean_dir: Path) -> dict[str, TreatmentLayer]:
    return {kind: _layer(_read_json(_layer_path(clean_dir, kind))) for kind in CANCER_TYPES}


def read_profiles(clean_dir: Path) -> dict[str, TreatmentProfiles]:
    return {kind: _profiles(_read_json(_profiles_path(clean_dir, kind))) for kind in CANCER_TYPES}


def read_treatment_flows(clean_dir: Path) -> dict[str, TreatmentFlow]:
    return {kind: _flow(_read_json(_flow_path(clean_dir, kind))) for kind in CANCER_TYPES}


def _layer_path(clean_dir: Path, cancer_type: str) -> Path:
    return clean_dir / LAYERS / f"{cancer_type}.json"


def _profiles_path(clean_dir: Path, cancer_type: str) -> Path:
    return clean_dir / LAYERS / f"{cancer_type}-profiles.json"


def _flow_path(clean_dir: Path, cancer_type: str) -> Path:
    return clean_dir / LAYERS / f"{cancer_type}-treatment-flow.json"


def _layer(document: Mapping[str, Any]) -> TreatmentLayer:
    period, reference = document["period"], document["reference"]
    return TreatmentLayer(
        period=Period(
            **{
                **period,
                "trend": tuple(period["trend"]),
                "value_years": tuple(period["value_years"]),
                "quality_years": tuple(period["quality_years"]),
            }
        ),
        quality={uf: UfQuality(**quality) for uf, quality in document["quality"].items()},
        municipalities={
            code: _municipality(shown) for code, shown in document["municipalities"].items()
        },
        reference=Reference(**reference) if reference else None,
    )


def _municipality(shown: Mapping[str, Any]) -> MunicipalityTreatment:
    return MunicipalityTreatment(
        origin=Origin(shown["origin"]),
        figures=TreatmentFigures(
            status=shown["status"],
            status_note=shown["status_note"],
            trend=shown["trend"],
            value=shown["value"],
            ci_low=shown["ci_low"],
            ci_high=shown["ci_high"],
            without_treatment_info=shown["without_treatment_info"],
        ),
        quality_band=shown["quality_band"],
    )


def _profiles(document: Mapping[str, Any]) -> TreatmentProfiles:
    return TreatmentProfiles(
        municipalities={
            code: MunicipalityProfile(_municipality(shown), shown["series_id"])
            for code, shown in document["municipalities"].items()
        },
        series={
            series_id: [SeriesPoint(**point) for point in points]
            for series_id, points in document["series"].items()
        },
        uf_trends=document["uf_trends"],
    )


def _flow(document: Mapping[str, Any]) -> TreatmentFlow:
    period = document["period"]
    return TreatmentFlow(
        period=FlowPeriod(tuple(period["value_years"]), period["value_cases"]),
        municipalities={
            code: MunicipalityFlow(
                origin=Origin(shown["origin"]),
                shares=_shares(shown) if "destinations" in shown else None,
                immediate_region=shown.get("immediate_region"),
            )
            for code, shown in document["municipalities"].items()
        },
        immediate_regions={
            region: _shares(shown) for region, shown in document["immediate_regions"].items()
        },
    )


def _shares(document: Mapping[str, Any]) -> DestinationShares:
    others = document["others"]
    band = document.get("distance_band")
    volume = document.get("volume_band")
    return DestinationShares(
        destinations=[Destination(**destination) for destination in document["destinations"]],
        others=OtherDestinations(**others) if others else None,
        typical_distance_km=document.get("typical_distance_km"),
        distance_band=DistanceBand(band) if band else None,
        volume_band=VolumeBand(volume) if volume else None,
    )


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text())


def _write_json(path: Path, content: object) -> None:
    path.write_text(json.dumps(content))
