"""Assemble the estimates of each UF's profile and the manifest entries."""

from typing import Any

from .models import CANCER_TYPES, Edition

INDICATOR = "estimated_cases"


def profile_entries(data: Edition) -> dict[str, dict[str, Any]]:
    """The indicator in each UF's profile, by cancer type."""
    common = {
        "edition": data["edition"],
        "annual_year": data["annual_year"],
        "extracted_at": data["extracted_at"],
        "source": data["source"],
    }
    return {
        uf: {
            kind: common
            | {
                "state_cases": entry["state"][kind],
                "capital_cases": entry["capital"][kind],
                "capital_name": entry["capital_name"],
                "capital_is_df": uf == "DF",
            }
            for kind in sorted(CANCER_TYPES)
        }
        for uf, entry in data["states"].items()
    }


def manifest_extract(data: Edition) -> dict[str, Any]:
    """Where the edition came from and when it was transcribed."""
    return {
        "extracted_at": data["extracted_at"],
        "source": data["source"],
        "extraction_note": data["extraction_note"],
    }


def manifest_periods(data: Edition) -> dict[str, Any]:
    """The published edition, by cancer type."""
    return {
        kind: {"edition": data["edition"], "annual_year": data["annual_year"]}
        for kind in sorted(CANCER_TYPES)
    }
