import { describe, expect, it } from 'vitest';

import { filterByFields, match, normalizeArabic } from '../fuzzy-match';

describe('normalizeArabic', () => {
    // Each assertion now pins the EXPECTED canonical form rather than just
    // comparing two normalised values to each other. The latter pattern
    // passes when both inputs reduce to the empty string — masking a bug
    // where the diacritic regex eats base letters too. A negative guard
    // (different unicode preserved) blocks the all-collapse-to-empty mode
    // from recurring silently.
    it('strips tashkeel diacritics', () => {
        expect(normalizeArabic('مَكْتَبَة')).toBe('مكتبه');
    });

    it('collapses alif variants', () => {
        expect(normalizeArabic('أحمد')).toBe('احمد');
        expect(normalizeArabic('إبراهيم')).toBe('ابراهيم');
        expect(normalizeArabic('آدم')).toBe('ادم');
    });

    it('maps taa marbuta to haa', () => {
        expect(normalizeArabic('الفاتحة')).toBe('الفاتحه');
    });

    it('maps alif maksura to yaa', () => {
        expect(normalizeArabic('موسى')).toBe('موسي');
    });

    it('lowercases Latin', () => {
        expect(normalizeArabic('Husary')).toBe('husary');
    });

    it('passes empty input through', () => {
        expect(normalizeArabic('')).toBe('');
    });

    it('does not collapse distinct base letters to a single value', () => {
        // Negative guard: a regex that ate base Arabic letters would make
        // both of these collapse to '' and the previous comparison-only
        // tests would all pass.
        expect(normalizeArabic('مكتب')).not.toBe(normalizeArabic('مكتبه'));
    });
});

describe('match', () => {
    it('returns true for empty needle (no query)', () => {
        expect(match('anything', '')).toBe(true);
    });

    it('matches Arabic substring via normalization', () => {
        expect(match('سُورَةُ الْفَاتِحَة', 'فاتحه')).toBe(true);
    });

    it('matches Latin substring case-insensitively', () => {
        expect(match('Mishary Rashid Al-Afasy', 'rashid')).toBe(true);
    });

    it('returns false when the substring is absent', () => {
        expect(match('Husary', 'afasy')).toBe(false);
    });
});

describe('filterByFields', () => {
    interface Reciter { name: string; nameAr: string | null }
    const reciters: Reciter[] = [
        { name: 'Mishary Al-Afasy', nameAr: 'مشاري العفاسي' },
        { name: 'Mahmoud Al-Husary', nameAr: null },
        { name: 'Abdul Basit', nameAr: 'عبد الباسط' },
    ];
    const fields = (r: Reciter) => [r.name, r.nameAr];

    it('matches on the Latin field', () => {
        expect(filterByFields(reciters, 'husary', fields)).toEqual([reciters[1]]);
    });

    it('matches on the Arabic field via normalization', () => {
        // Query carries tashkeel + an alif variant the data lacks.
        expect(filterByFields(reciters, 'العفاسي', fields)).toEqual([reciters[0]]);
    });

    it('returns every item for a blank query', () => {
        expect(filterByFields(reciters, '', fields)).toHaveLength(reciters.length);
    });

    it('returns a fresh array, not the input reference', () => {
        const out = filterByFields(reciters, '', fields);
        expect(out).not.toBe(reciters);
    });

    it('skips nullish fields without matching them', () => {
        // 'Husary' has a null Arabic field — an Arabic query must not match it.
        expect(filterByFields(reciters, 'عبد', fields)).toEqual([reciters[2]]);
    });

    it('returns an empty array when nothing matches', () => {
        expect(filterByFields(reciters, 'zzzznope', fields)).toEqual([]);
    });
});

describe('Latin accent folding', () => {
    it('folds accents so unaccented queries match', () => {
        expect(match('Türkiye', 'turkiye')).toBe(true);
        expect(match('Côte d’Ivoire', 'cote')).toBe(true);
        expect(match('Curaçao', 'curacao')).toBe(true);
        expect(match('Åland Islands', 'aland')).toBe(true);
        expect(match('Diyarbakır', 'diyarbakir')).toBe(true);
    });

    it('matches accented queries against accented or plain text', () => {
        expect(match('Turkiye', 'Türkiye')).toBe(true);
        expect(match('Réunion', 'RÉUN')).toBe(true);
    });

    it('leaves Arabic hamza seats and alif collapsing unchanged', () => {
        expect(normalizeArabic('آدم')).toBe(normalizeArabic('ادم'));
        expect(normalizeArabic('مؤمن')).toBe('مؤمن');
        expect(normalizeArabic('قارئ')).toBe('قارئ');
    });
});
