"""Which requests only an ``intake.align_flagged`` holder may align.

A request is **flagged** when it is an intake submission (a new combination /
new reciter from a playlist or custom links — any ``kind`` other than
``existing_combo_edit``) or when its submitter left a non-blank comment. The
align routes refuse a flagged request to callers without the capability, and
the Requests tab / reciter modal render its Align button disabled for them.
"""

from __future__ import annotations

from typing import Any

from services.auth import capabilities
from services.db import repo_requests

CAPABILITY = "intake.align_flagged"
#: Refusal message for a caller without ``CAPABILITY`` (the FE disables the button first).
REFUSAL = "aligning this request needs the align-flagged-requests permission"

_EXISTING_COMBO = "existing_combo_edit"


def is_flagged(kind: str | None, comments: str | None) -> bool:
    """True for an intake submission or a request carrying a submitter comment."""
    return kind != _EXISTING_COMBO or bool((comments or "").strip())


def slug_has_flagged_pending(slug: str) -> bool:
    """True when ``slug``'s pending request (if any) is flagged."""
    row = repo_requests.get_pending_row(slug)
    return row is not None and is_flagged(row["kind"], row["comments"])


def may_align_slug(user_or_actor: Any, slug: str) -> bool:
    """Whether the caller may START an align of ``slug`` (retry / cancel aren't gated)."""
    return capabilities.can(user_or_actor, CAPABILITY) or not slug_has_flagged_pending(slug)
