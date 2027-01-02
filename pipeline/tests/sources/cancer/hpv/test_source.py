"""HPV source behavior at the monthly-file boundary."""

import csv
import io
import json
import shutil
import zipfile
from datetime import UTC, datetime
from pathlib import Path

import duckdb
import pytest

from pipeline.sources.cancer.hpv import HpvSource
from pipeline.sources.cancer.hpv.audit import HpvAudit
from pipeline.sources.cancer.hpv.download import download_official
from pipeline.tests.sources.cancer.hpv.helpers import prepared_source


@pytest.mark.parametrize("execution_year", [2026, 2027, 2030])
def test_restored_state_reproduces_the_independent_2026_contract(
    tmp_path, monkeypatch, execution_year
):
    from pipeline.commands.release import export_state, restore_state
    from pipeline.shared.contract import pipeline_version

    source, site, clean = prepared_source(tmp_path, last_year=2026)
    state = tmp_path / "state"
    (state / "cancer").mkdir(parents=True)
    shutil.move(clean, state / "cancer/hpv")
    assets = tmp_path / "assets"
    export_state(state, assets)
    restored = tmp_path / "restored"
    restore_state(assets, restored)
    assert {p.name for p in (restored / "cancer/hpv").iterdir()} == {
        "official.json",
        "census.parquet",
    }

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(execution_year, 3, 1, tzinfo=UTC)

    monkeypatch.setattr("pipeline.sources.cancer.hpv.download.datetime", Clock)

    def unexpected_download(*args, **kwargs):
        pytest.fail("recalculation must not download source inputs")

    monkeypatch.setattr("pipeline.sources.cancer.hpv.download.download_census", unexpected_download)
    monkeypatch.setattr(
        "pipeline.sources.cancer.hpv.download.download_official_cohorts", unexpected_download
    )
    source = HpvSource(
        clean_dir=restored / "cancer/hpv",
        site_data_dir=site,
        reference_path=tmp_path / "references.json",
    )
    source.compute()
    source.validate()
    source.export()
    reference = json.loads((Path(__file__).parent / "fixtures/hpv-2026-contract.json").read_text())
    reference["manifest.json"]["pipeline_version"] = pipeline_version()
    # Canonical serialization preserves JSON numeric types, booleans and nulls.
    actual = {
        p.relative_to(site).as_posix(): json.loads(p.read_text()) for p in site.rglob("*.json")
    }
    assert json.dumps(actual, sort_keys=True) == json.dumps(reference, sort_keys=True)


