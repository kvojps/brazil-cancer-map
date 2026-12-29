"""The margin of a proportion, against published examples of the Wilson interval."""

import pytest

from pipeline.shared.statistics.interval import wilson_interval


@pytest.mark.parametrize(
    ("count", "total", "low", "high"),
    [
        # Newcombe 1998, "Two-sided confidence intervals for the single proportion",
        # table I, method 3.
        (81, 263, 25.53, 36.62),
        (15, 148, 6.24, 16.05),
        (1, 29, 0.61, 17.18),
    ],
)
def test_the_margin_matches_the_published_examples(count, total, low, high):
    assert wilson_interval(count, total) == pytest.approx((low, high), abs=0.005)


def test_no_case_in_time_still_has_an_upper_limit():
    # Newcombe 1998, table I.
    assert wilson_interval(0, 20) == pytest.approx((0, 16.11), abs=0.005)


def test_every_case_in_time_still_has_a_lower_limit():
    # The mirror of 0 out of 20.
    assert wilson_interval(20, 20) == pytest.approx((83.89, 100), abs=0.005)


def test_there_is_no_margin_without_cases():
    assert wilson_interval(0, 0) is None
