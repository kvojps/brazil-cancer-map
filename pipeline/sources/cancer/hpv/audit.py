"""Optional local patient reconstruction, never an input to official coverage."""

import csv
import io
import json
import re
import time
import zipfile
from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import duckdb

from pipeline.paths import CLEAN_DIR, RAW_DIR
from pipeline.shared.download import HttpTransport, Transport, fetch, with_retries

from . import state
from .historical_inputs import LEGACY_YEARS, download_census, download_legacy_doses
from .models import AGES, CohortKey

EXTRACT_VERSION = 1

MONTHS = ("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")

CATALOG_ROOT = "https://dadosabertos.saude.gov.br/dataset/doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-"

S3_ROOT = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/PNI/csv/"

REQUIRED_COLUMNS = {
    "co_paciente",
    "tp_sexo_paciente",
    "co_municipio_paciente",
    "co_vacina",
    "st_documento",
    "dt_vacina",
    "nu_idade_paciente",
    "dt_deletado_rnds",
}


@dataclass(slots=True)
class DoseFilter:
    """How many rows of a monthly file were read, kept and excluded."""

    rows_read: int = 0
    eligible: int = 0
    excluded: dict[str, int] = field(default_factory=dict)
    """By reason, only for HPV doses given at the ages of the cohort."""


