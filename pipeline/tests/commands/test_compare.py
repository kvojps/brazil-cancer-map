"""The comparison of two data contracts and of the tables of two Releases (#181)."""

import json

import duckdb
import pytest

from pipeline.cli import main

MANIFEST = {
    "pipeline_version": "0.1.0+aaaaaaa",
    "sources": {"sim": {"extracted_at": "2026-12-28"}},
    "indicators": {"hpv": {"female": {"latest": 2024}}},
}
LAYER = {"indicator": "hpv", "municipalities": {"120001": {"value": 1, "trend": None}}}
CONTRACT = {
    "manifest.json": MANIFEST,
    "map/hpv/female.json": LAYER,
    "municipalities.topojson": {"type": "Topology", "arcs": [[[0, 1], [-1, 2]]]},
}


def write_contract(directory, documents):
    for name, document in documents.items():
        path = directory / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(document))
    return str(directory)


@pytest.fixture
def compare_contracts(tmp_path, capsys):
    """Compare two contracts from the terminal; return the exit code and what was said."""

    def run(reference, candidate, *options):
        old = write_contract(tmp_path / "old", reference)
        new = write_contract(tmp_path / "new", candidate)
        code = main(["compare", "--contract", old, new, *options], sources=[])
        said = capsys.readouterr()
        return code, said.out + said.err

    return run


def with_value(value):
    layer = {**LAYER, "municipalities": {"120001": {"value": value, "trend": None}}}
    return {**CONTRACT, "map/hpv/female.json": layer}


def test_contracts_with_the_same_content_are_equal_whatever_the_order_of_the_keys(
    compare_contracts,
):
    reordered = {**CONTRACT, "manifest.json": dict(reversed(MANIFEST.items()))}

    code, said = compare_contracts(CONTRACT, reordered)

    assert code == 0
    assert "3 files in the reference, 0 unexpected differences" in said


@pytest.mark.parametrize("value", [2, 1.0, True, "1", None])
def test_a_changed_value_or_type_fails_naming_the_file_and_the_place(compare_contracts, value):
    code, said = compare_contracts(CONTRACT, with_value(value))

    assert code == 1
    assert f"map/hpv/female.json: municipalities.120001.value: 1 → {json.dumps(value)}" in said


def test_a_missing_and_an_extra_file_are_differences(compare_contracts):
    candidate = {name: CONTRACT[name] for name in ("manifest.json", "map/hpv/female.json")}

    code, said = compare_contracts(CONTRACT, {**candidate, "profiles/AC.json": {}})

    assert code == 1
    assert "municipalities.topojson: missing file" in said
    assert "profiles/AC.json: extra file" in said


def test_a_file_of_any_other_type_is_part_of_the_contract(compare_contracts, tmp_path, capsys):
    compare_contracts(CONTRACT, CONTRACT)
    (tmp_path / "old/map/notes.txt").write_text("a")
    (tmp_path / "new/map/.cache").write_text("b")
    for side in ("old", "new"):
        (tmp_path / side / "LICENSE").write_text(side)

    code = main(["compare", "--contract", str(tmp_path / "old"), str(tmp_path / "new")], sources=[])

    said = capsys.readouterr().out
    assert code == 1
    assert "3 unexpected differences" in said
    assert "map/notes.txt: missing file" in said
    assert "map/.cache: extra file" in said
    assert "LICENSE: content" in said


def test_a_directory_without_a_contract_is_not_equal_to_another(compare_contracts):
    code, said = compare_contracts({}, {})

    assert code == 1
    assert "No contract files" in said


NEW_VERSION = "data-cancer-2027-03-01"
DECLARED = ("--new-data-version", NEW_VERSION)


def with_versions(**versions):
    return {**CONTRACT, "manifest.json": {**MANIFEST, **versions}}


def test_the_pipeline_version_may_change(compare_contracts):
    code, said = compare_contracts(CONTRACT, with_versions(pipeline_version="0.1.0+bbbbbbb"))

    assert code == 0
    assert "0 unexpected differences" in said
    assert 'pipeline_version: "0.1.0+aaaaaaa" → "0.1.0+bbbbbbb"' in said


