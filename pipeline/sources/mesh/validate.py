"""Check the mesh against IBGE's list and the map's size against its budget."""

from collections.abc import Iterable, Mapping, Sequence

from .models import MapGeometry, MeshMunicipality, Topology

MAX_GZIP_BYTES = 1_000_000
"""First-visit budget for the geometry (spec, section 13: ~0.6–0.9 MB gzip)."""


class MeshValidationError(Exception):
    pass


def check_mesh(
    expected: Mapping[str, str], topology: Topology, municipalities: Iterable[MeshMunicipality]
) -> None:
    """Same municipalities and immediate regions as IBGE's list, all of them on the map.

    `expected` is IBGE's list: each municipality's code → its immediate region.
    Every problem found is reported in a single error.
    """
    on_map = {g.code: g.immediate_region for g in topology.geometries}
    listed = {m.code: m.immediate_region for m in municipalities}
    problems = [
        *_code_problems(expected, on_map),
        *_geometry_problems(topology.geometries),
    ]
    if listed != on_map:
        problems.append("the municipality list and the map geometry disagree")
    if wrong := sorted(c for c in expected.keys() & on_map.keys() if on_map[c] != expected[c]):
        problems.append(
            f"{len(wrong)} with an immediate region other than IBGE's: {_sample(wrong)}"
        )
    if topology.gzip_bytes > MAX_GZIP_BYTES:
        problems.append(
            f"TopoJSON is {topology.gzip_bytes} bytes gzip, over the {MAX_GZIP_BYTES} budget"
        )
    if problems:
        raise MeshValidationError("; ".join(problems))


def _code_problems(expected: Mapping[str, str], on_map: Mapping[str, str]) -> list[str]:
    problems = []
    if missing := sorted(expected.keys() - on_map.keys()):
        problems.append(f"{len(missing)} municipalities missing from the mesh: {_sample(missing)}")
    if unknown := sorted(on_map.keys() - expected.keys()):
        problems.append(f"{len(unknown)} codes not in IBGE's list: {_sample(unknown)}")
    return problems


def _geometry_problems(geometries: Sequence[MapGeometry]) -> list[str]:
    problems = []
    if empty := sorted(g.code for g in geometries if not g.type):
        problems.append(f"{len(empty)} municipalities without geometry: {_sample(empty)}")
    if len({g.code for g in geometries}) != len(geometries):
        problems.append("repeated municipality codes in the mesh")
    return problems


def _sample(codes: list[str]) -> str:
    return ", ".join(codes[:10]) + (", ..." if len(codes) > 10 else "")
