"""SISCAN: Sistema de Informação do Câncer, the cancer screening system.

Generates mammography (`siscan`) and cervical cytopathology
(`siscan_cytopathology`), two registered sources in one package.
"""

from .source import SiscanSource

__all__ = ["SiscanSource"]
