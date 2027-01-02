"""Reading and writing the data contract read by the site (common spec, section 15)."""

import json
import subprocess
import tomllib
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any, TypedDict

from pipeline.paths import REPO_DIR

MANIFEST = "manifest.json"
MUNICIPALITIES = "municipalities.json"


class Municipality(TypedDict):
    """One entry of the published list of municipalities."""

    code: str
    name: str
    uf: str
    immediate_region: str


def read_municipalities(directory: Path) -> list[Municipality]:
    """Every municipality of the published mesh."""
    listing: dict[str, list[Municipality]] = json.loads((directory / MUNICIPALITIES).read_text())
    return listing["municipalities"]


def immediate_region_of(municipalities: Iterable[Municipality]) -> dict[str, str]:
    """Each municipality's code → the code of its immediate region."""
    return {m["code"]: m["immediate_region"] for m in municipalities}


def codes_by_uf(municipalities: Iterable[Municipality]) -> dict[str, list[str]]:
    """Each UF → the sorted codes of its municipalities."""
    codes: dict[str, list[str]] = {}
    for municipality in municipalities:
        codes.setdefault(municipality["uf"], []).append(municipality["code"])
    return {uf: sorted(members) for uf, members in codes.items()}


def profile_name(uf: str) -> str:
    """The path of a UF's profile, relative to the data contract's directory."""
    return f"profiles/{uf}.json"


def read_profile(directory: Path, uf: str) -> dict[str, Any]:
    """The published profile of a UF, or an empty one when no source has written it yet."""
    path = directory / profile_name(uf)
    if not path.exists():
        return {"uf": uf, "indicators": {}}
    profile: dict[str, Any] = json.loads(path.read_text())
    return profile


def updated_profiles(
    directory: Path, indicator: str, entries: Mapping[str, Any]
) -> dict[str, object]:
    """The profile files with one indicator replaced and everything else kept.

    `entries` holds the indicator's new content by UF. The result is ready for
    `publish_together`; nothing is written here.
    """
    files: dict[str, object] = {}
    for uf, entry in entries.items():
        profile = read_profile(directory, uf)
        profile["indicators"][indicator] = entry
        files[profile_name(uf)] = profile
    return files


def publish_together(directory: Path, files: dict[str, object]) -> None:
    """Write every file before replacing any, so a failed write leaves the old set whole.

    Keys are paths relative to `directory`; values are serialized as compact JSON.
    """
    staged = []
    for name, content in files.items():
        dest = directory / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        partial = dest.with_name(dest.name + ".part")
        partial.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")))
        staged.append((partial, dest))
    for partial, dest in staged:
        partial.replace(dest)


def updated_manifest(
    directory: Path, *, source: str, extract: dict[str, Any], indicators: dict[str, Any]
) -> dict[str, Any]:
    """The manifest with one source's entries replaced and every other source's kept.

    It records the pipeline version, each source's extraction and each
    indicator's published period, keyed by cancer type.
    """
    path = directory / MANIFEST
    manifest: dict[str, Any] = json.loads(path.read_text()) if path.exists() else {}
    manifest["pipeline_version"] = pipeline_version()
    manifest.setdefault("sources", {})[source] = extract
    manifest.setdefault("indicators", {}).update(indicators)
    return manifest


def pipeline_version() -> str:
    """The version in `pyproject.toml`, plus the git commit when there is one.

    A run with uncommitted pipeline code is marked `-dirty`: its commit alone
    would not reproduce the data. The data it writes does not count.
    """
    version = str(tomllib.loads((REPO_DIR / "pyproject.toml").read_text())["project"]["version"])
    try:
        commit = _git("rev-parse", "--short", "HEAD")
        changed = _git("status", "--porcelain", "--", *PIPELINE_CODE)
    except OSError, subprocess.CalledProcessError:
        return version
    return f"{version}+{commit}" + ("-dirty" if changed else "")


PIPELINE_CODE = ("pipeline", "pyproject.toml", "uv.lock")
"""What produces the data, as opposed to the data itself."""


def _git(*args: str) -> str:
    return subprocess.run(
        ["git", *args], cwd=REPO_DIR, capture_output=True, text=True, check=True
    ).stdout.strip()
