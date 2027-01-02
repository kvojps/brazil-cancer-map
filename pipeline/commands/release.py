"""Lossless tabular exports of the public data contract, without recomputation."""

import csv
import json
import re
import subprocess
import tarfile
import tempfile
from collections.abc import Iterable, Iterator
from contextlib import ExitStack
from dataclasses import dataclass, replace
from itertools import pairwise
from pathlib import Path
from typing import Any

import duckdb

from pipeline.commands.update import HPV, HPV_STATE, copy_state
from pipeline.shared.contract import MUNICIPALITIES, read_municipalities
from pipeline.sources.registry import SOURCE_DEFINITIONS

COLUMNS = ("file", "path", "value", "source", "period", "conditions", "citation", "uf")
CITATION = "Ao citar o Observatório do Câncer no Brasil, cite também as fontes originais."
DEFAULT_CONDITIONS = (
    "Dados de terceiros; "
    "consulte as condições de cada fonte na metodologia. "
    "A licença do código não se aplica aos dados. IBGE: citar a fonte."
)
DEFAULT_SOURCE = {
    "name": "IBGE e fontes dos indicadores",
    "url": "https://github.com/kvojps/brazil-cancer-map",
    "conditions": (
        "Dados públicos de terceiros, com citação das fontes originais. "
        "Condições específicas no manifesto e nas tabelas dos indicadores; "
        "a licença do código não se aplica."
    ),
}
MAX_ASSET_BYTES = 2 * 1024**3
MAX_LINE_BYTES = 64 * 1024**2
READ_TABLE = {
    "csv": (
        "SELECT file, path, value "
        f"FROM read_csv(?, all_varchar = true, max_line_size = {MAX_LINE_BYTES})"
    ),
    "parquet": "SELECT file, path, value FROM read_parquet(?)",
}


def export_assets(directory: Path, state_dir: Path | None, output: Path) -> list[Path]:
    """Export the open data and, when given, the resumable state that goes along."""
    assets = export_release(directory, output)
    if state_dir is not None:
        assets.extend(export_state(state_dir, output))
    return assets


def export_release(directory: Path, output: Path) -> list[Path]:
    """Export every contract value, grouped by indicator or context, in CSV and Parquet.

    Paths are JSON arrays of object keys and integer array indexes. Values are
    JSON records, arrays or scalars; this preserves nulls, types and nesting.
    Source metadata is recorded on the first row for each source and period in each table.
    Every row inside a municipality or immediate region carries its UF.
    """
    manifest = json.loads((directory / "manifest.json").read_text())
    output.mkdir(parents=True, exist_ok=True)
    tables = _write_csv_tables(_contract_rows(directory, manifest), _read_ufs(directory), output)
    return tables + _convert_to_parquet(tables)


@dataclass(frozen=True)
class _Ufs:
    """The UF of each place, by code. Some municipalities and regions share the same code."""

    municipalities: dict[str, str]
    immediate_regions: dict[str, str]

    def of(self, path: list[str]) -> str:
        """The UF of the municipality or region a path goes into, or empty when in neither."""
        for key, code in pairwise(path):
            if key == "municipalities":
                return self.municipalities.get(code, "")
            if key == "immediate_regions":
                return self.immediate_regions.get(code, "")
        return ""


def _read_ufs(directory: Path) -> _Ufs:
    listing = read_municipalities(directory) if (directory / MUNICIPALITIES).exists() else []
    return _Ufs(
        municipalities={m["code"]: m["uf"] for m in listing},
        immediate_regions={m["immediate_region"]: m["uf"] for m in listing},
    )


@dataclass(frozen=True)
class _Fragment:
    """A value inside a contract document, with the table it goes to and its origin."""

    table: str
    file: str
    path: list[str]
    value: Any
    source: Any
    period: Any


def _contract_rows(directory: Path, manifest: Any) -> Iterator[_Fragment]:
    """Every fragment that becomes a table row, one document in memory at a time."""
    for file in sorted(directory.rglob("*")):
        if file.suffix in (".json", ".topojson"):
            name = file.relative_to(directory).as_posix()
            document = _whole_document(name, json.loads(file.read_text()), manifest)
            yield from _split(document, manifest)


def _whole_document(name: str, document: Any, manifest: Any) -> _Fragment:
    table = _table_of(name, document)
    if not isinstance(document, dict):
        return _Fragment(table, name, [], document, source={}, period={})
    return _Fragment(
        table,
        name,
        [],
        document,
        source=document.get("source", DEFAULT_SOURCE),
        period=document.get("period", manifest.get("indicators", {})),
    )


