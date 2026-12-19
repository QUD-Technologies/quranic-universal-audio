import { describe, expect, it } from 'vitest';

import { countryName, filterCountries, normalizeCountry } from '../countries';

describe('countryName', () => {
    it('renders ISO-2 codes in the requested locale', () => {
        expect(countryName('SA')).toBe('Saudi Arabia');
        expect(countryName('eg')).toBe('Egypt');
    });

    it('resolves legacy full-name rows instead of upper-casing them', () => {
        expect(countryName('Saudi Arabia')).toBe('Saudi Arabia');
        expect(countryName('Saudi Arabia', 'ar')).toBe(countryName('SA', 'ar'));
        expect(countryName('Saudi Arabia', 'ar')).not.toBe('SAUDI ARABIA');
    });

    it('returns unknown input trimmed and empty input as empty', () => {
        expect(countryName('  Atlantis ')).toBe('Atlantis');
        expect(countryName(null)).toBe('');
        expect(countryName('')).toBe('');
    });
});

describe('country aliases', () => {
    it('finds Türkiye by "Turkey" / "Turkiye"', () => {
        expect(filterCountries('turkey').map((c) => c.code)).toEqual(['TR']);
        expect(filterCountries('Turkiye').map((c) => c.code)).toEqual(['TR']);
        expect(normalizeCountry('Turkey')).toBe('TR');
    });
});

describe('filterCountries', () => {
    it('matches accented names from unaccented queries', () => {
        expect(filterCountries('turkiye').map((c) => c.code)).toContain('TR');
        expect(filterCountries('curacao').map((c) => c.code)).toContain('CW');
        expect(filterCountries('sao tome').map((c) => c.code)).toContain('ST');
    });

    it('still matches by ISO-2 code', () => {
        expect(filterCountries('tr').map((c) => c.code)).toContain('TR');
    });
});
