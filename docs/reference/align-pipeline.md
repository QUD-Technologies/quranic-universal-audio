# Native align pipeline

One click in **Admin → Requests** takes a delivery from `awaiting_alignment` to
`awaiting_review` on the Spaces that already exist. No Katana, no laptop, no
new engines. It is the extraction path for by_surah deliveries in any
supported riwayah, including playlist deliveries: the
aligner detects which surahs each playlist file holds (one, several, a juz', or
part of a long surah) and the run cuts them into chapters. Titles are never read.

Two entry points share the same run:

- **Slug row**: a catalogued `awaiting_alignment` delivery with an audio
  manifest. The Align CTA calls `POST /api/admin/reciter/<slug>/align`.
- **Intake row**: a slugless `existing_reciter_new_combo` / `new_reciter`
  submission (`payload.source` = per-chapter links or one playlist URL: YouTube,
  Google Drive folder/file, SoundCloud set, archive.org item, direct URL) is
  planned → minted → aligned from the same Requests tab. See
  [Online intake](#online-intake-plan--mint--align).

Where it lives:

| Piece | Path |
|---|---|
| Service package | `inspector/services/admin/align_pipeline/` — `runs` (start/retry/cancel/status + `queue_batch`), `runner` (worker threads), `queue` (batch CPU queue promotion), `stage_acquire` · `stage_align` · `stage_split` · `stage_sidecars` · `stage_assemble`, `sources` (manifest → source groups + slots), `partition` (pure cut logic), `resolve` (which file each surah is taken from), `manifest` (writes acquired size/duration/offset + split coverage back to the audio manifest), `adapt` (aligner rows → staged shapes), `pause_sidecar` (lattice pauses + levels → `missed_waqf_v2` / `verse_ends_v1`), `waqf_union` (neural + matcher-lattice Low Confidence Waqf, one card per segment), `join_silence` (silence at a join from the baked levels), `aligner_client` (SSE), `staging` (bucket paths), `progress` (in-memory detail + cancel), `params` (knobs + env), `limits` (shared GPU/CPU budget) |
| Intake planner | `inspector/services/admin/intake_plan/` — `enumerate` (+ `drive`), `identity`, `plan`, `mint` |
| Durable row | `align_runs` table — `services/db/migrations/0031_align_runs.sql` (+ `0036_align_runs_queued.sql`: the `queued` status), `services/db/repo_align_runs.py` |
| HF jobs | `qua_jobs/acquire_audio.py` (kind `acquire_audio`) and `qua_jobs/split_audio.py` (kind `split_audio`), both shown in the Jobs tab; shared fetch/encode/cut/peaks helpers in `qua_jobs/audio_io.py`; grouping in `qua_shared/audio/sources.py` |
| Build | `inspector/services/segments/promote_build.py` (shared with `scripts/bucket/promote_run.py`) |
| Routes | `inspector/routes/admin/align.py` — `POST /api/admin/reciter/<slug>/align`, `GET …/align/status`, `POST …/align/retry`, `POST …/align/cancel`, `POST /api/admin/align/batch`; `inspector/routes/admin/intake_plan.py` — `GET`/`POST`/`PUT /api/admin/intake/<rid>/plan`, `POST /api/admin/intake/<rid>/align` |
| Capability | `intake.align` (owner + maintainer by default); `intake.align_flagged` is also needed to START a run on a **flagged** request (owner only by default — see [Flagged requests](#flagged-requests-owner-only-align)); `intake.align_unlimited` bypasses the shared budget (owner only by default); `intake.ingest` plans + mints an intake (owner only by default; the intake `/align` also needs `intake.align` + `intake.align_flagged`) |
| Wire | `qua_shared/schemas/wire/align_runs.py` — `AlignRunStatus`, `AlignStartRequest`, `AlignSlugStatus` / `AlignNoRunStatus` (the per-slug status, + `align_flagged`); `AdminRequestRow.align` overlay + `AdminRequestRow.align_flagged`; `qua_shared/schemas/wire/intake_plan.py` — `IntakePlan` / `IntakePlanView` / `IntakePlanUpdate` / `IntakeAlignRequest` / `IntakeAlignResponse` |
| FE | `tabs/dashboard/components/admin/AlignProgress.svelte`, the Align block in `RequestsCompartment.svelte`, `tabs/dashboard/views/DeliveryAlignControl.svelte` (Align GPU / CPU + one-line live summary on a `requested` delivery row in the reciter modal — same run, full progress stays in Requests), `tabs/dashboard/components/admin/intake/` (`IntakePlanPanel` + `IntakePlanSummary` / `IntakePlanEntries` / `IntakeIdentityForm` / `IntakeAlignCta`), `lib/api/admin-requests.ts` |
| Aligner side | `qua-aligner-app` — `/api/v1/batches` items by `audio_ref`, `/api/v1/extraction/sidecars`; both gated by `X-Extraction-Secret` |

## Stages

The audio manifest is the only input. It is grouped by physical file
(`qua_shared/audio/sources.py::groups_from_manifest`):

- a chapter's source is its manifest `source_url` when set, else its `url`; a
  group of one is a **single** chapter, a group of several a **combined** file;
- each manifest `sources` entry (`ManifestSource` — a playlist file minted with
  no chapters) is a **detect** group: nobody says what it holds.

Combined and detect groups get a **source slot** `201 + i` (`SLOT_BASE = 201`,
`MAX_SLOT = 999`, so at most 799 slot files per run). Slots sit above any
chapter number, so `audio/<slot>.mp3` never collides and the aligner's bucket-ref
pattern (1–3 digits) admits it unchanged. The grouping is frozen per run in
`staging/<slug>/<run>/groups.json`; the acquire job reads that file too, so slot
numbers agree everywhere even after split rewrites the manifest. A chapter
already cut on an earlier run (its `url` is its own bucket mp3) is grouped as a
plain single, so a realign never needs the original file again.

```
acquire   CPU HF Job qua_jobs/acquire_audio.py (sources on a thread pool, one per vCPU)
          single   → reciters/<slug>/{audio/<ch>.mp3, peaks/<ch>.json.gz}
          combined / detect → reciters/<slug>/audio/<slot>.mp3 (encoded once, no peaks)
          + staging/<slug>/<run>/acquire.json; the runner then writes the real
          size / duration back into the manifest (manifest.record_acquired).
          Every stereo source's polarity is read over the WHOLE file
          (audio_io.phase_layout: per-second median aphasemeter phase, silence
          skipped): L = -R folds to near-silence in mono, so VAD/ASR hear nothing.
          inverted throughout → encoded with the right channel flipped
          (maher_al_muaiqly_muallim_mp3quran, 2026-11-01; acquire.json
          phase_inverted: true); ≥ 10 s each of in-phase AND inverted → "mixed",
          the left channel copied to both (hassan_saleh_mp3quran 023 flips at 3:08
          — a probe of the first 120 s missed it and 92 ayahs went unmatched;
          acquire.json phase_mixed: true)
align     per-file loop, aligner Space POST /api/v1/batches (alignment-only) +
          items/<n>/audio/stream with audio_ref=hf://buckets/<repo>/reciters/<slug>/audio/<n>.mp3
          → staging/<slug>/<run>/chapters/<ch>.json (single) or sources/<slot>.json (slot)
  split   still inside the `align` DB stage (stage_split): cut every slot file's rows
          by detected surah (partition.cut_file) → resolve which file each surah comes
          from (resolve.py) → split_plan.json {chapters: {ch: [[slot,start,end], …]}}
          → CPU HF Job qua_jobs/split_audio.py (kind split_audio) encodes each chapter's
          pieces end to end → audio/<ch>.mp3 + peaks + levels, deletes the slots once every cut
          succeeded. The job never touches the bucket mount: qua_jobs/bucket_io.py
          moves files over the Hub HTTP API (job env BUCKET_REPO; size-checked,
          retried). Reading large files off the mount while writing to it hung and
          failed mid-file, and ffmpeg wrote 2.7 s "chapters" with exit 0 (2026-09-26).
          Every cut's length must match the plan within LENGTH_TOLERANCE_MS = 1500;
          every chapter is cut on every run, overwriting stale cuts → rows rebased onto each cut, staged as chapters/<ch>.json; outcome →
          split_outcome.json + manifest (chapters written, sources cleared).
          From here a cut chapter is indistinguishable from a single one.
sidecars  one reciter-wide POST /api/v1/extraction/sidecars (SSE) — the aligner times
          every segment with the neural head, runs the review policy over its checks
          (qua_timing_batch.retime.review) for low_confidence_v2 and a neural
          missed_waqf_v2, and builds auto_split from the align stage's word timings (else
          the same neural rows)
          → staging/<slug>/<run>/sidecars/{low_confidence_v2,auto_split_v1}.json
          Hafs only for the review: a non-Hafs delivery gets `low_confidence_v2: null` and
          `missed_waqf_v2: null` (D12, editions.md); auto_split_v1 is always staged
          + sidecars/{missed_waqf_v2,verse_ends_v1}.json built in-process (pause_sidecar)
          from the rows' matcher-lattice `pauses`, word timings and the chapters' levels,
          with the neural missed_waqf_v2 merged in (waqf_union) — see Low Confidence Waqf
          below; a segment in low_confidence_v2 is dropped from missed_waqf_v2 (one card
          per segment)
assemble  in-process: adapt → promote_build.build_artifacts (peaks from the acquired blobs,
          no ffmpeg) → reciters/<slug>/{detailed,segments,pipeline_meta,chapter_sources,
          coverage_report,edit_history*.jsonl,low_confidence_v2,auto_split_v1,
          missed_waqf_v2,verse_ends_v1,specials}.json
          specials.json comes from the strip events (openers before ayah 1, clipped at it;
          closers after the last ayah) plus the Fatiha 1:1 Basmala on hafs/shuba, which
          carries the aligner's basmala_voice verdict (see specials.md)
          chapter_sources carries each chapter's offset inside its source file;
          coverage_report lists split drops as missing; mislabelled files, suspect cuts,
          files with no recitation and low-coverage chapters as unresolved (low
          coverage also clears `clean`)
          low_confidence_v2 is required staged on Hafs, absent by contract off Hafs
          detailed.json written last, then staging/<run>/published.json; the
          verse_ends_v1 verdicts are applied to the published delivery
          (services/segments/verse_end_verdicts: WAQF splits, WASL answers, one
          cross_verse/auto_fix op per segment; a retry re-applies idempotently);
          staging deleted
auto_detect  sees detailed.json → reciter.alignment_completed → awaiting_review
```

Lane choice: the Align CTA carries a **GPU / CPU** toggle (`AlignStartRequest.device`,
persisted in the run's `params_json` and echoed as `AlignRunStatus.device`). `GPU` is
the default and still falls back to CPU on `gpu_quota_exhausted`; `CPU` starts on the
Space's CPU worker pool and never touches the ZeroGPU quota. The live lane (after a
fallback) rides in `detail["device"]`, which the progress card renders.

## Shared budget (`limits.py`)

Every aligner call (and the acquire HF Job) rides the Inspector's own HF token,
so every GPU run spends the **owner's** ZeroGPU quota whoever clicks Align. All
maintainers therefore share one budget, checked under the write lock in
`runs.start` / `runs.retry` and refused with **429**:

The owner sets these numbers in **Admin → Permissions** ("Align limits for
maintainers", `POST /api/admin/permissions/align-limits`, `manage_permissions`,
audited `access.align_limits_changed`); they live in `db_meta['align_limits']` and
`limits.current_limits()` reads them, falling back to the defaults below.

- **GPU** — `GPU_RUNS_PER_WINDOW = 3` (default; 0–50) starts per 24 h window. The window is
  anchored: the first counted GPU start opens it and every slot frees together
  24 h after that start; the next GPU start opens a fresh window. Retrying a GPU
  run resumes the same start and is free.
- **CPU** — unlimited per day, but `CPU_CONCURRENT = 1` (default; 1–10) counted CPU run(s)
  pending/running at once (a failed run holds no slot; its retry needs one).
- **CPU batch** — one batch queues at most `CPU_BATCH_MAX = 10` (default; 1–50)
  slugs (`cpu_batch_max`; `limits.check_batch` → 429). `AlignQuota.cpu_batch_max`
  tells the Requests tab the caller's cap.
- **Override** — holders of `intake.align_unlimited` (owner only by default; the
  owner can grant it to maintainers in the Permissions tab) bypass all three (batch cap: the hard ceiling `ALIGN_BATCH_MAX = 50`). Their
  runs are stamped `quota_exempt` in `params_json` and never count.

Counting reads `params_json.device` (the STARTING lane): a GPU run that fell back
to CPU still counts as GPU, not as the CPU slot. The Requests payload carries
`align_quota` (`AlignQuota`: used/limit/next-free per lane + the caller's
`exempt`) on the open facet for `intake.align` holders; the Align CTA shows the
counters and disables a spent lane.

## Flagged requests (owner-only align)

A request is **flagged** when it is an intake submission (`kind` other than
`existing_combo_edit` — a new combination / new reciter from a playlist or custom
links) or carries a non-blank submitter comment. One helper decides it:
`services/admin/align_gate.py` (`is_flagged`, `slug_has_flagged_pending`,
`may_align_slug`). Starting an align of a flagged request needs
`intake.align_flagged` on top of `intake.align`:

- `POST …/intake/<rid>/align` always requires it (every intake is flagged);
- `POST …/reciter/<slug>/align` is a 403 when the slug's **pending** request is
  flagged; `POST …/align/batch` reports those slugs under `refused` and queues
  the rest;
- retry / cancel of a run already started are not re-gated, and a slug with no
  pending request is not flagged.

The FE never shows the 403: `AdminRequestRow.align_flagged` and the per-slug
status's `align_flagged` let the Requests tab (slug-row Align, intake
`IntakeAlignCta`) and the reciter modal (`DeliveryAlignControl`) render Align
greyed out and not clickable, and keep a flagged row out of the batch selection,
for callers without `can('intake.align_flagged')`.

## Batch CPU align (`queue.py`)

The Requests tab ticks up to the caller's batch cap (`cpu_batch_max`, above) of slug rows with no active run
and sends them to `POST /api/admin/align/batch` (`AlignBatchRequest` →
`AlignBatchResponse`: the queued runs + per-slug refusals). `runs.queue_batch`
refuses flagged slugs for a caller without `intake.align_flagged`, runs every
`start` precondition per slug (a refused slug is reported, not
queued), then inserts the rest as `queued` CPU runs in one transaction. Queue
order is insertion order.

`queue.promote_next()` flips the oldest `queued` run to `pending` (re-stamping
`started_at`) and starts its worker only when **no** CPU-started run is
pending/running — exempt or not, since the aligner runs one CPU job at a time.
It is called after a batch is queued, at the end of every worker (succeeded,
failed or canceled — a failed run holds no lane, so the queue moves past it),
after an idle run is canceled, and at boot from `resume_active()`. A queued run
whose reciter left `catalogued` / `awaiting_alignment` while it waited is
canceled with a `left the queue` reason instead of started. Cancel on a queued
run just drops it. `AlignQuota.cpu_queued` counts the waiting runs.

Parameters (`params.py`): model `Large` (the `hetchyy/r7` checkpoint), `pad_left_ms=100`, `pad_right_ms=100`, `min_silence_floor_ms=50`,
matcher/thresholds = whatever the Space runs, `include_merge_groups=true`, `include_basmala_voice=true`,
`include_auto_split_timings=true`, `discard_session=true`, no full word-timestamp
pass, no aligner-side split. Only Auto Split candidates are timed — the aligner's
`batches._is_auto_split_candidate` (cross-verse and repetition rows, and rows carrying
lattice `pauses` once the aligner counts them). Those interactive
word timings are returned with the alignment result and reused by Auto Split; times
are segment-relative while segment bounds remain relative to the persisted mp3 (no trim).
For each section boundary, the cursor is the midpoint between the preceding
section's last word end and the following section's first word start, then shifted
onto the chapter timeline by the segment start.

## Split (surah detection, resolution, mislabel guard)

`partition.py` is pure. `cut_file` partitions one slot file's rows by the surah
of `ref_from`: special rows (Isti'adha / Basmala) attach **forward** to the surah
they introduce; unmatched rows attach to the surah before them. Each surah's
window runs from its first row's start to its last row's end, padded by
`TRIM_PAD_MS = 300`, clamped to the file, and never overlapping a neighbour (a
collision is cut at the silence midpoint). Windows are computed over every
surah in the file, so one later taken from another file still bounds its
neighbours.

`resolve.py` (pure) then decides where each surah comes from:

1. a single-chapter file keeps its chapter;
2. a combined file keeps the chapters the manifest planned for it, when found;
3. every other surah goes to the file with the most matched recitation
   (`matched_ms`). A further file adding new ayahs of that surah (at least
   `PIECE_MIN_NEW_SHARE = 0.8` of its ayahs uncovered) is **stitched** on as
   another piece, in ayah order — a long surah uploaded in parts. A file that
   only repeats covered ayahs (a re-upload) is **ignored** for that surah.

Coverage is tolerant, not fatal:

- a planned chapter no file holds is **dropped**; a surah nobody planned is
  **adopted** (every playlist chapter is adopted);
- a single-chapter file whose matched speech is at least `MISMATCH_SHARE = 0.6`
  another surah is **mismatched** (the `mohammed_burhaji_yt` mis-index) and
  dropped *before* the cut (its mp3 deleted), so another file can provide it;
- a file with no recitation found is reported (`empty_sources`);
- a surah inside the delivery's span (first to last surah found) that no file
  provides is a **gap**, listed as `missing` in `coverage_report.json`; a file
  holding a surah already taken from another file is a **repeat**, listed in
  `unresolved_files` with both URLs (e.g. `adel_al_karbalaei_archive_v2`: the
  upstream `046 - الأحقاف.mp3` is a byte-identical copy of `047 - محمد.mp3`, so
  46 was a gap);
- an unplanned surah whose pieces cover under `MIN_SURAH_COVERAGE = 0.5` of its
  ayahs is a **fragment**, not a chapter: a CD intro montage or trailer holds
  short excerpts of many surahs (seen live: the Afasy Juz ʿAmma CD's intro held
  excerpts of 78, 79, 80, 82, 92, 93). Fragments are listed in
  `unresolved_files`;
- when the aligner fails to place a surah (a short one right before the next,
  e.g. al-Ikhlāṣ + al-Falaq), its audio sits unmatched inside the neighbour's
  cut. The neighbour is kept — its unmatched segment fails validation until a
  reviewer fixes it — and flagged **suspect** when it holds ≥
  `SUSPECT_MIN_MS` = 3 s of unmatched recitation next to a surah missing from
  inside the delivery's span;
- every kept chapter whose rows cover under `MIN_ALIGNED_COVERAGE = 0.8` of its
  ayahs is **low coverage** (`low_coverage`): the file holds the surah but most
  of it went unmatched — silence, a phase-cancelled stretch, truncation. It is
  kept (its matched rows are real) and listed in `unresolved_files`, and the
  report is no longer `clean`.

The aligner Space's `bucket_fetch` drops its `HfFileSystem` listing cache before
every fetch: split writes new chapter mp3s into an `audio/` folder the Space has
already listed, and a stale listing reads as `audio_fetch_failed` in sidecars.

Every decision lands in `split_outcome.json`, the manifest, and
`coverage_report.json`. Split is idempotent: an existing outcome skips it, and
`split_audio.py` re-cuts every chapter on each run (a stale or truncated cut is
overwritten), deleting the slot files only once every cut succeeded.

## Concurrency

Both long stages fan out, because neither is CPU-bound end to end:

- **acquire** runs one source per vCPU (`ACQUIRE_WORKERS` overrides, 8 max); the split job
  likewise cuts one chapter per vCPU (`SPLIT_WORKERS`). Every per-file step releases the GIL — the fetch waits on a socket, ffprobe/ffmpeg/peaks
  are subprocesses — so the pool overlaps CDN latency with encode work instead of
  leaving a `cpu-upgrade` flavor idle on one serial chain.
- **align** keeps a rolling pool of 16 file HTTP streams (chapters or source slots). When one finishes,
  the next chapter starts. This overlaps bucket reads and request setup without
  sending all 114 chapters into Hugging Face's ZeroGPU scheduler at once. The
  aligner admits at most 16 GPU launches globally and one CPU job by default,
  rotating newly free slots between caller identities; single requests and batch
  items are peers. `INSPECTOR_ALIGN_CONCURRENCY` overrides only this transport
  pool for debugging. The stage widens urllib3's connection pool to match.

## Run lifecycle

- **Single-flight per slug**: a `queued | pending | running | failed` row blocks a second
  start (partial unique index). `failed` waits for **Retry** (attempt+1, same run,
  resumes from the failed stage) or **Cancel** (row → `canceled`, staging kept;
  the in-flight acquire or split HF job is cancelled too).
- **DB writes only on stage transitions** (every `durable_transaction` pushes
  the whole DB to the bucket). Per-chapter progress = the staged files +
  `progress` (in-memory); `AlignRunStatus.detail` carries the live chapter /
  aligner stage / HF job status / sidecar beam.
- **Resume**: `app.py` calls `runner.resume_active()` at boot under
  `INSPECTOR_ALIGN_PIPELINE=1`; every stage skips what is already staged
  (acquire skips persisted chapters and slots, align skips staged chapters and
  sources, split skips once `split_outcome.json` exists, sidecars skip when both
  docs exist).
- **Aligner resilience**: transport errors retry the chapter (3×, 30 s);
  `batch_not_found` recreates the batch (the Space keys batches by caller IP
  hash, in memory); `gpu_quota_exhausted` flips the rest of the run to the CPU
  lane; the Space writes `: keepalive` SSE comments every 15 s so long silent
  stages survive the proxy. A chapter that still fails (a 4xx such as
  `alignment_failed`, or retries exhausted) is recorded in the status's
  `chapter_failures` while the other files carry on; the stage then fails with
  `AlignStageError: N of M file(s) failed: …`, and Retry re-sends only those. Sidecars 409 (one run at a time on the Space) waits
  and retries for up to 6 h.
- **Assemble guard**: state ∈ {catalogued, awaiting_alignment} and no
  `detailed.json` — a delivery that got content any other way is never
  overwritten.

## What `adapt` reproduces from the Katana post-process

The aligner's public rows carry seconds, `ref_from`/`ref_to`, `kind`/`special_type`
and (when asked) `merge_group_id`/`merge_members`. `adapt.adapt_chapter` mirrors
`qua_sdk.pipelines.align_postprocess` exactly:

1. every auto-merged row → one `waqf_sakt` event (both halves at pre-strip
   indices `k`, `k+1`; merged row at `k`, confidence 1.0);
2. every `kind == "special"` row → one `delete_segment` event at its pre-strip
   index (`Isti'adha+Basmala` audited as `Basmala`); the row is dropped;
3. the surviving waqf row gets `final_index = k − removed_before(k)`.

Seconds → integer ms (`round(s*1000)`), confidence → 2 dp, `ref_from == ref_to`
→ single ref else `a-b`, unmatched rows keep `matched_ref=""`. The resulting
`ChapterCandidate` + events feed both the sidecars call and `promote_build`,
so the sidecars index exactly the rows that get published. A row's lattice `pauses`
(`[{after_ref, token_pos, gain, separability}]`, stops the aligner heard inside the
row and never split on) persist as `DetailedSegment.pauses` without `token_pos`; the
save flow keeps them only while the row's time and ref are unchanged.

## Low Confidence Waqf (`missed_waqf_v2.json`) and verse ends (`verse_ends_v1.json`)

On a Hafs delivery `missed_waqf_v2` is the union of two arms, one card per segment
(`waqf_union`): `lattice`, the matcher-lattice build below, and `neural`, the aligner's review
of its timing checks (a mid-verse join whose stop scores within the review margin of reading
through). A join both flag is one cut with both axes at the neural cursor; a mid-verse sakt
boundary (75:27:2, 83:14:2) is never asked. Each cut keeps its `axes`, so the answers measure
each arm. A non-Hafs delivery gets the `lattice` arm alone.

The acquire and split jobs bake `reciters/<slug>/levels/<ch>.json.gz` next to the
peaks (on a re-run, acquire bakes them for already-persisted chapters straight off the
bucket mount; a bake that still fails after `LEVELS_ATTEMPTS` is reported as the source's
`levels_missing` in `acquire.json` instead of failing the run — that chapter's joins are
all asked): whole-dB RMS per 20 ms frame (`qua_shared/audio/levels.py`, the boundary-head
lab's envelope). `join_silence` measures two silences within 300 ms of a join's
cursor, each followed outward up to 25 frames: `floor_ms`, the run within 10 dB of
the chapter's noise floor (its 2nd-percentile level), and `silence_ms` / `dip_db`,
the run 10 dB under the segment's speech level (its 90th percentile).

`pause_sidecar.build` judges every join a row holds with the lab's rules
(`hidden_pause.sidecar.keep` v5 and `hidden_pause.cross_verse.verdict`):

- **Mid-verse lattice pause** → a Low Confidence Waqf cut when `silence_ms ≥ 40`,
  `dip_db ≥ 10` and either the mushaf marks a pause after the word (ۖ ۗ ۘ ۚ) or
  `floor_ms ≥ 160`; a non-Hafs join also needs `floor_ms ≥ 120`. A chapter
  without levels asks every pause.
- **Verse end** inside a row → the lattice (paused or not) and `floor_ms ≥ 200`
  each read WAQF / WASL; agreement goes to `verse_ends_v1.json` and is applied
  after publish, disagreement becomes a `verse_end: true` cut. Repetition and
  low-confidence (< 0.7, the lattice's cost ceiling) rows, and chapters without
  levels, are always asked.
- **Non-Hafs**: the aligner decodes on Hafs and projects. A row's `words` carry the
  edition's `location` plus the Hafs words each covers (`reference_locations`);
  its `pauses` name the Hafs word they follow. A pause is placed after the edition
  word whose last Hafs word it follows (one inside a merged word has no join and is
  counted `untimed`); verse ends are judged on the edition words' numbering by the
  same rule, cuts and verdicts are written in edition refs, and the pause mark is
  read off the Hafs word.

Cursor = middle of the floor run (else the speech-level run, else the midpoint of the
two words' timings), plus the segment start. `refs` = the pieces the cursors cut
`matched_ref` into (`null` on a repetition row); each cut carries `axes: ["lattice"]`,
`gap_ms` (= `floor_ms`), `score = round(gain × 1000) + min(floor_ms, 999)`, `word`,
`verse_end` and `evidence.lattice = {paused, gain?, separability?, after_ref, next_ref,
floor_ms?, silence_ms?, dip_db?}`. Keys are `derive_uid(chapter, index, time_start)`
over the chapter's kept rows. `_meta` counts `pauses`, `mid_verse`, `verse_end`,
`dropped`, `waqf`, `wasl`, `untimed`, `answered` and lists `unmeasured_chapters`.
On Khalid al-Qahtani's 187 reviewed lattice pauses the rule keeps all 13 WAQF and 7 of
171 WASL. The Inspector reads v2 in preference to the lab's `missed_waqf_v1.json`.

## Scope and what is refused at start

- by_surah deliveries with an audio manifest (a unique `url` per chapter,
  optionally a shared `source_url` marking a combined file). by_ayah and a
  manifest with no chapters are refused (`400`).
- Any supported riwayah. The aligner is asked for the delivery's edition and
  returns projected rows; `adapt` re-derives each row's Hafs `source_ref` +
  `projection_support` through `services/segments/projection_stamp.py` (the
  same `qua_domain` reverse projection the save path uses), so the aligner
  ships nothing extra.
- Missing `INSPECTOR_EXTRACTION_SECRET` / HF token → `503`.
- A chapter whose upstream file is now a different recording than the manifest describes
  (`qua_shared.audio.upstream`: size changed and duration off by more than 2 s) is
  **adopted, not refused**: nothing is aligned yet, so `manifest.adopt_upstream` writes the
  probed size / duration / bitrate into the manifest and deletes any `audio` / `peaks` /
  `levels` copy of that chapter an earlier run persisted (acquire would skip it otherwise).
  The run's `detail.upstream_refreshed` lists the chapters. Re-encodes, tag edits, dead
  links and probe errors are left alone. Released deliveries are different: their
  timestamps belong to the old file, so the release cut drops those chapters instead.

## Online intake (plan → mint → align)

This replaces the offline `ingest_intake.py` driver, the LLM-reviewed playlist
chapter map (`playlist_map`), and the bearer `POST /api/admin/intake/<rid>/ingest`
route, all removed. The plan lives on the request row as `payload.plan`.

1. **Build** (`POST …/intake/<rid>/plan`). With a `listing` body
   (`IntakePlanBuild` → `IntakeListing`: host, source URL, uploader, entries),
   the plan is built at once from it, with no enumeration (a fallback when a
   host refuses to list from the Space). With an empty body,
   `plan.build` stamps
   `status="enumerating"` and a daemon thread enumerates the source
   (`enumerate.py`):
   - `links` submissions keep their chapters; links sharing one URL become one
     combined entry.
   - Google Drive folders go through `drive.py`, which calls Drive v3
     `files.list`, so there is no 50-file cap. It walks
     one level of subfolders and skips non-audio files.
   - Everything else goes through yt-dlp flat extraction. A listing shorter than
     yt-dlp's reported count is refused (truncation guard).

   Entries are listed once per URL; unavailable videos start excluded. No title
   is read for chapters. `identity.py` proposes the reciter id (the request's
   existing reciter, or the English name slugified for a new one), the channel
   (catalog `host_patterns`), the source (the generic source per host, created on
   mint when absent, else a new `<uploader>_youtube` source) and the slug per
   `catalog.md` §3 (`_v2`… on collision). Status ends `ready` or `failed`; an
   `enumerating` plan older than 15 min reads `failed`.
2. **Review** (`GET` / `PUT …/plan`). The owner toggles files in or out
   (`PlanEntryEdit.include` — leave out an intro, a du'a, a talk) and edits the
   identity. The view carries a live check. Errors: nothing included, identity
   problems (slug taken or malformed, unknown reciter, missing channel/source), a
   YouTube source without the yt-dlp credentials configured, and for `links` chapters
   outside 1–114 or given to two links. Warnings: excluded files, very long
   files, and for `links` missing chapters.
3. **Align** (`POST …/intake/<rid>/align`). `mint.mint_and_align` builds the
   `intake.ingest()` body (delivery, reciter, vocab additions, audio manifest),
   flips the request to `accepted`, then calls `align_runs.start`. Playlist files
   become the manifest's `sources` (no chapters; `chapter_count` 0 until the
   split fills it); `links` keep their chapters, a URL shared by several getting
   unique bucket chapter `url`s with the original as `source_url`. The mint
   always lands first; a start the pipeline refuses (budget, config) is
   reported, and the new slug row's Align button retries it.

## Env (see `config-deploy.md`)

`INSPECTOR_ALIGN_PIPELINE=1` (enable + resume workers), `INSPECTOR_ALIGNER_URL`
(default the dev aligner Space), `INSPECTOR_EXTRACTION_SECRET` (must equal the
aligner Space's `EXTRACTION_SECRET`), `INSPECTOR_ALIGN_KEEP_STAGING=1` (debug),
`INSPECTOR_ACQUIRE_JOB_FLAVOR` / `INSPECTOR_ACQUIRE_JOB_TIMEOUT`
(`cpu-upgrade` / `6h`). Bearer for the aligner = the Inspector's own HF token.
The acquire job runs in the stock `INSPECTOR_JOB_IMAGE` (`python:3.11-slim`) like
every other kind — `services/admin/jobs/base.py::job_command` apt-installs ffmpeg
and pip-installs the kind's deps at launch; there is no prebuilt image Space.
`split_audio` reuses the same launcher, flavor and timeout.

Source fetching (`qua_jobs/audio_io.py`): Drive files download through
`drive.usercontent.google.com` (`confirm=t`), direct media URLs by plain HTTP,
everything else through yt-dlp. Listing retries dropped connections (4
attempts, linear back-off). A run with any yt-dlp source installs
`yt-dlp[default] deno` in the job and hands it the operator-supplied yt-dlp
credentials when configured; at most `YTDLP_WORKERS = 2` yt-dlp fetches run at
once, and after a host refusal (`BotCheckError`) the remaining yt-dlp sources
fail fast. The app itself needs `yt-dlp` (in `inspector/requirements.txt`) for
listing only.

## Not built yet

by_ayah deliveries.

The pause-sidecar builder receives live detailed entries and skips joins with
`join_verdicts` when the candidate time and reference geometry still matches.
Skipped answers are counted as `_meta.answered`; changed geometry is reviewed again.
