"""Repository for ``align_runs`` — the native align pipeline's durable rows.

Writes require the caller's active transaction (``durable_transaction``). Reads
run on the shared connection. Rows are plain dicts; ``services/admin/
align_pipeline/runs.py`` projects them onto the wire model.
"""

from __future__ import annotations

from datetime import UTC, datetime

from . import _serde
from .connection import get_conn

ACTIVE_STATUSES = ("queued", "pending", "running", "failed")
_ACTIVE_SQL = "('queued','pending','running','failed')"


def _now() -> str:
    return _serde.to_iso(datetime.now(UTC)) or ""


now_iso = _now


def get(run_id: str) -> dict | None:
    row = get_conn().execute("SELECT * FROM align_runs WHERE run_id = ?", (run_id,)).fetchone()
    return dict(row) if row else None


def active_for_slug(slug: str) -> dict | None:
    """The one queued/pending/running/failed run for ``slug``, if any."""
    row = (
        get_conn()
        .execute(
            f"SELECT * FROM align_runs WHERE slug = ? AND status IN {_ACTIVE_SQL}",  # noqa: S608
            (slug,),
        )
        .fetchone()
    )
    return dict(row) if row else None


def active_slugs() -> set[str]:
    """Slugs with a pending or running run — their bucket content is mid-write."""
    rows = (
        get_conn()
        .execute("SELECT DISTINCT slug FROM align_runs WHERE status IN ('pending','running')")
        .fetchall()
    )
    return {r[0] for r in rows}


def latest_for_slug(slug: str) -> dict | None:
    row = (
        get_conn()
        .execute(
            "SELECT * FROM align_runs WHERE slug = ? ORDER BY started_at DESC LIMIT 1",
            (slug,),
        )
        .fetchone()
    )
    return dict(row) if row else None


def list_active() -> list[dict]:
    rows = (
        get_conn()
        .execute(
            f"SELECT * FROM align_runs WHERE status IN {_ACTIVE_SQL} "  # noqa: S608
            "ORDER BY started_at"
        )
        .fetchall()
    )
    return [dict(r) for r in rows]


def insert(
    *,
    run_id: str,
    slug: str,
    requested_by: str,
    params_json: str,
    chapters_total: int,
    status: str = "pending",
) -> None:
    """``status`` is ``pending`` (start now) or ``queued`` (wait for the CPU lane)."""
    now = _now()
    get_conn().execute(
        "INSERT INTO align_runs (run_id, slug, stage, status, requested_by, params_json, "
        "acquire_job_id, attempt, chapters_total, last_error, started_at, updated_at, ended_at) "
        "VALUES (?, ?, 'acquire', ?, ?, ?, NULL, 1, ?, NULL, ?, ?, NULL)",
        (run_id, slug, status, requested_by, params_json, chapters_total, now, now),
    )


def update(run_id: str, **fields) -> None:
    """Set the given columns (+ ``updated_at``). Terminal statuses stamp ``ended_at``."""
    if not fields:
        return
    fields["updated_at"] = _now()
    if fields.get("status") in ("succeeded", "failed", "canceled"):
        fields.setdefault("ended_at", fields["updated_at"])
    cols = ", ".join(f"{k} = ?" for k in fields)
    get_conn().execute(
        f"UPDATE align_runs SET {cols} WHERE run_id = ?",  # noqa: S608 — column names are ours
        (*fields.values(), run_id),
    )


# ---------------------------------------------------------------------------
# Batch CPU queue (``align_pipeline/queue.py``)
# ---------------------------------------------------------------------------


def oldest_queued() -> dict | None:
    """The queued run that waited longest — the next to take the CPU lane."""
    row = (
        get_conn()
        .execute(
            "SELECT * FROM align_runs WHERE status = 'queued' ORDER BY started_at, rowid LIMIT 1"
        )
        .fetchone()
    )
    return dict(row) if row else None


def count_queued() -> int:
    row = get_conn().execute("SELECT COUNT(*) AS n FROM align_runs WHERE status = 'queued'").fetchone()
    return int(row["n"])


def cpu_lane_busy() -> bool:
    """Any CPU-started run executing, exempt or not — the aligner runs one CPU job at a time."""
    row = (
        get_conn()
        .execute(
            "SELECT 1 FROM align_runs WHERE json_extract(params_json, '$.device') = 'CPU' "
            "AND status IN ('pending','running') LIMIT 1"
        )
        .fetchone()
    )
    return row is not None


# ---------------------------------------------------------------------------
# Usage-limit reads (``align_pipeline/limits.py``). Exempt runs — started by a
# holder of the unlimited capability — never count against the shared budget.
# ---------------------------------------------------------------------------

_COUNTED = (
    "json_extract(params_json, '$.device') = ? "
    "AND COALESCE(json_extract(params_json, '$.quota_exempt'), 0) = 0"
)


def counted_starts_since(device: str, since_iso: str) -> list[str]:
    """``started_at`` of every non-exempt, actually-started ``device`` run at/after
    ``since_iso``, oldest first (a queued run has not started yet)."""
    rows = (
        get_conn()
        .execute(
            f"SELECT started_at FROM align_runs WHERE {_COUNTED} AND started_at >= ? "  # noqa: S608
            "AND status != 'queued' ORDER BY started_at",
            (device, since_iso),
        )
        .fetchall()
    )
    return [r["started_at"] for r in rows]


def counted_running(device: str, *, exclude_run_id: str | None = None) -> int:
    """Non-exempt ``device`` runs currently executing (pending/running — a failed run holds no lane)."""
    row = (
        get_conn()
        .execute(
            f"SELECT COUNT(*) AS n FROM align_runs WHERE {_COUNTED} "  # noqa: S608
            "AND status IN ('pending','running') AND run_id != ?",
            (device, exclude_run_id or ""),
        )
        .fetchone()
    )
    return int(row["n"])
