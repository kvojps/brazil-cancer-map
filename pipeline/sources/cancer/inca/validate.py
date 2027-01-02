"""The checks that block the publication of a mistyped edition."""

from collections.abc import Mapping
from datetime import date

from pipeline.shared.territory import CAPITALS

from .models import CANCER_TYPES, Edition, UfEstimate


def check_edition(data: Edition) -> None:
    """Refuse an edition with missing provenance, UFs or cancer types, or impossible counts."""
    _check_provenance(data)
    states = data.get("states", {})
    if set(states) != set(CAPITALS):
        raise ValueError("INCA input must cover all 27 UFs")
    for uf, entry in states.items():
        _check_uf(uf, entry)
    if states["DF"]["state"] != states["DF"]["capital"]:
        raise ValueError("Brasília must use the published Distrito Federal counts")


def _check_provenance(data: Edition) -> None:
    if data.get("edition") != "2026–2028" or data.get("annual_year") != 2026:
        raise ValueError("expected the 2026–2028 INCA edition and annual counts")
    date.fromisoformat(data["extracted_at"])
    if not data.get("extraction_note") or not all(
        data.get("source", {}).get(key) for key in ("name", "url", "conditions")
    ):
        raise ValueError("INCA input requires provenance and extraction notes")


def _check_uf(uf: str, entry: UfEstimate) -> None:
    if entry.get("capital_name") != CAPITALS[uf]:
        raise ValueError(f"INCA capital mismatch for {uf}")
    _check_counts(f"{uf}/state", entry.get("state", {}))
    _check_counts(f"{uf}/capital", entry.get("capital", {}))
    if any(entry["capital"][kind] > entry["state"][kind] for kind in CANCER_TYPES):
        raise ValueError("INCA capital count exceeds state count")


def _check_counts(area: str, counts: Mapping[str, int]) -> None:
    if set(counts) != CANCER_TYPES:
        raise ValueError(f"INCA requires all six cancer types for {area}")
    if any(type(value) is not int or value < 0 or value % 10 for value in counts.values()):
        raise ValueError("INCA counts must be nonnegative integers rounded to tens")
    if any(value > counts["all"] for value in counts.values()):
        raise ValueError("INCA type count exceeds all cancers")
