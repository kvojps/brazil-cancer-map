import json
import struct

import duckdb
import pytest

from pipeline.sources.cancer.sim import SimSource
from pipeline.tests.sources.cancer.sim.helpers import YEARS, fixture_source, write_dbf


def test_source_standardizes_before_region_cascade_and_exports_without_status(
    tmp_path, monkeypatch
):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    source.clean()
    source.compute()
    source.export()
    layer = json.loads((site / "map/mortality/breast.json").read_text())
    # All 100 deaths are female aged 50: 100 / 5000 women × Segi weight 5000 = 100 per 100,000.
    assert layer["municipalities"]["261160"]["value"] == pytest.approx(100)
    assert layer["municipalities"]["260005"]["value"] == pytest.approx(50)
    assert layer["municipalities"]["260005"]["origin"] == "immediate_region"
    assert layer["municipalities"]["260020"]["origin"] == "insufficient"
    assert layer["has_status"] is False
    assert layer["reference"] is None
    assert layer["municipalities"]["261160"]["status"] is None
    assert layer["period"]["trend"] == [2016, 2025]
    profile = json.loads((site / "profiles/PE.json").read_text())["indicators"]["mortality"][
        "breast"
    ]
    assert profile["national_trend"] == "stable"
    assert len(profile["series"]["municipality:261160"]) == 12
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT cancer_type, age_group, sum(deaths) FROM read_parquet(?) "
            "WHERE year=2022 GROUP BY ALL",
            [str(clean / "deaths.parquet")],
        ).fetchall()
    assert ("cervix", -1, 1) in rows
    assert ("cervix", 0, 1) in rows
    assert ("cervix", 80, 1) in rows
    assert sum(n for kind, _, n in rows if kind == "all") == 104
    extract = json.loads((clean / "extract.json").read_text())
    assert list(extract) == ["extracted_at", "files"]
    assert extract["files"] == [f"DOBR{year}.dbc" for year in YEARS]
    published = json.loads((site / "manifest.json").read_text())["sources"]["sim"]
    assert list(published.items()) == [
        ("name", "SIM (DATASUS/Ministério da Saúde)"),
        *extract.items(),
    ]


@pytest.mark.parametrize("field,value", [("deaths", 99), ("rate", 40)])
def test_atlas_mismatch_blocks_export_and_preserves_published_data(
    tmp_path, monkeypatch, field, value
):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    source.clean()
    source.compute()
    source.export()
    published = (site / "map/mortality/breast.json").read_bytes()
    reference = tmp_path / "atlas.json"
    checks = json.loads(reference.read_text())
    checks["checks"][0][field] = value
    reference.write_text(json.dumps(checks))
    with pytest.raises(ValueError, match="differs from Atlas"):
        source.export()
    assert (site / "map/mortality/breast.json").read_bytes() == published


def test_download_only_fetches_consolidated_national_files_and_reuses_cache(tmp_path):
    from pipeline.shared.download import RemoteInfo

    class Transport:
        urls: list[str] = []

        def head(self, url):
            return RemoteInfo(size=3, modified=1000)

        def get(self, url, dest):
            self.urls.append(url)
            dest.write_bytes(b"dbc")

    transport = Transport()
    source = SimSource(raw_dir=tmp_path, transport=transport)
    source.download()
    source.download()
    assert [url.rsplit("/", 1)[1] for url in transport.urls] == [f"DOBR{y}.dbc" for y in YEARS]
    assert all("/DORES/" in url for url in transport.urls)


def test_trend_uses_population_offset_and_decreasing_mortality_is_improving(tmp_path, monkeypatch):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    path = tmp_path / "population.parquet"
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE growing AS SELECT * REPLACE "
            "(CAST(population * pow(1.10, year-2014) AS BIGINT) AS population) "
            "FROM read_parquet(?)",
            [str(path)],
        )
        db.execute("COPY growing TO ? (FORMAT PARQUET)", [str(path)])
    source.clean()
    source.compute()
    data = json.loads((clean / "computed.json").read_text())["breast"]
    assert data["municipalities"]["261160"]["trend"] == "improving"
    assert data["national_trend"] == "improving"
    assert data["municipalities"]["260005"]["trend"] == "improving"


