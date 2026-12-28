"""Download the IBGE mesh and the official list of municipalities."""

from pathlib import Path

from pipeline.shared.download import Transport, fetch

MESH_URL = (
    "https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/"
    "malhas_municipais/municipio_2025/Brasil/BR_Municipios_2025.zip"
)
MUNICIPALITIES_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
"""IBGE's official list of municipalities: the reference for validation."""

MESH_ZIP = "BR_Municipios_2025.zip"
RAW_REFERENCE = "ibge_municipalities.json"


def download_mesh(raw_dir: Path, transport: Transport | None) -> None:
    fetch(MESH_URL, raw_dir / MESH_ZIP, transport=transport)
    fetch(MUNICIPALITIES_URL, raw_dir / RAW_REFERENCE, transport=transport)
