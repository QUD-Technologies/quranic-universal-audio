"""``/api/admin/reciter/<slug>/align*`` — capability gating + envelope mapping."""

from __future__ import annotations

import json

import pytest

from qua_shared.schemas import AlignRunStatus
from services.admin.align_pipeline import limits as align_limits

_HEADERS = {"Origin": "http://localhost", "Content-Type": "application/json"}


def _status(**over):
    base = {
        "run_id": "r1",
        "slug": "rec_x",
        "stage": "acquire",
        "status": "pending",
        "started_at": "2026-09-12T00:00:00Z",
        "updated_at": "2026-09-12T00:00:00Z",
    }
    return AlignRunStatus(**{**base, **over})


@pytest.fixture
def stub_runs(monkeypatch):
    from services.admin.align_pipeline import runs

    calls: list[tuple] = []

    def _start(slug, actor, *, model_name, device, exempt):
        calls.append(("start", slug, actor.hf_user_id, model_name, device, exempt))
        return _status(slug=slug)

    monkeypatch.setattr(runs, "start", _start)
    monkeypatch.setattr(runs, "status_for_slug", lambda slug: _status(slug=slug, status="running"))
    monkeypatch.setattr(runs, "retry", lambda slug, actor: _status(slug=slug, attempt=2))
    monkeypatch.setattr(runs, "cancel", lambda slug, actor: _status(slug=slug, status="canceled"))
    return calls


def test_anonymous_is_401(flask_client, stub_runs):
    res = flask_client.post("/api/admin/reciter/rec_x/align", headers=_HEADERS, data="{}")
    assert res.status_code == 401


def test_contributor_is_403(signed_in_client, stub_runs):
    client, _ = signed_in_client(role="contributor")
    res = client.post("/api/admin/reciter/rec_x/align", headers=_HEADERS, data="{}")
    assert res.status_code == 403
    assert client.get("/api/admin/reciter/rec_x/align/status").status_code == 403


def test_maintainer_can_start_and_read_status(signed_in_client, stub_runs):
    client, user = signed_in_client(role="maintainer")
    res = client.post(
        "/api/admin/reciter/rec_x/align",
        headers=_HEADERS,
        data=json.dumps({"model_name": "Base", "device": "CPU"}),
    )
    assert res.status_code == 202, res.get_json()
    assert res.get_json()["stage"] == "acquire"
    # A maintainer is inside the shared align budget by default.
    assert stub_runs == [("start", "rec_x", user["hf_user_id"], "Base", "CPU", False)]

    res = client.get("/api/admin/reciter/rec_x/align/status")
    assert res.status_code == 200 and res.get_json()["status"] == "running"
    assert (
        client.post("/api/admin/reciter/rec_x/align/retry", headers=_HEADERS).get_json()["attempt"]
        == 2
    )
    assert (
        client.post("/api/admin/reciter/rec_x/align/cancel", headers=_HEADERS).get_json()["status"]
        == "canceled"
    )


def test_bad_body_and_service_refusal_map_to_errors(signed_in_client, stub_runs, monkeypatch):
    from services.admin.align_pipeline import runs

    client, _ = signed_in_client(role="owner")
    res = client.post(
        "/api/admin/reciter/rec_x/align", headers=_HEADERS, data=json.dumps({"model_name": "Huge"})
    )
    assert res.status_code == 400
    res = client.post(
        "/api/admin/reciter/rec_x/align", headers=_HEADERS, data=json.dumps({"device": "TPU"})
    )
    assert res.status_code == 400

    def _refuse(slug, actor, **_kw):
        raise runs.AlignRunError("busy", 409)

    monkeypatch.setattr(runs, "start", _refuse)
    res = client.post("/api/admin/reciter/rec_x/align", headers=_HEADERS, data="{}")
    assert res.status_code == 409 and res.get_json() == {"error": "busy"}


def test_owner_bearer_token_drives_a_run(flask_client, stub_runs, monkeypatch):
    from qua_shared.schemas import Actor, Role
    from services.auth import token_auth

    owner = Actor(hf_user_id="u-owner", login_at_time="owner", role=Role.OWNER)
    monkeypatch.setattr(token_auth, "resolve_owner_from_token", lambda token: owner)
    res = flask_client.post(
        "/api/admin/reciter/rec_x/align",
        headers={"Authorization": "Bearer hf_x", "Content-Type": "application/json"},
        data="{}",
    )
    assert res.status_code == 202 and stub_runs[-1][2] == "u-owner"
    assert stub_runs[-1][5] is True  # an owner bearer bypasses the shared budget


def test_owner_session_is_exempt(signed_in_client, stub_runs):
    client, _ = signed_in_client(role="owner")
    res = client.post("/api/admin/reciter/rec_x/align", headers=_HEADERS, data="{}")
    assert res.status_code == 202 and stub_runs[-1][5] is True


def test_limit_refusal_maps_to_429(signed_in_client, stub_runs, monkeypatch):
    from services.admin.align_pipeline import runs

    def _refuse(slug, actor, **_kw):
        raise runs.AlignRunError("GPU limit reached", 429)

    monkeypatch.setattr(runs, "start", _refuse)
    client, _ = signed_in_client(role="maintainer")
    res = client.post("/api/admin/reciter/rec_x/align", headers=_HEADERS, data="{}")
    assert res.status_code == 429 and res.get_json() == {"error": "GPU limit reached"}


