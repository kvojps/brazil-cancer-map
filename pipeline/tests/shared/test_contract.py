"""Reading the municipalities and updating the UF profiles, shared by the sources."""

import json

from pipeline.shared.contract import (
    Municipality,
    codes_by_uf,
    immediate_region_of,
    read_municipalities,
    read_profile,
    updated_profiles,
)

MUNICIPALITIES: list[Municipality] = [
    {"code": "261160", "name": "Recife", "uf": "PE", "immediate_region": "260001"},
    {"code": "270430", "name": "Maceió", "uf": "AL", "immediate_region": "270001"},
    {"code": "260790", "name": "Jaboatão", "uf": "PE", "immediate_region": "260001"},
]


def test_municipalities_come_from_the_published_listing_in_its_order(tmp_path):
    (tmp_path / "municipalities.json").write_text(
        json.dumps({"municipalities": MUNICIPALITIES, "immediate_regions": {}})
    )

    assert read_municipalities(tmp_path) == MUNICIPALITIES


def test_each_municipality_maps_to_its_immediate_region():
    assert immediate_region_of(MUNICIPALITIES) == {
        "261160": "260001",
        "270430": "270001",
        "260790": "260001",
    }


def test_codes_are_grouped_by_uf_and_sorted():
    assert codes_by_uf(MUNICIPALITIES) == {"PE": ["260790", "261160"], "AL": ["270430"]}


def test_a_missing_profile_starts_without_indicators(tmp_path):
    assert read_profile(tmp_path, "PE") == {"uf": "PE", "indicators": {}}


def test_updating_an_indicator_replaces_it_and_keeps_the_rest_of_the_profile(tmp_path):
    (tmp_path / "profiles").mkdir()
    published = {
        "uf": "PE",
        "indicators": {"mortality": {"lung": "old"}, "hpv": {"all": "kept"}},
        "where_to_treat": "kept",
    }
    path = tmp_path / "profiles/PE.json"
    path.write_text(json.dumps(published))

    files = updated_profiles(tmp_path, "mortality", {"PE": {"all": "new"}, "AL": {"all": "first"}})

    assert files == {
        "profiles/PE.json": {
            "uf": "PE",
            "indicators": {"mortality": {"all": "new"}, "hpv": {"all": "kept"}},
            "where_to_treat": "kept",
        },
        "profiles/AL.json": {"uf": "AL", "indicators": {"mortality": {"all": "first"}}},
    }
    assert json.loads(path.read_text()) == published
