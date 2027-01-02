"""The published Fluxo de tratamento: counts in, contract documents out."""

import json
import re
import shutil
import socket

import duckdb
import pytest

from pipeline.cli import main
from pipeline.sources.cancer.painel import PainelSource
from pipeline.sources.cancer.painel.models import CANCER_TYPES, CaseCounts, FirstTreatment
from pipeline.sources.cancer.painel.validate import PainelValidationError
from pipeline.sources.registry import create_sources
from pipeline.tests.helpers import documents
from pipeline.tests.sources.cancer.painel.helpers import (
    YEARS,
    tabnet_page,
    write_centers,
    write_clean,
)

VALUE_YEARS = (2022, 2023, 2024)
PORTO_VELHO, ARIQUEMES, CACOAL, VILHENA, GUAJARA, BURITIS, CEREJEIRAS = (
    "110020",
    "110002",
    "110004",
    "110030",
    "110010",
    "110045",
    "110005",
)
REGION = {
    PORTO_VELHO: "110001",
    GUAJARA: "110001",
    BURITIS: "110001",
    ARIQUEMES: "110002",
    CACOAL: "110003",
    VILHENA: "110004",
    CEREJEIRAS: "110004",
}


KM_PER_DEGREE = 111.1950802335329
"""Of latitude, on the sphere of the straight-line distance."""

# The municipalities stand on one meridian, so many kilometres north of Porto Velho.
NORTH_KM = {
    PORTO_VELHO: 0,
    GUAJARA: 30,
    BURITIS: 60,
    ARIQUEMES: 150,
    CACOAL: 250,
    VILHENA: 400,
    CEREJEIRAS: 500,
}
REGION_NORTH_KM = {"110001": 20, "110002": 150, "110003": 250, "110004": 450}


def build_source(tmp_path, flows, history, north_km=NORTH_KM):
    """A Painel source whose clean step already ran. `flows` gives, by (residence, destination), the
    chemo/radio cases of 2022, 2023 and 2024, the same for every cancer type; `history`, the cases
    a residence has in each of the other years, all of them treated in Cerejeiras."""
    clean, site = tmp_path / "clean", tmp_path / "site"
    by_destination = {}
    for cancer_type in CANCER_TYPES:
        for (residence, destination), yearly in flows.items():
            for year, cases in zip(VALUE_YEARS, yearly, strict=True):
                by_destination[(year, residence, destination, cancer_type)] = cases
        for residence, cases in history.items():
            for year in set(YEARS) - set(VALUE_YEARS):
                by_destination[(year, residence, CEREJEIRAS, cancer_type)] = cases
    counts: dict[tuple[int, str, str], CaseCounts] = {}
    for (year, residence, _, cancer_type), cases in by_destination.items():
        key = (year, residence, cancer_type)
        counts[key] = counts.get(key, CaseCounts()) + CaseCounts(cases=cases, chemo_radio=cases)
    write_clean(
        clean,
        counts,
        {("2022-01", FirstTreatment.CHEMO_RADIO): 1},
        by_destination,
        extracted_at="2026-10-17",
    )
    write_centers(
        clean,
        {code: [0, km / KM_PER_DEGREE] for code, km in north_km.items()},
        {region: [0, km / KM_PER_DEGREE] for region, km in REGION_NORTH_KM.items()},
    )
    for folder in ("", "chemo_radio"):
        (clean / "tabnet" / folder).mkdir(parents=True, exist_ok=True)
        for year in YEARS:
            cases = sum(
                c.cases
                for (y, _, cancer_type), c in counts.items()
                if y == year and cancer_type == "all"
            )
            (clean / "tabnet" / folder / f"{year}.html").write_text(
                tabnet_page({"11 Rondônia": (0, 0, cases, 0)})
            )
    site.mkdir()
    (site / "municipalities.json").write_text(
        json.dumps(
            {
                "municipalities": [
                    {"code": code, "name": code, "uf": "RO", "immediate_region": region}
                    for code, region in REGION.items()
                ]
            }
        )
    )
    return PainelSource(raw_dir=tmp_path / "raw", clean_dir=clean, site_data_dir=site), clean, site


