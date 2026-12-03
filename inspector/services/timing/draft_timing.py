"""Word times for the segments an editor holds, before they are saved.

After an edit the Segments tab sends the segments whose timing inputs changed, each in a
run with the segments before it that run into it by waṣl: a segment is timed on its own
audio and ref, and reads only its onset (its predecessor's ``is_wasl``) from outside. Each
run is applied to a copy of the chapter as a save would apply it (stamping included, so a
projected segment is timed on its Hafs ``source_ref``) and goes to the aligner as its own
entry, so every segment sits after its real predecessor. The stored times go along, so a
segment they still describe is kept. Nothing is written but a frame index the aligner
built; the stored times catch up through the re-time after the save (:mod:`.retime_queue`).
"""

from __future__ import annotations

from services.reference.delivery_edition import sdk_riwayah_for
from services.segments import save
from services.storage import cache

from . import aligner_timing, word_times


class DraftTimingUnavailable(RuntimeError):
    """This deployment does not time segments (no aligner configured)."""


def draft_word_times(
    slug: str, chapter: int, runs: list[list[dict]]
) -> dict[str, dict] | tuple[dict, int]:
    """``{segment uid: {start_ms, end_ms, words}}`` for the segments of ``runs`` (each a
    list of consecutive segments in the full_replace save shape), or an
    ``(error_dict, http_status)`` tuple for a run a save would reject. Raises
    :class:`DraftTimingUnavailable` or :class:`aligner_timing.TimingCallError`."""
    if not aligner_timing.enabled():
        raise DraftTimingUnavailable(slug)
    entries: list[dict] = []
    for run in runs:
        drafted = save.draft_chapter_entries(slug, chapter, run)
        if isinstance(drafted, tuple):
            return drafted
        entries.extend(e for e in drafted if e.get("segments"))
    if not entries:
        return {}
    category = aligner_timing.audio_category(
        {"_meta": cache.get_seg_meta(slug), "entries": entries}
    )
    raw = aligner_timing.draft_times(
        slug, chapter, entries, riwayah=sdk_riwayah_for(slug), audio_cat=category
    )
    doc = word_times.parse_doc(raw)
    return word_times.chapter_word_times(entries, doc, word_times.relabel_counts(slug, entries))
