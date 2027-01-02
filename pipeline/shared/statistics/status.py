"""Fixed Situação classes on an indicator's own scale (common spec, section 9)."""

import math
from typing import Literal

Status = Literal["below_25", "from_25_to_50", "from_50_to_reference", "reached"]
LowerIsBetterStatus = Literal["reached", "above_reference"]
ABOVE_EXPECTED_NOTE = (
    "valor acima do esperado, provavelmente erro no registro ou na estimativa de população"
)


def classify_status(value: float | None, *, reference: float, whole: float = 100) -> Status | None:
    """The class of an unrounded value; `whole` is what 100% is worth on its scale:
    1 for a ratio."""
    if value is None:
        return None
    if _at_least(value, reference):
        return "reached"
    if _at_least(value, whole / 2):
        return "from_50_to_reference"
    return "from_25_to_50" if _at_least(value, whole / 4) else "below_25"


def classify_lower_is_better(
    value: float | None, *, reference: float
) -> LowerIsBetterStatus | None:
    """Smoking has no percentage to complete: it only reaches the reference or stays above it."""
    if value is None:
        return None
    return "reached" if _at_least(reference, value) else "above_reference"


def _at_least(value: float, cut: float) -> bool:
    """`value >= cut`, forgiving float noise far below any difference that counts can make."""
    return value >= cut or math.isclose(value, cut, abs_tol=1e-12, rel_tol=0)


def status_note(value: float | None, *, maximum: float) -> str | None:
    """Flag an implausible value without clamping it; each source sets its limit."""
    return ABOVE_EXPECTED_NOTE if value is not None and value > maximum else None
