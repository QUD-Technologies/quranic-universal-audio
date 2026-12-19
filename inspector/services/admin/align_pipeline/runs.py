"""Public surface of the native align pipeline: start / retry / cancel / status.

A run is one ``align_runs`` row plus a worker thread (``runner``). Single-flight
per slug is the partial unique index on the table: a queued / pending / running /
failed run blocks a second start until it is retried to completion or canceled.
``queue_batch`` inserts ``queued`` CPU runs that ``queue`` starts one at a time.
"""

from __future__ import annotations

import logging

from qua_shared.audio import upstream
from qua_shared.riwayat import DEFAULT_RIWAYAH, UnsupportedRiwayah, resolve_sdk_slug
from qua_shared.schemas import (
    Actor,
    AlignBatchRefusal,
    AlignBatchResponse,
    AlignRunStatus,
    ReciterState,
)
from services.admin import align_gate
from services.audio import audio_meta
from services.db import repo_align_runs, repo_catalog
from services.db.sync import durable_transaction
from services.state import state as state_service
from services.storage import cache
from utils.uuid7 import uuid7

from . import limits, manifest, progress, sources, stage_acquire, staging
from . import params as _params
from .params import AlignParams

log = logging.getLogger("inspector")

STARTABLE_STATES = (ReciterState.CATALOGUED, ReciterState.AWAITING_ALIGNMENT)


