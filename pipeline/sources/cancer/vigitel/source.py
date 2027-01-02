"""Vigitel smoking prevalence in the state capitals, from the harmonized interviews."""

import json
import os
from dataclasses import asdict
from pathlib import Path

from pipeline.paths import CLEAN_DIR, RAW_DIR, SITE_DATA_DIR
from pipeline.shared.contract import (
    MANIFEST,
    publish_together,
    updated_manifest,
    updated_profiles,
)

from . import state
from .clean import read_interviews
from .compute import calculate, national_prevalence
from .download import check_input
from .export import INDICATOR, manifest_periods, profile_entries
from .models import CapitalSmoking
from .validate import check_capitals, check_report

OFFICIAL_FIGURES = Path(__file__).resolve().parent / "official-figures.json"


class VigitelSource:
    name = "cancer/vigitel"
    manifest_key = "vigitel"

    def __init__(
        self,
        *,
        input_path: Path | None = None,
        clean_dir: Path = CLEAN_DIR / "cancer" / "vigitel",
        site_data_dir: Path = SITE_DATA_DIR,
        reference_path: Path = OFFICIAL_FIGURES,
    ) -> None:
        self._input_path = input_path or Path(
            os.environ.get("VIGITEL_INPUT_PATH", RAW_DIR / "vigitel" / "microdata.zip")
        )
        self._clean_dir, self._site_data_dir = clean_dir, site_data_dir
        self._reference_path = reference_path

    def download(self) -> None:
        """Use the manually downloaded archive; its changing name is configurable."""
        check_input(self._input_path)

    def clean(self) -> None:
        state.write_interviews(self._clean_dir, read_interviews(self._input_path))
        state.write_extract(self._clean_dir, self._input_path)

    def compute(self) -> None:
        sums = state.read_sums(self._clean_dir)
        results = calculate(sums.capitals, state.read_extract(self._clean_dir))
        state.write_national(self._clean_dir, national_prevalence(sums.national))
        state.write_results(self._clean_dir, results)

    def validate(self) -> None:
        self._check(state.read_results(self._clean_dir))

    def export(self) -> None:
        """Validate again even for `--step export`, and publish every file together."""
        results = state.read_results(self._clean_dir)
        self._check(results)
        files = updated_profiles(self._site_data_dir, INDICATOR, profile_entries(results))
        files[MANIFEST] = updated_manifest(
            self._site_data_dir,
            source=self.manifest_key,
            extract=asdict(state.read_extract(self._clean_dir)),
            indicators=manifest_periods(results),
        )
        publish_together(self._site_data_dir, files)

    def _check(self, results: dict[str, CapitalSmoking]) -> None:
        """The checks that block the publication."""
        reference = json.loads(self._reference_path.read_text())
        check_report(reference, state.read_national(self._clean_dir))
        check_capitals(results)
