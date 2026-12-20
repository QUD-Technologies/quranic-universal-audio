# Validation

Registry-backed segment validation. Single source of truth for category metadata: `inspector/services/validation/registry.py`, hand-mirrored to `inspector/frontend/src/tabs/segments/domain/registry.ts`. Parity asserted by `inspector/frontend/src/__tests__/registry/parity.test.ts`.

Two orderings exist and are distinct:
- `accordion_order` (registry field) — UI render order in `ValidationPanel.svelte`.
- dict insertion order in `_REGISTRY` — drives `PER_SEGMENT_CATEGORIES` / `_flags_to_categories` / `category_counts` emission. **These two orders are NOT the same** (e.g. `missed_waqf` sits at insertion position 13 but carries `accordion_order` 7, and `repetitions` sits at 7 but carries 9). When adding a category, set BOTH and keep registry.py ↔ registry.ts byte-aligned.

## Categories

Accordion order (registry `accordion_order`). `card_type` = FE card subcomponent dispatch.

| order | kind | severity | scope | detection | where | card_type | key module | visibility |
|---|---|---|---|---|---|---|---|---|
| 1 | `failed` | error | per_segment | empty `matched_ref` | server+client | generic | `classifier.py` / `detail.py` |
| 2 | `missing_verses` | error | per_verse | verse in `word_counts` not covered by any seg key | server | missingVerses | `_structural.py::_check_structural_errors` |
| 3 | `missing_words` | error | per_verse | word-index gap in verse coverage map | server | missingWords | `_missing.py::_build_missing_words` |
| 4 | `structural_errors` | error | per_chapter | `t_from>=t_to`, `w_from<1`, `w_to<w_from`, time overlap | server | error | `_structural.py` |
| 5 | `low_confidence` | warning | per_segment | `confidence < LOW_CONFIDENCE_THRESHOLD` (count; default 0.85, per-edition `INSPECTOR_LOW_CONF_<RIWAYAH>` override; shipped to the FE slider as `low_conf_default_threshold` = 85); `< LOW_CONFIDENCE_DETAIL_THRESHOLD` (detail list, synthetic `low_confidence_detail`) | server | generic | `classifier.py::classify_flags` |
| 6 | `low_confidence_v2` | warning | per_segment | `segment_uid ∈ probe_failed_uids` (the neural timing checks' sidecar, `low_confidence_v2.json` `failures`, worst first; `load_probe_v2`) | server | generic | `classifier.py` + `_build_detail_lists` |
| 7 | `missed_waqf` (shown as **Low Confidence Waqf**) | info | per_segment | `segment_uid ∈ missed_waqf_v2.json::by_uid` (the align pipeline's lattice pauses — [align-pipeline.md](align-pipeline.md#low-confidence-waqf-missed_waqf_v2json)), else `missed_waqf_v1.json` (the lab's phoneme + silence detector); `load_missed_waqf`; ignored or split-from-card items stay listed as `resolved: true` (excluded from counts) | server | generic | `classifier.py` + `_build_detail_lists` |
| 8 | `audio_bleeding` | warning | per_segment | by-ayah only: `not seg_belongs_to_entry(matched_ref, entry_ref)` | server | generic | `classifier.py` |
| `review_signals.py` | Reciter-picker counts per delivery for `GET /api/seg/review-signals`: open Low Confidence (confidence under the riwayah threshold, `is_ignored_for`) and Low Confidence v2 (sidecar `failures`, `is_suppressed_for` incl. resolved-by-edit), plus `flagged` (segments carrying an open flag, `segments/flags.py::count_flagged` over the entries; flags aren't in the validate payload, so `record()` counts them from the just-loaded `load_detailed` cache). Stored in one bucket file, `catalog/review_signals.json` (`qua_shared/schemas/bucket/review_signals.py::ReviewSignalsDoc`, only deliveries with open items). The Space never scans reciters for it: `current()` reads the file on first use and again at most every `REFRESH_S` (600 s); the validate route calls `record()` after a fresh validate and rewrites the file only when that reciter's counts changed (read-modify-write under a lock, so an offline update is kept). Filled offline by `scripts/backfills/review_signals.py --bucket prod [--slugs …] --execute` (`compute(offline=True)`: riwayah from `detailed.json` `_meta`, a transient scan of `detailed.json` + sidecar + the edit history's resolved-by-edit index that never enters the segment LRUs). Re-run it for the reciters whose sidecar was replaced out of band. Held to the validator by `tests/services/test_review_signals.py` (all four segment fixtures, online and offline). |
| 9 | `repetitions` | warning | per_segment | `seg.wrap_word_ranges` truthy (`has_repeated_words` alone does NOT classify) | server | generic | `classifier.py` |
| 10 | `cross_verse` | warning | per_segment | `s_ayah != e_ayah`; plus `resolved: true` items for split roots recovered from edit history (`cross_verse_resolved.py`); items carry `verse_joins` (each verse end inside the segment with its stored `join_verdicts` answer) and an item whose joins are all answered is `resolved`; resolved items are excluded from counts | server | generic | `classifier.py` + `detail.py::annotate_cross_verse_joins` | review aid, never gates |
| 11 | `qalqala` | info | per_segment | persisted `qalqala_letter` non-null (fall-through `compute_qalqala_letter`) | server | generic | `classifier.py` + `segments/qalqala.py` | **owner-only** |
| 12 | `muqattaat` | info | per_segment | `(surah,s_ayah,s_word) ∈ edition_tables.muqattaat_words(riwayah)` | server | generic | `classifier.py` |
| 13 | `hidden_pause` | info | per_segment | `segment_uid ∈ hidden_pause_v1.json::by_uid` (offline re-segmentation heard a pause inside the segment; `load_hidden_pause`) | server | generic | `classifier.py` + `_build_detail_lists` |
| 14 | `false_split` | info | per_segment | `segment_uid ∈ false_split_v1.json::by_uid` (offline re-segmentation heard continuous speech across the segment's end; `load_false_split`) | server | generic | `classifier.py` + `_build_detail_lists` |
| 15 | `unmarked_wasl` | info | per_segment | `segment_uid ∈ unmarked_wasl_v1.json::by_uid` (every re-segmentation arm read through the verse-to-verse join to the next segment and the delivery never marked `is_wasl`; `load_unmarked_wasl`) | server | generic | `classifier.py` + `_build_detail_lists` |

**Retired: `basmala_amin` (Basmala + Amin).** Removed end to end: Basmala stripping is reliable, the al-Fatiha 1:1 own-voice verdict belongs to the alignment step, and an Amin-at-1:7 rule belongs to the aligner. Legacy traces stay readable: old edit-history ops and `classified_issues` may still name it, so it stays in the `HISTORY_NEUTRAL_CATEGORIES` sets (`save.py` + the three FE copies); old claims rows may carry the `basmala_amin_intros` checklist key, which `services/admin/reviews.py::_build_submission` drops on read; `ignored_categories` values in bucket data are left as they are; old `pipeline_meta.json` sidecars may carry `deleted_basmala_chapters`, which `PipelineMeta` accepts but never writes. Validation no longer reads `pipeline_meta.json`.

`hidden_pause` / `false_split` / `unmarked_wasl` are **review-only**: their arrays + `*_meta` blocks are emitted only to viewers holding `segments.view_boundary_review` (maintainer default; owner superuser) — the route caches the full payload per reciter and `strip_boundary_review` redacts per request (counts zeroed, keys absent → the FE hides the accordions). None is in `BLOCKING_COUNT_KEYS` or `REQUIRED_GUIDE_KEYS`. `missed_waqf` (Low Confidence Waqf) shares their sidecar plumbing but goes to every viewer and **gates mark-ready**: its count (items with an unlabelled cut) is in `BLOCKING_COUNT_KEYS`. Its guide is recorded in `GUIDE_VIEW_KEYS` but not required. Each item carries the sidecar payload under `boundary` (hidden_pause and missed_waqf: `cursors` / `refs` / `score` / `cuts[]` with per-axis `evidence`; false_split and unmarked_wasl share one shape: `next_uid` / `axes` / `gap_ms` / `score` / `word` / `final_class` / `is_wasl` / `evidence`); `score` = agreeing axes × 1000 + min(gap_ms, 999) and all four accordions default-sort by it descending. Auto Split on a `hidden_pause` row reads the cut from `/api/seg/auto-split` — `services/segments/auto_split.py` merges `missed_waqf_v1` and `hidden_pause_v1` entries that carry `refs` (kinds `missed_waqf` / `hidden_pause`; per uid `auto_split_v1` wins, then `missed_waqf`); entries with `refs: null` fall back to plain Split. **Stale-entry gate** (`services/validation/sidecar_fit.py`): these sidecars are keyed by `segment_uid` and built offline, so an edit that keeps the uid (ref edit, trim) would leave a card cut for a segment that no longer exists. `fitting_entries` drops a `hidden_pause` / `missed_waqf` / Auto Split entry unless its first `refs` piece starts and its last ends where the segment's `matched_ref` does, and every cursor sits inside the segment's audio (`refs: null` entries are judged on cursors alone); validate and `/api/seg/auto-split` both apply it. A `false_split` row resolves with the row's Merge ↓ (auto-suppress on edit, like every per-segment category). An `unmarked_wasl` row opens with the next segment in context (`ACCORDION_CONTEXT` `next_only`) and the WASL/WAQF picker between the two; the fix is `set_is_wasl` on the left segment (or Merge ↓ if it is one utterance) — never a split, so the row is not an Auto Split candidate and `auto_split.py` does not read the sidecar.

**Wasl re-check (`wasl_recheck_v1.json`).** Not a category: an offline list of reviewer-settled verse joins whose WASL / WAQF answer is doubtful (e.g. splits made before WASL tagging, whose left piece reads as WAQF by default). Shape `{"_meta": {created_at, reciter, kind: "wasl_recheck", reason}, "by_uid": {<left piece uid>: {chapter, after_ref, reason}}}`, never written by the Inspector (`load_wasl_recheck`). `services/validation/wasl_recheck.py::open_wasl_recheck_uids` ships the still-open uids as the top-level `wasl_recheck: list[str]`; a uid closes once an effective edit-history op touches it (`set_is_wasl` on it, or a `split_segment` / `merge_segments` naming it in `targets_before` / `targets_after`) in a batch saved after `_meta.created_at`. Visible to every viewer (not redacted by `strip_boundary_review`), no count, never blocks mark-ready. The FE keeps it in `stores/validation.ts::waslRecheck` (reseeded per payload, minus uids an unsaved `set_is_wasl` already answers); `boundary-state.ts` reads those boundaries as **unset** and `WaslBoundary` renders them pending. Answering records a `set_is_wasl` op even when the value equals the stored flag (`setIsWaslOnSegment(…, { force: true })`) so WAQF on a `false` piece still persists and closes the uid; the picker then drops the uid locally. No segment data changes from the list itself.

**Join-verdict convention.** `join_verdicts` contains
`{after_ref, at_ms, verdict: "wasl" | "waqf"}`. Waqf belongs on the left segment
of a boundary, ending at that word and cursor. Wasl belongs inside a segment.
A join that has not been reviewed has no record. Cursor and word coordinates
distinguish repeated occurrences. `is_wasl` keeps its boundary-flag meaning.

**`missed_waqf` card (Low Confidence Waqf).** The card keeps its staged flow and
uses its own `boundary.cursors` / `boundary.refs` for v1 and v2 sidecars. A cut
answers waqf. When a split resolves the item, every asked cursor left uncut
answers wasl. There is no Ignore button (`can_ignore=False`): WAQF / WASL are
the only verdicts, and answering every cut WASL closes the item (it still
persists as ignored).
The word before cursor k is the end of `refs[k]`, for every evidence axis.
Split descendants carry the corresponding records; changing a retained cut to
wasl merges its pieces. Existing staged pickers, context and edit actions
remain in place. Saved records also feed boundary counts and completion.

**Measured silence.** A cut the neural timing head timed carries
`silence_start_ms` / `silence_end_ms` / `timing_source` (`neural`) in the
sidecar, its cursor in the middle of that pause; the Inspector serves the
sidecar as stored. A WAQF answer on such a cut splits and trims both pieces to
that silence (`utils/edit/gap-split.ts`):
the left piece ends where the pause starts, the right starts where it ends. The
split and the two trims chain through the pieces' uids, so history shows one
edit and undo reverts it whole. The WAQF verdict sits at the left piece's end
and a trim moves it with that edge; completion and the card match a cut's
answer by its word (`after_ref`), since the cursor now lies in the gap.

Split distributes answers within each piece's word and audio range. Merge
unions records and drops waqf at the seam. Reference and timing edits discard
only answers that no longer fit. Snapshots carry records through save,
history and undo. The v2 pause-sidecar builder suppresses answered joins on
live segments with matching time/reference geometry.

Existing data can be audited and staged with
`scripts/backfills/backfill_join_verdicts.py`; see [data-migrations.md](data-migrations.md#join-verdict-backfill).


`owner_only` (registry field, default `False`) makes a category **invisible to everyone but an owner** — for a non-owner it may as well not exist. `ValidationPanel.svelte` drops the row from `buildBaseDescriptors` (gated on the `isOwner` store), so there is no accordion, no count badge and no filter entry; `REQUIRED_GUIDE_KEYS` is derived as `ALL_GUIDE_KEYS` minus owner-only categories so the guide never gates a first edit or shows in the guides checklist (the guide stays registered and readable from the owner's accordion `?`, and `GUIDE_VIEW_KEYS` in `inspector/constants.py` still accepts the view POST); and the category must never appear in `BLOCKING_COUNT_KEYS` — `mark-ready-copy.test.ts` asserts that. Currently: `qalqala`. This is a display gate, not authz: the validate response still carries the array (unlike the `view_boundary_review` redaction above, which is capability-gated server-side).

`cross_verse` is shown to everyone as a review aid with nothing to do (its description says so): it lists every cross-verse segment so WASL / WAQF verdicts can be checked; verse ends are settled by the aligner and the boundary-head verdicts, stops inside a segment are asked in Low Confidence Waqf, and a verse join read without a stop is one segment spanning both verses. The Unset · Wasl · Waqf chips read a single segment's `verse_joins`, split roots' pieces through `split_group_index`. It never gates mark-ready and its guide is never required (`test_registry_policy.py`, `guides/__tests__/registry.test.ts`).

Detection runs server-side in the validate pass. The client classifies snapshots/issue records for display only (`utils/validation/classified-issues.ts`), it does not own primary detection. Parent-repo `validators/validate_segments.py` (pipeline, gitignored) references the same `kind` set — accordion + post-pipeline validator must stay aligned.

Suppression: `is_suppressed_for(seg, cat)` = `is_ignored_for` (reads `seg.ignored_categories`, legacy `"_all"` marker, legacy `ignored=True` bool) OR `is_resolved_by_edit` (transient `seg._resolved_by_edit`, injected by the validate route from `build_resolved_by_edit_index`, stripped before return). `failed` is gated only on `is_ignored_for` (resolved-by-edit does not suppress errors).

## Server engine — `inspector/services/validation/`

| File | Role |
|---|---|
| `__init__.py` | Orchestrator `validate_reciter_segments(reciter, include_boundary_review=True)` + `strip_boundary_review`. `ThreadPoolExecutor(9)` fan-out of the 9 independent reads (`load_detailed` / `_load_resolved_idx_cached` / `load_probe_v2` / `load_hidden_pause` / `load_missed_waqf` / `load_false_split` / `load_unmarked_wasl` / `load_seg_verses` / `open_wasl_recheck_uids`). Builds `category_counts` + per-category arrays + `split_group_index` + `wasl_recheck` + `checklist_keys` (the mark-ready boxes that apply, `checklist_scope.py`). Re-exports registry symbols + classifier API. |
| `wasl_recheck.py` | `open_wasl_recheck_uids(reciter)` — `wasl_recheck_v1.json` uids not yet answered by an edit-history op saved after `_meta.created_at` (see **Wasl re-check** above). |
| `registry.py` | `_REGISTRY` dict of frozen `IssueDefinition` rows. Derived tuples: `ALL/PER_SEGMENT/PER_VERSE/PER_CHAPTER/CAN_IGNORE/AUTO_SUPPRESS/PERSISTS_IGNORE/OWNER_ONLY/RETIRED_CATEGORIES`. `filter_persistent_ignores`, `registry_as_dict`. |
| `classifier.py` | Per-segment classification — single source of truth. `classify_flags`/`classify_segment`/`classify_segment_full`/`classify_entry`. `is_ignored_for`/`is_resolved_by_edit`/`is_suppressed_for`. qalqala persisted-field short-circuit (local import of `compute_qalqala_letter`). |
| `snapshot_classifier.py` | `classify_snapshot(snap)` — routes a loose SegSnapshot dict (history op-log shape) through `classify_segment`; no logic reimplemented. Used by save-flow history enrichment. |
| `detail.py` | `_build_detail_lists` — single entry walk producing every per-category detail array + `verse_segments` coverage map + `sequence_gaps`. `_compute_surah_offsets` / `_word_ord` (prefix-sum, O(1) ordinals). Each item carries `classified_issues`. Also identity helpers `resolve_segment_by_uid` / `resolve_segment_for_issue` / `filter_stale_issues`. |
| `_missing.py` | `_build_missing_words` — verse coverage gaps → issue dicts with `auto_fix`/`auto_fix_up`/`auto_fix_down` targeting; merges `sequence_gaps`. `seg_indices` names only the **matched** segments bracketing each gap (the coverage map has no entry for an unmatched segment), so `MissingWordsCard.svelte` splices the no-match segments sitting between consecutive bases back into the rendered run — see below. Each coverage entry carries the chapter whose audio holds the segment (`detail.py`): a chapter file that runs into the next surah's opening carries a segment of it (ch90's tail matched `91:1:1`), so the issue's `chapter` is the chapter its gap segments sit in — the verse's surah when one of them is there — and `seg_indices` count in that chapter. Auto-fix is offered only when every covering segment is in the verse's own chapter (stretching a spilled one would claim the wrong audio). `sequence_gaps` likewise report the entry's chapter. |
| `_structural.py` | `_check_structural_errors` — reads `segments.json` (verse-aggregated) via `load_seg_verses`. Returns `(errors, missing_verses, stats)`. |

qalqala helper canonical path: `inspector/services/segments/qalqala.py::compute_qalqala_letter`. `services.qalqala` is an alias resolving to the same module (used by `classifier.py` fall-through and the retired perf report).

### Routes — `inspector/routes/segments/validation.py` (`/api/seg`, bp `seg_val`)

| route | handler | notes |
|---|---|---|
| `GET /api/seg/validate/<reciter>` | `seg_validate` | full-reciter validate. Cached via `cache.get/set_seg_validate_cache`; invalidated on save (`invalidate_seg_caches`). `orjson_cached_response`. **No per-chapter param** (dropped — accordions are global). The cached payload is complete; `hidden_pause` / `false_split` / `unmarked_wasl` are redacted per viewer without `segments.view_boundary_review`; `wasl_recheck` is not. |
| `GET /api/seg/stats/<reciter>` | `seg_stats` | `compute_stats`; cached `cache.get/set_seg_stats_cache`. |
| `GET /api/seg/edit-history/<reciter>` | `seg_edit_history` | `load_edit_history`. |

There is no separate `trigger-validation` route; `/validate` is the single classify entry point and the cache is the dedupe layer.

## Client — `inspector/frontend/src/tabs/segments/`

`utils/validation/`:

| File | Role |
|---|---|
| `classified-issues.ts` | Build/normalize per-segment issue records consumed by the UI from the response. |
| `card-lead-seg.ts` | Lead-segment selection for a card. |
| `conf-class.ts` | `getConfClass()` — CSS class from confidence score. Green (`conf-high`) from `CONF_HIGH_THRESHOLD` = 0.85 (`utils/constants.ts`), kept equal to the Low Confidence default so a listed segment is never green; yellow from 0.60. |
| `missing-verse-context.ts` | Surrounding-segment lookup for a missing-verse card. |
| `refresh.ts` | Fetch `/api/seg/validate` → `setValidation`. |
| `resolve-issue.ts` | Mark issue resolved (ignore / fix / split-resolved). |
| `split-group.ts` | Group split-resolved issues into chains (consumes `split_group_index`). |
| `stale.ts` | Stale-state predicates — when classification needs re-run. |

`domain/registry.ts` — TS twin of `registry.py` (camelCase fields). Exports same derived category tuples + `filterPersistentIgnores` + `isCategoryHidden` + `ERROR_CAT_LABELS`.

Store: `stores/validation.ts` — `segValidation` writable (`SegValidateResponse | null`), `splitGroupIndex` derived, `accordionViewActive` derived from `valUiOpenCategory`, `setValidation`/`clearValidation`.

Components: `components/validation/{ValidationPanel,ErrorCard,GenericIssueCard,MissingVersesCard,MissingWordsCard,WaslBoundary,AccordionGuideModal}.svelte`. `ValidationPanel` filters stale items by live uid (`filterStaleIssues`) before render and owns accordion order.

**`missing_words` render range.** The card renders a plan built from `item.seg_indices`: each base index expanded to its full split-group, **plus** every segment between consecutive bases whose `matched_ref` is empty. Those no-match rows are what the server cannot name — `_build_missing_words` derives `seg_indices` from the verse coverage map, which only holds matched segments — and they are usually the cause of the gap, so the card shows the whole contiguous run (pair + N no-match rows) rather than the bracketing pair alone. Matched in-between segments (a different verse interleaved into the span) stay excluded; they carry their own cards. The filler walk runs inside the memo-key phase so filler uids fingerprint into the cache key.

## Registry-pair invariant

`registry.py` ↔ `registry.ts` ↔ parent `validators/validate_segments.py` must align. Adding/reordering a category:

1. Add row to `_REGISTRY` in `inspector/services/validation/registry.py` (set `accordion_order` AND mind dict insertion position).
2. Mirror row in `inspector/frontend/src/tabs/segments/domain/registry.ts` (camelCase). `parity.test.ts` fails otherwise.
3. Add detection hook: per-segment → `classify_flags` in `classifier.py`; cross-segment scan → `detail.py` / `_missing.py` / `_structural.py`.
4. Wire the count into `category_counts` + a response array key in `__init__.py::validate_reciter_segments`.
5. Add accordion position in `ValidationPanel.svelte` and a card subcomponent if `card_type` is new.
6. Update parent `validators/validate_segments.py` if it should also fire post-pipeline.

`IssueDefinition` flags govern persistence/suppression: `can_ignore` (Ignore button), `auto_suppress` (edit writes cat into `ignored_categories` for per-segment scope), `persists_ignore` (survives save serialization — `filter_persistent_ignores` strips the rest before write), `owner_only` (hidden from non-owners entirely — see Categories above).

## Persisted classifier fields

One field stamped on every `detailed.json` segment, read at validate time to collapse per-validate CPU to a dict lookup.

| field | type | source-of-truth helper | rule |
|---|---|---|---|
| `qalqala_letter` | `str \| None` | `services/segments/qalqala.py::compute_qalqala_letter` | last Arabic letter of `dk_text_for_ref(matched_ref)` if ∈ `QALQALA_LETTERS` (ق ط ب ج د), else `None` |

Stamped by (all call the same source-of-truth helper → byte-equivalent across writers):
- **Save flow** and **undo** — `services/segments/stamping.py::stamp_segment(seg, riwayah)` on every mutated seg.
- **Pipeline-run promoter** — `stamping.stamp_entries`.
- **Backfill** — `scripts/backfills/backfill_qalqala_letter.py`.

Read path (`classifier.py`): `classify_flags` reads `seg["qalqala_letter"]` when the key is present; segs without it fall through to `compute_qalqala_letter(seg)` (local import to avoid a load cycle). Same helper → identical value.

Text source: `compute_qalqala_letter` derives seg text from `dk_text_for_ref(matched_ref)` (Migration #5 dropped per-seg `matched_text`).

Published segments may still carry `is_boundary_adj`; `DetailedSegment` discards it on read, so the next write sheds it. A `"boundary_adj"` entry in `ignored_categories` names no category and suppresses nothing.

**Phonemizer is out of the validate runtime.** No `canonical_phonemes.pkl` loads during validate.

## Snapshot lifecycle

Save flow (`services/segments/save.py`) routes history op-log snapshots through `classify_snapshot` (→ `classify_segment`), stamping `classified_issues` on each `targets_before` / `targets_after` and `snapshots.{before,after}` dict (via `_history_visible_categories`, with `probe_failed_uids` so v2 flags appear in the delta). `snapshot_classifier.py` is distinct from the live pass only in that it derives positional inputs from the bare snapshot and skips heavy detail rendering — no separate classification logic.

The before/after category delta on each op record drives the per-batch resolved-issue stats in the edit-history view and the validation-summary line in the save-preview surface.

`failed` resolution: once a ref is committed the seg's confidence becomes 1.0 and the empty-`matched_ref` condition no longer holds, so the category auto-drops on the next validate.

## Drift gates

Any change to a coordinate table, a persisted-field writer, compute placement, caching, or parallelism must prove it did not move existing output. Three gates do that, in ascending cost:

1. **Derivation identity** — `tests/services/test_edition_tables.py::test_hafs_tables_are_projection_identity` and `test_surah_info_matches_edition_index`. The per-edition coordinate table (`muqattaat_words`) is *derived* by projecting the Hafs baseline in `inspector/constants.py` through `qua_domain`; for Hafs that projection is the identity, so the test asserts the derived table equals the frozen literal exactly. Stronger than a snapshot: it proves the derivation for all 77,433 words, not one sampled reciter.
2. **Fixture classifier parity** — `classify_segment` over the committed segment fixtures must produce identical `classified_issues` with the edition accessor forced unavailable. This is what keeps the persisted-field writers (save / extraction / backfill / classifier fall-through) in agreement, since they all call the same source-of-truth helpers.
3. **Bucket validation** — `scripts/diagnostics/validate_bucket.py` on demand + `/healthz?deep=1` (`services/storage/bucket_audit.py::sample_validation`) round-trips a real bucket sample through `qua_shared/schemas`, catching a writer that emits a shape the readers reject.

Backfill scripts use **parallel-then-promote**: write to a staging path (`archive/backfill/<slug>/detailed.json`), compare in memory against the current object, then atomically promote to `reciters/<slug>/detailed.json` only on byte-equivalent match for every field the backfill does not intend to change.

> An earlier version of this document described a `bench/` harness (`snapshot.py` / `drift.py` / `measure.py` + `bench/ground_truth/<slug>.json`) as the drift gate. No such tree exists in this repo or on disk — `git ls-files` matches only `scripts/diagnostics/bench_storage.py` — so it could not gate anything. The three gates above replace it.
