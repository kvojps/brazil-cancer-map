"""Open data can rebuild the published contract without source inputs."""

import csv
import json

import duckdb
import pytest

from pipeline.commands.release import export_release, restore_release


@pytest.mark.parametrize("format", ["csv", "parquet"])
def test_release_rebuilds_every_contract_file_with_source_and_period(tmp_path, format):
    original = tmp_path / "original"
    (original / "profiles").mkdir(parents=True)
    source = {
        "name": "Original source",
        "url": "https://example.org",
        "conditions": "Cite original source",
    }
    block = {
        "source": source,
        "period": {"first_year": 2020, "last_year": 2024},
        "municipalities": {"120001": {"value": 45.5, "trend": None}},
        "series": [{"year": 2020, "value": 0}],
        "empty": [],
    }
    documents = {
        "manifest.json": {"indicators": {"example": {"all": block["period"]}}},
        "profiles/AC.json": {"uf": "AC", "indicators": {"example": {"all": block}}},
        "municipalities.topojson": {"type": "Topology", "arcs": [[[0, 1], [-1, 2]]]},
        "municipalities.json": {
            "municipalities": [{"code": "120001", "uf": "AC", "immediate_region": "120001"}]
        },
    }
    for name, document in documents.items():
        (original / name).write_text(json.dumps(document))
    assets = export_release(original, tmp_path / "release")
    assert {p.name for p in assets} == {
        "example.csv",
        "example.parquet",
        "contract.csv",
        "contract.parquet",
    }
    with (tmp_path / "release/example.csv").open() as stream:
        row = next(csv.DictReader(stream))
    assert "Original source" in row["source"]
    assert "2024" in row["period"]
    assert "Cite original source" in row["conditions"]
    assert "fontes originais" in row["citation"]
    restored = tmp_path / "restored"
    restore_release(tmp_path / "release", restored, format=format)
    assert {
        str(p.relative_to(restored)): json.loads(p.read_text())
        for p in restored.rglob("*")
        if p.is_file()
    } == documents


@pytest.mark.parametrize("format", ["csv", "parquet"])
def test_treatment_flow_has_its_own_table_with_source_period_and_conditions(tmp_path, format):
    original = tmp_path / "original"
    (original / "treatment_flow").mkdir(parents=True)
    period = {"value_years": [2022, 2024], "value_cases": "chemo_radio"}
    destination = {"municipality": "120040", "percent": 91}
    flow = {
        "cancer_type": "all",
        "period": period,
        "source": {
            "name": "Painel-Oncologia",
            "url": "https://example.org",
            "conditions": "Cite DATASUS",
        },
        "municipalities": {
            "120040": {"origin": "municipality", "destinations": [destination], "others": None},
            "120001": {"origin": "immediate_region", "immediate_region": "120001"},
            "120005": {"origin": "insufficient"},
        },
        "immediate_regions": {
            "120001": {
                "destinations": [{**destination, "on_national_map": True}],
                "others": {"less_than": 4},
            }
        },
    }
    documents = {
        "manifest.json": {"indicators": {"treatment_flow": {"all": period, "lung": period}}},
        "treatment_flow/all.json": flow,
        "treatment_flow/lung.json": {**flow, "cancer_type": "lung"},
    }
    for name, document in documents.items():
        (original / name).write_text(json.dumps(document))

    assets = export_release(original, tmp_path / "release")

    assert {p.name for p in assets} == {
        "contract.csv",
        "contract.parquet",
        "treatment_flow.csv",
        "treatment_flow.parquet",
    }
    with (tmp_path / "release/treatment_flow.csv").open() as stream:
        rows = list(csv.DictReader(stream))
    assert {row["file"] for row in rows} == {"treatment_flow/all.json", "treatment_flow/lung.json"}
    assert json.loads(rows[0]["source"])["name"] == "Painel-Oncologia"
    assert json.loads(rows[0]["period"]) == period
    assert rows[0]["conditions"] == "Cite DATASUS"
    assert "fontes originais" in rows[0]["citation"]
    restored = tmp_path / "restored"
    restore_release(tmp_path / "release", restored, format=format)
    assert {
        str(p.relative_to(restored)): json.loads(p.read_text())
        for p in restored.rglob("*")
        if p.is_file()
    } == documents


