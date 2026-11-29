"""The upstream watchdog — a daily check that released audio links still serve the
recording we aligned.

Without it, a source CDN replacing a file is only noticed when the next GitHub cut
leaves the chapter out. Like the shard-integrity watchdog it takes no action and
has no config toggle; recipients hold ``notifications.receive_integrity_alerts``.

The sweep makes two range reads per released chapter (minutes, not seconds), so it
runs on its own thread: the reconciler tick must stay free for the scheduled
automations. One sweep at a time; the run is recorded when it finishes, and an
interrupted sweep (Space restart) simply starts again on the next tick.
"""

from __future__ import annotations

import logging
import threading
from datetime import UTC, datetime, timedelta

from qua_shared.schemas import AutomationConfig
from services.audio import upstream_watch
from services.db import _serde, get_conn, repo_automation
from services.db.sync import durable_transaction
from services.notifications import emit as notifications_emit

logger = logging.getLogger(__name__)

UPSTREAM_WATCH = "upstream_watch"
SWEEP_INTERVAL = timedelta(hours=24)

_sweep_thread: threading.Thread | None = None


def _released_slugs() -> list[str]:
    rows = (
        get_conn()
        .execute("SELECT slug FROM delivery_states WHERE state = 'released' ORDER BY slug")
        .fetchall()
    )
    return [r[0] for r in rows]


def _due(now: datetime) -> bool:
    st = repo_automation.get_state(UPSTREAM_WATCH)
    last_run = _serde.from_iso(st["last_run_at"]) if st else None
    return last_run is None or (now - last_run) >= SWEEP_INTERVAL


def run_sweep() -> str:
    """Sweep, notify, resolve, record. Returns the run detail."""
    started = datetime.now(UTC)
    slugs = _released_slugs()
    sweep = upstream_watch.scan(slugs)
    notifications_emit.notify_owners_upstream_drift(sweep.findings, quiet=sweep.unreadable)
    notifications_emit.resolve_upstream_drift(
        scanned=[s for s in slugs if s not in sweep.unreadable], findings=sweep.findings
    )
    finished = datetime.now(UTC)
    chapters = sum(len(f.chapters) for f in sweep.findings)
    detail = (
        f"{len(slugs)} deliveries, {sweep.chapters_checked} chapters in "
        f"{int((finished - started).total_seconds())}s; {chapters} changed chapter(s) across "
        f"{len(sweep.findings)} delivery(ies); {len(sweep.unreadable)} with unreadable chapters"
    )
    if sweep.findings:
        logger.warning(
            "upstream_watch: %s — %s", detail, ", ".join(f.slug for f in sweep.findings[:10])
        )
    with durable_transaction() as _:
        repo_automation.record_run(
            UPSTREAM_WATCH,
            status="acted" if sweep.findings else "skipped",
            detail=detail[:200],
            last_run_at=finished,
            now=finished,
        )
    return detail


def _sweep_guarded() -> None:
    try:
        run_sweep()
    except Exception:  # noqa: BLE001 — a failed sweep retries on a later tick
        logger.exception("upstream_watch: sweep failed")


def eval_upstream_watch(_cfg: AutomationConfig, now: datetime) -> None:
    """Start the daily sweep when it is due and none is running. Always enabled."""
    global _sweep_thread
    if (_sweep_thread is not None and _sweep_thread.is_alive()) or not _due(now):
        return
    _sweep_thread = threading.Thread(target=_sweep_guarded, daemon=True, name="upstream-watch")
    _sweep_thread.start()
