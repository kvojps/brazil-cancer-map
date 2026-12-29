"""Municipal mesh of the IBGE (Instituto Brasileiro de Geografia e Estatística).

Generates the geometry and the list of municipalities, with the immediate region
of each one. No indicator comes from it.
"""

from .source import MeshSource

__all__ = ["MeshSource"]
