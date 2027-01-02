"""Check the archive obtained by hand: Vigitel has no stable address to download from."""

from pathlib import Path


def check_input(path: Path) -> None:
    if not path.is_file():
        raise ValueError(
            "Run ./download-vigitel.sh or set VIGITEL_INPUT_PATH to the harmonized CSV/ZIP"
        )
