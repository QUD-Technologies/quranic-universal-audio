-- Batch CPU align: a run can wait in a ``queued`` status until the CPU lane is
-- free (``align_pipeline/queue.py`` promotes it to ``pending``). SQLite cannot
-- alter a CHECK, so the table is rebuilt; nothing references align_runs.
-- A queued run is active for its slug (blocks a second start), so the partial
-- unique index covers it too.

CREATE TABLE align_runs_v2 (
    run_id          TEXT PRIMARY KEY,
    slug            TEXT NOT NULL REFERENCES deliveries(slug),
    stage           TEXT NOT NULL,   -- acquire | align | sidecars | assemble | done
    status          TEXT NOT NULL,   -- queued | pending | running | failed | succeeded | canceled
    requested_by    TEXT NOT NULL,
    params_json     TEXT NOT NULL,
    acquire_job_id  TEXT,
    attempt         INTEGER NOT NULL DEFAULT 1,
    chapters_total  INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    started_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    ended_at        TEXT,
    CHECK (stage IN ('acquire', 'align', 'sidecars', 'assemble', 'done')),
    CHECK (status IN ('queued', 'pending', 'running', 'failed', 'succeeded', 'canceled'))
);

INSERT INTO align_runs_v2 SELECT
    run_id, slug, stage, status, requested_by, params_json, acquire_job_id, attempt,
    chapters_total, last_error, started_at, updated_at, ended_at
FROM align_runs;

DROP TABLE align_runs;
ALTER TABLE align_runs_v2 RENAME TO align_runs;

CREATE UNIQUE INDEX ux_align_runs_active
    ON align_runs(slug) WHERE status IN ('queued', 'pending', 'running', 'failed');

CREATE INDEX ix_align_runs_status ON align_runs(status);