def test_cookie_post_without_origin_is_rejected(signed_in_client, stub_runs):
    client, _ = signed_in_client(role="owner")
    res = client.post("/api/admin/reciter/rec_x/align", data="{}", content_type="application/json")
    assert res.status_code == 403


def test_batch_queues_up_to_the_owner_set_cap(signed_in_client, monkeypatch):
    from qua_shared.schemas import AlignBatchRefusal, AlignBatchResponse
    from services.admin.align_pipeline import runs

    calls: list[tuple] = []

    def _queue(slugs, actor, *, model_name, exempt, allow_flagged):
        calls.append((slugs, model_name, exempt, allow_flagged))
        return AlignBatchResponse(
            queued=[_status(slug=slugs[0], status="queued", device="CPU")],
            refused=[AlignBatchRefusal(slug=s, error="409") for s in slugs[1:]],
        )

    monkeypatch.setattr(runs, "queue_batch", _queue)
    client, _ = signed_in_client(role="maintainer")
    res = client.post(
        "/api/admin/align/batch", headers=_HEADERS, data=json.dumps({"slugs": ["a", "b"]})
    )
    assert res.status_code == 202, res.get_json()
    body = res.get_json()
    assert body["queued"][0]["status"] == "queued" and body["refused"][0]["slug"] == "b"
    assert calls == [(["a", "b"], "Large", False, False)]

    over_default = json.dumps({"slugs": [f"s{i}" for i in range(11)]})
    assert client.post("/api/admin/align/batch", headers=_HEADERS, data=over_default).status_code == 429
    monkeypatch.setattr(
        align_limits.repo_permissions, "get_align_limits", lambda: {"cpu_batch_max": 12}
    )
    assert client.post("/api/admin/align/batch", headers=_HEADERS, data=over_default).status_code == 202
    assert client.post("/api/admin/align/batch", headers=_HEADERS, data="{}").status_code == 400


def _pending(slug, *, comments=None, kind="existing_combo_edit"):
    from qua_shared.schemas import Actor, Role
    from services.db import connection, repo_requests

    from ..db._helpers import seed_delivery

    seed_delivery(slug)
    with connection.transaction():
        repo_requests.submit(
            slug=slug,
            requester=Actor(hf_user_id="u-req", login_at_time="req", role=Role.CONTRIBUTOR),
            comments=comments,
            kind=kind,
        )


def test_flagged_request_needs_align_flagged(signed_in_client, stub_runs, monkeypatch):
    """A comment (or an intake submission) makes a request owner-only to align;
    a blank comment does not."""
    from services.admin.align_pipeline import runs
    from services.admin.intake_plan import mint as intake_mint
    from services.db import connection, repo_access, repo_permissions

    _pending("rec_flag", comments="please use the 2nd channel")
    _pending("rec_plain", comments="   ")
    client, _ = signed_in_client(role="maintainer")

    res = client.post("/api/admin/reciter/rec_flag/align", headers=_HEADERS, data="{}")
    assert res.status_code == 403 and "error" in res.get_json()
    flags = client.get("/api/admin/reciter/rec_flag/align/status").get_json()
    assert flags["align_flagged"] is True
    res = client.post("/api/admin/reciter/rec_plain/align", headers=_HEADERS, data="{}")
    assert res.status_code == 202
    assert [c[1] for c in stub_runs] == ["rec_plain"]

    # Batch: the flagged slug is refused, the rest still queue.
    seen: list[str] = []
    monkeypatch.setattr(runs, "_prepare", lambda slug, **_kw: seen.append(slug) or (1, "hafs", []))
    monkeypatch.setattr(runs, "_status_required", lambda slug: _status(slug=slug, status="queued"))
    monkeypatch.setattr("services.admin.align_pipeline.queue.promote_next", lambda: None)
    res = client.post(
        "/api/admin/align/batch",
        headers=_HEADERS,
        data=json.dumps({"slugs": ["rec_flag", "rec_plain"]}),
    )
    body = res.get_json()
    assert res.status_code == 202, body
    assert [r["slug"] for r in body["refused"]] == ["rec_flag"] and seen == ["rec_plain"]

    # Intake align: even with intake.ingest granted, a maintainer is refused.
    with connection.transaction():
        repo_access.ensure_user("dev-owner", login="dev-owner")
        repo_permissions.set_override(
            capability_id="intake.ingest", tier="maintainer", allowed=True, set_by="dev-owner"
        )
    monkeypatch.setattr(intake_mint, "mint_and_align", lambda *_a, **_kw: pytest.fail("minted"))
    res = client.post("/api/admin/intake/rq_1/align", headers=_HEADERS, data="{}")
    assert res.status_code == 403

    # The owner aligns the flagged slug.
    owner, _ = signed_in_client(role="owner", hf_user_id="u-own", login="own")
    res = owner.post("/api/admin/reciter/rec_flag/align", headers=_HEADERS, data="{}")
    assert res.status_code == 202
