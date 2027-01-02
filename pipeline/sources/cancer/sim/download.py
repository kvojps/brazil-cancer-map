"""Download the national files of consolidated deaths from DATASUS."""

from pathlib import Path

from pipeline.shared.download import Transport, fetch

from .models import YEARS, raw_file_name

FTP_ROOT = "ftp://ftp.datasus.gov.br/dissemin/publicos/SIM/CID10/DORES/"


def download_deaths(raw_dir: Path, transport: Transport) -> None:
    for year in YEARS:
        name = raw_file_name(year)
        fetch(FTP_ROOT + name, raw_dir / name, transport=transport)