FLOWS = {
    # 207 cases in the three years: 150, 38, 10 and 9.
    (PORTO_VELHO, PORTO_VELHO): (60, 50, 40),
    (PORTO_VELHO, ARIQUEMES): (0, 8, 30),
    (PORTO_VELHO, CACOAL): (4, 3, 3),
    (PORTO_VELHO, VILHENA): (3, 3, 3),
    # 51 cases: too few in ten years, so Guajará-Mirim shows its region.
    (GUAJARA, PORTO_VELHO): (10, 10, 10),
    (GUAJARA, GUAJARA): (4, 4, 4),
    (GUAJARA, ARIQUEMES): (3, 3, 3),
    # A region whose cases do not reach the minimum either.
    (ARIQUEMES, ARIQUEMES): (10, 5, 5),
}
HISTORY = {PORTO_VELHO: 100}


def published(tmp_path, flows=FLOWS, history=HISTORY, cancer_type="all", north_km=NORTH_KM):
    source, _, site = build_source(tmp_path, flows, history, north_km)
    source.compute()
    source.validate()
    source.export()
    return json.loads((site / "treatment_flow" / f"{cancer_type}.json").read_text())


def test_each_origin_publishes_the_destinations_of_its_cases_as_whole_percentages(tmp_path):
    flow = published(tmp_path)

    assert flow["municipalities"] == {
        PORTO_VELHO: {
            "origin": "municipality",
            "typical_distance_km": 0.0,
            "distance_band": "up_to_50",
            "destinations": [
                {"municipality": PORTO_VELHO, "percent": 72, "distance_km": 0.0},
                {"municipality": ARIQUEMES, "percent": 18, "distance_km": 150.0},
                # exactly 10 cases
                {"municipality": CACOAL, "percent": 5, "distance_km": 250.0},
            ],
            # 9 of 207 cases, 4.3%: only a limit is published.
            "others": {"less_than": 5},
        },
        GUAJARA: {"origin": "immediate_region", "immediate_region": "110001"},
        BURITIS: {"origin": "immediate_region", "immediate_region": "110001"},
        **{code: {"origin": "insufficient"} for code in (ARIQUEMES, CACOAL, VILHENA, CEREJEIRAS)},
    }
    # Porto Velho's cases are in the region's 258 too, although it has data of its own.
    assert flow["immediate_regions"] == {
        "110001": {
            "typical_distance_km": 0.0,
            "distance_band": "up_to_50",
            # 66 cases beyond 50 km in the three years: 22 a year.
            "volume_band": "under_50",
            # From the center of the region, 20 km north of Porto Velho.
            "destinations": [
                {
                    "municipality": code,
                    "percent": percent,
                    "distance_km": distance,
                    "on_national_map": drawn,
                }
                for code, percent, distance, drawn in (
                    (PORTO_VELHO, 70, 20.0, True),
                    (ARIQUEMES, 18, 130.0, True),
                    (GUAJARA, 5, 10.0, False),
                    (CACOAL, 4, 230.0, False),
                )
            ],
            "others": {"less_than": 4},
        },
    }


def test_each_cancer_type_has_its_own_document_with_source_and_period_and_no_counts(tmp_path):
    flow = published(tmp_path, cancer_type="prostate")

    assert flow.keys() == {"cancer_type", "source", "period", "municipalities", "immediate_regions"}
    assert flow["cancer_type"] == "prostate"
    assert flow["period"] == {"value_years": [2022, 2024], "value_cases": "chemo_radio"}
    assert flow["source"]["name"].startswith("Painel-Oncologia")
    assert "2022–2024" in flow["source"]["period"]
    site = tmp_path / "site"
    assert {p.stem for p in (site / "treatment_flow").iterdir()} == set(CANCER_TYPES)
    manifest = json.loads((site / "manifest.json").read_text())
    assert manifest["indicators"]["treatment_flow"]["prostate"] == flow["period"]


