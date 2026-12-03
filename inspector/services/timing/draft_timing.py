"""Word times for the segments an editor holds, before they are saved.

The Segments tab sends a chapter's segments after every edit. They are applied to a copy
of the chapter as a save would apply them (stamping included, so a projected segment is
timed on its Hafs ``source_ref``), and the aligner times them against the stored times:
only the segments those no longer describe are timed. Nothing is written but a frame index
the aligner built; the stored times catch up through the re-time after the save
(:mod:`.retime_queue`).
"""

from __future__ import annotations

from services.reference.delivery_edition import sdk_riwayah_for
from services.segments import save
from services.storage import cache

from . import aligner_timing, word_times


class DraftTimingUnavailable(RuntimeError):
    """This deployment does not time segments (no aligner configured)."""


def draft_word_times(
    slug: str, chapter: int, segments: list[dict]
) -> dict[str, dict] | tuple[dict, int]:
    """``{segment uid: {start_ms, end_ms, words}}`` for ``segments`` (one chapter's, in the
    full_replace save shape), or an ``(error_dict, http_status)`` tuple for a payload a save
    would reject. Raises :class:`DraftTimingUnavailable` or
    :class:`aligner_timing.TimingCallError`."""
    if not aligner_timing.enabled():
        raise DraftTimingUnavailable(slug)
    entries = save.draft_chapter_entries(slug, chapter, segments)
    if isinstance(entries, tuple):
        return entries
    category = aligner_timing.audio_category(
        {"_meta": cache.get_seg_meta(slug), "entries": entries}
    )
    raw = aligner_timing.draft_times(
        slug, chapter, entries, riwayah=sdk_riwayah_for(slug), audio_cat=category
    )
    doc = word_times.parse_doc(raw)
    return word_times.chapter_word_times(entries, doc, word_times.relabel_counts(slug, entries))
