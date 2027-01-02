"""SIM mortality by residence and underlying cause, directly standardized by age."""

import json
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
from pipeline.shared.download import FtpTransport, Transport

from . import state
from .clean import adjusted_counts, allocate_c55, count_deaths, read_raw_deaths
from .compute import calculate, sum_by_area, unadjusted_figures
from .download import download_deaths
from .export import INDICATOR, SOURCE, map_layers, profile_entries
from .models import SEX_OF, C55Report, CancerMortality, UnadjustedFigures
from .validate import check_atlas, check_c55, check_cancer_types, check_results

OFFICIAL_FIGURES = Path(__file__).resolve().parent / "official-figures.json"


class SimSource:
    name = "cancer/sim"
    manifest_key = "sim"

    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "sim",
        clean_dir: Path = CLEAN_DIR / "cancer" / "sim",
        site_data_dir: Path = SITE_DATA_DIR,
        population_path: Path = CLEAN_DIR / "common" / "popsvs" / "population.parquet",
        reference_path: Path = OFFICIAL_FIGURES,
        transport: Transport | None = None,
    ) -> None:
        self._raw_dir, self._clean_dir, self._site_data_dir = raw_dir, clean_dir, site_data_dir
        self._population_path, self._reference_path = population_path, reference_path
        self._transport = transport or FtpTransport(timeout=120, workers=8)

    def download(self) -> None:
        download_deaths(self._raw_dir, self._transport)

    def clean(self) -> None:
        deaths = count_deaths(read_raw_deaths(self._raw_dir))
        allocations = allocate_c55(deaths.uterine)
        self._clean_dir.mkdir(parents=True, exist_ok=True)
        state.write_allocations(self._clean_dir, allocations)
        state.write_deaths(self._clean_dir, adjusted_counts(deaths.by_cancer_type, allocations))
        state.write_extract(self._clean_dir)

    def compute(self) -> None:
        region_of = self._immediate_region_of()
        results: dict[str, CancerMortality] = {}
        unadjusted: dict[str, UnadjustedFigures] = {}
        for cancer_type, sex in SEX_OF.items():
            totals = sum_by_area(
                state.read_deaths(self._clean_dir, cancer_type),
                state.read_population(self._population_path, region_of.keys(), sex),
                region_of,
            )
            results[cancer_type] = calculate(cancer_type, totals, region_of)
            unadjusted |= unadjusted_figures(cancer_type, totals)
        state.write_results(self._clean_dir, results)
        state.write_unadjusted(self._clean_dir, unadjusted)

    def validate(self) -> None:
        self._checked_results()

    def export(self) -> None:
        """Validate again even for `--step export`, and publish every file together."""
        results = self._checked_results()
        codes = codes_by_uf(read_municipalities(self._site_data_dir))
        files = map_layers(results)
        files |= updated_profiles(self._site_data_dir, INDICATOR, profile_entries(results, codes))
        files[MANIFEST] = updated_manifest(
            self._site_data_dir,
            source=self.manifest_key,
            extract={"name": SOURCE["name"], **asdict(state.read_extract(self._clean_dir))},
            indicators={
                INDICATOR: {cancer: asdict(result.period) for cancer, result in results.items()}
            },
        )
        publish_together(self._site_data_dir, files)

    def _checked_results(self) -> dict[str, CancerMortality]:
        """Read the results, making the checks that block the publication."""
        reference = json.loads(self._reference_path.read_text())
        check_atlas(reference, state.read_unadjusted(self._clean_dir))
        try:
            results = state.read_results(self._clean_dir)
        except KeyError as error:  # A series point without a field, for example.
            raise self._c55_failure(error) from error
        region_of = self._immediate_region_of()
        check_cancer_types(results)
        self._check_c55(results, region_of)
        check_results(results, region_of.keys())
        return results

    def _check_c55(self, results: dict[str, CancerMortality], region_of: dict[str, str]) -> None:
        """Check the C55 redistribution, leaving a report whether it passes or fails."""
        state.write_c55_report(self._clean_dir, C55Report())  # Failed until it passes.
        try:
            summary = check_c55(
                state.read_allocations(self._clean_dir),
                state.read_deaths(self._clean_dir),
                results,
                region_of,
            )
        except (ValueError, KeyError) as error:
            raise self._c55_failure(error) from error
        state.write_c55_report(self._clean_dir, C55Report(summary))

    def _c55_failure(self, error: Exception) -> ValueError:
        """Report the failure, replacing a report that passed, and return the error to raise."""
        state.write_c55_report(self._clean_dir, C55Report(error=str(error)))
        return ValueError(f"C55 validation failed: {error}")

    def _immediate_region_of(self) -> dict[str, str]:
        return immediate_region_of(read_municipalities(self._site_data_dir))
