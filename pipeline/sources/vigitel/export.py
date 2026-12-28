"""Assemble the UF profiles and the manifest entry, without recalculating anything."""

from collections.abc import Mapping
from dataclasses import asdict
from typing import Any

from .models import CapitalSmoking

INDICATOR = "smoking"

CANCER_TYPES = ("all", "lung")
"""The cancer types whose profile shows smoking, always with the same content."""


def profile_entries(results: Mapping[str, CapitalSmoking]) -> dict[str, dict[str, Any]]:
    """The indicator in each UF's profile, by cancer type."""
    return {uf: dict.fromkeys(CANCER_TYPES, result.document()) for uf, result in results.items()}


def manifest_indicators(results: Mapping[str, CapitalSmoking]) -> dict[str, Any]:
    """The published period, which validation requires to be the same in every capital."""
    period = asdict(next(iter(results.values())).period)
    return {INDICATOR: dict.fromkeys(CANCER_TYPES, period)}