@pytest.mark.parametrize("reference", [CONTRACT, with_versions(data_version="data-2026-12-29")])
def test_the_name_of_the_data_version_changes_only_to_the_declared_one(
    compare_contracts, reference
):
    renamed = with_versions(data_version=NEW_VERSION)

    code, said = compare_contracts(reference, renamed, *DECLARED)
    assert code == 0
    assert "0 unexpected differences" in said
    assert f'→ "{NEW_VERSION}"' in said

    code, said = compare_contracts(reference, renamed)
    assert code == 1
    assert f'→ "{NEW_VERSION}"' in said


@pytest.mark.parametrize("name", ["data-2026-12-29", "data-cancer-2027-03-02", "", None])
def test_any_name_other_than_the_declared_one_fails(compare_contracts, name):
    reference = with_versions(data_version="data-2026-12-29")

    code, said = compare_contracts(reference, with_versions(data_version=name), *DECLARED)

    assert code == 1
    assert f'data_version: {json.dumps(name)}, not the declared "{NEW_VERSION}"' in said


def test_a_declared_name_that_the_candidate_lacks_fails(compare_contracts):
    code, said = compare_contracts(CONTRACT, CONTRACT, *DECLARED)

    assert code == 1
    assert f'data_version: nothing, not the declared "{NEW_VERSION}"' in said


def test_a_declared_name_without_a_manifest_to_hold_it_fails(compare_contracts):
    code, said = compare_contracts({"a.json": {}}, {"a.json": {}}, *DECLARED)

    assert code == 1
    assert "manifest.json" in said


def test_an_empty_declared_name_is_refused(compare_contracts):
    code, said = compare_contracts(CONTRACT, CONTRACT, "--new-data-version", "")

    assert code == 1
    assert "--new-data-version" in said


@pytest.mark.parametrize(
    "file,document,difference",
    [
        (
            "manifest.json",
            {key: value for key, value in MANIFEST.items() if key != "pipeline_version"},
            'manifest.json: pipeline_version: "0.1.0+aaaaaaa" → nothing',
        ),
        (
            "manifest.json",
            {**MANIFEST, "pipeline_version": 1},
            'manifest.json: pipeline_version: "0.1.0+aaaaaaa" → 1',
        ),
        (
            "manifest.json",
            {**MANIFEST, "pipeline_version": " "},
            'manifest.json: pipeline_version: "0.1.0+aaaaaaa" → " "',
        ),
        (
            "manifest.json",
            {**MANIFEST, "sources": {"sim": {"extracted_at": "2026-12-29"}}},
            'manifest.json: sources.sim.extracted_at: "2026-12-28" → "2026-12-29"',
        ),
        (
            "map/hpv/female.json",
            {**LAYER, "pipeline_version": "0.1.0+bbbbbbb"},
            'map/hpv/female.json: pipeline_version: nothing → "0.1.0+bbbbbbb"',
        ),
    ],
)
def test_nothing_else_of_the_manifest_or_of_another_file_may_change(
    compare_contracts, file, document, difference
):
    code, said = compare_contracts(CONTRACT, {**CONTRACT, file: document})

    assert code == 1
    assert "1 unexpected differences" in said
    assert difference in said


MOVED = {
    "manifest.json": "cancer/dados/manifest.json",
    "map/hpv/female.json": "cancer/dados/map/hpv/female.json",
    "municipalities.topojson": "dados/municipalities.topojson",
}


@pytest.fixture
def path_map(tmp_path):
    """Write a map of old paths to new ones; return the option that uses it."""

    def write(paths):
        file = tmp_path / "paths.json"
        file.write_text(json.dumps(paths))
        return "--path-map", str(file)

    return write


def moved(documents):
    return {MOVED[name]: document for name, document in documents.items()}


