"""The margin of a proportion: how far chance alone could move it."""

import math

Z_95 = 1.959963984540054
"""Two-sided 95% quantile of the standard normal."""


def wilson_interval(count: int, total: int) -> tuple[float, float] | None:
    """95% Wilson score interval of `count` out of `total`, in percent; None without cases.

    It stays within 0 and 100% and holds for small totals. It covers random
    variation only, not registry problems.
    """
    if not total:
        return None
    share = count / total
    spread = Z_95 * Z_95 / total
    center = share + spread / 2
    half = math.sqrt(spread * (share * (1 - share) + spread / 4))
    low, high = (center - half) / (1 + spread), (center + half) / (1 + spread)
    # At 0% and 100% float noise could cross the limit.
    return 100 * max(0.0, low), 100 * min(1.0, high)
