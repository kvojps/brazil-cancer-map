"""The mesh files in `data/clean/`. mapshaper writes the first two (see `clean`)."""

import gzip
import json
import shutil
from pathlib import Path

from .models import MapGeometry, MeshMunicipality, Topology

TOPOJSON = "municipalities.topojson"
ATTRIBUTES = "municipalities.json"
REFERENCE = "ibge_municipalities.json"


def read_topology(clean_dir: Path) -> Topology:
    path = clean_dir / TOPOJSON
    document = json.loads(path.read_text())
    return Topology(
        document=document,
        geometries=[
            MapGeometry(g["properties"]["CD_MUN"], g["properties"]["CD_RGI"], g.get("type"))
            for g in document["objects"]["municipalities"]["geometries"]
        ],
        gzip_bytes=len(gzip.compress(path.read_bytes(), compresslevel=9)),
    )


def read_municipalities(clean_dir: Path) -> list[MeshMunicipality]:
    return [
        MeshMunicipality(m["CD_MUN"], m["NM_MUN"], m["SIGLA_UF"], m["CD_RGI"], m["NM_RGI"])
        for m in json.loads((clean_dir / ATTRIBUTES).read_text())
    ]


def write_reference(clean_dir: Path, raw_reference: Path) -> None:
    """Keep IBGE's list as downloaded, so that the state validates without the raw files."""
    shutil.copyfile(raw_reference, clean_dir / REFERENCE)


def read_reference(clean_dir: Path) -> dict[str, str]:
    """6-digit code → immediate region code, from IBGE's localities API."""
    localities = json.loads((clean_dir / REFERENCE).read_text())
    return {str(m["id"])[:6]: str(m["regiao-imediata"]["id"]) for m in localities}
