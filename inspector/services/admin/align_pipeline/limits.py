"""Shared usage budget for the align pipeline.

Every aligner call rides the Inspector's own HF token, so every GPU run spends
the owner's ZeroGPU quota whoever clicked Align. Maintainers therefore share one
budget: a number of GPU starts per ``WINDOW`` and of CPU runs executing at once
(CPU is otherwise unlimited), and one CPU batch queues at most ``cpu_batch_max``
slugs. The owner sets all three in the Permissions tab (:func:`set_limits`,
stored in ``db_meta``); ``DEFAULTS`` apply until then.

The GPU window is anchored: the first counted GPU start opens it, and every
slot frees together ``WINDOW`` after that start. The next GPU start after that
opens a fresh window.
A holder of ``EXEMPT_CAPABILITY`` (the owner by default) bypasses all three, and the
runs they start are stamped ``quota_exempt`` so they never count.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from qua_shared.schemas import AlignLimits, AlignQuota
from qua_shared.schemas.wire.align_runs import ALIGN_BATCH_MAX
from services.db import _serde, repo_align_runs, repo_permissions

from .params import DEVICE_CPU, DEVICE_GPU, AlignParams

GPU_RUNS_PER_WINDOW = 3
CPU_CONCURRENT = 1
CPU_BATCH_MAX = 10
WINDOW = timedelta(hours=24)
EXEMPT_CAPABILITY = "intake.align_unlimited"

#: Field -> (default, (min, max)) — the Permissions tab's accepted bounds.
FIELDS = {
    "gpu_runs_per_day": (GPU_RUNS_PER_WINDOW, (0, 50)),
    "cpu_concurrent": (CPU_CONCURRENT, (1, 10)),
    "cpu_batch_max": (CPU_BATCH_MAX, (1, ALIGN_BATCH_MAX)),
}


def current_limits() -> AlignLimits:
    """The budget in effect: the owner's values, else the defaults."""
    stored = repo_permissions.get_align_limits() or {}
    return AlignLimits(**{k: int(stored.get(k, default)) for k, (default, _) in FIELDS.items()})


class AlignLimitsError(ValueError):
    """A budget outside the accepted bounds (route maps it to 400)."""


def set_limits(values: dict, *, actor) -> AlignLimits:
    """Store the shared align budget + audit (``access.align_limits_changed``).

    ``values`` is the request body; every field must be present and in bounds."""
    from services.db import sync as _sync
    from services.state import audit

    for name, (_, (lo, hi)) in FIELDS.items():
        value = values.get(name)
        if isinstance(value, bool) or not isinstance(value, int) or not lo <= value <= hi:
            raise AlignLimitsError(f"{name} must be a whole number from {lo} to {hi}")
    after = AlignLimits(**{name: values[name] for name in FIELDS})
    before = current_limits()
    with _sync.durable_transaction():
        repo_permissions.set_align_limits(after.model_dump(mode="json"))
        audit.append(
            event="access.align_limits_changed",
            actor=actor,
            payload={"before": before.model_dump(mode="json"), "after": after.model_dump(mode="json")},
        )
    return after


class AlignLimitReached(Exception):
    """A start/retry the shared budget refuses (route maps to 429)."""

    status = 429


def _current_gpu_window(now: datetime) -> list[datetime]:
    """Counted GPU starts in the window open at ``now`` (empty when none is open).

    Windows chain from the first counted start ever, so walk every counted start
    (a handful of rows): a start at/after the open window's end anchors the next."""
    starts = sorted(
        s
        for s in (_serde.from_iso(x) for x in repo_align_runs.counted_starts_since(DEVICE_GPU, ""))
        if s is not None
    )
    window: list[datetime] = []
    for s in starts:
        if not window or s >= window[0] + WINDOW:
            window = [s]
        else:
            window.append(s)
    return window if window and now < window[0] + WINDOW else []


def quota(*, exempt: bool) -> AlignQuota:
    starts = _current_gpu_window(datetime.now(UTC))
    resets_at = _serde.to_iso(starts[0] + WINDOW) if starts else None
    limits = current_limits()
    return AlignQuota(
        gpu_used=len(starts),
        gpu_limit=limits.gpu_runs_per_day,
        gpu_resets_at=resets_at,
        cpu_running=repo_align_runs.counted_running(DEVICE_CPU),
        cpu_limit=limits.cpu_concurrent,
        cpu_queued=repo_align_runs.count_queued(),
        cpu_batch_max=batch_max(exempt=exempt),
        exempt=exempt,
    )


def batch_max(*, exempt: bool) -> int:
    """Most slugs one CPU batch may queue for this caller."""
    return ALIGN_BATCH_MAX if exempt else current_limits().cpu_batch_max


def check_batch(count: int, *, exempt: bool) -> None:
    """Raise ``AlignLimitReached`` when a batch of ``count`` slugs is over the cap."""
    cap = batch_max(exempt=exempt)
    if count > cap:
        raise AlignLimitReached(f"Batch too big: one CPU batch queues at most {cap} reciters.")


def check_start(device: str, *, exempt: bool) -> None:
    """Raise ``AlignLimitReached`` when a new ``device`` run would exceed the budget."""
    if exempt:
        return
    if device == DEVICE_GPU:
        starts = _current_gpu_window(datetime.now(UTC))
        gpu_limit = current_limits().gpu_runs_per_day
        if len(starts) >= gpu_limit:
            frees = (starts[0] + WINDOW).strftime("%Y-%m-%d %H:%M UTC") if starts else "—"
            raise AlignLimitReached(
                f"GPU limit reached: {gpu_limit} GPU runs per 24 h are shared by "
                f"all maintainers. All slots free at {frees} — or run it on CPU."
            )
    elif device == DEVICE_CPU:
        _check_cpu_slot(exclude_run_id=None)


def check_retry(run: dict) -> None:
    """A retry re-occupies its lane: a counted CPU run needs the CPU slot free.

    GPU retries resume the same (already counted) start, so they pass."""
    params = AlignParams.from_json(run.get("params_json"))
    if params.device == DEVICE_CPU and not params.quota_exempt:
        _check_cpu_slot(exclude_run_id=run["run_id"])


def _check_cpu_slot(*, exclude_run_id: str | None) -> None:
    cpu_limit = current_limits().cpu_concurrent
    if repo_align_runs.counted_running(DEVICE_CPU, exclude_run_id=exclude_run_id) >= cpu_limit:
        raise AlignLimitReached(
            f"CPU limit reached: {cpu_limit} CPU run(s) at a time are shared by all "
            "maintainers. Try again when the running one finishes."
        )
