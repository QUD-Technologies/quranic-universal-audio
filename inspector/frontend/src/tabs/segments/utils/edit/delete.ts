/**
 * Delete segment operation.
 *
 * Both branches (current-chapter display cache AND all-data) go through the
 * same splice+reindex path against `segAllData.segments`, then
 * `segData.segments` is refreshed from the re-indexed `segAllData` via
 * `getChapterSegments(chapter)`. Unifying on `segAllData` as the single
 * source of truth keeps both caches consistent regardless of which chapter
 * is currently displayed.
 */

import { get } from 'svelte/store';

import * as m from '../../../../lib/paraglide/messages';
import type { Segment } from '../../../../lib/types/view-models';
import { applyCommand } from '../../domain/apply-command';
import {
    getChapterSegments,
    invalidateChapterIndexFor,
    segAllData,
    segData,
    selectedChapter,
} from '../../stores/chapter';
import {
    markDirty,
} from '../../stores/dirty';
import { clearEdit, setEdit } from '../../stores/edit';
import { clearFlashForChapter } from '../../stores/navigation';
import { formatRef as _formatRefLib, getVerseWordCounts } from '../data/references';
import { reconcilePlayingAfterMutation } from '../playback/playback';
import { finalizeEdit } from './common';

function formatRef(ref: Parameters<typeof _formatRefLib>[0]): string {
    return _formatRefLib(ref, getVerseWordCounts());
}

// ---------------------------------------------------------------------------
// deleteSegment — remove a segment and reindex
// ---------------------------------------------------------------------------

export function deleteSegment(
    seg: Segment,
    row: HTMLElement,
    contextCategory: string | null = null,
    mountId: symbol | null = null,
): void {
    void row;
    const chStr = get(selectedChapter);
    const chapter = seg.chapter || parseInt(chStr);
    const currentChapter = parseInt(chStr);
    const label = seg.chapter ? `${seg.chapter}:#${seg.index}` : `#${seg.index}`;

    if (!confirm(m.segments_row_delete_confirm({ label, ref: formatRef(seg.matched_ref) }))) return;

    const uid = seg.segment_uid;
    if (!uid) { return; }

    // Signal delete mode to EditOverlay (confirmed — committed to executing).
    // `mountId` pins the initiating row so accordion twins stay passive;
    // omit (null) for programmatic calls.
    setEdit('delete', seg.segment_uid ?? null, mountId);

    // Capture pre-mutation playing UID so reconcilePlayingAfterMutation can
    // clear + stop if the playing seg was the one being deleted.
    const prePlayingUid = seg.segment_uid ?? null;

    const result = applyCommand(
        {
            byId: { [uid]: seg },
            idsByChapter: { [chapter]: [uid] },
            selectedChapter: chapter,
        },
        {
            type: 'delete',
            segmentUid: uid,
            sourceCategory: contextCategory ?? undefined,
            contextCategory: contextCategory ?? undefined,
        },
    );

    // Unified splice+reindex against segAllData (single source of truth).
    const allData = get(segAllData);
    if (!allData?.segments) { clearEdit(); return; }
    const globalIdx = allData.segments.findIndex(s => s.chapter === chapter && s.index === seg.index);
    if (globalIdx === -1) { clearEdit(); return; }
    allData.segments.splice(globalIdx, 1);
    let idx = 0;
    allData.segments.forEach(s => { if (s.chapter === chapter) s.index = idx++; });
    // Surgical cache drop: only this chapter's entries changed.
    invalidateChapterIndexFor(chapter);

    // Refresh segData.segments from the re-indexed segAllData whenever the
    // delete happened in the currently-displayed chapter.
    const curData = get(segData);
    if (chapter === currentChapter && curData) {
        curData.segments = getChapterSegments(chapter);
    }

    reconcilePlayingAfterMutation(chapter, prePlayingUid);
    clearFlashForChapter(chapter);

    markDirty(chapter, undefined, true);

    finalizeEdit(result.operation, chapter, [], { patch: result.patch });
    clearEdit();
}
