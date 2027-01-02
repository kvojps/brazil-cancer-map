"""SISCAN screening examinations by municipality of residence."""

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
from .clean import reduce_exams, year_of
from .compute import calculate
from .download import download_exams, inspect, is_unchanged
from .export import manifest_extract, map_layers, profile_entries
from .models import SCREENINGS, YEARS, MapLayer, ProfileData
from .validate import check_municipalities, check_ratios


class SiscanSource:
    name = "cancer/siscan"
    manifest_key = "siscan"

    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "siscan",
        clean_dir: Path | None = None,
        site_data_dir: Path = SITE_DATA_DIR,
        population_path: Path = CLEAN_DIR / "common" / "popsvs" / "population.parquet",
        transport: Transport | None = None,
        indicator: str = "mammography",
    ) -> None:
        self._screening = SCREENINGS[indicator]
        self.manifest_key = self._screening.source
        self.name = f"cancer/{self.manifest_key}"
        self._raw_dir, self._site_data_dir = raw_dir, site_data_dir
        self._clean_dir = clean_dir or CLEAN_DIR / self.name
        self._population_path = population_path
        self._transport = transport or FtpTransport(timeout=30, workers=8)

    def download(self) -> None:
        """Download and reduce one file at a time, keeping at most one raw CSV on disk."""
        for year in YEARS:
            name = self._screening.file_name(year)
            remote = inspect(name, self._transport)
            if not is_unchanged(state.reduced_extract(self._clean_dir, year), remote):
                self._reduce(download_exams(name, self._raw_dir, self._transport), year)

    def clean(self) -> None:
        """Reduce the CSVs left in the raw folder, normally none after `download`."""
        for path in sorted(self._raw_dir.glob("*.csv")):
            if year := year_of(path, self._screening):
                self._reduce(path, year)

    def compute(self) -> None:
        region_of = immediate_region_of(read_municipalities(self._site_data_dir))
        results = calculate(
            state.read_exams(self._clean_dir),
            state.read_population(self._population_path, region_of.keys(), self._screening),
            region_of,
            self._screening.interval,
        )
        state.write_layer(self._clean_dir, results.layer)
        state.write_profiles(self._clean_dir, results.profiles)

    def validate(self) -> None:
        self._check(state.read_layer(self._clean_dir), state.read_profiles(self._clean_dir))

    def export(self) -> None:
        """Validate again for standalone export; preserve other sources in shared profiles."""
        layer = state.read_layer(self._clean_dir)
        profiles = state.read_profiles(self._clean_dir)
        self._check(layer, profiles)
        screening = self._screening
        codes = codes_by_uf(read_municipalities(self._site_data_dir))
        files = map_layers(screening, layer)
        files |= updated_profiles(
            self._site_data_dir,
            screening.indicator,
            profile_entries(screening, layer, profiles, codes),
        )
        files[MANIFEST] = updated_manifest(
            self._site_data_dir,
            source=self.manifest_key,
            extract=manifest_extract([state.read_extract(self._clean_dir, y) for y in YEARS]),
            indicators={
                screening.indicator: dict.fromkeys(screening.cancer_types, asdict(layer.period))
            },
        )
        publish_together(self._site_data_dir, files)

    def _reduce(self, path: Path, year: int) -> None:
        """Replace the raw CSV by its counts; never retain the full collection."""
        destination = state.exams_path(self._clean_dir, year)
        destination.parent.mkdir(parents=True, exist_ok=True)
        reduce_exams(path, year, self._screening, destination)
        state.write_extract(self._clean_dir, year, path)
        path.unlink()

    def _check(self, layer: MapLayer, profiles: ProfileData) -> None:
        """The checks that block the publication."""
        municipalities = immediate_region_of(read_municipalities(self._site_data_dir))
        check_municipalities(layer, municipalities.keys())
        check_ratios(layer, profiles)
