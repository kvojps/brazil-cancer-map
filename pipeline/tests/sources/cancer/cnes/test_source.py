import json
from dataclasses import asdict

import duckdb
import pytest

from pipeline.shared.territory import Coordinates
from pipeline.sources.cancer.cnes import CnesSource
from pipeline.sources.cancer.cnes import download as cnes_download
from pipeline.sources.cancer.cnes.clean import clean_facilities
from pipeline.sources.cancer.cnes.compute import nearby_facilities, nearest_services
from pipeline.sources.cancer.cnes.models import (
    UF_COUNT_RANGES,
    CnesValidationError,
    Facility,
)
from pipeline.sources.cancer.cnes.state import write_facilities

EXTRACT = {
    "period": "202609",
    "extracted_at": "2026-11-03",
    "files": ["HBPE2609.dbc", "STPE2609.dbc"],
    "names_file": "TAB_CNES.zip",
}


def habilitation(code="1707", start="202001", end="999999"):
    return {
        "CNES": "0000001",
        "CODUFMUN": "261160",
        "SGRUPHAB": code,
        "CMPT_INI": start,
        "CMPT_FIM": end,
        "COMPETEN": "202609",
    }


def test_current_oncology_habilitations_are_joined_and_deduplicated():
    rows = [
        habilitation(),
        habilitation(),
        habilitation("1712"),
        habilitation("1714"),
        habilitation("1706", end="202608"),
        habilitation("1715", start="202610"),
    ]
    facilities = clean_facilities(rows, {"0000001": "Hospital de teste"}, "202609")
    assert [asdict(facility) for facility in facilities] == [
        {
            "cnes": "0000001",
            "municipality": "261160",
            "name": "Hospital de teste",
            "habilitations": ["1707", "1712"],
        }
    ]


def test_nearest_services_cross_state_borders_and_keep_radiotherapy_visible():
    facilities = [
        Facility("1", "a", "Local", ["1706"]),
        Facility("2", "b", "Vizinho", ["1712"]),
        Facility("3", "c", "Outro", ["1706"]),
        Facility("4", "d", "Radio", ["1715"]),
    ]
    # One degree at the equator is about 111.2 km; there is no state filter.
    centers = {code: Coordinates(longitude, 0) for longitude, code in enumerate("abcd")}
    result = nearby_facilities(facilities, centers)
    assert [asdict(service) for service in result["a"]] == [
        {"cnes": "1", "distance_km": 0.0},
        {"cnes": "2", "distance_km": 111.2},
        {"cnes": "3", "distance_km": 222.4},
        {"cnes": "4", "distance_km": 333.6},
    ]


def test_compute_measures_between_the_centers_of_the_published_mesh(tmp_path):
    clean, site = tmp_path / "clean", tmp_path / "site"
    clean.mkdir()
    site.mkdir()
    # Two squares of one degree, side by side at the equator: their centers are one degree apart.
    squares = {
        code: [[x, 0], [x, 1], [x + 1, 1], [x + 1, 0], [x, 0]]
        for x, code in enumerate(["110001", "110002"])
    }
    (site / "municipalities.topojson").write_text(
        json.dumps(
            {
                "type": "Topology",
                "arcs": list(squares.values()),
                "objects": {
                    "municipalities": {
                        "type": "GeometryCollection",
                        "geometries": [
                            {"type": "Polygon", "arcs": [[arc]], "properties": {"CD_MUN": code}}
                            for arc, code in enumerate(squares)
                        ],
                    }
                },
            }
        )
    )
    write_facilities(clean, [Facility("1", "110001", "Hospital", ["1712"])])

    CnesSource(raw_dir=tmp_path / "raw", clean_dir=clean, site_data_dir=site).compute()

    assert json.loads((clean / "nearby.json").read_text()) == {
        "110001": [{"cnes": "1", "distance_km": 0.0}],
        "110002": [{"cnes": "1", "distance_km": 111.2}],
    }
    nearest = json.loads((clean / "nearest_services.json").read_text())
    assert nearest["110001"] == {
        "distance_km": 0,
        "up_to_50_km": True,
        "radiotherapy_distance_km": 0,
    }
    # The state keeps the distance unrounded: one degree of longitude at half a degree of latitude.
    assert nearest["110002"]["distance_km"] == pytest.approx(111.19085, abs=1e-4)
    assert nearest["110002"]["up_to_50_km"] is False


def test_the_nearest_service_can_be_isolated_radiotherapy_and_the_50_km_are_not_rounded():
    # Kilometres north of the municipality "a", over the same meridian.
    degree = 111.19508
    centers = {
        code: Coordinates(0, km / degree)
        for code, km in {"a": 0, "b": 50.004, "c": 49.996, "d": -70}.items()
    }
    isolated = Facility("1", "b", "Radio", ["1704"])
    without_radiotherapy = Facility("2", "c", "Hospital", ["1706"])
    far = Facility("3", "d", "Hospital", ["1712"])

    alone = nearest_services([isolated, far], centers)["a"]
    assert alone.distance_km == pytest.approx(50.004, abs=1e-3)
    assert alone.up_to_50_km is False
    assert alone.radiotherapy_distance_km == alone.distance_km

    near = nearest_services([without_radiotherapy, far], centers)["a"]
    assert near.distance_km == pytest.approx(49.996, abs=1e-3)
    assert near.up_to_50_km is True
    assert near.radiotherapy_distance_km == pytest.approx(70, abs=1e-3)


