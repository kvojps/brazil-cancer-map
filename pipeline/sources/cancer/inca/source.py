"""Publish the manually transcribed INCA edition as state/capital context."""

import json
from pathlib import Path

from pipeline.paths import SITE_DATA_DIR
from pipeline.shared.contract import (
    MANIFEST,
    publish_together,
    updated_manifest,
    updated_profiles,
)

from .export import INDICATOR, manifest_extract, manifest_periods, profile_entries
from .models import Edition
from .validate import check_edition

INPUT = Path(__file__).resolve().parent / "input-estimates-2026.json"


class IncaSource:
    name = "cancer/inca"
    manifest_key = "inca"

    def __init__(self, *, input_path: Path = INPUT, site_data_dir: Path = SITE_DATA_DIR) -> None:
        self._input_path = input_path
        self._site_data_dir = site_data_dir

    def download(self) -> None:
        """The edition is a versioned manual input, never refreshed automatically."""
        self.validate()

    def clean(self) -> None:
        """The input already contains standardized counts."""
        self.validate()

    def compute(self) -> None:
        """No statistics: these are the INCA counts, without a municipal estimate."""
        self.validate()

    def validate(self) -> None:
        check_edition(self._read())

    def export(self) -> None:
        """Validate again even for `--step export`, and publish every file together."""
        data = self._read()
        check_edition(data)
        files = updated_profiles(self._site_data_dir, INDICATOR, profile_entries(data))
        files[MANIFEST] = updated_manifest(
            self._site_data_dir,
            source=self.manifest_key,
            extract=manifest_extract(data),
            indicators={INDICATOR: manifest_periods(data)},
        )
        publish_together(self._site_data_dir, files)

    def _read(self) -> Edition:
        data: Edition = json.loads(self._input_path.read_text())
        return data
