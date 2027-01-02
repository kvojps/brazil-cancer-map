"""Download the case files from DATASUS and the official tables from TabNet."""

import re
import urllib.parse
import urllib.request
from collections.abc import Sequence
from pathlib import Path

from pipeline.shared.download import fetch, list_ftp, with_retries

from .models import TABNET_TABLES, TREATMENT_ALL_CANCERS, TabnetYear, UfShare

ON_TIME_COLUMNS = ("30 dias", "31 - 60 dias")
"""Endings of TabNet's "Até 30 dias" and "31 - 60 dias" labels: ASCII, because
the page mixes encodings and "Até" does not survive every decoding."""
WITHOUT_INFO_COLUMN = "Sem inform"
"""Start of TabNet's "Sem informação de tratamento" label, ASCII for the same reason.
TabNet leaves the column out when it is empty, as in the chemo/radio table."""
TOTAL_COLUMN = "Total"
_COLUMN = re.compile(r"data\.addColumn\('(?:string|number)','([^']*)'\)")
_ROW = re.compile(r'\["(\d\d) [^"]*"((?:\s*,\s*\{v:\s*[\d.]+[^}]*\})+)\s*\]')
_VALUE = re.compile(r"\{v:\s*([\d.]+)")


def parse_tabnet(page: str) -> dict[str, UfShare]:
    """Read a TabNet "UF da residência × Tempo Tratamento" table, by UF code.

    The columns are found by their labels, so a reordering of TabNet's columns
    does not misread the page. The total row has no UF code and is skipped.
    """
    columns = [label.strip() for label in _COLUMN.findall(page)][1:]
    on_time = [i for i, c in enumerate(columns) if c.endswith(ON_TIME_COLUMNS)]
    if len(on_time) != len(ON_TIME_COLUMNS) or TOTAL_COLUMN not in columns:
        raise ValueError(f"unexpected TabNet columns: {columns}")
    total = columns.index(TOTAL_COLUMN)
    without_info = next(
        (i for i, c in enumerate(columns) if c.startswith(WITHOUT_INFO_COLUMN)), None
    )
    shares = {}
    for uf, cells in _ROW.findall(page):
        values = [round(float(v)) for v in _VALUE.findall(cells)]
        if len(values) != len(columns):
            raise ValueError(
                f"TabNet row for UF {uf} has {len(values)} cells, expected {len(columns)}"
            )
        shares[uf] = UfShare(
            within_60_days=sum(values[i] for i in on_time),
            cases=values[total],
            without_treatment_info=values[without_info] if without_info is not None else 0,
        )
    return shares


FTP_DIR = "ftp://ftp.datasus.gov.br/dissemin/publicos/painel_oncologia/Dados/"
FILE_NAME = re.compile(r"^POBR(\d{4})\.dbc$", re.IGNORECASE)
FIRST_YEAR = 2014
"""The series starts in 2014 (cancer spec, section 5); 2013, the Painel's first year, stays out."""

TABNET_URL = "http://tabnet.datasus.gov.br/cgi/webtabx.exe?PAINEL_ONCO/PAINEL_ONCOLOGIABR.def"


def tabnet_query(year: int, modalities: Sequence[str] = ()) -> bytes:
    """TabNet form: cases by UF of residence × treatment time, 'Todos' for treatment,
    one year, optionally only some therapeutic modalities."""
    fields = [
        ("Linha", "UF da residência|fato.CO_UF_RESIDENCIA|1|territorio\\br_uf.cnv"),
        (
            "Coluna",
            "Tempo Tratamento|nvl(fato.CO_TEMPO_TRATAMENTO,"
            "'     ')|1|PAINEL_ONCO/TEMPO_TRATAMENTO.CNV",
        ),
        ("Incremento", "Casos|= count(*)"),
        ("PAno do diagnóstico", f"{year}|{year}|4"),
        *(("XDiagnóstico Detalhado", f"{cid}|{cid}|3") for cid in sorted(TREATMENT_ALL_CANCERS)),
        *(("XModalidade Terapêutica", modality) for modality in modalities),
        ("formato", "prn"),
        ("mostre", "Mostra"),
    ]
    return urllib.parse.urlencode(fields, encoding="latin-1").encode("ascii")


def fetch_tabnet(year: int, dest: Path, modalities: Sequence[str] = ()) -> None:
    """Save TabNet's table for one diagnosis year. TabNet answers queries, not files: no cache."""

    def query() -> bytes:
        request = urllib.request.Request(TABNET_URL, data=tabnet_query(year, modalities))
        with urllib.request.urlopen(request, timeout=300) as response:
            page: bytes = response.read()
        parse_tabnet(page.decode("latin-1"))  # fail here, not at validation, on an error page
        return page

    page = with_retries(query, f"query TabNet for {year}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(page)


def download_cases(raw_dir: Path) -> None:
    """Acquire the diagnosis years and both official comparison tables."""
    years = sorted(int(match[1]) for name in list_ftp(FTP_DIR) if (match := FILE_NAME.match(name)))
    for year in years:
        if year >= FIRST_YEAR:
            fetch(f"{FTP_DIR}POBR{year}.dbc", raw_dir / f"POBR{year}.dbc")
            for table in TABNET_TABLES:
                page = raw_dir / TabnetYear(table.directory, year).path
                fetch_tabnet(year, page, table.modalities)
