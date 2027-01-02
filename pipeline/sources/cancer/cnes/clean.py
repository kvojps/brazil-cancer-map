"""Join the active oncology habilitations with each facility's name and municipality."""

import struct
import tempfile
import zipfile
from collections.abc import Iterable, Iterator, Mapping
from pathlib import Path

import datasus_dbc
import dbfread

from .models import HABILITATIONS, CnesValidationError, Facility


def read_records(raw_dir: Path, files: Iterable[str], kind: str) -> Iterator[dict[str, str]]:
    """Stream the records of every downloaded file of one kind, `HB` or `ST`."""
    for name in files:
        if name.startswith(kind):
            yield from _dbc_records(raw_dir / name)


def _dbc_records(path: Path) -> Iterator[dict[str, str]]:
    with tempfile.TemporaryDirectory() as workdir:
        dbf = Path(workdir) / "data.dbf"
        datasus_dbc.decompress(str(path), str(dbf))
        # Some CNES DBCs decompress with a NUL instead of the DBF header terminator.
        with dbf.open("r+b") as file:
            header = file.read(32)
            length = struct.unpack_from("<H", header, 8)[0]
            file.seek(length - 1)
            if file.read(1) == b"\x00":
                file.seek(length - 1)
                file.write(b"\r")
        for row in dbfread.DBF(str(dbf), encoding="latin-1"):
            yield {
                key: str(value).strip() if value is not None else "" for key, value in row.items()
            }


def read_facility_names(path: Path) -> dict[str, str]:
    """Each CNES identifier → the facility's name, from the auxiliary table."""
    with tempfile.TemporaryDirectory() as workdir, zipfile.ZipFile(path) as archive:
        member = next(
            name for name in archive.namelist() if Path(name).name.upper() == "CADGERBR.DBF"
        )
        archive.extract(member, workdir)
        return {
            str(row["CNES"]): str(row["FANTASIA"]).strip()
            for row in dbfread.DBF(str(Path(workdir) / member), encoding="latin-1")
        }


def clean_facilities(
    records: Iterable[Mapping[str, str]],
    names: Mapping[str, str],
    period: str,
) -> list[Facility]:
    """Keep active CACON, UNACON and radiotherapy, once per facility and code."""
    facilities: dict[str, Facility] = {}
    for row in records:
        code = row["SGRUPHAB"]
        if code not in HABILITATIONS:
            continue
        if row["COMPETEN"] != period:
            raise ValueError("CNES competence differs from the selected month")
        if not row["CMPT_INI"] <= period <= row["CMPT_FIM"]:
            continue
        cnes = row["CNES"]
        if not names.get(cnes):
            raise ValueError(f"CNES {cnes} has no facility name")
        facility = facilities.setdefault(cnes, Facility(cnes, row["CODUFMUN"], names[cnes], []))
        if facility.municipality != row["CODUFMUN"]:
            raise ValueError(f"CNES {cnes} has conflicting municipalities")
        if code not in facility.habilitations:
            facility.habilitations.append(code)
    for facility in facilities.values():
        facility.habilitations.sort()
    return sorted(facilities.values(), key=lambda facility: facility.cnes)


def check_establishments(
    records: Iterable[Mapping[str, str]], facilities: Iterable[Facility], period: str
) -> None:
    """Every habilitated facility is in the establishments file, in the same place and month."""
    wanted = {facility.cnes: facility for facility in facilities}
    found = set()
    for row in records:
        if row["CNES"] in wanted:
            facility = wanted[row["CNES"]]
            if row["COMPETEN"] != period or row["CODUFMUN"] != facility.municipality:
                raise CnesValidationError(f"inconsistent ST record for {row['CNES']}")
            found.add(row["CNES"])
    if found != wanted.keys():
        raise CnesValidationError("habilitated facilities missing from ST")
