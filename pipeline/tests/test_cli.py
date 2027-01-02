import pytest

from pipeline.cli import main
from pipeline.sources.registry import SOURCE_DEFINITIONS
from pipeline.tests.helpers import FakeSource

Log = list[tuple[str, str]]


def run_cli(argv, sources):
    """Run the CLI and return its exit code, including when argparse exits."""
    try:
        return main(argv, sources=sources)
    except SystemExit as exit_:
        return exit_.code


def test_run_executes_the_five_steps_in_order():
    log: Log = []
    code = run_cli(["run"], sources=[FakeSource("mesh", log)])

    assert code == 0
    assert log == [
        ("mesh", "download"),
        ("mesh", "clean"),
        ("mesh", "compute"),
        ("mesh", "validate"),
        ("mesh", "export"),
    ]


def test_run_with_source_executes_only_that_source():
    log: Log = []
    sources = [FakeSource("mesh", log), FakeSource("sim", log)]

    code = run_cli(["run", "--source", "sim"], sources=sources)

    assert code == 0
    assert [name for name, _ in log] == ["sim"] * 5


def test_run_with_step_executes_only_that_step_for_each_source():
    log: Log = []
    sources = [FakeSource("mesh", log), FakeSource("sim", log)]

    code = run_cli(["run", "--step", "clean"], sources=sources)

    assert code == 0
    assert log == [("mesh", "clean"), ("sim", "clean")]


def test_unknown_source_is_an_error_and_nothing_runs(capsys):
    log: Log = []

    code = run_cli(["run", "--source", "missing"], sources=[FakeSource("mesh", log)])

    assert code != 0
    assert log == []
    assert "missing" in capsys.readouterr().err


def test_unknown_step_is_an_error_and_nothing_runs():
    log: Log = []

    code = run_cli(["run", "--step", "publish"], sources=[FakeSource("mesh", log)])

    assert code != 0
    assert log == []


def test_failed_validation_blocks_export_of_that_source_and_others_continue(capsys):
    log: Log = []
    sources = [
        FakeSource("mesh", log, fails_at="validate"),
        FakeSource("sim", log),
    ]

    code = run_cli(["run"], sources=sources)

    assert code != 0
    assert ("mesh", "validate") in log
    assert ("mesh", "export") not in log
    assert ("sim", "export") in log
    assert "mesh failed at validate" in capsys.readouterr().err


def test_list_shows_steps_and_sources_without_running(capsys):
    log: Log = []
    sources = [FakeSource("mesh", log), FakeSource("sim", log)]

    code = run_cli(["run", "--list"], sources=sources)

    output = capsys.readouterr().out
    assert code == 0
    assert log == []
    assert "download → clean → compute → validate → export" in output
    assert "mesh" in output and "sim" in output


def test_update_prepares_review_directory_without_changing_live_data(tmp_path):
    import json

    live = tmp_path / "live"
    live.mkdir()
    (live / "manifest.json").write_text('{"sources":{"hpv":{"extracted_at":"old"}}}')
    output = tmp_path / "review"
    code = run_cli(
        [
            "update",
            "--source",
            "cancer/inca",
            "--data-dir",
            str(live),
            "--clean-dir",
            str(tmp_path / "clean"),
            "--output",
            str(output),
        ],
        sources=[],
    )
    assert code == 0
    assert (
        json.loads((live / "manifest.json").read_text())["sources"]["hpv"]["extracted_at"] == "old"
    )
    assert (output / "dados/profiles/PE.json").exists()
    assert json.loads((output / "update.json").read_text())["successful"] == ["cancer/inca"]


def test_update_failure_keeps_old_manifest_and_independent_source_succeeds(tmp_path):
    import json

    live = tmp_path / "live"
    live.mkdir()
    original = '{"sources":{"hpv":{"extracted_at":"old"}}}'
    (live / "manifest.json").write_text(original)
    output = tmp_path / "review"
    # Local HPV input is unavailable; INCA's versioned input is independent.
    code = run_cli(
        [
            "update",
            "--source",
            "cancer/hpv",
            "--source",
            "cancer/inca",
            "--data-dir",
            str(live),
            "--clean-dir",
            str(tmp_path / "clean"),
            "--output",
            str(output),
        ],
        sources=[],
    )
    assert code == 1
    report = json.loads((output / "update.json").read_text())
    assert report["successful"] == ["cancer/inca"]
    assert report["failures"][0]["sources"] == ["cancer/hpv"]
    assert (live / "manifest.json").read_text() == original
    assert (
        json.loads((output / "dados/manifest.json").read_text())["sources"]["hpv"]["extracted_at"]
        == "old"
    )


