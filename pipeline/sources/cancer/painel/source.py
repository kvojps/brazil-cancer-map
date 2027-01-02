"""Treatment within 60 days, records without information and the treatment flow."""

import sys
from collections.abc import Mapping, Sequence
from dataclasses import asdict
from pathlib import Path

from pipeline.paths import CLEAN_DIR, RAW_DIR, SITE_DATA_DIR
from pipeline.shared.contract import (
    MANIFEST,
    codes_by_uf,
    immediate_region_of,
    publish_together,
    read_municipalities,
    updated_manifest,
    updated_profiles,
)
from pipeline.shared.territory import write_centers, write_region_centers

from . import state
from .clean import (
    clean_rows,
    count_cases,
    extraction_date,
    raw_files,
    read_raw_tabnet_pages,
    read_records,
)
from .compute import calculate
from .download import download_cases
from .export import (
    INDICATOR,
    SOURCE,
    manifest_periods,
    map_layers,
    profile_entries,
    treatment_flow_files,
)
from .models import TABNET_CANCER_TYPE, Centers, CleanRow, FlowKey, TreatmentFlow, TreatmentLayer
from .validate import check_treatment_results


class PainelSource:
    """% of cases treated within 60 days, and % without treatment information."""

    name = "cancer/painel"
    manifest_key = "painel"

    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "painel",
        clean_dir: Path = CLEAN_DIR / "cancer" / "painel",
        site_data_dir: Path = SITE_DATA_DIR,
    ) -> None:
        self._raw_dir = raw_dir
        self._clean_dir = clean_dir
        self._site_data_dir = site_data_dir

    def download(self) -> None:
        download_cases(self._raw_dir)

    def clean(self) -> None:
        files = raw_files(self._raw_dir)
        counts = count_cases(read_records(files))
        extracted_at = extraction_date(files)
        years = sorted({key.year for key in counts.by_municipality})
        pages = read_raw_tabnet_pages(self._raw_dir, years)
        self._clean_dir.mkdir(parents=True, exist_ok=True)
        state.write_cases(self._clean_dir, clean_rows(counts.by_municipality))
        state.write_months(self._clean_dir, counts.by_month)
        state.write_flow_counts(self._clean_dir, counts.by_destination)
        state.write_extract(self._clean_dir, extracted_at)
        state.write_tabnet_pages(self._clean_dir, pages)
        topology = self._site_data_dir / "municipalities.topojson"
        write_centers(self._clean_dir, topology)
        write_region_centers(self._clean_dir, topology)

    def compute(self) -> None:
        immediate_region_of = self._immediate_region_of()
        result = calculate(
            state.read_cases(self._clean_dir),
            state.read_months(self._clean_dir),
            state.read_flow_counts(self._clean_dir),
            immediate_region_of,
            self._centers(immediate_region_of),
        )
        state.write_result(self._clean_dir, result)

    def validate(self) -> None:
        """Check the calculated files against TabNet and against the counts behind them.

        A monthly drop in the cases of a first treatment only alerts the maintainer, on
        stderr: it does not block the publication (cancer spec, section 14).
        """
        rows = state.read_cases(self._clean_dir)
        for alert in state.read_monthly_alerts(self._clean_dir):
            print(f"{self.name}: alert: {alert}", file=sys.stderr)
        # Before the layers, because a state without these counts lacks the flows
        # too, and only this read says why.
        flow_counts = state.read_flow_counts(self._clean_dir)
        layers = state.read_layers(self._clean_dir)
        self._check(rows, flow_counts, layers, state.read_treatment_flows(self._clean_dir))

    def export(self) -> None:
        """Validate again even for `--step export`, and publish every file together."""
        rows = state.read_cases(self._clean_dir)
        flow_counts = state.read_flow_counts(self._clean_dir)  # First, as in `validate`.
        result = state.read_result(self._clean_dir)
        self._check(rows, flow_counts, result.layers, result.flows)
        codes = codes_by_uf(read_municipalities(self._site_data_dir))
        files = map_layers(result.layers) | treatment_flow_files(result.flows)
        files |= updated_profiles(self._site_data_dir, INDICATOR, profile_entries(result, codes))
        files[MANIFEST] = updated_manifest(
            self._site_data_dir,
            source=self.manifest_key,
            extract={"name": SOURCE["name"], **asdict(state.read_extract(self._clean_dir))},
            indicators=manifest_periods(result),
        )
        publish_together(self._site_data_dir, files)

    def _check(
        self,
        rows: Sequence[CleanRow],
        flow_counts: Mapping[FlowKey, int],
        layers: Mapping[str, TreatmentLayer],
        flows: Mapping[str, TreatmentFlow],
    ) -> None:
        """The checks that block the publication."""
        immediate_region_of = self._immediate_region_of()
        years = {row.year for row in rows if row.cancer_type == TABNET_CANCER_TYPE}
        check_treatment_results(
            rows,
            layers,
            state.read_tabnet_tables(self._clean_dir, years),
            immediate_region_of,
            flows=flows,
            flow_counts=flow_counts,
            centers=self._centers(immediate_region_of),
        )

    def _centers(self, immediate_region_of: Mapping[str, str]) -> Centers:
        """The centers of the state, which must be of the mesh the counts are read with."""
        centers = state.read_displacement_centers(self._clean_dir)
        without = (immediate_region_of.keys() - centers.municipalities.keys()) | (
            set(immediate_region_of.values()) - centers.immediate_regions.keys()
        )
        if without:
            raise ValueError(
                f"places of the mesh without a center in {self._clean_dir}: "
                f"{', '.join(sorted(without)[:10])}; run the clean step again"
            )
        return centers

    def _immediate_region_of(self) -> dict[str, str]:
        return immediate_region_of(read_municipalities(self._site_data_dir))