class HpvAudit:
    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "hpv",
        clean_dir: Path = CLEAN_DIR / "cancer" / "hpv",
        years: tuple[int, ...] | None = None,
        transport: Transport | None = None,
    ) -> None:
        if years is None:
            years = tuple(range(2020, datetime.now(UTC).year + 1))
        if (
            not years
            or len(set(years)) != len(years)
            or any(year < 2020 or year > datetime.now(UTC).year for year in years)
        ):
            raise ValueError("HPV years must be distinct years from 2020 through the current year")
        self._raw_dir = raw_dir
        self._clean_dir = clean_dir
        self._years = years
        self._transport = transport or HttpTransport()

    def download(self) -> None:
        """Cache only reduced monthly files; callers can select one year per job."""
        download_census(self._raw_dir, self._clean_dir)
        download_legacy_doses(self._raw_dir, self._clean_dir)
        today = datetime.now(UTC)
        for year in self._years:
            months = self._discover_months(year) if year == today.year else list(range(1, 13))
            for month in months:
                self.download_month(year, month)

    def _discover_months(self, year: int) -> list[int]:
        """Use advertised resources, never interpret an S3 access error as absence."""
        self._clean_dir.mkdir(parents=True, exist_ok=True)
        page = self._clean_dir / "catalog.html.part"
        url = CATALOG_ROOT + str(year)
        try:
            with_retries(lambda: self._transport.get(url, page), f"read HPV catalog for {year}")
            names = set(
                re.findall(r"vacinacao_([a-z]{3})_" + str(year) + r"_csv\.zip", page.read_text())
            )
            months = [index for index, name in enumerate(MONTHS, 1) if name in names]
            if not months or months != list(range(1, max(months) + 1)):
                raise ValueError("HPV catalog has no monthly CSV resources or has internal gaps")
            (self._clean_dir / "availability.json").write_text(
                json.dumps(
                    {
                        "year": year,
                        "months": months,
                        "source_url": url,
                        "checked_at": datetime.now(UTC).date().isoformat(),
                    }
                )
            )
            return months
        finally:
            page.unlink(missing_ok=True)

    def download_month(self, year: int, month: int) -> None:
        """Process one month, also used for a representative production benchmark."""
        if year < 2020 or month not in range(1, 13):
            raise ValueError("invalid SI-PNI month")
        path = self._raw_dir / f"vacinacao_{MONTHS[month - 1]}_{year}_csv.zip"
        url = S3_ROOT + path.name
        remote = with_retries(lambda: self._transport.head(url), f"inspect {path.name}")
        metadata = self._month_path(year, month).with_suffix(".json")
        if metadata.exists() and metadata.with_suffix(".parquet").exists():
            previous = json.loads(metadata.read_text())
            if (
                remote.size is not None
                and remote.modified is not None
                and previous.get("extract_version") == EXTRACT_VERSION
                and previous.get("size") == remote.size
                and previous.get("modified") == remote.modified
            ):
                return
        started = time.monotonic()
        downloaded = fetch(url, path, transport=self._transport)
        download_seconds = time.monotonic() - started
        self._clean_file(
            path, year, month, started, download_seconds=download_seconds, downloaded=downloaded
        )

    def clean(self) -> None:
        """Read one ZIP member in flow, never materializing the uncompressed CSV."""
        pattern = re.compile(r"vacinacao_([a-z]{3})_(\d{4})_csv\.zip")
        for path in sorted(self._raw_dir.glob("*.zip")):
            match = pattern.fullmatch(path.name)
            if match and int(match[2]) in self._years and match[1] in MONTHS:
                self._clean_file(path, int(match[2]), MONTHS.index(match[1]) + 1, time.monotonic())

    def _clean_file(
        self,
        path: Path,
        year: int,
        month: int,
        started: float,
        *,
        download_seconds: float = 0,
        downloaded: bool = False,
    ) -> None:
        destination = self._month_path(year, month)
        destination.parent.mkdir(parents=True, exist_ok=True)
        filtered = destination.with_suffix(".csv.part")
        partial = destination.with_suffix(".parquet.part")
        try:
            doses = _filter_doses(path, f"{year}-{month:02}", filtered)
            _keep_first_doses(filtered, partial)
            peak_disk = self._disk_usage()
            partial.replace(destination)
            destination.with_suffix(".json").write_text(
                json.dumps(
                    {
                        "extract_version": EXTRACT_VERSION,
                        "file": path.name,
                        "size": path.stat().st_size,
                        "modified": path.stat().st_mtime,
                        "extracted_at": datetime.now(UTC).date().isoformat(),
                        "duration_seconds": time.monotonic() - started,
                        "peak_disk_bytes": peak_disk,
                        "download_seconds": download_seconds,
                        "downloaded": downloaded,
                        "rows_read": doses.rows_read,
                        "eligible_records": doses.eligible,
                        "excluded": doses.excluded,
                    }
                )
            )
            path.unlink()
        finally:
            filtered.unlink(missing_ok=True)
            partial.unlink(missing_ok=True)

    def _month_path(self, year: int, month: int) -> Path:
        return self._clean_dir / "months" / str(year) / f"{month:02}.parquet"

    def _disk_usage(self) -> int:
        return sum(
            file.stat().st_size
            for folder in (self._raw_dir, self._clean_dir)
            for file in folder.rglob("*")
            if file.is_file()
        )

    def compute(self) -> None:
        """Accumulate the NT 16/2025 age/year diagonals, counting each RNDS patient once."""
        if self._years != tuple(range(2020, max(self._years) + 1)):
            raise ValueError(
                "compute requires the complete history starting in 2020; use partitions only for "
                "download/clean"
            )
        files = self._published_months()
        self._check_legacy()
        counts = _count_vaccinated(files, self._clean_dir / state.LEGACY, self._years)
        # Keep the independent microdata reconstruction as an audit,
        # never publish it as qualified coverage.
        (self._clean_dir / "audit.json").write_text(
            json.dumps(
                {
                    "records": [
                        {"municipality": code, "sex": sex, "year": year, "vaccinated": count}
                        for (code, sex, year), count in sorted(counts.items())
                    ]
                }
            )
        )

    def _published_months(self) -> list[Path]:
        """The extract of every month that the Ministry published, refusing any gap."""
        today = datetime.now(UTC)
        current_months = self._available_months(today) if today.year in self._years else []
        files = [
            self._month_path(year, month)
            for year in self._years
            for month in range(1, 13)
            if year < today.year or month in current_months
        ]
        if any(not path.exists() for path in files):
            raise ValueError(
                "HPV requires every published monthly extract; missing months are never zeros"
            )
        if not all(_has_current_metadata(path) for path in files):
            raise ValueError("HPV requires current extraction metadata for every month")
        return files

    def _available_months(self, today: datetime) -> list[int]:
        """The months of the current year in the catalog, as `download` recorded them."""
        availability = json.loads((self._clean_dir / "availability.json").read_text())
        months: list[int] = availability["months"]
        if (
            availability.get("year") != today.year
            or not availability.get("source_url")
            or not availability.get("checked_at")
            or not months
            or months != list(range(1, max(months) + 1))
            or max(months) > today.month
        ):
            raise ValueError("invalid HPV catalog availability; refresh download")
        return months

    def _check_legacy(self) -> None:
        if not state.has_legacy(self._clean_dir):
            raise ValueError(
                "official HPV cohorts require complete TabNet D1 history for 2015–2019"
            )
        legacy = state.read_legacy_metadata(self._clean_dir)
        if (
            not set(LEGACY_YEARS) <= set(legacy.get("complete_years", []))
            or legacy.get("dose") != "D1"
            or not legacy.get("source_url")
        ):
            raise ValueError("incomplete or undocumented legacy HPV history")