def _table_of(name: str, document: Any) -> str:
    if name.startswith("map/"):
        indicator: str = document["indicator"]
        return indicator
    if name.startswith("treatment_flow/"):
        # Context, not an Indicator: its documents carry no 'indicator' key.
        return "treatment_flow"
    if name == "nearest_services.json":
        return "nearest_services"
    return "contract"


def _split(fragment: _Fragment, manifest: Any) -> Iterator[_Fragment]:
    """Divide objects until none of their values is an object or a list."""
    value = fragment.value
    if isinstance(value, dict) and any(isinstance(child, (dict, list)) for child in value.values()):
        for child in _children(fragment, manifest):
            yield from _split(child, manifest)
    else:
        yield fragment


def _children(parent: _Fragment, manifest: Any) -> Iterator[_Fragment]:
    if parent.path == ["indicators"] and parent.file.startswith("profiles/"):
        yield from _profile_blocks(parent, manifest)
        return
    for key, value in parent.value.items():
        child = replace(parent, path=[*parent.path, key], value=value)
        if not parent.path and key == "where_to_treat":
            child = replace(child, table=key, source=value["source"], period=value["period"])
        yield child


def _profile_blocks(indicators: _Fragment, manifest: Any) -> Iterator[_Fragment]:
    """Each profile indicator carries its own source and period per cancer type."""
    for indicator, blocks in indicators.value.items():
        for cancer, block in blocks.items():
            yield _Fragment(
                table=indicator,
                file=indicators.file,
                path=[*indicators.path, indicator, cancer],
                value=block,
                source=block["source"],
                period=block.get("period", manifest["indicators"][indicator][cancer]),
            )


def _write_csv_tables(fragments: Iterable[_Fragment], ufs: _Ufs, output: Path) -> list[Path]:
    """Write each fragment to the CSV of its table, created when its first row arrives."""
    writers: dict[str, Any] = {}
    tables: list[Path] = []
    described: set[tuple[str, str, str]] = set()
    with ExitStack() as stack:
        for fragment in fragments:
            if fragment.table not in writers:
                table = _table_path(output, fragment.table)
                stream = stack.enter_context(table.open("w", newline="", encoding="utf-8"))
                writers[fragment.table] = csv.writer(stream)
                writers[fragment.table].writerow(COLUMNS)
                tables.append(table)
            source = json.dumps(fragment.source, ensure_ascii=False)
            period = json.dumps(fragment.period, ensure_ascii=False)
            origin = (fragment.table, source, period)
            metadata = ("", "", "", "")
            if origin not in described:
                described.add(origin)
                metadata = (source, period, _conditions(fragment.source), CITATION)
            value = json.dumps(fragment.value, ensure_ascii=False)
            writers[fragment.table].writerow(
                (
                    fragment.file,
                    json.dumps(fragment.path),
                    value,
                    *metadata,
                    ufs.of(fragment.path),
                )
            )
    return tables


def _table_path(output: Path, table: str) -> Path:
    if not re.fullmatch(r"[a-z][a-z0-9_]*", table):
        raise ValueError(f"Invalid indicator name: {table}")
    return output / f"{table}.csv"


def _conditions(source: Any) -> Any:
    return (source.get("conditions") if isinstance(source, dict) else None) or DEFAULT_CONDITIONS


def _convert_to_parquet(tables: list[Path]) -> list[Path]:
    converted = []
    with duckdb.connect() as connection:
        for table in tables:
            parquet = table.with_suffix(".parquet")
            connection.read_csv(
                str(table), all_varchar=True, max_line_size=MAX_LINE_BYTES
            ).write_parquet(str(parquet), compression="zstd")
            converted.append(parquet)
    return converted


def restore_release(assets: Path, directory: Path, *, format: str = "parquet") -> None:
    """Rebuild JSON from either complete set of downloaded release tables."""
    if format not in ("csv", "parquet"):
        raise ValueError("Format must be csv or parquet")
    tables = sorted(assets.glob(f"*.{format}"))
    if not tables:
        raise ValueError("No release tables found")
    documents: dict[str, Any] = {}
    for stored in _stored_values(tables, format):
        _place(documents, stored)
    _write_documents(documents, directory)


@dataclass(frozen=True)
class _StoredValue:
    """A table row read back: a value and its place in a contract document."""

    file: str
    path: list[str | int]
    value: Any


def _stored_values(tables: list[Path], format: str) -> Iterator[_StoredValue]:
    with duckdb.connect() as connection:
        for table in tables:
            cursor = connection.execute(READ_TABLE[format], [str(table)])
            while rows := cursor.fetchmany(10000):
                for file, path, value in rows:
                    yield _StoredValue(file, json.loads(path), json.loads(value))