def test_the_nearest_services_have_their_own_table_with_a_row_for_each_municipality(tmp_path):
    original = tmp_path / "original"
    original.mkdir()
    nearest = {"distance_km": 50.004, "up_to_50_km": False, "radiotherapy_distance_km": 88.2}
    document = {
        "source": {"name": "CNES", "url": "https://example.org", "conditions": "Cite DATASUS"},
        "period": "202609",
        "extracted_at": "2026-11-03",
        "municipalities_with_service": ["261160"],
        "municipalities": {"261570": nearest},
    }
    (original / "manifest.json").write_text("{}")
    (original / "nearest_services.json").write_text(json.dumps(document))

    export_release(original, tmp_path / "release")

    with (tmp_path / "release/nearest_services.csv").open() as stream:
        rows = list(csv.DictReader(stream))
    assert json.loads(rows[0]["source"])["name"] == "CNES"
    assert json.loads(rows[0]["period"]) == "202609"
    values = {row["path"]: json.loads(row["value"]) for row in rows}
    assert values['["municipalities", "261570"]'] == nearest
    assert values['["municipalities_with_service"]'] == ["261160"]


@pytest.mark.parametrize("format", ["csv", "parquet"])
def test_the_tables_alone_repeat_the_filters_by_distance_uf_and_missing_service(tmp_path, format):
    original = tmp_path / "original"
    (original / "treatment_flow").mkdir(parents=True)
    # Recife has data of its own; Triunfo and Princesa Isabel show their regions. The region of
    # Triunfo has the code of a municipality of another UF.
    listing = [
        {"code": "261160", "name": "Recife", "uf": "PE", "immediate_region": "260001"},
        {"code": "261570", "name": "Triunfo", "uf": "PE", "immediate_region": "250010"},
        {"code": "251230", "name": "Princesa Isabel", "uf": "PB", "immediate_region": "250007"},
        {"code": "250010", "name": "Água Branca", "uf": "PB", "immediate_region": "250007"},
    ]
    far = {"typical_distance_km": 130.5, "distance_band": "from_100_to_200"}
    documents = {
        "manifest.json": {},
        "municipalities.json": {"municipalities": listing},
        "treatment_flow/all.json": {
            "municipalities": {
                "261160": {"typical_distance_km": 0, "distance_band": "up_to_50", "others": {}},
                "261570": {"origin": "immediate_region", "immediate_region": "250010"},
                "251230": {"origin": "immediate_region", "immediate_region": "250007"},
                "250010": {"origin": "insufficient"},
            },
            "immediate_regions": {"250010": {**far, "others": {}}, "250007": {**far, "others": {}}},
        },
        "nearest_services.json": {
            "municipalities": {
                "261160": {"distance_km": 0, "up_to_50_km": True},
                "261570": {"distance_km": 50.004, "up_to_50_km": False},
                "251230": {"distance_km": 70.1, "up_to_50_km": False},
                "250010": {"distance_km": 80.2, "up_to_50_km": False},
            }
        },
    }
    for name, document in documents.items():
        (original / name).write_text(json.dumps(document))
    assets = tmp_path / "release"
    export_release(original, assets)

    query = f"""
        WITH flow AS (
            SELECT uf, path->>0 AS level, path->>1 AS code, path->>2 AS field, value
            FROM '{assets}/treatment_flow.{format}'
            WHERE file = 'treatment_flow/all.json'
        ), bands AS (
            SELECT level, code, value->>'$' AS band FROM flow WHERE field = 'distance_band'
        ), shown AS (
            SELECT code, band FROM bands WHERE level = 'municipalities'
            UNION ALL
            SELECT flow.code, band FROM flow JOIN bands
            ON bands.level = 'immediate_regions' AND bands.code = value->>'immediate_region'
            WHERE flow.level = 'municipalities' AND field IS NULL
        )
        SELECT code FROM shown JOIN '{assets}/nearest_services.{format}' AS nearest
        ON nearest.path->>0 = 'municipalities' AND nearest.path->>1 = code
        WHERE uf = 'PE' AND band = 'from_100_to_200' AND value->>'up_to_50_km' = 'false'
    """
    with duckdb.connect() as db:
        assert db.execute(query).fetchall() == [("261570",)]
        regions = db.execute(
            f"SELECT DISTINCT path->>1, uf FROM '{assets}/treatment_flow.{format}'"
            " WHERE path->>0 = 'immediate_regions' ORDER BY ALL"
        ).fetchall()
    assert regions == [("250007", "PB"), ("250010", "PE")]


