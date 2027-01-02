"""Frozen pre-reorganization Painel calculation and intermediate results (#13)."""

import json
import shutil
from pathlib import Path

from pipeline.cli import main
from pipeline.sources.cancer.painel import PainelSource
from pipeline.tests.helpers import assert_baseline, documents, intermediate_state
from pipeline.tests.sources.cancer.painel.helpers import prepare

FIXTURES = Path(__file__).parent / "fixtures"


def test_painel_calculation_intermediates_and_new_instances_match_frozen_baseline(
    tmp_path, monkeypatch
):
    _, clean, site = prepare(tmp_path, monkeypatch)
    assert_baseline(FIXTURES / "compute-baseline.json", intermediate_state(clean / "cancer/painel"))
    for step in ("compute", "validate", "export"):
        source = PainelSource(clean_dir=clean / "cancer/painel", site_data_dir=site)
        assert main(["run", "--source", "cancer/painel", "--step", step], [source]) == 0
    assert_baseline(FIXTURES / "compute-baseline.json", intermediate_state(clean / "cancer/painel"))
    expected = json.loads((FIXTURES / "painel-contract.json").read_text())
    actual = documents(site)
    assert actual["manifest.json"]["pipeline_version"]
    actual["manifest.json"]["pipeline_version"] = expected["manifest.json"]["pipeline_version"]
    assert json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True)


def test_painel_calculates_in_memory_without_the_original_state(tmp_path, monkeypatch):
    from pipeline.sources.cancer.painel.compute import calculate
    from pipeline.sources.cancer.painel.state import (
        read_cases,
        read_displacement_centers,
        read_flow_counts,
        read_months,
    )

    _, clean, site = prepare(tmp_path, monkeypatch)
    rows = read_cases(clean / "cancer/painel")
    monthly_counts = read_months(clean / "cancer/painel")
    flow_counts = read_flow_counts(clean / "cancer/painel")
    centers = read_displacement_centers(clean / "cancer/painel")
    listing = json.loads((site / "municipalities.json").read_text())
    regions = {m["code"]: m["immediate_region"] for m in listing["municipalities"]}
    original_rows, original_months, original_regions = (
        list(rows),
        dict(monthly_counts),
        dict(regions),
    )
    original_flows = dict(flow_counts)
    expected = json.loads((FIXTURES / "compute-baseline.json").read_text())["json"]
    shutil.rmtree(clean)
    shutil.rmtree(site)

    result = calculate(rows, monthly_counts, flow_counts, regions, centers)

    actual: dict[str, object] = {"monthly_alerts.json": result.monthly_alerts}
    for cancer_type, layer in result.layers.items():
        actual[f"layers/{cancer_type}.json"] = layer.document()
        actual[f"layers/{cancer_type}-profiles.json"] = result.profiles[cancer_type].document()
        actual[f"layers/{cancer_type}-treatment-flow.json"] = result.flows[cancer_type].document()
    expected = {
        name: value
        for name, value in expected.items()
        if name == "monthly_alerts.json" or name.startswith("layers/")
    }
    assert json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True)
    assert (rows, monthly_counts, regions) == (original_rows, original_months, original_regions)
    assert flow_counts == original_flows
    assert not clean.exists()
    assert not site.exists()
