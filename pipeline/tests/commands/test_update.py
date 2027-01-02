"""Observable update behavior before the module reorganization (#13)."""

import json
from datetime import UTC, datetime

import pytest

from pipeline.cli import main
from pipeline.sources.registry import create_sources
from pipeline.tests.helpers import FakeSource

NAMES = [
    "common/mesh",
    "common/popsvs",
    "cancer/painel",
    "cancer/cnes",
    "cancer/siscan",
    "cancer/siscan_cytopathology",
    "cancer/sim",
    "cancer/hpv",
    "cancer/inca",
    "cancer/vigitel",
]
POPULATION_GROUP = ["common/popsvs", "cancer/siscan", "cancer/siscan_cytopathology", "cancer/sim"]


def files(root):
    return {p.relative_to(root).as_posix(): p.read_bytes() for p in root.rglob("*") if p.is_file()}


class Clock(datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 11, 13, 12, tzinfo=UTC)


@pytest.fixture
def scenario(tmp_path, monkeypatch):
    live, clean, output = (tmp_path / name for name in ("live", "clean", "review"))
    live.mkdir()
    (live / "municipalities.json").write_text('{"municipalities": []}')
    (live / "manifest.json").write_text('{"sources":{"sim":{"extracted_at":"old"}}}')
    for group in ("common", "cancer"):
        (live / group).mkdir()
    for name in NAMES:
        (clean / name).mkdir(parents=True)
        (clean / name / "previous").write_text(name)
    (clean / "common/popsvs/population.parquet").write_bytes(b"available population")
    (clean / "cancer/hpv/official.json").write_text("{}")
    (clean / "cancer/hpv/census.parquet").write_bytes(b"census")
    (clean / "cancer/hpv/months").mkdir()
    (clean / "cancer/hpv/months/private.parquet").write_bytes(b"patient audit")
    log: list[tuple[str, str]] = []
    failures: dict[str, str] = {}

    class WritingSource(FakeSource):
        def __init__(self, name, state, data):
            super().__init__(name, log, failures.get(name))
            self.state, self.data = state, data

        def download(self):
            super().download()
            # Even failed groups may have changed files before validation.
            (self.state / self.name).mkdir(exist_ok=True)
            (self.state / self.name / "attempt").write_text("new state")
            (self.data / f"{self.name}.json").write_text('{"attempt":true}')
            if self.name == "cancer/sim":
                assert (
                    self.state / "common/popsvs/population.parquet"
                ).read_bytes() == b"available population"
            if (
                self.name == "cancer/painel"
                and ("common/popsvs", "export") in log
                and "cancer/sim" not in failures
            ):
                assert (self.data / "common/popsvs.json").exists()

    def registry(clean_dir=clean, site_data_dir=live, **kwargs):
        return [WritingSource(name, clean_dir, site_data_dir) for name in NAMES]

    monkeypatch.setattr("pipeline.commands.update.create_sources", registry)
    monkeypatch.setattr("pipeline.commands.update.datetime", Clock)
    return live, clean, output, log, failures


def run_update(scenario, selected):
    live, clean, output, _, _ = scenario
    before = files(live), files(clean)
    args = ["update", "--data-dir", str(live), "--clean-dir", str(clean), "--output", str(output)]
    for name in selected:
        args.extend(["--source", name])
    code = main(args, [])
    assert (files(live), files(clean)) == before
    assert not list(output.glob("update-*"))
    report = json.loads((output / "update.json").read_text())
    assert report["attempted_at"] == "2026-11-13T12:00:00+00:00"
    assert report["selected"] == selected
    return code, report


