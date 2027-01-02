"""Extract the IBGE shapefile and simplify it with mapshaper."""

import subprocess
import tempfile
import zipfile
from pathlib import Path

from pipeline.paths import MAPSHAPER

SHAPEFILE = "BR_Municipios_2025"
"""Name of the shapefile's members in the IBGE archive, without the extension."""

SIMPLIFY = "1.5%"
"""Share of vertices kept. 1.5% lands at ~0.7 MB gzip (common spec, section 13: 1–2%)."""

OPERATIONAL_AREA = r"/^\d\d0000\d$/"
"""IBGE codes of the "Áreas Operacionais" (Lagoa Mirim, Lagoa dos Patos): no health data."""

ATTRIBUTES = ["CD_MUN", "NM_MUN", "SIGLA_UF", "CD_RGI", "NM_RGI"]
GEOMETRY_PROPERTIES = ["CD_MUN", "CD_RGI"]


def build_mesh(source: Path, *, topojson: Path, attributes: Path) -> None:
    """Turn the IBGE mesh into the map's TopoJSON and the list of municipalities.

    Both outputs leave out the lagoons and carry `CD_MUN` with the 6-digit code
    used by DATASUS. The TopoJSON keeps only `CD_MUN` and `CD_RGI`, under the
    object `municipalities`.
    """
    if not MAPSHAPER.exists():
        raise FileNotFoundError(f"{MAPSHAPER} not found: run `npm ci` in pipeline/")
    topojson.parent.mkdir(parents=True, exist_ok=True)
    attributes.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            str(MAPSHAPER),
            "-i",
            str(source),
            "encoding=utf-8",
            "-filter",
            f"!{OPERATIONAL_AREA}.test(CD_MUN)",
            "-each",
            "CD_MUN = String(CD_MUN).slice(0, 6)",
            "-filter-fields",
            ",".join(ATTRIBUTES),
            "-rename-layers",
            "municipalities",
            "-o",
            str(attributes),
            "format=json",
            "force",
            "-filter-fields",
            ",".join(GEOMETRY_PROPERTIES),
            "-simplify",
            SIMPLIFY,
            "weighted",
            "keep-shapes",
            "-o",
            str(topojson),
            "format=topojson",
            "quantization=1e5",
            "force",
        ],
        check=True,
        capture_output=True,
        text=True,
    )


def clean_mesh(mesh_zip: Path, *, topojson: Path, attributes: Path) -> None:
    """Build the map and the list of municipalities from the archive that IBGE publishes."""
    with tempfile.TemporaryDirectory() as workdir, zipfile.ZipFile(mesh_zip) as archive:
        for member in archive.namelist():
            if Path(member).stem == SHAPEFILE:
                archive.extract(member, workdir)
        shapefile = next(Path(workdir).rglob(f"{SHAPEFILE}.shp"))
        build_mesh(shapefile, topojson=topojson, attributes=attributes)
