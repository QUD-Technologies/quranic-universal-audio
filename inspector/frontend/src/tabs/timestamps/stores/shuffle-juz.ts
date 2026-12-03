/**
 * Timestamps tab — juz' range the shuffle draws from (footer juz' picker).
 *
 * `preset` is explicit, not derived from the selection:
 *   - `all`    — no constraint (default). The grid shows no cell selected.
 *   - `amma`   — Juz ʿAmma only (juz' 30).
 *   - `custom` — the cells the user picked.
 * Clicking any cell moves to `custom`: from `all` it starts a fresh selection
 * with that cell, otherwise it toggles the cell in the current one. Clearing
 * the last cell returns to `all`.
 *
 * `shuffleJuzFilter` is what the random picker reads: `null` = unconstrained.
 * Persisted to localStorage so the range survives reloads.
 */
import { derived, get, writable } from 'svelte/store';

import { JUZ_COUNT } from '../../../lib/utils/juz';

export type JuzPreset = 'all' | 'amma' | 'custom';

export interface ShuffleJuzState {
    preset: JuzPreset;
    /** Sorted juz' numbers; empty under `all`. */
    selected: number[];
}

const LS_KEY = 'ts_shuffle_juz';
const AMMA = 30;
const DEFAULT: ShuffleJuzState = { preset: 'all', selected: [] };

function sanitize(raw: unknown): ShuffleJuzState {
    if (!raw || typeof raw !== 'object') return DEFAULT;
    const { preset, selected } = raw as Partial<ShuffleJuzState>;
    if (preset === 'amma') return { preset, selected: [AMMA] };
    if (preset !== 'custom' || !Array.isArray(selected)) return DEFAULT;
    const valid = [...new Set(selected)]
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= JUZ_COUNT)
        .sort((a, b) => a - b);
    return valid.length ? { preset, selected: valid } : DEFAULT;
}

function load(): ShuffleJuzState {
    try {
        const raw = localStorage.getItem(LS_KEY);
        return raw ? sanitize(JSON.parse(raw)) : DEFAULT;
    } catch {
        return DEFAULT;
    }
}

export const shuffleJuz = writable<ShuffleJuzState>(load());

shuffleJuz.subscribe((v) => {
    try {
        localStorage.setItem(LS_KEY, JSON.stringify(v));
    } catch {
        /* ignore */
    }
});

/** The juz' the shuffle may land in, or `null` for no constraint. */
export const shuffleJuzFilter = derived(shuffleJuz, ($s): number[] | null =>
    $s.preset === 'all' || $s.selected.length === 0 ? null : $s.selected);

export function setJuzPreset(preset: JuzPreset): void {
    if (preset === 'all') shuffleJuz.set(DEFAULT);
    else if (preset === 'amma') shuffleJuz.set({ preset, selected: [AMMA] });
    else shuffleJuz.update((s) => ({ preset, selected: s.selected }));
}

export function toggleJuz(n: number): void {
    const s = get(shuffleJuz);
    const base = s.preset === 'all' ? [] : s.selected;
    const next = base.includes(n) ? base.filter((x) => x !== n) : [...base, n].sort((a, b) => a - b);
    shuffleJuz.set(next.length ? { preset: 'custom', selected: next } : DEFAULT);
}
