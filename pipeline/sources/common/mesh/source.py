"""IBGE 2025 municipal mesh: geometry and immediate region of each municipality."""

from pathlib import Path

from pipeline.paths import CLEAN_DIR, RAW_DIR, SITE_DATA_DIR
from pipeline.shared.contract import publish_together
from pipeline.shared.download import Transport

from . import state
from .clean import clean_mesh
from .download import MESH_ZIP, RAW_REFERENCE, download_mesh
from .export import map_files
from .models import MeshMunicipality, Topology
from .validate import check_mesh


class MeshSource:
    """The map geometry and each municipality's immediate region."""

    name = "common/mesh"

    def __init__(
        self,
        *,
        raw_dir: Path = RAW_DIR / "mesh",
        clean_dir: Path = CLEAN_DIR / "common" / "mesh",
        site_data_dir: Path = SITE_DATA_DIR,
        transport: Transport | None = None,
    ) -> None:
        self._raw_dir, self._clean_dir, self._site_data_dir = raw_dir, clean_dir, site_data_dir
        self._transport = transport

    def download(self) -> None:
        download_mesh(self._raw_dir, self._transport)

    def clean(self) -> None:
        clean_mesh(
            self._raw_dir / MESH_ZIP,
            topojson=self._clean_dir / state.TOPOJSON,
            attributes=self._clean_dir / state.ATTRIBUTES,
        )
        state.write_reference(self._clean_dir, self._raw_dir / RAW_REFERENCE)

    def compute(self) -> None:
        """The mesh has no statistics."""

    def validate(self) -> None:
        self._checked_mesh()

    def export(self) -> None:
        """Publish the geometry and the municipality list, only if the mesh is valid."""
        topology, municipalities = self._checked_mesh()
        publish_together(self._site_data_dir, map_files(topology, municipalities))

    def _checked_mesh(self) -> tuple[Topology, list[MeshMunicipality]]:
        """Read the mesh and make the checks that block the publication."""
        expected = state.read_reference(self._clean_dir)
        topology = state.read_topology(self._clean_dir)
        municipalities = state.read_municipalities(self._clean_dir)
        check_mesh(expected, topology, municipalities)
        return topology, municipalities