@pytest.mark.parametrize(
    "damage",
    [
        "internal_year",
        "record_year",
        "truncated_years",
        "municipality",
        "sex",
        "date",
        "undated",
        "future_year",
    ],
)
def test_incomplete_or_undated_state_never_replaces_valid_publication(tmp_path, damage):
    source, site, clean = prepared_source(tmp_path)
    source.compute()
    source.export()
    previous = {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")}
    path = clean / "official.json"
    official = json.loads(path.read_text())
    if damage == "internal_year":
        official["years"] = [2020, 2022]
    elif damage == "record_year":
        official["records"] = [r for r in official["records"] if r["year"] != 2020]
    elif damage == "truncated_years":
        official["years"] = [2020]
    elif damage == "municipality":
        official["records"] = [r for r in official["records"] if r["municipality"] != "110002"]
    elif damage == "sex":
        official["records"] = [r for r in official["records"] if r["sex"] != "Masculino"]
    elif damage == "date":
        official["extracted_at"] = "unknown"
    elif damage == "undated":
        del official["extracted_at"]
    else:
        official["extracted_at"] = "2020-11-05"
    path.write_text(json.dumps(official))
    with pytest.raises(ValueError, match="official HPV"):
        source.compute()
    assert {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")} == previous


def test_export_refuses_cohorts_that_lost_their_extraction_date(tmp_path):
    source, site, clean = prepared_source(tmp_path)
    source.compute()
    source.export()
    previous = {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")}
    path = clean / "official.json"
    official = json.loads(path.read_text())
    del official["extracted_at"]
    path.write_text(json.dumps(official))
    with pytest.raises(KeyError, match="extracted_at"):
        source.export()
    assert {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")} == previous


def test_refresh_collects_new_years_instead_of_reusing_restored_period(tmp_path, monkeypatch):
    _, _, clean = prepared_source(tmp_path)
    requested = []

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2027, 3, 1, tzinfo=UTC)

    def download(destination, years):
        requested.append(years)
        assert destination == clean / "official.json"

    monkeypatch.setattr("pipeline.sources.cancer.hpv.download.datetime", Clock)
    monkeypatch.setattr("pipeline.sources.cancer.hpv.download.download_official_cohorts", download)
    download_official(clean)
    assert requested == [(2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027)]


def test_hpv_validation_failure_discards_snapshot_and_preserves_input_state(tmp_path, monkeypatch):
    from pipeline.commands.update import update_sources

    source, site, clean = prepared_source(tmp_path)
    source.compute()
    source.export()
    state = tmp_path / "state"
    (state / "cancer").mkdir(parents=True)
    shutil.move(clean, state / "cancer/hpv")
    previous_site = {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")}
    previous_state = (state / "cancer/hpv/official.json").read_bytes()

    def download(destination, years):
        official = json.loads(previous_state)
        official["extracted_at"] = "2026-11-12"
        destination.write_text(json.dumps(official))

    monkeypatch.setattr(
        "pipeline.sources.cancer.hpv.download.download_census", lambda *args, **kwargs: None
    )
    monkeypatch.setattr("pipeline.sources.cancer.hpv.download.download_official_cohorts", download)
    output = tmp_path / "proposal"
    # The fixture municipalities cannot satisfy the production official sample.
    assert not update_sources(["cancer/hpv"], site, state, output)
    report = json.loads((output / "update.json").read_text())
    assert "validate failed: official HPV sample" in report["failures"][0]["error"]
    assert {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")} == previous_site
    assert {
        p.relative_to(output / "dados"): p.read_bytes() for p in (output / "dados").rglob("*.json")
    } == previous_site
    assert (state / "cancer/hpv/official.json").read_bytes() == previous_state
    assert (output / "clean/cancer/hpv/official.json").read_bytes() == previous_state


def test_monthly_extract_counts_people_once_and_removes_raw(tmp_path, monkeypatch):
    raw = tmp_path / "raw"
    raw.mkdir()
    path = raw / "vacinacao_jan_2020_csv.zip"
    fields = [
        "co_paciente",
        "tp_sexo_paciente",
        "co_municipio_paciente",
        "co_vacina",
        "dt_vacina",
        "nu_idade_paciente",
        "dt_deletado_rnds",
        "st_documento",
    ]
    stream = io.StringIO()
    writer = csv.writer(stream, delimiter=";")
    writer.writerow(fields)
    writer.writerows(
        [
            ["one", "F", "110001", "67", "2020-01-02", "9", "", "final"],
            ["one", "F", "110001", "67", "2020-01-03", "9", "", "final"],
            ["two", "M", "110001", "67", "2020-01-04", "14", "", "final"],
            ["three", "M", "110001", "67", "2020-01-04", "15", "", "final"],
            ["deleted", "F", "110001", "67", "2020-01-04", "9", "2021-01-01", "final"],
            ["other", "F", "110001", "9", "2020-01-04", "9", "", "final"],
        ]
    )
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("vaccination.csv", stream.getvalue().encode("latin1"))
    from functools import partial

    from pipeline.cli import main

    monkeypatch.setattr(
        "pipeline.commands.hpv_audit.HpvAudit",
        partial(HpvAudit, raw_dir=raw, clean_dir=tmp_path / "clean"),
    )
    assert main(["hpv-audit", "--step", "clean", "--year", "2020"], []) == 0
    assert not path.exists()
    with duckdb.connect() as db:
        assert db.execute(
            "SELECT patient, sex, age FROM read_parquet(?) ORDER BY patient",
            [str(tmp_path / "clean/months/2020/01.parquet")],
        ).fetchall() == [("one", "F", 9), ("two", "M", 14)]
    measurement = json.loads((tmp_path / "clean/months/2020/01.json").read_text())
    assert measurement["duration_seconds"] > 0
    assert measurement["peak_disk_bytes"] >= measurement["size"]


def test_official_cohort_carries_first_dose_forward_and_uses_fixed_census(tmp_path):
    source, site, _ = prepared_source(tmp_path)
    source.compute()
    source.validate()
    source.export()
    layer = json.loads((site / "map/hpv/all.json").read_text())
    entry = layer["municipalities"]["110001"]
    assert entry["value"] == 100 * 2 / 120
    assert entry["trend"] is None
    assert layer["period"]["trend"] == []
    assert layer["reference"] == {"value": 90, "label": "meta para 2030"}
    assert layer["municipalities"]["110002"]["origin"] == "immediate_region"
    assert layer["municipalities"]["110003"]["origin"] == "insufficient"
    profile = json.loads((site / "profiles/RO.json").read_text())["indicators"]["hpv"]["all"]
    points = profile["series"]["municipality:110001"]
    assert [p["value"] for p in points] == [100 * 2 / 120] * 2
    assert entry["by_sex"]["F"]["value"] == 100 / 60
    assert entry["by_sex"]["M"]["value"] == 100 / 60
    assert (
        layer["municipalities"]
        == json.loads((site / "map/hpv/cervix.json").read_text())["municipalities"]
    )


def test_missing_month_or_baseline_never_becomes_zero_coverage(tmp_path):
    import pytest

    source, _, clean = prepared_source(tmp_path)
    path = clean / "months/2021/12.parquet"
    original = path.read_bytes()
    path.unlink()
    with pytest.raises(ValueError, match="every published monthly"):
        HpvAudit(clean_dir=clean, years=(2020, 2021)).compute()
    path.write_bytes(original)
    (clean / "legacy.json").unlink()
    with pytest.raises(ValueError, match="complete TabNet D1 history"):
        HpvAudit(clean_dir=clean, years=(2020, 2021)).compute()


def test_above_100_is_kept_and_invalid_export_preserves_previous_files(tmp_path):
    import pytest

    source, site, clean = prepared_source(tmp_path)
    with duckdb.connect() as db:
        path = clean / "legacy.parquet"
        db.execute("CREATE TABLE legacy AS SELECT * FROM read_parquet(?)", [str(path)])
        db.execute("UPDATE legacy SET vaccinated=120")
        db.execute("COPY legacy TO ? (FORMAT PARQUET)", [str(path)])
    path = clean / "official.json"
    official = json.loads(path.read_text())
    for row in official["records"]:
        if row["municipality"] == "110001" and row["sex"] == "Feminino":
            row.update(vaccinated=120, coverage=2)
    path.write_text(json.dumps(official))
    reference_path = tmp_path / "references.json"
    reference = json.loads(reference_path.read_text())
    for observation in reference["observations"]:
        observation["value"] = (
            200 if observation["sex"] == "F" else 1.67 if observation["sex"] == "M" else 100.83
        )
    reference_path.write_text(json.dumps(reference))
    source.compute()
    source.export()
    layer = json.loads((site / "map/hpv/all.json").read_text())
    entry = layer["municipalities"]["110001"]
    assert entry["value"] == 100 * 121 / 120
    assert entry["status"] == "reached"
    assert (
        entry["status_note"]
        == "valor acima do esperado, provavelmente erro no registro ou na estimativa de população"
    )
    assert entry["by_sex"]["F"]["value"] == 200
    previous = (site / "manifest.json").read_bytes()
    path = clean / "computed.json"
    data = json.loads(path.read_text())
    data["series"]["municipality:110001"][0]["by_sex"]["F"]["value"] = -1
    path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="plausible"):
        source.export()
    assert (site / "manifest.json").read_bytes() == previous


@pytest.mark.parametrize(
    ("girls", "boys", "expected"),
    [
        (15, 30, ("from_25_to_50", "from_25_to_50", "from_50_to_reference")),
        (14, 54, ("from_50_to_reference", "below_25", "reached")),
    ],
)
def test_total_and_each_sex_are_classified_by_their_own_coverage(tmp_path, girls, boys, expected):
    # 60 girls and 60 boys: 15, 30 and 54 vaccinated are exactly 25%, 50% and the 90% reference.
    source, site, clean = prepared_source(tmp_path)
    vaccinated = {"Feminino": girls, "Masculino": boys}
    path = clean / "official.json"
    official = json.loads(path.read_text())
    for row in official["records"]:
        if row["municipality"] == "110001":
            row.update(vaccinated=vaccinated[row["sex"]], coverage=vaccinated[row["sex"]] / 60)
    path.write_text(json.dumps(official))
    reference_path = tmp_path / "references.json"
    reference = json.loads(reference_path.read_text())
    shares = {"F": girls / 60, "M": boys / 60, None: (girls + boys) / 120}
    for observation in reference["observations"]:
        observation["value"] = 100 * shares[observation["sex"]]
    reference_path.write_text(json.dumps(reference))
    source.compute()
    source.export()
    entry = json.loads((site / "map/hpv/all.json").read_text())["municipalities"]["110001"]
    assert (
        entry["status"],
        entry["by_sex"]["F"]["status"],
        entry["by_sex"]["M"]["status"],
    ) == expected


def test_new_municipality_uses_region_without_inventing_census_population(tmp_path):
    source, site, _ = prepared_source(tmp_path)
    path = site / "municipalities.json"
    listing = json.loads(path.read_text())
    listing["municipalities"].append({"code": "510183", "uf": "MT", "immediate_region": "r1"})
    path.write_text(json.dumps(listing))
    source.compute()
    source.export()
    entry = json.loads((site / "map/hpv/all.json").read_text())["municipalities"]["510183"]
    assert entry["origin"] == "immediate_region"
    assert entry["value"] == 100 * 2 / 132
    assert (
        entry["denominator_note"]
        == "Município criado após o Censo 2022; usamos a população de toda a região."
    )


def test_cohort_leaves_the_age_range_and_current_year_does_not_set_status(tmp_path):
    from datetime import UTC, datetime

    current = datetime.now(UTC).year
    if current < 2026:
        import pytest

        pytest.skip("requires the current year to include six years of public history")
    source, site, _ = prepared_source(tmp_path, last_year=current)
    source.compute()
    source.export()
    layer = json.loads((site / "map/hpv/all.json").read_text())
    assert layer["period"]["latest"] == current - 1
    assert layer["period"]["provisional"] == [current]
    profile = json.loads((site / "profiles/RO.json").read_text())["indicators"]["hpv"]["all"]
    series = profile["series"]["municipality:110001"]
    assert next(p for p in series if p["year"] == 2026)["value"] == 0
    assert next(p for p in series if p["year"] == 2024)["single_dose"] is True


def test_official_comparison_is_required_and_divergence_blocks_publication(tmp_path):
    import pytest

    source, site, _ = prepared_source(tmp_path)
    source.compute()
    path = tmp_path / "references.json"
    original = path.read_bytes()
    path.unlink()
    with pytest.raises(ValueError, match="official HPV coverage references are required"):
        source.export()
    assert not (site / "map/hpv/all.json").exists()
    path.write_bytes(original)
    source.export()
    previous = (site / "manifest.json").read_bytes()
    reference = json.loads(original)
    reference["observations"][0]["value"] = 50
    path.write_text(json.dumps(reference))
    with pytest.raises(ValueError, match="differs from official reference"):
        source.export()
    assert (site / "manifest.json").read_bytes() == previous


def test_current_year_uses_catalog_boundary_and_rejects_internal_gaps(tmp_path):
    from datetime import UTC, datetime

    import pytest

    current = datetime.now(UTC).year
    source, _, clean = prepared_source(tmp_path, last_year=current)
    # A trailing month is unpublished; an internal missing month must still fail.
    last_month = min(9, datetime.now(UTC).month)
    for month in range(last_month + 1, 13):
        (clean / "months" / str(current) / f"{month:02}.parquet").unlink()
    (clean / "availability.json").write_text(
        json.dumps(
            {
                "year": current,
                "months": list(range(1, last_month + 1)),
                "source_url": f"https://dadosabertos.saude.gov.br/dataset/pni-{current}",
                "checked_at": datetime.now(UTC).date().isoformat(),
            }
        )
    )
    HpvAudit(clean_dir=clean, years=tuple(range(2020, current + 1))).compute()
    assert json.loads((clean / "audit.json").read_text())["records"]
    (clean / "months" / str(current) / "01.parquet").unlink()
    with pytest.raises(ValueError, match="every published monthly"):
        HpvAudit(clean_dir=clean, years=tuple(range(2020, current + 1))).compute()


def test_download_discovers_catalog_and_never_swallows_advertised_failures(tmp_path, monkeypatch):
    import pytest

    from pipeline.shared.download import DownloadError, RemoteInfo
    from pipeline.sources.cancer.hpv.audit import CATALOG_ROOT, MONTHS, S3_ROOT

    current = datetime.now(UTC).year
    clean = tmp_path / "clean"
    folder = clean / "months" / str(current)
    folder.mkdir(parents=True)
    for month in (1, 2):
        (folder / f"{month:02}.parquet").touch()
        (folder / f"{month:02}.json").write_text(
            json.dumps({"extract_version": 1, "size": 100, "modified": 10})
        )

    class CatalogTransport:
        catalog_months = [1, 2]
        fail = False
        inspected = []

        def get(self, url, dest):
            assert url == CATALOG_ROOT + str(current)
            dest.write_text(
                json.dumps(
                    {
                        "resources": [
                            {"url": f"{S3_ROOT}vacinacao_{MONTHS[month - 1]}_{current}_csv.zip"}
                            for month in self.catalog_months
                        ]
                    }
                )
            )

        def head(self, url):
            self.inspected.append(url)
            if self.fail:
                raise OSError("advertised resource unavailable")
            return RemoteInfo(100, 10)

    transport = CatalogTransport()
    monkeypatch.setattr("pipeline.sources.cancer.hpv.audit.download_census", lambda *args: None)
    monkeypatch.setattr(
        "pipeline.sources.cancer.hpv.audit.download_legacy_doses", lambda *args: None
    )
    monkeypatch.setattr("pipeline.shared.download.time.sleep", lambda seconds: None)
    source = HpvAudit(clean_dir=clean, years=(current,), transport=transport)
    source.download()
    assert transport.inspected == [
        f"{S3_ROOT}vacinacao_{name}_{current}_csv.zip" for name in ("jan", "fev")
    ]
    assert json.loads((clean / "availability.json").read_text())["months"] == [1, 2]
    transport.catalog_months = [1, 3]
    with pytest.raises(ValueError, match="internal gaps"):
        source.download()
    transport.catalog_months = [1, 2]
    transport.fail = True
    with pytest.raises(DownloadError, match="advertised resource unavailable"):
        source.download()


def test_official_qualified_cohorts_override_the_local_audit(tmp_path):
    source, site, clean = prepared_source(tmp_path)
    records = [
        {
            "year": year,
            "municipality": code,
            "sex": sex,
            "vaccinated": count,
            "population": population,
            "coverage": count / population,
        }
        for year in (2020, 2021)
        for code, population in [("110001", 60), ("110002", 6), ("110003", 6)]
        for sex in ("Feminino", "Masculino")
        for count in [12 if code == "110001" else 0]
    ]
    (clean / "official.json").write_text(
        json.dumps(
            {
                "source_url": "https://example.test/official-cohorts",
                "extracted_at": "2026-11-05",
                "years": [2020, 2021],
                "records": records,
            }
        )
    )
    source.compute()
    data = json.loads((clean / "computed.json").read_text())
    assert data["municipalities"]["110001"]["value"] == 20
    HpvAudit(clean_dir=clean, years=(2020, 2021)).compute()
    audit = json.loads((clean / "audit.json").read_text())
    assert (
        next(
            row
            for row in audit["records"]
            if row["municipality"] == "110001" and row["sex"] == "F" and row["year"] == 2021
        )["vaccinated"]
        == 1
    )


def test_official_cohorts_require_complete_census_matched_slices(tmp_path):
    import pytest

    source, _, clean = prepared_source(tmp_path)
    path = clean / "official.json"
    official = json.loads(path.read_text())
    original = path.read_text()
    official["records"][0]["population"] += 1
    path.write_text(json.dumps(official))
    with pytest.raises(ValueError, match="Census denominator mismatch"):
        source.compute()
    official = json.loads(original)
    official["records"].pop()
    path.write_text(json.dumps(official))
    with pytest.raises(ValueError, match="missing municipality, sex or year"):
        source.compute()


def test_publication_uses_only_official_aggregates_and_census(tmp_path):
    import shutil

    source, site, clean = prepared_source(tmp_path)
    shutil.rmtree(clean / "months")
    (clean / "legacy.parquet").unlink()
    (clean / "legacy.json").unlink()
    source.compute()
    source.validate()
    source.export()
    layer = json.loads((site / "map/hpv/all.json").read_text())
    assert layer["municipalities"]["110001"]["value"] == 100 / 60
    assert "audit_last_month" not in layer["period"]
    assert not (clean / "audit.json").exists()
    manifest = json.loads((site / "manifest.json").read_text())
    assert manifest["sources"]["hpv"]["files"] == ["official.json", "census.parquet"]


def test_indicator_clean_does_not_run_optional_patient_audit(tmp_path):
    raw = tmp_path / "raw"
    raw.mkdir()
    # An interrupted optional audit must not break the official aggregate flow.
    (raw / "vacinacao_jan_2020_csv.zip").write_bytes(b"incomplete audit download")
    HpvSource(raw_dir=raw, clean_dir=tmp_path / "clean").clean()
    assert (raw / "vacinacao_jan_2020_csv.zip").exists()


def test_audit_command_reconstructs_locally_without_changing_official_publication(
    tmp_path, monkeypatch
):
    from functools import partial

    from pipeline.cli import main

    source, site, clean = prepared_source(tmp_path)
    source.compute()
    source.export()
    previous = {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")}
    computed = (clean / "computed.json").read_bytes()
    monkeypatch.setattr(
        "pipeline.commands.hpv_audit.HpvAudit",
        partial(HpvAudit, clean_dir=clean, years=(2020, 2021)),
    )

    assert main(["hpv-audit", "--step", "compute"], []) == 0
    audit = json.loads((clean / "audit.json").read_text())
    assert audit == {
        "records": [
            {"municipality": "110001", "sex": sex, "year": year, "vaccinated": 1}
            for sex in ("F", "M")
            for year in (2020, 2021)
        ]
    }
    assert (clean / "computed.json").read_bytes() == computed
    assert {p.relative_to(site): p.read_bytes() for p in site.rglob("*.json")} == previous
    assert main(["hpv-audit", "--step", "compute", "--year", "2020"], []) == 1


def test_export_preserves_other_profile_indicators_and_source_metadata(tmp_path):
    source, site, _ = prepared_source(tmp_path)
    (site / "profiles").mkdir()
    (site / "profiles/RO.json").write_text(
        json.dumps(
            {
                "uf": "RO",
                "indicators": {"sentinel": {"all": {"value": 42}}},
                "municipalities": {"110001": {"name": "Preservado"}},
            }
        )
    )
    (site / "manifest.json").write_text(
        json.dumps(
            {
                "sources": {"sentinel": {"extracted_at": "2026-10-01"}},
                "indicators": {"sentinel": {"all": {"latest": 2025}}},
            }
        )
    )
    source.compute()
    source.export()
    profile = json.loads((site / "profiles/RO.json").read_text())
    assert profile["indicators"]["sentinel"] == {"all": {"value": 42}}
    assert profile["municipalities"] == {"110001": {"name": "Preservado"}}
    manifest = json.loads((site / "manifest.json").read_text())
    assert manifest["sources"]["sentinel"] == {"extracted_at": "2026-10-01"}
    assert manifest["indicators"]["sentinel"] == {"all": {"latest": 2025}}
