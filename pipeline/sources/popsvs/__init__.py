"""Population estimates of the SVSA (Secretaria de Vigilância em Saúde e Ambiente).

Generates the population by municipality used as denominator by `siscan`,
`siscan_cytopathology` and `sim`. It writes no file for the site.
"""

from .source import PopsvsSource

__all__ = ["PopsvsSource"]
