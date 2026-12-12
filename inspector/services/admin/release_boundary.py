"""Release pre-check: chapter files holding segments of another surah.

The cut job refuses these (``foreign_chapter`` in ``qua_shared.dataset_validation``) only
after it has built every recitation, hours in. The preview runs the same check on each
changed recitation's ``detailed.json`` so the Releases tab can block the cut up front.
Typical cause: a source file that runs on into the next surah (a verse or a whole surah
appended), which the aligner then times inside the wrong chapter's audio.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor

from adapters.detailed_json import load_entries_from_bytes
from qua_shared.dataset_validation import check_audio_chapter
from services.storage import cache, data_dir

log = logging.getLogger(__name__)

#: Parallel ``detailed.json`` reads on a cold preview (bucket I/O bound).
READ_WORKERS = 8


def _verse_ref(matched_ref: str) -> str | None:
    """``"75:1:1-75:2:4"`` → ``"75:1"``; ``None`` for opener rows (``Basmala`` …)."""
    parts = matched_ref.split("-", 1)[0].split(":")
    if len(parts) < 2 or not (parts[0].isdigit() and parts[1].isdigit()):
        return None
    return f"{parts[0]}:{parts[1]}"


def foreign_chapters_in(entries: list[dict]) -> list[dict]:
    """``[{chapter, surahs, segments, start_ms, end_ms}]`` for every chapter file whose
    segments are matched to another surah. By-ayah entries (``"2:255"``) carry their own
    verse audio and are skipped."""
    out: list[dict] = []
    for entry in entries:
        ref = str(entry.get("ref", ""))
        if not ref.isdigit():
            continue
        chapter = int(ref)
        segs = [
            (g, verse)
            for g in entry.get("segments") or []
            if (verse := _verse_ref(g.get("matched_ref") or ""))
        ]
        foreign_refs = {v["ref"] for v in check_audio_chapter((verse, chapter) for _, verse in segs)}
        foreign = [g for g, verse in segs if verse in foreign_refs]
        if foreign:
            out.append(
                {
                    "chapter": chapter,
                    "surahs": sorted({int(_verse_ref(g["matched_ref"]).split(":")[0]) for g in foreign}),
                    "segments": len(foreign),
                    "start_ms": min(int(g["time_start"]) for g in foreign),
                    "end_ms": max(int(g["time_end"]) for g in foreign),
                }
            )
    return out


def _check(slug: str, ts_version: str) -> list[dict]:
    key = f"{slug}@{ts_version}"
    cached = cache.get_release_foreign(key)
    if cached is not None:
        return cached
    raw = data_dir.read_detailed_bytes(slug)
    found = foreign_chapters_in(load_entries_from_bytes(raw)[1]) if raw else []
    cache.set_release_foreign(key, found)
    return found


def foreign_chapters(members: list[dict]) -> list[dict]:
    """Every foreign-surah chapter across ``members`` (rows with ``slug`` + ``ts_version``),
    flattened to ``[{slug, chapter, surahs, segments, start_ms, end_ms}]``. A delivery whose
    ``detailed.json`` cannot be read is logged and skipped: the cut job still checks it."""

    def one(member: dict) -> list[dict]:
        slug = member["slug"]
        try:
            return [{"slug": slug, **c} for c in _check(slug, str(member["ts_version"]))]
        except Exception:  # noqa: BLE001 — a preview must render even if one file is bad
            log.exception("release preview: foreign-chapter check failed for %s", slug)
            return []

    with ThreadPoolExecutor(READ_WORKERS) as pool:
        return [row for rows in pool.map(one, members) for row in rows]
