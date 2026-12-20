"""Per-segment cards for a timestamps run that could not time some segments.

A timestamps run fails a chapter when the aligner cannot time one of its segments
(``ts_validation.json`` → ``failed_segments``). Each such segment becomes one card,
sent to the reviewer who last marked the reciter ready (else the open claim's
assignee, else the review-alert recipients). The card's ``reason`` is a fixed code
classified from the aligner's error text, so the FE can name it and the reviewer
knows what to fix; the click opens that chapter in the Segments tab with the segment
spotlighted.

A card is archived when the segment is fixed: a save that changes its time or
reference, or removes it (:func:`dismiss_edited`), or a later run of its chapter
that times it (:func:`notify_run_outcome`).

Best-effort, like the rest of the notifications package: every entry point opens its
own ``durable_transaction`` and logs instead of raising.
"""

from __future__ import annotations

import logging
from typing import Any

from services.db import _serde, get_conn, repo_notifications

logger = logging.getLogger(__name__)

EVENT = "ts.segment_failed"

#: Reason codes, most specific first: ``(code, substrings of the aligner's error)``.
_REASONS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("too_short", ("audio is shorter than its sounds",)),
    ("words_dont_fit", ("no forced alignment path", "forced sound discontinuity")),
    ("bad_reference", ("No words found for reference", "ref sequence must be non-empty")),
)
REASON_OTHER = "other"
REASONS = (*(code for code, _ in _REASONS), REASON_OTHER)

#: Segment fields whose change counts as a fix (anything else a save rewrites — the
#: persisted classifier fields — is not a reviewer edit).
_EDIT_FIELDS = ("time_start", "time_end", "matched_ref", "matched_text")


def classify(error: str | None) -> str:
    """The reason code for an aligner error message (``other`` when unrecognised)."""
    text = error or ""
    for code, needles in _REASONS:
        if any(n in text for n in needles):
            return code
    return REASON_OTHER


def _source_key(slug: str, uid: str) -> str:
    return f"tsfail:{slug}:{uid}"


def _uid_of(source_key: str, slug: str) -> str | None:
    prefix = f"tsfail:{slug}:"
    return source_key[len(prefix) :] if source_key.startswith(prefix) else None


def active_uids(slug: str) -> set[str]:
    """Segment uids of ``slug`` that still have an active card."""
    return {
        uid
        for key, s in repo_notifications.active_source_keys(EVENT)
        if s == slug and (uid := _uid_of(key, slug))
    }


def _recipients(slug: str) -> list[str]:
    """The reviewer to fix it: the last mark-ready actor, else the open claim's
    assignee, else the review-alert recipients (owners by default)."""
    from services.db import repo_claims

    row = (
        get_conn()
        .execute(
            "SELECT actor_id FROM transitions WHERE slug = ? AND event = 'reciter.marked_ready' "
            "AND result = 'ok' ORDER BY seq DESC LIMIT 1",
            (slug,),
        )
        .fetchone()
    )
    if row and row[0] and row[0] != "system":
        return [row[0]]
    claim = repo_claims.get_open_claim(slug)
    if claim is not None and claim["assignee_id"]:
        return [claim["assignee_id"]]
    from .emit import _review_alert_recipients

    return _review_alert_recipients()


def _card(slug: str, name: str, chapter: str, row: dict, job_id: str) -> dict[str, Any]:
    reason = classify(row.get("error"))
    ref = row.get("ref") or ""
    return {
        "title": f"Timestamps failed · {name}",
        "body": f"{ref} — {row.get('error') or 'timing failed'}",
        "payload": {
            "segment_uid": row["segment_uid"],
            "chapter": int(chapter),
            "ref": ref,
            "reason": reason,
            "job_id": job_id,
        },
    }


def notify_run_outcome(
    slug: str, failed: dict[str, list[dict]], chapters: list[int] | None, job_id: str
) -> None:
    """Card every newly failed segment of a finished run and archive the cards of the
    segments in the run's ``chapters`` (``None`` = all) that it timed this time."""
    try:
        from services.db import sync as _sync
        from services.state import catalog

        failing = {row["segment_uid"] for rows in failed.values() for row in rows}
        with _sync.durable_transaction():
            for key, s in repo_notifications.active_source_keys(EVENT):
                uid = _uid_of(key, slug) if s == slug else None
                if uid and uid not in failing and _in_run(key, chapters):
                    repo_notifications.dismiss_by_source_key(key)
            if not failing:
                return
            name = catalog.display_name(slug) or slug
            recipients = _recipients(slug)
            for chapter, rows in failed.items():
                for row in rows:
                    card = _card(slug, name, chapter, row, job_id)
                    for uid in recipients:
                        repo_notifications.create(
                            hf_user_id=uid,
                            event=EVENT,
                            slug=slug,
                            source_key=_source_key(slug, row["segment_uid"]),
                            **card,
                        )
    except Exception:  # noqa: BLE001 — best-effort; never break the run's record
        logger.exception("ts_failures.notify_run_outcome failed for slug=%s", slug)


def _in_run(source_key: str, chapters: list[int] | None) -> bool:
    """Whether the card's chapter was part of the run (all chapters when ``None``)."""
    if not chapters:
        return True
    row = (
        get_conn()
        .execute(
            "SELECT payload FROM notifications WHERE source_key = ? AND dismissed_at IS NULL "
            "LIMIT 1",
            (source_key,),
        )
        .fetchone()
    )
    payload = _serde.json_loads(row[0]) if row and row[0] else {}
    return payload.get("chapter") in chapters


def snapshot(matching: list[dict], uids: set[str]) -> dict[str, tuple]:
    """The edit fields of the chapter's segments in ``uids``, before a save."""
    out = {}
    for entry in matching:
        for seg in entry.get("segments", []):
            uid = seg.get("segment_uid")
            if uid in uids:
                out[uid] = tuple(seg.get(f) for f in _EDIT_FIELDS)
    return out


def edited(before: dict[str, tuple], matching: list[dict]) -> list[str]:
    """Uids from ``before`` that the save changed or removed."""
    after = snapshot(matching, set(before))
    return [uid for uid, fields in before.items() if after.get(uid) != fields]


def dismiss_edited(slug: str, uids: list[str]) -> None:
    """Archive the cards of the segments a save just fixed."""
    if not uids:
        return
    try:
        from services.db import sync as _sync

        with _sync.durable_transaction():
            for uid in uids:
                repo_notifications.dismiss_by_source_key(_source_key(slug, uid))
    except Exception:  # noqa: BLE001 — best-effort; never break the save
        logger.exception("ts_failures.dismiss_edited failed for slug=%s", slug)
