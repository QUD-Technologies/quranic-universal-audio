"""Wire shapes for the native align pipeline (``/api/admin/reciter/<slug>/align*``).

``AlignRunStatus`` is what the Requests tab renders: the durable ``align_runs``
row plus the live per-stage detail the runner keeps in memory (chapter counts,
current chapter, beam probe progress). ``AdminRequestRow.align`` carries the
same shape for the open queue.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AlignStage = Literal["acquire", "align", "sidecars", "assemble", "done"]
#: ``queued`` = a batch CPU run waiting for the CPU lane (``align_pipeline/queue.py``).
AlignRunState = Literal["queued", "pending", "running", "failed", "succeeded", "canceled"]
AlignModelName = Literal["Base", "Large"]
#: Lane the aligner Space runs the batch on. ``GPU`` leases ZeroGPU per request
#: and falls back to ``CPU`` when the quota is exhausted; ``CPU`` starts on the
#: Space's CPU worker pool and never touches the quota.
AlignDevice = Literal["GPU", "CPU"]


class AlignStartRequest(BaseModel):
    """Body of ``POST /api/admin/reciter/<slug>/align``."""

    model_config = ConfigDict(extra="forbid")

    model_name: AlignModelName = "Large"
    device: AlignDevice = "GPU"


#: Hard ceiling on slugs in one batch request. The cap in effect is the owner's
#: ``cpu_batch_max`` align limit (``services/admin/align_pipeline/limits.py``).
ALIGN_BATCH_MAX = 50


class AlignBatchRequest(BaseModel):
    """Body of ``POST /api/admin/align/batch`` — queue up to the ``cpu_batch_max``
    align limit of slugs on the CPU lane; they run one at a time, oldest first."""

    model_config = ConfigDict(extra="forbid")

    slugs: list[str] = Field(min_length=1, max_length=ALIGN_BATCH_MAX)
    model_name: AlignModelName = "Large"


class AlignBatchRefusal(BaseModel):
    """A slug the batch could not queue, with the reason ``start`` would give."""

    model_config = ConfigDict(extra="forbid")

    slug: str
    error: str


class AlignRunStatus(BaseModel):
    """One align run as the admin surfaces read it."""

    model_config = ConfigDict(extra="forbid")

    run_id: str
    slug: str
    stage: AlignStage
    status: AlignRunState
    attempt: int = 1
    requested_by: str | None = None
    model_name: str | None = None
    #: Lane the run was STARTED on. The live lane (after a GPU→CPU fallback)
    #: rides in ``detail["device"]``.
    device: str | None = None

    chapters_total: int = 0
    chapters_done: int = 0
    #: ``"<chapter>: <error>"`` for chapters the current stage gave up on.
    chapter_failures: list[str] = Field(default_factory=list)
    #: Free-form live detail from the running stage (current chapter, beam, …).
    detail: dict = Field(default_factory=dict)

    acquire_job_id: str | None = None
    acquire_job_url: str | None = None
    last_error: str | None = None

    started_at: str
    updated_at: str
    ended_at: str | None = None


class AlignSlugStatus(AlignRunStatus):
    """``GET /api/admin/reciter/<slug>/align/status`` when the slug has a run."""

    #: The slug's pending request is flagged (a submitter comment, or an intake
    #: submission): starting a run needs ``intake.align_flagged``.
    align_flagged: bool = False


class AlignNoRunStatus(BaseModel):
    """``GET /api/admin/reciter/<slug>/align/status`` when the slug has no run."""

    model_config = ConfigDict(extra="forbid")

    run: None = None
    #: Same meaning as ``AlignSlugStatus.align_flagged``.
    align_flagged: bool = False


class AlignBatchResponse(BaseModel):
    """Result of a batch queue: the runs now queued (or already promoted) + refusals."""

    model_config = ConfigDict(extra="forbid")

    queued: list[AlignRunStatus] = Field(default_factory=list)
    refused: list[AlignBatchRefusal] = Field(default_factory=list)


class AlignQuota(BaseModel):
    """The shared align budget as the Requests tab renders it.

    Maintainers share one budget: ``gpu_limit`` GPU starts per 24 h window (the
    window opens at its first start and every slot frees together when it ends)
    and ``cpu_limit`` concurrent CPU runs; ``cpu_queued`` batch runs wait behind it. Runs started by a holder of
    ``intake.align_unlimited`` (the owner) never count; ``exempt`` tells the
    caller they bypass both limits.
    """

    model_config = ConfigDict(extra="forbid")

    gpu_used: int = 0
    gpu_limit: int = 0
    #: When the open GPU window ends and every slot frees.
    gpu_resets_at: str | None = None
    cpu_running: int = 0
    cpu_limit: int = 0
    cpu_queued: int = 0
    #: Most slugs one CPU batch may queue for this caller.
    cpu_batch_max: int = 0
    exempt: bool = False
