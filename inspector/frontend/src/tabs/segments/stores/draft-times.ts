/**
 * Segments tab — word times for edits before they are saved.
 *
 * After every edit the chapter's segments, as the editor holds them, go to
 * `POST /api/seg/word-times/<reciter>/<chapter>/draft`; the reply's word times are
 * merged into `wordTimes`, so the highlight follows an edit as soon as the aligner
 * answers. One call per chapter is in flight at a time: an edit landing meanwhile
 * sends the chapter again when it returns, so the last edit is always timed.
 * `draftTimingChapters` holds the chapters with a call in flight or due, which the
 * rows show as a spinner. Nothing is stored server-side; the re-time after the save
 * stores the same times.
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
    /** Timing-relevant signature last sent (or seen when its times loaded). */
    sig: string;
    inflight: boolean;
    again: boolean;
}

let _reciter = '';
let _disabled = false;
const _chapters = new Map<string, ChapterState>();

/** What the aligner's timing reads of a chapter's segments. */
function signature(segs: Segment[]): string {
    return JSON.stringify(
        segs.map((s) => [
            s.segment_uid ?? '',
            s.time_start,
            s.time_end,
            s.matched_ref,
            s.confidence,
            s.is_wasl === true,
            s.join_verdicts ?? [],
        ]),
    );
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
// verdict) is still sent.
wordTimes.subscribe((all) => {
    const reciter = get(selectedReciter);
    if (!reciter) return;
    if (reciter !== _reciter) _reset(reciter);
    for (const chapter of Object.keys(all)) {
        if (_chapters.has(chapter)) continue;
        _chapters.set(chapter, {
            sig: signature(getChapterSegments(chapter)),
            inflight: false,
            again: false,
        });
    }
});

/**
 * Time `chapter`'s segments as edited, unless nothing the timing reads changed
 * since the last call. Without a baseline (its stored times not loaded yet) the
 * chapter is sent only when one of its timed segments has no valid times.
 */
export function requestDraftTiming(reciter: string, chapter: number | string): void {
    if (!reciter || _disabled) return;
    if (reciter !== _reciter) _reset(reciter);
    const key = String(chapter);
    const segs = getChapterSegments(key);
    if (segs.length === 0) return;
    const sig = signature(segs);
    let state = _chapters.get(key);
    if (!state) {
        const stored = get(wordTimes);
        const stale = segs.some(
            (s) => isTimedSegment(s) && timesForCard(stored, key, s).length === 0,
        );
        if (!stale) {
            _chapters.set(key, { sig, inflight: false, again: false });
            return;
        }
        state = { sig: '', inflight: false, again: false };
        _chapters.set(key, state);
    }
    if (state.sig === sig) return;
    _setPending(key, true);
    if (state.inflight) {
        state.again = true;
        return;
    }
    void _send(reciter, key, state);
}

async function _send(reciter: string, chapter: string, state: ChapterState): Promise<void> {
    state.inflight = true;
    state.again = false;
    const segs = getChapterSegments(chapter);
    state.sig = signature(segs);
    try {
        const res = await fetch(
            `/api/seg/word-times/${encodeURIComponent(reciter)}/${encodeURIComponent(chapter)}/draft`,
            {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ segments: segs.map(fullSaveSegment) }),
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