def test_moved_files_are_equal_only_with_the_map_of_their_paths(compare_contracts, path_map):
    changed = {**CONTRACT, "manifest.json": {**MANIFEST, "pipeline_version": "0.1.0+bbbbbbb"}}

    assert compare_contracts(CONTRACT, moved(changed), *path_map(MOVED))[0] == 0


def test_a_moved_file_outside_the_map_fails(compare_contracts, path_map):
    partial = {old: new for old, new in MOVED.items() if old != "map/hpv/female.json"}

    code, said = compare_contracts(CONTRACT, moved(CONTRACT), *path_map(partial))

    assert code == 1
    assert "map/hpv/female.json: missing file" in said
    assert "cancer/dados/map/hpv/female.json: extra file" in said


def test_a_change_in_a_moved_file_fails(compare_contracts, path_map):
    code, said = compare_contracts(CONTRACT, moved(with_value(2)), *path_map(MOVED))

    assert code == 1
    assert "cancer/dados/map/hpv/female.json: municipalities.120001.value: 1 → 2" in said


@pytest.mark.parametrize(
    "paths,problem",
    [
        ({"map/hpv/male.json": "cancer/male.json"}, "map/hpv/male.json"),
        ({"manifest.json": "map/hpv/female.json"}, "map/hpv/female.json"),
        (["manifest.json"], "paths.json"),
        ({"manifest.json": 1}, "paths.json"),
    ],
)
def test_a_map_that_does_not_fit_the_reference_fails(compare_contracts, path_map, paths, problem):
    code, said = compare_contracts(CONTRACT, CONTRACT, *path_map(paths))

    assert code == 1
    assert "compare failed" in said
    assert problem in said


def test_a_file_that_is_not_json_fails_with_its_name(compare_contracts, tmp_path, capsys):
    compare_contracts(CONTRACT, CONTRACT)
    broken = tmp_path / "old/map/hpv/male.json"
    broken.write_text("{")

    code = main(["compare", "--contract", str(tmp_path / "old"), str(tmp_path / "new")], sources=[])

    assert code == 1
    assert "map/hpv/male.json" in capsys.readouterr().err


def test_a_repeated_key_fails_with_its_file_and_name(compare_contracts, tmp_path, capsys):
    compare_contracts(CONTRACT, CONTRACT)
    for side in ("old", "new"):
        (tmp_path / side / "map/hpv/female.json").write_text('{"a": {"value": 1, "value": 2}}')

    code = main(["compare", "--contract", str(tmp_path / "old"), str(tmp_path / "new")], sources=[])

    assert code == 1
    said = capsys.readouterr().err
    assert "map/hpv/female.json" in said
    assert '"value"' in said


COLUMNS = ("file", "path", "value", "source", "period", "conditions", "citation", "uf")
ORIGIN = ('{"name": "SIM"}', "{}", "Cite", "Cite", None)
NO_ORIGIN = (None,) * 5
MAP = "map/hpv/female.json"
ROWS = [
    ("manifest.json", '["pipeline_version"]', '"0.1.0+aaaaaaa"', *ORIGIN),
    ("manifest.json", '["sources", "sim"]', '{"extracted_at": "2026-12-28"}', *NO_ORIGIN),
    (MAP, '["municipalities", "120001"]', '{"value": 1, "trend": null}', *NO_ORIGIN),
    (MAP, '["municipalities", "120005"]', '{"value": 2, "trend": null}', *NO_ORIGIN),
]


def write_table(directory, name, rows, columns=COLUMNS):
    """Write one release table in the format its name asks for."""
    directory.mkdir(exist_ok=True)
    with duckdb.connect() as connection:
        connection.execute(f"CREATE TABLE t ({', '.join(f'{c} VARCHAR' for c in columns)})")
        if rows:
            connection.executemany(f"INSERT INTO t VALUES ({', '.join('?' * len(columns))})", rows)
        target = str(directory / name)
        if name.endswith(".csv"):
            connection.table("t").write_csv(target, header=True)
        else:
            connection.table("t").write_parquet(target)


