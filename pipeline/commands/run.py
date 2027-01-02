"""Run the pipeline steps over the registered sources, in place."""

import sys
from collections.abc import Sequence

from pipeline.sources.base import STEPS, Source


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
