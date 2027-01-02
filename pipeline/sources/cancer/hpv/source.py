"""HPV vaccination coverage from the official cohorts and the 2022 Census."""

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

from . import state
from .compute import calculate
from .download import download_inputs
from .export import CANCER_TYPES, INDICATOR, SOURCE, map_layers, profile_entries
from .models import HpvResult
from .validate import check_coverage, check_official_sample

OFFICIAL_FIGURES = Path(__file__).resolve().parent / "official-figures.json"


class HpvSource:
    name = "cancer/hpv"
    manifest_key = "hpv"

    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "hpv",
        clean_dir: Path = CLEAN_DIR / "cancer" / "hpv",
        site_data_dir: Path = SITE_DATA_DIR,
        reference_path: Path = OFFICIAL_FIGURES,
    ) -> None:
        self._raw_dir, self._clean_dir, self._site_data_dir = raw_dir, clean_dir, site_data_dir
        self._reference_path = reference_path

    def download(self) -> None:
        download_inputs(self._raw_dir, self._clean_dir)

    def clean(self) -> None:
        """Official cohorts and Census are standardized during download."""

    def compute(self) -> None:
        result = calculate(
            state.read_official(self._clean_dir),
            state.read_census(self._clean_dir),
            self._immediate_region_of(),
        )
        state.write_result(self._clean_dir, result)

    def validate(self) -> None:
        self._check(state.read_result(self._clean_dir))

    def export(self) -> None:
        """Validate again even for `--step export`, and publish every file together."""
        result = state.read_result(self._clean_dir)
        self._check(result)
        codes = codes_by_uf(read_municipalities(self._site_data_dir))
        files = map_layers(result)
        files |= updated_profiles(self._site_data_dir, INDICATOR, profile_entries(result, codes))
        files[MANIFEST] = updated_manifest(
            self._site_data_dir,
            source=self.manifest_key,
            extract={
                "name": SOURCE["name"],
                "extracted_at": state.read_extraction_date(self._clean_dir),
                "files": [state.OFFICIAL, state.CENSUS],
            },
            indicators={INDICATOR: dict.fromkeys(CANCER_TYPES, asdict(result.period))},
        )
        publish_together(self._site_data_dir, files)

    def _check(self, result: HpvResult) -> None:
        """The checks that block the publication."""
        if not self._reference_path.exists():
            raise ValueError("official HPV coverage references are required before publication")
        reference = json.loads(self._reference_path.read_text())
        check_coverage(result, self._immediate_region_of().keys())
        check_official_sample(result, reference)

    def _immediate_region_of(self) -> dict[str, str]:
        return immediate_region_of(read_municipalities(self._site_data_dir))