def _place(documents: dict[str, Any], stored: _StoredValue) -> None:
    """Put a value into its document, creating the objects and lists on the way."""
    if not stored.path:
        documents[stored.file] = stored.value
        return
    node = documents.setdefault(stored.file, _container_for(stored.path[0]))
    for key, next_key in pairwise(stored.path):
        node = _enter(node, key, _container_for(next_key))
    last = stored.path[-1]
    if isinstance(node, list):
        _extend_to(node, last)
    node[last] = stored.value


def _container_for(key: str | int) -> Any:
    return [] if isinstance(key, int) else {}


def _enter(node: Any, key: Any, missing: Any) -> Any:
    """The child at a key, which becomes ``missing`` when there is none yet."""
    if not isinstance(node, list):
        return node.setdefault(key, missing)
    _extend_to(node, key)
    if node[key] is None:
        node[key] = missing
    return node[key]


def _extend_to(items: list[Any], index: Any) -> None:
    while len(items) <= index:
        items.append(None)


def _write_documents(documents: dict[str, Any], directory: Path) -> None:
    for name, document in documents.items():
        dest = directory / name
        if not dest.resolve().is_relative_to(directory.resolve()):
            raise ValueError(f"Unsafe contract path: {name}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(document, ensure_ascii=False, separators=(",", ":")))


def publish_release(assets: list[Path], version: str, *, repository: str) -> None:
    """Create a versioned data Release through the authenticated GitHub CLI."""
    if not re.fullmatch(r"data-[A-Za-z0-9][A-Za-z0-9._-]*", version):
        raise ValueError("Data release version must start with data-")
    if not assets or any(asset.stat().st_size >= MAX_ASSET_BYTES for asset in assets):
        raise ValueError("Release requires assets smaller than 2 GiB each")
    subprocess.run(
        [
            "gh",
            "release",
            "create",
            version,
            "--repo",
            repository,
            "--title",
            f"Dados — {version}",
            "--notes",
            "Agregados completos em CSV e Parquet. " + CITATION,
            "--latest",
            *map(str, assets),
        ],
        check=True,
    )


def _state_asset(source: str) -> str:
    """The asset of a source's state: `state-cancer-sim.tar.gz` for `cancer/sim`."""
    return f"state-{source.replace('/', '-')}.tar.gz"


def export_state(directory: Path, output: Path) -> list[Path]:
    """Package resumable clean state, never the local HPV patient audit."""
    output.mkdir(parents=True, exist_ok=True)
    assets = []
    with tempfile.TemporaryDirectory(prefix="release-state-") as temporary:
        snapshot = Path(temporary) / "clean"
        copy_state(directory, snapshot)
        for folder in sorted(snapshot.glob("*/*")):
            name = folder.relative_to(snapshot).as_posix()
            asset = output / _state_asset(name)
            with tarfile.open(asset, "w:gz") as archive:
                archive.add(folder, arcname=name)
            if asset.stat().st_size >= MAX_ASSET_BYTES:
                raise ValueError(f"State asset must be smaller than 2 GiB: {asset.name}")
            assets.append(asset)
    return assets


def restore_state(assets: Path, directory: Path) -> None:
    """Restore a complete state set into a new directory after checking archive paths."""
    files = sorted(assets.glob("state-*.tar.gz"))
    if not files or directory.exists():
        raise ValueError("State restore requires assets and a new output directory")
    # Validate all archives before writing any state.
    for file, source in zip(files, _state_sources(files), strict=True):
        with tarfile.open(file) as archive:
            for member in archive.getmembers():
                if not _is_safe_member(member, source):
                    raise ValueError(f"Unsafe state archive member: {member.name}")
    directory.mkdir(parents=True)
    for file in files:
        with tarfile.open(file) as archive:
            archive.extractall(directory, filter="data")


def _state_sources(files: list[Path]) -> list[str]:
    """The source of each state asset; reject unknown ones and the format of older Releases."""
    names = [definition.name for definition in SOURCE_DEFINITIONS]
    sources = {_state_asset(name): name for name in names}
    without_group = {_state_asset(name.rpartition("/")[2]) for name in names}
    for file in files:
        if file.name in without_group:
            raise ValueError(
                f"{file.name} comes from an older Release, with state folders that have no group: "
                "restore it with the code of its version (see docs/reproducibility.md)"
            )
        if file.name not in sources:
            raise ValueError(f"Unknown state source: {file.name}")
    return [sources[file.name] for file in files]


def _is_safe_member(member: tarfile.TarInfo, source: str) -> bool:
    """Whether a member stays in its source's folder and is not part of the HPV audit."""
    path = Path(member.name)
    if path.is_absolute() or ".." in path.parts or not path.is_relative_to(source):
        return False
    if source == HPV and member.isfile():
        return member.name in {f"{HPV}/{name}" for name in HPV_STATE}
    return member.isfile() or member.isdir()
