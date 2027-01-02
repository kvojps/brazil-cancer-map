"""Compare published data before and after a change (spec #179).

Only the declared differences pass: the fields in ``EXPECTED_FIELDS`` and, with a map
of paths, where each file is. Anything else is unexpected, and is said with its file
and its place.
"""

import json
from collections import Counter
from collections.abc import Collection, Iterable, Iterator, Mapping
from dataclasses import dataclass, field
from itertools import zip_longest
from os.path import commonprefix
from pathlib import Path
from typing import Any

import duckdb

from pipeline.commands.release import MAX_LINE_BYTES

MANIFEST = "manifest.json"
MISSING = object()
"""Stands for the side of a difference where there is nothing."""

EXPECTED_FIELDS = {"pipeline_version": False, "data_version": True}
"""Top-level text fields of the manifest that may change, and whether each may be new."""

JSON_COLUMNS = ("path", "value", "source", "period")
"""The columns of a release table that hold JSON; the others are plain text."""

READ = {
    ".csv": (
        "read_csv(?, all_varchar = true, header = true, delim = ',', quote = '\"', "
        f"escape = '\"', max_line_size = {MAX_LINE_BYTES})"
    ),
    ".parquet": "read_parquet(?)",
}
"""How to read a release table of each format."""

MAX_LINES = 10
"""The differences printed for each file; the rest is only counted."""

MAX_EXCERPT = 120
"""The characters printed of each value."""

Row = dict[str, str | None]
"""A row of a release table, by column."""


@dataclass
class _Report:
    """The differences found in one comparison, by the file they are in."""

    title: str
    files: int
    expected: list[str] = field(default_factory=list)
    unexpected: dict[str, list[str]] = field(default_factory=dict)

    def add(self, file: str, text: str) -> None:
        self.unexpected.setdefault(file, []).append(text)

    def passed(self) -> bool:
        """Print the report; return whether nothing unexpected was found."""
        total = sum(map(len, self.unexpected.values()))
        print(f"{self.title}: {self.files} files in the reference, {total} unexpected differences")
        for text in self.expected:
            print(f"  expected: {text}")
        for file, texts in self.unexpected.items():
            for text in texts[:MAX_LINES]:
                print(f"  {file}: {text}")
            if len(texts) > MAX_LINES:
                print(f"  {file}: and {len(texts) - MAX_LINES} more differences")
        return total == 0


@dataclass(frozen=True)
class _Difference:
    place: tuple[str, ...]
    old: Any
    new: Any

    def __str__(self) -> str:
        old, new = _excerpts(self.old, self.new)
        return f"{'.'.join(self.place)}: {old} → {new}"


def compare(contract: list[Path] | None, tables: list[Path] | None, path_map: Path | None) -> bool:
    """Compare what was given, reference first; return whether all of it is as expected."""
    paths = _read_path_map(path_map) if path_map else {}
    reports = []
    if contract is not None:
        reports.append(_compare_contracts(contract[0], contract[1], paths))
    if tables is not None:
        reports.append(_compare_tables(tables[0], tables[1], paths))
    if not reports:
        raise ValueError("Give --contract, --tables or both")
    passed = [report.passed() for report in reports]
    return all(passed)


def _read_path_map(file: Path) -> dict[str, str]:
    paths = _read_json(file, file.name)
    if not isinstance(paths, dict) or not all(isinstance(new, str) for new in paths.values()):
        raise ValueError(f"{file.name} must be an object of old paths to new paths")
    return paths


def _check_paths(paths: Mapping[str, str], files: Collection[str]) -> None:
    """Refuse a map that names a file the reference lacks or joins two files into one."""
    if unknown := sorted(paths.keys() - set(files)):
        raise ValueError(f"The path map names files outside the reference: {unknown}")
    targets = Counter(paths.get(file, file) for file in files)
    if joined := sorted(target for target, count in targets.items() if count > 1):
        raise ValueError(f"The path map gives the same path to two files: {joined}")


def _compare_contracts(reference: Path, candidate: Path, paths: Mapping[str, str]) -> _Report:
    old, new = _read_contract(reference), _read_contract(candidate)
    _check_paths(paths, old.keys())
    old = {paths.get(file, file): document for file, document in old.items()}
    report = _Report("contract", len(old))
    for file in _in_both(old, new, report):
        for difference in _differences(old[file], new[file]):
            if _is_expected(file, difference):
                report.expected.append(f"{file}: {difference}")
            else:
                report.add(file, str(difference))
    return report


