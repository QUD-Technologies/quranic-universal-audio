import { describe, expect, it } from 'vitest';

import {
    dragAnchor,
    dragSelect,
    refForSelection,
    remapSelection,
    selectionForRef,
    tapSelect,
    wordsForAyahs,
} from '../word-range-select';

const vwc = { '2:1': 1, '2:2': 4, '2:3': 3 };

describe('word-range selection (phone ref editor)', () => {
    it('taps extend from the nearer edge and drop an edge word', () => {
        expect(tapSelect(null, 3)).toEqual({ start: 3, end: 3 });
        expect(tapSelect({ start: 3, end: 5 }, 1)).toEqual({ start: 1, end: 5 });
        expect(tapSelect({ start: 3, end: 5 }, 7)).toEqual({ start: 3, end: 7 });
        expect(tapSelect({ start: 2, end: 8 }, 2)).toEqual({ start: 3, end: 8 });
        expect(tapSelect({ start: 2, end: 8 }, 8)).toEqual({ start: 2, end: 7 });
        expect(tapSelect({ start: 2, end: 8 }, 6)).toEqual({ start: 2, end: 6 });
        expect(tapSelect({ start: 4, end: 4 }, 4)).toEqual({ start: 4, end: 4 });
    });

    it('dragging an edge word moves that edge; elsewhere draws a new run', () => {
        const sel = { start: 2, end: 6 };
        expect(dragSelect(dragAnchor(sel, 6), 1)).toEqual({ start: 1, end: 2 });
        expect(dragSelect(dragAnchor(sel, 2), 7)).toEqual({ start: 6, end: 7 });
        expect(dragSelect(dragAnchor(sel, 4), 5)).toEqual({ start: 4, end: 5 });
    });

    it('round-trips a cross-verse ref and survives the ayah span changing', () => {
        const words = wordsForAyahs(vwc, 2, 2, 3);
        const sel = selectionForRef(words, '2:2:3-2:3:2');
        expect(sel).toEqual({ start: 2, end: 5 });
        expect(refForSelection(words, sel)).toBe('2:2:3-2:3:2');

        const widened = wordsForAyahs(vwc, 2, 1, 3);
        expect(refForSelection(widened, remapSelection(words, widened, sel))).toBe('2:2:3-2:3:2');

        const narrowed = wordsForAyahs(vwc, 2, 2, 2);
        expect(refForSelection(narrowed, remapSelection(words, narrowed, sel))).toBe('2:2:3-2:2:4');
    });
});
