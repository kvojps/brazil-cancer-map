"""Dependency rules between the parts of the pipeline package, and the modules
of each source (spec #112, ADR 16).

``ALLOWED`` states what each part may import from the package. Each source lives
in a group: the common one or an Observatory. A source may also import itself,
and nothing else in ``sources/`` but the base. The HPV audit command is the only
one that reaches into a source.

``SOURCE_MODULES`` states the modules that any source may have. A module named
after its subject has to be declared in ``EXTRA_MODULES``.
"""

import ast
from pathlib import Path

import pytest

from pipeline.paths import PIPELINE_DIR

PACKAGE = "pipeline"
BASE = "sources.base"
REGISTRY = "sources.registry"
GROUPS = {"common", "cancer", "heart_stroke"}
"""The folders of ``sources/``: the common sources and one per Observatory."""

ANY_GROUP = "sources.*"
ANY_SOURCE = "sources.*.*"

ALLOWED: dict[str, set[str]] = {
    "__init__": set(),
    "__main__": {"cli", REGISTRY},
    "cli": {"paths", BASE, REGISTRY, "commands"},
    "paths": set(),
    "shared": {"paths", "shared"},
    "commands": {"paths", "shared", BASE, REGISTRY, "commands"},
    "sources": set(),
    BASE: set(),
    REGISTRY: {"paths", BASE, ANY_GROUP, ANY_SOURCE},
    ANY_GROUP: set(),
    ANY_SOURCE: {"paths", "shared", BASE},
}
"""Every part of the package, with the other parts it may import."""

EXCEPTIONS = {("pipeline.commands.hpv_audit", "sources.cancer.hpv")}
"""Single modules allowed to import a part that the rest of their part may not."""

SOURCE_MODULES = {
    "__init__",
    "source",
    "download",
    "clean",
    "compute",
    "validate",
    "export",
    "state",
    "models",
}
"""The class, one module for each step with work to do, the local state and the types."""

EXTRA_MODULES = {
    "cancer/painel": {"displacement", "treatment_flow"},
    "cancer/hpv": {"audit", "historical_inputs", "vaccination_data"},
}
"""Modules named after a subject of the domain, by group and source."""


def _module_name(path: Path, root: Path) -> str:
    parts = list(path.relative_to(root).with_suffix("").parts)
    if parts[-1] == "__init__":
        parts.pop()
    return ".".join([PACKAGE, *parts])


def _imports(path: Path, root: Path) -> set[str]:
    """Every module a file imports, with relative imports resolved."""
    module = _module_name(path, root)
    package = module if path.name == "__init__.py" else module.rpartition(".")[0]
    found: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(), filename=str(path))):
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            base = node.module or ""
            if node.level:
                anchor = package.split(".")[: len(package.split(".")) - node.level + 1]
                base = ".".join([*anchor, *([base] if base else [])])
            found.add(base)
            found.update(f"{base}.{alias.name}" for alias in node.names)
    return found


def _part_of(module: str) -> str:
    """The part a module belongs to: a root module or folder, a direct child of
    `sources`, or a source inside its group."""
    parts = module.split(".")[1:]
    if not parts:
        return "__init__"
    if parts[0] != "sources":
        return parts[0]
    return ".".join(parts[:3] if parts[1:2] and parts[1] in GROUPS else parts[:2])


def _rule_of(part: str) -> str:
    """The key of ``ALLOWED`` for a part. An unknown part is its own key, and has no rule."""
    _, *inside = part.split(".")
    if not inside or inside[0] not in GROUPS:
        return part
    return ANY_GROUP if len(inside) == 1 else ANY_SOURCE


def _allowed_to(part: str) -> set[str]:
    rule = _rule_of(part)
    allowed = ALLOWED.get(rule, set())
    if rule == ANY_SOURCE:
        # `from pipeline.sources.cancer import sim` also names the group, which holds nothing.
        return allowed | {part, part.rpartition(".")[0]}
    return allowed


def _may_import(module: str, imported: str) -> bool:
    allowed = _allowed_to(_part_of(module))
    part = _part_of(imported)
    return (
        part in allowed
        or _rule_of(part) in allowed
        or (module, part) in EXCEPTIONS
        # `from pipeline.sources import base` names the package itself, which holds nothing.
        or (part == "sources" and BASE in allowed)
    )


