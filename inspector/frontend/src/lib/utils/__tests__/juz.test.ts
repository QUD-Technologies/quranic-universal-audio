import { describe, expect, it } from 'vitest';

import { JUZ_STARTS, juzOfVerse, refInJuz, surahInJuz } from '../juz';

describe('juz table', () => {
    it('has 30 strictly ascending starts anchored at known boundaries', () => {
        expect(JUZ_STARTS).toHaveLength(30);
        for (let i = 1; i < JUZ_STARTS.length; i++) {
            const [ps, pa] = JUZ_STARTS[i - 1]!;
            const [s, a] = JUZ_STARTS[i]!;
            expect(s > ps || (s === ps && a > pa)).toBe(true);
        }
        expect(JUZ_STARTS[0]).toEqual([1, 1]);
        expect(JUZ_STARTS[28]).toEqual([67, 1]);
        expect(JUZ_STARTS[29]).toEqual([78, 1]);
    });

    it('maps verses across a mid-surah boundary', () => {
        expect(juzOfVerse(2, 141)).toBe(1);
        expect(juzOfVerse(2, 142)).toBe(2);
        expect(juzOfVerse(77, 50)).toBe(29);
        expect(juzOfVerse(114, 6)).toBe(30);
    });

    it('filters surahs and refs by selection', () => {
        const amma = new Set([30]);
        expect(surahInJuz(78, amma)).toBe(true);
        expect(surahInJuz(77, amma)).toBe(false);
        // Juz 2 spans 2:142 – 2:252: shares surah 2 with juz 1 and 3.
        const two = new Set([2]);
        expect(surahInJuz(2, two)).toBe(true);
        expect(surahInJuz(3, two)).toBe(false);
        expect(refInJuz('2:200', two)).toBe(true);
        expect(refInJuz('2:5', two)).toBe(false);
        expect(refInJuz('basmala', two)).toBe(false);
    });
});
