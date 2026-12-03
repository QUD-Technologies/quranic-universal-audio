import { describe, expect, it } from 'vitest';

import type { Segment } from '../../../lib/types/view-models';
import { draftRuns, timingInputs } from '../stores/draft-times';

function seg(uid: string, ayah: number, isWasl = false): Segment {
    return {
        index: ayah,
        entry_idx: 0,
        segment_uid: uid,
        time_start: ayah * 1000,
        time_end: ayah * 1000 + 900,
        matched_ref: `1:${ayah}:1-1:${ayah}:2`,
        confidence: 1,
        is_wasl: isWasl,
    };
}

const uids = (runs: Segment[][]) => runs.map((run) => run.map((s) => s.segment_uid));
const edit = (segs: Segment[], uid: string, change: Partial<Segment>) =>
    segs.map((s) => (s.segment_uid === uid ? { ...s, ...change } : s));

describe('draftRuns', () => {
    it('sends an edited segment alone when no waṣl runs into it', () => {
        const segs = [seg('a', 1), seg('b', 2), seg('c', 3)];
        expect(uids(draftRuns(edit(segs, 'b', { time_end: 2800 }), timingInputs(segs)))).toEqual([
            ['b'],
        ]);
    });

    it('chains back through every waṣl before the edited segment', () => {
        const segs = [seg('a', 1), seg('b', 2, true), seg('c', 3, true), seg('d', 4)];
        expect(uids(draftRuns(edit(segs, 'd', { time_end: 4800 }), timingInputs(segs)))).toEqual([
            ['b', 'c', 'd'],
        ]);
    });

    it('re-times the next segment when an is_wasl flag flips', () => {
        const segs = [seg('a', 1), seg('b', 2), seg('c', 3)];
        expect(uids(draftRuns(edit(segs, 'a', { is_wasl: true }), timingInputs(segs)))).toEqual([
            ['a', 'b'],
        ]);
    });

    it('re-times the segment after a deleted one', () => {
        const [a, b, c] = [seg('a', 1), seg('b', 2), seg('c', 3)];
        expect(uids(draftRuns([a, c], timingInputs([a, b, c])))).toEqual([['c']]);
    });

    it('sends nothing for an ignore that raises confidence and adds a category', () => {
        const segs = [seg('a', 1), { ...seg('b', 2), confidence: 0.6 }];
        const ignored = edit(segs, 'b', { confidence: 1, ignored_categories: ['low_confidence'] });
        expect(draftRuns(ignored, timingInputs(segs))).toEqual([]);
    });

    it('sends nothing when no timing input changed', () => {
        const segs = [seg('a', 1, true), seg('b', 2)];
        expect(draftRuns(segs, timingInputs(segs))).toEqual([]);
    });
});