def _checked_files(root: Path) -> list[Path]:
    """The package's own modules, without tests and Node tooling."""
    return [
        path
        for path in root.rglob("*.py")
        if path.relative_to(root).parts[0] not in {"tests", "node_modules"}
    ]


def violations(root: Path) -> list[str]:
    """Imports in the package at ``root`` that break the dependency rules."""
    broken: set[str] = set()
    for path in _checked_files(root):
        module = _module_name(path, root)
        for imported in _imports(path, root):
            if imported.startswith(f"{PACKAGE}.") and not _may_import(module, imported):
                broken.add(f"{module} imports {_part_of(imported)}")
    return sorted(broken)


def misplaced(root: Path) -> list[str]:
    """Modules outside every known part, so that no rule was decided for them."""
    parts = {_part_of(_module_name(path, root)) for path in _checked_files(root)}
    return sorted(part for part in parts if _rule_of(part) not in ALLOWED)


def unexpected_modules(root: Path) -> list[str]:
    """Modules of the sources whose names are neither allowed nor declared."""
    found = []
    for path in (root / "sources").glob("*/**/*.py"):
        group, *inside = path.relative_to(root / "sources").with_suffix("").parts
        if inside == ["__init__"]:
            continue
        source, *module = inside
        allowed = SOURCE_MODULES | EXTRA_MODULES.get(f"{group}/{source}", set())
        if ".".join(module) not in allowed:
            found.append(".".join([group, *inside]))
    return sorted(found)


def _write(root: Path, files: dict[str, str]) -> Path:
    for name, text in files.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
    return root


def test_pipeline_follows_the_dependency_rules() -> None:
    assert violations(PIPELINE_DIR) == []


def test_every_module_belongs_to_a_known_part() -> None:
    assert misplaced(PIPELINE_DIR) == []


def test_every_source_has_only_the_modules_of_the_format() -> None:
    assert unexpected_modules(PIPELINE_DIR) == []


def test_every_declared_extra_module_exists() -> None:
    sources = PIPELINE_DIR / "sources"

    assert [
        f"{name}.{module}"
        for name, modules in EXTRA_MODULES.items()
        for module in modules
        if not (sources / name / f"{module}.py").exists()
    ] == []


def test_a_module_outside_the_format_is_unexpected(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "sources/base.py": "",
            "sources/cancer/sim/__init__.py": "",
            "sources/cancer/sim/clean.py": "",
            "sources/cancer/sim/helpers.py": "",
            "sources/cancer/sim/persistence.py": "",
            "sources/cancer/sim/treatment_flow.py": "",
            "sources/cancer/sim/steps/clean.py": "",
        },
    )

    assert unexpected_modules(root) == [
        "cancer.sim.helpers",
        "cancer.sim.persistence",
        "cancer.sim.steps.clean",
        "cancer.sim.treatment_flow",
    ]


def test_the_dependency_rules_reach_every_part() -> None:
    checked = {_part_of(_module_name(path, PIPELINE_DIR)) for path in _checked_files(PIPELINE_DIR)}

    assert ALLOWED.keys() - {ANY_GROUP, ANY_SOURCE} <= checked
    assert {"sources.cancer.hpv", "sources.cancer.sim"} <= checked


def test_a_module_outside_the_known_parts_is_misplaced(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "cli.py": "",
            "operations/update.py": "",
            "registry.py": "",
            "sources/cancer/a/source.py": "",
            "tests/test_a.py": "",
        },
    )

    assert misplaced(root) == ["operations", "registry"]


def test_a_source_outside_the_groups_is_misplaced(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "sources/base.py": "",
            "sources/common/__init__.py": "",
            "sources/common/mesh/source.py": "",
            "sources/heart_stroke/sim/source.py": "",
            "sources/sim/source.py": "",
            "sources/stray.py": "",
        },
    )

    assert misplaced(root) == ["sources.sim", "sources.stray"]


def test_a_module_loose_in_a_group_is_unexpected(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {"sources/cancer/__init__.py": "", "sources/cancer/helpers.py": ""},
    )

    assert unexpected_modules(root) == ["cancer.helpers"]


