"""Download the annual population archives from DATASUS."""

import re
from pathlib import Path

from pipeline.shared.download import fetch, list_ftp

FTP_ROOT = "ftp://ftp.datasus.gov.br/dissemin/publicos/IBGE/POPSVS/"


def download_archives(raw_dir: Path) -> list[str]:
    """Download every archive up to 2025 and return their names."""
    names = sorted(
        name
        for name in list_ftp(FTP_ROOT)
        if re.fullmatch(r"POPSBR(?:0\d|1\d|2[0-5])\.zip", name, re.IGNORECASE)
    )
    if not names:
        raise ValueError("no POPSVS archives available")
    for name in names:
        fetch(FTP_ROOT + name, raw_dir / name)
    return names