def test_export_rechecks_uf_counts_and_preserves_previous_publication(tmp_path):
    raw, clean, site = (tmp_path / name for name in ("raw", "clean", "site"))
    for directory in (raw, clean, site):
        directory.mkdir()
    (site / "municipalities.json").write_text(
        json.dumps(
            {
                "municipalities": [
                    {"code": "261160", "name": "Recife", "uf": "PE"},
                ]
            }
        )
    )
    (clean / "extract.json").write_text(json.dumps(EXTRACT))
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE facilities (cnes VARCHAR, municipality VARCHAR, name VARCHAR, "
            "habilitations VARCHAR[])"
        )
        db.execute("INSERT INTO facilities VALUES ('0000001', '261160', 'Hospital', ['1707'])")
        db.execute("COPY facilities TO ? (FORMAT PARQUET)", [str(clean / "facilities.parquet")])
    (clean / "nearby.json").write_text(
        json.dumps({"261160": [{"cnes": "0000001", "distance_km": 0}]})
    )
    (site / "profiles").mkdir()
    profile_path = site / "profiles/PE.json"
    profile_path.write_text(
        json.dumps({"uf": "PE", "indicators": {"existing": {"preserved": True}}})
    )
    source = CnesSource(raw_dir=raw, clean_dir=clean, site_data_dir=site)
    # Pernambuco has many oncology habilitations; one is an implausible extraction.
    previous = profile_path.read_bytes()
    with pytest.raises(CnesValidationError, match="PE"):
        source.export()
    assert profile_path.read_bytes() == previous
    assert not (site / "manifest.json").exists()


def test_download_selects_the_latest_month_complete_for_both_files_and_all_states(
    tmp_path, monkeypatch
):
    def listing(url):
        kind = "HB" if "/HB/" in url else "ST"
        names = [f"{kind}{uf}2609.dbc" for uf in UF_COUNT_RANGES]
        names += [f"{kind}{uf}2610.dbc" for uf in UF_COUNT_RANGES if uf != "RR" or kind == "HB"]
        return names + [f"{kind}ufAAmm.dbc"]

    downloaded = []

    def download(url, destination):
        downloaded.append(url)

    monkeypatch.setattr(cnes_download, "list_ftp", listing)
    monkeypatch.setattr(cnes_download, "fetch", download)
    source = CnesSource(
        raw_dir=tmp_path, clean_dir=tmp_path / "clean", site_data_dir=tmp_path / "site"
    )
    source.download()
    extract = json.loads((tmp_path / "extract.json").read_text())
    assert list(extract) == list(EXTRACT)
    assert extract["period"] == "202609"
    assert len(extract["files"]) == 54
    assert len(downloaded) == 55
    assert not any("2610" in url for url in downloaded)


def test_missing_facility_names_fail_instead_of_publishing_a_code_as_a_name():
    with pytest.raises(ValueError, match="no facility name"):
        clean_facilities([habilitation()], {}, "202609")


def national_source(tmp_path):
    """A source with a state that passes every check: one municipality, with service, in each UF."""
    raw, clean, site = (tmp_path / name for name in ("raw", "clean", "site"))
    clean.mkdir()
    (site / "profiles").mkdir(parents=True)
    # Representative complete counts, fixed independently of the validator's bounds.
    states = {
        "AC": ("12", 1),
        "AL": ("27", 5),
        "AM": ("13", 3),
        "AP": ("16", 1),
        "BA": ("29", 25),
        "CE": ("23", 15),
        "DF": ("53", 5),
        "ES": ("32", 10),
        "GO": ("52", 15),
        "MA": ("21", 7),
        "MG": ("31", 50),
        "MS": ("50", 8),
        "MT": ("51", 8),
        "PA": ("15", 10),
        "PB": ("25", 8),
        "PE": ("26", 20),
        "PI": ("22", 5),
        "PR": ("41", 35),
        "RJ": ("33", 35),
        "RN": ("24", 8),
        "RO": ("11", 3),
        "RR": ("14", 1),
        "RS": ("43", 40),
        "SC": ("42", 25),
        "SE": ("28", 5),
        "SP": ("35", 100),
        "TO": ("17", 3),
    }
    listing, rows, nearby = [], [], {}
    nearest: dict[str, dict[str, float]] = {}
    for uf, (prefix, count) in states.items():
        code = prefix + "0001"
        listing.append({"code": code, "name": uf + " city", "uf": uf})
        for index in range(count):
            rows.append((f"{prefix}{index:05}", code, f"Hospital {uf} {index}", ["1707"]))
        nearby[code] = [{"cnes": f"{prefix}00000", "distance_km": 0}]
        nearest[code] = {"distance_km": 0, "up_to_50_km": True, "radiotherapy_distance_km": 0}
    # Seen from Triunfo, the nearest services are beyond the 50 km only before rounding.
    listing.append({"code": "261570", "name": "Triunfo", "uf": "PE"})
    nearby["261570"] = [{"cnes": "2600000", "distance_km": 50.0}]
    nearest["261570"] = {
        "distance_km": 50.00412,
        "up_to_50_km": False,
        "radiotherapy_distance_km": 50.00412,
    }
    (site / "municipalities.json").write_text(json.dumps({"municipalities": listing}))
    (site / "profiles/PE.json").write_text(
        json.dumps({"uf": "PE", "indicators": {"existing": True}})
    )
    (site / "manifest.json").write_text(
        json.dumps(
            {"sources": {"painel": {"extracted_at": "old"}}, "indicators": {"existing": True}}
        )
    )
    (clean / "extract.json").write_text(json.dumps(EXTRACT))
    (clean / "nearby.json").write_text(json.dumps(nearby))
    (clean / "nearest_services.json").write_text(json.dumps(nearest))
    with duckdb.connect() as db:
        db.execute(
            "CREATE TABLE facilities (cnes VARCHAR, municipality VARCHAR, name VARCHAR, "
            "habilitations VARCHAR[])"
        )
        db.executemany("INSERT INTO facilities VALUES (?, ?, ?, ?)", rows)
        db.execute("COPY facilities TO ? (FORMAT PARQUET)", [str(clean / "facilities.parquet")])
    return CnesSource(raw_dir=raw, clean_dir=clean, site_data_dir=site), clean, site