@pytest.mark.parametrize(
    "selected,expected",
    [
        (["cancer/painel", "common/popsvs"], [*POPULATION_GROUP, "cancer/painel"]),
        (["cancer/sim"], ["cancer/sim"]),
        (["common/mesh"], NAMES),
    ],
)
def test_selection_execution_order_and_isolated_outputs(scenario, selected, expected):
    live, clean, output, log, _ = scenario
    code, report = run_update(scenario, selected)
    assert code == 0
    assert log == [
        (name, step)
        for name in expected
        for step in ("download", "clean", "compute", "validate", "export")
    ]
    assert report == {
        "attempted_at": "2026-11-13T12:00:00+00:00",
        "selected": selected,
        "successful": expected,
        "failures": [],
    }
    for name in expected:
        assert (output / "dados" / f"{name}.json").read_text() == '{"attempt":true}'
        assert (output / "clean" / name / "attempt").read_text() == "new state"
    assert not (output / "clean/cancer/hpv/months").exists()
    # Accepted snapshots are copies, not shared files with the live inputs.
    (output / "clean/common/popsvs/population.parquet").write_bytes(b"changed review")
    assert (clean / "common/popsvs/population.parquet").read_bytes() == b"available population"


def test_late_group_failure_discards_all_members_and_continues_in_order(scenario):
    _, clean, output, log, failures = scenario
    failures["cancer/sim"] = "validate"
    failures["cancer/cnes"] = "compute"
    selected = ["cancer/cnes", "cancer/painel", "common/popsvs"]
    code, report = run_update(scenario, selected)
    assert code == 1
    assert report["successful"] == ["cancer/painel"]
    assert report["failures"] == [
        {
            "sources": POPULATION_GROUP,
            "error": "cancer/sim: validate failed: cancer/sim failed at validate",
        },
        {
            "sources": ["cancer/cnes"],
            "error": "cancer/cnes: compute failed: cancer/cnes failed at compute",
        },
    ]
    assert log == [
        *[
            (name, step)
            for name in POPULATION_GROUP[:-1]
            for step in ("download", "clean", "compute", "validate", "export")
        ],
        *[("cancer/sim", step) for step in ("download", "clean", "compute", "validate")],
        *[
            ("cancer/painel", step)
            for step in ("download", "clean", "compute", "validate", "export")
        ],
        ("cancer/cnes", "download"),
        ("cancer/cnes", "clean"),
        ("cancer/cnes", "compute"),
    ]
    for name in [*POPULATION_GROUP, "cancer/cnes"]:
        assert not (output / "dados" / f"{name}.json").exists()
        assert files(output / "clean" / name) == files(clean / name)
    assert (
        output / "dados/manifest.json"
    ).read_text() == '{"sources":{"sim":{"extracted_at":"old"}}}'


def test_mesh_failure_discards_every_source(scenario):
    live, _, output, _, failures = scenario
    failures["cancer/vigitel"] = "validate"
    code, report = run_update(scenario, ["common/mesh"])
    assert code == 1
    assert report["successful"] == []
    assert report["failures"] == [
        {
            "sources": NAMES,
            "error": "cancer/vigitel: validate failed: cancer/vigitel failed at validate",
        }
    ]
    assert files(output / "dados") == files(live)


@pytest.mark.parametrize("selected", [[], ["missing"]])
def test_invalid_selection_creates_no_output(scenario, selected):
    from pipeline.commands.update import update_sources

    live, clean, output, log, _ = scenario
    with pytest.raises(ValueError, match="Select known sources"):
        update_sources(selected, live, clean, output)
    assert not output.exists()
    assert log == []


def test_public_registry_preserves_source_order(tmp_path):
    # The orchestration double above does not establish the real registry order.
    assert [
        source.name for source in create_sources(tmp_path / "clean", tmp_path / "dados")
    ] == NAMES


def test_direct_sim_compute_uses_existing_snapshot_population(tmp_path, monkeypatch):
    import shutil

    from pipeline.tests.sources.cancer.sim.helpers import fixture_source

    source, clean, site = fixture_source(tmp_path, monkeypatch)
    source.clean()
    state = tmp_path / "snapshot"
    shutil.copytree(clean, state / "cancer/sim")
    (state / "common/popsvs").mkdir(parents=True)
    shutil.copyfile(tmp_path / "population.parquet", state / "common/popsvs/population.parquet")
    population = (state / "common/popsvs/population.parquet").read_bytes()
    assert (
        main(["run", "--source", "cancer/sim", "--step", "compute"], create_sources(state, site))
        == 0
    )
    assert (state / "cancer/sim/computed.json").exists()
    assert (state / "common/popsvs/population.parquet").read_bytes() == population
