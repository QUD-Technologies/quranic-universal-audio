/**
 * Segments tab — word times for edits before they are saved.
 *
 * After an edit, the segments whose timing inputs changed go to
 * `POST /api/seg/word-times/<reciter>/<chapter>/draft`, each with the run of segments
 * joined to it by waṣl before it (a segment's onset is its predecessor's `is_wasl`; the
 * rest of its timing is its own). A segment with no waṣl before it goes alone. The
 * reply's word times merge into `wordTimes`, so the highlight follows an edit as soon as
 * the aligner answers. One call per chapter is in flight at a time: an edit landing
 * meanwhile is sent when it returns, so the last edit is always timed.
 * `draftTimingChapters` holds the chapters with a call in flight or due, which the rows
 * show as a spinner. Nothing is stored server-side; the re-time after the save stores
 * the same times.
 */

import { get, writable } from 'svelte/store';

import type { SegWordTimesResponse } from '../../../lib/types/generated/schemas';
import type { Segment } from '../../../lib/types/view-models';
import { fullSaveSegment } from '../utils/save/payload';
import { getChapterSegments, selectedReciter } from './chapter';
import { mergeWordTimes, timesForCard, wordTimes } from './word-times';

/** Chapters with a draft timing call in flight or due. */
export const draftTimingChapters = writable<ReadonlySet<string>>(new Set());

interface ChapterState {
    /** Segment uid -> timing inputs when last sent (or when its stored times loaded). */
    known: Map<string, string>;
    inflight: boolean;
    again: boolean;
}

let _reciter = '';
let _disabled = false;
const _chapters = new Map<string, ChapterState>();

/** What the aligner's timing of `s` reads: its own span, ref and joins (confidence only
 *  as timed or not, so a confirm or an ignore that raises it sends nothing), and its onset
 *  (`prev`, the segment before it, and whether that one runs into it by waṣl). */
function inputs(s: Segment, prev: Segment | undefined): string {
    return JSON.stringify([
        prev?.segment_uid ?? '',
        prev?.is_wasl === true,
        s.time_start,
        s.time_end,
        s.matched_ref,
        s.confidence > 0, // the aligner times any positive confidence alike
        s.is_wasl === true,
        s.join_verdicts ?? [],
    ]);
}

/** Every segment's timing inputs, by uid. */
export function timingInputs(segs: Segment[]): Map<string, string> {
    return new Map(segs.map((s, i) => [s.segment_uid ?? '', inputs(s, segs[i - 1])]));
}

/**
 * The runs of `segs` to time: each timed segment whose inputs differ from `known`,
 * with the segments before it chained back while each runs into the next by waṣl.
 * Overlapping or touching runs merge, so every segment in a run sits after its real
 * predecessor.
 */
export function draftRuns(segs: Segment[], known: ReadonlyMap<string, string>): Segment[][] {
    const picked = new Set<number>();
    segs.forEach((s, i) => {
        if (!isTimedSegment(s) || known.get(s.segment_uid ?? '') === inputs(s, segs[i - 1])) {
            return;
        }
        picked.add(i);
        for (let j = i - 1; j >= 0 && segs[j]?.is_wasl === true; j--) picked.add(j);
    });
    const runs: Segment[][] = [];
    let run: Segment[] = [];
    let last = -2;
    for (const i of [...picked].sort((x, y) => x - y)) {
        const s = segs[i];
        if (!s) continue;
        if (i !== last + 1 && run.length > 0) {
            runs.push(run);
            run = [];
        }
        run.push(s);
        last = i;
    }
    if (run.length > 0) runs.push(run);
    return runs;
}

/** Whether the segment is one the aligner times (a verse ref, positive confidence). */
export function isTimedSegment(seg: Pick<Segment, 'matched_ref' | 'confidence'>): boolean {
    return seg.confidence > 0 && (seg.matched_ref ?? '').includes(':');
}