@pytest.fixture(params=["csv", "parquet"])
def compare_tables(request, tmp_path, capsys):
    """Compare one table of two Releases, in each format, from the terminal."""

    def run(reference, candidate, *options, columns=COLUMNS):
        write_table(tmp_path / "old", f"contract.{request.param}", reference)
        write_table(tmp_path / "new", f"contract.{request.param}", candidate, columns)
        return run_tables(tmp_path, capsys, *options)

    return run


def run_tables(tmp_path, capsys, *options):
    old, new = str(tmp_path / "old"), str(tmp_path / "new")
    code = main(["compare", "--tables", old, new, *options], sources=[])
    said = capsys.readouterr()
    return code, said.out + said.err


def test_tables_with_the_same_rows_are_equal_whatever_their_order(compare_tables):
    reordered = (*ROWS[2][:2], '{"trend": null, "value": 1}', *NO_ORIGIN)

    code, said = compare_tables(ROWS, [ROWS[3], reordered, ROWS[1], ROWS[0]])

    assert code == 0
    assert "1 files in the reference, 0 unexpected differences" in said


@pytest.mark.parametrize("value", ["2", "1.0", "true", '"1"'])
def test_a_changed_value_in_a_row_fails_naming_the_table_and_the_place(compare_tables, value):
    changed = (*ROWS[2][:2], f'{{"value": {value}, "trend": null}}', *NO_ORIGIN)

    code, said = compare_tables(ROWS, [*ROWS[:2], changed, ROWS[3]])

    assert code == 1
    assert f'{MAP} ["municipalities", "120001"]: value.value: 1 → {value}' in said


def test_a_changed_column_other_than_the_value_fails(compare_tables):
    changed = (*ROWS[2][:-1], "AC")

    code, said = compare_tables(ROWS, [*ROWS[:2], changed, ROWS[3]])

    assert code == 1
    assert '["municipalities", "120001"]: uf: nothing → "AC"' in said


def test_missing_extra_and_repeated_rows_fail(compare_tables):
    extra = (MAP, '["municipalities", "120010"]', "{}", *NO_ORIGIN)

    code, said = compare_tables(ROWS, [*ROWS[:3], ROWS[2], extra])

    assert code == 1
    assert "3 unexpected differences" in said
    assert '["municipalities", "120005"]: missing row' in said
    assert '["municipalities", "120001"]: extra row' in said
    assert '["municipalities", "120010"]: extra row' in said


def test_a_table_with_other_columns_fails(compare_tables):
    code, said = compare_tables(ROWS, [row[:-1] for row in ROWS], columns=COLUMNS[:-1])

    assert code == 1
    assert "columns" in said


def test_a_missing_and_an_extra_table_are_differences(tmp_path, capsys):
    for directory in ("old", "new"):
        write_table(tmp_path / directory, "contract.csv", ROWS)
    write_table(tmp_path / "old", "contract.parquet", ROWS)
    write_table(tmp_path / "new", "hpv.csv", ROWS)

    code, said = run_tables(tmp_path, capsys)

    assert code == 1
    assert "contract.parquet: missing file" in said
    assert "hpv.csv: extra file" in said


def test_directories_without_tables_are_not_equal(tmp_path, capsys):
    code, said = run_tables(tmp_path, capsys)

    assert code == 1
    assert "No release tables" in said


def test_a_repeated_key_in_a_changed_row_fails_with_the_table_and_the_key(compare_tables):
    repeated = (*ROWS[2][:2], '{"value": 2, "value": 1, "trend": null}', *NO_ORIGIN)

    code, said = compare_tables(ROWS, [*ROWS[:2], repeated, ROWS[3]])

    assert code == 1
    assert "compare failed: contract." in said
    assert '"value"' in said


# A version name written first takes over the origin, which goes with the first row.
NAMED = [
    ("manifest.json", '["data_version"]', f'"{NEW_VERSION}"', *ORIGIN),
    ("manifest.json", '["pipeline_version"]', '"0.1.0+bbbbbbb"', *NO_ORIGIN),
    *ROWS[1:],
]


