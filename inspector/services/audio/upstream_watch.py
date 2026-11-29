"""Which released deliveries link upstream audio that is no longer the file we aligned?

The sweep behind the daily upstream watchdog (``services/admin/automation/
upstream_watch.py``). It reuses the release cut's classifier
(``qua_shared.audio.upstream``), so a chapter reported here is one the next cut
would leave out (``recording``) or one whose link is dead (``gone``). Re-encodes
and tag edits keep the timestamps valid and are not findings.

Flask-free. Network cost: two small range reads per chapter.
"""

from __future__ import annotations

import hashlib
import logging
from dataclasses import dataclass

from qua_shared.audio import upstream
from services.audio import audio_meta

logger = logging.getLogger(__name__)

#: Verdicts worth an owner's attention. ``error`` is "could not look", never drift.
NOTIFY_VERDICTS = frozenset({"recording", "gone"})
#: Parallel range reads per delivery — polite to the source CDNs, and the sweep
#: shares the Space's single worker with live requests.
PROBE_WORKERS = 8
EVENT = "upstream.changed"


@dataclass(frozen=True)
class DriftFinding:
    """One delivery's drifted chapters, as ``(chapter, verdict)`` in chapter order."""

    slug: str
    chapters: tuple[tuple[int, str], ...]

    @property
    def source_key(self) -> str:
        """Changes with the chapter set, so further drift on the same delivery
        raises a fresh card while an unchanged one notifies once."""
        digest = hashlib.sha1(repr(self.chapters).encode()).hexdigest()[:12]
        return f"{EVENT}:{self.slug}:{digest}"


@dataclass(frozen=True)
class Sweep:
    findings: list[DriftFinding]
    #: Deliveries with at least one unreadable chapter — their cards are left alone.
    unreadable: set[str]
    chapters_checked: int


def scan_delivery(slug: str) -> tuple[DriftFinding | None, int, int]:
    """``(finding, unreadable chapters, chapters checked)`` for one delivery."""
    checks = upstream.check_chapters(
        audio_meta.manifest_chapters(slug), workers=PROBE_WORKERS, sizeless_by_duration=True
    )
    drifted = tuple(
        sorted((int(c.chapter), c.verdict) for c in checks if c.verdict in NOTIFY_VERDICTS)
    )
    errors = sum(c.verdict == "error" for c in checks)
    return (DriftFinding(slug, drifted) if drifted else None), errors, len(checks)


def scan(slugs: list[str]) -> Sweep:
    findings: list[DriftFinding] = []
    unreadable: set[str] = set()
    checked = 0
    for slug in slugs:
        try:
            finding, errors, count = scan_delivery(slug)
        except Exception:  # noqa: BLE001 — one delivery never aborts the sweep
            logger.exception("upstream_watch: could not scan %s", slug)
            unreadable.add(slug)
            continue
        checked += count
        if errors:
            unreadable.add(slug)
        if finding:
            findings.append(finding)
    return Sweep(findings, unreadable, checked)
