/**
 * Admin dashboard → Requests-tab API client.
 *
 * Backed by ``/api/admin/requests`` (maintainer+) — see
 * ``inspector/routes/claims/requests.py``. Reject actions (owner-only) live in
 * ``lib/api/requests.ts`` (keyed by slug). "New request" awareness is surfaced
 * via the My Notifications rail, so there is no unviewed-count / view-mark here.
 */

import type {
    AdminRequestsResponse,
    AlignBatchResponse,
    AlignNoRunStatus,
    AlignRunStatus,
    AlignSlugStatus,
    IntakeAlignResponse,
    IntakePlanUpdate,
    IntakePlanView,
    ProbeResponse,
} from '../types/generated/schemas';

export type RequestStatus = 'open' | 'accepted' | 'returned' | 'discarded';

const _JSON = { 'Content-Type': 'application/json' };

export async function fetchRequests(
    status: RequestStatus,
    signal?: AbortSignal,
): Promise<AdminRequestsResponse> {
    const res = await fetch(`/api/admin/requests?status=${status}`, { signal });
    if (!res.ok) throw new Error(`fetchRequests: HTTP ${res.status}`);
    return (await res.json()) as AdminRequestsResponse;
}

// ---- Intake (slugless new-combo / new-reciter) owner actions ----------------
//
// No accept action: a submission is planned + aligned right here (minting it
// IS the acceptance — see "Online intake plan" below). Owners can still probe /
// return / discard a pending submission.

async function _post(
    url: string,
    body?: unknown,
    method: 'POST' | 'PUT' = 'POST',
): Promise<Record<string, unknown>> {
    const res = await fetch(url, {
        method,
        headers: _JSON,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
        throw new Error((json.error as string) ?? `HTTP ${res.status}`);
    }
    return json;
}

/** Reachability-probe an intake request's audio source (owner-only). */
export async function probeRequest(id: string): Promise<ProbeResponse> {
    const json = await _post(`/api/admin/requests/${id}/probe`);
    return json as unknown as ProbeResponse;
}

/** Send an intake request back to the contributor (≥10-char reason). */
export async function returnRequest(id: string, reason: string): Promise<void> {
    await _post(`/api/admin/requests/${id}/return`, { reason });
}

/** Discard an intake request (≥10-char reason). */
export async function discardRequest(id: string, reason: string): Promise<void> {
    await _post(`/api/admin/requests/${id}/discard`, { reason });
}

// ---- Native align pipeline (slug rows awaiting alignment) -------------------
//
// One click runs acquire → align → sidecars → assemble on the existing Spaces;
// the row's ``align`` overlay (and this status call) carry the live progress.

export type AlignModelName = 'Base' | 'Large';
/** Lane the aligner Space runs the batch on. GPU falls back to CPU on quota exhaustion. */
export type AlignDevice = 'GPU' | 'CPU';

/** Start the native align pipeline for a catalogued slug. */
export async function startAlign(
    slug: string,
    modelName: AlignModelName = 'Large',
    device: AlignDevice = 'GPU',
): Promise<AlignRunStatus> {
    const json = await _post(`/api/admin/reciter/${encodeURIComponent(slug)}/align`, {
        model_name: modelName,
        device,
    });
    return json as unknown as AlignRunStatus;
}

/** Most slugs one batch may queue (mirrors ``ALIGN_BATCH_MAX``). */
export const ALIGN_BATCH_MAX = 10;

/**
 * Queue up to ``ALIGN_BATCH_MAX`` slugs on the CPU lane. They run one at a
 * time; the next starts when the previous ends. Slugs the server would not
 * start come back in ``refused`` with the reason.
 */
export async function batchAlign(slugs: string[]): Promise<AlignBatchResponse> {
    const json = await _post('/api/admin/align/batch', { slugs });
    return json as unknown as AlignBatchResponse;
}

/** A slug's latest align run (active first; ``null`` when it never ran) and
 *  whether its pending request is flagged — starting a run then needs
 *  ``intake.align_flagged``. */
export interface AlignSlugState {
    run: AlignRunStatus | null;
    alignFlagged: boolean;
}

export async function fetchAlignStatus(
    slug: string,
    signal?: AbortSignal,
): Promise<AlignSlugState> {
    const res = await fetch(`/api/admin/reciter/${encodeURIComponent(slug)}/align/status`, {
        signal,
    });
    if (!res.ok) throw new Error(`fetchAlignStatus: HTTP ${res.status}`);
    const json = (await res.json()) as AlignSlugStatus | AlignNoRunStatus;
    const alignFlagged = !!json.align_flagged;
    if (!('run_id' in json)) return { run: null, alignFlagged };
    const { align_flagged: _flag, ...run } = json;
    return { run, alignFlagged };
}

/** Resume a failed run from the stage it failed at. */
export async function retryAlign(slug: string): Promise<AlignRunStatus> {
    const json = await _post(`/api/admin/reciter/${encodeURIComponent(slug)}/align/retry`);
    return json as unknown as AlignRunStatus;
}

/** Stop a running (or abandon a failed) run. */
export async function cancelAlign(slug: string): Promise<AlignRunStatus> {
    const json = await _post(`/api/admin/reciter/${encodeURIComponent(slug)}/align/cancel`);
    return json as unknown as AlignRunStatus;
}

// ---- Online intake plan (slugless rows) --------------------------------------
//
// Enumerate the submission's playlist / Drive folder / links, review which file
// holds which chapter + the catalog identity, then mint + align in one click.

/** The stored plan with its live check, or ``null`` before one is built. */
export async function fetchIntakePlan(
    id: string,
    signal?: AbortSignal,
): Promise<IntakePlanView | null> {
    const res = await fetch(`/api/admin/intake/${encodeURIComponent(id)}/plan`, { signal });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error((json.error as string) ?? `HTTP ${res.status}`);
    return 'status' in json ? (json as unknown as IntakePlanView) : null;
}

/** (Re)enumerate the source; the plan comes back ``enumerating`` — poll it. */
export async function buildIntakePlan(id: string): Promise<IntakePlanView> {
    const json = await _post(`/api/admin/intake/${encodeURIComponent(id)}/plan`);
    return json as unknown as IntakePlanView;
}

/** Save the owner's chapter + identity review. */
export async function saveIntakePlan(id: string, body: IntakePlanUpdate): Promise<IntakePlanView> {
    const json = await _post(`/api/admin/intake/${encodeURIComponent(id)}/plan`, body, 'PUT');
    return json as unknown as IntakePlanView;
}

/** Mint the reviewed plan into the catalog and start its align run. */
export async function alignIntake(id: string, device: AlignDevice): Promise<IntakeAlignResponse> {
    const json = await _post(`/api/admin/intake/${encodeURIComponent(id)}/align`, { device });
    return json as unknown as IntakeAlignResponse;
}
