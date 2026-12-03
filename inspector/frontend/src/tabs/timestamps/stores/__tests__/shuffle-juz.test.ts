import { get } from 'svelte/store';
import { afterEach, describe, expect, it } from 'vitest';

import { setJuzPreset, shuffleJuz, shuffleJuzFilter, toggleJuz } from '../shuffle-juz';

describe('timestamps shuffle juz store', () => {
    afterEach(() => {
        setJuzPreset('all');
        localStorage.clear();
    });

    it('defaults to all with no constraint', () => {
        expect(get(shuffleJuz).preset).toBe('all');
        expect(get(shuffleJuzFilter)).toBeNull();
    });

    it('starts a fresh custom selection when a cell is clicked under all', () => {
        toggleJuz(5);
        expect(get(shuffleJuz)).toEqual({ preset: 'custom', selected: [5] });
        expect(get(shuffleJuzFilter)).toEqual([5]);
    });

    it('toggles onto the amma preset and switches to custom', () => {
        setJuzPreset('amma');
        expect(get(shuffleJuzFilter)).toEqual([30]);
        toggleJuz(29);
        expect(get(shuffleJuz)).toEqual({ preset: 'custom', selected: [29, 30] });
    });

    it('returns to all when the last cell is cleared', () => {
        toggleJuz(3);
        toggleJuz(3);
        expect(get(shuffleJuz)).toEqual({ preset: 'all', selected: [] });
    });

    it('persists the selection to localStorage', () => {
        toggleJuz(12);
        expect(JSON.parse(localStorage.getItem('ts_shuffle_juz') ?? '{}')).toEqual({
            preset: 'custom',
            selected: [12],
        });
    });
});
