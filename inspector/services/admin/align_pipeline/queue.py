"""Batch CPU queue: start ``queued`` runs one at a time on the CPU lane.

``runs.queue_batch`` inserts ``queued`` CPU runs; ``promote_next`` moves the
oldest one to ``pending`` (re-stamping ``started_at`` to the real start) and
hands it to the runner whenever no CPU run is executing. It is called wherever
the lane can free up or the queue can grow: after a batch is queued, when a
worker ends (succeeded / failed / canceled), when an idle run is canceled, and
at boot. A failed run holds no lane, so the queue moves on past it.

A queued run whose reciter left the startable states while it waited is
canceled with the reason instead of started.
"""

from __future__ import annotations

import logging
import threading

from services.db import repo_align_runs
from services.db.sync import durable_transaction
from services.state import state as state_service
from services.storage import cache

log = logging.getLogger("inspector")

_lock = threading.Lock()


def promote_next() -> str | None:
    """Start the next queued run if the CPU lane is free. Returns its run_id."""
    with _lock:
        run_id = _claim_next()
    if run_id is None:
        return None
    cache.invalidate_admin_requests_cache()
    from . import runner

    runner.ensure_worker(repo_align_runs.get(run_id))
    return run_id


def _claim_next() -> str | None:
    """Under the write lock: skip stale queued runs, flip the next one to pending."""
    from .runs import STARTABLE_STATES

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
