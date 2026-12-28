import pytest

from pipeline.shared.statistics.status import classify_lower_is_better, classify_status, status_note


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (0, "below_25"),
        (24.999, "below_25"),
        (25, "from_25_to_50"),
        (49.999, "from_25_to_50"),
        (50, "from_50_to_reference"),
        (99.999, "from_50_to_reference"),
        (100, "reached"),
        (110, "reached"),
        (None, None),
    ],
)
def test_each_class_starts_at_its_lower_limit_without_rounding(value, expected):
    assert classify_status(value, reference=100) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (24.999, "below_25"),
        (25, "from_25_to_50"),
        (50, "from_50_to_reference"),
        (89.999, "from_50_to_reference"),
        (90, "reached"),
    ],
)
def test_a_reference_below_the_whole_moves_only_the_last_cut(value, expected):
    assert classify_status(value, reference=90) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (0.24999, "below_25"),
        (0.25, "from_25_to_50"),
        (0.49999, "from_25_to_50"),
        (0.5, "from_50_to_reference"),
        (0.99999, "from_50_to_reference"),
        (1, "reached"),
    ],
)
def test_a_ratio_has_its_cuts_on_its_own_scale(value, expected):
    assert classify_status(value, reference=1, whole=1) == expected


def test_a_sum_of_thirds_that_is_exactly_a_quarter_reaches_the_cut():
    # The cytopathology denominator adds up thirds of populations, so its ratio carries float noise.
    assert classify_status(0.24999999999999997, reference=1, whole=1) == "from_25_to_50"


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (5, "reached"),
        (5.9, "reached"),
        (5.901, "above_reference"),
        (25, "above_reference"),
        (None, None),
    ],
)
def test_smoking_only_reaches_or_exceeds_the_reference(value, expected):
    assert classify_lower_is_better(value, reference=5.9) == expected


def test_values_above_the_possible_keep_their_class_and_carry_a_note():
    assert classify_status(123, reference=90) == "reached"
    assert (
        status_note(123, maximum=100)
        == "valor acima do esperado, provavelmente erro no registro ou na estimativa de população"
    )
    assert status_note(100, maximum=100) is None
