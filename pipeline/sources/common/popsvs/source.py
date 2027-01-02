"""Revised MS/SVSA population series, kept as denominators for compute steps."""

from pathlib import Path

from pipeline.paths import CLEAN_DIR, RAW_DIR

from . import state
from .clean import read_cells
from .download import download_archives
from .validate import check_population


class PopsvsSource:
    name = "common/popsvs"

    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "popsvs",
        clean_dir: Path = CLEAN_DIR / "common" / "popsvs",
    ) -> None:
        self._raw_dir = raw_dir
        self._clean_dir = clean_dir

    def download(self) -> None:
        state.write_archive_names(self._raw_dir, download_archives(self._raw_dir))

    def clean(self) -> None:
        self._clean_dir.mkdir(parents=True, exist_ok=True)
        names = state.read_archive_names(self._raw_dir)
        state.write_population(self._clean_dir, read_cells(self._raw_dir, names))

    def compute(self) -> None:
        """No indicator statistics: population is consumed by other compute steps."""

    def validate(self) -> None:
        check_population(state.read_coverage(self._clean_dir))

    def export(self) -> None:
        """No site indicator for population alone; guard direct export runs too."""
        self.validate()
