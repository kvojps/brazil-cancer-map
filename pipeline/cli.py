"""Pipeline command line: parse the arguments and call the flow of the command."""

import argparse
import subprocess
import sys
from collections.abc import Sequence
from pathlib import Path

from pipeline.commands.compare import compare
from pipeline.commands.hpv_audit import run_hpv_audit
from pipeline.commands.release import (
    export_assets,
    publish_release,
    restore_release,
    restore_state,
)
from pipeline.commands.run import observatories, run_sources, sources_of
from pipeline.commands.update import update_sources
from pipeline.paths import CLEAN_DIR, REPO_DIR, SITE_DATA_DIR
from pipeline.sources.base import STEPS, Source

STEP_ORDER = " → ".join(STEPS)


def main(argv: Sequence[str], sources: Sequence[Source]) -> int:
    """Run the chosen command and return the exit code. `run` uses the given sources."""
    parser = _build_parser()
    args = parser.parse_args(argv)
    if args.command == "run":
        return _run(parser, args, sources)
    try:
        return 0 if _execute(args) else 1
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"{args.command} failed: {error}", file=sys.stderr)
        return 1


def _run(
    parser: argparse.ArgumentParser, args: argparse.Namespace, sources: Sequence[Source]
) -> int:
    if args.year is not None:
        parser.error("Use hpv-audit --step download or clean --year for patient microdata")
    names = [source.name for source in sources]
    if args.list:
        print(f"Steps: {STEP_ORDER}")
        print("Sources: " + (", ".join(names) or "none registered"))
        return 0
    if args.source is not None:
        if args.source not in names:
            parser.error(
                f"unknown source: {args.source!r} (available: {', '.join(names) or 'none'})"
            )
        sources = [source for source in sources if source.name == args.source]
    if args.observatory is not None:
        available = observatories(sources)
        if args.observatory not in available:
            parser.error(
                f"unknown Observatory: {args.observatory!r} "
                f"(available: {', '.join(available) or 'none'})"
            )
        sources = sources_of(sources, args.observatory)
    steps = list(STEPS) if args.step is None else [args.step]
    return 0 if run_sources(sources, steps) else 1


def _execute(args: argparse.Namespace) -> bool:
    """Call the flow of any command but `run`; return whether everything passed."""
    match args.command:
        case "update":
            return update_sources(args.source, args.data_dir, args.clean_dir, args.output)
        case "compare":
            return compare(args.contract, args.tables, args.path_map, args.new_data_version)
        case "hpv-audit":
            run_hpv_audit(args.step, args.year)
        case "export-release":
            export_assets(args.data_dir, args.state_dir, args.output)
        case "release":
            assets = export_assets(args.data_dir, args.state_dir, args.output)
            publish_release(assets, args.version, repository=args.repository)
        case "restore-release":
            restore_release(args.assets, args.output, format=args.format)
        case "restore-state":
            restore_state(args.assets, args.output)
    return True


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m pipeline")
    sub = parser.add_subparsers(dest="command", required=True)
    run = sub.add_parser(
        "run",
        help="run the pipeline",
        description=f"Steps, in order: {STEP_ORDER}.",
    )
    selection = run.add_mutually_exclusive_group()
    selection.add_argument("--source", help="run only this source, as in cancer/sim")
    selection.add_argument(
        "--observatory", help="run only the common sources and those of this Observatory"
    )
    run.add_argument("--step", choices=list(STEPS), help="run only this step")
    run.add_argument("--list", action="store_true", help="show steps and sources without running")
    run.add_argument("--year", type=int, help="legacy option; use hpv-audit --year for microdata")
    update = sub.add_parser(
        "update", help="prepare a local update for review, without changing live JSON"
    )
    update.add_argument(
        "--source", action="append", required=True, help="source to update, as in cancer/sim"
    )
    update.add_argument("--data-dir", type=Path, default=SITE_DATA_DIR)
    update.add_argument("--clean-dir", type=Path, default=CLEAN_DIR)
    update.add_argument("--output", type=Path, required=True)
    audit = sub.add_parser(
        "hpv-audit", help="explicitly download, reduce or reconstruct local patient audit"
    )
    audit.add_argument("--step", choices=("download", "clean", "compute"), required=True)
    audit.add_argument("--year", type=int)
    for command in ("export-release", "release"):
        release = sub.add_parser(
            command,
            help="export open data"
            if command == "export-release"
            else "export and publish a data Release",
        )
        release.add_argument("--data-dir", type=Path, default=SITE_DATA_DIR)
        release.add_argument(
            "--state-dir", type=Path, help="include resumable clean state, excluding the HPV audit"
        )
        release.add_argument("--output", type=Path, default=REPO_DIR / "data" / "release")
        if command == "release":
            release.add_argument("version", help="version tag beginning with data-")
            release.add_argument("--repository", default="kvojps/brazil-cancer-map")
    restore = sub.add_parser("restore-release", help="rebuild site JSON from downloaded open data")
    restore.add_argument("--assets", type=Path, required=True)
    restore.add_argument("--output", type=Path, default=SITE_DATA_DIR)
    restore.add_argument("--format", choices=("csv", "parquet"), default="parquet")
    state = sub.add_parser(
        "restore-state", help="restore downloaded clean state to a new directory"
    )
    state.add_argument("--assets", type=Path, required=True)
    state.add_argument("--output", type=Path, required=True)
    comparison = sub.add_parser(
        "compare", help="fail when published data changed beyond the declared differences"
    )
    pair = ("REFERENCE", "CANDIDATE")
    comparison.add_argument("--contract", type=Path, nargs=2, metavar=pair, help="JSON directories")
    comparison.add_argument("--tables", type=Path, nargs=2, metavar=pair, help="Release assets")
    comparison.add_argument("--path-map", type=Path, help="JSON object of old paths to new paths")
    comparison.add_argument(
        "--new-data-version", metavar="NAME", help="the name the data version must change to"
    )
    return parser
