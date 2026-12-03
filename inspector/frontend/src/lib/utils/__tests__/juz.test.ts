import { describe, expect, it } from 'vitest';

import { type JuzStarts, juzOfVerse, refInJuz, surahInJuz } from '../juz';

// A slice of the pack's starts — enough for mid-surah and surah-aligned boundaries.
const STARTS: JuzStarts = [[1, 1], [2, 142], [2, 253], [3, 93]];

describe('juz helpers', () => {
    it('maps verses across a mid-surah boundary', () => {
        expect(juzOfVerse(STARTS, 2, 141)).toBe(1);
        expect(juzOfVerse(STARTS, 2, 142)).toBe(2);
        expect(juzOfVerse(STARTS, 3, 92)).toBe(3);
        expect(juzOfVerse(STARTS, 3, 93)).toBe(4);
    });

    it('treats a surah shared across a boundary as inside both juz', () => {
        const two = new Set([2]);
        expect(surahInJuz(STARTS, 2, two)).toBe(true);
        expect(surahInJuz(STARTS, 1, two)).toBe(false);
        expect(surahInJuz(STARTS, 3, new Set([3]))).toBe(true);
    });

    it('keeps only refs opening inside the selection', () => {
        const two = new Set([2]);
        expect(refInJuz(STARTS, '2:200', two)).toBe(true);
        expect(refInJuz(STARTS, '2:5', two)).toBe(false);
        expect(refInJuz(STARTS, 'basmala', two)).toBe(false);
    });
});
