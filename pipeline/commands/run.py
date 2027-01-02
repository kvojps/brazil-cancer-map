"""Run the pipeline steps over the registered sources, in place."""

import sys
from collections.abc import Sequence

from pipeline.sources.base import STEPS, Source

COMMON = "common"
"""The group of the sources that every Observatory uses."""


def observatories(sources: Sequence[Source]) -> list[str]:
    """The Observatories that have sources, in registry order."""
    groups = dict.fromkeys(_group_of(source) for source in sources if "/" in source.name)
    return [group for group in groups if group != COMMON]


def sources_of(sources: Sequence[Source], observatory: str) -> list[Source]:
    """The common sources and those of the Observatory, in registry order."""
    return [source for source in sources if _group_of(source) in (COMMON, observatory)]


def _group_of(source: Source) -> str:
    return source.name.partition("/")[0]


def run_sources(sources: Sequence[Source], steps: Sequence[str]) -> bool:
    """Run the steps of each source in order; return whether all of them passed."""
    succeeded = True
    for source in sources:
        for step in steps:
            print(f"{source.name}: {step}")
            try:
                STEPS[step](source)
            except Exception as error:
                # A failed step stops that source; nothing from it moves on
                # (common spec, section 14).
                print(f"{source.name}: {step} failed: {error}", file=sys.stderr)
                succeeded = False
                break
    return succeeded