class AlignRunError(Exception):
    """Refused start/retry/cancel. ``status`` is the HTTP code the route maps to."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------


def start(
    slug: str,
    actor: Actor,
    *,
    model_name: str = _params.MODEL_LARGE,
    device: str = _params.DEVICE_GPU,
    exempt: bool = False,
) -> AlignRunStatus:
    """``exempt``: the caller holds ``limits.EXEMPT_CAPABILITY`` — skips the shared
    budget, and the run is stamped so it never counts toward it."""
    units, riwayah, changed = _prepare(slug)
    params = AlignParams(model_name=model_name, riwayah=riwayah, device=device, quota_exempt=exempt)
    run_id = uuid7()
    # Check under the write lock so two concurrent clicks cannot both take the last slot.
    with durable_transaction():
        _check_limit(limits.check_start, device, exempt=exempt)
        repo_align_runs.insert(
            run_id=run_id,
            slug=slug,
            requested_by=actor.hf_user_id,
            params_json=params.to_json(),
            chapters_total=units,
        )
    if changed:
        progress.set_detail(run_id, upstream_refreshed=[c.describe() for c in changed])
    cache.invalidate_admin_requests_cache()
    log.info(
        "align: %s started run %s for %s (%d units, %s lane)",
        actor.hf_user_id,
        run_id,
        slug,
        units,
        device,
    )
    from . import runner

    runner.ensure_worker(repo_align_runs.get(run_id))
    return _status_required(slug)


def queue_batch(
    slugs: list[str],
    actor: Actor,
    *,
    model_name: str = _params.MODEL_LARGE,
    exempt: bool = False,
    allow_flagged: bool = True,
) -> AlignBatchResponse:
    """Queue ``slugs`` on the CPU lane; ``queue.promote_next`` runs them one at a
    time in order. A slug ``start`` would refuse is reported, not queued. The
    upstream-audio probe (one request per chapter) runs at promotion instead, so
    ten slugs do not hold the request for minutes. ``allow_flagged=False`` (the
    caller lacks ``intake.align_flagged``) refuses slugs whose pending request
    is flagged — see ``align_gate``."""
    rows: list[tuple[str, str, int, AlignParams]] = []
    refused: list[AlignBatchRefusal] = []
    for slug in dict.fromkeys(slugs):  # de-dup, keep order
        if not allow_flagged and align_gate.slug_has_flagged_pending(slug):
            refused.append(AlignBatchRefusal(slug=slug, error=align_gate.REFUSAL))
            continue
        try:
            units, riwayah, _ = _prepare(slug, check_upstream=False)
        except AlignRunError as exc:
            refused.append(AlignBatchRefusal(slug=slug, error=str(exc)))
            continue
        params = AlignParams(
            model_name=model_name,
            riwayah=riwayah,
            device=_params.DEVICE_CPU,
            quota_exempt=exempt,
        )
        rows.append((uuid7(), slug, units, params))
    # One transaction (one bucket push); insertion order (rowid) is queue order.
    if rows:
        with durable_transaction():
            for run_id, slug, units, params in rows:
                repo_align_runs.insert(
                    run_id=run_id,
                    slug=slug,
                    requested_by=actor.hf_user_id,
                    params_json=params.to_json(),
                    chapters_total=units,
                    status="queued",
                )
    cache.invalidate_admin_requests_cache()
    log.info(
        "align: %s queued %d CPU run(s) (%d refused)", actor.hf_user_id, len(rows), len(refused)
    )
    from . import queue

    queue.promote_next()
    return AlignBatchResponse(
        queued=[_status_required(slug) for _id, slug, *_ in rows],
        refused=refused,
    )


def _prepare(slug: str, *, check_upstream: bool = True) -> tuple[int, str, list]:
    """Every precondition of a start: ``(units, sdk riwayah, adopted upstream
    changes)`` or ``AlignRunError``. ``check_upstream=False`` skips the per-chapter
    upstream probe (a batch defers it to promotion — ``queue``)."""
    missing = _params.missing_config()
    if missing:
        raise AlignRunError(f"align pipeline not configured: {', '.join(missing)} unset", 503)
    if repo_align_runs.active_for_slug(slug) is not None:
        raise AlignRunError(f"{slug} already has an active align run", 409)
    delivery = repo_catalog.find_delivery(slug)
    if delivery is None:
        raise AlignRunError(f"{slug}: no delivery in the catalog", 404)
    row = state_service.get_row(slug)
    if row is None or row.state not in STARTABLE_STATES:
        state = row.state.value if row else "none"
        raise AlignRunError(f"{slug}: state {state} is not awaiting alignment", 409)
    if delivery.audio_category != "by_surah":
        raise AlignRunError(f"{slug}: only by_surah deliveries are supported", 400)
    try:
        groups = sources.groups_for(slug)
    except ValueError as exc:
        raise AlignRunError(f"{slug}: {exc}", 400) from exc
    if not groups:
        raise AlignRunError(f"{slug}: audio manifest lists no chapters or sources", 400)
    changed = adopt_upstream(slug) if check_upstream else []
    units = sum(g.weight for g in groups)
    try:
        riwayah = resolve_sdk_slug(delivery.riwayah or DEFAULT_RIWAYAH)
    except UnsupportedRiwayah as exc:
        raise AlignRunError(f"{slug}: {exc}", 400) from exc
    return units, riwayah, changed


def adopt_upstream(slug: str) -> list:
    """Nothing is aligned yet, so a source replaced since intake is adopted, not
    refused. Returns the adopted changes (``upstream.ChapterCheck``)."""
    changed = upstream.blocking_changes(audio_meta.manifest_chapters(slug))
    if changed:
        manifest.adopt_upstream(slug, changed)
        log.info("align: %s adopted upstream changes: %s", slug, [c.describe() for c in changed])
    return changed


def _status_required(slug: str) -> AlignRunStatus:
    status = status_for_slug(slug)
    if status is None:  # pragma: no cover — the row was just written
        raise AlignRunError(f"no align run for {slug}", 500)
    return status


def retry(slug: str, actor: Actor) -> AlignRunStatus:
    run = repo_align_runs.active_for_slug(slug)
    if run is None:
        raise AlignRunError(f"{slug}: no active align run", 404)
    if run["status"] != "failed":
        raise AlignRunError(
            f"{slug}: run is {run['status']}, only a failed run can be retried", 409
        )
    # A failed acquire job is terminal: keeping its id would make the runner
    # re-read that failure instead of launching a fresh (idempotent) job.
    fresh_acquire = {"acquire_job_id": None} if run["stage"] == "acquire" else {}
    with durable_transaction():
        _check_limit(limits.check_retry, run)
        repo_align_runs.update(
            run["run_id"], status="pending", attempt=run["attempt"] + 1, **fresh_acquire
        )
    cache.invalidate_admin_requests_cache()
    log.info(
        "align: %s retried run %s (attempt %d)", actor.hf_user_id, run["run_id"], run["attempt"] + 1
    )
    from . import runner

    runner.ensure_worker(repo_align_runs.get(run["run_id"]))
    return _status_required(slug)


def _check_limit(check, *args, **kwargs) -> None:
    try:
        check(*args, **kwargs)
    except limits.AlignLimitReached as exc:
        raise AlignRunError(str(exc), exc.status) from exc


def cancel(slug: str, actor: Actor) -> AlignRunStatus:
    run = repo_align_runs.active_for_slug(slug)
    if run is None:
        raise AlignRunError(f"{slug}: no active align run", 404)
    progress.request_cancel(run["run_id"])
    if run["stage"] == "acquire" and run.get("acquire_job_id"):
        stage_acquire.cancel(run["acquire_job_id"])
    split_job = staging.read_json(staging.run_file(slug, run["run_id"], staging.SPLIT_JOB_FILE))
    if run["stage"] == "align" and split_job and split_job.get("job_id"):
        stage_acquire.cancel(split_job["job_id"])
    from . import runner

    if run["status"] == "failed" or not runner.is_alive(run["run_id"]):
        # Nothing is executing: finalise here instead of waiting for a worker.
        with durable_transaction():
            repo_align_runs.update(run["run_id"], status="canceled")
        progress.clear_cancel(run["run_id"])
        progress.clear_detail(run["run_id"])
        cache.invalidate_admin_requests_cache()
        from . import queue

        queue.promote_next()
    log.info("align: %s canceled run %s", actor.hf_user_id, run["run_id"])
    return _status_required(slug)


# ---------------------------------------------------------------------------
# Status
# ---------------------------------------------------------------------------


def status_for_slug(slug: str) -> AlignRunStatus | None:
    run = repo_align_runs.active_for_slug(slug) or repo_align_runs.latest_for_slug(slug)
    return to_status(run) if run else None


def active_status_by_slug() -> dict[str, AlignRunStatus]:
    """Every active run, keyed by slug — the Requests-tab overlay."""
    return {run["slug"]: to_status(run) for run in repo_align_runs.list_active()}


def to_status(run: dict) -> AlignRunStatus:
    detail = progress.get_detail(run["run_id"])
    params = AlignParams.from_json(run.get("params_json"))
    chapters_done = int(detail.pop("chapters_done", 0) or 0)
    if run["stage"] in ("sidecars", "assemble", "done"):
        chapters_done = int(run.get("chapters_total") or 0)
    job_id = run.get("acquire_job_id") or detail.get("job_id")
    from services.admin.jobs import base as _jobs_base

    return AlignRunStatus(
        run_id=run["run_id"],
        slug=run["slug"],
        stage=run["stage"],
        status=run["status"],
        attempt=int(run.get("attempt") or 1),
        requested_by=run.get("requested_by"),
        model_name=params.model_name,
        device=params.device,
        chapters_total=int(run.get("chapters_total") or 0),
        chapters_done=chapters_done,
        chapter_failures=list(detail.pop("chapter_failures", []) or []),
        detail=detail,
        acquire_job_id=job_id,
        acquire_job_url=_jobs_base.hf_job_url(job_id) if job_id else None,
        last_error=run.get("last_error"),
        started_at=run["started_at"],
        updated_at=run["updated_at"],
        ended_at=run.get("ended_at"),
    )


def staged_progress(run: dict) -> int:
    """Chapters already staged for a run — rebuilt from the bucket after a restart."""
    return len(staging.staged_chapters(run["slug"], run["run_id"]))