def test_other_municipalities_carry_their_percentage_from_10_cases_on(tmp_path):
    flows = {
        (PORTO_VELHO, PORTO_VELHO): (30, 30, 31),
        (PORTO_VELHO, CACOAL): (3, 3, 3),
        (PORTO_VELHO, VILHENA): (0, 0, 1),
    }

    entry = published(tmp_path, flows)["municipalities"][PORTO_VELHO]

    # 91 and 10 of 101 cases.
    assert entry["destinations"] == [
        {"municipality": PORTO_VELHO, "percent": 90, "distance_km": 0.0}
    ]
    assert entry["others"] == {"percent": 10}


def test_without_other_municipalities_there_is_no_limit_to_publish(tmp_path):
    entry = published(tmp_path, {(PORTO_VELHO, ARIQUEMES): (30, 30, 30)})["municipalities"][
        PORTO_VELHO
    ]

    assert entry["destinations"] == [
        {"municipality": ARIQUEMES, "percent": 100, "distance_km": 150.0}
    ]
    assert entry["others"] is None


def test_the_national_map_takes_the_regional_destinations_from_exactly_10_percent(tmp_path):
    flows = {
        (PORTO_VELHO, PORTO_VELHO): (100, 100, 41),
        (PORTO_VELHO, ARIQUEMES): (30, 0, 0),  # 30 of 300
        (PORTO_VELHO, CACOAL): (29, 0, 0),  # 9.7%, which also reads 10%
    }

    region = published(tmp_path, flows)["immediate_regions"]["110001"]

    assert [
        (d["municipality"], d["percent"], d["on_national_map"]) for d in region["destinations"]
    ] == [
        (PORTO_VELHO, 80, True),
        (ARIQUEMES, 10, True),
        (CACOAL, 10, False),
    ]


def displacement(shares):
    return shares["typical_distance_km"], shares["distance_band"]


def test_the_typical_distance_is_the_shortest_that_reaches_at_least_half_of_the_cases(tmp_path):
    tie = {(PORTO_VELHO, GUAJARA): (30, 20, 0), (PORTO_VELHO, ARIQUEMES): (0, 20, 30)}
    beyond = {(PORTO_VELHO, GUAJARA): (30, 20, 0), (PORTO_VELHO, ARIQUEMES): (0, 20, 31)}

    at_half, past_half = (
        published(tmp_path / name, flows)["municipalities"][PORTO_VELHO]
        for name, flows in (("tie", tie), ("beyond", beyond))
    )

    assert displacement(at_half) == (30.0, "up_to_50")
    assert displacement(past_half) == (150.0, "from_100_to_200")


def test_the_region_pools_every_case_from_its_own_municipality_of_residence(tmp_path):
    flows = {
        (PORTO_VELHO, VILHENA): (40, 40, 40),  # 400 km
        (GUAJARA, VILHENA): (25, 25, 25),  # 370 km
        (BURITIS, VILHENA): (20, 20, 20),  # 340 km
    }

    flow = published(tmp_path, flows)

    assert displacement(flow["municipalities"][PORTO_VELHO]) == (400.0, "over_200")
    region = flow["immediate_regions"]["110001"]
    # 135 of the 255 cases are within 370 km; the center of the region is 380 km away.
    assert displacement(region) == (370.0, "over_200")
    assert region["destinations"][0]["distance_km"] == 380.0


@pytest.mark.parametrize(
    ("kilometres", "distance", "band"),
    [
        (49.9996, 50.0, "up_to_50"),
        (50, 50.0, "up_to_50"),
        (50.0004, 50.0, "from_50_to_100"),
        (99.9996, 100.0, "from_50_to_100"),
        (100, 100.0, "from_50_to_100"),
        (100.0004, 100.0, "from_100_to_200"),
        (199.9996, 200.0, "from_100_to_200"),
        (200, 200.0, "from_100_to_200"),
        (200.0004, 200.0, "over_200"),
    ],
)
def test_the_band_comes_from_the_distance_before_it_is_rounded(
    tmp_path, kilometres, distance, band
):
    flow = published(
        tmp_path,
        {(PORTO_VELHO, ARIQUEMES): (30, 30, 30)},
        north_km={**NORTH_KM, ARIQUEMES: kilometres},
    )

    assert displacement(flow["municipalities"][PORTO_VELHO]) == (distance, band)


