"""Current CNES oncology habilitations and nearby services for municipality profiles."""

from collections.abc import Mapping, Sequence
from dataclasses import asdict
from pathlib import Path

from pipeline.paths import CLEAN_DIR, RAW_DIR, SITE_DATA_DIR
from pipeline.shared.contract import (
    MANIFEST,
    Municipality,
    profile_name,
    publish_together,
    read_municipalities,
    read_profile,
    updated_manifest,
)
from pipeline.shared.territory import read_centers, write_centers

from . import state
from .clean import check_establishments, clean_facilities, read_facility_names, read_records
from .compute import nearby_facilities, nearest_services
from .download import NAMES_FILE, download_facilities
from .export import (
    ENTRY,
    NEAREST_SERVICES,
    SOURCE,
    nearest_services_document,
    profile_entries,
)
from .models import Facility, NearbyFacility, NearestService
from .validate import check_facilities, check_nearby, check_nearest


class CnesSource:
    name = "cancer/cnes"
    manifest_key = "cnes"

    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "cnes",
        clean_dir: Path = CLEAN_DIR / "cancer" / "cnes",
        site_data_dir: Path = SITE_DATA_DIR,
    ) -> None:
        self._raw_dir = raw_dir
        self._clean_dir = clean_dir
        self._site_data_dir = site_data_dir

    def download(self) -> None:
        extract = download_facilities(self._raw_dir)
        self._raw_dir.mkdir(parents=True, exist_ok=True)
        state.write_extract(self._raw_dir, extract)

    def clean(self) -> None:
        extract = state.read_extract(self._raw_dir)
        files, period = extract.files, extract.period
        names = read_facility_names(self._raw_dir / NAMES_FILE)
        facilities = clean_facilities(read_records(self._raw_dir, files, "HB"), names, period)
        check_establishments(read_records(self._raw_dir, files, "ST"), facilities, period)
        self._clean_dir.mkdir(parents=True, exist_ok=True)
        state.write_facilities(self._clean_dir, facilities)
        state.write_extract(self._clean_dir, extract)

    def compute(self) -> None:
        """Use municipal geometry instead of unreliable establishment coordinates."""
        write_centers(self._clean_dir, self._site_data_dir / "municipalities.topojson")
        centers = read_centers(self._clean_dir)
        facilities = state.read_facilities(self._clean_dir)
        state.write_nearby(self._clean_dir, nearby_facilities(facilities, centers))
        state.write_nearest(self._clean_dir, nearest_services(facilities, centers))

    def validate(self) -> None:
        municipalities = self._municipalities()
        self._checked_services(state.read_facilities(self._clean_dir), municipalities)

    def export(self) -> None:
        """Validate again even for --step export; preserve other sources' profile entries."""
        municipalities = self._municipalities()
        facilities = state.read_facilities(self._clean_dir)
        nearby, nearest = self._checked_services(facilities, municipalities)
        extract = state.read_extract(self._clean_dir)
        files: dict[str, object] = {
            profile_name(uf): {**read_profile(self._site_data_dir, uf), ENTRY: entry}
            for uf, entry in profile_entries(facilities, nearby, municipalities, extract).items()
        }
        files[NEAREST_SERVICES] = nearest_services_document(facilities, nearest, extract)
        files[MANIFEST] = updated_manifest(
            self._site_data_dir,
            source=self.manifest_key,
            extract={"name": SOURCE["name"], **asdict(extract)},
            indicators={ENTRY: {"period": extract.period}},
        )
        publish_together(self._site_data_dir, files)

    def _checked_services(
        self, facilities: Sequence[Facility], municipalities: Mapping[str, Municipality]
    ) -> tuple[dict[str, list[NearbyFacility]], dict[str, NearestService]]:
        """Make the checks that block the publication and return the services of each municipality.

        They are read only after the facilities pass, so that a bad load is reported first.
        """
        check_facilities(facilities, {code: m["uf"] for code, m in municipalities.items()})
        nearby = state.read_nearby(self._clean_dir)
        check_nearby(nearby, facilities, municipalities.keys())
        nearest = state.read_nearest(self._clean_dir)
        check_nearest(nearest, nearby, facilities)
        return nearby, nearest

    def _municipalities(self) -> dict[str, Municipality]:
        return {m["code"]: m for m in read_municipalities(self._site_data_dir)}
