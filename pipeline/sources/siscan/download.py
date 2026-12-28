"""Download the annual files from DATASUS, skipping those already reduced."""

from functools import partial
from pathlib import Path

from pipeline.shared.download import RemoteInfo, Transport, fetch, with_retries

from .models import Extract

FTP_ROOT = "ftp://ftp.datasus.gov.br/dissemin/publicos/SISCAN/SISCAN/"


def inspect(name: str, transport: Transport) -> RemoteInfo:
    return with_retries(partial(transport.head, FTP_ROOT + name), f"inspect {name}")


def is_unchanged(extract: Extract | None, remote: RemoteInfo) -> bool:
    """Whether the server still has the file that the extract came from."""
    return (
        extract is not None
        and remote.size is not None
        and remote.modified is not None
        and extract.size == remote.size
        and extract.modified == remote.modified
    )


def download_exams(name: str, raw_dir: Path, transport: Transport) -> Path:
    path = raw_dir / name
    fetch(FTP_ROOT + name, path, transport=transport)
    return path