@pytest.mark.parametrize(
    ("cases", "band"),
    [
        ((0, 0, 0), "under_50"),
        ((49, 50, 50), "under_50"),  # 49.7 a year
        ((150, 0, 0), "from_50_to_100"),
        ((99, 100, 100), "from_50_to_100"),  # 99.7
        ((100, 100, 100), "from_100_to_300"),
        ((299, 300, 300), "from_100_to_300"),  # 299.7
        ((300, 300, 300), "from_300"),
    ],
)
def test_the_volume_of_a_region_is_the_yearly_mean_of_the_cases_beyond_50_km(tmp_path, cases, band):
    flows = {(PORTO_VELHO, PORTO_VELHO): (40, 40, 40), (PORTO_VELHO, ARIQUEMES): cases}

    region = published(tmp_path, flows)["immediate_regions"]["110001"]

    assert region["volume_band"] == band


def test_the_volume_counts_each_case_from_its_own_residence_and_leaves_50_km_out(tmp_path):
    flows = {
        # 50 km is not beyond 50 km.
        (PORTO_VELHO, BURITIS): (300, 300, 300),
        # 45 km from Guajará-Mirim, but 55 from the center of the region.
        (GUAJARA, ARIQUEMES): (300, 300, 300),
        (PORTO_VELHO, VILHENA): (50, 50, 49),
        # A municipality too small for data of its own counts in the region too.
        (BURITIS, VILHENA): (0, 0, 1),
    }
    north_km = {**NORTH_KM, BURITIS: 50, ARIQUEMES: 75}

    flow = published(tmp_path, flows, north_km=north_km)

    assert flow["immediate_regions"]["110001"]["volume_band"] == "from_50_to_100"


def test_no_municipality_has_a_volume_not_even_with_data_of_its_own(tmp_path):
    flow = published(tmp_path)

    assert flow["municipalities"][PORTO_VELHO]["origin"] == "municipality"
    assert not any("volume_band" in entry for entry in flow["municipalities"].values())


def blocked(tmp_path, match, *, flows=FLOWS, damage=None):
    """The publication stops and nothing reaches the site. `damage`
    changes the calculated document."""
    source, clean, site = build_source(tmp_path, flows, {PORTO_VELHO: 100})
    source.compute()
    path = clean / "layers" / "all-treatment-flow.json"
    if damage:
        flow = json.loads(path.read_text())
        damage(flow)
        path.write_text(json.dumps(flow))
    for step in (source.validate, source.export):
        with pytest.raises(PainelValidationError, match=match):
            step()
    assert [p.name for p in site.rglob("*")] == ["municipalities.json"]


def test_a_destination_outside_the_mesh_publishes_nothing(tmp_path):
    # One case is enough, even where it would be pooled with the other municipalities.
    blocked(
        tmp_path,
        "destinations outside the mesh: 119999",
        flows={**FLOWS, (PORTO_VELHO, "119999"): (1, 0, 0)},
    )


def test_destinations_that_do_not_add_up_to_the_cases_of_the_origin_publish_nothing(tmp_path):
    source, clean, site = build_source(tmp_path, FLOWS, {PORTO_VELHO: 100})
    path = clean / "treatment_flows.parquet"
    with duckdb.connect() as db:
        db.execute(
            f"CREATE TABLE flows AS SELECT * REPLACE (cases - (cancer_type = 'lung' AND year = 2023"
            f" AND residence = '{GUAJARA}' AND destination = '{PORTO_VELHO}')::INTEGER AS cases)"
            f" FROM read_parquet('{path}')"
        )
        db.execute(f"COPY flows TO '{path}' (FORMAT parquet)")
    source.compute()

    with pytest.raises(
        PainelValidationError, match=f"'lung' has destinations that do not add up.*{GUAJARA}"
    ):
        source.export()

    assert [p.name for p in site.rglob("*")] == ["municipalities.json"]


