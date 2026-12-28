"""Painel-Oncologia, the cancer treatment panel of DATASUS.

Generates treatment within 60 days, the percentage without information, the
A/B/C band and the treatment flow.
"""

from .source import PainelSource

__all__ = ["PainelSource"]
