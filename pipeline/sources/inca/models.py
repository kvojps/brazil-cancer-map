"""The transcribed INCA edition, as the steps receive it."""

from typing import TypedDict

CANCER_TYPES = {"all", "breast", "cervix", "prostate", "colorectal", "lung"}


class Provenance(TypedDict):
    """Attribution of the edition, published as it is."""

    name: str
    url: str
    conditions: str


class UfEstimate(TypedDict):
    """New cases by cancer type in one UF and in its capital."""

    capital_name: str
    state: dict[str, int]
    capital: dict[str, int]


class Edition(TypedDict):
    """The versioned input. It is typed by hand, so only a validated one has this shape."""

    edition: str
    annual_year: int
    extracted_at: str
    source: Provenance
    extraction_note: str
    states: dict[str, UfEstimate]
