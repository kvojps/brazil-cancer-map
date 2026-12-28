"""Lossless tabular exports of the public data contract, without recomputation."""

import csv
import json
import re
import subprocess
from contextlib import ExitStack
from pathlib import Path
from typing import Any

import duckdb

COLUMNS = ("file", "path", "value", "source", "period", "conditions", "citation")
CITATION = "Ao citar o Observatório do Câncer no Brasil, cite também as fontes originais."
MAX_ASSET_BYTES = 2 * 1024**3


def export_assets(directory: Path, state_dir: Path | None, output: Path) -> list[Path]:
    """Export the open data and, when given, the resumable state that goes along."""
    assets = export_release(directory, output)
    if state_dir is not None:
        assets.extend(export_state(state_dir, output))
    return assets


def export_release(directory: Path, output: Path) -> list[Path]:  # noqa: C901
    """Export every contract value, grouped by indicator or context, in CSV and Parquet.

    Paths are JSON arrays of object keys and integer array indexes. Values are
    JSON records, arrays or scalars; this preserves nulls, types and nesting.
    Source metadata is recorded on the first row for each source and period in each table.
    """
    manifest = json.loads((directory / "manifest.json").read_text())
    output.mkdir(parents=True, exist_ok=True)
    writers: dict[str, Any] = {}
    assets: list[Path] = []
    metadata_seen: set[tuple[str, str, str]] = set()
    with ExitStack() as stack:

        def write(
            group: str, file: str, path: list[str | int], value: Any, source: Any, period: Any
        ) -> None:
            if not re.fullmatch(r"[a-z][a-z0-9_]*", group):
                raise ValueError(f"Invalid indicator name: {group}")
            if group not in writers:
                asset = output / f"{group}.csv"
                writer = csv.writer(
                    stack.enter_context(asset.open("w", newline="", encoding="utf-8"))
                )
                writer.writerow(COLUMNS)
                writers[group] = writer
                assets.append(asset)
            conditions = source.get("conditions") if isinstance(source, dict) else None
            encoded_source = json.dumps(source, ensure_ascii=False)
            encoded_period = json.dumps(period, ensure_ascii=False)
            metadata_key = (group, encoded_source, encoded_period)
            first = metadata_key not in metadata_seen
            metadata_seen.add(metadata_key)
            writers[group].writerow(
                (
                    file,
                    json.dumps(path),
                    json.dumps(value, ensure_ascii=False),
                    encoded_source if first else "",
                    encoded_period if first else "",
                    (
                        conditions
                        or "Dados de terceiros; "
                        "consulte as condições de cada fonte na metodologia. "
                        "A licença do código não se aplica aos dados. IBGE: citar a fonte."
                    )
                    if first
                    else "",
                    CITATION if first else "",
                )
            )

        def walk(
            value: Any, path: list[str | int], group: str, file: str, source: Any, period: Any
        ) -> None:
            if (
                isinstance(value, dict)
                and value
                and any(isinstance(child, (dict, list)) for child in value.values())
            ):
                for key, child in value.items():
                    if path == ["indicators"] and file.startswith("profiles/"):
                        # Each profile indicator carries its own source and period per cancer type.
                        for cancer, block in child.items():
                            walk(
                                block,
                                [*path, key, cancer],
                                key,
                                file,
                                block["source"],
                                block.get("period", manifest["indicators"][key][cancer]),
                            )
                    elif not path and key == "where_to_treat":
                        walk(child, [key], key, file, child["source"], child["period"])
                    else:
                        walk(child, [*path, key], group, file, source, period)
            else:
                write(group, file, path, value, source, period)

        for file in sorted(directory.rglob("*")):
            if file.suffix not in (".json", ".topojson"):
                continue
            document = json.loads(file.read_text())
            name = file.relative_to(directory).as_posix()
            if name.startswith("map/"):
                group = document["indicator"]
            elif name.startswith("treatment_flow/"):
                # Context, not an Indicator: its documents carry no 'indicator' key.
                group = "treatment_flow"
            else:
                group = "contract"
            walk(
                document,
                [],
                group,
                name,
                document.get(
                    "source",
                    {
                        "name": "IBGE e fontes dos indicadores",
                        "url": "https://github.com/kvojps/brazil-cancer-map",
                        "conditions": (
                            "Dados públicos de terceiros, com citação das fontes originais. "
                            "Condições específicas no manifesto e nas tabelas dos indicadores; "
                            "a licença do código não se aplica."
                        ),
                    },
                )
                if isinstance(document, dict)
                else {},
                document.get("period", manifest.get("indicators", {}))
                if isinstance(document, dict)
                else {},
            )
    with duckdb.connect() as connection:
        for asset in list(assets):
            parquet = asset.with_suffix(".parquet")
            connection.read_csv(
                str(asset), all_varchar=True, max_line_size=64 * 1024**2
            ).write_parquet(str(parquet), compression="zstd")
            assets.append(parquet)
    return assets