def _filter_doses(path: Path, month: str, filtered: Path) -> DoseFilter:
    """Write the HPV doses of the cohort's ages to `filtered`, reading the ZIP in flow."""
    doses = DoseFilter()
    with zipfile.ZipFile(path) as archive, filtered.open("w", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["patient", "sex", "municipality", "date", "age"])
        for row in _read_rows(archive, path.name):
            doses.rows_read += 1
            if not _is_hpv_dose(row):
                continue
            age = row["nu_idade_paciente"].strip()
            if not age.isdigit() or int(age) not in AGES:
                continue
            patient = row["co_paciente"].strip()
            sex = row["tp_sexo_paciente"].strip()
            code = row["co_municipio_paciente"].strip()
            date = row["dt_vacina"].strip()
            if reason := _exclusion_reason(patient, sex, code):
                doses.excluded[reason] = doses.excluded.get(reason, 0) + 1
                continue
            if date[:7] != month:
                raise ValueError(f"{path.name}: vaccination outside the file month")
            writer.writerow([patient, sex, code, date[:10], age])
            doses.eligible += 1
    return doses


def _read_rows(archive: zipfile.ZipFile, name: str) -> Iterator[dict[str, Any]]:
    members = [m for m in archive.infolist() if m.filename.lower().endswith(".csv")]
    if len(members) != 1:
        raise ValueError(f"{name}: expected exactly one CSV")
    with archive.open(members[0]) as member:
        rows = csv.DictReader(io.TextIOWrapper(member, encoding="latin1"), delimiter=";")
        if not REQUIRED_COLUMNS <= set(rows.fieldnames or []):
            raise ValueError(f"{name}: missing SI-PNI columns")
        yield from rows


def _is_hpv_dose(row: Mapping[str, str]) -> bool:
    """A final record, not deleted, of the quadrivalent or nonavalent vaccine."""
    return (
        row["co_vacina"].strip() in {"67", "93"}
        and not row["dt_deletado_rnds"].strip()
        and row["st_documento"].strip() == "final"
    )


def _exclusion_reason(patient: str, sex: str, municipality: str) -> str | None:
    if not patient:
        return "missing_patient"
    if sex not in {"F", "M"}:
        return "unknown_sex"
    if not re.fullmatch(r"\d{6}", municipality):
        return "invalid_municipality"
    return None


def _keep_first_doses(filtered: Path, destination: Path) -> None:
    """Keep each patient's first dose of the month."""
    with duckdb.connect() as db:
        db.execute(
            """COPY (SELECT DISTINCT patient, sex, municipality, date, age
            FROM read_csv(?, header=true, columns={patient: 'VARCHAR', sex: 'VARCHAR',
            municipality: 'VARCHAR', date: 'DATE', age: 'INTEGER'})
            QUALIFY row_number() OVER (PARTITION BY patient
                ORDER BY date, municipality, sex) = 1)
            TO ? (FORMAT PARQUET)""",
            [str(filtered), str(destination)],
        )


def _has_current_metadata(extract: Path) -> bool:
    metadata = extract.with_suffix(".json")
    return (
        metadata.exists()
        and json.loads(metadata.read_text()).get("extract_version") == EXTRACT_VERSION
    )


def _count_vaccinated(
    files: list[Path], legacy: Path, years: tuple[int, ...]
) -> dict[CohortKey, int]:
    """Patients of the RNDS plus the legacy first doses, aged 9 to 14 in each year."""
    counts: dict[CohortKey, int] = {}
    with duckdb.connect() as db:
        # Group before joining evaluation years so each patient has a
        # single first qualifying dose.
        db.execute(
            """CREATE TABLE first_doses AS SELECT patient,
            first(sex ORDER BY date, municipality, sex) AS sex,
            first(municipality ORDER BY date, municipality, sex) AS municipality,
            min(date) AS date, first(year(date)-age ORDER BY date, municipality, sex) AS cohort
            FROM read_parquet(?) GROUP BY patient""",
            [[str(path) for path in files]],
        )
        for year in years:
            patients = db.execute(
                """SELECT municipality, sex, count(*) FROM first_doses
                WHERE year(date) <= ? AND ? - cohort BETWEEN 9 AND 14 GROUP BY ALL""",
                [year, year],
            ).fetchall()
            legacy_doses = db.execute(
                """SELECT municipality, sex, sum(vaccinated) FROM read_parquet(?)
                WHERE year <= ? AND ? - (year-age) BETWEEN 9 AND 14 GROUP BY ALL""",
                [str(legacy), year, year],
            ).fetchall()
            for code, sex, total in patients + legacy_doses:
                key = CohortKey(code, sex, year)
                counts[key] = counts.get(key, 0) + total
    return counts