def _in_both(old: Collection[str], new: Collection[str], report: _Report) -> list[str]:
    """The files on both sides; each of the others becomes a difference."""
    for file in sorted(set(old) - set(new)):
        report.add(file, "missing file")
    for file in sorted(set(new) - set(old)):
        report.add(file, "extra file")
    return sorted(set(old) & set(new))


def _read_contract(directory: Path) -> dict[str, Any]:
    documents = {}
    for path in directory.rglob("*"):
        if path.suffix in (".json", ".topojson"):
            file = path.relative_to(directory).as_posix()
            documents[file] = _read_json(path, file)
    if not documents:
        raise ValueError(f"No contract files in {directory}")
    return documents


def _read_json(path: Path, name: str) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise ValueError(f"{name} is not valid JSON: {error}") from error


def _compare_tables(reference: Path, candidate: Path, paths: Mapping[str, str]) -> _Report:
    """Compare each table by its rows, in any order, counting the repeated ones."""
    old, new = _tables(reference), _tables(candidate)
    report = _Report("tables", len(old))
    with duckdb.connect() as connection:
        if paths:
            _check_paths(paths, _files_in(connection, old.values()))
        for name in _in_both(old, new, report):
            try:
                _compare_table(connection, old[name], new[name], paths, report)
            except (duckdb.Error, json.JSONDecodeError) as error:
                raise ValueError(f"{name} cannot be compared: {error}") from error
    return report


def _tables(directory: Path) -> dict[str, Path]:
    tables = {path.name: path for path in directory.glob("*") if path.suffix in READ}
    if not tables:
        raise ValueError(f"No release tables in {directory}")
    return tables


def _files_in(connection: duckdb.DuckDBPyConnection, tables: Iterable[Path]) -> set[str]:
    """Every contract file the rows of the tables name."""
    files: set[str] = set()
    for table in tables:
        query = f"SELECT DISTINCT file FROM {READ[table.suffix]}"
        try:
            found = connection.execute(query, [str(table)]).fetchall()
        except duckdb.Error as error:
            raise ValueError(f"{table.name} cannot be compared: {error}") from error
        files.update(file for (file,) in found)
    return files


def _compare_table(
    connection: duckdb.DuckDBPyConnection,
    old: Path,
    new: Path,
    paths: Mapping[str, str],
    report: _Report,
) -> None:
    read = READ[old.suffix]
    columns = [
        connection.execute(f"DESCRIBE SELECT * FROM {read}", [str(table)]).fetchall()
        for table in (old, new)
    ]
    described = [[f"{name} {type}" for name, type, *_ in side] for side in columns]
    if described[0] != described[1]:
        report.add(old.name, f"columns: {', '.join(described[0])} → {', '.join(described[1])}")
        return
    connection.execute(
        "CREATE OR REPLACE TEMP TABLE old AS SELECT * REPLACE "
        f"(coalesce(map($from::VARCHAR[], $to::VARCHAR[])[file], file) AS file) "
        f"FROM {read.replace('?', '$table')}",
        {"from": list(paths), "to": list(paths.values()), "table": str(old)},
    )
    connection.execute(f"CREATE OR REPLACE TEMP TABLE new AS FROM {read}", [str(new)])
    names = [name for name, *_ in columns[0]]
    missing = _rows_only_in(connection, "old", "new", names)
    extra = _rows_only_in(connection, "new", "old", names)
    _compare_versions(old.name, missing, extra, report)
    _compare_rows(old.name, missing, extra, report)


def _rows_only_in(
    connection: duckdb.DuckDBPyConnection, side: str, other: str, names: list[str]
) -> list[Row]:
    cursor = connection.execute(f"FROM {side} EXCEPT ALL FROM {other}")
    return [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]


def _compare_versions(table: str, missing: list[Row], extra: list[Row], report: _Report) -> None:
    """Take the version names out of their rows, leaving only the origin some of them carry.

    The origin goes with the first row of the manifest, which a new version name can become.
    """
    old, new = _take_versions(missing), _take_versions(extra)
    for file, name in sorted(old.keys() | new.keys()):
        before, after = old.get((file, name), []), new.get((file, name), [])
        place = f"{file} {name}"
        if len(before) > 1 or len(after) > 1:
            report.add(table, f"{place}: {len(before)} rows → {len(after)} rows")
            continue
        for difference in _differences(
            before[0] if before else MISSING, after[0] if after else MISSING, (name,)
        ):
            if _is_expected(file, difference):
                report.expected.append(f"{table}: {file} {difference}")
            else:
                report.add(table, f"{file} {difference}")


