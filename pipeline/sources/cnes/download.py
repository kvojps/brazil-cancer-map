"""Download the habilitations and establishments of every UF, and the facility names."""

import re
from datetime import UTC, datetime
from pathlib import Path

from pipeline.shared.download import fetch, list_ftp

from .models import UF_COUNT_RANGES, CnesValidationError, Extract

FTP_ROOT = "ftp://ftp.datasus.gov.br/dissemin/publicos/CNES/200508_/"

KINDS = ("HB", "ST")
"""The DATASUS files used: habilitations and establishments."""

NAMES_FILE = "TAB_CNES.zip"


def download_facilities(raw_dir: Path) -> Extract:
    """Select the latest common month for every UF; never mix competences."""
    month = _latest_common_month()
    files = [f"{kind}{uf}{month}.dbc" for kind in KINDS for uf in sorted(UF_COUNT_RANGES)]
    for name in files:
        fetch(f"{FTP_ROOT}Dados/{name[:2]}/{name}", raw_dir / name)
    fetch(f"{FTP_ROOT}Auxiliar/{NAMES_FILE}", raw_dir / NAMES_FILE)
    return Extract(
        period="20" + month,
        extracted_at=datetime.now(UTC).isoformat(),
        files=files,
        names_file=NAMES_FILE,
    )


def _latest_common_month() -> str:
    """The latest month, as `YYMM`, that has both files of all the UFs."""
    available: dict[tuple[str, str], set[str]] = {}
    for kind in KINDS:
        for name in list_ftp(f"{FTP_ROOT}Dados/{kind}/"):
            match = re.fullmatch(rf"{kind}([A-Z]{{2}})(\d{{4}})\.dbc", name, re.IGNORECASE)
            if match and match[1].upper() in UF_COUNT_RANGES:
                available.setdefault((kind, match[1].upper()), set()).add(match[2])
    common = set.intersection(
        *(available.get((kind, uf), set()) for kind in KINDS for uf in UF_COUNT_RANGES)
    )
    if not common:
        raise CnesValidationError("no common CNES month for all 27 states")
    return max(common)
