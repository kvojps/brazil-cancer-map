"""HPV (papilomavírus humano) vaccination, from the official cohorts of the Ministry of Health.

Generates the HPV vaccine coverage. The package also holds the optional local
audit with patient microdata, run only by the `hpv-audit` command.
"""

from pipeline.sources.hpv.source import HpvSource as HpvSource
