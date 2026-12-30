"""What the CNES steps pass to each other: habilitations and facilities."""

from dataclasses import dataclass

UF_COUNT_RANGES = {
    "AC": (1, 10),
    "AL": (2, 25),
    "AM": (1, 20),
    "AP": (1, 10),
    "BA": (10, 100),
    "CE": (5, 70),
    "DF": (2, 30),
    "ES": (4, 50),
    "GO": (5, 60),
    "MA": (2, 35),
    "MG": (20, 180),
    "MS": (3, 35),
    "MT": (3, 35),
    "PA": (3, 40),
    "PB": (3, 35),
    "PE": (5, 70),
    "PI": (2, 30),
    "PR": (15, 130),
    "RJ": (15, 130),
    "RN": (3, 35),
    "RO": (1, 20),
    "RR": (1, 10),
    "RS": (15, 140),
    "SC": (10, 90),
    "SE": (2, 25),
    "SP": (40, 300),
    "TO": (1, 20),
}
"""Broad editorial sanity bounds for distinct active facility × habilitation pairs.

These detect incomplete state loads and runaway duplication; they are not targets.
The public methodology records the bounds and their limitations.
"""

HABILITATIONS = {
    "1704": "Serviço isolado de radioterapia",
    "1706": "UNACON",
    "1707": "UNACON com serviço de radioterapia",
    "1708": "UNACON com serviço de hematologia",
    "1709": "UNACON com serviço de oncologia pediátrica",
    "1710": "UNACON exclusiva de hematologia",
    "1711": "UNACON exclusiva de oncologia pediátrica",
    "1712": "CACON",
    "1713": "CACON com serviço de oncologia pediátrica",
    "1715": "Serviço de radioterapia de complexo hospitalar",
}
"""Every published habilitation code → its label."""

RADIOTHERAPY = {"1704", "1707", "1712", "1713", "1715"}
"""CACON includes radiotherapy; UNACON only does when explicitly habilitated."""


class CnesValidationError(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class Extract:
    """`extract.json`: which month was downloaded, when, and from which files."""

    period: str
    extracted_at: str
    files: list[str]
    names_file: str


@dataclass(frozen=True, slots=True)
class Facility:
    """One row of `facilities.parquet`: a facility and its active oncology habilitations."""

    cnes: str
    municipality: str
    name: str
    habilitations: list[str]


@dataclass(frozen=True, slots=True)
class NearbyFacility:
    """A facility near a municipality, in kilometres between municipal centroids."""

    cnes: str
    distance_km: float


@dataclass(frozen=True, slots=True)
class NearestService:
    """How far the nearest facility of any kind and the nearest one with radiotherapy are.

    The distances are unrounded, because `up_to_50_km` is decided on them.
    """

    distance_km: float
    up_to_50_km: bool
    radiotherapy_distance_km: float
