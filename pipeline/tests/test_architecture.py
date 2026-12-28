"""Dependency rules between the parts of the pipeline package, and the modules
of each source (spec #112).

``ALLOWED`` states what each part may import from the package. A source may
also import itself, and nothing else in ``sources/`` but the base. The HPV audit
command is the only one that reaches into a source.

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
ANY_SOURCE = "sources.*"

ALLOWED: dict[str, set[str]] = {
    "__init__": set(),
    "__main__": {"cli", REGISTRY},
    "cli": {"paths", BASE, REGISTRY, "commands"},
    "paths": set(),
    "shared": {"paths", "shared"},
    "commands": {"paths", "shared", BASE, REGISTRY, "commands"},
    "sources": set(),
    BASE: set(),
    REGISTRY: {"paths", BASE, ANY_SOURCE},
    ANY_SOURCE: {"paths", "shared", BASE},
}
"""Every part of the package, with the other parts it may import."""

EXCEPTIONS = {("pipeline.commands.hpv_audit", "sources.hpv")}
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
    "painel": {"treatment_flow"},
    "hpv": {"audit", "historical_inputs", "vaccination_data"},
}
"""Modules named after a subject of the domain, by source."""

PENDING = {
    "cnes",
    "hpv",
    "inca",
    "mesh",
    "painel",
    "popsvs",
    "siscan",
    "vigitel",
}
"""Sources not converted to the format yet: converting one deletes its line."""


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
    """The part a module belongs to: a root module or folder, or a direct child of `sources`."""
    parts = module.split(".")[1:]
    if not parts:
        return "__init__"
    return ".".join(parts[:2]) if parts[0] == "sources" else parts[0]


def _allowed_to(part: str) -> set[str]:
    if part in ALLOWED:
        return ALLOWED[part]
    return ALLOWED[ANY_SOURCE] | {part}


def _is_source(part: str) -> bool:
    return part.startswith("sources.") and part not in ALLOWED


def _may_import(module: str, imported: str) -> bool:
    allowed = _allowed_to(_part_of(module))
    part = _part_of(imported)
    return (
        part in allowed
        or (_is_source(part) and ANY_SOURCE in allowed)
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
    return sorted(part for part in parts if part not in ALLOWED and not _is_source(part))


def unexpected_modules(root: Path) -> list[str]:
    """Modules of the converted sources whose names are neither allowed nor declared."""
    found = []
    for path in (root / "sources").glob("*/**/*.py"):
        source, *module = path.relative_to(root / "sources").with_suffix("").parts
        name = ".".join(module)
        if source not in PENDING and name not in SOURCE_MODULES | EXTRA_MODULES.get(source, set()):
            found.append(f"{source}.{name}")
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


def test_every_converted_source_has_only_the_modules_of_the_format() -> None:
    assert unexpected_modules(PIPELINE_DIR) == []


def test_the_lists_of_modules_name_what_exists() -> None:
    sources = PIPELINE_DIR / "sources"

    assert [name for name in PENDING if not (sources / name / "source.py").exists()] == []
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
            "sources/sim/__init__.py": "",
            "sources/sim/clean.py": "",
            "sources/sim/helpers.py": "",
            "sources/sim/persistence.py": "",
            "sources/sim/treatment_flow.py": "",
            "sources/sim/steps/clean.py": "",
        },
    )

    assert unexpected_modules(root) == [
        "sim.helpers",
        "sim.persistence",
        "sim.steps.clean",
        "sim.treatment_flow",
    ]


def test_the_dependency_rules_reach_every_part() -> None:
    checked = {_part_of(_module_name(path, PIPELINE_DIR)) for path in _checked_files(PIPELINE_DIR)}

    assert ALLOWED.keys() - {ANY_SOURCE} <= checked
    assert {"sources.hpv", "sources.sim"} <= checked


def test_a_module_outside_the_known_parts_is_misplaced(tmp_path: Path) -> None:
    root = _write(
        tmp_path,
        {
            "cli.py": "",
            "operations/update.py": "",
            "registry.py": "",
            "sources/a/source.py": "",
            "tests/test_a.py": "",
        },
    )

    assert misplaced(root) == ["operations", "registry"]


@pytest.mark.parametrize(
    "module,imported",
    [
        ("shared/contract.py", "sources"),
        ("shared/contract.py", "sources.base"),
        ("shared/contract.py", "sources.sim"),
        ("shared/statistics/trend.py", "commands"),
        ("shared/statistics/trend.py", "cli"),
        ("sources/sim/source.py", "sources.cnes"),
        ("sources/sim/source.py", "sources.registry"),
        ("sources/sim/source.py", "commands"),
        ("sources/sim/source.py", "cli"),
        ("sources/base.py", "sources.registry"),
        ("sources/base.py", "sources.sim"),
        ("sources/__init__.py", "sources.registry"),
        ("sources/__init__.py", "sources.sim"),
        ("sources/registry.py", "shared"),
        ("sources/registry.py", "commands"),
        ("sources/registry.py", "cli"),
        ("commands/run.py", "sources.hpv"),
        ("commands/release.py", "sources.sim"),
        ("commands/update.py", "cli"),
        ("commands/hpv_audit.py", "sources.sim"),
        ("cli.py", "shared"),
        ("cli.py", "sources.hpv"),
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
        ("commands/hpv_audit.py", ["sources.hpv.audit"]),
        ("sources/registry.py", ["paths", "sources.base", "sources.sim", "sources.hpv"]),
        ("sources/sim/source.py", ["paths", "shared.contract", "sources.base", "sources.sim.x"]),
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
            "sources/a/__init__.py": "from . import model\nfrom .model import A\n",
            "sources/a/model.py": "from pipeline.sources import base\n",
            "sources/b.py": "from pipeline.sources import a\n",
            "sources/c/__init__.py": "from ..a import model\n",
            "sources/d/source.py": "def late():\n    from ..registry import SOURCES\n",
        },
    )

    assert violations(root) == [
        "pipeline.shared.download imports cli",
        "pipeline.shared.statistics.trend imports commands",
        "pipeline.sources.b imports sources.a",
        "pipeline.sources.c imports sources.a",
        "pipeline.sources.d.source imports sources.registry",
    ]
