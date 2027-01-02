"""Count the cases of the DATASUS files and pick the official tables that check them."""

import re
import tempfile
from collections.abc import Iterable, Iterator, Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path

import datasus_dbc
import dbfread

from .download import FILE_NAME, FIRST_YEAR, parse_tabnet
from .models import (
    CANCER_TYPES,
    TABNET_TABLES,
    TREATMENT_ALL_CANCERS,
    CaseCounts,
    CleanRow,
    CountKey,
    FirstTreatment,
    FlowKey,
    MonthKey,
    PainelCounts,
    TabnetYear,
)

SURGERY = "1"
"""`TRATAMENTO` code for a first treatment by surgery."""

NO_TREATMENT_INFO = "5"
"""`TRATAMENTO` code for "sem informação de tratamento"."""

CHEMO_RADIO = frozenset({"2", "3", "4"})
"""`TRATAMENTO` codes of a first treatment by chemotherapy, radiotherapy or both.
Their registry (APAC) did not change in the Painel's 2018, 2019 and 2024 breaks,
so the trend is measured on these cases only (cancer spec, section 7)."""

PROVISIONAL_YEARS = 2
"""The latest diagnosis years are still filling in treatment records (cancer spec, section 6.4)."""

FIELDS = (
    "ANO_DIAGN",
    "ANOMES_DIA",
    "MUN_RESID",
    "MUN_TRATAM",
    "DIAG_DETH",
    "TRATAMENTO",
    "TEMPO_TRAT",
)


def raw_files(raw_dir: Path) -> list[Path]:
    """The downloaded files of the diagnosis years in the series."""
    files = sorted(
        path
        for path in raw_dir.glob("POBR*.dbc")
        if (match := FILE_NAME.match(path.name)) and int(match[1]) >= FIRST_YEAR
    )
    if not files:
        raise FileNotFoundError(f"no POBR*.dbc in {raw_dir}: run the download step")
    return files


def extraction_date(files: Iterable[Path]) -> str:
    """DATASUS rewrites every file each month; the newest file date is the extract's."""
    written = max(path.stat().st_mtime for path in files)
    return datetime.fromtimestamp(written, UTC).date().isoformat()


def read_records(files: Iterable[Path]) -> Iterator[dict[str, str]]:
    """Stream the rows of every file."""
    for path in files:
        yield from read_dbc(path)


def read_dbc(path: Path) -> Iterator[dict[str, str]]:
    """The fields the Painel source uses, row by row, from a DATASUS DBC file."""
    with tempfile.TemporaryDirectory() as workdir:
        dbf = Path(workdir) / (path.stem + ".dbf")
        datasus_dbc.decompress(str(path), str(dbf))
        for row in dbfread.DBF(str(dbf), encoding="latin-1", char_decode_errors="replace"):
            yield {field: row[field] or "" for field in FIELDS}


def is_within_60_days(days: str) -> bool:
    """Whether `TEMPO_TRAT` ("+0045", "-0012") falls in TabNet's "até 60 dias".

    TabNet counts treatment up to 90 days *before* diagnosis as on time, so we
    do too, to match the official figures. Anything else (blank, "9...") is not.
    """
    if len(days) != 5 or not days[1:].isdigit():
        return False
    if days[0] == "+":
        return int(days[1:]) <= 60
    if days[0] == "-":
        return 1 <= int(days[1:]) <= 90
    return False


def first_treatment(code: str) -> FirstTreatment | None:
    if code == SURGERY:
        return FirstTreatment.SURGERY
    if code in CHEMO_RADIO:
        return FirstTreatment.CHEMO_RADIO
    if code == NO_TREATMENT_INFO:
        return FirstTreatment.WITHOUT_INFO
    return None


_YEAR_MONTH = re.compile(r"^(\d{4})(0[1-9]|1[0-2])$")


def count_cases(records: Iterable[Mapping[str, str]]) -> PainelCounts:
    """Count Painel rows by diagnosis year, municipality of residence and cancer type; the
    chemo/radio ones also by municipality of treatment; and, nationally for 'Todos', by
    diagnosis month and first treatment: one pass over the rows."""
    counts: dict[CountKey, CaseCounts] = {}
    months: dict[MonthKey, int] = {}
    flows: dict[FlowKey, int] = {}
    for row in records:
        for cancer_type, includes in CANCER_TYPES.items():
            if not includes(row["DIAG_DETH"]):
                continue
            key = CountKey(int(row["ANO_DIAGN"]), row["MUN_RESID"], cancer_type)
            entry = counts.setdefault(key, CaseCounts())
            within_60_days = is_within_60_days(row["TEMPO_TRAT"])
            entry.cases += 1
            entry.within_60_days += within_60_days
            entry.without_treatment_info += row["TRATAMENTO"] == NO_TREATMENT_INFO
            if row["TRATAMENTO"] in CHEMO_RADIO:
                entry.chemo_radio += 1
                entry.chemo_radio_within_60_days += within_60_days
                flow = FlowKey(key.year, key.municipality, row["MUN_TRATAM"], cancer_type)
                flows[flow] = flows.get(flow, 0) + 1
        if row["DIAG_DETH"] in TREATMENT_ALL_CANCERS:
            month = _YEAR_MONTH.match(row["ANOMES_DIA"])
            treatment = first_treatment(row["TRATAMENTO"])
            if month and treatment:
                month_key = MonthKey(f"{month[1]}-{month[2]}", treatment)
                months[month_key] = months.get(month_key, 0) + 1
    return PainelCounts(counts, months, flows)


def provisional_years(years: Iterable[int]) -> set[int]:
    """The 2 latest diagnosis years in the data, which stay provisional."""
    return set(sorted(set(years))[-PROVISIONAL_YEARS:])


def clean_rows(counts: Mapping[CountKey, CaseCounts]) -> Iterator[CleanRow]:
    """The counts as sorted rows, marking the provisional years."""
    provisional = provisional_years(year for year, _, _ in counts)
    for (year, municipality, cancer_type), c in sorted(counts.items()):
        yield CleanRow(
            year=year,
            municipality=municipality,
            cancer_type=cancer_type,
            provisional=year in provisional,
            cases=c.cases,
            within_60_days=c.within_60_days,
            without_treatment_info=c.without_treatment_info,
            chemo_radio=c.chemo_radio,
            chemo_radio_within_60_days=c.chemo_radio_within_60_days,
        )


def read_raw_tabnet_pages(raw_dir: Path, years: Sequence[int]) -> dict[TabnetYear, bytes]:
    """The official comparisons of the observed diagnosis years only, all of them readable.

    The state keeps them, so that later validation does not depend on a mutable
    cache on the original machine.
    """
    wanted = [TabnetYear(table.directory, year) for year in years for table in TABNET_TABLES]
    pages = {table_year: (raw_dir / table_year.path).read_bytes() for table_year in wanted}
    for page in pages.values():
        parse_tabnet(page.decode("latin-1"))
    return pages
