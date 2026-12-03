import type { EditOp, Segment } from '../../../../lib/types/view-models';

// Migration #5: matched_text + phonemes_asr are not sent. The server derives
// matched_text from matched_ref via dk_text_for_ref; phonemes_asr was retired
// from the disk shape entirely (the schema pre-validator strips it on read).
export interface SaveSegmentPayloadFull {
    segment_uid: string;
    time_start: number;
    time_end: number;
    matched_ref: string;
    confidence: number;
    audio_url: string;
    wrap_word_ranges?: unknown;
    ignored_categories?: string[];
    is_wasl?: boolean;
    join_verdicts?: Segment['join_verdicts'];
}

/** One segment as a full_replace save (and a draft-times call) sends it. */
export function fullSaveSegment(s: Segment): SaveSegmentPayloadFull {
    const o: SaveSegmentPayloadFull = {
        segment_uid: s.segment_uid || '',
        time_start: s.time_start,
        time_end: s.time_end,
        matched_ref: s.matched_ref,
        confidence: s.confidence,
        audio_url: s.audio_url || '',
        ignored_categories: s.ignored_categories ?? [],
    };
    if (s.wrap_word_ranges) o.wrap_word_ranges = s.wrap_word_ranges;
    o.is_wasl = s.is_wasl === true;
    o.join_verdicts = s.join_verdicts ?? [];
    return o;
}

interface SaveSegmentPayloadPatch {
    index: number;
    segment_uid: string;
    matched_ref: string;
    confidence: number;
    ignored_categories?: string[];
}

interface CommandResultLike {
    operation: EditOp & { type?: string; [k: string]: unknown };
    affectedChapters?: number[];
    patch?: unknown;
    [k: string]: unknown;
}

/**
 * Build a partial save payload from a `CommandResult`.
 *
 * The returned object carries the same `{segments, operations}` envelope that
 * `/api/seg/save` accepts; callers fill `segments` from the mutated chapters.
 */
export function buildPayloadFromCommandResult(result: CommandResultLike): {
    segments: SaveSegmentPayloadPatch[];
    operations: EditOp[];
    affected_chapters: number[];
} {
    const op: EditOp & { patch?: unknown } = { ...result.operation };
    if (op.patch === undefined && result.patch != null) {
        op.patch = result.patch as EditOp['patch'];
    }
    return {
        segments: [],
        operations: [op],
        affected_chapters: result.affectedChapters ?? [],
    };
}
