"""Batch CPU queue: start ``queued`` runs one at a time on the CPU lane.

``runs.queue_batch`` inserts ``queued`` CPU runs; ``promote_next`` moves the
oldest one to ``pending`` (re-stamping ``started_at`` to the real start), adopts
any upstream audio replaced since intake (deferred from queue time), and hands
it to the runner whenever no CPU run is executing. It is called wherever
the lane can free up or the queue can grow: after a batch is queued, when a
worker ends (succeeded / failed / canceled), when an idle run is canceled, at
boot, and from a slow backstop loop (so a promotion that failed — e.g. a DB push
error — cannot strand the queue). A failed run holds no lane, so the queue moves
on past it.

A queued run whose reciter left the startable states while it waited is
canceled with the reason instead of started.
"""

from __future__ import annotations

import logging
import threading
import time

from services.db import repo_align_runs
from services.db.sync import durable_transaction
from services.state import state as state_service
from services.storage import cache

log = logging.getLogger("inspector")

_lock = threading.Lock()
_backstop: dict[str, threading.Thread] = {}

#: How often the backstop loop retries a promotion nothing else triggered.
BACKSTOP_INTERVAL_SECONDS = 120


def promote_next() -> str | None:
    """Start the next queued run if the CPU lane is free. Returns its run_id."""
    with _lock:
        run_id = _claim_next()
    if run_id is None:
        return None
    cache.invalidate_admin_requests_cache()
    run = repo_align_runs.get(run_id)
    if run is None:  # pragma: no cover — the row was just claimed
        return None
    from . import progress, runner, runs

    try:  # deferred from queue time: one upstream probe per chapter
        changed = runs.adopt_upstream(run["slug"])
    except Exception as exc:  # noqa: BLE001 — the run fails visibly; Retry resumes it
        log.exception("align queue: upstream check failed for %s", run["slug"])
        with durable_transaction():
            repo_align_runs.update(
                run_id, status="failed", last_error=f"upstream check: {type(exc).__name__}: {exc}"
            )
        cache.invalidate_admin_requests_cache()
        return promote_next()
    if changed:
        progress.set_detail(run_id, upstream_refreshed=[c.describe() for c in changed])
    runner.ensure_worker(run)
    return run_id


def _claim_next() -> str | None:
    """Under the write lock: skip stale queued runs, flip the next one to pending."""
    from .runs import STARTABLE_STATES

    # Plain reads first: every durable_transaction pushes the whole DB, and this
    # runs at the end of every align run (GPU too) with usually nothing queued.
    if repo_align_runs.count_queued() == 0 or repo_align_runs.cpu_lane_busy():
        return None
    with durable_transaction():
        if repo_align_runs.cpu_lane_busy():
            return None
        while (run := repo_align_runs.oldest_queued()) is not None:
            row = state_service.get_row(run["slug"])
            if row is not None and row.state in STARTABLE_STATES:
                repo_align_runs.update(
                    run["run_id"], status="pending", started_at=repo_align_runs.now_iso()
                )
                log.info("align queue: starting run %s for %s", run["run_id"], run["slug"])
                return run["run_id"]
            reason = f"left the queue: state is {row.state.value if row else 'none'}"
            repo_align_runs.update(run["run_id"], status="canceled", last_error=reason)
            log.info("align queue: dropped run %s for %s (%s)", run["run_id"], run["slug"], reason)
    return None


def start_backstop(interval_seconds: int = BACKSTOP_INTERVAL_SECONDS) -> threading.Thread:
    """Daemon loop that retries ``promote_next`` (idempotent; one per process)."""
    existing = _backstop.get("thread")
    if existing is not None and existing.is_alive():
        return existing

    def _loop() -> None:
        while True:
            time.sleep(interval_seconds)
            try:
                promote_next()
            except Exception:  # noqa: BLE001 — keep the loop alive; next tick retries
                log.exception("align queue: backstop promotion failed")

    t = threading.Thread(target=_loop, daemon=True, name="align-queue")
    t.start()
    _backstop["thread"] = t
    return t
