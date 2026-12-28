"""Read the population cells from the DBF in force of each annual archive."""

import re
import tempfile
import zipfile
from collections.abc import Iterable, Iterator, Mapping
from pathlib import Path
from typing import Any

import dbfread

from .models import MAX_AGE, SEXES, PopulationCell


def read_cells(raw_dir: Path, names: Iterable[str]) -> Iterator[PopulationCell]:
    """Stream the cells of the archives, which together don't fit in memory."""
    with tempfile.TemporaryDirectory() as temporary:
        dbf_path = Path(temporary) / "population.dbf"
        for name in names:
            year = 2000 + int(name[6:8])
            with zipfile.ZipFile(raw_dir / name) as archive:
                dbf_path.write_bytes(archive.read(_current_table(name, year, archive.namelist())))
            for record in dbfread.DBF(str(dbf_path), encoding="latin-1"):
                yield _cell(record, name, year)


def _cell(record: Mapping[str, Any], archive_name: str, archive_year: int) -> PopulationCell:
    row = {key.lower(): value for key, value in record.items()}
    code = str(row["cod_mun"]).strip()
    year, sex, age, population = (int(row[key]) for key in ("ano", "sexo", "idade", "pop"))
    if (
        len(code) != 7
        or not code.isdigit()
        or year != archive_year
        or sex not in SEXES
        or not 0 <= age <= MAX_AGE
        or population < 0
    ):
        raise ValueError(f"{archive_name}: invalid population record")
    return PopulationCell(code[:6], year, sex, age, population)


def _current_table(archive_name: str, year: int, members: list[str]) -> str:
    """Pick the DBF in force: the only one, or POP<yy> beside dated versions (POP<yy>_<yymm>)."""
    tables = [member for member in members if member.lower().endswith(".dbf")]
    if len(tables) == 1:
        return tables[0]
    stem = f"pop{year % 100:02d}"
    current = [table for table in tables if table.lower() == f"{stem}.dbf"]
    previous = [table for table in tables if re.fullmatch(rf"{stem}_\d{{4}}\.dbf", table.lower())]
    if len(current) != 1 or len(current) + len(previous) != len(tables):
        raise ValueError(f"{archive_name}: cannot identify the current DBF among {tables}")
    return current[0]