def test_population_fallback_uses_the_same_ten_year_window_for_cascade_and_trend(
    tmp_path, monkeypatch
):
    # 29 + nine years × 19 = 200: the municipality meets the 20/year minimum.
    annual_deaths = {year: 29 if year == 2015 else 19 for year in YEARS}
    source, clean, site = fixture_source(tmp_path, monkeypatch, annual_deaths=annual_deaths)
    path = tmp_path / "population.parquet"
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE available AS SELECT * FROM read_parquet(?) WHERE year < 2025", [str(path)]
        )
        db.execute("COPY available TO ? (FORMAT PARQUET)", [str(path)])
    source.clean()
    source.compute()
    data = json.loads((clean / "computed.json").read_text())["breast"]
    assert data["period"]["trend"] == [2015, 2024]
    assert data["period"]["provisional"] == [2025]
    assert data["municipalities"]["261160"]["origin"] == "municipality"


def test_published_rate_is_that_of_the_last_consolidated_year(tmp_path, monkeypatch):
    annual_deaths = {year: 60 if year == 2025 else 100 for year in YEARS}
    source, _, site = fixture_source(tmp_path, monkeypatch, annual_deaths=annual_deaths)
    source.clean()
    source.compute()
    source.export()
    layer = json.loads((site / "map/mortality/breast.json").read_text())
    # 60 / 5000 women aged 50 to 54 × Segi weight 5000 = 60 per 100,000.
    assert layer["municipalities"]["261160"]["value"] == pytest.approx(60)
    assert layer["period"] == {
        "first_year": 2014,
        "last_year": 2025,
        "latest": 2025,
        "trend": [2016, 2025],
        "provisional": [],
    }
    assert "2014–2025" in layer["source"]["period"]


def test_clean_matches_cancer_definitions_and_sex_and_excludes_fetal_deaths(tmp_path, monkeypatch):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    cases = [
        ("C50", "2"),
        ("C50", "1"),
        ("C53", "2"),
        ("C53", "1"),
        ("C61", "1"),
        ("C61", "2"),
        ("C33", "1"),
        ("C34", "2"),
        ("C18", "1"),
        ("C19", "2"),
        ("C20", "1"),
        ("C21", "2"),
        ("C26", "1"),
        ("C44", "1"),
        ("C73", "1"),
        ("C76", "2"),
        ("C97", "1"),
        ("D00", "2"),
        ("C55", "2"),
        ("C1X", "1"),
    ]

    def records(year):
        if year != 2014:
            return
        for cause, sex in cases:
            yield {
                "CODMUNRES": "261160",
                "CAUSABAS": cause + "9",
                "SEXO": sex,
                "IDADE": "450",
                "DTOBITO": "01012014",
                "TIPOBITO": "2",
            }
        yield {
            "CODMUNRES": "261160",
            "CAUSABAS": "C509",
            "SEXO": "2",
            "IDADE": "450",
            "DTOBITO": "01012014",
            "TIPOBITO": "1",
        }

    for year in YEARS:
        write_dbf(tmp_path / "raw" / f"DOBR{year}.dbc", records(year))
    source.clean()
    with duckdb.connect() as db:
        counts = dict(
            db.execute(
                "SELECT cancer_type,sum(deaths) FROM read_parquet(?) GROUP BY cancer_type",
                [str(clean / "deaths.parquet")],
            ).fetchall()
        )
    assert counts == {
        "all": 17,
        "breast": 1,
        "cervix": 2,
        "prostate": 1,
        "lung": 2,
        "colorectal": 4,
    }


def test_clean_reads_projected_dbf_fields_with_unrelated_columns_and_deleted_rows(
    tmp_path, monkeypatch
):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    fields = [
        ("UNUSED", 20),
        ("CAUSABAS", 4),
        ("CODMUNRES", 6),
        ("SEXO", 1),
        ("IDADE", 3),
        ("DTOBITO", 8),
        ("TIPOBITO", 1),
    ]
    for year in YEARS:
        header = bytearray(32)
        header[0] = 3
        record_length = 1 + sum(width for _, width in fields)
        struct.pack_into("<IHH", header, 4, 2, 32 + 32 * len(fields) + 1, record_length)
        body = bytes(header)
        for name, width in fields:
            descriptor = bytearray(32)
            descriptor[: len(name)] = name.encode()
            descriptor[11], descriptor[16] = ord("C"), width
            body += descriptor
        values = ("unused", "C509", "261160", "2", "450", f"0101{year}", "2")
        record = b"".join(
            value.encode().ljust(width) for value, (_, width) in zip(values, fields, strict=True)
        )
        (tmp_path / "raw" / f"DOBR{year}.dbc").write_bytes(
            body + b"\r " + record + b"*" + record + b"\x1a"
        )
    source.clean()
    with duckdb.connect() as db:
        counts = dict(
            db.execute(
                "SELECT cancer_type,sum(deaths) FROM read_parquet(?) GROUP BY cancer_type",
                [str(clean / "deaths.parquet")],
            ).fetchall()
        )
    assert counts == {"all": 12, "breast": 12}


