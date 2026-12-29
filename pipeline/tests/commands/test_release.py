"""Open data can rebuild the published contract without source inputs."""

import csv
import json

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
        "municipalities.json": [{"code": "120001", "name": "Acrelândia"}],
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
    (clean / "hpv/months/2020").mkdir(parents=True)
    (clean / "hpv/official.json").write_text('{"years":[2020]}')
    (clean / "hpv/census.parquet").write_bytes(b"census fixture")
    (clean / "hpv/months/2020/01.parquet").write_bytes(b"patient fixture")
    (clean / "hpv/audit.json").write_text('{"records":[]}')
    (clean / "popsvs").mkdir()
    (clean / "popsvs/population.parquet").write_bytes(b"population fixture")
    assets = export_state(clean, tmp_path / "assets")
    restored = tmp_path / "restored"
    restore_state(tmp_path / "assets", restored)
    assert {asset.name for asset in assets} == {"state-hpv.tar.gz", "state-popsvs.tar.gz"}
    assert (restored / "hpv/official.json").read_text() == '{"years":[2020]}'
    assert (restored / "popsvs/population.parquet").read_bytes() == b"population fixture"
    assert not (restored / "hpv/months").exists()
    assert not (restored / "hpv/audit.json").exists()