def test_successful_export_merges_profiles_and_manifest_without_map_layers(tmp_path):
    source, _, site = national_source(tmp_path)
    source.export()
    profile = json.loads((site / "profiles/PE.json").read_text())
    assert profile["indicators"] == {"existing": True}
    assert profile["where_to_treat"]["period"] == "202609"
    assert profile["where_to_treat"]["facilities"]["2600000"]["habilitations"] == [
        {"code": "1707", "label": "UNACON com serviço de radioterapia"},
    ]
    manifest = json.loads((site / "manifest.json").read_text())
    assert manifest["sources"]["painel"] == {"extracted_at": "old"}
    assert list(manifest["sources"]["cnes"].items()) == [
        ("name", "Ministério da Saúde/DATASUS — CNES"),
        *EXTRACT.items(),
    ]
    assert manifest["indicators"]["existing"] is True
    assert len(list((site / "profiles").glob("*.json"))) == 27
    assert not (site / "map").exists()


def test_export_publishes_the_nearest_service_of_every_municipality_with_its_source(tmp_path):
    source, _, site = national_source(tmp_path)
    source.export()
    document = json.loads((site / "nearest_services.json").read_text())
    assert list(document) == [
        "source",
        "period",
        "extracted_at",
        "municipalities_with_service",
        "municipalities",
    ]
    assert document["source"]["name"] == "Ministério da Saúde/DATASUS — CNES"
    assert (document["period"], document["extracted_at"]) == ("202609", "2026-11-03")
    assert len(document["municipalities"]) == 28
    assert document["municipalities"]["260001"] == {
        "distance_km": 0,
        "up_to_50_km": True,
        "radiotherapy_distance_km": 0,
    }
    assert document["municipalities"]["261570"] == {
        "distance_km": 50.004,
        "up_to_50_km": False,
        "radiotherapy_distance_km": 50.004,
    }
    with_service = document["municipalities_with_service"]
    assert len(with_service) == 27
    assert with_service == sorted(with_service)
    assert "261570" not in with_service


@pytest.mark.parametrize(
    ("damage", "message"),
    [
        (lambda nearest: nearest.pop("261570"), "nearest service does not cover"),
        (lambda nearest: nearest["261570"].update(up_to_50_km=True), "50 km"),
        (lambda nearest: nearest["260001"].update(up_to_50_km=False), "50 km"),
        (
            lambda nearest: nearest["261570"].update(distance_km=-1, up_to_50_km=True),
            "differs from the nearby",
        ),
        (lambda nearest: nearest["261570"].update(distance_km=60), "differs from the nearby"),
        (
            lambda nearest: nearest["261570"].update(radiotherapy_distance_km=80),
            "differs from the nearby",
        ),
    ],
)
def test_an_inconsistent_nearest_service_blocks_the_publication(tmp_path, damage, message):
    source, clean, site = national_source(tmp_path)
    nearest = json.loads((clean / "nearest_services.json").read_text())
    damage(nearest)
    (clean / "nearest_services.json").write_text(json.dumps(nearest))
    for step in (source.validate, source.export):
        with pytest.raises(CnesValidationError, match=message):
            step()
    assert not (site / "nearest_services.json").exists()


def test_a_state_older_than_the_nearest_service_says_which_step_to_run(tmp_path):
    source, clean, _ = national_source(tmp_path)
    (clean / "nearest_services.json").unlink()
    with pytest.raises(CnesValidationError, match="run the compute step again"):
        source.export()