def test_population_failure_blocks_dependent_group_but_not_independent_source(
    tmp_path, monkeypatch
):
    import json

    monkeypatch.setattr("pipeline.sources.common.popsvs.download.list_ftp", lambda url: [])
    live = tmp_path / "live"
    live.mkdir()
    (live / "manifest.json").write_text('{"sources":{"sim":{"extracted_at":"old"}}}')
    clean = tmp_path / "clean"
    (clean / "common/popsvs").mkdir(parents=True)
    (clean / "common/popsvs/population.parquet").write_bytes(b"previous denominator")
    output = tmp_path / "review"
    code = run_cli(
        [
            "update",
            "--source",
            "common/popsvs",
            "--source",
            "cancer/inca",
            "--data-dir",
            str(live),
            "--clean-dir",
            str(clean),
            "--output",
            str(output),
        ],
        sources=[],
    )
    assert code == 1
    report = json.loads((output / "update.json").read_text())
    assert report["successful"] == ["cancer/inca"]
    assert report["failures"][0]["sources"] == [
        "common/popsvs",
        "cancer/siscan",
        "cancer/siscan_cytopathology",
        "cancer/sim",
    ]
    assert (
        output / "clean/common/popsvs/population.parquet"
    ).read_bytes() == b"previous denominator"
    assert (
        json.loads((output / "dados/manifest.json").read_text())["sources"]["sim"]["extracted_at"]
        == "old"
    )


OBSERVATORY_NAMES = [
    "common/mesh",
    "cancer/painel",
    "common/popsvs",
    "heart_stroke/sim",
    "cancer/sim",
]


def grouped_sources(log):
    return [FakeSource(name, log) for name in OBSERVATORY_NAMES]


def test_run_with_observatory_executes_the_common_sources_and_its_own_in_registry_order():
    log: Log = []

    code = run_cli(["run", "--observatory", "cancer"], sources=grouped_sources(log))

    assert code == 0
    steps = ("download", "clean", "compute", "validate", "export")
    assert log == [
        (name, step)
        for name in ("common/mesh", "cancer/painel", "common/popsvs", "cancer/sim")
        for step in steps
    ]


@pytest.mark.parametrize(
    "option,expected",
    [
        (["--observatory", "heart_stroke"], ["common/mesh", "common/popsvs", "heart_stroke/sim"]),
        (["--source", "heart_stroke/sim"], ["heart_stroke/sim"]),
    ],
)
def test_step_combines_with_observatory_and_with_source(option, expected):
    log: Log = []

    code = run_cli(["run", *option, "--step", "compute"], sources=grouped_sources(log))

    assert code == 0
    assert log == [(name, "compute") for name in expected]


@pytest.mark.parametrize("unknown", ["lungs", "common", ""])
def test_unknown_observatory_is_an_error_that_lists_the_registered_ones(capsys, unknown):
    log: Log = []

    code = run_cli(["run", "--observatory", unknown], sources=grouped_sources(log))

    assert code == 2
    assert log == []
    assert f"{unknown!r} (available: cancer, heart_stroke)" in capsys.readouterr().err


def test_observatory_and_source_are_mutually_exclusive(capsys):
    log: Log = []

    code = run_cli(
        ["run", "--observatory", "cancer", "--source", "cancer/sim"], sources=grouped_sources(log)
    )

    assert code == 2
    assert log == []
    assert "not allowed with argument" in capsys.readouterr().err


OLD_NAMES = [
    "mesh",
    "popsvs",
    "painel",
    "cnes",
    "siscan",
    "siscan_cytopathology",
    "sim",
    "hpv",
    "inca",
    "vigitel",
]
AVAILABLE = (
    "common/mesh, common/popsvs, cancer/painel, cancer/cnes, cancer/siscan, "
    "cancer/siscan_cytopathology, cancer/sim, cancer/hpv, cancer/inca, cancer/vigitel"
)


@pytest.mark.parametrize("old_name", OLD_NAMES)
def test_old_source_names_are_rejected_with_the_available_ones(
    tmp_path, monkeypatch, capsys, old_name
):
    def unexpected_sources(*args, **kwargs):
        pytest.fail("an unknown name must be rejected before any source is built")

    monkeypatch.setattr("pipeline.commands.update.create_sources", unexpected_sources)
    log: Log = []
    registered = [FakeSource(definition.name, log) for definition in SOURCE_DEFINITIONS]
    output = tmp_path / "review"

    assert run_cli(["run", "--source", old_name], sources=registered) == 2
    assert AVAILABLE in capsys.readouterr().err
    assert log == []
    assert run_cli(["update", "--source", old_name, "--output", str(output)], sources=[]) == 1
    assert AVAILABLE in capsys.readouterr().err
    assert not output.exists()
