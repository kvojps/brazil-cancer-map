"""Run one step of the local HPV patient audit, kept apart from the registered sources."""

from pipeline.sources.cancer.hpv.audit import HpvAudit


def run_hpv_audit(step: str, year: int | None) -> None:
    """Download, reduce or reconstruct the audit, for one year or the full history."""
    if year is not None and step == "compute":
        raise ValueError("Audit compute requires the full history; omit --year")
    audit = HpvAudit(years=(year,)) if year is not None else HpvAudit()
    if step == "download":
        audit.download()
    elif step == "clean":
        audit.clean()
    else:
        audit.compute()
