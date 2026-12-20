"""Timestamps-failure cards — one per failed segment, archived once it is fixed."""

from __future__ import annotations

from services.db import repo_notifications
from services.notifications import ts_failures

_FAILED = {
    "54": [
        {
            "segment_uid": "u-short",
            "ref": "54:8:8-54:8:8",
            "error": "no decoding path: the audio is shorter than its sounds",
        },
        {"segment_uid": "u-odd", "ref": "54:9:1-54:9:9", "error": "something new"},
    ]
}


def test_classify_names_the_known_reasons_and_falls_back_to_other():
    assert ts_failures.classify("no decoding path: the audio is shorter than its sounds") == (
        "too_short"
    )
    assert ts_failures.classify("no forced alignment path for canonical sounds") == (
        "words_dont_fit"
    )
    assert ts_failures.classify("No words found for reference 2:300") == "bad_reference"
    assert ts_failures.classify("something new") == "other"


def test_failed_run_cards_each_segment_once_with_its_reason(seed_role):
    seed_role("owner-1", role="owner")

    ts_failures.notify_run_outcome("r_test", _FAILED, None, "ts-1")
    ts_failures.notify_run_outcome("r_test", _FAILED, None, "ts-2")  # same failure again

    rows = repo_notifications.list_active("owner-1")
    by_uid = {r["payload"]["segment_uid"]: r for r in rows}
    assert sorted(by_uid) == ["u-odd", "u-short"]
    assert by_uid["u-short"]["payload"]["reason"] == "too_short"
    assert by_uid["u-short"]["payload"]["chapter"] == 54
    assert by_uid["u-odd"]["payload"]["reason"] == "other"


def test_a_run_that_times_the_segment_archives_its_card(seed_role):
    seed_role("owner-1", role="owner")
    ts_failures.notify_run_outcome("r_test", _FAILED, None, "ts-1")

    ts_failures.notify_run_outcome("r_test", {"54": [_FAILED["54"][1]]}, [54], "ts-2")

    active = [r["payload"]["segment_uid"] for r in repo_notifications.list_active("owner-1")]
    assert active == ["u-odd"]


def test_a_run_of_other_chapters_keeps_the_card(seed_role):
    seed_role("owner-1", role="owner")
    ts_failures.notify_run_outcome("r_test", _FAILED, None, "ts-1")

    ts_failures.notify_run_outcome("r_test", {}, [2], "ts-2")

    assert len(repo_notifications.list_active("owner-1")) == 2


def test_editing_or_removing_the_segment_archives_its_card(seed_role):
    seed_role("owner-1", role="owner")
    ts_failures.notify_run_outcome("r_test", _FAILED, None, "ts-1")
    chapter = [
        {
            "segments": [
                {"segment_uid": "u-short", "time_start": 65705, "time_end": 65790},
                {"segment_uid": "u-odd", "time_start": 65790, "time_end": 75885},
            ]
        }
    ]
    before = ts_failures.snapshot(chapter, ts_failures.active_uids("r_test"))
    chapter[0]["segments"] = [  # u-short merged away, u-odd only re-classified
        {"segment_uid": "u-odd", "time_start": 65790, "time_end": 75885, "category": "x"}
    ]

    ts_failures.dismiss_edited("r_test", ts_failures.edited(before, chapter))

    active = [r["payload"]["segment_uid"] for r in repo_notifications.list_active("owner-1")]
    assert active == ["u-odd"]
