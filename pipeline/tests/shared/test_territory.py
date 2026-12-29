import pytest

from pipeline.shared.territory import read_region_centers, write_region_centers
from pipeline.tests.helpers import write_mesh


def test_the_center_of_a_region_is_the_centroid_of_its_largest_land_moved_inside_it(tmp_path):
    arcs = [
        [[21, 0], [21, 2]],
        [[21, 2], [20, 2], [20, 0], [21, 0]],
        [[21, 2], [24, 2], [24, 0], [21, 0]],
        [[30, 0], [30, 1], [31, 1], [31, 0], [30, 0]],
        # A "U" whose arms are 3 and 1 degrees wide, with its centroid between them.
        [[0, 0], [0, 10], [3, 10], [3, 1], [9, 1], [9, 10], [10, 10], [10, 0], [0, 0]],
    ]
    # Two neighbours are one land; the island of one of them does not pull the center.
    municipalities = [
        ("110001", "1", [[0, 1]]),
        ("110002", "1", [[0, 2], [3]]),
        ("110003", "2", [[4]]),
    ]
    write_mesh(tmp_path / "municipalities.topojson", arcs, municipalities)

    write_region_centers(tmp_path, tmp_path / "municipalities.topojson")

    centers = read_region_centers(tmp_path)
    assert centers["1"] == pytest.approx((22, 1))
    # The middle of the wide arm. Latitude: (10 x 0.5 + 27 x 5.5 + 9 x 5.5) / 46.
    assert centers["2"] == pytest.approx((1.5, 203 / 46))