function _setPending(chapter: string, pending: boolean): void {
    draftTimingChapters.update((cur) => {
        if (cur.has(chapter) === pending) return cur;
        const next = new Set(cur);
        if (pending) next.add(chapter);
        else next.delete(chapter);
        return next;
    });
}

function _reset(reciter: string): void {
    _reciter = reciter;
    _disabled = false;
    _chapters.clear();
    draftTimingChapters.set(new Set());
}

// A chapter's stored times arriving is its baseline: the segments they were loaded
// for, so a later edit that changes only what the stored times cannot show (a waṣl
// flag) is still sent.
wordTimes.subscribe((all) => {
    const reciter = get(selectedReciter);
    if (!reciter) return;
    if (reciter !== _reciter) _reset(reciter);
    for (const chapter of Object.keys(all)) {
        if (_chapters.has(chapter)) continue;
        _chapters.set(chapter, {
            known: timingInputs(getChapterSegments(chapter)),
            inflight: false,
            again: false,
        });
    }
});

/** Without a baseline (its stored times not loaded yet), a chapter's segments that
 *  have valid stored times count as known. */
function _knownFromStored(chapter: string, segs: Segment[]): Map<string, string> {
    const stored = get(wordTimes);
    const known = new Map<string, string>();
    segs.forEach((s, i) => {
        if (timesForCard(stored, chapter, s).length > 0) {
            known.set(s.segment_uid ?? '', inputs(s, segs[i - 1]));
        }
    });
    return known;
}

/** Time the segments of `chapter` whose timing inputs changed since they were last
 *  sent or loaded; a no-op when none did. */
export function requestDraftTiming(reciter: string, chapter: number | string): void {
    if (!reciter || _disabled) return;
    if (reciter !== _reciter) _reset(reciter);
    const key = String(chapter);
    const segs = getChapterSegments(key);
    if (segs.length === 0) return;
    let state = _chapters.get(key);
    if (!state) {
        state = { known: _knownFromStored(key, segs), inflight: false, again: false };
        _chapters.set(key, state);
    }
    if (state.inflight) {
        if (draftRuns(segs, state.known).length > 0) {
            state.again = true;
            _setPending(key, true);
        }
        return;
    }
    void _send(reciter, key, state);
}

async function _send(reciter: string, chapter: string, state: ChapterState): Promise<void> {
    const segs = getChapterSegments(chapter);
    const runs = draftRuns(segs, state.known);
    state.again = false;
    if (runs.length === 0) {
        _setPending(chapter, false);
        return;
    }
    state.inflight = true;
    _setPending(chapter, true);
    for (const [uid, sig] of timingInputs(segs)) state.known.set(uid, sig);
    try {
        const res = await fetch(
            `/api/seg/word-times/${encodeURIComponent(reciter)}/${encodeURIComponent(chapter)}/draft`,
            {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ runs: runs.map((run) => run.map(fullSaveSegment)) }),
            },
        );
        if (res.status === 503) _disabled = true;
        if (res.ok && reciter === _reciter) {
            const body = (await res.json()) as SegWordTimesResponse;
            mergeWordTimes(chapter, body.segments);
        } else if (!res.ok) {
            console.warn(`[draft timing] ch${chapter}: HTTP ${res.status}`);
        }
    } catch (e) {
        console.warn(`[draft timing] ch${chapter}: request failed`, e);
    } finally {
        state.inflight = false;
        if (reciter === _reciter) {
            if (state.again && !_disabled) void _send(reciter, chapter, state);
            else _setPending(chapter, false);
        }
    }
}

/** Re-check every chapter seen so far: after an undo or a discard puts segments back,
 *  a chapter whose segments changed is timed again. */
export function refreshDraftTiming(reciter: string): void {
    for (const chapter of [..._chapters.keys()]) requestDraftTiming(reciter, chapter);
}

/** Forget every chapter (reciter switch). */
export function clearDraftTiming(reciter = ''): void {
    _reset(reciter);
}