def test_atlas_tolerance_is_relative_to_the_official_rate(tmp_path, monkeypatch):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    source.clean()
    source.compute()
    path = tmp_path / "atlas.json"
    reference = json.loads(path.read_text())
    reference["checks"][0]["rate"] /= 1.0305  # Computed rate is 3.05% above the official reference.
    path.write_text(json.dumps(reference))
    with pytest.raises(ValueError, match="differs from Atlas"):
        source.validate()


def uterus_records(tmp_path, cells):
    for year in YEARS:
        records: list[dict[str, str]] = []
        for code, cause, age, count in cells:
            records.extend(
                {
                    "CODMUNRES": code,
                    "CAUSABAS": cause,
                    "SEXO": "2",
                    "IDADE": age,
                    "DTOBITO": f"0101{year}",
                    "TIPOBITO": "2",
                }
                for _ in range(count)
            )
        write_dbf(tmp_path / "raw" / f"DOBR{year}.dbc", records)


def test_clean_redistributes_by_residence_state_year_and_age_without_rounding(
    tmp_path, monkeypatch
):
    source, clean, _ = fixture_source(tmp_path, monkeypatch)
    uterus_records(
        tmp_path,
        [
            ("261160", "C539", "450", 2),
            ("260005", "C549", "450", 1),
            ("260020", "C559", "450", 1),
            ("260020", "C559", "460", 1),
            ("261160", "C549", "460", 1),
        ],
    )
    source.clean()
    with duckdb.connect() as db:
        rows = db.execute(
            "SELECT municipality, age_group, deaths FROM read_parquet(?) "
            "WHERE year=2022 AND cancer_type='cervix' ORDER BY 1,2",
            [str(clean / "deaths.parquet")],
        ).fetchall()
        total = db.execute(
            "SELECT sum(deaths) FROM read_parquet(?) WHERE year=2022 AND cancer_type='all'",
            [str(clean / "deaths.parquet")],
        ).fetchall()[0][0]
    assert rows == [("260020", 50, pytest.approx(2 / 3)), ("260020", 60, 0), ("261160", 50, 2)]
    assert total == 6
    audit = json.loads((clean / "c55-adjustment.json").read_text())
    cell = next(
        c
        for c in audit["cells"]
        if c["year"] == 2022 and c["municipality"] == "260020" and c["age_group"] == 50
    )
    assert cell["c54_adjusted"] == pytest.approx(1 / 3)
    assert cell["proportion_source"] == "uf"


def test_clean_falls_back_to_national_proportion_at_the_same_age_and_year(tmp_path, monkeypatch):
    source, clean, _ = fixture_source(tmp_path, monkeypatch)
    uterus_records(
        tmp_path,
        [
            ("261160", "C559", "450", 3),
            ("355030", "C539", "450", 1),
            ("355030", "C549", "450", 3),
            ("261160", "C539", "460", 10),
        ],
    )
    source.clean()
    audit = json.loads((clean / "c55-adjustment.json").read_text())
    cell = next(
        c
        for c in audit["cells"]
        if c["year"] == 2022 and c["municipality"] == "261160" and c["age_group"] == 50
    )
    assert cell["proportion_source"] == "national"
    assert cell["c53_adjusted"] == 0.75
    assert cell["c54_adjusted"] == 2.25


def test_uncalculable_adjustment_is_flagged_in_map_and_profile_and_not_fitted(
    tmp_path, monkeypatch
):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    uterus_records(tmp_path, [("261160", "C559", "450", 30), ("261160", "C539", "460", 30)])
    source.clean()
    source.compute()
    # This fixture's external reference checks breast, which has no deaths here.
    (tmp_path / "atlas.json").write_text(
        json.dumps(
            {
                "source": "https://mortalidade.inca.gov.br/",
                "checks": [
                    {"year": 2022, "cancer_type": "breast", "area": "BR", "deaths": 0, "rate": 0}
                ],
            }
        )
    )
    source.export()
    layer = json.loads((site / "map/mortality/cervix.json").read_text())
    entry = layer["municipalities"]["261160"]
    assert entry["adjustment_note"] == "ajuste não calculável"
    assert entry["trend"] is None
    assert entry["value"] is None
    profile = json.loads((site / "profiles/PE.json").read_text())["indicators"]["mortality"][
        "cervix"
    ]
    assert profile["municipalities"]["261160"]["adjustment_note"] == "ajuste não calculável"
    assert all(point["value"] is None for point in profile["series"]["municipality:261160"])
    assert profile["national_trend"] is None


