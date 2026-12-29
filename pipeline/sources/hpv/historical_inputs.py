"""Official fixed inputs for the HPV cohort: Census 2022 and consolidated D1."""

import json
import re
import urllib.request
from functools import partial
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from pipeline.shared.download import fetch, with_retries

from . import state
from .models import AGES, CensusRow, LegacyDoses

CENSUS_URL = (
    "https://servicodados.ibge.gov.br/api/v3/agregados/9514/periodos/2022/variaveis/93"
    "?localidades=N6%5Ball%5D&classificacao=2%5B4,5%5D%7C287%5B6566,6567,6568,6569,6570,6571%5D%7C286%5B113635%5D"
)
TABNET_FORM = "http://tabnet.datasus.gov.br/cgi/dhdat.exe?bd_pni/dpnibr.def"
TABNET_QUERY = "http://tabnet.datasus.gov.br/cgi/webtabx.exe?bd_pni/dpnibr.def"

LEGACY_YEARS = range(2015, 2020)
"""The years before the RNDS, which only TabNet has."""


class _Form(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.values: dict[str, list[str]] = {}
        self.select: str | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "select":
            self.select = attributes.get("name")
            if self.select:
                self.values[self.select] = []
        elif tag == "option" and self.select and attributes.get("value"):
            self.values[self.select].append(attributes["value"] or "")

    def handle_endtag(self, tag: str) -> None:
        if tag == "select":
            self.select = None


def download_census(raw_dir: Path, clean_dir: Path) -> None:
    """Fetch the Census once; keep source responses for reproducibility."""
    raw_dir.mkdir(parents=True, exist_ok=True)
    clean_dir.mkdir(parents=True, exist_ok=True)
    if (clean_dir / state.CENSUS).exists():
        return
    results = []
    # The IBGE endpoint rejects requests with more than 50,000 cells.
    for category in ("4", "5"):
        path = raw_dir / f"census-{category}.json"
        fetch(CENSUS_URL.replace("2%5B4,5%5D", f"2%5B{category}%5D"), path)
        results.extend(json.loads(path.read_text())[0]["resultados"])
    (raw_dir / "census.json").write_text(json.dumps([{"resultados": results}]))
    state.write_census(clean_dir, parse_census(results))


def download_legacy_doses(raw_dir: Path, clean_dir: Path) -> None:
    """Fetch the consolidated D1 of the audit once; keep source responses for reproducibility."""
    raw_dir.mkdir(parents=True, exist_ok=True)
    clean_dir.mkdir(parents=True, exist_ok=True)
    if state.has_legacy(clean_dir):
        return
    form_path = raw_dir / "tabnet-form.html"
    fetch(TABNET_FORM, form_path)
    parser = _Form()
    parser.feed(form_path.read_bytes().decode("latin1"))
    ages = [
        v
        for v in parser.values["SFaixa_Etária"]
        if v.split("|")[0] in {f"{age} anos" for age in AGES}
    ]
    if len(ages) != len(AGES):
        raise ValueError("TabNet no longer exposes the six simple ages for HPV")
    doses: list[LegacyDoses] = []
    for year in LEGACY_YEARS:
        for sex, label in [("F", "Feminino"), ("M", "Masculino")]:
            query = _first_dose_query(parser.values, ages, year, label)
            body = with_retries(partial(_post, query), f"query TabNet HPV {year}/{sex}")
            (raw_dir / f"tabnet-{year}-{sex}.html").write_bytes(body)
            doses.extend(parse_legacy_table(body.decode("latin1"), year, sex))
    state.write_legacy(clean_dir, doses, source_url=TABNET_FORM, years=LEGACY_YEARS)


def _first_dose_query(
    options: dict[str, list[str]], ages: list[str], year: int, sex_label: str
) -> dict[str, str | list[str]]:
    """The form filled in with D1 by municipality and age, for one year and sex."""

    def option(field: str, prefix: str) -> str:
        return next(value for value in options[field] if value.startswith(prefix))

    return {
        **{name: "TODAS_AS_CATEGORIAS__" for name in options if name.startswith("S")},
        "Linha": option("Linha", "Município|"),
        "Coluna": option("Coluna", "Faixa_Etária|"),
        "Incremento": option("Incremento", "Doses_aplicadas|"),
        "PAno": option("PAno", f"{year}|"),
        "nomedef": "bd_pni/dpnibr.def",
        "SImunobiológicos": option("SImunobiológicos", f"HPV Quadrivalente - {sex_label}|"),
        "SDose": option("SDose", "1ª dose|"),
        "SFaixa_Etária": ages,
    }


def _post(query: dict[str, str | list[str]]) -> bytes:
    request = urllib.request.Request(
        TABNET_QUERY, data=urlencode(query, doseq=True, encoding="latin1").encode("ascii")
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        return bytes(response.read())


def parse_legacy_table(html: str, year: int, sex: str) -> list[LegacyDoses]:
    """Read the official table's embedded values, checking its national total."""
    columns = re.findall(r"data.addColumn\('number','([^']+)'\)", html)
    if set(columns) != {f"{age} anos" for age in AGES} | {" Total"}:
        raise ValueError(f"TabNet HPV {year}/{sex}: missing age columns")
    block = html.split("data.addRows([", 1)[-1].split("]);", 1)[0]
    records: list[LegacyDoses] = []
    reported_total = None
    total = 0
    for name, cells in re.findall(r'\["([^"\n]+)"\s*,(.*?)\]', block, re.DOTALL):
        numbers = [int(float(value)) for value in re.findall(r"\{v:\s*([\d.]+)", cells)]
        if len(numbers) != len(columns):
            raise ValueError(f"TabNet HPV {year}/{sex}: malformed row")
        if name.strip() == "Total":
            reported_total = numbers[columns.index(" Total")]
            continue
        if not re.match(r"^\d{6} ", name):
            if any(numbers):
                raise ValueError(f"TabNet HPV {year}/{sex}: doses without a municipality")
            continue
        row_total = sum(numbers[i] for i, column in enumerate(columns) if column != " Total")
        if row_total != numbers[columns.index(" Total")]:
            raise ValueError("TabNet HPV age counts do not sum to the municipality total")
        total += row_total
        records.extend(
            LegacyDoses(year, name[:6], sex, int(column.split()[0]), numbers[i])
            for i, column in enumerate(columns)
            if column != " Total"
        )
    if not records or reported_total != total:
        raise ValueError(f"TabNet HPV {year}/{sex}: incomplete national table")
    return records


def parse_census(results: list[dict[str, Any]]) -> list[CensusRow]:
    """Read the residents aged 9 to 14 from SIDRA's table 9514."""
    rows = []
    for result in results:
        categories = {str(c["id"]): next(iter(c["categoria"])) for c in result["classificacoes"]}
        sex = {"4": "M", "5": "F"}[categories["2"]]
        age = int(categories["287"]) - 6557
        if categories["286"] != "113635" or age not in AGES:
            raise ValueError("unexpected SIDRA 9514 age/declaration slice")
        for item in result["series"]:
            code = item["localidade"]["id"][:6]
            value = item["serie"]["2022"]
            if value == "-":
                value = "0"
            if not value.isdigit():
                raise ValueError(f"Census 2022 population missing for {code}")
            rows.append(CensusRow(code, sex, age, int(value)))
    if not rows:
        raise ValueError("empty Census 2022 extract")
    return rows
