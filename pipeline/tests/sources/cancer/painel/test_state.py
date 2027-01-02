"""Treatment state reproduces its contract without raw inputs or network."""

import json
import shutil
import socket
import tarfile
from pathlib import Path

import pytest

from pipeline.cli import main
from pipeline.sources.registry import create_sources
from pipeline.tests.helpers import documents
from pipeline.tests.sources.cancer.painel.helpers import YEARS, prepare, tabnet_page

FIXTURES = Path(__file__).parent / "fixtures"


def test_public_state_flow_reproduces_independent_treatment_contract(tmp_path, monkeypatch):
    raw, clean, site = prepare(tmp_path, monkeypatch)
    # Cached pages can change later; only the pages preserved by clean belong to this state.
    for page in (raw / "tabnet").rglob("*.html"):
        page.write_text("later cache contents")
    (raw / "tabnet/1999.html").write_text("unrelated page")
    (raw / "patients.csv").write_text("private extract")
    (clean / "cancer/hpv/months").mkdir(parents=True)
    (clean / "cancer/hpv/months/patients.parquet").write_bytes(b"private audit")
    assets = tmp_path / "assets"
    assert (
        main(
            [
                "export-release",
                "--data-dir",
                str(site),
                "--state-dir",
                str(clean),
                "--output",
                str(assets),
            ],
            [],
        )
        == 0
    )
    with tarfile.open(assets / "state-cancer-painel.tar.gz") as archive:
        pages = {m.name for m in archive.getmembers() if m.isfile() and m.name.endswith(".html")}
        assert pages == {
            f"cancer/painel/tabnet/{folder}{year}.html"
            for folder in ("", "chemo_radio/")
            for year in YEARS
        }
        assert not any(
            "patients" in m.name or m.name.endswith(".dbc") for m in archive.getmembers()
        )
    shutil.rmtree(tmp_path / "original")

    def deny_network(*args, **kwargs):
        pytest.fail("restored treatment must not access the network")

    monkeypatch.setattr(socket, "create_connection", deny_network)
    monkeypatch.setattr(socket.socket, "connect", deny_network)
    restored = tmp_path / "researcher/clean"
    produced = tmp_path / "researcher/dados"
    assert main(["restore-state", "--assets", str(assets), "--output", str(restored)], []) == 0
    assert main(["restore-release", "--assets", str(assets), "--output", str(produced)], []) == 0
    assert not (restored / "cancer/hpv/months").exists()
    sources = create_sources(restored, produced)
    for step in ("compute", "validate", "export"):
        assert main(["run", "--source", "cancer/painel", "--step", step], sources) == 0
    expected = json.loads((FIXTURES / "painel-contract.json").read_text())
    actual = documents(produced)
    # Code identity legitimately changes as this regression test is committed.
    assert actual["manifest.json"]["pipeline_version"]
    actual["manifest.json"]["pipeline_version"] = expected["manifest.json"]["pipeline_version"]
    assert json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True)


@pytest.mark.parametrize("folder", ["", "chemo_radio"])
@pytest.mark.parametrize("page", [None, "not a TabNet page", "empty", "mismatch"])
def test_invalid_state_page_blocks_validation_and_preserves_contract(
    tmp_path, monkeypatch, folder, page
):
    _, clean, site = prepare(tmp_path, monkeypatch)
    before = documents(site)
    path = clean / "cancer/painel/tabnet" / folder / "2020.html"
    if page is None:
        path.unlink()
    elif page == "empty":
        path.write_text(tabnet_page({}))
    elif page == "mismatch":
        path.write_text(tabnet_page({"11 Rondônia": (1, 0, 999, 0)}))
    else:
        path.write_text(page)
    # The original raw pages remain valid; no fallback may hide a damaged state.
    sources = create_sources(clean, site)
    for step in ("validate", "export"):
        assert main(["run", "--source", "cancer/painel", "--step", step], sources) == 1
    assert documents(site) == before


def test_update_snapshot_isolates_treatment_pages_and_failure_preserves_previous_state(
    tmp_path, monkeypatch
):
    _, clean, site = prepare(tmp_path, monkeypatch)
    before_site = documents(site)
    before_state = {p.relative_to(clean): p.read_bytes() for p in clean.rglob("*") if p.is_file()}
    proposal = tmp_path / "proposal"
    assert (
        main(
            [
                "update",
                "--source",
                "cancer/inca",
                "--data-dir",
                str(site),
                "--clean-dir",
                str(clean),
                "--output",
                str(proposal),
            ],
            [],
        )
        == 0
    )
    assert (proposal / "clean/cancer/painel/tabnet/2020.html").read_bytes() == before_state[
        Path("cancer/painel/tabnet/2020.html")
    ]
    (clean / "cancer/painel/tabnet/2020.html").write_text("changed original state")
    sources = create_sources(proposal / "clean", proposal / "dados")
    for step in ("compute", "validate", "export"):
        assert main(["run", "--source", "cancer/painel", "--step", step], sources) == 0
    assert documents(site) == before_site

    def unavailable_ftp(directory):
        raise OSError("fixture: DATASUS is unavailable")

    monkeypatch.setattr("pipeline.sources.cancer.painel.download.list_ftp", unavailable_ftp)
    failed = tmp_path / "failed"
    assert (
        main(
            [
                "update",
                "--source",
                "cancer/painel",
                "--data-dir",
                str(proposal / "dados"),
                "--clean-dir",
                str(proposal / "clean"),
                "--output",
                str(failed),
            ],
            [],
        )
        == 1
    )
    report = json.loads((failed / "update.json").read_text())
    assert report["successful"] == []
    assert report["failures"][0]["sources"] == ["cancer/painel"]
    assert "painel: download failed" in report["failures"][0]["error"]
    assert documents(failed / "dados") == documents(proposal / "dados")
    for directory in (failed / "clean", proposal / "clean"):
        assert {
            p.relative_to(directory): p.read_bytes() for p in directory.rglob("*") if p.is_file()
        } == before_state


def test_treatment_state_asset_respects_size_limit(tmp_path, monkeypatch):
    _, clean, site = prepare(tmp_path, monkeypatch)
    monkeypatch.setattr("pipeline.commands.release.MAX_ASSET_BYTES", 1)
    assert (
        main(
            [
                "export-release",
                "--data-dir",
                str(site),
                "--state-dir",
                str(clean),
                "--output",
                str(tmp_path / "assets"),
            ],
            [],
        )
        == 1
    )