def test_adjusted_series_validates_against_unadjusted_atlas_and_records_full_check(
    tmp_path, monkeypatch
):
    source, clean, _ = fixture_source(tmp_path, monkeypatch)
    uterus_records(
        tmp_path,
        [
            ("261160", "C539", "450", 30),
            ("261160", "C549", "450", 10),
            ("261160", "C559", "450", 20),
        ],
    )
    source.clean()
    source.compute()
    (tmp_path / "atlas.json").write_text(
        json.dumps(
            {
                "source": "https://mortalidade.inca.gov.br/",
                "checks": [
                    {"year": 2022, "cancer_type": "cervix", "area": "BR", "deaths": 30, "rate": 10}
                ],
            }
        )
    )
    source.validate()
    report = json.loads((clean / "c55-validation.json").read_text())
    assert report["passed"] is True
    assert report["years"] == list(YEARS)
    assert report["uncalculable_cells"] == 0
    data = json.loads((clean / "computed.json").read_text())["cervix"]
    assert data["municipalities"]["261160"]["value"] == pytest.approx(45)
    data["series"]["municipality:261160"][0]["value"] = None
    computed = json.loads((clean / "computed.json").read_text())
    computed["cervix"] = data
    (clean / "computed.json").write_text(json.dumps(computed))
    with pytest.raises(ValueError, match="C55"):
        source.validate()
    assert json.loads((clean / "c55-validation.json").read_text())["passed"] is False


@pytest.mark.parametrize("field", ["year", "value"])
@pytest.mark.parametrize("step", ["validate", "export"])
def test_series_point_without_a_field_replaces_the_c55_report_that_passed(
    tmp_path, monkeypatch, step, field
):
    source, clean, site = fixture_source(tmp_path, monkeypatch)
    source.clean()
    source.compute()
    source.validate()
    computed = json.loads((clean / "computed.json").read_text())
    del computed["cervix"]["series"]["BR"][0][field]
    (clean / "computed.json").write_text(json.dumps(computed))
    with pytest.raises(ValueError, match=f"C55 validation failed: '{field}'"):
        getattr(source, step)()
    report = json.loads((clean / "c55-validation.json").read_text())
    assert report == {"passed": False, "years": list(YEARS), "error": f"'{field}'"}
    assert not (site / "manifest.json").exists()


@pytest.mark.parametrize("unavailable_year", [2014, 2015, 2025])
def test_uncalculable_year_outside_fitting_window_keeps_valid_trend(
    tmp_path, monkeypatch, unavailable_year
):
    source, clean, _ = fixture_source(tmp_path, monkeypatch)
    uterus_records(tmp_path, [("261160", "C539", "450", 20), ("261160", "C559", "450", 10)])
    write_dbf(
        tmp_path / "raw" / f"DOBR{unavailable_year}.dbc",
        [
            {
                "CODMUNRES": "261160",
                "CAUSABAS": "C559",
                "SEXO": "2",
                "IDADE": "450",
                "DTOBITO": f"0101{unavailable_year}",
                "TIPOBITO": "2",
            }
        ],
    )
    if unavailable_year == 2025:
        population = tmp_path / "population.parquet"
        with duckdb.connect() as db:
            db.execute(
                "CREATE TABLE available AS SELECT * FROM read_parquet(?) WHERE year < 2025",
                [str(population)],
            )
            db.execute("COPY available TO ? (FORMAT PARQUET)", [str(population)])
    source.clean()
    source.compute()
    data = json.loads((clean / "computed.json").read_text())["cervix"]
    entry = data["municipalities"]["261160"]
    assert entry["adjustment_note"] == "ajuste não calculável"
    assert entry["trend"] == "stable"
    assert entry["value"] == pytest.approx(30)
    assert data["national_trend"] == "stable"
    assert (
        next(p for p in data["series"]["municipality:261160"] if p["year"] == unavailable_year)[
            "value"
        ]
        is None
    )
