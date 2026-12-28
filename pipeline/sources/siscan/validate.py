"""The checks that block the publication."""

from collections.abc import Collection

from .models import MapLayer, ProfileData

MAXIMUM_RATIO = 10


def check_municipalities(layer: MapLayer, municipalities: Collection[str]) -> None:
    if set(layer.municipalities) != set(municipalities):
        raise ValueError("SISCAN does not cover the mesh municipalities")


def check_ratios(layer: MapLayer, profiles: ProfileData) -> None:
    values = [shown.value for shown in layer.municipalities.values()]
    values += [point.value for points in profiles.series.values() for point in points]
    if any(value is not None and not 0 <= value <= MAXIMUM_RATIO for value in values):
        raise ValueError("SISCAN ratio outside plausible range 0–10")
