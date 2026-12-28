"""What the POPSVS steps pass to each other: the population cells and their coverage."""

from dataclasses import dataclass

SEXES = (1, 2)
"""Male and female, as coded by POPSVS."""

MAX_AGE = 80
"""Ages are single years from 0. The last one is everyone aged 80 or older."""


@dataclass(frozen=True, slots=True)
class PopulationCell:
    """A row of `population.parquet`."""

    municipality: str
    year: int
    sex: int
    age: int
    population: int


@dataclass(frozen=True, slots=True)
class PopulationCoverage:
    """What the cells of one municipality in one year cover, for the validation.

    The bounds and the total leave out missing values, and are None without any value.
    """

    municipality: str | None
    year: int | None
    cells: int
    distinct_cells: int
    """Different pairs of sex and age."""
    incomplete_cells: int
    """Cells with any value missing."""
    min_sex: int | None
    max_sex: int | None
    min_age: int | None
    max_age: int | None
    min_population: int | None
    population: int | None