def test_the_open_displacement_has_percentages_distances_and_bands_and_no_count(tmp_path):
    from pipeline.paths import SITE_DATA_DIR

    export_release(SITE_DATA_DIR, tmp_path)

    with duckdb.connect() as db:
        rows = db.execute(
            f"""SELECT path->>-1, value FROM '{tmp_path}/treatment_flow.parquet'
                WHERE path->>0 IN ('municipalities', 'immediate_regions')
                UNION ALL SELECT 'service', value FROM '{tmp_path}/nearest_services.parquet'
                WHERE path->>0 = 'municipalities'"""
        ).fetchall()
    numbers = set()
    for field, text in rows:
        value = json.loads(text)
        records = value if isinstance(value, list) else [value]
        for record in records:
            fields = record if isinstance(record, dict) else {field: record}
            numbers |= {k for k, v in fields.items() if type(v) in (int, float)}
    assert numbers == {
        "percent",
        "less_than",
        "distance_km",
        "typical_distance_km",
        "radiotherapy_distance_km",
    }


def test_cli_publishes_versioned_assets_and_rejects_oversized_files(tmp_path, monkeypatch):
    from pipeline.cli import main
    from pipeline.commands.release import publish_release

    data = tmp_path / "data"
    data.mkdir()
    (data / "manifest.json").write_text('{"sources":{},"indicators":{}}')
    commands = []
    monkeypatch.setattr("subprocess.run", lambda command, **kwargs: commands.append(command))
    assert (
        main(
            [
                "release",
                "data-2026-11",
                "--data-dir",
                str(data),
                "--output",
                str(tmp_path / "assets"),
                "--repository",
                "owner/repo",
            ],
            [],
        )
        == 0
    )
    (command,) = commands
    assert command[:4] == ["gh", "release", "create", "data-2026-11"]
    assert "--latest" in command
    assert str(tmp_path / "assets/contract.csv") in command
    assert str(tmp_path / "assets/contract.parquet") in command
    large = tmp_path / "large.csv"
    monkeypatch.setattr("pipeline.commands.release.MAX_ASSET_BYTES", 2)
    large.write_bytes(b"ab")
    with pytest.raises(ValueError, match="2 GiB"):
        publish_release([large], "data-2026-11", repository="owner/repo")
    assert len(commands) == 1


def test_all_published_indicators_can_rebuild_the_complete_site_contract(tmp_path):
    from pipeline.paths import SITE_DATA_DIR

    assets = tmp_path / "assets"
    export_release(SITE_DATA_DIR, assets)
    original = {
        p.relative_to(SITE_DATA_DIR): json.loads(p.read_text())
        for p in SITE_DATA_DIR.rglob("*")
        if p.suffix in (".json", ".topojson")
    }
    for format in ("csv", "parquet"):
        restored = tmp_path / format
        restore_release(assets, restored, format=format)
        assert {
            p.relative_to(restored): json.loads(p.read_text())
            for p in restored.rglob("*")
            if p.is_file()
        } == original


def test_update_state_roundtrip_excludes_patient_audit(tmp_path):
    from pipeline.commands.release import export_state, restore_state

    clean = tmp_path / "clean"
    (clean / "cancer/hpv/months/2020").mkdir(parents=True)
    (clean / "cancer/hpv/official.json").write_text('{"years":[2020]}')
    (clean / "cancer/hpv/census.parquet").write_bytes(b"census fixture")
    (clean / "cancer/hpv/months/2020/01.parquet").write_bytes(b"patient fixture")
    (clean / "cancer/hpv/audit.json").write_text('{"records":[]}')
    (clean / "common/popsvs").mkdir(parents=True)
    (clean / "common/popsvs/population.parquet").write_bytes(b"population fixture")
    assets = export_state(clean, tmp_path / "assets")
    restored = tmp_path / "restored"
    restore_state(tmp_path / "assets", restored)
    assert {asset.name for asset in assets} == {
        "state-cancer-hpv.tar.gz",
        "state-common-popsvs.tar.gz",
    }
    assert (restored / "cancer/hpv/official.json").read_text() == '{"years":[2020]}'
    assert (restored / "common/popsvs/population.parquet").read_bytes() == b"population fixture"
    assert not (restored / "cancer/hpv/months").exists()
    assert not (restored / "cancer/hpv/audit.json").exists()


def test_state_not_yet_moved_to_the_groups_is_rejected_instead_of_left_out(tmp_path):
    from pipeline.commands.release import export_state
    from pipeline.commands.update import update_sources

    live, clean = tmp_path / "live", tmp_path / "clean"
    live.mkdir()
    (clean / "common/popsvs").mkdir(parents=True)
    (clean / "sim").mkdir()
    (clean / "notes").mkdir()

    with pytest.raises(ValueError, match="without a group in .*: sim; move them"):
        export_state(clean, tmp_path / "assets")
    with pytest.raises(ValueError, match="without a group in .*: sim; move them"):
        update_sources(["cancer/inca"], live, clean, tmp_path / "review")
    assert not (tmp_path / "assets").exists() or not list((tmp_path / "assets").iterdir())
    assert not (tmp_path / "review").exists()