@pytest.mark.parametrize("percent", [-1, 101])
@pytest.mark.parametrize("place", ["destination", "others"])
def test_a_percentage_outside_0_to_100_publishes_nothing(tmp_path, percent, place):
    def damage(flow):
        entry = flow["immediate_regions"]["110001"]
        (entry["destinations"][1] if place == "destination" else entry["others"])["percent"] = (
            percent
        )

    blocked(tmp_path, "percentages outside 0–100%: 110001", damage=damage)


def test_a_published_destination_below_10_cases_publishes_nothing(tmp_path):
    def damage(flow):
        flow["municipalities"][PORTO_VELHO]["destinations"].append(
            {"municipality": VILHENA, "percent": 4, "distance_km": 400.0}
        )

    blocked(tmp_path, f"destinations with fewer than 10 cases: {PORTO_VELHO}", damage=damage)


@pytest.mark.parametrize("missing", ["municipality", "region"])
def test_an_origin_with_data_in_the_60_days_and_no_flow_publishes_nothing(tmp_path, missing):
    def damage(flow):
        if missing == "region":
            del flow["immediate_regions"]["110001"]
        else:
            del flow["municipalities"][PORTO_VELHO]["destinations"]

    blocked(tmp_path, "origins without a flow", damage=damage)


@pytest.mark.parametrize("place", ["municipalities", "immediate_regions"])
@pytest.mark.parametrize(
    ("fields", "problem"),
    [
        ({"typical_distance_km": None}, "without a distance"),
        ({"typical_distance_km": -1}, "negative or too long"),
        ({"typical_distance_km": 20041}, "negative or too long"),
        ({"distance_band": "from_50_to_100"}, "bands that are not"),
        ({"distance_band": None}, "bands that are not"),
        # The limit belongs to the band below it.
        ({"typical_distance_km": 50.001}, "bands that are not"),
    ],
)
def test_a_distance_or_band_that_cannot_be_right_publishes_nothing(
    tmp_path, place, fields, problem
):
    code = PORTO_VELHO if place == "municipalities" else "110001"

    blocked(tmp_path, f"{problem}.*{code}", damage=lambda flow: flow[place][code].update(fields))


@pytest.mark.parametrize(
    ("distance", "problem"), [(None, "without a distance"), (-0.1, "negative or too long")]
)
def test_a_destination_without_a_possible_distance_publishes_nothing(tmp_path, distance, problem):
    def damage(flow):
        flow["immediate_regions"]["110001"]["destinations"][1]["distance_km"] = distance

    blocked(tmp_path, f"{problem}.*110001", damage=damage)


@pytest.mark.parametrize("band", ["from_50_to_100", None])
def test_a_volume_that_does_not_agree_with_the_counts_publishes_nothing(tmp_path, band):
    def damage(flow):
        flow["immediate_regions"]["110001"]["volume_band"] = band

    blocked(tmp_path, "'all' has volumes that do not agree with the counts: 110001", damage=damage)


def test_a_volume_of_a_municipality_publishes_nothing(tmp_path):
    def damage(flow):
        flow["municipalities"][PORTO_VELHO]["volume_band"] = "under_50"

    blocked(tmp_path, f"volumes that do not agree.*{PORTO_VELHO}", damage=damage)


@pytest.mark.parametrize("missing", ["centers.geojson", "region_centers.json"])
def test_a_state_from_before_the_displacement_says_what_to_do(tmp_path, capsys, missing):
    source, clean, site = build_source(tmp_path, FLOWS, HISTORY)
    (clean / missing).unlink()

    assert main(["run", "--source", "cancer/painel", "--step", "compute"], [source]) == 1

    error = capsys.readouterr().err
    assert missing in error
    assert "this state predates the displacement; run the clean step again" in error