def _take_versions(rows: list[Row]) -> dict[tuple[str, str], list[Any]]:
    versions: dict[tuple[str, str], list[Any]] = {}
    for row in list(rows):
        name = _version_name(row)
        if name is None:
            continue
        versions.setdefault((str(row["file"]), name), []).append(_parsed(row, "value"))
        row.update(path="version rows", value=None)
        if not any(text for column, text in row.items() if column not in ("file", "path")):
            rows.remove(row)
    return versions


def _version_name(row: Row) -> str | None:
    """The declared field a row holds, when it is one of the manifest."""
    if Path(row["file"] or "").name != MANIFEST:
        return None
    path = _parsed(row, "path")
    return path[0] if len(path) == 1 and path[0] in EXPECTED_FIELDS else None


def _compare_rows(table: str, missing: list[Row], extra: list[Row], report: _Report) -> None:
    """Report the rows of one side only, pairing those of the same place."""
    old, new = Counter(map(_row_text, missing)), Counter(map(_row_text, extra))
    places: dict[tuple[str, str], tuple[list[Any], list[Any]]] = {}
    for side, rows in enumerate((old - new, new - old)):
        for text in rows.elements():
            row = json.loads(text)
            places.setdefault((row.pop("file"), row.pop("path")), ([], []))[side].append(row)
    for (file, path), (before, after) in sorted(places.items()):
        place = f"{file} {path}"
        if len(before) == len(after) == 1:
            for difference in _differences(before[0], after[0]):
                report.add(table, f"{place}: {difference}")
            continue
        for label, rows_there in (("missing", before), ("extra", after)):
            for row in rows_there:
                report.add(table, f"{place}: {label} row: {_excerpts(row, row)[0]}")


def _row_text(row: Row) -> str:
    """One text for each row, the same whatever the order of the keys inside its values."""
    content: dict[str, Any] = {"file": row["file"], "path": row["path"]}
    for column, text in row.items():
        if column not in content and text is not None:
            content[column] = _parsed(row, column)
    return _text(content)


def _parsed(row: Row, column: str) -> Any:
    text = row[column]
    return json.loads(text) if text is not None and column in JSON_COLUMNS else text


def _is_expected(file: str, difference: _Difference) -> bool:
    if Path(file).name != MANIFEST or len(difference.place) != 1:
        return False
    (name,) = difference.place
    return (
        name in EXPECTED_FIELDS
        and isinstance(difference.new, str)
        and (
            isinstance(difference.old, str) or (difference.old is MISSING and EXPECTED_FIELDS[name])
        )
    )


def _differences(old: Any, new: Any, place: tuple[str, ...] = ()) -> Iterator[_Difference]:
    """Each place where two JSON values differ, going into objects and lists."""
    if isinstance(old, dict) and isinstance(new, dict):
        for key in [*old, *(key for key in new if key not in old)]:
            yield from _differences(old.get(key, MISSING), new.get(key, MISSING), (*place, key))
    elif isinstance(old, list) and isinstance(new, list):
        for index, (a, b) in enumerate(zip_longest(old, new, fillvalue=MISSING)):
            yield from _differences(a, b, (*place, str(index)))
    elif _text(old) != _text(new):
        yield _Difference(place, old, new)


def _text(value: Any) -> str:
    """One text for each JSON value: 1, 1.0 and true differ, the order of the keys does not."""
    if value is MISSING:
        return "nothing"
    return json.dumps(value, ensure_ascii=False, sort_keys=True)


def _excerpts(old: Any, new: Any) -> tuple[str, str]:
    """Both values as text, cut around the first character where they differ."""
    texts = _text(old), _text(new)
    start = max(0, len(commonprefix(texts)) - MAX_EXCERPT // 2)
    if max(map(len, texts)) <= MAX_EXCERPT:
        start = 0
    first, second = (
        ("…" if start else "")
        + text[start : start + MAX_EXCERPT]
        + ("…" if len(text) > start + MAX_EXCERPT else "")
        for text in texts
    )
    return first, second
