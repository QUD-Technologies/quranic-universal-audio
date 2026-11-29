"""The upstream watchdog — what counts as a finding, who is told, when it runs."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from qua_shared.audio import upstream
from qua_shared.schemas import AutomationConfig
from services.admin.automation import evaluators
from services.admin.automation import upstream_watch as watchdog
from services.audio import upstream_watch
from services.audio.upstream_watch import DriftFinding
from services.db import repo_automation, repo_notifications
from services.notifications import emit


def _now() -> datetime:
    return datetime(2026, 6, 9, 12, 0, tzinfo=UTC)


def _join_sweep() -> None:
    thread = watchdog._sweep_thread
    assert thread is not None, "the evaluator started no sweep"
    thread.join(timeout=10)


def _check(chapter: int, verdict: str) -> upstream.ChapterCheck:
    return upstream.ChapterCheck(chapter=str(chapter), url=f"https://cdn.example/{chapter}.mp3", verdict=verdict)


def test_scan_reports_changed_and_gone_chapters_and_marks_unreadable(monkeypatch):
    verdicts = {
        "drifted": [_check(2, "recording"), _check(1, "gone"), _check(3, "reencode")],
        "flaky": [_check(1, "error"), _check(2, "ok")],
        "clean": [_check(1, "ok"), _check(2, "tag_edit")],
    }
    monkeypatch.setattr(upstream_watch.audio_meta, "manifest_chapters", lambda slug: {"slug": slug})
    monkeypatch.setattr(
        upstream_watch.upstream, "check_chapters", lambda chapters, **_kw: verdicts[chapters["slug"]]
    )

    sweep = upstream_watch.scan(["drifted", "flaky", "clean"])

    assert sweep.findings == [DriftFinding("drifted", ((1, "gone"), (2, "recording")))]
    assert sweep.unreadable == {"flaky"}
    assert sweep.chapters_checked == 7


def test_a_sizeless_chapter_is_judged_on_duration_only_when_asked():
    entry = {"url": "https://cdn.example/1.mp3", "duration_sec": 100}
    replaced = {"size": 5_000_000, "duration_s": 140.0, "kbps": 128, "sr": 44100}

    assert upstream.classify(entry, replaced) == "ok"
    assert upstream.classify(entry, replaced, sizeless_by_duration=True) == "recording"
    assert upstream.classify(entry, {**replaced, "duration_s": 100.4}, sizeless_by_duration=True) == "ok"


def test_drift_cards_notify_once_then_follow_the_chapter_set_and_resolve(seed_role):
    seed_role("owner-1", role="owner")
    first = DriftFinding("r", ((6, "recording"),))
    grown = DriftFinding("r", ((6, "recording"), (7, "gone")))

    emit.notify_owners_upstream_drift([first])
    emit.notify_owners_upstream_drift([first])
    assert len(repo_notifications.list_active("owner-1")) == 1

    # More chapters drifted: a new card, and the superseded one is archived.
    emit.notify_owners_upstream_drift([grown])
    emit.resolve_upstream_drift(scanned=["r"], findings=[grown])
    rows = repo_notifications.list_active("owner-1")
    assert [r["event"] for r in rows] == ["upstream.changed"]
    assert "6, 7" in rows[0]["body"]

    # A sweep that could not read every chapter neither re-cards nor resolves.
    emit.notify_owners_upstream_drift([first], quiet={"r"})
    emit.resolve_upstream_drift(scanned=[], findings=[first])
    assert len(repo_notifications.list_active("owner-1")) == 1

    emit.resolve_upstream_drift(scanned=["r"], findings=[])
    assert repo_notifications.list_active("owner-1") == []


def test_sweep_runs_daily_off_the_tick_and_records_itself(monkeypatch):
    sweeps: list[list[str]] = []

    def _scan(slugs):
        sweeps.append(list(slugs))
        return upstream_watch.Sweep([DriftFinding("r", ((6, "recording"),))], set(), 114)

    monkeypatch.setattr(watchdog, "_released_slugs", lambda: ["r"])
    monkeypatch.setattr(watchdog.upstream_watch, "scan", _scan)
    assert watchdog.eval_upstream_watch in evaluators.EVALUATORS

    watchdog.eval_upstream_watch(AutomationConfig(), _now())
    _join_sweep()

    state = repo_automation.get_state(watchdog.UPSTREAM_WATCH)
    assert state is not None and state["last_status"] == "acted"
    assert "1 changed chapter(s) across 1 delivery(ies)" in state["last_detail"]

    # Not due again until a day after the recorded run.
    recorded = datetime.fromisoformat(state["last_run_at"])
    watchdog.eval_upstream_watch(AutomationConfig(), recorded + timedelta(hours=1))
    assert len(sweeps) == 1
    watchdog.eval_upstream_watch(AutomationConfig(), recorded + watchdog.SWEEP_INTERVAL)
    _join_sweep()
    assert len(sweeps) == 2