def test_centers_of_another_mesh_stop_the_calculation(tmp_path):
    source, *_ = build_source(
        tmp_path, FLOWS, HISTORY, {code: km for code, km in NORTH_KM.items() if code != BURITIS}
    )

    with pytest.raises(ValueError, match=f"without a center.*{BURITIS}.*run the clean step again"):
        source.compute()


@pytest.mark.parametrize("step", ["compute", "validate", "export"])
def test_a_state_from_before_the_flow_says_what_to_do_and_publishes_nothing(tmp_path, capsys, step):
    source, clean, site = build_source(tmp_path, FLOWS, {PORTO_VELHO: 100})
    source.compute()
    # The state of data-2026-12-25 and earlier: neither the counts nor the flows
    # calculated from them.
    (clean / "treatment_flows.parquet").unlink()
    for path in (clean / "layers").glob("*-treatment-flow.json"):
        path.unlink()

    assert main(["run", "--source", "cancer/painel", "--step", step], [source]) == 1

    error = capsys.readouterr().err
    assert "this state predates the treatment flow; run the clean step again" in error
    assert [p.name for p in site.rglob("*")] == ["municipalities.json"]


def test_the_release_state_recalculates_the_flow_elsewhere_and_only_it_carries_counts(
    tmp_path, monkeypatch
):
    original = tmp_path / "original"
    original.mkdir()
    source, clean, site = build_source(original, FLOWS, {PORTO_VELHO: 100})
    for step in ("compute", "validate", "export"):
        assert main(["run", "--source", "cancer/painel", "--step", step], [source]) == 0
    expected = documents(site)
    (original / "state/cancer").mkdir(parents=True)
    clean.rename(original / "state/cancer/painel")
    assets = tmp_path / "assets"
    assert (
        main(
            [
                "export-release",
                "--data-dir",
                str(site),
                "--state-dir",
                str(original / "state"),
                "--output",
                str(assets),
            ],
            [],
        )
        == 0
    )
    shutil.rmtree(original)

    def deny_network(*args, **kwargs):
        pytest.fail("the restored state must not access the network")

    monkeypatch.setattr(socket.socket, "connect", deny_network)
    restored, contract = tmp_path / "researcher/clean", tmp_path / "researcher/dados"
    assert main(["restore-state", "--assets", str(assets), "--output", str(restored)], []) == 0
    assert main(["restore-release", "--assets", str(assets), "--output", str(contract)], []) == 0
    assert documents(contract) == expected
    # Only what the state recalculates may bring the flows back, without the mesh.
    shutil.rmtree(contract / "treatment_flow")
    shutil.rmtree(restored / "cancer/painel/layers")
    for step in ("compute", "validate", "export"):
        assert (
            main(
                ["run", "--source", "cancer/painel", "--step", step],
                create_sources(restored, contract),
            )
            == 0
        )
    assert documents(contract) == expected

    with duckdb.connect() as db:
        counts = db.execute(
            "SELECT year, cases FROM read_parquet(?) WHERE residence = ? AND destination = ? "
            "AND cancer_type = 'all'"
            " AND year >= 2022 ORDER BY year",
            [str(restored / "cancer/painel/treatment_flows.parquet"), PORTO_VELHO, VILHENA],
        ).fetchall()
        table = db.execute(
            "SELECT path, value FROM read_parquet(?)", [str(assets / "treatment_flow.parquet")]
        ).fetchall()
    assert counts == [(2022, 3), (2023, 3), (2024, 3)]
    # Vilhena received 9 residents: it is in the state, and nowhere
    # in the open table as a destination.
    assert not any(VILHENA in value for _, value in table)
    numbers = {
        key
        for path, value in table
        if json.loads(path)[0] in ("municipalities", "immediate_regions")
        for key in re.findall(r'"(\w+)": \d', value)
    }
    # Percentages and distances: no count.
    assert numbers == {"percent", "less_than", "distance_km"}
