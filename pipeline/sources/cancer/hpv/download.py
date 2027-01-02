"""Download the official cohorts and the fixed Census, without patient extracts."""

from datetime import UTC, datetime
from pathlib import Path

from pipeline.shared.download import with_retries

from .historical_inputs import download_census
from .state import OFFICIAL
from .vaccination_data import download_official_cohorts


def download_inputs(raw_dir: Path, clean_dir: Path) -> None:
    download_census(raw_dir, clean_dir)
    download_official(clean_dir)


def download_official(clean_dir: Path) -> None:
    """Refresh the qualified national cohorts published by the Ministry, up to this year."""
    with_retries(
        lambda: download_official_cohorts(
            clean_dir / OFFICIAL, tuple(range(2020, datetime.now(UTC).year + 1))
        ),
        "download official HPV cohorts",
    )