@pytest.mark.parametrize(
    "module,imported",
    [
        ("shared/contract.py", "sources"),
        ("shared/contract.py", "sources.base"),
        ("shared/contract.py", "sources.cancer.sim"),
        ("shared/contract.py", "sources.heart_stroke.sim"),
        ("shared/contract.py", "sources.common.mesh"),
        ("shared/statistics/trend.py", "commands"),
        ("shared/statistics/trend.py", "cli"),
        ("sources/cancer/sim/source.py", "sources.cancer.cnes"),
        ("sources/cancer/sim/source.py", "sources.common.popsvs"),
        ("sources/cancer/sim/source.py", "sources.heart_stroke"),
        ("sources/cancer/sim/source.py", "sources.heart_stroke.sim"),
        ("sources/heart_stroke/sim/source.py", "sources.cancer.sim"),
        ("sources/common/mesh/source.py", "sources.cancer.sim"),
        ("sources/common/mesh/source.py", "sources.heart_stroke.sim"),
        ("sources/common/mesh/source.py", "sources.common.popsvs"),
        ("sources/cancer/__init__.py", "sources.cancer.sim"),
        ("sources/cancer/sim/source.py", "sources.registry"),
        ("sources/cancer/sim/source.py", "commands"),
        ("sources/cancer/sim/source.py", "cli"),
        ("sources/base.py", "sources.registry"),
        ("sources/base.py", "sources.cancer.sim"),
        ("sources/__init__.py", "sources.registry"),
        ("sources/__init__.py", "sources.cancer.sim"),
        ("sources/registry.py", "shared"),
        ("sources/registry.py", "commands"),
        ("sources/registry.py", "cli"),
        ("commands/run.py", "sources.cancer.hpv"),
        ("commands/release.py", "sources.cancer.sim"),
        ("commands/update.py", "cli"),
        ("commands/hpv_audit.py", "sources.cancer.sim"),
        ("cli.py", "shared"),
        ("cli.py", "sources.cancer.hpv"),
        ("paths.py", "shared"),
    ],
)
def test_an_import_against_the_direction_is_a_violation(
    tmp_path: Path, module: str, imported: str
) -> None:
    root = _write(tmp_path, {module: f"import pipeline.{imported}\n"})

    assert violations(root) == [f"{_module_name(root / module, root)} imports {imported}"]


@pytest.mark.parametrize(
    "module,imported",
    [
        ("__main__.py", ["cli", "sources.registry"]),
        ("cli.py", ["paths", "sources.base", "sources.registry", "commands.run"]),
        ("commands/release.py", ["paths", "shared.contract", "sources.base", "commands.update"]),
        ("commands/update.py", ["sources.registry"]),
        ("commands/hpv_audit.py", ["sources.cancer.hpv.audit"]),
        (
            "sources/registry.py",
            ["paths", "sources.base", "sources.cancer.sim", "sources.cancer.hpv"],
        ),
        (
            "sources/cancer/sim/source.py",
            ["paths", "shared.contract", "sources.base", "sources.cancer.sim.x"],
        ),
        ("shared/contract.py", ["paths", "shared.territory"]),
    ],
)
def test_an_import_along_the_direction_is_accepted(
    tmp_path: Path, module: str, imported: list[str]
) -> None:
    text = "import json\n" + "".join(f"from pipeline.{name} import X\n" for name in imported)

    assert violations(_write(tmp_path, {module: text})) == []


def test_every_import_form_is_checked(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "shared/download.py": "from pipeline import cli\n",
            "shared/statistics/trend.py": "from ... import commands\n",
            "sources/cancer/a/__init__.py": "from . import model\nfrom .model import A\n",
            "sources/cancer/a/model.py": "from pipeline.sources import base\n",
            "sources/cancer/b.py": "from pipeline.sources.cancer import a\n",
            "sources/cancer/c/__init__.py": "from ..a import model\n",
            "sources/cancer/d/source.py": "def late():\n    from ...registry import SOURCES\n",
        },
    )

    assert violations(root) == [
        "pipeline.shared.download imports cli",
        "pipeline.shared.statistics.trend imports commands",
        "pipeline.sources.cancer.b imports sources.cancer.a",
        "pipeline.sources.cancer.c imports sources.cancer.a",
        "pipeline.sources.cancer.d.source imports sources.registry",
    ]
