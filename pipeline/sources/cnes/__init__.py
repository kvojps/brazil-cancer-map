"""CNES: Cadastro Nacional de Estabelecimentos de Saúde, the registry of health facilities.

Generates where to get treatment: the qualified oncology services and the
nearest ones to each municipality.
"""

from .source import CnesSource

__all__ = ["CnesSource"]