def restore_release(assets: Path, directory: Path, *, format: str = "parquet") -> None:  # noqa: C901
    """Rebuild JSON from either complete set of downloaded release tables."""
    if format not in ("csv", "parquet"):
        raise ValueError("Format must be csv or parquet")
    documents: dict[str, Any] = {}
    files = sorted(assets.glob(f"*.{format}"))
    if not files:
        raise ValueError("No release tables found")
    with duckdb.connect() as connection:
        for file in files:
            # The query below reads this variable by its name.
            relation = (  # noqa: F841
                connection.read_parquet(str(file))
                if format == "parquet"
                else connection.read_csv(str(file), all_varchar=True, max_line_size=64 * 1024**2)
            )
            cursor = connection.execute("SELECT file, path, value FROM relation")
            while rows := cursor.fetchmany(10000):
                for name, encoded_path, encoded_value in rows:
                    path = json.loads(encoded_path)
                    value = json.loads(encoded_value)
                    if not path:
                        documents[name] = value
                        continue
                    node = documents.setdefault(name, [] if isinstance(path[0], int) else {})
                    for index, key in enumerate(path):
                        last = index == len(path) - 1
                        child = value if last else ([] if isinstance(path[index + 1], int) else {})
                        if isinstance(node, list):
                            while len(node) <= key:
                                node.append(None)
                            if last or node[key] is None:
                                node[key] = child
                        elif last:
                            node[key] = child
                        else:
                            node.setdefault(key, child)
                        node = node[key]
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


def export_state(directory: Path, output: Path) -> list[Path]:
    """Package resumable clean state, never the local HPV patient audit."""
    import tarfile
    import tempfile

    from pipeline.commands.update import copy_state

    output.mkdir(parents=True, exist_ok=True)
    assets = []
    with tempfile.TemporaryDirectory(prefix="release-state-") as temporary:
        snapshot = Path(temporary) / "clean"
        copy_state(directory, snapshot)
        for folder in sorted(snapshot.iterdir()):
            asset = output / f"state-{folder.name}.tar.gz"
            with tarfile.open(asset, "w:gz") as archive:
                archive.add(folder, arcname=folder.name)
            if asset.stat().st_size >= MAX_ASSET_BYTES:
                raise ValueError(f"State asset must be smaller than 2 GiB: {asset.name}")
            assets.append(asset)
    return assets


def restore_state(assets: Path, directory: Path) -> None:
    """Restore a complete state set into a new directory after checking archive paths."""
    import tarfile

    from pipeline.sources.registry import create_sources

    files = sorted(assets.glob("state-*.tar.gz"))
    if not files or directory.exists():
        raise ValueError("State restore requires assets and a new output directory")
    names = {source.name for source in create_sources()}
    # Validate all archives before writing any state.
    for file in files:
        source = file.name[len("state-") : -len(".tar.gz")]
        if source not in names:
            raise ValueError(f"Unknown state source: {source}")
        with tarfile.open(file) as archive:
            for member in archive.getmembers():
                path = Path(member.name)
                if (
                    path.is_absolute()
                    or ".." in path.parts
                    or not path.parts
                    or path.parts[0] != source
                    or not (member.isfile() or member.isdir())
                    or (
                        source == "hpv"
                        and member.isfile()
                        and member.name not in ("hpv/official.json", "hpv/census.parquet")
                    )
                ):
                    raise ValueError(f"Unsafe state archive member: {member.name}")
    directory.mkdir(parents=True)
    for file in files:
        with tarfile.open(file) as archive:
            archive.extractall(directory, filter="data")