def test_state_keeps_the_group_of_each_source_in_assets_and_restored_folders(tmp_path):
    from pipeline.commands.release import export_state, restore_state

    clean = tmp_path / "clean"
    for folder in ("common/popsvs", "cancer/siscan_cytopathology/exams", "cancer/hpv/months"):
        (clean / folder).mkdir(parents=True)
    (clean / "common/popsvs/population.parquet").write_bytes(b"population")
    (clean / "cancer/siscan_cytopathology/exams/2025.parquet").write_bytes(b"exams")
    (clean / "cancer/hpv/official.json").write_bytes(b"{}")
    (clean / "cancer/hpv/census.parquet").write_bytes(b"census")
    (clean / "cancer/hpv/months/01.parquet").write_bytes(b"patients")
    (clean / "cancer/hpv/audit.json").write_bytes(b"{}")
    (clean / "cancer/notes").mkdir()
    (clean / "cancer/notes/draft.txt").write_bytes(b"not a source")

    assets = export_state(clean, tmp_path / "assets")
    restore_state(tmp_path / "assets", tmp_path / "restored")

    assert {asset.name for asset in assets} == {
        "state-common-popsvs.tar.gz",
        "state-cancer-siscan_cytopathology.tar.gz",
        "state-cancer-hpv.tar.gz",
    }
    restored = tmp_path / "restored"
    assert {
        p.relative_to(restored).as_posix(): p.read_bytes()
        for p in restored.rglob("*")
        if p.is_file()
    } == {
        "common/popsvs/population.parquet": b"population",
        "cancer/siscan_cytopathology/exams/2025.parquet": b"exams",
        "cancer/hpv/official.json": b"{}",
        "cancer/hpv/census.parquet": b"census",
    }


def _pack_state(assets, name, member):
    import io
    import tarfile

    assets.mkdir(exist_ok=True)
    with tarfile.open(assets / name, "w:gz") as archive:
        entry = tarfile.TarInfo(member)
        entry.size = 1
        archive.addfile(entry, io.BytesIO(b"x"))


@pytest.mark.parametrize("source", ["mesh", "sim", "siscan_cytopathology"])
def test_state_of_an_older_release_is_rejected_before_writing(tmp_path, source):
    from pipeline.commands.release import restore_state

    assets = tmp_path / "assets"
    _pack_state(assets, "state-cancer-cnes.tar.gz", "cancer/cnes/extract.json")
    _pack_state(assets, f"state-{source}.tar.gz", f"{source}/extract.json")

    with pytest.raises(ValueError, match="with the code of its version.*docs/reproducibility.md"):
        restore_state(assets, tmp_path / "restored")
    assert not (tmp_path / "restored").exists()


@pytest.mark.parametrize(
    "name,member",
    [
        ("state-cancer-sim.tar.gz", "sim/computed.json"),
        ("state-cancer-sim.tar.gz", "common/popsvs/population.parquet"),
        ("state-cancer-sim.tar.gz", "cancer/cnes/extract.json"),
        ("state-cancer-sim.tar.gz", "cancer/sim/../cnes/extract.json"),
        ("state-cancer-sim.tar.gz", "/cancer/sim/computed.json"),
        ("state-cancer-hpv.tar.gz", "cancer/hpv/audit.json"),
        ("state-cancer-hpv.tar.gz", "cancer/hpv/months/01.parquet"),
    ],
)
def test_state_member_outside_its_source_is_rejected_before_writing(tmp_path, name, member):
    from pipeline.commands.release import restore_state

    _pack_state(tmp_path / "assets", name, member)

    with pytest.raises(ValueError, match="Unsafe state archive member"):
        restore_state(tmp_path / "assets", tmp_path / "restored")
    assert not (tmp_path / "restored").exists()


def test_state_of_an_unknown_source_is_rejected_before_writing(tmp_path):
    from pipeline.commands.release import restore_state

    _pack_state(tmp_path / "assets", "state-cancer-lungs.tar.gz", "cancer/lungs/x")

    with pytest.raises(ValueError, match="Unknown state source"):
        restore_state(tmp_path / "assets", tmp_path / "restored")
    assert not (tmp_path / "restored").exists()