def test_the_rows_of_the_versions_in_the_manifest_may_change(compare_tables):
    code, said = compare_tables(ROWS, NAMED, *DECLARED)

    assert code == 0
    assert 'pipeline_version: "0.1.0+aaaaaaa" → "0.1.0+bbbbbbb"' in said
    assert 'data_version: nothing → "data-cancer-2027-03-01"' in said


@pytest.mark.parametrize(
    "candidate,options",
    [(NAMED, ()), (NAMED, ("--new-data-version", "data-other")), (ROWS, DECLARED)],
    ids=["undeclared", "another name", "name lacking"],
)
def test_the_name_of_the_data_version_in_the_tables_is_only_the_declared_one(
    compare_tables, candidate, options
):
    code, said = compare_tables(ROWS, candidate, *options)

    assert code == 1
    assert "data_version: " in said


def test_a_declared_name_that_the_tables_already_have_passes(compare_tables):
    assert compare_tables(NAMED, NAMED, *DECLARED)[0] == 0


@pytest.mark.parametrize(
    "manifest",
    [
        [ROWS[1]],
        [ROWS[0], ROWS[0], ROWS[1]],
        [(*ROWS[0][:3], *NO_ORIGIN), ROWS[1]],
        [(*ROWS[0][:2], '""', *ORIGIN), ROWS[1]],
        [ROWS[0], (*ROWS[1][:2], '{"extracted_at": "2026-12-29"}', *NO_ORIGIN)],
    ],
    ids=["no version", "version twice", "origin lost", "empty version", "another manifest row"],
)
def test_the_other_changes_in_the_rows_of_the_manifest_fail(compare_tables, manifest):
    code, said = compare_tables(ROWS, [*manifest, *ROWS[2:]])

    assert code == 1
    assert "manifest.json" in said


def test_the_file_column_changes_only_as_the_map_says(compare_tables, path_map):
    paths = {name: MOVED[name] for name in ("manifest.json", MAP)}
    candidate = [(paths[file], *rest) for file, *rest in ROWS]

    assert compare_tables(ROWS, candidate, *path_map(paths))[0] == 0

    code, said = compare_tables(ROWS, candidate)
    assert code == 1
    assert "missing row" in said


def test_a_file_column_that_differs_from_the_map_fails(compare_tables, path_map):
    paths = {name: MOVED[name] for name in ("manifest.json", MAP)}

    assert compare_tables(ROWS, ROWS, *path_map(paths))[0] == 1


def test_a_map_of_a_file_that_no_table_has_fails(compare_tables, path_map):
    code, said = compare_tables(ROWS, ROWS, *path_map({"map/hpv/male.json": "x.json"}))

    assert code == 1
    assert "map/hpv/male.json" in said


def test_the_contract_and_the_tables_are_compared_in_one_run(tmp_path, capsys):
    contracts = [write_contract(tmp_path / name, CONTRACT) for name in ("a", "b")]
    write_table(tmp_path / "old", "contract.csv", ROWS)
    write_table(tmp_path / "new", "contract.csv", ROWS[:-1])

    code, said = run_tables(tmp_path, capsys, "--contract", *contracts)

    assert code == 1
    assert "contract: 3 files in the reference, 0 unexpected differences" in said
    assert "tables: 1 files in the reference, 1 unexpected differences" in said


def test_a_run_with_nothing_to_compare_fails(capsys):
    assert main(["compare"], sources=[]) == 1
    assert "--contract" in capsys.readouterr().err


@pytest.mark.parametrize("with_map", [False, True])
def test_a_table_that_cannot_be_read_fails_with_its_name(tmp_path, capsys, path_map, with_map):
    for directory in ("old", "new"):
        (tmp_path / directory).mkdir()
        (tmp_path / directory / "hpv.parquet").write_text("not a table")

    code, said = run_tables(tmp_path, capsys, *(path_map(MOVED) if with_map else ()))

    assert code == 1
    assert "compare failed: hpv.parquet" in said
