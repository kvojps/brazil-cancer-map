"""Source registry: ordered definitions and factories bound to one working snapshot."""

import re
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path

from pipeline.paths import CLEAN_DIR, SITE_DATA_DIR
from pipeline.sources.base import Source
from pipeline.sources.cancer.cnes import CnesSource
from pipeline.sources.cancer.hpv import HpvSource
from pipeline.sources.cancer.inca import IncaSource
from pipeline.sources.cancer.painel import PainelSource
from pipeline.sources.cancer.sim import SimSource
from pipeline.sources.cancer.siscan import SiscanSource
from pipeline.sources.cancer.vigitel import VigitelSource
from pipeline.sources.common.mesh import MeshSource
from pipeline.sources.common.popsvs import PopsvsSource


@dataclass(frozen=True)
class SourceInput:
    """A named factory argument read from a producer's clean state."""

    source: str
    path: str


SourceFactory = Callable[[Path, Path, Mapping[str, Path]], Source]


@dataclass(frozen=True)
class SourceDefinition:
    """Construction, consumption, update triggers and joint acceptance are distinct."""

    name: str
    factory: SourceFactory
    inputs: Mapping[str, SourceInput] = field(default_factory=dict)
    update_with: tuple[str, ...] = ()
    accept_with: tuple[str, ...] = ()
    includes_all: bool = False


SOURCE_DEFINITIONS = (
    SourceDefinition(
        "common/mesh",
        lambda clean, data, inputs: MeshSource(clean_dir=clean, site_data_dir=data),
        includes_all=True,
    ),
    SourceDefinition("common/popsvs", lambda clean, data, inputs: PopsvsSource(clean_dir=clean)),
    SourceDefinition(
        "cancer/painel",
        lambda clean, data, inputs: PainelSource(clean_dir=clean, site_data_dir=data),
    ),
    SourceDefinition(
        "cancer/cnes", lambda clean, data, inputs: CnesSource(clean_dir=clean, site_data_dir=data)
    ),
    SourceDefinition(
        "cancer/siscan",
        lambda clean, data, inputs: SiscanSource(
            clean_dir=clean, site_data_dir=data, population_path=inputs["population_path"]
        ),
        inputs={"population_path": SourceInput("common/popsvs", "population.parquet")},
        update_with=("common/popsvs",),
        accept_with=("common/popsvs",),
    ),
    SourceDefinition(
        "cancer/siscan_cytopathology",
        lambda clean, data, inputs: SiscanSource(
            indicator="cytopathology",
            clean_dir=clean,
            site_data_dir=data,
            population_path=inputs["population_path"],
        ),
        inputs={"population_path": SourceInput("common/popsvs", "population.parquet")},
        update_with=("common/popsvs",),
        accept_with=("common/popsvs",),
    ),
    SourceDefinition(
        "cancer/sim",
        lambda clean, data, inputs: SimSource(
            clean_dir=clean, site_data_dir=data, population_path=inputs["population_path"]
        ),
        inputs={"population_path": SourceInput("common/popsvs", "population.parquet")},
        update_with=("common/popsvs",),
        accept_with=("common/popsvs",),
    ),
    SourceDefinition(
        "cancer/hpv", lambda clean, data, inputs: HpvSource(clean_dir=clean, site_data_dir=data)
    ),
    SourceDefinition("cancer/inca", lambda clean, data, inputs: IncaSource(site_data_dir=data)),
    SourceDefinition(
        "cancer/vigitel",
        lambda clean, data, inputs: VigitelSource(clean_dir=clean, site_data_dir=data),
    ),
)


SOURCE_NAME = re.compile(r"([a-z][a-z0-9_]*/)?[a-z][a-z0-9_]*")
"""`<group>/<source>`, also the state folder; the group is `common` or an Observatory."""


def validate_registry(registry: Sequence[SourceDefinition]) -> None:
    """Reject invalid definitions before factories or output creation can run."""
    names = [definition.name for definition in registry]
    if len(set(names)) != len(names):
        raise ValueError("Duplicate source names")
    previous: set[str] = set()
    for definition in registry:
        if not SOURCE_NAME.fullmatch(definition.name):
            raise ValueError(f"Invalid source name: {definition.name}")
        references = {dependency.source for dependency in definition.inputs.values()}
        references.update(definition.update_with)
        references.update(definition.accept_with)
        if unknown := references - set(names):
            raise ValueError(f"{definition.name}: unknown sources: {sorted(unknown)}")
        if unordered := references - previous:
            raise ValueError(
                f"{definition.name}: dependencies must precede consumer: {sorted(unordered)}"
            )
        for dependency in definition.inputs.values():
            path = Path(dependency.path)
            if path.is_absolute() or ".." in path.parts:
                raise ValueError(f"{definition.name}: input must stay inside producer state")
        previous.add(definition.name)


def create_sources(
    clean_dir: Path = CLEAN_DIR,
    site_data_dir: Path = SITE_DATA_DIR,
    *,
    registry: Sequence[SourceDefinition] = SOURCE_DEFINITIONS,
) -> list[Source]:
    """Build sources with named input paths from the same working snapshot."""
    validate_registry(registry)
    return [
        definition.factory(
            clean_dir / definition.name,
            site_data_dir,
            {
                argument: clean_dir / dependency.source / dependency.path
                for argument, dependency in definition.inputs.items()
            },
        )
        for definition in registry
    ]


SOURCES = create_sources()
