"""Public release quality label — the binary view of a delivery's maintainer rating.

``delivery_states.quality_status`` keeps the three-way internal rating (clean /
almost_clean / needs_work, or unrated). Releases publish only whether a recitation
is ``verified`` or has ``known_issues``.

A recitation is ``verified`` only when it is rated clean AND has no verse gaps
inside the surahs it covers. A verse with missing words drops from the publish,
so it shows up as a verse gap too. Whole missing surahs (a partial source) and a
missing 1:1 (Al-Fatiha's Basmala recited as an opener) do not block it.
"""

from __future__ import annotations

from qua_shared.schemas.wire.release import ReleaseQuality

VERIFIED: ReleaseQuality = "verified"
KNOWN_ISSUES: ReleaseQuality = "known_issues"

_ALLOWED_GAPS = {(1, 1)}


def _expand(runs: str) -> set[int]:
    out: set[int] = set()
    for part in runs.split(","):
        lo, _, hi = part.strip().partition("-")
        out.update(range(int(lo), int(hi or lo) + 1))
    return out


def has_verse_gaps(missing_verses: str | None) -> bool:
    """True when ``missing_verses`` (``coverage.missing_coverage`` notation, e.g.
    ``"1:1, 7:162, 55:66-67"``) lists any gap other than the allowed ones."""
    for chunk in (missing_verses or "").split(", "):
        surah, _, runs = chunk.strip().partition(":")
        if not runs:
            continue
        if any((int(surah), ayah) not in _ALLOWED_GAPS for ayah in _expand(runs)):
            return True
    return False


def release_quality(quality_status: str | None, missing_verses: str | None = None) -> ReleaseQuality:
    """``verified`` for a clean rating with no verse gaps; ``known_issues`` otherwise."""
    if quality_status == "clean" and not has_verse_gaps(missing_verses):
        return VERIFIED
    return KNOWN_ISSUES
